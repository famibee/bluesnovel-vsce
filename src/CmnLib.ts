/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2018-2026 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */


// 入出力を持たない共有部分は CmnShare.ts に。本体側の import を従来どおりに
// 保つため、ここから再 export する（LSP は CmnShare.ts を直接 import すること）
export * from './CmnShare';
import type {FULL_PATH, WORKSPACE_PATH} from './CmnShare';
import {replaceKeepEol, REG_SYS_FN} from './CmnShare';


// =============== Global

let useBun = false;		// bun が使える環境か（chkBun/cnvPM のみが読む。他ファイルから直接は読まない）

/**
 * bun の有無を調べる。ActivityBar の環境確認と WorkSpaces.start（タスク生成前）が
 * どちらも必要とするので、結果を共有して二重に exec しない。
 * @param again refresh ボタンからの再確認では調べ直す
 */
export function chkBun(again = false): Promise<{ok: boolean, ver: string}> {
	if (again) pChkBun = undefined;
	if (! pChkBun) {
		const gen = ++genChkBun;
		pChkBun = new Promise(re=> exec('bun -v', (e, stdout)=> {
			// 調べ直しに追い越されたら、古い結果は使わず最新の結果を返す
			if (gen !== genChkBun) {void pChkBun?.then(re); return}

			useBun = ! e;	// あればタスクを bun / bunx で実行する
			re({ok: ! e, ver: stdout.trimEnd()});
		}));
	}
	return pChkBun;
}
let genChkBun = 0;
let pChkBun: Promise<{ok: boolean, ver: string}> | undefined;

/**
 * bun がある環境では npm / npx を bun / bunx に置き換える。
 * タスクのコマンド文字列は npm 前提で組み立て、ShellExecution へ渡す直前にここを通す
 */
export function cnvPM(cmd: string) {return ! useBun ? cmd : cmd
	.replaceAll(/(?<=^|\s)npm i -D (?=\S)/g, 'bun add -d ')	// bun は -D ではなく -d
	.replaceAll(/(?<=^|\s)npm (?:i|install)(?=\s|$)/g, 'bun i')
	.replaceAll(/(?<=^|\s)npm (update|run)(?=\s)/g, 'bun $1')
	.replaceAll(/(?<=^|\s)npx (?:--yes )?(?=\S)/g, 'bunx ')	// bunx は確認なしで取得する
}

/**
 * タスクの定義を作る。`task` は実行ごとに変える。同じ定義のタスクを重ねると、
 * VSCode は同じタスクとみなし、後の実行の完了イベントが届かない
 * （package.json の taskDefinitions で `task` を宣言していないと捨てられる）
 */
export function newTaskDef(type: string) {return {type, task: `${String(Date.now())}-${String(++seqTask)}`}}
let seqTask = 0;


/**
 * プロジェクトが BlueSNovel か（false なら SKYNovel）。
 *
 * `<src|core>/web.ts` の SysWeb の import 先で見分ける。ここは
 * 「利用者（ゲーム開発者）は触らない」運用のファイルなので判定に使える。
 * - SKYNovel   … `await import('@famibee/skynovel_esm/web')`
 * - BlueSNovel … `await import('@famibee/bluesnovel/web')`
 *
 * 依存が `file:../bluesnovel` のようなローカル参照でも import 先の文字列は
 * 変わらないので、パスに bluesnovel を含むかどうかだけを見る。
 * 読めない・見つからない場合は SKYNovel 扱い（従来の挙動）。
 *
 * 呼ぶのは拡張機能側（src/Project.ts の `is_blues`）だけ。LSP（server/src/LspWs.ts）は
 * このファイルを import できない（fs-extra 一式が混入する）ので、結果を
 * `ready` メッセージの `is_blues` で受け取る
 */
