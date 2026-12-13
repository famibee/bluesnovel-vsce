/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2026 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

/**
 * LSP の走査タイミングのテスト。LSP は fs を持たないので、VSCode を起動せず
 * 偽の接続で直接動かせる。
 *
 * 柱は「**変更を重ねた結果は、最初から全走査した結果と同じ**」。
 */

import {LspWs, type T_PP2SNSTR} from '../server/src/LspWs';

import {afterEach, expect, jest, test} from 'bun:test';
import {URI} from '../server/node_modules/vscode-uri';

const WS = '/tmp/sn_lsp_test';
const PRJ = WS +'/doc/prj/';

const SRC: T_PP2SNSTR = {
	'prj.json'	: JSON.stringify({init: {escape: '\\'}}),
	'path.json'	: JSON.stringify({main: {sn: 'script/main.sn'}, sub: {sn: 'script/sub.sn'}, set: {sn: 'script/setting.sn'}}),
	'script/setting.sn'	: '&def_fonts = "ipamjm"\n[return]\n',
	'script/main.sn'	: '*start\n[call fn=sub label=*m]\n[mymac]\nこんにちは👅[l]\n[jump fn=sub label=*x]\n[s]\n',
	'script/sub.sn'		: '*m\n[return]\n*x\n[macro name=mymac]\nまくろ\n[endmacro]\n[s]\n',
};

function boot(pp2s: T_PP2SNSTR) {
	const aInf: {InfFont: unknown, aQuickPickMac: unknown[], aExt2Snip: unknown}[] = [];
	const hDiag: {[uri: string]: unknown[]} = {};
	const conn = {
		sendRequest		: (_: unknown, o: {cmd: string})=> {if (o.cmd === 'analyze_inf') aInf.push(<never>o)},
		sendDiagnostics	: ({uri, diagnostics}: {uri: string, diagnostics: unknown[]})=> {hDiag[uri] = diagnostics; return Promise.resolve()},
	};
	const lsp = new LspWs(
		{uri: String(URI.file(WS)), name: 'ws'},
		<never>conn, <never>{get: ()=> undefined, all: ()=> []}, true,
	);
	lsp.onRequest(<never>{cmd: 'ready', is_blues: false});
	lsp.onRequest(<never>{cmd: 'go.res', pp2s, hDefPlg: {}, haDiag: {}});

	const doc = (pp: string, s: string)=> <never>{document: {uri: String(URI.file(PRJ + pp)), getText: ()=> s}};
	const last = ()=> {
		const o = aInf.at(-1);
		if (! o) throw new Error('走査されていない');
		return o;
	};
	const snapshot = ()=> {
		const o = last();
		const sort = (a: unknown[])=> a.map(v=> JSON.stringify(v)).sort();
		return {
			InfFont	: o.InfFont,
			mac		: sort(o.aQuickPickMac),
			snip	: o.aExt2Snip,
			diag	: Object.fromEntries(Object.entries(hDiag)
				.filter(([, a])=> a.length > 0)
				.map(([uri, a])=> [uri, sort(a)])),
			outline	: Object.fromEntries(Object.keys(SRC)
				.map(pp=> [pp, lsp.onDocumentSymbol({textDocument: {uri: String(URI.file(PRJ + pp))}}) ?? []])),
		};
	};
	return {
		lsp, doc, snapshot, aInf,
		edit	: (pp2s: T_PP2SNSTR, aDel: string[] = [])=> lsp.onRequest(<never>{cmd: 'onchg_scr', pp2s, aDel}),
		font	: ()=> JSON.stringify(last().InfFont),
	};
}

afterEach(()=> {jest.useRealTimers()});

test('変更を重ねた結果は、最初から全走査した結果と一致する', ()=> {
	const a = boot(SRC);
	const now: T_PP2SNSTR = {...SRC};
	const sub = (pp: string, from: string, to: string)=> ({[pp]: (now[pp] ?? '').replaceAll(from, to)});
	const step = (pp2s: T_PP2SNSTR, aDel: string[] = [])=> {
		Object.assign(now, pp2s);
		for (const pp of Object.keys(now)) {
			// eslint-disable-next-line @typescript-eslint/no-dynamic-delete
			if (aDel.some(d=> pp === d || pp.startsWith(d +'/'))) delete now[pp];
		}
		a.edit(pp2s, aDel);
		expect(a.snapshot(), JSON.stringify([Object.keys(pp2s), aDel])).toEqual(boot(now).snapshot());
	};

	step(sub('script/main.sn', 'こんにちは👅', 'こんばんは'));
	step(sub('script/sub.sn', 'mymac', 'newmac'));	// マクロの改名
	step(sub('script/sub.sn', '*x', '*y'));	// ラベル変更
	step({'script/add.sn': '[macro name=mymac]\nついか\n[endmacro]\n[return]\n'});	// 追加
	step({}, ['script/add.sn']);	// 削除
	step({'script/setting.sn': '[return]\n'});	// def_fonts を消す
	step({}, ['script']);	// フォルダごと削除
});

