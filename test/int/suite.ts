/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2026-2027 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

/// <reference types="mocha" />
/**
 * VSCode の拡張機能ホストの**内側**で走るテスト本体。
 * `vscode` API がそのまま使えるので、「人が操作したときに何が起きるか」を
 * 直接確かめられる。
 *
 * 起動役は @vscode/test-cli（設定は リポジトリ直下の .vscode-test.mjs）。
 * **`it()` は Mocha のもの**。以前は自前の最小 it() を持っていたが、
 * 公式ランナーへ移行した（src/docs/testing.md §4.5）
 */

import {copyFileSync, mkdirSync, readFileSync, renameSync, rmSync, unlinkSync, writeFileSync} from 'node:fs';
import {commands, DocumentLink, extensions, Hover, languages, MarkdownString, Position, Range, Uri, workspace, WorkspaceEdit} from 'vscode';

type T_EXT_API = {
	getTraceCnt	: ()=> {[key: string]: number};
	getTraceMs	: ()=> {[key: string]: number[]};
	clearTrace	: ()=> void;
};

const EXT_ID = 'famibee2.bluesnovel';	// 旧 skynovel2。ID は復活しないので改名（src/docs/features.md §3.5）
const sleep = (ms: number)=> new Promise(re=> setTimeout(re, ms));

/**
 * 「path.json の変化で LSP に走査を頼んだ回数」。
 * スクリプトの知らせ（`upd_scr.send`）は数えない。内容が同じでも送り、走査するかは LSP が決める
 */
const nReq = (h: {[key: string]: number})=> h['upd_path.send'] ?? 0;

function ge(got: number, want: number, mes: string) {
	if (got < want) throw new Error(`${mes}: ${String(want)} 以上を期待 / 実際 ${String(got)}`);
}
function eq(got: unknown, want: unknown, mes: string) {
	const g = JSON.stringify(got), w = JSON.stringify(want);
	if (g !== w) throw new Error(`${mes}: 期待 ${w} / 実際 ${g}`);
}


// === ここからテスト ===

let api: T_EXT_API;

it('拡張機能が起動し、テスト用の入口を公開している', async ()=> {
	const ext = extensions.getExtension(EXT_ID);
	if (! ext) throw new Error(`拡張機能 ${EXT_ID} が見つからない`);
	api = <T_EXT_API>await ext.activate();
	if (typeof api.getTraceCnt !== 'function') {
		throw new Error('activate() が getTraceCnt を返していない');
	}
});

// ⚠️ **他のケースより先に置くこと。** 後続が api.clearTrace() を呼ぶので、
// 起動時の記録はそれまでにしか読めない
it('【調査】起動にかかる時間', async ()=> {
	await sleep(6000);		// 環境確認（node/npm/bun）と LSP の初回走査を待つ
	const h = api.getTraceMs();
	const one = (k: string)=> {
		const a = h[k] ?? [];
		return a.length === 0 ?'(記録なし)' :`${String(a[0])} ms`;
	};
	console.log('  ── 起動（拡張機能のロード開始からの経過）──');
	console.log(`    操作可能まで（ツリー・コマンド登録）  ${one('起動.操作可能まで.ms')}`);
	console.log(`    LSP 準備まで（ホバー・補完が効く）    ${one('起動.LSP準備まで.ms')}`);
	console.log(`    環境確認まで（node/npm/bun）          ${one('起動.環境確認まで.ms')}`);
	if ((h['起動.操作可能まで.ms'] ?? []).length === 0) {
		throw new Error('起動の計測が記録されていない');
	}
});

