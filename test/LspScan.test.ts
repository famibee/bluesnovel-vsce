/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2026-2027 Famibee (famibee.blog38.fc2.com)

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
	// リンクとインレイヒント（補完候補は snapshot の snip）
	const extra = ()=> Object.keys(SRC).map(pp=> {
		const textDocument = {uri: String(URI.file(PRJ + pp))};
		return {
			link	: lsp.onDocumentLinks({textDocument}) ?? [],
			hint	: lsp.onInlayHint(<never>{textDocument}) ?? [],
		};
	});
	return {
		lsp, doc, snapshot, aInf, extra,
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
	const path = (aFn: string[], dir = 'pic')=> JSON.stringify({
		...<object>JSON.parse(SRC['path.json'] ?? '{}'),
		...Object.fromEntries(aFn.map(fn=> [fn, fn.startsWith('sc_')
			? {sn: `${dir}/${fn}.sn`}
			: {png: `${dir}/${fn}.png`}])),
	});
	const src = {...SRC,
		'path.json'	: path(['a']),
		'script/main.sn'	: `${SRC['script/main.sn'] ?? ''}[lay layer=base fn=a]\n[lay layer=base fn=b]\n[call fn=sc_*]\n[jump fn=other]\n`,
		'script/sub.sn'		: `${SRC['script/sub.sn'] ?? ''}[macro name=mymac]\n[endmacro]\n`,	// 重複定義
	};
	const a = boot(src);
	for (const [sPathJson, scans] of <[string, boolean][]>[
		[path(['a', 'z']),			false],	// 参照していない名前の追加
		[path(['a']),				false],	// 同じく削除
		[path(['a', 'b']),			true],	// 見つからなかった名前の追加
		[path(['b']),				true],	// 参照している名前の削除
		[path(['b', 'z']),			false],
		[path(['b', 'z', 'sc_1']),	true],	// ワイルドカードに当たる追加
		[path(['b', 'z']),			true],
		[path(['b', 'z', 'other']),	true],	// ジャンプ先のファイル
		[path(['b', 'z', 'other'], 'mv'),	true],	// 置き場所の変更
		[path([]),					true],
	]) {
		a.lsp.onRequest(<never>{cmd: 'upd_path', sPathJson, hDefPlg: {}, haDiag: {}});
		const full = boot({...src, 'path.json': sPathJson});
		expect(a.snapshot(), sPathJson).toEqual(full.snapshot());
		expect(a.extra(), sPathJson).toEqual(full.extra());
		expect((<{msScan: {scan: number}}><unknown>a.aInf.at(-1)).msScan.scan > 0, sPathJson).toBe(scans);
	}
});

test('本体から届く警告は、遅延検証のあるスクリプトでも残る', ()=> {
	const a = boot({...SRC, 'script/main.sn': '*start\n[wait time=abc]\n[event key=a fn=nothing label=*a]\n'});
	const fp = PRJ +'script/main.sn';
	const haDiag = {[fp]: [{mes: '本体の警告', sev: 'W'}]};
	const mes = ()=> JSON.stringify(a.snapshot().diag[String(URI.file(fp))]);
	const chk = ()=> {
		expect(mes()).toContain('本体の警告');
		expect(mes()).toContain('time (');	// 遅延検証の診断も残る
	};

	a.lsp.onRequest(<never>{cmd: 'upd_path', sPathJson: SRC['path.json'], hDefPlg: {}, haDiag});
	chk();
	a.edit({'script/sub.sn': '*m\n[return]\n'});	// 全走査し直しても残る
	chk();
});

test('font-family の二つめ以降にも、使用文字を渡せる', ()=> {
	const a = boot({...SRC, 'script/main.sn': '*start\n[span style="font-family: Afont, Bfont;"]字[span]\n[s]\n'});
	expect(a.font()).toContain('"Afont,Bfont":"字"');
});

test('全走査の対象外の .sn は、開いても解析に混ぜない', ()=> {
	const a = boot(SRC);
	const n = a.aInf.length;
	for (const pp of ['script/.bak/sub.sn', 'script/_notes/sub.sn']) {
		a.lsp.onDidChangeContent(a.doc(pp, SRC['script/sub.sn'] ?? ''));
	}
	a.lsp.flush();
	expect(a.aInf.length).toBe(n);
});

test('破棄したら、走査を待っている要求も返る', async ()=> {
	jest.useFakeTimers();
	const a = boot(SRC);
	a.lsp.onDidChangeContent(a.doc('script/main.sn', 'あ'));
	let done = false;
	const later = a.lsp.afterFlush(()=> {done = true});
	a.lsp.destroy();
	await Promise.resolve();
	await Promise.resolve();
	expect(done).toBe(true);
	await later;
});

test('閉じていないタグは固まらずに診断を出す', ()=> {
	// バックトラックが指数関数的になると、この入力で止まる
	const s = '*m\n[lay layer=mes '+ "x='1' ".repeat(1000) +'\n'+ '本文;コメント\n'.repeat(100);
	const {snapshot} = boot({...SRC, 'script/sub.sn': s});
	const {diag} = snapshot();
	const a = Object.entries(diag).find(([uri])=> uri.endsWith('sub.sn'))?.[1] ?? [];
	const d = a.map(v=> <{message: string, range: {start: {line: number, character: number}}}>JSON.parse(v))
		.find(v=> v.message === 'The tag is not closed. Check that the quotes are paired');
	expect(d?.range.start).toEqual({line: 1, character: 0});
});

test('閉じていないタグの後ろは桁がずれない', ()=> {
	const {lsp} = boot({...SRC, 'script/sub.sn': '*m\n[lay a\n'});
	const a = lsp.onDocumentSymbol({textDocument: {uri: String(URI.file(PRJ +'script/sub.sn'))}}) ?? [];
	const s = /"name":"lay a".*?"start":\{"line":1,"character":(\d+)\}/.exec(JSON.stringify(a));
	expect(s?.[1]).toBe('1');
});

test('「|」の後ろの引用値の改行もエラー', ()=> {
	const s = "*m\n[lay a='x'|'1\n2' b=y|\"3\n4\" c='5'|z]\n";
	const {snapshot} = boot({...SRC, 'script/sub.sn': s});
	const a = Object.entries(snapshot().diag).find(([uri])=> uri.endsWith('sub.sn'))?.[1] ?? [];
	expect(a.map(v=> (<{message: string}>JSON.parse(v)).message).filter(m=> m.includes('line break'))).toEqual([
		'The quoted value of attribute a contains a line break',
		'The quoted value of attribute b contains a line break',
	]);
});

test('引用符内に改行がある属性はエラー', ()=> {
	const s = "*m\n[lay a='1\n2' b='3']\n[lay c=\"x\" ;d='\n\te='指'定'\n\tf='y'\n\tg='z']\n";
	const {snapshot} = boot({...SRC, 'script/sub.sn': s});
	const a = Object.entries(snapshot().diag).find(([uri])=> uri.endsWith('sub.sn'))?.[1] ?? [];
	const d = a.map(v=> <{message: string, severity: number, range: unknown}>JSON.parse(v))
		.filter(v=> v.message.includes('line break'));
	expect(d).toEqual([{
		message	: 'The quoted value of attribute a contains a line break',
		severity: 1,
		range	: {start: {line: 1, character: 5}, end: {line: 2, character: 2}},
	}]);
});
