/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2026-2027 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

// AIRNovel プロジェクトの解析（移行ツールの段階1）。入力は読むだけで、何も変換しない。
// 設計は src/docs/airnovel-migration.md。vscode には依存しない

import {Grammar} from '../../server/src/Grammar';
import {AnalyzeTagArg} from '../AnalyzeTagArg';

import {existsSync, lstatSync, readdirSync, readFileSync, realpathSync, statSync} from 'node:fs';
import {chkQuote} from '../../server/src/chkQuote';
import {REG_NAME_KEY, REG_TEXT_KEY, splitTag} from './Rewrite';
import {tr} from './tr';
import {isAbsolute, join, relative, resolve, sep} from 'node:path';


// タグ辞書（md.json）のうち、使う分だけ
export type T_TAGDIC = {[tag: string]: {param?: {name: string}[]}};

export type T_POS = {fn: string; ln: number};

// body＝本文、own＝作品固有（残して変換）、tmpl＝テンプレートで置き換える
export type T_KIND = 'body' | 'own' | 'tmpl';

export type T_TAGUSE = {
	name	: string;
	type	: 'std' | 'macro' | 'unknown';
	cnt		: {[k in T_KIND]: number};
	pos		: T_POS[];		// 本文と作品固有の位置
	defined?: T_POS;		// マクロの定義位置
};

export type T_ISSUE = T_POS & {rule: string};

export type T_ANALYSIS = {
	window	: {width: number; height: number} | undefined;
	book	: {[nm: string]: string};
	files	: {
		total		: number;
		encrypted	: number;
		nfd			: number;
		missing		: string[];		// 平文が無い暗号化ファイル
	};
	scripts	: {[k in T_KIND]: number};
	tags	: T_TAGUSE[];
	issues	: T_ISSUE[];
};


const nfc = (s: string)=> s.normalize('NFC');
// search 指定が無いプロジェクトで、素材として数えないフォルダ
const REG_NOT_MAT = /^(\..*|Work|SDK|node_modules)$/;
// 変換で名前を見分けるフォルダ
const REG_KNOWN_DIR = /^(scenario|bgimage|fgimage|image|rule|bgm|sound|movie|font|menu|album|ssmenu|config|system|face)$/i;

// path が dir の中か（dir 自身も中）。文字列の前方一致にしない。Windows では、呼び出し元の
//	`c:` と、リンク先に保存された `C:` が違う（relative は大小を区別しない）
export function isInside(dir: string, path: string): boolean {
	const rel = relative(dir, path);
	return rel !== '..' && ! rel.startsWith(`..${sep}`) && ! isAbsolute(rel);
}

// 名前を NFC にそろえて一覧する（値は実際の名前でのパス）。
// 共有素材をリンクで置く作品があるので、シンボリックリンクは追う。先の無いリンクは broken に入れる
export function listFiles(base: string, rel = '', m = new Map<string, string>(), broken: string[] = [], seen = new Set<string>()): Map<string, string> {
	const dir = join(base, rel);
	if (! existsSync(dir)) {
		if (lstatSync(dir, {throwIfNoEntry: false})?.isSymbolicLink()) broken.push(rel);
		return m;
	}

	// 起点やその上を指すリンクは、関係ないものまで読むのでたどらない
	const real = realpathSync(dir);
	if (rel && lstatSync(dir).isSymbolicLink() && isInside(real, realpathSync(base))) {
		broken.push(rel);
		return m;
	}
	// 親を指すリンクで回り続けないように
	if (seen.has(real)) return m;
	const aUpper = new Set(seen).add(real);

	for (const d of readdirSync(dir, {withFileTypes: true})) {
		if (d.name.startsWith('.')) continue;
		const p = rel ?`${rel}/${d.name}` :d.name;
		let st: {isDirectory(): boolean; isFile(): boolean} = d;
		if (d.isSymbolicLink()) try {st = statSync(join(base, p))}
		catch {broken.push(p); continue}
		if (st.isDirectory()) listFiles(base, p, m, broken, aUpper);
		else if (st.isFile()) {
			if (isXSym(join(base, p))) broken.push(p);
			else m.set(nfc(p), p);
		}
	}
	return m;
}
// mac のリンクを Windows へコピーすると、中身がリンク先を書いた小さなファイルになる
export function isXSym(path: string): boolean {
	return statSync(path).size <= 1067 && /^XSym\n\d{4}\n/.test(readFileSync(path, 'latin1'));
}