test('path.json の変化も、最初から全走査した結果と一致する', ()=> {
	const a = boot(SRC);
	const sPathJson = JSON.stringify({main: {sn: 'script/main.sn'}, set: {sn: 'script/setting.sn'}});
	a.lsp.onRequest(<never>{cmd: 'upd_path', sPathJson, hDefPlg: {}, haDiag: {}});
	expect(a.snapshot().diag).toEqual(boot({...SRC, 'path.json': sPathJson}).snapshot().diag);
});

test('消した文字は、使用文字に残らない', ()=> {
	const a = boot(SRC);
	expect(a.font()).toContain('👅');
	a.edit({'script/main.sn': (SRC['script/main.sn'] ?? '').replace('👅', '')});
	expect(a.font()).not.toContain('👅');
});

test('内容が同じなら走査しない', ()=> {
	const a = boot(SRC);
	const n = a.aInf.length;
	a.edit({'script/main.sn': SRC['script/main.sn'] ?? ''});
	a.edit({}, ['script/nothing.sn']);
	a.lsp.onDidChangeContent(a.doc('script/main.sn', SRC['script/main.sn'] ?? ''));
	a.lsp.flush();
	a.lsp.onRequest(<never>{cmd: 'upd_prj', sPrjJson: SRC['prj.json']});
	a.lsp.onRequest(<never>{cmd: 'def_plg.upd', hDefPlugin: {}});
	expect(a.aInf.length).toBe(n);
});

test('エスケープ文字やプラグイン定義が変われば走査する', ()=> {
	const a = boot(SRC);
	const n = a.aInf.length;
	a.lsp.onRequest(<never>{cmd: 'upd_prj', sPrjJson: JSON.stringify({init: {escape: '$'}})});
	expect(a.aInf.length).toBe(n +1);
	a.lsp.onRequest(<never>{cmd: 'def_plg.upd', hDefPlugin: {plg: {uri: '/p', sl: 0, sc: 0, el: 0, ec: 0}}});
	expect(a.aInf.length).toBe(n +2);
});

test('連続した入力は、途切れてから1回だけ走査する', ()=> {
	jest.useFakeTimers();
	const a = boot(SRC);
	const n = a.aInf.length;
	for (const s of ['あ', 'あい', 'あいう']) {
		a.lsp.onDidChangeContent(a.doc('script/main.sn', s));
		jest.advanceTimersByTime(100);
	}
	expect(a.aInf.length).toBe(n);
	jest.advanceTimersByTime(300);
	expect(a.aInf.length).toBe(n +1);
	expect(a.font()).toContain('あいう');
});

test('位置を使う要求の前には、待たずに走査する', async ()=> {
	const a = boot(SRC);
	const n = a.aInf.length;
	a.lsp.onDidChangeContent(a.doc('script/main.sn', 'あ'));
	const later = a.lsp.afterFlush(()=> a.aInf.length);	// アウトラインなどは走査を待つ
	a.lsp.flush();
	expect(a.aInf.length).toBe(n +1);
	expect(await later).toBe(n +1);
});

test('素材の増減は、最初から全走査した結果と一致する', ()=> {
	const path = (aFn: string[])=> JSON.stringify({
		...<object>JSON.parse(SRC['path.json'] ?? '{}'),
		...Object.fromEntries(aFn.map(fn=> [fn, {png: `pic/${fn}.png`}])),
	});
	const src = {...SRC,
		'path.json'	: path(['a']),
		'script/main.sn'	: `${SRC['script/main.sn'] ?? ''}[lay layer=base fn=a]\n[lay layer=base fn=b]\n`,
		'script/sub.sn'		: `${SRC['script/sub.sn'] ?? ''}[macro name=mymac]\n[endmacro]\n`,	// 重複定義
	};
	const a = boot(src);
	for (const sPathJson of [path(['a', 'b']), path(['b']), path([])]) {
		a.lsp.onRequest(<never>{cmd: 'upd_path', sPathJson, hDefPlg: {}, haDiag: {}});
		expect(a.snapshot()).toEqual(boot({...src, 'path.json': sPathJson}).snapshot());
	}
});

test('font-family の二つめ以降にも、使用文字を渡せる', ()=> {
	const a = boot({...SRC, 'script/main.sn': '*start\n[span style="font-family: Afont, Bfont;"]字[span]\n[s]\n'});
	expect(a.font()).toContain('"Afont,Bfont":"字"');
});