// §3.10 B-2 の検証：LSP 側の #genHover() 内 docs.get() のキー生成を
// fp2fullSchPath(fp) から String(this.#uri4fp(fp))（vscode-uri 経由）に
// 変更した。ここが VSCode クライアントの実際の DocumentUri 文字列と
// 一致しないとホバーが常に空になる（Windows で起きていたバグの根）ので、
// mac でも実際にタグへホバーして説明文が返ることを確かめる
it('タグへのホバーで説明が返る（LSP hover.res の疎通・docs.get() キー一致の確認）', async ()=> {
	const ws = workspace.workspaceFolders?.[0]?.uri.fsPath;
	if (! ws) throw new Error('ワークスペースが開かれていない');

	const uri = Uri.file(`${ws}/doc/prj/script/main.sn`);
	const doc = await workspace.openTextDocument(uri);

	// main.sn の2行目 "[frame id=f]" の 'frame' 部分
	const line = doc.lineAt(1).text;
	if (! line.includes('frame')) throw new Error(`フィクスチャが想定と違う: ${line}`);
	const pos = new Position(1, line.indexOf('frame') + 2);

	await sleep(2000);	// LSP の準備を確実に待つ
	const aHover = await commands.executeCommand<Hover[]>('vscode.executeHoverProvider', uri, pos);
	if (aHover.length === 0) throw new Error('ホバー結果が空（LSP からの応答が届いていない）');

	const [content] = aHover[0]?.contents ?? [];
	const txt = content instanceof MarkdownString ? content.value
		: typeof content === 'string' ? content
		: '';
	if (! txt.includes('frame')) throw new Error(`ホバー内容に frame タグの説明が含まれない: ${txt}`);
});

it('画像を数枚まとめて追加しても、全走査は1回にまとまる', async ()=> {
	const ws = workspace.workspaceFolders?.[0]?.uri.fsPath;
	if (! ws) throw new Error('ワークスペースが開かれていない');

	// 起動直後の走査が落ち着くのを待ってから計数を 0 に
	await sleep(4000);
	api.clearTrace();

	// 3枚を一度に置く（Finder から1回のドラッグで落とすのに相当）
	// 開発モードなので extensionPath はリポジトリのルート
	const src = `${extensions.getExtension(EXT_ID)?.extensionPath ?? ''}/test/mat/_yesno.png`;
	for (const i of [1, 2, 3]) {
		copyFileSync(src, `${ws}/doc/prj/pic/test_${String(i)}.png`);
	}

	// path.json の 500ms ＋ need_go の 300ms のデバウンス2段ぶん待つ
	await sleep(4000);

	const h = api.getTraceCnt();
	console.log(`  trace: ${JSON.stringify(h)}`);
	eq(nReq(h), 1, '再走査を頼んだ回数');
	eq(h['upd_path.send'] ?? 0, 1, 'うち軽い経路（本文を送らない）');
});


// 画像と音声を同時に置くと、監視インスタンスが別（WfbOptPic / WfbOptSnd）なので
// 500ms デバウンス（#tiLasyPathJson はインスタンスフィールド）が2本走る。
// つまり updPathJson() が2回走り、そこを #sendUpdPath() の 300ms がまとめる
// §3.8 (B)：500ms のまとめは `PrjCmn`（プロジェクトに1個）が持つので、
// 画像用・音声用どちらの監視から呼ばれても同じタイマーを共有し、
// updPathJson() は1回にまとまる（2026-09-13 修正。旧実装は WatchFile の
// インスタンスフィールドだったため種類ごとに別々にカウントし、2回走っていた）
it('画像と音声を同時に追加しても updPathJson は1回・全走査も1回', async ()=> {
	const ws = workspace.workspaceFolders?.[0]?.uri.fsPath;
	if (! ws) throw new Error('ワークスペースが開かれていない');
	const ext = `${extensions.getExtension(EXT_ID)?.extensionPath ?? ''}/test/mat`;

	await sleep(2500);
	api.clearTrace();

	copyFileSync(`${ext}/_yesno.png`, `${ws}/doc/prj/pic/mix.png`);
	copyFileSync(`${ext}/wood04.mp3`, `${ws}/doc/prj/sound/mix.mp3`);

	await sleep(4000);

	const h = api.getTraceCnt();
	console.log(`  trace: ${JSON.stringify(h)}`);
	eq(h['need_go.req'] ?? 0, 1, 'updPathJson 由来の要求回数（プロジェクト単位でまとまるはず）');
	eq(nReq(h), 1, '再走査を頼んだ回数（300ms がまとめる）');
});