export function isBluesPrj(pathWs: WORKSPACE_PATH): boolean {
	for (const fld of ['src', 'core']) {	// 新テンプレは src、旧テンプレは core
		const fp = `${pathWs}/${fld}/web.ts`;
		try {
			if (! existsSync(fp)) continue;
			const txt = readFileSync(fp, {encoding: 'utf8'});
			const path = /\bSysWeb\b[\s\S]*?\bimport\s*\(\s*['"`]([^'"`]+)/.exec(txt)?.[1];
			return path?.includes('bluesnovel') ?? false;
		}
		catch (e: unknown) {console.error('fn:CmnLib.ts isBluesPrj %o', e)}
	}
	return false;
}

export	const docsel = {scheme: 'file', language: 'skynovel'};


export	type T_PKG_JSON = {
	name		: string
	version		: string
	productName	: string
	description	: string
	appId		: string
	appBundleId	: string
	appCopyright: string
	author		: string
	publisher	: string
	homepage	: string
	dependencies: {
		[pkg_nm: string]: string
	}
	devDependencies: {
		[pkg_nm: string]: string
	}
	scripts: {
		[scr_nm: string]: string
	}
	repository?: {
		type	: string
		url		: string
	}
	build: {
		appId		: string
		productName	: string
		artifactName: string
	}
}


// =============== WebView
import type {Uri, Webview} from 'vscode';
export function repWvUri(inp: string, wv: Webview, uriDoc: Uri): string {
	return inp
	.replaceAll('${webview.cspSource}', wv.cspSource)
	.replaceAll(/(href|src)="\.\//g, `$1="${String(wv.asWebviewUri(uriDoc))}/`);	// 必ず String() で
}

/**
 * HTML のテキストノード・属性値の両方に安全な最小限のエスケープ。
 * `.sn`/`.ssn` の本文・タグ引数など、**利用者が書いた文字列**を webview へ
 * テンプレートリテラルで埋め込む前に必ず通すこと（CodeQL js/xss 対応）
 */
export function escHtml(s: string): string {
	return s.replace(/[&<>"']/g, c=> (<{[c: string]: string}>{
		'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;',
	})[c] ?? c);
}

/**
 * 診断メッセージテンプレート（`hDiagL2s` 等）の `$` を、渡した値で先頭から順に埋める。
 * `String.replace('$', v)` を1回だけ呼ぶ旧実装は、テンプレートに `$` が複数あると
 * 2個目以降が置換されずに残る（CodeQL js/incomplete-sanitization 対応）。
 * `server/src/LspWs.ts` にも同名の関数が独立して存在する（vscode 型への依存を
 * 増やさないよう、あえて共有していない）
 */
export function fmtDiagMes(tmpl: string, ...vals: string[]): string {
	let i = 0;
	return tmpl.replace(/\$/g, ()=> vals[i++] ?? '$');
}


// =============== Project

/*
// console.log(`fn:Project.ts drop scheme:${scheme} fp:${fp}: uri:${uri.toString()}: path=${path}= fsPath-${uri.fsPath}-`);

fn:Project.ts drop scheme:file
	fp		:/Users/[]/doc/prj/rule:
	uri		:file:///Users/[]/doc/prj/rule:
	path	=/Users/[]/doc/prj/rule=
	fsPath	-/Users/[]/doc/prj/rule-

fn:Project.ts drop scheme:file
	fp		:/Users/[]/doc/prj/rule:
	uri		:file:///c%3A/Users/[]/doc/prj/rule:
	path	=/C:/Users/[]/doc/prj/rule=
	fsPath	-c:\Users\[]\doc\prj\rule-

	★ファイル、パス、名前空間の命名 - Win32 アプリ | Microsoft Learn https://learn.microsoft.com/en-us/windows/win32/fileio/naming-a-file#namespaces
		> ファイルI/Oにおいて、パス文字列の先頭に「\\?\」を付けると、Windows APIは文字列解析を一切行わず、それに続く文字列をファイルシステムに直接送信します。例えば、ファイルシステムが長いパスとファイル名をサポートしている場合、 Windows APIによって強制されるMAX_PATHの制限を超えることができます。
*/

import type {T_H_ADIAG} from '../server/src/LspWs';
export const hDiagL2s	:{[code_name: string]: T_H_ADIAG} = {
	ファイル重複: {
		mes	: 'The file [$] is duplicated in the project. This is not allowed because folders are searched across directories',
		sev	: 'W',
	},
	ファイル名合成文字: {
		mes	: 'Avoid composed characters such as dakuten (゛) and handakuten (゜) in file names. They cause trouble',
		sev	: 'W',
	},
	文字コード異常: {
		mes	: 'The character encoding is invalid ($). Use UTF8 or ASCII',
		sev	: 'E',
	},
}


// 階層フォルダ逐次処理
import {exec} from 'node:child_process';
import {readdirSync, existsSync, readFileSync, ensureFileSync, statSync, writeFileSync} from 'fs-extra';

/**
 * base の下の pp に当たる実在のパス。各階層を NFC に揃え、大文字小文字まで一致で探す。
 * mac と Windows の existsSync は、大文字小文字を区別しない
 */
export function findFp(base: string, pp: string): string | undefined {
	let fp = base.replace(/\/$/, '');
	for (const nm of pp.normalize('NFC').split('/')) {
		let real: string | undefined;
		try {real = readdirSync(fp).find(v=> v.normalize('NFC') === nm)}
		catch {return undefined}
		if (real === undefined) return undefined;

		fp += '/'+ real;
	}
	return fp;
}

/**
 * NFC に揃えたパス（treeProc などが返す）を、実在のパスへ戻す。
 * mac は NFC のままでも開けるが、Windows / Linux は名前の正規化形が違うと別物扱いなので、
 * NFD 名のファイル・フォルダを開けない。開ける間はそのまま返す
 */
export function realFp<T extends string>(fp: T): T {
	if (existsSync(fp)) return fp;

	return walkRealFp(fp) ?? fp;
}
/** 各階層を readdir して NFC で一致する実名を探す（存在確認の近道なし） */
export function walkRealFp<T extends string>(fp: T): T | undefined {
	// 呼び出し元は normFp 済み（'/' 区切り）のはずだが、'\' が混ざっても素通りしない
	const m = /^(\/|[A-Za-z]:\/)(.*)$/.exec(fp.replaceAll('\\', '/'));
	if (! m) return undefined;

	let cur = m[1] ?? '';
	for (const nm of (m[2] ?? '').normalize('NFC').split('/')) {
		if (nm === '') continue;
		let real: string | undefined;
		try {real = readdirSync(cur).find(v=> v.normalize('NFC') === nm)}
		catch {return undefined}
		if (real === undefined) return undefined;

		cur += (cur.endsWith('/') ?'' :'/') + real;
	}
	return <T>cur;
}

/** 中身を取り出して空にしてから1件ずつ処理する。1件の失敗で、残りや次回を止めない */
export function drainSet<T>(s: Set<T>, fnc: (v: T)=> void) {
	const a = [...s];
	s.clear();
	for (const v of a) {
		try {fnc(v)}
		catch (e: unknown) {console.error(`fn:CmnLib.ts drainSet ${String(v)} %o`, e)}
	}
}

// readdirSync の列挙順は OS・ファイルシステムで違う（Windows は名前順、mac はハッシュ順）。
// path.json のキー順などが環境で変わらないよう、コード単位（ロケール非依存）で並べる
const lsDir = (wd: string)=> readdirSync(wd, {withFileTypes: true})
	.map(d=> ({d, nm: d.name.normalize('NFC')}))	// mac は NFD のまま返すことがあり、並びが変わる
	.sort((a, b)=> a.nm < b.nm ?-1 :a.nm > b.nm ?1 :0)
	.map(({d})=> d);

// ⚠️ resolve() ではなく wd への単純連結にすること。resolve() は OS ネイティブの
// 区切り文字を使うため、Windows では wd が '/' 区切りでも結果に '\' が混ざる
// （呼び出し元の正規表現が '/' 前提のため、混ざると壊れる）
export function treeProc(wd: FULL_PATH, fnc: (fp: FULL_PATH)=> void) {
	const base = <FULL_PATH>(wd.endsWith('/') ? wd : wd +'/');
	for (const d of lsDir(wd)) {
		const nm = d.name.normalize('NFC');
		if (REG_SYS_FN.test(nm)) continue;
		const fp = <FULL_PATH>(base + nm);
		if (d.isDirectory()) {treeProc(fp, fnc); continue;}

		fnc(fp);
	}
}

export function foldProc(wd: FULL_PATH, fnc: (fp: FULL_PATH, nm: string)=> void, fncFld: (nm: string)=> void) {
	const base = <FULL_PATH>(wd.endsWith('/') ? wd : wd +'/');
	for (const d of lsDir(wd)) {
		const nm = d.name.normalize('NFC');
		if (REG_SYS_FN.test(nm)) continue;
		if (d.isDirectory()) {fncFld(nm); continue;}

		const fp = <FULL_PATH>(base + nm);
		fnc(fp, nm);
	}
}

export function replaceFile(src: FULL_PATH, r: RegExp, rep: string, verbose = true, dest = src): boolean {
	try {
		if (! existsSync(src)) {
			console.error(`No change, No replace src:${src}`);
			return false;
		}
		if (dest !== src) ensureFileSync(dest);	// これが無いとエラーになったので

		const txt = readFileSync(src, {encoding: 'utf8'});
		const ret = replaceKeepEol(txt, [[r, rep]]);
		if (txt !== ret) {writeFileSync(dest, ret); return true}

		if (verbose) console.error(`replaceFile fail by same:${src}`);
	}
	catch (e) {
		console.error(`replaceFile src:${src} %o`, e);
	}
	return false;
}

export function replaceRegsFile(src: FULL_PATH, a: [r: RegExp, rep: string | ((...m: string[])=> string)][], verbose = true, dest = src): boolean {
	try {
		if (! existsSync(src)) {
			console.error(`No change, No replace src:${src}`);
			return false;
		}
		if (dest !== src) ensureFileSync(dest);	// これが無いとエラーになったので

		const txt = readFileSync(src, {encoding: 'utf8'});
		const ret = replaceKeepEol(txt, a);
		if (txt !== ret) {writeFileSync(dest, ret); return true}

		if (verbose) console.error(`replaceRegsFile fail by same:${src}`);
	}
	catch (e) {
		console.error(`replaceRegsFile src:${src} %o`, e);
	}
	return false;
}


//MARK: ファイル新旧チェック
export function chkUpdate(path1: FULL_PATH, path2: FULL_PATH, doesnt_exist = true): boolean {
	// Node jsで始めるfilesystem3 | https://kawano-shuji.com/justdiary/2020/08/09/node-js%E3%81%A7%E5%A7%8B%E3%82%81%E3%82%8Bfilesystem3/
	if (! existsSync(path1)) {console.error(`chkUpdate err path1=${path1}=`); return false}
	if (! existsSync(path2)) return doesnt_exist;

	const s1 = statSync(path1, {bigint: true});
	const s2 = statSync(path2, {bigint: true});
	return s1.mtimeMs > s2.mtimeMs;
}


/*export	function argChk_Boolean(hash: any, name: string, def: boolean): boolean {
	if (! (name in hash)) return hash[name] = def;

	return hash[name] = chkBoolean(hash[name]);
}*/
export	function chkBoolean(v: unknown): boolean {
	if (v === null) return false;

	// eslint-disable-next-line @typescript-eslint/no-base-to-string
	const v2 = String(v);
	return v2 === 'false'? false : Boolean(v2);
}



// =============== EncryptorTransform
export type HArg = {
	タグ名?	: string;

	layer?	: string;	// レイヤ系
	class?	: string;
};
export type ITag = (hArg: HArg)=> boolean;

export type ILayerFactory = ()=> unknown;

export type PLUGIN_DECAB_RET = {
	ext_num	: number;
	ab		: ArrayBuffer;
};


// =============== Plugin
export type IPluginInitArg = {
//	getInfo(): T_PLUGIN_INFO;
//	addTag(tag_name: string, tag_fnc: ITag): void;
//	addLayCls(cls: string, fnc: ILayerFactory): void;
//	searchPath(fn: string, extptn?: string): string;
//	getVal(arg_name: string, def?: number | string): object;
//	resume(fnc?: ()=> void): void;
//	render(dsp: DisplayObject, renTx?: RenderTexture, clear?: boolean): void;
	setDec(fnc: (ext: string, tx: string)=> Promise<string>): void;
	setDecAB(fnc: (ab: ArrayBuffer)=> Promise<PLUGIN_DECAB_RET>): void;
	setEnc(fnc: (tx: string)=> Promise<string>): void;
	getStK(fnc: ()=> string): void;
	getHash(fnc: (str: string)=> string): void;

	tstDecryptInfo(): IDecryptInfo,		// 拡張機能のみに存在するテスト用
}

// BlueSNovel版：SKYNovelとの相違点は bluesnovel/src/sn/CmnInterface.ts のコメント参照
//	- getStK: Electron専用でセーブ暗号化をenc()一本化したBlueSNovelには消費先が無いため対象外
//	- setDecAB: ファイル名（path.jsonの論理名）を秘匿対象にしていないため、
//		{ext_num, ab}ではなく複号したArrayBuffer単体を返せばよい
export type IPluginInitArgBlues = Omit<IPluginInitArg, 'getStK' | 'setDecAB'> & {
	setDecAB(fnc: (ab: ArrayBuffer)=> Promise<ArrayBuffer>): void;
};

export type IDecryptInfo = {
	pass	: string;
	salt	: string;
	iv		: string;
	keySize	: number;
	ite		: number;
	stk		: string;
}


/**
 * 新テンプレート（Vite + Electron。ソースは src/）か。旧テンプレートは core/。
 * 拡張機能内の新旧の判定は、必ずこれを使う
 */
export function isNewTmp(pathWs: string) {return existsSync(`${pathWs}/src/plugin/`)}

/** Node.js / npm が無くても使える、作業フォルダの操作（PrjTreeItem の cmd） */
export const SET_CMD_NO_NPM: ReadonlySet<string> = new Set(['PrjSet', 'Crypto']);