const H_ENT: {[nm: string]: string} = {lt: '<', gt: '>', quot: '"', apos: "'", amp: '&'};
const decodeXml = (v: string)=> v.replaceAll(/&(lt|gt|quot|apos|amp|#\d+|#x[\da-fA-F]+);/g, (_, e: string)=> e.startsWith('#')
	?String.fromCodePoint(Number(e.startsWith('#x') ?'0' +e.slice(1) :e.slice(1)))
	:H_ENT[e] ?? '');

function attrs(xml: string, tag: string): {[nm: string]: string} {
	const e = new RegExp(`<${tag}\\s([^>]*?)/?>`).exec(xml);
	const h: {[nm: string]: string} = {};
	for (const [, k = '', v = ''] of (e?.[1] ?? '').matchAll(/([\w:]+)="([^"]*)"/g)) h[k] = decodeXml(v);
	return h;
}

// 本文以外の face*.an（差分の定義）。どの素材フォルダにあっても移す
export const REG_FACE = /^(?!(?:scenario|menu|album|ssmenu|config|system)\/)(?:[^/]+\/)*(face[^/]*)\.an$/;

function kindOf(fn: string): T_KIND {
	if (REG_FACE.test(fn)) return 'own';
	// 置き換えるのは直下の main・sub だけ。下のフォルダの同名は、変換と同じく本文
	if (fn.startsWith('scenario/') && ! /^scenario\/(main|sub)\.an$/.test(fn)) return 'body';
	return 'tmpl';
}


// 1ファイル分のタグを、行番号つきで返す。閉じていないタグと、名前の無いタグは name を空にする
type T_TAG = {name: string; args: string; ln: number; token: string};
export function scanScript(txt: string): {aTag: T_TAG[]; aCode: {token: string; ln: number}[]} {
	const aTag: T_TAG[] = [];
	const aCode: {token: string; ln: number}[] = [];	// タグと & 代入
	let ln = 1;
	for (const token of new Grammar().resolveScript(txt).aToken) {
		const c = token.charAt(0);
		if (c === '[') {
			const closed = token.length > 2 && token.endsWith(']');
			// `[ if …]` のように名前の前に空白があっても、引数を正しく切り出す
			const [, name, args] = closed ?splitTag(token) :['', '', ''];
			aTag.push({name, args, ln, token});
			aCode.push({token, ln});
		}
		else if (c === '&') aCode.push({token, ln});
		ln += token.split('\n').length -1;
	}
	return {aTag, aCode};
}


// 変換規則がある書き方（設計 2.3）
const A_CODE_RULE: [rule: string, reg: RegExp][] = [
	['const.an.* → const.sn.*', /\bconst\.an\./],
	['an.* → sn.*', /(?<![\w.])an\./],
	['const.flash screen size → const.sn.config.window.*', /\bconst\.flash\.display\.Stage\.stage(Width|Height)\b/],
	['const.flash.* needs manual fixing', /\bconst\.flash\.(?!display\.Stage\.stage(Width|Height)\b)/],
	['ease= names → current names', /\bease=["']?\w+\.ease/],
];
const REG_ARG_VAL = /(?<![\w.])([\w.]+)\s*=\s*((["'#])(?:(?!\3).)*\3|[^\s\]|]*)(?:\|(?:(["'#])(?:(?!\4).)*\4|[^\s\]]*))?/g;
const REMOVED = '[{0} {1}=] is removed';
const H_ARG_RULE: {[tag: string]: {[arg: string]: string}} = {
	span	: {layout: '[span layout=] → style='},
	lay		: {layout: '[lay layout=] → style='},
	link	: {
		href	: '[link href=] → url=',
		f_color	: '[link f_color=] → style=',
	},
	wait_tsy: {
		arrive	: REMOVED,
		backlay	: REMOVED,
	},
	grp		: {
		nofo_txt		: '[grp nofo_txt=] → fo_txt=false',
		nofi_txt		: '[grp nofi_txt=] → fi_txt=false',
		sysmenu_draw	: REMOVED,
	},
};
const H_TAG_RULE: {[tag: string]: string} = {
	add_asfilter	: '[add_asfilter] → [add_filter]',
	clear_asfilter	: '[clear_asfilter] → [clear_filter]',
};


// 指定の綴り（NFC か NFD か）と違っても、ディスク上の実際の名前をたどる。NTFS などは別の名前になる
function realRel(root: string, aPart: string[]): string {
	let rel = '';
	for (const nm of aPart.filter(Boolean)) {
		const dir = join(root, rel);
		const aName = existsSync(dir) ?readdirSync(dir) :[];
		// 大文字小文字の違いも、mac や Windows では通るので実際の名前にする
		const real = aName.find(v=> nfc(v) === nfc(nm))
		?? aName.find(v=> nfc(v).toLowerCase() === nfc(nm).toLowerCase());
		rel = rel ?`${rel}/${real ?? nm}` :real ?? nm;
	}
	return rel;
}

// 素材と平文の対応。files は「出力上の名前（NFC）→ 読むファイルの実パス」
export function sources(root: string, plainDir = 'Work/before_anc') {
	const fnCfg = join(root, 'config.anprj');
	if (! existsSync(fnCfg)) throw new Error(tr('config.anprj not found: {0}', root));
	const xml = readFileSync(fnCfg, 'utf8').replaceAll(/<!--.*?-->/gs, '');

	const searchDirs = [...xml.matchAll(/<path\s+dir="([^"]+)"/g)].map(m=> decodeXml(m[1] ?? ''));
	const aDir = searchDirs.length > 0 ?searchDirs :readdirSync(root, {withFileTypes: true})
		.filter(d=> ! REG_NOT_MAT.test(d.name) && (d.isDirectory()
			// リンクの素材フォルダも拾う。先の無いリンクは listFiles で知らせる
			|| d.isSymbolicLink() && (! existsSync(join(root, d.name)) || statSync(join(root, d.name)).isDirectory())))
		.map(d=> d.name);
	const mPlain = listFiles(join(root, plainDir));
	const mPlainLc = new Map([...mPlain].map(([k, v])=> [k.toLowerCase(), v]));
	const files = new Map<string, string>();
	const missing: string[] = [];
	const broken: string[] = [];
	let total = 0, encrypted = 0, nfd = 0;
	for (const dir of aDir) {
	// 外のファイルを読み、出力先の外へ書けてしまうので、受け付けない
	// `/bgimage` のような書き方は、その場所が無くプロジェクトの中にあれば、中のフォルダとして読む
	const path = /^[/\\]/.test(dir) && ! existsSync(resolve(root, dir)) && existsSync(join(root, dir))
		?join(root, dir) :resolve(root, dir);
	const rel = relative(root, path);
	if (! isInside(root, path)) throw new Error(tr('A search path in config.anprj points outside the project folder: {0}', dir));

	// `./x` や `x/` や絶対パスの書き方でも、キーは `x/…` にそろえる
	const sub = realRel(root, rel.split(sep));
	// キーは実際の名前だが、フォルダ名の大文字小文字は、指定と実際のうち小文字の方にする
	//	（`scenario/` などは、綴りを区別して見分けるので）
	const spec = rel.split(sep).join('/').normalize();
	const head = [spec, sub.normalize()].find(v=> v === v.toLowerCase())
	?? spec.replace(/^[^/]+/, v=> REG_KNOWN_DIR.test(v) ?v.toLowerCase() :v);
	const mDir = new Map([...listFiles(root, sub, new Map, broken)].map(([key, real])=>
		[head && key.startsWith(`${sub.normalize()}/`) ?head + key.slice(sub.normalize().length)
			// 直下の指定では、知っているフォルダ名を小文字にそろえる
			:sub ?key :key.replace(/^[^/]+(?=\/)/, v=> REG_KNOWN_DIR.test(v) ?v.toLowerCase() :v), real]));
	for (const [key, real] of mDir) {
		// 直下の指定では、平文の控えなど素材でないフォルダを除く
		if (rel === '' && key.includes('/') && REG_NOT_MAT.test(key.slice(0, key.indexOf('/')))) continue;
		++total;
		if (nfc(real) !== real) ++nfd;
		if (! key.endsWith('_')) {
			if (! files.has(key)) files.set(key, join(root, real));
			continue;
		}

		++encrypted;
		const nm = key.slice(0, -1);
		// 直下に平文があれば、それを使う
		if (mDir.has(nm)) continue;
		const p = mPlain.get(nm) ?? mPlainLc.get(nm.toLowerCase());
		if (p === undefined) missing.push(nm);
		else files.set(nm, join(root, plainDir, p));
	}}

	const window = attrs(xml, 'window');
	// 直下の指定で一緒に調べた、素材でないフォルダのリンクは知らせない
	const isNotMat = (v: string)=> v.includes('/') && REG_NOT_MAT.test(v.slice(0, v.indexOf('/')));
	const aLost = broken.filter(v=> ! isNotMat(v));
	return {
		files,
		total, encrypted, nfd,
		missing	: missing.sort(),
		broken	: aLost,
		window	: window.width && window.height
			?{width: Number(window.width), height: Number(window.height)}
			:undefined,
		book	: attrs(xml, 'anbook'),
	};
}


export function analyze(root: string, tagDic: T_TAGDIC, plainDir = 'Work/before_anc'): T_ANALYSIS {
	const {files, total, encrypted, nfd, missing, window, book} = sources(root, plainDir);
	const mScript = [...files].filter(([fn])=> fn.endsWith('.an'));

	// スクリプト
	const scripts = {body: 0, own: 0, tmpl: 0};
	const aScan = mScript.sort(([a], [b])=> a < b ?-1 :1).map(([fn, path])=> {
		const kind = kindOf(fn);
		++scripts[kind];
		return {fn, kind, ...scanScript(readFileSync(path, 'utf8'))};
	});

	const ata = new AnalyzeTagArg;
	const argsOf = (args: string)=> {
		ata.parse(args);
		return ata.hPrm;
	};
	const hMacro = new Map<string, T_POS>();
	for (const {fn, aTag} of aScan) for (const {name, args, ln} of aTag) {
		if (name !== 'macro') continue;
		const nm = argsOf(args).name?.val;
		if (nm) hMacro.set(nm, {fn, ln});
	}

	const mTag = new Map<string, T_TAGUSE>();
	const issues: T_ISSUE[] = [];
	for (const {fn, kind, aTag, aCode} of aScan) {
		for (const {name, args, ln, token} of aTag) {
			if (name === '') {
				issues.push({fn, ln, rule: token.length > 1 && token.endsWith(']')
					?tr('Invalid tag syntax [{0}] (tag parsing)', token.replaceAll(/\s+/g, ' '))
					:tr('Unclosed tag')});
				continue;
			}
			let u = mTag.get(name);
			if (! u) {
				const defined = hMacro.get(name);
				u = {
					name,
					type	: defined ?'macro' :Object.hasOwn(tagDic, name) ?'std' :'unknown',
					cnt		: {body: 0, own: 0, tmpl: 0},
					pos		: [],
					...defined ?{defined} :{},
				};
				mTag.set(name, u);
			}
			++u.cnt[kind];
			if (kind === 'tmpl') continue;	// 置き換える側は直す箇所に数えない
			const bad = chkQuote(args);
			if (bad) issues.push({fn, ln, rule: bad === 'quote' ?tr('Check that the quotes are paired. A value may be ignored') :tr('Unclosed tag')});

			u.pos.push({fn, ln});
			const tagRule = H_TAG_RULE[name];
			if (tagRule) issues.push({fn, ln, rule: tr(tagRule)});
			const hArgRule = Object.hasOwn(H_ARG_RULE, name) ?H_ARG_RULE[name] :undefined;
			const hPrm = argsOf(args);
			for (const [arg, rule] of Object.entries(hArgRule ?? {})) {
				if (Object.hasOwn(hPrm, arg)) issues.push({fn, ln, rule: tr(rule, name, arg)});
			}
			// 標準タグの、辞書に無い属性
			if (u.type !== 'std') continue;
			const known = new Set(tagDic[name]?.param?.map(p=> p.name));
			for (const arg of Object.keys(hPrm)) {
				if (arg === 'cond' || known.has(arg) || Object.hasOwn(hArgRule ?? {}, arg)) continue;
				issues.push({fn, ln, rule: tr('[{0}] attribute {1} is not in the dictionary', name, arg)});
			}
		}
		if (kind !== 'tmpl') for (const {token, ln} of aCode) {
			// 名前や文章の属性値は、変換でも直さないので見ない
			const code = token.startsWith('[')
				?token.replaceAll(REG_ARG_VAL, (all, k: string, v: string)=> (REG_TEXT_KEY.test(k) || REG_NAME_KEY.test(k)) && ! /^["'#]?&/.test(v) ?'' :all)
				:token;
			for (const [rule, reg] of A_CODE_RULE) if (reg.test(code)) issues.push({fn, ln, rule: tr(rule)});
		}
	}

	return {
		window,
		book,
		files	: {total, encrypted, nfd, missing},
		scripts,
		tags	: [...mTag.values()].sort((a, b)=> sum(b) -sum(a)),
		issues,
	};
}
const sum = ({cnt: {body, own, tmpl}}: T_TAGUSE)=> body +own +tmpl;