// 上のテストが「監視が動いていないから1回」ではないことを示す対照実験。
// これが失敗するなら、上のテストは正しく測れていない
it('【対照】1枚ずつ間隔をあけて追加すると、走査は複数回になる', async ()=> {
	const ws = workspace.workspaceFolders?.[0]?.uri.fsPath;
	if (! ws) throw new Error('ワークスペースが開かれていない');
	const src = `${extensions.getExtension(EXT_ID)?.extensionPath ?? ''}/test/mat/_yesno.png`;

	await sleep(2000);
	api.clearTrace();

	for (const i of [4, 5]) {
		copyFileSync(src, `${ws}/doc/prj/pic/ctrl_${String(i)}.png`);
		await sleep(2500);	// 500ms + 300ms のデバウンスを跨ぐ間隔
	}
	await sleep(1500);

	const h = api.getTraceCnt();
	console.log(`  trace: ${JSON.stringify(h)}`);
	ge(nReq(h), 2, '再走査を頼んだ回数（まとまらないはず）');
});


// 変名は FS 監視の del + cre だけで購読者へ流れる（lasyPathJson() は
// 「監視の CRE/DEL ハンドラ」側にある）。§3.8 (D)：かつて `onDidRenameFiles`
// も購読しており、エディタ主導の変名（(2)）だけ二重に発火していたが、
// 2026-09-13 に購読を削除。(1)(2) が同一の結果になることを確認する
it('ファイル変名で path.json 再生成と全走査は起きる。経路が違っても結果は同一', async ()=> {
	const ws = workspace.workspaceFolders?.[0]?.uri.fsPath;
	if (! ws) throw new Error('ワークスペースが開かれていない');
	const ext = `${extensions.getExtension(EXT_ID)?.extensionPath ?? ''}/test/mat`;

	// 対象を1つ置いて落ち着かせる
	copyFileSync(`${ext}/_yesno.png`, `${ws}/doc/prj/pic/ren_before.png`);
	await sleep(4000);
	api.clearTrace();

	// (1) workspace.fs.rename … ファイルシステム操作
	await workspace.fs.rename(
		Uri.file(`${ws}/doc/prj/pic/ren_before.png`),
		Uri.file(`${ws}/doc/prj/pic/ren_after.png`),
		{overwrite: true},
	);
	await sleep(4000);
	const h1 = api.getTraceCnt();
	console.log(`  (1) workspace.fs.rename : ${JSON.stringify(h1)}`);

	// (2) WorkspaceEdit.renameFile … エディタ主導（かつて二重発火していた経路）
	api.clearTrace();
	const we = new WorkspaceEdit();
	we.renameFile(
		Uri.file(`${ws}/doc/prj/pic/ren_after.png`),
		Uri.file(`${ws}/doc/prj/pic/ren_edit.png`),
		{overwrite: true},
	);
	await workspace.applyEdit(we);
	await sleep(4000);
	const h2 = api.getTraceCnt();
	console.log(`  (2) WorkspaceEdit.rename: ${JSON.stringify(h2)}`);

	eq(h1['watch.cre'], 1, '(1) watch.cre');
	eq(h1['watch.del'], 1, '(1) watch.del');
	eq(h2['watch.cre'], 1, '(2) watch.cre（二重発火なら2になる）');
	eq(h2['watch.del'], 1, '(2) watch.del（二重発火なら2になる）');
	eq(h2['watch.rename'] ?? 0, 0, '(2) watch.rename（onDidRenameFiles 購読は削除済み）');
});


