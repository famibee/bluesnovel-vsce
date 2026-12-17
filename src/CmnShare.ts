/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2019-2026 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

/**
 * 拡張機能本体と LSP（server/src）が共有する、**入出力を持たない**部分。
 *
 * ⚠️ このファイルに `fs` / `fs-extra` / `node:path` / `child_process` / `vscode` を
 * import してはいけない。
 *
 * 理由：LSP は解析専用で I/O を持たない方針だが、以前は LSP が `CmnLib.ts` を
 * import していたため、**一度も呼ばない fs-extra 一式が LSP のモジュールグラフに
 * 入っていた**（入力 114 → 78 ファイル）。出力バイト数は esbuild が
 * tree-shaking で既に 0 にしていたので変わらないが、境界が甘いと I/O が紛れ込む。
 * 実際に web.ts を読む判定処理が LSP に入りかけた（v4.31.2 で差し戻し）。
 *
 * 本体側だけで使う I/O 付きのものは CmnLib.ts に置くこと。
 * CmnLib.ts はここを再 export するので、本体側の import は従来どおり書ける
 */

export function int(o: unknown): number {return parseInt(String(o), 10)}
export function uint(o: unknown): number {
	const v = parseInt(String(o), 10);
	return v < 0 ? -v : v;
}

export	const	REG_SCRIPT	= /\.ss?n$/;
// 走査の対象にしないファイル・フォルダ
export	const	REG_SYS_FN	= /^(_notes|Icon\r|\.[^/]+|[^/]+\.(db|ini|git))$/;
	// 6 matches (144 steps, 0.1ms)【\n 入注意】 https://regex101.com/r/uFkUrb/1

export const is_win = process.platform === 'win32';
export const is_mac = process.platform === 'darwin';
//const is_linux = process.platform === 'linux';


// =============== LSP
export const REQ_ID = ':SKYNovel:';	// これは server/src/LangSrv.ts に置くの禁止


// =============== パス
export type WORKSPACE_PATH	= string;	// doc/prj/script/main.sn
export type PROJECT_PATH	= string;	// script/main.sn
// win: c:/[user]/.../[prj]/doc/prj/script/main.sn （ドライブ付き・'/'区切りが正）
// mac: /[user]/.../[prj]/doc/prj/script/main.sn
// ⚠️ 生の string を渡すと型エラーになる。必ず normFp() を通すこと
export type FULL_PATH		= string & {readonly __brand: 'FULL_PATH'};

/**
 * `Uri.fsPath` / `URI.fsPath`（vscode-uri）から FULL_PATH を作る、唯一の入口。
 * Windows の `fsPath` はバックスラッシュ区切り（例 `c:\Users\x\ws`）なので
 * `/` 区切りに正規化する。**`.path` ではなく `.fsPath` を渡すこと**
 * （`.fsPath` はドライブ文字が小文字に統一されるが `.path` は揺れる）
 */
export const normFp = is_win
	? (fsPath: string): FULL_PATH=> <FULL_PATH>fsPath.replaceAll('\\', '/')
	: (fsPath: string): FULL_PATH=> <FULL_PATH>fsPath;

/** fp が dir 配下か（区切りを見た判定。前方一致だけの判定はしないこと） */
export function isUnderPath(fp: FULL_PATH, dir: FULL_PATH): boolean {
	const d = <FULL_PATH>(dir.endsWith('/') ? dir : dir +'/');
	return fp === d.slice(0, -1) || fp.startsWith(d);
}

/**
 * fp 配下とみなせる候補（entries の key）のうち、最も深い（文字列長が最長の）
 * ものを1つ返す。入れ子のワークスペース（`/work` と `/work/sub` の両方を開く）
 * では複数の key が isUnderPath を満たすため、`find()` の早い者勝ちだと
 * 外側が先に当たって内側の結果を返せない（src/docs/multiroot.md 不具合6）
 */
export function longestUnderPath<T>(fp: FULL_PATH, entries: Iterable<readonly [FULL_PATH, T]>): T | undefined {
	let best: readonly [FULL_PATH, T] | undefined;
	for (const e of entries) {
		if (! isUnderPath(fp, e[0])) continue;
		if (! best || e[0].length > best[0].length) best = e;
	}
	return best?.[1];
}

/**
 * 拡張子を除いたファイル名。`basename(path, extname(path))` と同じ結果を返すが、
 * `node:path` を使わない（このファイルの方針。上のコメント参照）。
 * Windows の区切り「\」も見る（node の win32 版と同じ扱い）
 */