// 「エクスプローラー操作」と「外部（fs）操作」で発火イベントが違うのでは、という
// 疑いの検証。操作方法ごとに、どの監視イベントが飛ぶかを表にする。
// ⚠️ 落とさない（仕様を記録するのが目的）。VSCode の版で変わりうる
it('【調査】操作方法ごとの発火イベント一覧', async ()=> {
	const ws = workspace.workspaceFolders?.[0]?.uri.fsPath;
	if (! ws) throw new Error('ワークスペースが開かれていない');
	const ext = `${extensions.getExtension(EXT_ID)?.extensionPath ?? ''}/test/mat`;
	const pic = `${ws}/doc/prj/pic`;
	const src = readFileSync(`${ext}/_yesno.png`);

	const aRow: [string, string][] = [];
	async function step(nm: string, fnc: ()=> Promise<void>) {
		api.clearTrace();
		await fnc();
		await sleep(3500);
		const h = api.getTraceCnt();
		const w = Object.entries(h)
			.filter(([k])=> k.startsWith('watch.'))
			.map(([k, v])=> `${k.slice(6)}:${String(v)}`).join(' ') || '(なし)';
		aRow.push([nm, `${w}  → 再走査:${String(nReq(h))}`]);
	}

	await sleep(3000);

	// --- 外部操作（Node の fs。fs-extra も同じ）---
	await step('外部 追加 (writeFileSync)', async ()=> {
		writeFileSync(`${pic}/m1.png`, src); await Promise.resolve();
	});
	await step('外部 変更 (writeFileSync 上書き)', async ()=> {
		writeFileSync(`${pic}/m1.png`, src); await Promise.resolve();
	});
	await step('外部 変名 (renameSync)', async ()=> {
		renameSync(`${pic}/m1.png`, `${pic}/m2.png`); await Promise.resolve();
	});
	await step('外部 削除 (unlinkSync)', async ()=> {
		unlinkSync(`${pic}/m2.png`); await Promise.resolve();
	});

	// --- VSCode の workspace.fs ---
	await step('VSCode 追加 (workspace.fs.writeFile)', async ()=> {
		await workspace.fs.writeFile(Uri.file(`${pic}/v1.png`), src);
	});
	await step('VSCode 変名 (workspace.fs.rename)', async ()=> {
		await workspace.fs.rename(Uri.file(`${pic}/v1.png`), Uri.file(`${pic}/v2.png`), {overwrite: true});
	});
	await step('VSCode 削除 (workspace.fs.delete)', async ()=> {
		await workspace.fs.delete(Uri.file(`${pic}/v2.png`));
	});

	// --- エディタ主導（WorkspaceEdit。エクスプローラーの操作はこの経路）---
	await step('エディタ 変名 (WorkspaceEdit.renameFile)', async ()=> {
		writeFileSync(`${pic}/e1.png`, src);
		await sleep(2500);
		api.clearTrace();
		const we = new WorkspaceEdit();
		we.renameFile(Uri.file(`${pic}/e1.png`), Uri.file(`${pic}/e2.png`), {overwrite: true});
		await workspace.applyEdit(we);
	});
	await step('エディタ 削除 (WorkspaceEdit.deleteFile)', async ()=> {
		const we = new WorkspaceEdit();
		we.deleteFile(Uri.file(`${pic}/e2.png`));
		await workspace.applyEdit(we);
	});

	console.log('  ── 操作方法ごとの発火イベント ──');
	for (const [nm, v] of aRow) console.log(`    ${nm.padEnd(38)} ${v}`);
});


// (F) path.json が変わらない追加では、LSP の全再パースを起こさない
it('path.json が変わらない変更では全走査しない', async ()=> {
	const ws = workspace.workspaceFolders?.[0]?.uri.fsPath;
	if (! ws) throw new Error('ワークスペースが開かれていない');

	await sleep(3000);
	api.clearTrace();

	// WfbOptFont が見る拡張子（updPathJson=true）だが、内容だけの上書き。
	// 既にある setting.sn を書き換える → 存在は変わらないので path.json も同一
	writeFileSync(`${ws}/doc/prj/script/setting.sn`,
		`[title text="テスト${String(Date.now())}"]\n`);
	await sleep(4000);

	const h = api.getTraceCnt();
	console.log(`  trace: ${JSON.stringify(h)}`);
	// 内容変更なので CRE/DEL は飛ばない＝そもそも updPathJson が走らない想定
	eq(nReq(h), 0, '内容だけの変更での再走査');
});

// (F) の短絡が実際に効く例：追加してすぐ消すと、500ms のデバウンスで
// updPathJson は1回だけ走り、その時点の path.json は元と同一になる
it('追加してすぐ消すと path.json は同一で、全走査しない', async ()=> {
	const ws = workspace.workspaceFolders?.[0]?.uri.fsPath;
	if (! ws) throw new Error('ワークスペースが開かれていない');
	const ext = `${extensions.getExtension(EXT_ID)?.extensionPath ?? ''}/test/mat`;

	await sleep(3000);
	api.clearTrace();

	const fp = `${ws}/doc/prj/pic/blink.png`;
	copyFileSync(`${ext}/_yesno.png`, fp);
	await sleep(60);		// 500ms のデバウンス内に消す。負荷が高いと 150ms では追加と削除の通知が別々に届き、二度走ることがあった
	unlinkSync(fp);
	await sleep(4000);

	const h = api.getTraceCnt();
	console.log(`  trace: ${JSON.stringify(h)}`);
	// 通知の届き方（デバウンスに収まるか）は負荷で変わるので、回数は 1 以上とする。
	// 守るのは「走査しても必ず元と同一」と「全走査しない」こと
	ge(h['path.json.同一'] ?? 0, 1, 'path.json が同一と判定された回数');
	eq(nReq(h), 0, '再走査の回数（短絡が効いていれば0）');
});

it('大文字の拡張子は、path.json では小文字のキーになる（パスはそのまま）', async ()=> {
	const ws = workspace.workspaceFolders?.[0]?.uri.fsPath;
	if (! ws) throw new Error('ワークスペースが開かれていない');
	const ext = `${extensions.getExtension(EXT_ID)?.extensionPath ?? ''}/test/mat`;

	const fp = `${ws}/doc/prj/pic/upper.PNG`;
	copyFileSync(`${ext}/_yesno.png`, fp);
	await sleep(4000);
	const {upper} = <{[fn: string]: {[ext: string]: string | number}}>JSON.parse(readFileSync(`${ws}/doc/prj/path.json`, 'utf8'));
	unlinkSync(fp);
	await sleep(4000);

	eq(upper?.png === 'pic/upper.PNG' ?1 :0, 1, `台帳の中身 ${JSON.stringify(upper)}`);
});

// §3.7 の「支配的なのは LSP 側の全再パース」という見立てを実測で確かめる。
// 全走査.ms = 走査依頼から analyze_inf まで（本体の読み取り＋往復＋LSP の再パース）
// scanSrc.ms = そのうち本体がファイルを読んで文字コードを見るまで
// ⚠️ 落とさない（数字を記録するのが目的）。マシン・VSCode の版で変わる
it('【調査】全走査は何 ms か（本体の読み取り vs LSP の再パース）', async ()=> {
	const ws = workspace.workspaceFolders?.[0]?.uri.fsPath;
	if (! ws) throw new Error('ワークスペースが開かれていない');
	const ext = `${extensions.getExtension(EXT_ID)?.extensionPath ?? ''}/test/mat`;

	// ⚠️ フィクスチャは 4ファイル / 674バイトしかない。実プロジェクトは
	// 18〜26ファイル / 220〜260KB（手元の全作品を計測）なので、そのままでは
	// 桁が違って判断に使えない。**実規模のスクリプトを一時的に置いてから測る**
	// ⚠️ ラベル・マクロ名は**ファイル内で重複させない**。同名を繰り返すと
	// ラベル重複／マクロ重複の診断が大量に出て、実プロジェクトではありえない
	// 負荷を測ることになる（一度それで 248ms という数字を出しかけた）
	const aFpTmp: string[] = [];
	for (let i = 0; i < 25; ++i) {
		const a = [
			`[macro name=m_perf${String(i)} nowarn_unused=true]`,
			'[ws buf=VOICE canskip=true stop=false][wq][l]',
			'[endmacro]',
		];
		for (let j = 0; j < 100; ++j) {		// 1ファイル約 9KB
			a.push(
				`*sec${String(j)}`,
				'[grp bg=white time=2000 sys_menu=false b_alpha=0]',
				'　テスト本文です。ここは実プロジェクトと同じくらいの分量にしています。[l][r]',
				'　二行目の本文。タグと地の文が混ざる実際の書かれ方に寄せています。[l][r]',
				`[if exp="const.sn.isDebugger"][jump label=*sec${String(j)}][endif]`,
				'',
			);
		}
		const fp = `${ws}/doc/prj/script/perf${String(i)}.sn`;
		writeFileSync(fp, a.join('\n'));
		aFpTmp.push(fp);
	}
	await sleep(6000);		// 追加ぶんの走査が落ち着くまで
	api.clearTrace();

	// 画像の追加・削除で path.json を実際に変えて、全走査を起こす
	for (let i = 0; i < 4; ++i) {
		const fp = `${ws}/doc/prj/pic/perf${String(i)}.png`;
		copyFileSync(`${ext}/_yesno.png`, fp);
		await sleep(2500);
		unlinkSync(fp);
		await sleep(2500);
	}
	for (const fp of aFpTmp) {try {unlinkSync(fp)} catch { /* 消えていてもよい */ }}

	const hMs = api.getTraceMs();
	const stat = (a: number[] = [])=> a.length === 0
		? '(記録なし)'
		: `${String(a.length)}回  中央値 ${String(a.slice().sort((x, y)=> x -y)[a.length >>1])
			} ms  最小 ${String(Math.min(...a))} / 最大 ${String(Math.max(...a))}`;

	console.log('  ── 全走査の所要時間 ──');
	console.log(`    全走査.ms   ${stat(hMs['全走査.ms'])}`);
	console.log(`    scanSrc.ms  ${stat(hMs['scanSrc.ms'])}`);
	console.log('  ── うち LSP 側の内訳（§3.7 の「内訳の測定」）──');
	for (const [k, nm] of [
		['S.init.ms',  '状態の作り直し(scanInitAll+updPath)'],
		['S.parse.ms', 'パース(resolveScript)             '],
		['S.scan.ms',  '検証(scanScript)                  '],
		['S.nfd.ms',   'scanNFD                           '],
		['S.diag.ms',  'addDiag                           '],
		['S.job.ms',   '遅延検証(scanEnd 内 aEndingJob)   '],
		['S.end.ms',   'scanEnd の残り(集約・一覧・スニペット)'],
	]) console.log(`    ${nm ?? ''} ${stat(hMs[k ?? ''])}`);

	const a全 = hMs['全走査.ms'] ?? [];
	const aScan = hMs['scanSrc.ms'] ?? [];
	if (a全.length === 0) throw new Error('全走査が一度も起きていない（測れていない）');
	const m全 = a全.reduce((s, v)=> s +v, 0) /a全.length;
	const mScan = aScan.reduce((s, v)=> s +v, 0) /(aScan.length || 1);
	console.log(`    ⇒ 本体の読み取りは全体の ${(mScan /m全 *100).toFixed(1)}%`
		+ `（残り ${(m全 -mScan).toFixed(1)} ms が往復＋LSP の再パース）`);
});