export	function getFn(path: string) {
	const p = path.replace(/[/\\]+$/, '');	// 末尾の区切りを落とす
	const fn = p.slice(Math.max(p.lastIndexOf('/'), p.lastIndexOf('\\')) +1);
	const i = fn.lastIndexOf('.');
	return i > 0 ?fn.slice(0, i) :fn;	// 先頭の「.」は拡張子とみなさない
}


/** 依存の指定が、版ではなく参照先（file: link: workspace: git の URL・相対や絶対のパスなど）か */
export function isRefSpec(spec: string) {return /[:/]|^\./.test(spec)}
/** 版番号一つの指定（x.y.z。範囲やタグ名は含まない） */
export function isVerNum(spec: string) {return /^\d+\.\d+\.\d+(?:-[\w.-]+)?(?:\+[\w.-]+)?$/.test(spec)}

/** 文字列を、String.replace の置換文字列へそのまま埋め込めるようにする（`$` を無効化） */
export function escRep(s: string) {return s.replaceAll('$', '$$$$')}
/**
 * setting.sn の `&名前 = 値` へ値を書き込むときの囲み文字を選ぶ。
 * 読み込み側（REG_SN2TEMP）は値を「"…"」「'…'」「#…#」または空白・; を含まない裸の文字列として読むので、
 * 値に含まれない囲み文字を選ばないと、次に読んだとき値が途中で切れる。
 * @param orig 元の行が使っていた囲み文字（裸なら ''）。使えるなら優先する
 * @return 囲み文字（裸なら ''）。どれも使えなければ null（呼び出し側で書き込まず、利用者へ知らせる）
 */