// 暗号化なしのプロジェクトで、起動前からあった素材のフォルダを消したとき、
// 中の各ファイルへ擬似的な削除イベントが発火するか（WatchFile.ts の #seqDidDelete）。
// 起動時の HDiff.init() が「doc_crypto に実体が無い項目」を全部消すと、
// 起動後に触っていないファイルは diff に残らず、発火しない。
// フィクスチャは起動前から doc/prj/pre/{a,b}.png と、空の src/diff.json を持つ（mkFixture の preExisting）
it('暗号化なしで、起動前からあるフォルダを消すと、中の各ファイルに削除が発火する', async ()=> {
	const ws = workspace.workspaceFolders?.[0]?.uri.fsPath;
	if (! ws) throw new Error('ワークスペースが開かれていない');

	await sleep(3000);
	api.clearTrace();

	rmSync(`${ws}/doc/prj/pre`, {recursive: true, force: true});
	await sleep(4000);

	const h = api.getTraceCnt();
	console.log(`  trace: ${JSON.stringify(h)}`);
	if ((h['watch.del.fld'] ?? 0) < 2) throw new Error(`擬似削除イベントが 2 件（a.png・b.png）以上発火していない: ${String(h['watch.del.fld'] ?? 0)} 件`);
});


// ジャンプ系の属性の診断。label だけでなく onenter・onleave も、それぞれの値を調べる
it('飛び先の誤り（無いラベル・* の付け忘れ・[event] の無いファイル）を診断し、正しい指定にはリンクを張る', async ()=> {
	const ws = workspace.workspaceFolders?.[0]?.uri.fsPath;
	if (! ws) throw new Error('ワークスペースが開かれていない');

	const fp = `${ws}/doc/prj/script/chk_label.sn`;
	writeFileSync(fp, '');
	await sleep(4000);	// path.json に載ってから中身を書く（自分のファイル内のラベルも調べられるように）
	// 閉じたファイルの書き換えは再走査されないので、開いて編集する
	const uri = Uri.file(fp);
	const doc = await workspace.openTextDocument(uri);
	const we = new WorkspaceEdit();
	we.insert(uri, new Position(0, 0), [
		'*ok',
		'[button text=a label=*ok onenter=*nai_enter]',
		'[link label=*ok onleave=*nai_leave]',
		'[event key=a label=noaster]',
		'[event key=a fn=nai_file label=*ok]',
		'[event key=a label=*nai_event]',
		// 以下は誤りではない
		'[button text=a label=*ok onenter=*ok onleave=*ok]',
		'[event key=a fn=main label=*start]',
		'[event key=a del=true]',
		'[macro name=m_chk]',
		'[call fn=%fn|chk_label label=%label|null]',
		'[endmacro]',
		'[m_chk]',
		'[s]',
		'',
	].join('\n'));
	await workspace.applyEdit(we);
	await sleep(5000);

	const got = languages.getDiagnostics(uri)
		.map(d=> `${String(d.range.start.line +1)} ${d.message}`)
		.sort();
	// 同じ飛び先を何度指しても、属性ごとにリンクが付く
	const links = (await commands.executeCommand<DocumentLink[]>('vscode.executeLinkProvider', uri))
		.map(l=> `${String(l.range.start.line +1)} ${doc.getText(l.range)}`)
		.sort();
	await doc.save();	// 未保存のまま消さない
	unlinkSync(fp);
	eq(got, [
		'2 Label *nai_enter does not exist',
		'3 Label *nai_leave does not exist',
		'4 Label noaster must start with *',
		'5 Attribute fn (script file): nai_file not found',
		'6 Label *nai_event does not exist',
	], '診断');
	eq(links, [
		'2 label=*ok',
		'3 label=*ok',
		'7 label=*ok',
		'7 onenter=*ok',
		'7 onleave=*ok',
		'8 fn=main',
		'8 label=*start',
	].sort(), 'リンク');
});