export function pickSnQuote(val: string, orig = ''): string | null {
	if (val === '') return orig || '"';	// 裸で書くと値が無くなり、以後は書き換えられないので必ず囲む
	if (/[\r\n]/.test(val)) return null;	// 1行に収まらない

	const needQuote = /[\s;]/.test(val) || /^["'#]/.test(val);
	if (orig === '' && ! needQuote) return '';

	for (const q of [orig, '"', '\'', '#']) {
		if (q !== '' && ! val.includes(q)) return q;
	}
	return null;
}

/** JSON や JS の二重引用符の中へ埋め込めるようにする（引用符は含まない） */
export function escJsonStr(s: string) {return JSON.stringify(s).slice(1, -1)}

/** プロジェクトフォルダ名として使えるか。半角英数記号で、パスに使えない記号は除く */
export function isPrjFldName(nm: string) {
	return /^[!-~¥]+$/.test(nm)
	&& ! /[\\/:*?"<>|]/.test(nm)
	&& ! /^\.+$/.test(nm);
}


//MARK: 「このアプリについて」で使うファイルを build.files へ
/**
 * main.ts が実パスで参照しているのに package.json の build.files に無いファイルを足す。
 * @returns 書き換え後の package.json。変更しない場合は undefined
 */
export function addAboutFiles(sPkg: string, sMain: string): string | undefined {
	const o = <{build?: {files?: unknown}}>parseJson(sPkg, 'package.json');
	const files = o.build?.files;
	if (! Array.isArray(files)) return undefined;
	// 含める指定の文字列が一つも無いと、electron-builder は全ファイル（**/*）を対象にする。
	// そこへ足すと、足した分しか入らなくなる
	if (! files.some(v=> typeof v === 'string' && ! v.startsWith('!'))) return undefined;

	const aAdd = ['doc/icon.png', 'src/main/about-window.css'].filter(fn=>
		! files.includes(fn)
		&& (sMain.includes(`'../../${fn}'`) || sMain.includes(`"../../${fn}"`))
	);
	if (aAdd.length === 0) return undefined;

	files.push(...aAdd);
	return strPkgJson(o, sPkg);
}


//MARK: アプリ生成前の electron-builder の引き上げ
/**
 * package.json の electron-builder が無いか 26.18.0 未満なら true。
 * 版が読み取れない指定（latest など）や、package.json が解析できない場合も true
 */
export function needInstEB(sPkg: string): boolean {
	let ver: unknown;
	try {
		ver = (<{devDependencies?: {[nm: string]: unknown}}>parseJson(sPkg, 'package.json'))
			.devDependencies?.['electron-builder'];
	}
	catch {return true}
	if (typeof ver !== 'string') return true;

	const m = /^(?:\^|~|>=|=)?\s*v?(\d+)(?:\.(\d+))?/.exec(ver);
	if (! m) return true;

	const major = Number(m[1]);
	return major < 26 || major === 26 && Number(m[2] ?? 0) < 18;
}


//MARK: 改行コード
/** CRLF のテキストか。混在している場合は多い方 */
function isCrlfTxt(txt: string): boolean {
	const crlf = txt.split('\r\n').length -1;
	return crlf > 0 && crlf *2 >= txt.split('\n').length -1;
}

/** BOM を除いて解析する。失敗した場合は、どのファイルかを付けて例外にする */
export function parseJson(txt: string, path: string): unknown {
	try {return JSON.parse(txt.replace(/^\uFEFF/, ''))}
	catch (e) {throw new Error(`${path}: ${String(e)}`, {cause: e})}
}

/** package.json の書き出し。元のインデント（無ければタブ）・改行コード・末尾改行を保つ */
export function strPkgJson(o: unknown, org: string): string {
	const indent = /^([ \t]+)"/m.exec(org)?.[1] ?? '\t';
	const ret = JSON.stringify(o, null, indent) + (org.endsWith('\n') ?'\n' :'');
	return isCrlfTxt(org) ?ret.replaceAll('\n', '\r\n') :ret;
}


//MARK: 改行コードを保つ置換
/**
 * CRLF のテキストは LF にしてから順に置換し、CRLF へ戻す。正規表現は `\n` で書けばよい。
 * 一致が無ければ元のテキストをそのまま返す
 */
export function replaceKeepEol(txt: string, a: [r: RegExp, rep: string | ((...m: string[])=> string)][]): string {
	const isCrlf = isCrlfTxt(txt);
	const lf = txt.replaceAll('\r\n', '\n');
	let ret = lf;
	for (const [r, rep] of a) ret = ret.replace(r, <string>rep);	// 関数も String.replace が受ける
	if (ret === lf) return txt;	// 改行の混在も含めて触らない

	return isCrlf ?ret.replaceAll('\n', '\r\n') :ret;
}


//MARK: main.ts の electron-vite → vite-plugin-electron 移行
/** 定型的な部分だけを書き換える。移行済み・該当しない箇所はそのまま */
export function migMainTs(txt: string): string {
	const head = replaceKeepEol(txt, [[
		/import \{resolve\} from 'node:path';\nimport \{electronApp, optimizer, is, platform\} from '@electron-toolkit\/utils';\nconst \{default: openAboutWindow\} = require\('about-window'\);/,
		`import {resolve, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {electronApp, optimizer, is, platform} from '@electron-toolkit/utils';

// vite-plugin-electron は main を ESM(.js) で出力するため、
// electron-vite が自動注入していた __dirname / require を自前で用意する
const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const {default: openAboutWindow} = require('about-window');`,
	]]);
	// 次の置換は __dirname を使うので、置換先より前で定義できていなければ行わない
	const iDir = head.search(/^const __dirname\b/m);
	const hasDir = iDir >= 0 && iDir < head.search(/^import icon_path\b/m);
	return replaceKeepEol(head, [
		...hasDir ?[<[RegExp, string]>[
			/\/\/ @ts-ignore\nimport icon_path from '\.\.\/\.\.\/doc\/icon\.png\?url&asset';\n\t\/\/ VSCode エラーが出るが、パッケージ版でも正しくアイコンが表示される\n\/\/ @ts-ignore\nimport css_path from '\.\.\/\.\.\/src\/main\/about-window\.css\?url&asset';\n\t\/\/ VSCode エラーが出るが、パッケージ版でも正しくcssが適用される/,
			`// electron-vite 固有の \`?url&asset\` クエリを廃止し、Node の実パスで解決する
const icon_path = resolve(__dirname, '../../doc/icon.png');
const css_path = resolve(__dirname, '../../src/main/about-window.css');`,
		]] :[],
		[/\/\/ HMR for renderer base on electron-vite cli\./, '// HMR for renderer base on vite-plugin-electron.'],
		[/process\.env\['ELECTRON_RENDERER_URL'\]/, 'process.env[\'VITE_DEV_SERVER_URL\']'],
	]);
}

/** 移行後の main.ts に手作業が要る場合の説明。不要なら '' */
export function chkMainTs(txt: string, isVitePlgElectron: boolean): string {
	if (! isVitePlgElectron) return txt.includes('process.env[\'VITE_DEV_SERVER_URL\']')
		?'main.ts が新しいビルド構成向けになっています。このままでは開発起動できないので、【ベース更新】を実行して下さい'
		:'';

	// コメントは見ない。'app://' などを壊さないよう、文字列は先に拾って残す
	const code = txt.replaceAll(/('(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`)|\/\*[\s\S]*?\*\/|\/\/.*$/gm, '$1');
	return /^import .+\?url&asset['"]/m.test(code)
	|| /\b__dirname\b/.test(code) && ! /\b(const|let|var) __dirname\b/.test(code)
	|| /\brequire(\.resolve)?\(/.test(code) && ! code.includes('createRequire')
		?'main.ts の一部を自動で書き換えられませんでした。`?url&asset` の import、定義の無い __dirname と require() を手作業で直して下さい'
		:'';
}