// 走査は「何が起きたか」ではなく「内容が変わったか」で決まる。
// 閉じているスクリプトを外部ツール（git・別エディタ・AI）が書き換えても拾うこと
it('閉じているスクリプトの外部変更を走査し、同じ内容の書き直しでは走査しない', async ()=> {
	const ws = workspace.workspaceFolders?.[0]?.uri.fsPath;
	if (! ws) throw new Error('ワークスペースが開かれていない');
	const fp = `${ws}/doc/prj/script/outside.sn`;
	const write = async (s: string)=> {
		api.clearTrace();
		writeFileSync(fp, s);
		await sleep(2500);
		const h = api.getTraceCnt();
		console.log(`  trace: ${JSON.stringify(h)}`);
		return h;
	};

	await sleep(2500);
	ge((await write('*a\nそと[s]\n')).analyze_inf ?? 0, 1, '追加で走査');
	eq((await write('*a\nそとから[s]\n')).analyze_inf ?? 0, 1, '変更で走査');
	const h = await write('*a\nそとから[s]\n');
	eq(h['upd_scr.send'] ?? 0, 1, '知らせは送る');
	eq(h.analyze_inf ?? 0, 0, '同じ内容なら走査しない');

	api.clearTrace();
	unlinkSync(fp);
	await sleep(2500);
	ge(api.getTraceCnt().analyze_inf ?? 0, 1, '削除で走査');

	// 2階層以上のフォルダは、中のファイル単位のイベントが来ないことがある
	const fld = `${ws}/doc/prj/script/ch1`;
	mkdirSync(fld, {recursive: true});
	writeFileSync(`${fld}/deep.sn`, '*a\nふかい[s]\n');
	await sleep(2500);
	api.clearTrace();
	rmSync(fld, {recursive: true});
	await sleep(2500);
	ge(api.getTraceCnt().analyze_inf ?? 0, 1, '入れ子フォルダの削除で走査');
});

// 本体はフォントの警告を作り直すたび、言語サーバーへ送り返す必要がある。
// 送らないと、サーバーが古い警告を足し直し続ける
it('未保存の編集でフォント名を直すと、「フォントが無い」警告が消える', async ()=> {
	const ws = workspace.workspaceFolders?.[0]?.uri.fsPath;
	if (! ws) throw new Error('ワークスペースが開かれていない');
	const uri = Uri.file(`${ws}/doc/prj/script/main.sn`);
	const doc = await workspace.openTextDocument(uri);
	const org = doc.getText();
	const rewrite = async (s: string)=> {
		const we = new WorkspaceEdit;
		we.replace(uri, new Range(doc.positionAt(0), doc.positionAt(doc.getText().length)), s);
		await workspace.applyEdit(we);
		await sleep(3000);	// 入力の待ち合わせと走査
	};
	const has = ()=> languages.getDiagnostics(uri).some(d=> d.message.includes('NoSuchFont'));

	try {
		await rewrite(org +'[span style="font-family: NoSuchFont;"]字[span]\n');
		eq(has(), true, '警告が出る');
		await rewrite(org);
		eq(has(), false, '直したら消える');
	}
	finally {await commands.executeCommand('workbench.action.files.revert')}
});


// 最適化を元に戻すと退避元（src/prj_base/）のファイルが無くなる。その削除の知らせで、
// doc/prj/ の同名素材の暗号化版と diff.json の記録を消してはいけない
it('退避元の素材が消えても、同名の doc/prj の素材の記録は残る', async ()=> {
	const ws = workspace.workspaceFolders?.[0]?.uri.fsPath;
	if (! ws) throw new Error('ワークスペースが開かれていない');
	const ext = `${extensions.getExtension(EXT_ID)?.extensionPath ?? ''}/test/mat`;
	const has = ()=> 'pic/keep.png' in <{[pp: string]: unknown}>JSON.parse(readFileSync(`${ws}/src/diff.json`, 'utf8'));

	mkdirSync(`${ws}/src/prj_base/pic`, {recursive: true});
	copyFileSync(`${ext}/_yesno.png`, `${ws}/src/prj_base/pic/keep.png`);
	await sleep(2000);
	copyFileSync(`${ext}/_yesno.png`, `${ws}/doc/prj/pic/keep.png`);
	await sleep(3000);
	eq(has(), true, '追加した素材が記録される');

	api.clearTrace();
	unlinkSync(`${ws}/src/prj_base/pic/keep.png`);
	await sleep(3000);
	ge(api.getTraceCnt()['watch.del'] ?? 0, 1, '退避元の削除が監視に届く');
	eq(has(), true, 'doc/prj の素材の記録が残る');
});


// 改竄検査のハッシュは、エンジン（bluesnovel の ConfigBase.ts）が読むキーの形で path.json に載せる。
// 内容を変えただけでも作り直さないと、暗号化したアプリが起動できなくなる
it('js の改竄検査ハッシュが path.json に載り、内容を変えると更新される', async ()=> {
	const ws = workspace.workspaceFolders?.[0]?.uri.fsPath;
	if (! ws) throw new Error('ワークスペースが開かれていない');
	const exts = ()=> (<{[fn: string]: {[ext: string]: string}}>JSON.parse(readFileSync(`${ws}/doc/prj/path.json`, 'utf8'))).tamper ?? {};

	writeFileSync(`${ws}/doc/prj/script/tamper.js`, 'const a = 1;\n');
	await sleep(3000);
	const h1 = exts()[':js:tamper:id'];
	eq(exts()[':js'], 'script/tamper.js', '検査するファイルのパス');
	eq(typeof h1, 'string', 'ハッシュがある');

	writeFileSync(`${ws}/doc/prj/script/tamper.js`, 'const a = 2;\n');
	await sleep(3000);
	eq(exts()[':js:tamper:id'] === h1, false, '内容を変えるとハッシュが変わる');
});


// 中身ごと移し入れたフォルダは、ファイル単位のイベントが来ない。その場合も暗号化版（の記録）を作る
it('中身ごと移し入れたフォルダの素材も記録される', async ()=> {
	const ws = workspace.workspaceFolders?.[0]?.uri.fsPath;
	if (! ws) throw new Error('ワークスペースが開かれていない');

	mkdirSync(`${ws}/moved_src`, {recursive: true});
	writeFileSync(`${ws}/moved_src/moved.js`, 'const m = 1;\n');
	renameSync(`${ws}/moved_src`, `${ws}/doc/prj/moved`);
	await sleep(4000);
	const diff = <{[pp: string]: unknown}>JSON.parse(readFileSync(`${ws}/src/diff.json`, 'utf8'));
	eq('moved/moved.js' in diff, true, '移し入れたファイルが記録される');
});
