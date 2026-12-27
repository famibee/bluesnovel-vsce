/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2026-2027 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

// AIRNovel プロジェクトを、テンプレート（tmp_esm_uc / tmp_blues）を土台に移す（移行ツールの段階2）。
// 画面は原寸のまま。入力とテンプレートは読むだけ。vscode には依存しない

import {isInside, listFiles, REG_FACE, sources, isXSym} from './Analyze';
import {isUnsafeDirName} from '../unsafeDirName';
import {cnvVar, MARK_ORG, mapArgs, quote as q, fxLayers, rewrite, splitTag, unquote} from './Rewrite';
import {Grammar} from '../../server/src/Grammar';
import {tr} from './tr';
import {imageSize} from 'image-size';

import {copyFileSync, cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync} from 'node:fs';
import {dirname, extname, join, relative, sep} from 'node:path';


export type T_CNV_OPT = {
	src			: string;	// AIRNovel プロジェクト
	tmpl		: string;	// テンプレート
	out			: string;	// 出力先（空か、無いこと）
	saveNs		: string;	// セーブ領域名・パッケージ名
	plainDir?	: string;
	height?		: number;	// 指定すると、後で scale() が拡大する前提で注記する
	nsh?		: string;	// テンプレートに build/installer.nsh が無い時に写すもの
	builtin?: Set<string>;	// エンジンの組込タグ名（同じ名前の空の定義は置けない）
};
export type T_CNV_RESULT = {
	scripts	: number;
	assets	: number;
	notes	: string[];		// 手で確かめること
	imported: string[];		// 元の作品から作ったファイル（doc/prj からの相対パス）
	scalable: boolean;		// height が指定され、拡大できる（4:3）
	warning: string;		// 人が埋める必要のある項目の知らせ
};


// テンプレートから持ち込まないもの
const REG_SKIP_TMPL = /^(\.git|\.claude|\.stfolder|\.stignore|\.DS_Store|node_modules|dist|out|doc_crypto|material|Work|test-results|CLAUDE(\.local)?\.md|build\/package|src\/docs)(\/|$)|\.tsbuildinfo$/;
// テンプレートの見本のうち、消すもの（doc/prj 下）。rule は theme/ も使うので残す
const A_SAMPLE = ['image', 'face', 'music'];
// bg の中で残すもの。テンプレートのスクリプトが名前で参照する
const REG_KEEP_BG = /^(black|white)\./;
// 元の素材の置き場。ここに無いフォルダ（menu, album, ssmenu, config, system）は画面部品なので移さない
const H_DIR: {[from: string]: string} = {
	bgimage	: 'bg',
	fgimage	: 'fgimage',
	image	: 'image',
	rule	: 'rule',
	bgm		: 'music',
	sound	: 'sound',
	scenario: 'image',		// 文字枠の画像が置いてある
};
const REG_COPY = /\.(png|jpe?g|svg|webp|mp3|m4a|ogg|aac|wav|mp4|webm|json|woff2?|otf|ttf)$/i;
// 1x1 の透明な PNG
const BLANK_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
const REG_IMG = /^(.+)\.(png|jpe?g|svg|webp)$/i;
// 画面部品のフォルダ。ここ以外で表に無いフォルダ（voice など）は、同じ名前で移す
const REG_SCREEN_DIR = /^(menu|album|ssmenu|config|system)$/;
// fn= がスクリプトを指すタグ
const REG_SN_TAG = /^(jump|call|button|link|event|return)$/;
// 複数行のタグは、コメントを除いて1行にする。作り直したタグを並べると、コメントが後ろのタグまで飲む
const oneLine = (token: string)=> token
	.replaceAll(/("[^"]*"|'[^']*'|#[^#\n]*#)|[ \t]*;[^\n]*/g, (_, quoted: string | undefined)=> quoted ?? '')
	.replaceAll(/\s*\n\s*/g, ' ');


// 分家 BlueSNovel にだけあるタグ
const REG_BLUES_ONLY = /^(add|clear|def|pause|resume|wait)_fx$/;

// 改名したスクリプトへの参照と、章の終わりの戻り先（元の main）を直す。
// sFace はテンプレートが起動時に全部呼ぶ（REG_AUTO の名前の）スクリプト。重ねて呼ぶとエラーになるので [call] を外す
export function retarget(txt: string, hRename: Map<string, string>, sFace = new Set<string>(), note?: (msg: string)=> void, aDef: [from: string, to: string][] = []): string {
	let ifDepth = 0;
	return new Grammar().resolveScript(txt).aToken.map(token=> {
		if (! token.startsWith('[') || ! token.endsWith(']')) return token;
		const [pre, name, args] = splitTag(token);
		if (name === 'if') ++ifDepth;
		else if (name === 'endif') --ifDepth;
		if (! REG_SN_TAG.test(name)) return token;

		if (name === 'call' && ! /(?<!\w)label\s*=/.test(args)) {
			const fn = /(?<!\w)fn\s*=\s*(["'#]?)([^\s"'#|;]+)\1/.exec(args)?.[2];
			if (aDef.some(([from, to])=> from === fn && from !== to && REG_CALLED.test(from))) {
				note?.(tr('A [call] of {0} was removed because the template uses that name; the imported definitions are not loaded, so check it', String(fn)));
				return '';
			}
			// `face*` は、テンプレートと同じ定義をまとめて呼ぶ
			const prefix = fn?.endsWith('*') ?fn.slice(0, -1) :undefined;
			if (fn !== undefined && (prefix === undefined
				?sFace.has(hRename.get(fn) ?? fn)
				:[...sFace].some(v=> v.startsWith(prefix))
				|| aDef.some(([from, to])=> from.startsWith(prefix) && (REG_AUTO.test(from) || from !== to)))) {
				const isTmpl = prefix === undefined || [...sFace].some(v=> v.startsWith(prefix)) || aDef.some(([from])=> from.startsWith(prefix) && REG_AUTO.test(from));
				if (isTmpl && (ifDepth > 0 || /(?<!\w)cond\s*=/.test(args))) note?.(tr('The template calls {0} at startup regardless of the condition of its [call]; check it', fn));
				// ワイルドカードが指していた定義のうち、テンプレートが呼ぶ名前でないものは、名前を指定して呼ぶ。
				//	章は呼ばない。テンプレートが呼ぶ名前で改名した定義は、テンプレートの定義と重なるので呼ばない
				if (prefix !== undefined) for (const [from, to] of aDef) {
					if (from.startsWith(prefix) && from !== to && REG_CALLED.test(from)) note?.(tr('A [call] of {0} was removed because the template uses that name; the imported definitions are not loaded, so check it', from));
				}
				return prefix === undefined ?'' :aDef
					.filter(([from, to])=> from.startsWith(prefix) && ! REG_AUTO.test(from) && ! (from !== to && REG_CALLED.test(from)) && ! sFace.has(to))
					.map(([, to])=> `${pre}call${mapArgs(splitTag(oneLine(token))[2], k=> k === 'fn' ?`fn=${q(to)}` :undefined)}]`)
					.join('');
			}
		}

		const toTitle = name === 'jump' && /(?<!\w)fn\s*=\s*(["']?)main\1(?![\w.])/.test(args);
		let a = mapArgs(args, (k, v)=> {
			if (k !== 'fn') return undefined;
			const nm = unquote(v);
			if (toTitle && nm === 'main') return 'fn=title';
			const to = hRename.get(nm);
			return to === undefined ?undefined :`fn=${q(to)}`;
		});
		if (toTitle) a = mapArgs(a, k=> k === 'label' ?null :undefined).trimEnd();
		return `${pre}${name}${a}]`;
	}).join('');
}


const nfc = (s: string)=> s.normalize('NFC');
const write = (path: string, txt: string)=> {
	mkdirSync(dirname(path), {recursive: true});
	writeFileSync(path, txt);
};
const read = (path: string)=> readFileSync(path, 'utf8').replace(/^\uFEFF/, '');

function replaceOne(txt: string, reg: RegExp, to: string, what: string, notes: string[]): string {
	if (reg.test(txt)) return txt.replace(reg, ()=> to);

	notes.push(tr('Not changed because the expected line is missing in the template: {0}', what));
	return txt;
}

// 素材の下位フォルダはまとめる。拡張機能の path.json は、`doc/prj/<フォルダ>/` の直下しか拾わない
const flat = (rel: string)=> rel.replace(/\/.*\//, '/');

// テンプレートが起動時に全部呼ぶ名前（[call fn=face*]・[call fn=_*]・[call fn=ext_*]）
const REG_AUTO = /^(face|_|ext_)/;
// テンプレートが起動時に呼ぶ名前。重なって改名した定義は、テンプレートの定義と二重になるので呼ばない
const REG_CALLED = /^(face|_|ext_)|^setting$/;

// マクロごとの `[let name=fcol text=%fcol|…]` などの既定値
const REG_MACRO = /^(?=\[macro\s)/m;
const REG_MACRO_NAME = /^\[macro\s+name\s*=\s*["']?([\w.]+)/;
const REG_COLOR_DEF = /^([ \t]*[^;\s].*?%(fcol|b_color)\|)(["']?(?:0x|#)?\w+["']?)/gm;

// 文字色・背景色の既定値は、同じ名前のマクロについて元の作品に合わせる
export function carryColors(tmpl: string, org: string): string {
	const h = new Map<string, string>();
	for (const m of org.split(REG_MACRO)) {
		const name = REG_MACRO_NAME.exec(m)?.[1];
		if (name) for (const [, , key = '', v = ''] of m.matchAll(REG_COLOR_DEF)) h.set(`${name}:${key}`, v);
	}

	return tmpl.split(REG_MACRO).map(m=> {
		const name = REG_MACRO_NAME.exec(m)?.[1];
		return name
			?m.replaceAll(REG_COLOR_DEF, (all, head: string, key: string)=> {
				const v = h.get(`${name}:${key}`);
				// テンプレートは CSS の色を使う
				return v ?`${head}'${v.replaceAll(/["']/g, '').replace(/^0x/, '#')}'` :all;
			})
			:m;
	}).join('');
}

// 元の作品が文字枠を画像でなく塗り（b_color）で描くマクロは、テンプレートの枠画像を外す。
// 残すと、引き継いだ文字色が画像の上で読めなくなる
export function carryBox(tmpl: string, org: string): string {
	const h = new Map<string, string>();
	for (const m of org.split(REG_MACRO)) {
		const name = REG_MACRO_NAME.exec(m)?.[1];
		if (name?.startsWith('txt_lay_')) h.set(name, m.replaceAll(/^[ \t]*;.*$/gm, ''));
	}
	const sFill = new Set<string>();
	for (let n = -1; n !== sFill.size;) {	// 呼び出し元へ広げる
		n = sFill.size;
		for (const [name, body] of h) {
			if (/(?<!\w)b_pic\s*=/.test(body)) continue;
			if (/\[lay\s[^\n]*(?<!\w)b_color\s*=/.test(body)
			|| [...body.matchAll(/\[(txt_lay_\w+)/g)].some(m=> sFill.has(m[1] ?? ''))) sFill.add(name);
		}
	}

	return tmpl.split(REG_MACRO).map(m=> {
		const name = REG_MACRO_NAME.exec(m)?.[1];
		return name && sFill.has(name)
			?m.replace(/^([ \t]*)b_pic=%b_pic\|[^\n]*$/m, "$1b_color=%b_color|'#ffffff'")
				.replace(/^[ \t]*b_pic=wafuu\w*[^\n]*\n/m, '')
			:m;
	}).join('');
}

// 元の grp が消している追加レイヤ（漫符など）は、テンプレートの grp でも消す
export function carryGrp(tmpl: string, org: string): string {
	const body = (s: string)=> /\[macro\s+name\s*=\s*["']?grp["'\s\]][\s\S]*?\[endmacro\]/.exec(s)?.[0];
	const mOrg = body(org);
	const mTmpl = body(tmpl);
	if (! mOrg || ! mTmpl) return tmpl;

	const a = [...mOrg.matchAll(/^[ \t]*\[img\s+layer=["']?([^\s\]"']+)["']?\s*\]/gm)]
		.map(m=> m[1] ?? '').filter(v=> ! /^([012]|base)$/.test(v) && ! mTmpl.includes(`layer=${v}]`));
	if (a.length === 0) return tmpl;

	const add = a.map(v=> `\t[img layer=${v}]\n`).join('');
	return tmpl.replace(mTmpl, ()=> mTmpl.replace(/^[ \t]*\[trans \* layer=&dsp_lays_grp/m, m=> add +m));
}

// 元の作品にだけある文字枠のマクロ（`txt_lay_*`）を、今の書き方にして返す。
// TLF の layout= は style= に、画像の無い下地の大きさは style の width・height にする
export function carryTxtLay(aCode: {token: string}[], sHave: Set<string>, note?: (msg: string)=> void): {names: string[]; txt: string} {
	const names: string[] = [];
	const aBlock: string[][] = [];	// マクロごとの、タグと & 代入
	let block: string[] | undefined;
	for (const {token} of aCode) {
		if (! token.startsWith('[') && ! token.startsWith('&')) continue;
		const t = oneLine(token);
		const [, name, args] = t.startsWith('[') ?splitTag(t) :['', '', ''];
		if (name === 'macro') {
			const nm = attrs(args).name ?? '';
			block = nm.startsWith('txt_lay_') && ! sHave.has(nm) && ! names.includes(nm) ?[] :undefined;
			if (block) {
				names.push(nm);
				aBlock.push(block);
				block.push(`[macro name=${q(nm)} nowarn_unused=true]`);
			}
			continue;
		}
		block?.push(t);
		if (name === 'endmacro') block = undefined;
	}
	return {names, txt: aBlock.flatMap(v=> cnvBox(v, note)).join('\n')};
}
function attrs(args: string): {[k: string]: string} {
	const h: {[k: string]: string} = {};
	mapArgs(args, (k, v)=> {h[k] ??= unquote(v); return undefined});
	return h;
}
// 属性の値と、`|` の後の既定値
function valDef(args: string, key: string): {raw: string; def: string | undefined} | undefined {
	let raw: string | undefined, def: string | undefined;
	mapArgs(args, (k, v)=> {
		if (k !== key) return undefined;
		if (raw === undefined) raw = v; else def = v;
		return undefined;
	});
	return raw === undefined ?undefined :{raw, def};
}
// レイヤの指定が無い [lay] は mes とみなし、`%layer|mes` は既定値で比べる
function layerOf(args: string): string {
	const v = valDef(args, 'layer');
	const s = unquote(v?.def ?? v?.raw ?? 'mes');
	return s.startsWith('%') ?'mes' :s;
}
type T_SPEC = {has: Set<string>; maxCol: ReturnType<typeof valDef>; box: {[k: string]: ReturnType<typeof valDef>}; derived: boolean};
// 文字枠のマクロ1つ分
function cnvBox(block: string[], note?: (msg: string)=> void): string[] {
	const aTag = block.map(t=> t.startsWith('[') ?splitTag(t) :undefined);
	// 画像・大きさと layout を、別の [lay] で指定することもある。レイヤごとに調べる
	// 別の文字枠マクロを呼んで一部だけ変える物は、位置や大きさを呼び先が決める
	const derived = aTag.some(v=> v?.[1].startsWith('txt_lay_'));
	const specOf = (layer: string): T_SPEC=> {
		const a = aTag.flatMap(v=> v?.[1] === 'lay' && layerOf(v[2]) === layer ?[v[2]] :[]);
		return {
			derived,
			has		: new Set(a.flatMap(v=> Object.keys(attrs(v)))),
			maxCol	: a.map(v=> valDef(v, 'max_col')).find(Boolean),
			box		: Object.fromEntries(['b_left', 'b_top', 'b_width', 'b_height'].map(k=> [k, a.map(v=> valDef(v, k)).find(Boolean)])),
		};
	};
	const aLayout = aTag.flatMap(v=> v ?[attrs(v[2]).layout ?? ''] :[]).filter(Boolean);
	const isHorizontal = aLayout.length > 0 && ! aLayout.some(v=> v.includes('blockProgression="rl"'));
	let hasH = false;
	// 横書きのシステムメニューは枠の上端を受ける。[trans] 前の lay の値は古いことがある
	let top: {raw: string; def: string | undefined} | undefined;
	return block.flatMap((t, i)=> {
		const tag = aTag[i];
		if (! tag) return [t];

		const [pre, name, args] = tag;
		const h = attrs(args);
		// 元の [sysmenu_draw] は引き継がないので、テンプレートの物にする
		if (name === 'sysmenu_draw') {
			if (! isHorizontal) return [`[sysmenu_draw_v${args}]`];
			const aLet: string[] = [];
			let t2 = '', y = 'const.sn.lay.mes.back.y';
			if (top && /^["'#]?%/.test(top.raw)) {
				// マクロの引数は、& の式では展開されない
				aLet.push(`[let name=air_t text=${top.raw}|${top.def ?? `&${y}`}]`);
				t2 = ' t=&air_t';
				y = 'air_t';
			}
			else if (top) {
				t2 = ` t=${top.raw}${top.def === undefined ?'' :`|${top.def}`}`;
				const v = cnvVar(unquote(top.raw).replace(/^&/, ''));
				y = /^[\w.]+$/.test(v) ?v :`(${v})`;
			}
			const h2 = hasH ?'&air_h' :`&const.sn.config.window.height-${y}`;
			return [...aLet, `[sysmenu_draw_h${args}${t2} h=${/\s/.test(h2) ?q(h2) :h2}]`];
		}
		if (name === 'let' && h.name === 'fcol') return [`${pre}let${mapArgs(args, (k, v)=> k === 'text' && /^["'#]?0x/i.test(v) ?`text=${q(unquote(v).replace(/^0x/i, '#'))}` :undefined)}]`];
		if (name !== 'lay' || h.layout === undefined && ! ['b_left', 'b_top', 'b_width', 'b_height'].some(k=> h[k] !== undefined)) return [t];

		let first = true;
		mapArgs(args, (k, v)=> {
			if (k !== 'b_top') return undefined;
			if (first) top = {raw: v, def: undefined};
			else if (top) top.def = v;
			first = false;
			return undefined;
		});
		const a = layout2lay(pre, args, h, specOf(layerOf(args)), note);
		hasH ||= h.b_height !== undefined && a.some(v=> v.startsWith('&air_h =') || v.startsWith('[let name=air_h '));
		return a;
	});
}

// 書き換えで使わない layout の指定のうち、見た目に関わらないもの
const REG_LAYOUT_IGNORE = /^(justificationRule|columnGap|verticalAlign|lineBreak|fontLookup|renderingMode|cff|locale|kerning|whiteSpaceCollapse)$/;
function layout2lay(pre: string, args: string, h: {[k: string]: string}, spec: T_SPEC, note?: (msg: string)=> void): string[] {
	const l: {[k: string]: string} = {};
	for (const [, k = '', v = ''] of (h.layout ?? '').matchAll(/(\w+)="([^"]*)"/g)) l[k] = v.replace(/^\$(\w+)$/, '#{$1}');
	const hasLayout = Object.keys(l).length > 0;

	const expr = (v: string | undefined, def: string)=> v === undefined ?def :cnvVar(v.replace(/^&/, ''));
	const aCss = hasLayout ?[`color: ${l.color?.replace(/^0x/i, '#') ?? '#{fcol}'}`] :[];
	for (const [k, v] of Object.entries(l)) {
		if (/^(color|blockProgression|lineHeight|padding(Left|Right|Top|Bottom))$/.test(k) || REG_LAYOUT_IGNORE.test(k)) continue;
		// 文字の大きさは、テンプレートの設定（24）にする
		if (k === 'fontSize' && v === '24' || k === 'trackingRight' && v === '0') continue;
		note?.(tr('[{0} layout=]: {1} was dropped', 'lay', k));
	}
	// style は項目ごとに上書きされるので、横書きも指定する
	if (hasLayout) aCss.push(`writing-mode: ${l.blockProgression === 'rl' ?'vertical-rl' :'horizontal-tb'}`);
	// SKYNovel は max_col を読まないので、行の長さは文字の向きの大きさで決める
	const isVertical = l.blockProgression === 'rl';
	const sides = isVertical ?['top', 'bottom'] :['left', 'right'];
	const sSpec = spec.has;
	const axis = isVertical ?'b_height' :'b_width';
	const fitting = hasLayout && spec.maxCol !== undefined && ! sSpec.has('b_pic') && ! sSpec.has(axis);
	// AIRNovel の b_left 等は背景だけを動かし、余白は画面基準。枠を動かす分を余白から引く
	const aPadLet: string[] = [];
	if (hasLayout) for (const [posAttr, sizeAttr, start, end, size, screen, p] of <const>[
		['b_left', 'b_width', 'paddingLeft', 'paddingRight', 'air_w', 'const.sn.config.window.width', 'l'],
		['b_top', 'b_height', 'paddingTop', 'paddingBottom', 'air_h', 'const.sn.config.window.height', 't'],
	]) {
		// 位置と大きさは、同じレイヤの別の [lay] で指定することもある
		const pos = valDef(args, posAttr) ?? spec.box[posAttr];
		const ownSize = h[sizeAttr] !== undefined;
		const otherSize = ownSize ?undefined :spec.box[sizeAttr];
		const hasSize = ownSize || otherSize !== undefined;
		const moved = pos !== undefined && unquote(pos.raw) !== '0';
		if (! moved && ! hasSize) continue;

		// 余白の式に書ける形にする。書けなければ ''
		const term = ({raw, def}: {raw: string; def: string | undefined}, name: string)=> {
			if (/^["'#]?%/.test(raw)) {
				if (def === undefined) return '';
				aPadLet.push(`[let name=${name} text=${raw}|${def}]`);
				return name;
			}
			const v = cnvVar(unquote(raw).replace(/^&/, ''));
			return /^[\w.]+$/.test(v) ?v :`(${v})`;
		};
		const at = moved ?term(pos, `air_${p}`) :'';
		// この [lay] の大きさは air_w・air_h に入れてある
		const len = otherSize ?term(otherSize, size) :ownSize ?size :'';
		// 行の長さを文字数で決める向きは、終わり側の余白で折り返し位置が変わらない
		const fixEnd = ! (fitting && sizeAttr === axis);
		for (const [key, isStart] of <const>[[start, true], [end, false]]) {
			const v = l[key];
			if (v === undefined || isStart && ! moved || ! isStart && ! fixEnd) continue;
			const pad = /^#\{(\w+)\}$/.exec(v)?.[1] ?? v;
			// 画像の大きさの枠は、終わり側の余白を計算できない
			if (! /^(\d+|[A-Za-z_]\w*)$/.test(pad) || moved && at === '' || ! isStart && (hasSize ?len === '' :sSpec.has('b_pic'))) {
				note?.(! isStart && ! hasSize && sSpec.has('b_pic')
					?tr('[{0}] {1} could not be reproduced in this text frame; check how it looks', 'lay', key)
					:tr('[{0} {1}=] uses a variable, so it was left as is; fix it by hand', 'lay', moved ?posAttr :sizeAttr));
				continue;
			}
			const name = `air_p${key.charAt(7).toLowerCase()}`;
			const expr = isStart ?`${pad} - ${at}`
				:[`${pad}${hasSize ?` - ${screen}` :''}`, at, len].filter(Boolean).join(' + ');
			aPadLet.push(`&${name} = ${expr}`);
			l[key] = `#{${name}}`;
		}
	}
	let fit = '';
	const aCol: string[] = [];
	if (hasLayout && spec.maxCol && ! fitting) note?.(tr('[{0}] {1} could not be reproduced in this text frame; check how it looks', 'lay', 'max_col'));
	if (fitting && spec.maxCol) {
		const {raw, def} = spec.maxCol;
		// 余白は、数値か $変数 の時だけ足せる
		const aPad = sides.map(v=> l[`padding${v.charAt(0).toUpperCase()}${v.slice(1)}`] ?? '0')
			.map(v=> /^#\{(\w+)\}$/.exec(v)?.[1] ?? v);
		const byArg = /^["'#]?%/.test(raw);
		if (/^\d+$/.test(unquote(byArg ?def ?? '' :raw)) && aPad.every(v=> /^(\d+|[A-Za-z_]\w*)$/.test(v))) {
			fit = axis;
			aCol.push(
				byArg ?`[let name=air_n text=${raw}|${def ?? ''}]` :`&air_n = ${unquote(raw)}`,
				`&air_${isVertical ?'h' :'w'} = ${[...aPad.filter(v=> v !== '0'), 'air_n*font_size'].join(' + ')}`,
			);
		}
		else note?.(tr('[{0} {1}=] uses a variable, so it was left as is; fix it by hand', 'lay', 'max_col'));
	}
	// 枠画像がある時、大きさの指定が無ければ画像の大きさになる
	const aSize: string[] = [];
	for (const [attr, air, css, def] of [['b_width', 'air_w', 'width', 'const.sn.config.window.width'], ['b_height', 'air_h', 'height', 'const.sn.config.window.height']]) {
		let raw: string | undefined, fallback: string | undefined;
		mapArgs(args, (k, v)=> {
			if (k !== attr) return undefined;
			if (raw === undefined) raw = v; else fallback = v;
			return undefined;
		});
		// 同じレイヤの別の [lay] で指定する大きさは、画面の大きさで上書きしない
		if (raw === undefined && (sSpec.has('b_pic') || ! hasLayout || sSpec.has(attr ?? '') || spec.derived && attr !== fit)) continue;
		aCss.push(`${css ?? ''}: #{${air ?? ''}}px`);
		// 文字数で決める大きさは、余白の変数を作った後で代入する（aCol）
		if (raw === undefined && attr === fit) continue;

		// マクロの引数は、& の行では展開されない
		aSize.push(/^["'#]?%/.test(raw ?? '')
			// 既定値が無いと、引数が無い時に text ごと消えて止まる
			?`[let name=${air ?? ''} text=${raw ?? ''}|${fallback ?? `&${def ?? ''}`}]`
			:`&${air ?? ''} = ${expr(raw === undefined ?undefined :unquote(raw), def ?? '')}`);
	}
	for (const [k = '', css = ''] of [['paddingLeft', 'padding-left'], ['paddingRight', 'padding-right'], ['paddingTop', 'padding-top'], ['paddingBottom', 'padding-bottom']]) {
		// 大きさを文字数から決める向きは、残った余白が入らないように 0 も書く
		const v = l[k] ?? (fit && sides.some(s=> css.endsWith(s)) ?'0' :undefined);
		if (v !== undefined) aCss.push(`${css}: ${v}px`);
	}
	if (hasLayout) aCss.push('font-family: #{def_fonts}', 'font-size: #{font_size}px');
	const lh = Number(l.lineHeight) /Number(l.fontSize);
	if (lh > 0) aCss.push(`line-height: ${String(Math.round(lh *100) /100)}`);
	else if (l.lineHeight !== undefined) note?.(tr('[{0} layout=]: {1} was dropped', 'lay', 'lineHeight'));

	const rest = mapArgs(args, (k, v)=> {
		if (k === 'layout' || k === 'b_width' || k === 'b_height') return null;
		if (k === 'b_left') return `left=${v}`;
		return k === 'b_top' ?`top=${v}` :undefined;
	}).replaceAll(/[ \t]{2,}/g, ' ').trimEnd();
	// 中が読めない layout は、そのまま残す
	const keep = h.layout !== undefined && ! hasLayout ?mapArgs(args, k=> k === 'layout' ?undefined :null).trim() :'';
	// 位置の指定が無い枠は画面の左上。指定しないと、前の文字枠の位置が残る
	const at0 = hasLayout && ! spec.derived ?['left', 'top'].filter(k=> ! sSpec.has(k) && ! sSpec.has(`b_${k}`)).map(k=> ` ${k}=0`).join('') :'';
	return [
		...aSize,
		...aPadLet,
		...aCol,
		`${pre}lay${rest}${at0}${keep === '' ?'' :` ${keep}`}${aCss.length > 0 ?` style="&'${aCss.join('; ')};'"` :''}]`,
	];
}

// '1.07' → '1.7.0'
const semver = (v: string)=> [0, 1, 2].map(i=> Number(v.split('.')[i] ?? 0) || 0).join('.');


// 瞬き（swf）の名前から、同じ表情の静止画の名前にする
const stillName = (nm: string)=> nm.replace('瞬き', '').replace(/_b$/, '');

const UNSET = '⚠️未設定⚠️';
const unsetMes = (a: string[])=> tr('These items are not in the original, so they were set to {0}: {1}', UNSET, a.join(', '));

export function convert({src, tmpl, out, saveNs, plainDir = 'Work/before_anc', height, nsh, builtin: tags = new Set<string>()}: T_CNV_OPT): T_CNV_RESULT {
	if (existsSync(out) && readdirSync(out).some(v=> v !== '.DS_Store')) throw new Error(tr('Output folder is not empty: {0}', out));
	if (! /^[\w-]+$/.test(saveNs)) throw new Error(tr('The name must use letters, digits, _ or -: {0}', saveNs));
	if (! existsSync(join(tmpl, 'doc/prj/prj.json'))) throw new Error(tr('Not a template: {0}', tmpl));
	const {files, missing, broken, window, book} = sources(src, plainDir);
	if (missing.length > 0) throw new Error(tr('Some files have no unencrypted version ({0}): {1}', missing.length, missing.slice(0, 5).join(', ')));

	const notes: string[] = [];

	// 元に無い書誌情報は、テンプレートの値を残さず、目立つ仮の値にする
	const aUnset = ['title', 'creator', 'cre_url', 'publisher', 'pub_url', 'detail'].filter(k=> ! book[k]);
	for (const k of aUnset) book[k] = UNSET;

	// 土台
	cpSync(tmpl, out, {recursive: true, filter: from=> {
		const rel = relative(tmpl, from).split(sep).join('/');
		return rel === '' || ! REG_SKIP_TMPL.test(rel);
	}});
	const prj = join(out, 'doc/prj');
	for (const d of A_SAMPLE) rmSync(join(prj, d), {recursive: true, force: true});
	const pBg = join(prj, 'bg');
	const aBg = existsSync(pBg) ?readdirSync(pBg) :[];
	for (const f of aBg) if (! REG_KEEP_BG.test(f)) rmSync(join(pBg, f), {recursive: true, force: true});
	for (const f of readdirSync(join(prj, 'script'))) if (/^ss_.*\.sn$/.test(f)) rmSync(join(prj, 'script', f));

	// テンプレートに同じ名前があれば、そこへ上書きする（名前が重複すると検索できない）
	const mTmpl = new Map<string, string>();
	for (const [key, real] of listFiles(prj)) mTmpl.set(key.slice(key.lastIndexOf('/') +1), real);

	// 元にコマ割り画像があれば、テンプレートの同名の一式（画像と JSON）は消す。
	// 残すと、画像と JSON が別のフォルダになったり、古いコマ割りのままになる。JSON が無ければ拡張機能が作る
	for (const key of files.keys()) {
		const [, dir = '', nm] = /^(?:([^/]+)\/)?(?:[^/]+\/)*([^/]+)\.\d+x\d+\.(?:png|jpe?g|webp)$/i.exec(key) ?? [];
		if (nm === undefined || REG_SCREEN_DIR.test(dir)) continue;

		for (const [base, rel] of mTmpl) {
			const b = nfc(base);
			if (b !== `${nm}.json` && ! (b.startsWith(`${nm}.`) && /^\d+x\d+\.(png|jpe?g|webp)$/i.test(b.slice(nm.length +1)))) continue;
			rmSync(join(prj, rel), {force: true});
			mTmpl.delete(base);
		}
	}

	// 大文字小文字だけが違う名前も、mac や Windows では同じファイル
	const mTmplLc = new Map([...mTmpl].map(([k, v])=> [nfc(k).toLowerCase(), v]));

	// 画像の名前（コマ割りの `.横x縦` も除いた形を含む）
	const sPicStem = new Set([...files.keys()].flatMap(k=> {
		const stem = /^(.*)\.(?:png|jpe?g|webp)$/i.exec(k)?.[1];
		return stem === undefined ?[] :[stem, stem.replace(/\.\d+x\d+$/, '')];
	}));

	// 素材
	let assets = 0;
	const imported: string[] = [];
	const mSkip = new Map<string, number>();
	const aUnsupported: string[] = [];
	const skip = (dir: string)=> mSkip.set(dir, (mSkip.get(dir) ?? 0) +1);
	const hDest = new Map<string, string>();
	const aUsed: string[] = [];
	// 元の書き方から、移した先の名前にする（下位フォルダ付きの参照と、拡張子の大文字）
	const mRef = new Map<string, string>();
	const addRef = (key: string, to: string)=> {
		const org = nfc(key);
		const base = nfc(to.slice(to.lastIndexOf('/') +1));
		const orgBase = org.slice(org.lastIndexOf('/') +1);
		const noExt = (v: string)=> v.replace(/\.[^./]+$/, '');
		if (orgBase !== base && orgBase.toLowerCase() === base.toLowerCase()) mRef.set(orgBase, base);
		for (const path of [org, org.slice(org.indexOf('/') +1)]) {
			if (! path.includes('/')) continue;
			mRef.set(path, base);
			mRef.set(noExt(path), noExt(base));
		}
	};
	const put = (from: string, src: string, key: string)=> {
		// エンジンは、拡張子の大小を区別して探す
		const rel = src.replace(/\.[^./]+$/, v=> v.toLowerCase());
		const base = rel.slice(rel.lastIndexOf('/') +1);
		let to = mTmpl.get(base) ?? flat(rel);
		// 題名の絵と黒絵は、テンプレートが小文字の名前で参照する
		if (/^bg\/(title|black)\.\w+$/i.test(to) && to !== to.toLowerCase()) {
			to = to.toLowerCase();
			notes.push(tr('{0} was saved as {1}, the name used by the template; fix references to it in the scripts', key, to));
		}
		// 大文字小文字だけが違う名前は、同じフォルダだと mac や Windows では同じファイル。
		// テンプレートが参照する綴りにする。別のフォルダなら、両方の名前が使える
		const lc = mTmpl.has(base) ?undefined :mTmplLc.get(nfc(base).toLowerCase());
		if (lc !== undefined && lc !== to && dirname(lc).toLowerCase() === dirname(to).toLowerCase()) {
			to = lc;
			notes.push(tr('{0} was saved as {1}, the name used by the template; fix references to it in the scripts', key, lc));
		}
		// 置き場が重なる時は、先のものを残す。大文字小文字だけの違いは、mac や Windows では同じファイル
		const dest = nfc(to).toLowerCase();
		const first = hDest.get(dest);
		if (first !== undefined) {
			notes.push(tr('{0} was not imported because {1} goes to the same place', key, first));
			return;
		}
		hDest.set(dest, key);
		mkdirSync(dirname(join(prj, to)), {recursive: true});
		copyFileSync(from, join(prj, to));
		aUsed.push(from);
		imported.push(nfc(to));
		addRef(key, to);
		++assets;
	};
	// 名前を変えて移すもの（menu, system）は後にして、同じ名前なら元の素材を優先する
	const isMoved = (key: string)=> /^(menu|system)\//.test(key);
	const aBlank: string[] = [];	// 変換できない画像
	// 題名の絵。名前は作品により menu/タイトル か menu/title
	const titlePic = ['タイトル', 'title'].flatMap(nm=> [...files.keys()].filter(k=> new RegExp(`^menu/${nm}\\.(png|jpe?g|webp)$`, 'i').test(k)))[0];
	for (const [key, path] of [...files].sort(([a], [b])=> Number(isMoved(a)) -Number(isMoved(b)))) {
		if (key.endsWith('.an')) continue;

		// font/ は後でまとめて移す
		if (/^font\/[^/]+\.(otf|ttf|ttc|woff2?)$/i.test(key)) continue;	// 後でまとめて移す
		// 検索パスが直下の時は、フォルダ名の無いキーになる
		if (! key.includes('/')) {
			// 直下の JSON は、同じ名前の画像があるスプライトシートの定義だけ移す
			const isCfg = /\.json$/i.test(key) && ! sPicStem.has(key.slice(0, -5));
			if (isCfg) continue;
			if (REG_COPY.test(key)) put(path, `image/${key}`, key);
			// 直下の設定や文書は、素材ではないので知らせない
			else if (! /\.(anprj|xml|properties|p12|txt|md|html?)$/i.test(key)) {
				aUnsupported.push(key);
				if (/\.(swf|apng)$/i.test(key)) aBlank.push(`image/${key}`);
			}
			continue;
		}
		const [dir = '', ...rest] = key.split('/');
		const name = rest.at(-1) ?? '';
		// システム音は系統の置き場がテンプレートと違う
		if (dir === 'system' && /\.(mp3|m4a|ogg)$/i.test(name)) put(path, `sound/${name}`, key);
		else if (key === titlePic) put(path, `bg/title${extname(name)}`, key);
		else if (REG_COPY.test(key) && ! REG_SCREEN_DIR.test(dir)) put(path, `${H_DIR[dir] ?? dir}/${rest.join('/')}`, key);
		else if (REG_SCREEN_DIR.test(dir)) skip(dir);
		else {
			aUnsupported.push(key);
			if (/\.(swf|apng)$/i.test(key)) aBlank.push(`${H_DIR[dir] ?? dir}/${rest.join('/')}`);
		}
	}

	// 元に同じ名前の絵があれば、残した見本は消す（名前が重複すると検索できない）
	const stem = (v: string)=> REG_IMG.exec(v.slice(v.lastIndexOf('/') +1))?.[1];
	const sStem = new Set(imported.map(stem));
	const sPut = new Set(imported);
	for (const f of aBg) {
		if (REG_KEEP_BG.test(f) && sStem.has(stem(f)) && ! sPut.has(`bg/${f}`)) rmSync(join(pBg, f));
	}
	// 題名の絵が無ければ黒で代える（title.sn が参照する）
	const hasTitle = sStem.has('title');
	if (! hasTitle) {
		// 元の black.jpg などがあると、テンプレートの black.png は上で消えている
		const black = [...imported.filter(v=> stem(v) === 'black'), 'bg/black.png'].find(v=> existsSync(join(prj, v)));
		if (black) {
			copyFileSync(join(prj, black), join(pBg, `title${extname(black)}`));
			// 元の作品の黒絵なら、拡大も同じ倍率にする
			if (imported.includes(black)) imported.push(`bg/title${extname(black)}`);
		}
		notes.push(tr('No title screen picture was found (searched for menu/タイトル, menu/title and images named title), so a black picture is used'));
	}

	// 同じ名前の絵が複数あると、題名画面と本文のどちらかが別の絵になる
	const [t1, t2] = imported.filter(v=> stem(v) === 'title');
	if (t2 !== undefined) notes.push(tr('Duplicate name: {0}.{1} ({2} and {3})', 'title', '*', String(t1), t2));

	// 独自フォントは検索パスに無い font/ にある。テンプレートと同じ置き場へ
	const pFont = join(src, readdirSync(src).find(v=> v.toLowerCase() === 'font') ?? 'font');
	// font/ は下で調べる
	const aBroken: string[] = broken.filter(v=> ! /^font\/[^/]+$/i.test(v));
	// 暗号化したフォントは、平文の控えにある
	const mFont = new Map<string, string>(existsSync(pFont) ?readdirSync(pFont).map(f=> [nfc(f), join(pFont, f)]) :[]);
	for (const [key, path] of files) {
		const f = /^font\/([^/]+\.(?:otf|ttf|woff2?))$/i.exec(key)?.[1];
		if (f !== undefined && ! mFont.has(f)) mFont.set(f, path);
	}
	// 検索パスに無い font/ の控えは、ここで引く
	const mPlainFont = listFiles(join(src, plainDir));
	for (const f of [...mFont.keys()]) {
		const nm = /^(.+\.(?:otf|ttf|ttc|woff2?))_$/i.exec(f)?.[1];
		if (nm === undefined) continue;

		mFont.delete(f);
		if (mFont.has(nm)) continue;
		// 控えの名前は NFD や大文字の Font/ のこともある
		const key = `font/${nm}`.toLowerCase();
		const plain = [...mPlainFont].find(([k])=> k.toLowerCase() === key)?.[1];
		if (plain !== undefined) mFont.set(nm, join(src, plainDir, plain));
		else aUnsupported.push(`font/${f}`);
	}
	// font/ ごとリンクで、先が無い
	if (! existsSync(pFont) && lstatSync(pFont, {throwIfNoEntry: false})?.isSymbolicLink()) aBroken.push('font');
	for (const [f, path] of mFont) {
		// 別の場所へのリンクで、先が無いことがある
		if (/\.(otf|ttf|ttc|woff2?)$/i.test(f) && (! existsSync(path) || isXSym(path))) aBroken.push(`font/${f}`);
		else if (/\.(otf|ttf|woff2?)$/i.test(f)) {
			put(path, `script/${f}`, `font/${f}`);
			// フォントのサブセット化の元
			if (existsSync(join(out, 'src/font'))) copyFileSync(path, join(out, 'src/font', f));
		}
		else if (/\.ttc$/i.test(f)) aUnsupported.push(`font/${f}`);
	}
	if (aBroken.length > 0) notes.push(tr('These links could not be followed, so they were not imported: {0}', [...new Set(aBroken.map(v=> /^font$/i.test(v) ?'font' :v))].join(', ')));

	// スクリプト
	const pPkg = join(out, 'package.json');
	const oPkg = <{[k: string]: unknown; dependencies?: {[k: string]: string}; build?: {[k: string]: unknown}}>JSON.parse(read(pPkg));
	const isSkyNovel = '@famibee/skynovel_esm' in (oPkg.dependencies ?? {});
	const builtin = isSkyNovel ?new Set([...tags].filter(v=> ! REG_BLUES_ONLY.test(v))) :tags;

	// テンプレートのスクリプトと同じ名前は使えない（名前が重複すると検索できない）
	const taken = new Set([...listFiles(prj).keys()].filter(k=> k.endsWith('.sn')).map(k=> k.slice(k.lastIndexOf('/') +1, -3).toLowerCase()));
	const hRename = new Map<string, string>();
	const seen = new Set<string>();
	const newName = (name: string, body = false)=> {
		let to = name;
		// 大文字小文字だけが違う名前は、mac や Windows では同じファイル
		const lc = name.toLowerCase();
		const used = taken.has(lc);	// 同じ名前がある（無ければ face* を避けた改名）
		// テンプレートは face*・_*・ext_* を起動時に全部呼ぶので、章はその名前にしない
		while (taken.has(to.toLowerCase()) || body && REG_AUTO.test(to)) to = `air_${to}`;
		taken.add(to.toLowerCase());
		// 作品内で重なる名前の参照は、先にある方のままにする
		const dup = seen.has(lc);
		seen.add(lc);
		if (to === name) return to;

		if (dup) notes.push(tr('Two scripts are both named {0}, so one was renamed to {1}; check the references by hand', name, to));
		else {
			hRename.set(name, to);
			notes.push(used
				?tr('The script name {0} is used by the template, so it was renamed to {1}', name, to)
				:tr('The template calls face*, _* and ext_* scripts at startup, so the chapter script {0} was renamed to {1}', name, to));
		}
		return to;
	};

	const sLost = new Set<string>();
	const mSkipSn = new Map<string, string>();	// 移さなかったスクリプトの名前と元の場所
	const aBody: string[] = [];
	const sDef = new Set<string>();	// aBody のうち差分定義
	const aDef: [from: string, to: string][] = [];	// 差分定義の、元の名前と移した先の名前
	// 同じ名前が複数ある時、元の作品は先の1つだけを読む
	const addDef = (from: string, to: string)=> {if (! aDef.some(([v])=> v === from)) aDef.push([from, to])};
	const aSn: string[] = [];
	// [graph] の width・height に入れる、移した画像の大きさ。コマ割り（名前.横x縦）は1コマ分。
	// 同じ名前の画像が複数あると、どれが出るか決まらないので null にして注記させる
	const mPic = new Map<string, {path: string; x: number; y: number} | null>();
	for (const v of imported) {
		const m = /^(.*?)(?:\.(\d+)x(\d+))?\.(?:png|jpe?g|webp|svg)$/i.exec(v.slice(v.lastIndexOf('/') +1));
		if (! m) continue;

		const nm = m[1] ?? '';
		mPic.set(nm, mPic.has(nm) ?null :{path: v, x: Number(m[2] ?? 1), y: Number(m[3] ?? 1)});
	}
	const asName = (v: string)=> mRef.get(nfc(v));
	const sizeOf = (pic: string)=> {
		const nm = nfc(asName(pic) ?? pic).replace(/\.(png|jpe?g|webp|svg)$/i, '');
		// 瞬き（swf）は後で同じ表情の静止画に代えるので、その大きさを使う
		const p = mPic.get(nm) ?? (nm.includes('瞬き') ?mPic.get(stillName(nm)) :undefined);
		if (! p) return undefined;
		try {
			// 同じ名前の .json があるのはスプライトシート。1コマの大きさを使う
			const fnJson = join(prj, p.path.replace(/(\.\d+x\d+)?\.\w+$/, '.json'));
			// スプライトシートでない JSON は、画像の大きさを使う
			const {frames} = existsSync(fnJson)
				?<{frames?: {[k: string]: {sourceSize?: {w: number; h: number}; frame: {w: number; h: number}}}}>JSON.parse(read(fnJson))
				:{frames: undefined};
			if (frames) {
				const f = Object.values(frames)[0];
				const s = f?.sourceSize ?? f?.frame;
				return s ?{width: s.w, height: s.h} :undefined;
			}
			const {width, height: h} = imageSize(readFileSync(join(prj, p.path)));
			return {width: Math.round(width /p.x), height: Math.round(h /p.y)};
		}
		catch {return undefined}
	};

	const fxOf = new Map<string, string>();
	for (const [key, path] of files) if (key.endsWith('.an')) fxLayers(read(path), fxOf);
	const cnv = (path: string, fn: string, to: string)=> {
		aUsed.push(path);
		const r = rewrite(read(path), {isSkyNovel, sizeOf, asName, fxOf});
		for (const {ln, msg} of r.notes) notes.push(`${fn}:${String(ln)} ${msg}`);
		write(join(prj, to), r.txt);
		aSn.push(to);
		imported.push(to);
	};
	for (const [key, path] of files) {
		if (! key.endsWith('.an')) continue;

		const body = /^scenario\/(?!(?:main|sub)\.an$)(?:[^/]+\/)*([^/]+)\.an$/.exec(key)?.[1];
		if (body !== undefined) {
			aBody.push(body);
			// face* の名前は、[call] などがあっても定義（テンプレートが全部呼ぶ）
			const isDef = isDefFile(read(path)) || body.startsWith('face') && /^[^;\n]*\[add_face\s/m.test(read(path));
			const to = newName(body, ! isDef);
			if (isDef) {
				sDef.add(body);
				addDef(body, to);
			}
			cnv(path, key, `script/${to}.sn`);
			continue;
		}
		const face = REG_FACE.exec(key)?.[1];
		if (face !== undefined) {
			const to = newName(face);
			addDef(face, to);
			cnv(path, key, `face/${to}.sn`);
		}
		else {
			// 移さない定義にだけあるマクロは、後で使う側を知らせる
			for (const m of macroNames(read(path))) sLost.add(m);
			if (key !== 'scenario/main.an' && key !== 'scenario/sub.an') {
				skip(key.split('/')[0] ?? '');
				mSkipSn.set(key.slice(key.lastIndexOf('/') +1, -3), key);
			}
		}
	}
	const scripts = aSn.length;
	aBody.sort();
	const sFace = new Set(aSn.map(v=> v.slice(v.lastIndexOf('/') +1, -3)).filter(v=> REG_AUTO.test(v)));
	// main・sub はテンプレートの物になるので、元のラベルは無いことがある
	const pTmplSub = join(prj, 'script/sub.sn');
	const sLabel = new Set((existsSync(pTmplSub) ?read(pTmplSub) :'').match(/^[ \t]*\*[^\s;[|]+/gm)?.map(v=> v.trim()));
	const pTmplMain = join(prj, 'script/main.sn');
	const sMainLabel = new Set((existsSync(pTmplMain) ?read(pTmplMain) :'').match(/^[ \t]*\*[^\s;[|]+/gm)?.map(v=> v.trim()));
	for (const to of aSn) for (const {tag} of ['jump', 'call', 'button', 'link', 'event', 'return'].flatMap(nm=> findTags(read(join(prj, to)), nm))) {
		const h: {[k: string]: string} = {};
		mapArgs(splitTag(tag)[2], (k, v)=> {h[k] ??= unquote(v); return undefined});
		// [jump fn=main] は、後で題名画面への移動にする
		// 同じ名前の章がある時は、後で改名先へ直る
		if (h.label !== undefined && ! hRename.has(h.fn ?? '') && (h.fn === 'main' && (splitTag(tag)[1] === 'jump' ?h.label !== '*title' :! sMainLabel.has(h.label)) || h.fn === 'sub' && ! sLabel.has(h.label))) {
			notes.push(h.fn === 'main' && splitTag(tag)[1] === 'jump'
				// この後で、題名画面への移動にする
				?tr('A jump in {0} to the label {1} of main now goes to the title screen; check it', to, h.label)
				:tr('{0} goes to the label {1} of {2}, which the template does not have; fix it by hand', to, h.label, h.fn));
		}
	}
	for (const to of aSn) {
		// 自分自身は呼ばない
		const self = to.slice(to.lastIndexOf('/') +1, -3);
		write(join(prj, to), retarget(read(join(prj, to)), hRename, sFace, msg=> {notes.push(`${to} ${msg}`)}, aDef.filter(([, v])=> v !== self)));
	}
	// 差分定義などがそのまま読めるように、同じ名前の画像を置く。
	// 瞬き（swf）は、同じ表情の静止画があればそれを、無ければ透明な画像にする。
	// 静止画に [add_face] があれば表示位置はそこにあるので、画像は作らず定義を足す
	const mImg = new Map<string, string>();
	for (const v of imported) {
		const name = REG_IMG.exec(v.slice(v.lastIndexOf('/') +1))?.[1];
		if (name !== undefined) mImg.set(name, v);
	}
	const sName = new Set(mImg.keys());
	const aPlaced: string[] = [];
	const aStill: string[] = [];
	for (const rel of aBlank) {
		const name = rel.slice(rel.lastIndexOf('/') +1, rel.lastIndexOf('.'));
		if (sName.has(nfc(name))) continue;
		sName.add(nfc(name));
		const still = nfc(name).includes('瞬き') ?mImg.get(stillName(nfc(name))) :undefined;
		if (still !== undefined && addStillFace(prj, aSn, nfc(name), stillName(nfc(name)))) {
			aStill.push(name);
			continue;
		}
		const to = flat(`${rel.slice(0, rel.lastIndexOf('.'))}${still === undefined ?'.png' :extname(still)}`);
		// 大文字小文字だけが違う絵が同じ場所にあると、上書きしてしまう
		const dest = nfc(to).toLowerCase();
		// テンプレートの素材と同じ名前なら、そちらを残す
		const base = to.slice(to.lastIndexOf('/') +1);
		const lc = mTmplLc.get(nfc(base).toLowerCase());
		const tmplPath = mTmpl.get(base)
		?? (lc !== undefined && dirname(lc).toLowerCase() === dirname(to).toLowerCase() ?lc :undefined);
		const first = hDest.get(dest) ?? (tmplPath !== undefined && existsSync(join(prj, tmplPath)) ?tmplPath :undefined);
		if (first !== undefined) {
			notes.push(tr('{0} was not imported because {1} goes to the same place', rel, first));
			continue;
		}
		hDest.set(dest, rel);
		mkdirSync(dirname(join(prj, to)), {recursive: true});
		if (still === undefined) {
			writeFileSync(join(prj, to), BLANK_PNG);
			aPlaced.push(to);
		}
		else {
			copyFileSync(join(prj, still), join(prj, to));
			imported.push(nfc(to));
			aStill.push(to);
		}
	}
	if (aStill.length > 0) notes.push(tr('Still images of the same expression were used in place of the blinking animations: {0}', aStill.join(', ')));
	if (aPlaced.length > 0) notes.push(tr('Transparent images were put in place of the unsupported ones; replace them: {0}', aPlaced.join(', ')));
	if (aUnsupported.length > 0) notes.push(tr('Unsupported files were not imported: {0}', aUnsupported.join(', ')));
	if (mSkip.size > 0) notes.push(tr('Files not imported: {0}', [...mSkip].map(([d, n])=> `${d} (${String(n)})`).join(', ')));

	// 起動まわり。元の main.an から、最初の章と題名画面の曲を拾う
	const fnMain = files.get('scenario/main.an');
	const main = fnMain ?read(fnMain).replaceAll(/^\s*;.*$/gm, '') :'';
	const jumped = [...main.matchAll(/\[jump[^\]\n]*?fn=["']?([^\s\]"']+)/g)].map(m=> m[1] ?? '').find(v=> aBody.includes(v));
	const to1st = jumped ?? aBody.find(v=> ! sDef.has(v));
	const first = to1st === undefined ?undefined :hRename.get(to1st) ?? to1st;
	if (! fnMain) notes.push(tr('scenario/main.an was not found, so the first chapter and the title screen music could not be read'));
	else if (jumped === undefined && first !== undefined) notes.push(tr('No [jump] to a chapter was found in scenario/main.an, so the Start button goes to {0}', first));
	// 題名画面の曲。条件で変える作品は、最初の曲を使う
	const aBgm = [...new Set([...main.matchAll(/\[let\s+name\s*=\s*["']?bgm_fn["']?\s+text\s*=\s*["']([^"'\n]+)["']/g)].map(m=> m[1] ?? ''))];
	const bgm = aBgm[0] ?? /\[bgm\s[^\]\n]*?(?<!\w)fn=["']?([^\s\]"'&%]+)/.exec(main)?.[1];
	if (bgm === undefined) notes.push(tr('No music for the title screen was found'));
	else if (aBgm.length > 1) notes.push(tr('The title screen music changes by condition; only {0} is used (not used: {1})', bgm, aBgm.slice(1).join(', ')));

	// 読んだファイルの実体がプロジェクトの外なら、配布物に入るので知らせる。
	// フォルダごとのリンクは、ファイルを並べずにフォルダを1つ出す
	for (const k of ['scenario/main.an', 'scenario/sub.an']) {
		const path = files.get(k);
		if (path !== undefined) aUsed.push(path);
	}
	const realSrc = realpathSync(src);
	const mOut = new Map<string, boolean>();
	const isOut = (rel: string)=> {
		let v = mOut.get(rel);
		if (v === undefined) mOut.set(rel, v = ! isInside(realSrc, realpathSync(join(src, rel))));
		return v;
	};
	const aOut = new Set(aUsed.flatMap(f=> {
		const aPart = relative(src, f).split(sep);
		const a = aPart.map((_, i)=> aPart.slice(0, i +1).join('/'));
		return isOut(a.at(-1) ?? '') ?[a.find(isOut) ?? ''] :[];
	}));
	if (aOut.size > 0) notes.push(tr('These links point outside the project folder, and their files were imported. Check that they may be distributed: {0}', [...aOut].join(', ')));

	const pTitle = join(prj, 'theme/title.sn');
	let title = read(pTitle);
	if (first) title = replaceOne(title, /\[jump fn=ss_000\]/, `[jump fn=${q(first)}]`, tr('[jump] to the first chapter'), notes);
	else notes.push(tr('No chapter script was found, so the Start button of the title screen was not changed'));
	const bgmTo = bgm === undefined ?undefined :asName(bgm) ?? bgm;
	title = replaceOne(title, /\[bgm fn=[^\]]*\]/, bgmTo ?`[bgm fn=${q(bgmTo)} time=200]` :'', tr('[bgm] of the title screen'), notes);
	title = title.replaceAll(/( top=)360(?= )/g, (_, a: string)=> a + String((window?.height ?? 768) -116));
	// 本編で掛けたフィルターが題名画面に残らないようにする
	title = replaceOne(title, /^\*redraw[ \t]*\n/m, '*redraw\n\t[clear_filter page=both]\n', '*redraw', notes);
	// ボタンは文字レイヤの上端（約51px）のぶん下に出る
	// アルバムは中身の定義を作れていないので、ボタンを外す
	title = replaceOne(title, /^.*\[button text=&btn\.Album .*\n/m, '', tr('Album button'), notes);
	// お礼の画面があれば入口を付ける
	if (aBody.includes('ss_thank')) {
		const config = /^.*\[button text=&btn\.Config .*\n/m.exec(title)?.[0];
		if (config) {
			const top = String((window?.height ?? 768) -116);
			// 元のボタンに表示の条件があれば引き継ぐ
			let cond = buttonCond(main, '*thank');
			if (cond && /^cond=["'#]?%/.test(cond)) {
				notes.push(tr('The condition of the Thanks button could not be carried over, so add cond= by hand'));
				cond = undefined;
			}
			const c = cond ?` ${rewrite(`[button ${cond}]`).txt.slice(8, -1)}` :'';
			const thank = `		[button text=お礼 left=750 top=${top} width=90 height=30 label=*thank b_pic=''${c}]\n`;
			title = title.replace(config, ()=> config +thank)
				+`\n*thank\n\t[enable_event enabled=false]\n\t[jump fn=${q(hRename.get('ss_thank') ?? 'ss_thank')}]\n`;
		}
		else notes.push(tr('Not changed because the expected line is missing in the template: {0}', tr('Thanks button')));
	}
	write(pTitle, title);
	notes.push(tr('The album and chapter menu are not migrated (the Album button was removed from the title screen)'));

	// 体験版の終了画面は見本の曲・絵・作品名を使うので、差し替える
	const pTrial = join(prj, 'theme/trial.sn');
	if (existsSync(pTrial)) {
		let trial = read(pTrial)
			.replace(/\[bgm fn=free\w*[^\]]*\]/, ()=> bgmTo ?`[bgm fn=${q(bgmTo)} time=2000]` :'')
			.replace(/\bbg=yun_\w+/, hasTitle ?'bg=title' :'bg=black');
		if (book.title) trial = trial.replace('桜の樹の下には', ()=> book.title ?? '');
		write(pTrial, trial);
	}

	// 元の lr はクリック待ちの後に改行する
	const pMain = join(prj, 'script/main.sn');
	const sMain = read(pMain);
	const regLr = /(\[macro name=lr [^\]]*\][\s\S]*?\n\t\[l\])/;
	if (regLr.test(sMain)) write(pMain, sMain.replace(regLr, '$1\n\t[r]'));
	else notes.push(tr('Not changed because the expected line is missing in the template: {0}', tr('lr macro')));

	// 立ち位置などの変数は、元の定義を引き継ぐ（テンプレートに無いものがある）
	const fnSub = files.get('scenario/sub.an');
	if (! fnSub) notes.push(tr('scenario/sub.an was not found, so the position variables and text colors of the original were not carried over'));
	// main.an と、その `[call fn=sub]` の先の sub.an を、実行順に一本にする
	const aCode = walkCode(fnMain ?read(fnMain) :'', fnSub ?read(fnSub) :'');
	const aAt: T_CODE[] = [];
	const aPos = posVars(aCode, msg=> {notes.push(msg)}, aAt);
	// main.an・sub.an はテンプレートの物に置き換わるので、そこで呼んでいた定義は、ここで呼ぶ。
	//	face*・_* の定義はシナリオの開始時に呼ばれるので、これより後になる。先になるのは ext_* だけ
	// テンプレートと同じ名前のマクロがある定義を呼ぶと、二重定義で止まる
	const macrosOf = (rel: string)=> macroNames(read(join(prj, rel)));
	const sImp = new Set(aSn);
	const sTmplMacro = new Set([...listFiles(prj)].filter(([k, rel])=> k.endsWith('.sn') && ! sImp.has(nfc(rel))).flatMap(([, rel])=> macrosOf(rel)));
	const sClash = new Set<string>();	// テンプレートと同じマクロがあるので、呼ばない定義
	const clash = (to: string)=> {
		const rel = aSn.find(v=> v.slice(v.lastIndexOf('/') +1, -3) === to);
		const macro = rel === undefined ?undefined :macrosOf(rel).find(v=> sTmplMacro.has(v));
		if (macro !== undefined) sClash.add(to);
		return macro;
	};
	const mAt = new Map<string, T_CODE>();
	const aCall = startupCalls([aCode], aDef, msg=> {notes.push(msg)}, aBody.filter(v=> ! sDef.has(v)), clash, mAt);
	// 変数と呼び出しを、元の順に並べる
	const aPosAt = aPos.map((v, n)=> ({v, i: aCode.indexOf(aAt[n] ?? {token: '', inMacro: false, inIf: false, after: false})}));
	const aCallAt = aCall.map(v=> ({v, i: aCode.findIndex(c=> c === mAt.get(v))}));
	const aCarry = [...aPosAt, ...aCallAt].sort((a, b)=> a.i -b.i).map(({v})=> v);
	// 章や定義に、テンプレートと同じマクロがあれば、読んだ時に二重定義で止まる
	const sNever = new Set(aDef.filter(([from, to])=> from !== to && REG_CALLED.test(from)).map(([, to])=> to));
	for (const rel of aSn) {
		const to = rel.slice(rel.lastIndexOf('/') +1, -3);
		if (sNever.has(to)) continue;
		for (const macro of macrosOf(rel).filter(v=> sTmplMacro.has(v))) {
			notes.push(tr('{0} defines the macro [{1}], which the template also defines; remove one of them, or the game stops when the script is called', to, macro));
		}
	}
	if (aCarry.length > 0) {
		const r = rewrite(aCarry.join('\n'), {isSkyNovel, sizeOf, asName, fxOf});
		// 1行目はコメント
		for (const {ln, msg} of r.notes) notes.push(`script/airnovel_pos.sn:${String(ln +1)} ${msg}`);
		write(join(prj, 'script/airnovel_pos.sn'), `; 元の作品の sub.an・main.an から引き継いだ、位置の変数と定義の呼び出し\n${r.txt}\n[return]\n`);
		imported.push('script/airnovel_pos.sn');
		const s = read(pMain);
		const regSub = /^([ \t]*)\[call fn=sub\]\n/m;
		if (regSub.test(s)) write(pMain, s.replace(regSub, '$&$1[call fn=airnovel_pos]\n'));
		else notes.push(tr('Not changed because the expected line is missing in the template: {0}', '[call fn=sub]'));
	}

	// 元の作品にだけある文字枠のマクロ
	const lay = carryTxtLay(aCode, sTmplMacro, msg=> {notes.push(`script/airnovel_txtlay.sn ${msg}`)});
	if (lay.names.length > 0) {
		const r = rewrite(lay.txt, {isSkyNovel, sizeOf, asName});
		const to = 'script/airnovel_txtlay.sn';
		for (const {ln, msg} of r.notes) notes.push(`${to}:${String(ln +1)} ${msg}`);
		const s = read(pMain);
		const regSub = /^([ \t]*)\[call fn=sub\]\n/m;
		if (regSub.test(s)) {
			write(join(prj, to), `; 元の作品の文字枠マクロ\n${r.txt}\n[return]\n`);
			write(pMain, s.replace(regSub, '$&$1[call fn=airnovel_txtlay]\n'));
			aSn.push(to);
			sImp.add(to);
			imported.push(to);
			notes.push(tr('These text frame macros were carried over to {0}; check how they look: {1}', to, lay.names.join(', ')));
		}
		else notes.push(tr('Not changed because the expected line is missing in the template: {0}', '[call fn=sub]'));
	}

	// 一文字マクロと括弧マクロ
	carryC2M(prj, aCode, builtin);

	// 文字色などの既定値
	const pSub = join(prj, 'script/sub.sn');
	if (fnSub && existsSync(pSub)) write(pSub, carryGrp(carryColors(carryBox(read(pSub), read(fnSub)), read(fnSub)), read(fnSub)));

	// 設定
	const size = window ?? {width: 1024, height: 768};
	const pPrj = join(prj, 'prj.json');
	const oPrj = <{[k: string]: unknown; book: {[k: string]: string}; init: {[k: string]: unknown}}>JSON.parse(read(pPrj));
	oPrj.save_ns = saveNs;
	oPrj.window = size;
	for (const k of ['title', 'creator', 'cre_url', 'publisher', 'pub_url', 'detail']) if (book[k] !== undefined) oPrj.book[k] = book[k];
	const version = semver([book.version].find(Boolean) ?? '1.0');
	oPrj.book.version = version;
	oPrj.init.escape = '';
	write(pPrj, JSON.stringify(oPrj, null, '\t') +'\n');

	const appId = `com.fc2.blog.famibee.skynovel.${saveNs}`;
	Object.assign(oPkg, {name: saveNs, version, appId, appBundleId: appId});
	if (book.title) oPkg.productName = book.title;
	if (book.detail) oPkg.description = book.detail;
	if (book.creator) Object.assign(oPkg, {author: book.creator, appCopyright: `(c)${book.creator}`});
	if (book.publisher) oPkg.publisher = book.publisher;
	if (book.pub_url) oPkg.homepage = book.pub_url;
	// build.productName が NFC だと mac 版が起動時に落ちる（electron-builder #9264）。PrjSetting と同じく NFD
	if (oPkg.build) Object.assign(oPkg.build, {appId, ...book.title ?{productName: book.title.normalize('NFD')} :{}});
	// テンプレート作者の連絡先などは、移した作品のものではない。
	// repository.url は「テンプレから更新」とエンジン切替が取得元を決めるのに使うので、そのまま
	Object.assign(oPkg, {bugs: {email: UNSET}, license: UNSET, keywords: []});
	aUnset.push('bugs.email', 'license');
	notes.push(unsetMes(aUnset));
	write(pPkg, JSON.stringify(oPkg, null, '\t') +'\n');

	carryDist(out, oPrj.book, notes, nsh);

	// 画面部品は 1024x768 向け。拡大は 4:3 の時だけ
	const is43 = size.width *3 === size.height *4;
	const scalable = height !== undefined && is43;
	if (height !== undefined && ! is43) notes.push(tr('Not a 4:3 project, so it was not enlarged'));
	if (! scalable && (size.width !== 1024 || size.height !== 768)) notes.push(tr('The screen parts of the template are made for 1024x768. This project is {0}x{1}; check their positions', size.width, size.height));

	noteDropped(prj, sImp, aCode, aCarry, notes);
	noteSkippedRefs(prj, aSn, aCode, mSkipSn, notes);
	// マクロの外にも定義があるレイヤは、そちらを使う
	const layer = (token: string)=> /^\[add_lay\s[^\]]*?(?<!\w)layer\s*=\s*["'#]?([^\s"'#|;\]]+)/.exec(token)?.[1];
	const sOuter = new Set(aCode.filter(v=> ! v.inMacro).map(v=> layer(v.token)));
	carryLayers(prj, aCode.filter(v=> ! v.inMacro || ! sOuter.has(layer(v.token))).map(v=> oneLine(v.token)).join('\n'), sImp, notes);
	noteUnreached(prj, aSn, notes);
	// どこからも呼ばれない定義にあるマクロは、定義が無いのと同じ
	const sDead = new Set(aDef.filter(([from, to])=> from !== to && REG_CALLED.test(from)).map(([, to])=> to));
	// 章などが呼んでいる定義は、読まれるので、空の定義を置かない
	const sCalled = new Set(aSn.flatMap(v=> findTags(read(join(prj, v)), 'call').map(({tag})=> {
		let fn = '';
		mapArgs(splitTag(tag)[2], (k, w)=> {if (k === 'fn') fn ||= unquote(w); return undefined});
		return fn;
	})));
	// `cha*` の呼び出しは、前方一致する名前を読む
	const isCalled = (to: string)=> [...sCalled].some(v=> v.endsWith('*') ?to.startsWith(v.slice(0, -1)) :v === to);
	for (const to of sClash) if (! isCalled(to)) sDead.add(to);
	// AIRNovel の演出プラグインのタグはエンジンに無い。定義の無いマクロと同じく、空の定義で止まらないようにする
	for (const v of ['add_tsyfx', 'del_tsyfx']) sLost.add(v);
	noteLostMacros(prj, aSn, sLost, notes, sDead, builtin);
	// テンプレートが face*・_* の定義を呼ぶのは、[sys_scenario_start] の中
	const aByStart = aDef.filter(([from, to])=> from === to && /^(face|_)/.test(from)).map(([from])=> from);
	if (aByStart.length > 0 && ! aSn.some(v=> findTags(read(join(prj, v)), 'sys_scenario_start').length > 0)) {
		notes.push(tr('No script calls [sys_scenario_start], so the template does not load these definitions; call them by hand: {0}', aByStart.join(', ')));
	}
	if (builtin.size > 0) noteUnknownTags(prj, aSn, notes, builtin);
	useIpamjm(prj, aSn, notes);
	writePathJson(prj, notes);
	// 定義ごと・呼び出しごとに同じ文が並ぶことがある
	return {scripts, assets, notes: [...new Set(notes)], imported, scalable, warning: unsetMes(aUnset)};
}


// 配布物に入る説明書とインストーラーの書誌。置き換える行は PrjSetting（設定画面の保存）と同じ。
// クレジットと更新履歴はテンプレート作品のものなので、仮の値にする
function carryDist(out: string, book: {[k: string]: string}, notes: string[], nsh?: string): void {
	// テンプレートに無いと、開いた時に仮の出版者名のままのものが写されるので、先に置く
	const pNsh = join(out, 'build/installer.nsh');
	if (nsh && existsSync(nsh) && ! existsSync(pNsh)) {
		mkdirSync(dirname(pNsh), {recursive: true});
		copyFileSync(nsh, pNsh);
	}
	const {title = UNSET, version = UNSET, creator = UNSET, cre_url = UNSET, publisher = UNSET, pub_url = UNSET} = book;
	const year = String(new Date().getFullYear());
	// BOM と改行はそのまま残す
	const edit = (fn: string, a: [RegExp, (head: string)=> string][])=> {
		const path = join(out, fn);
		if (! existsSync(path)) return;

		let s = readFileSync(path, 'utf8');
		const aLost: string[] = [];
		for (const [reg, f] of a) {
			if (s.search(reg) < 0) aLost.push(`/${reg.source}/`);
			s = s.replaceAll(reg, (_, head: string)=> f(head));
		}
		// テンプレートの作品の情報が残る
		if (aLost.length > 0) notes.push(tr('Not changed because the expected line is missing in the template: {0}', `${fn} ${aLost.join(' ')}`));
		writeFileSync(path, s);
	};
	edit('build/include/readme.txt', [
		[/(【タイトル】)[^\r\n]*/g,		h=> h + title],
		[/(【著 作 者】)[^\r\n]*/g,		h=> h + creator],
		[/(【Version】)[^\r\n]*/g,		h=> h + version],
		[/(【連 絡 先】メール： )[^\r\n]*/g,	h=> h + cre_url],
		[/(\u3000{6}ＷＥＢ： )[^\r\n]*/g,		h=> h + pub_url],
		[/(Copyright \(C\) )\d+ "[^\r\n]*?"(?=[ \t]+All Rights|[ \t]*\r?$)/gm,	h=> `${h}${year} "${publisher}"`],
		[/(## クレジット（素材等）\r?\n-+\r?\n)[\s\S]*?(?=\r?\n\r?\n\r?\n-{5,})/g,	h=> h + UNSET],
		[/(《バージョンアップ履歴》\r?\n)(?:\t[^\r\n]*(?:\r?\n)?)+/g,	h=> `${h}\t${UNSET}${h.endsWith('\r\n') ?'\r\n' :'\n'}`],
	]);
	// NSIS の文字列では `$` は `$$`、`"` は `$\"`
	// 発行者名はアンインストーラが消すフォルダ名になる。空白や `.`・`..` だと、親を指してしまう
	const unsafe = isUnsafeDirName(publisher);
	if (unsafe) notes.push(tr('The publisher name cannot be used as a folder name, so a placeholder is written to build/installer.nsh'));
	const nsis = (unsafe ?UNSET :publisher).replaceAll('$', '$$$$').replaceAll('"', '$\\"');
	edit('build/installer.nsh', [[/(!define PUBLISHER ")[^\r\n]*"/g, h=> `${h}${nsis}"`]]);
}

// main.sn の [char2macro] より前に読まれるマクロ。起動で呼ぶスクリプトと、その呼び先をたどる
function startupMacros(prj: string): Set<string> {
	const m = new Map([...listFiles(prj)].filter(([k])=> k.endsWith('.sn')).map(([k, rel])=> [k.slice(k.lastIndexOf('/') +1, -3), rel]));
	const aName = ['main', 'setting', 'sub', 'airnovel_txtlay', 'airnovel_pos', 'airnovel_stub', ...[...m.keys()].filter(v=> v.startsWith('ext_'))];
	const seen = new Set<string>();
	const sMacro = new Set<string>();
	for (const name of aName) {	// 呼び先は、たどりながら足す
		const rel = m.get(name);
		if (rel === undefined || seen.has(name)) continue;
		seen.add(name);
		const txt = read(join(prj, rel));
		for (const v of macroNames(txt)) sMacro.add(v);
		for (const {token, inMacro} of walkCode(txt)) {
			if (inMacro || ! token.startsWith('[') || splitTag(token)[1] !== 'call' || /(?<!\w)label\s*=/.test(token)) continue;
			let fn = '';
			mapArgs(splitTag(oneLine(token))[2], (k, v)=> {if (k === 'fn') fn ||= unquote(v); return undefined});
			// `_*`・`face*` は、シナリオの開始時に呼ぶので後になる
			if (! fn.endsWith('*')) aName.push(fn);
		}
	}
	return sMacro;
}

// main.an・sub.an の [char2macro]・[bracket2macro] を main.sn へ移す。同じ文字の行は、元の物にする。
// マクロの無い物は移さない（noteDropped が知らせる）
function carryC2M(prj: string, aCode: T_CODE[], builtin: Set<string>): void {
	const pMain = join(prj, 'script/main.sn');
	const REG_LINE = /^[ \t]*\[(?:char|bracket)2macro\s[^\]\n]*\]/gm;
	const attr = (tag: string)=> {
		const h: {[k: string]: string} = {};
		mapArgs(splitTag(tag.trim())[2], (k, v)=> {h[k] ??= unquote(v); return undefined});
		return {name: h.name ?? '', chars: h.char ?? h.text ?? ''};
	};
	const sMacro = startupMacros(prj);
	let main = read(pMain);
	for (const {token, inMacro, inIf, after} of aCode) {
		if (inMacro || inIf || after || ! /^\[\s*(char|bracket)2macro\s/.test(token)) continue;
		const tag = oneLine(token);
		const {name, chars} = attr(tag);
		if (chars === '' || ! builtin.has(name) && ! sMacro.has(name)) continue;

		const aLine = main.match(REG_LINE) ?? [];
		const same = aLine.filter(v=> Array.from(attr(v).chars).some(c=> chars.includes(c)));
		const last = aLine.at(-1);
		if (same.length > 0) {
			// 重なる行が複数ある時は、先の1行を差し替えて、残りは消す
			const [first = '', ...rest] = same;
			main = main.replace(first, ()=> `${/^[ \t]*/.exec(first)?.[0] ?? ''}${tag}`);
			for (const v of rest) main = main.replace(`${v}\n`, '');
		}
		else if (last !== undefined) main = main.replace(last, ()=> `${last}\n${tag}`);
	}
	write(pMain, main);
}

// 名前が name のタグと、その直後の位置。コメントや引用符は字句解析に任せる
function findTags(txt: string, name: string): {tag: string; end: number}[] {
	const a: {tag: string; end: number}[] = [];
	let pos = 0;
	for (const token of new Grammar().resolveScript(txt).aToken) {
		const i = txt.indexOf(token, pos);
		if (i < 0) continue;

		pos = i +token.length;
		if (token.startsWith('[') && token.endsWith(']') && token.length > 2 && splitTag(token)[1] === name) a.push({tag: token, end: pos});
	}
	return a;
}

// タグと & 代入を、[macro] の中か・[if] の中かと一緒に返す
type T_CODE = {token: string; inMacro: boolean; inIf: boolean; after: boolean};
// subTxt があれば、`[call fn=sub]` の所へ、sub.an の中身を実行順に差し込む
export function walkCode(txt: string, subTxt?: string): T_CODE[] {
	const a: T_CODE[] = [];
	let hasSub = false;
	// after は、上から順に進むと実行されない所（条件の無い [jump]・[return]・[s] より後のサブルーチンなど）
	let inMacro = false, ifDepth = 0, after = false;
	const sTo = new Set<string>();	// 同じファイル内の [jump] の飛び先
	for (const token of new Grammar().resolveScript(txt.replaceAll('\r\n', '\n')).aToken) {
		if (token.startsWith('*') && sTo.has(/^\*[^\s;[|]+/.exec(token)?.[0] ?? '')) after = false;
		if (token.startsWith('&')) a.push({token, inMacro, inIf: ifDepth > 0, after});
		if (! token.startsWith('[') || ! token.endsWith(']')) continue;

		const [, name, args] = splitTag(token);
		if (! inMacro && ifDepth === 0 && /^(jump|return|s)$/.test(name) && ! /(?<!\w)cond\s*=/.test(args)
		) {
			const reached = ! after;	// 実行されない所の [jump] の飛び先は、数えない
			after = true;
			// ラベルだけの [jump] は、飛び先から続く
			const label = name === 'jump' && ! /(?<!\w)fn\s*=/.test(args) ?/(?<!\w)label\s*=\s*["'#]?(\*[^\s"'#|\]]+)/.exec(args)?.[1] :undefined;
			if (label !== undefined && reached) sTo.add(label);
		}
		if (name === 'macro') inMacro = true;
		else if (name === 'endmacro') inMacro = false;
		else if (name === 'if') ++ifDepth;
		else if (name === 'endif') --ifDepth;
		a.push({token, inMacro, inIf: ifDepth > 0, after});
		if (subTxt !== undefined && ! hasSub && name === 'call' && ! inMacro && ifDepth === 0 && ! after
		&& /(?<!\w)fn\s*=\s*(["']?)sub\1(?![\w.*])/.test(args) && ! /(?<!\w)label\s*=/.test(args)) {
			hasSub = true;
			a.push(...walkCode(subTxt));
		}
	}
	// 呼んでいなければ、先に読んだことにする
	return subTxt === undefined || hasSub ?a :[...walkCode(subTxt), ...a];
}

// `&pos.x = …` か `[let name=pos.x …]`
function isPosVar(token: string): boolean {
	if (token.startsWith('&')) return /^&\s*pos\./.test(token);
	const [, tag, args] = splitTag(token);
	if (tag !== 'let') return false;

	let name = '';
	mapArgs(args, (k, v)=> {if (k === 'name') name ||= unquote(v); return undefined});
	return name.startsWith('pos.');
}

// 位置の変数の定義。同じ行の他のタグは含めない。マクロの中の物は、マクロの引数を使うので移さない
export function posVars(txt: string | T_CODE[], note?: (msg: string)=> void, aAt?: T_CODE[]): string[] {
	return (typeof txt === 'string' ?walkCode(txt) :txt).flatMap(code=> {
		const {token, inMacro, inIf, after} = code;
		// `&…&` は変数の表示
		if (inMacro || /^&[^&\n]+&$/.test(token) || ! isPosVar(token)) return [];
		if (inIf || after) {
			note?.(tr('A position variable set inside [if] or a subroutine was not carried over, so add it by hand: {0}', token));
			return [];
		}
		aAt?.push(code);
		return [token];
	});
}

// 起動時の定義の呼び出しのうち、テンプレートがしないもの。名前は移した先の名前にする
export function startupCalls(aTxt: (string | T_CODE[])[], aDef: [from: string, to: string][], note?: (msg: string)=> void, aChapter: string[] = [], clash?: (to: string)=> string | undefined, mAt?: Map<string, T_CODE>): string[] {
	const mFrom = new Map<string, T_CODE>();	// 移し先の名前ごとの、呼び出した所
	const m = new Map<string, {cond: string | undefined; tag: string}>();
	const mLeft = new Map<string, string[]>();	// 引き継がなかった呼び出しと、その先
	const ignored = (fn: string)=> note?.(tr('The template calls {0} at startup regardless of the condition of its [call]; check it', fn));
	for (const txt of aTxt) for (const code of typeof txt === 'string' ?walkCode(txt) :txt) {
		const {token, inMacro, inIf, after} = code;
		if (! token.startsWith('[')) continue;
		const [pre, name, args] = splitTag(oneLine(token));
		if (name !== 'call') continue;

		let fn = '', cond: string | undefined;
		mapArgs(args, (k, v)=> {
			if (k === 'fn') fn ||= unquote(v);
			else if (k === 'cond') cond ??= v;
			return undefined;
		});
		const isWild = fn.endsWith('*');
		const toDef = aDef.some(([from])=> isWild ?from.startsWith(fn.slice(0, -1)) :from === fn);
		// ラベルを指定した呼び出しと、呼び先が変数の呼び出しは、引き継げない
		const hasLabel = /(?<!\w)label\s*=/.test(args);
		const toChapter = aChapter.some(v=> isWild ?v.startsWith(fn.slice(0, -1)) :v === fn);
		if (/^[&%]/.test(fn) || hasLabel && (toDef || toChapter)) {
			if (! inMacro) note?.(tr('The [call] of {0} with label= or a variable was not carried over to the startup; add it by hand if needed', fn));
			continue;
		}
		if (hasLabel) continue;
		const a = aDef.filter(([from])=> isWild ?from.startsWith(fn.slice(0, -1)) :from === fn);
		// 本文や他の呼び出しがあるファイルは章とみなすので、呼ばない。中の定義は読まれない
		if (toChapter && a.length === 0) note?.(tr('{0}, called by main.an or sub.an, was treated as a chapter, so the startup does not call it; check its definitions', fn));
		// テンプレートが呼ぶ名前の定義は、呼ばない（改名した物は、テンプレートの定義と重なる）
		if ((inIf || cond !== undefined) && a.some(([from, to])=> from === to && REG_CALLED.test(from))) ignored(fn);
		for (const [from, to] of a) {
			if (from !== to && REG_CALLED.test(from)) note?.(tr('A [call] of {0} was removed because the template uses that name; the imported definitions are not loaded, so check it', from));
		}
		const aOther = a.filter(([from])=> ! REG_CALLED.test(from));
		if (aOther.length === 0) continue;

		// 条件で呼び分ける定義を全部読むと、定義が重なることがある。マクロやサブルーチンの中は、呼ぶ時が分からない
		if (inIf || inMacro || after) {
			mLeft.set(fn, aOther.map(([, to])=> to));
			continue;
		}

		for (const [, to] of aOther) {
			const macro = clash?.(to);
			if (macro !== undefined) {
				note?.(tr('{0} defines the macro [{1}], which the template also defines, so the startup does not call it. If you add the call, remove its other macros from airnovel_stub.sn', to, macro));
				continue;
			}
			const tag = (drop: boolean)=> `${pre}${name}${mapArgs(args, k=> k === 'fn' ?`fn=${q(to)}` :drop && k === 'cond' ?null :undefined)}]`;
			const e = m.get(to);
			// 条件の無い呼び出しがあれば、そちらにする。条件が違う時は、条件を外す
			if (! e || e.cond !== undefined && cond === undefined) {
				m.set(to, {cond, tag: tag(false)});
				mFrom.set(to, code);	// 条件の無い呼び出しの位置にする
			}
			else if (e.cond !== undefined && e.cond !== cond) {
				m.set(to, {cond: undefined, tag: tag(true).replace(/\s+\]$/, ']')});
				note?.(tr('The [call]s of {0} had different conditions, so it is called at startup without a condition; check it', fn));
			}
		}
	}
	// 他の呼び出しで引き継げた物は、知らせない（手で足すと、二重定義になる）
	for (const [fn, a] of mLeft) {
		if (a.some(to=> ! m.has(to))) note?.(tr('The [call] of {0} is inside [if], a macro or a subroutine, so it was not carried over to the startup; add it by hand if needed', fn));
	}
	for (const [to, {cond}] of m) {
		if (cond !== undefined) note?.(tr('A [call] of {0} keeps its condition; check that the variables it uses are set at startup', to));
	}
	// 呼び出し元の順に並べられるように、タグと呼び出した所の対応を返す
	for (const [to, {tag}] of m) {
		const from = mFrom.get(to);
		if (from !== undefined) mAt?.set(tag, from);
	}
	return [...m.values()].map(v=> v.tag);
}

// label のボタンの `cond=…`。属性の順や引用符の有無によらず読む
export function buttonCond(main: string, label: string): string | undefined {
	// 字句解析のトークンは改行が LF なので、本文もそろえて探す
	for (const {tag} of findTags(main.replaceAll('\r\n', '\n'), 'button')) {
		const h: {[k: string]: string[]} = {};
		mapArgs(splitTag(tag)[2], (k, v)=> {(h[k] ??= []).push(v); return undefined});	// 2つ目は `|既定値`
		const [cond, def] = h.cond ?? [];
		if (unquote(h.label?.[0] ?? '') !== label || cond === undefined) continue;

		// マクロの引数（`%…`）は、題名画面では解決できないので既定値を使う
		return `cond=${/^["'#]?%/.test(cond) && def !== undefined ?def :cond}`;
	}
	return undefined;
}

// 差分定義（章ではない）。scenario/ に置く作品もある
const REG_FACE_DEF = /^[^;\n]*\[(?:add_face\s|macro\s|call\s+fn\s*=\s*["']?face)/m;

// 定義だけで、本文の無いファイル。章も [call fn=face…] やマクロ定義を持つので、本文の有無で分ける
function isDefFile(txt: string): boolean {
	if (! REG_FACE_DEF.test(txt)) return false;

	let inMacro = false;
	for (const token of new Grammar().resolveScript(txt).aToken) {
		if (/^\[\s*macro\s/.test(token)) inMacro = true;
		else if (/^\[\s*endmacro\b/.test(token)) inMacro = false;
		// 本文か、マクロの外の進行タグがあれば章（選択肢や演出だけの章もある）
		else if (! inMacro && (/^\[\s*(jump|button|link|s|l|p)\b/.test(token)
		|| /^\[\s*call\s/.test(token) && ! /\bfn\s*=\s*["']?face/.test(token)
		|| ! /^[[;&*]/.test(token) && token.trim() !== '')) return false;
	}
	return true;
}


// [macro] の name。属性が次の行にあることもあるので、字句解析する
function macroNames(txt: string): string[] {
	return findTags(txt.replaceAll('\r\n', '\n'), 'macro').flatMap(({tag})=> {
		let name = '';
		mapArgs(splitTag(oneLine(tag))[2], (k, v)=> {if (k === 'name') name ||= unquote(v); return undefined});
		return name ?[name] :[];
	});
}

// 移したスクリプトが使うのに、出力先のどこにも定義の無いマクロ
function noteLostMacros(prj: string, aSn: string[], sLost: Set<string>, notes: string[], sDead: Set<string>, builtin: Set<string>): void {
	// 呼ばれない定義のマクロは、定義の無いものとして数え始める
	for (const fn of aSn) if (sDead.has(fn.slice(fn.lastIndexOf('/') +1, -3))) {
		for (const m of macroNames(read(join(prj, fn)))) sLost.add(m);
	}
	for (const [key, rel] of listFiles(prj)) {
		if (key.endsWith('.sn') && ! sDead.has(key.slice(key.lastIndexOf('/') +1, -3))) for (const m of macroNames(read(join(prj, rel)))) sLost.delete(m);
	}
	if (sLost.size === 0) return;

	const hUse = new Map<string, string[]>();
	for (const fn of aSn) {
		let ln = 1;
		for (const token of new Grammar().resolveScript(read(join(prj, fn))).aToken) {
			if (token.startsWith('[') && token.endsWith(']') && token.length > 2) {
				const [, name] = splitTag(token);
				if (sLost.has(name)) {
					const a = hUse.get(name) ?? [];
					a.push(`${fn}:${String(ln)}`);
					hUse.set(name, a);
				}
			}
			ln += token.split('\n').length -1;
		}
	}
	for (const [name, a] of hUse) notes.push(tr('The macro [{0}] is used but its definition was not imported: {1}', name, a.slice(0, 5).join(', ') +(a.length > 5 ?', …' :'')));
	// 組込タグと同じ名前は、定義するとエンジンが止まる
	const aStub = [...hUse.keys()].filter(v=> ! builtin.has(v));
	if (aStub.length === 0) return;

	// 未定義のタグがあるとそこで止まるので、何もしない定義を置く
	const pMain = join(prj, 'script/main.sn');
	const main = read(pMain);
	const regSub = /^([ \t]*)\[call fn=sub\]\n/m;
	if (! regSub.test(main)) {
		notes.push(tr('Not changed because the expected line is missing in the template: {0}', '[call fn=sub]'));
		return;
	}
	write(pMain, main.replace(regSub, '$&$1[call fn=airnovel_stub]\n'));
	write(join(prj, 'script/airnovel_stub.sn'), `; 定義を移せなかったマクロ。中身を書き足す\n${aStub.map(v=> `[macro name=${v} nowarn_unused=true]\n\t[trace text=${q(tr('⚠️ Warning: undefined macro {0} was called; write it in script/airnovel_stub.sn', v))}]\n[endmacro]\n`).join('')}[return]\n`);
	notes.push(tr('Placeholder macros were defined in script/airnovel_stub.sn so that the game does not stop; they show a message on screen when reached. Write their contents'));
}


// テンプレートの物に置き換わる main.an・sub.an にしか無く、引き継いでいない定義と変数を知らせる
function noteDropped(prj: string, sImp: Set<string>, aCode: T_CODE[], aCarry: string[], notes: string[]): void {
	const aTmpl: string[] = [];
	const aImp: string[] = [...aCarry];
	for (const [key, rel] of listFiles(prj)) {
		if (key.endsWith('.sn')) (sImp.has(nfc(rel)) ?aImp :aTmpl).push(read(join(prj, rel)));
	}
	// `&名前 = …` か [let name=名前]
	const varName = (token: string)=> {
		if (token.startsWith('&')) return /^&\s*([^\s=&]+)\s*=/.exec(token)?.[1];
		const [, tag, args] = splitTag(token);
		let name: string | undefined;
		if (/^let(_|$)/.test(tag)) mapArgs(args, (k, v)=> {if (k === 'name') name ??= unquote(v); return undefined});
		return name;
	};
	const sTmpl = new Set(aTmpl.flatMap(txt=> walkCode(txt).map(v=> oneLine(v.token))));
	const sTmplVar = new Set([...sTmpl].map(varName));
	// `tmp:x` と `x` は同じ変数
	// 属性名や本文の単語を拾わないように、式だけを探す
	const aExpr: string[] = [];
	for (const txt of aImp) for (const {token} of walkCode(txt)) {
		if (token.startsWith('&')) aExpr.push(token);
		else mapArgs(splitTag(token)[2], (k, v)=> {if (k === 'exp' || k === 'cond' || /^["'#]?&/.test(v)) aExpr.push(v); return undefined});
	}
	const txtImp = aExpr.join('\n').replaceAll(/(?<![\p{L}\p{N}_.:])tmp:/gu, '');
	const sDef = new Set<string>();
	const sVar = new Set<string>();
	for (const {token, inMacro} of aCode) {
		if (inMacro) continue;
		if (token.startsWith('[') && /^(char2macro|bracket2macro|ch_in_style|ch_out_style|add_face|loadplugin)$/.test(splitTag(token)[1])) {
			// 使えるプラグインは css だけ
			if (splitTag(token)[1] === 'loadplugin' && ! /(?<!\w)fn\s*=\s*["']?[^\s"'\]]*\.css(?![\w.])/.test(token)) continue;
			if (! sTmpl.has(oneLine(token))) sDef.add(token.replaceAll(/\s+/g, ' '));
			continue;
		}
		const name = varName(token);
		if (name === undefined || name === 'bgm_fn' || name.startsWith('pos.') || sTmplVar.has(name)) continue;
		// 移したスクリプトでは、`an.x` は `sn.x` になっている
		const bare = cnvVar(name).replace(/^tmp:/, '').replaceAll(/[$()*+.?[\\\]^{|}]/g, '\\$&');
		if (new RegExp(`(?<![\\p{L}\\p{N}_.:])${bare}(?![\\p{L}\\p{N}_.:])`, 'u').test(txtImp)) sVar.add(name);
	}
	const list = (s: Set<string>)=> [...s].slice(0, 10).join(', ') +(s.size > 10 ?', …' :'');
	if (sDef.size > 0) notes.push(tr('These definitions in main.an and sub.an were not carried over; add them by hand if needed: {0}', list(sDef)));
	if (sVar.size > 0) notes.push(tr('These variables set in main.an or sub.an are used but were not carried over; set them by hand: {0}', list(sVar)));
}


const REG_SYS_SCREEN = /^_(album|config|history|notice|saveload|ssmenu)$/;

// 移さなかったスクリプトへの呼び出し。そのままだと、ファイルが見つからず止まる
function noteSkippedRefs(prj: string, aSn: string[], aCode: T_CODE[], mSkipSn: Map<string, string>, notes: string[]): void {
	const sOut = new Set([...listFiles(prj).keys()].filter(k=> k.endsWith('.sn')).map(k=> k.slice(k.lastIndexOf('/') +1, -3)));
	const chk = (by: string, tag: string)=> {
		let fn = '';
		mapArgs(splitTag(tag)[2], (k, v)=> {if (k === 'fn') fn ||= unquote(v); return undefined});
		// `cha*` の呼び出しは、前方一致する名前を読む
		const isWild = fn.endsWith('*');
		for (const [name, from] of mSkipSn) {
			// テンプレートが置き換えるシステム画面を main.an・sub.an が呼ぶのは、知らせない
			if (by === 'main.an / sub.an' && REG_SYS_SCREEN.test(name)) continue;
			if ((isWild ?name.startsWith(fn.slice(0, -1)) :name === fn) && ! sOut.has(name)) notes.push(tr('{0} refers to {1}, which was not imported; add it by hand', by, from));
		}
	};
	const aName = ['jump', 'call', 'button', 'link', 'event', 'return'];
	for (const to of aSn) for (const {tag} of aName.flatMap(nm=> findTags(read(join(prj, to)), nm))) chk(to, tag);
	// main.an・sub.an はテンプレートの物に置き換わるので、そこからの呼び出しも調べる
	for (const {token, inMacro} of aCode) {
		// マクロの中は、使われていれば定義の無いマクロとして知らせる
		if (! inMacro && token.startsWith('[') && /^(jump|call)$/.test(splitTag(token)[1])) chk('main.an / sub.an', token);
	}
}


// 組込タグでもマクロでもないタグ（プラグインのタグ等）は、そこで止まる
function noteUnknownTags(prj: string, aSn: string[], notes: string[], builtin: Set<string>): void {
	const sDef = new Set([...listFiles(prj)].filter(([k])=> k.endsWith('.sn'))
		.flatMap(([, rel])=> macroNames(read(join(prj, rel)))));
	const hUse = new Map<string, string[]>();
	for (const fn of aSn) {
		let ln = 1;
		for (const token of new Grammar().resolveScript(read(join(prj, fn))).aToken) {
			if (token.startsWith('[') && token.endsWith(']') && token.length > 2) {
				const [, name] = splitTag(token);
				if (name !== '' && ! builtin.has(name) && ! sDef.has(name)) {
					const a = hUse.get(name) ?? [];
					a.push(`${fn}:${String(ln)}`);
					hUse.set(name, a);
				}
			}
			ln += token.split('\n').length -1;
		}
	}
	for (const [name, a] of hUse) notes.push(tr('The macro [{0}] is used but its definition was not imported: {1}', name, a.slice(0, 5).join(', ') +(a.length > 5 ?', …' :'')));
}


// IPA 明朝（ipam）を持ち込めない時は、テンプレートの IPAmj 明朝にする。指定だけ残ると代替フォントになる
function useIpamjm(prj: string, aSn: string[], notes: string[]): void {
	const has = (name: string)=> ['ttf', 'otf', 'woff', 'woff2'].some(ext=> existsSync(join(prj, `script/${name}.${ext}`)));
	if (has('ipam') || ! has('ipamjm')) return;

	const aDone: string[] = [];
	for (const fn of aSn) {
		const txt = read(join(prj, fn));
		// 本文の単語は変えないように、フォントを指定する所だけ
		const to = txt
			.replaceAll(/^(;#USE-FONT[ \t]+)ipam(?![\w-])/gm, '$1ipamjm')
			.replaceAll(/((?:font-family\s*:|(?<!\w)(?:fontFamily|val2fontNm)\s*=)\s*["']?)ipam(?![\w-])/g, '$1ipamjm');
		if (to === txt) continue;

		write(join(prj, fn), to);
		aDone.push(fn);
	}
	if (aDone.length > 0) notes.push(tr('The font ipam was not imported, so ipamjm is used instead: {0}', aDone.join(', ')));
}


// 静止画の [add_face] を写して、同じ位置に出る別名の定義を足す。定義が無ければ false
function addStillFace(prj: string, aSn: string[], name: string, still: string): boolean {
	const attr = (key: string)=> new RegExp(`(?<!\\w)${key}\\s*=\\s*(["'#]?)([^\\s"'#|;\\]]+)\\1`);
	// コメントの中の定義は使わない
	const aTag = aSn.flatMap(to=> {
		const txt = read(join(prj, to));
		return findTags(txt, 'add_face').map(v=> ({to, ...v}));
	});
	const names = aTag.map(v=> nfc(attr('name').exec(v.tag)?.[2] ?? ''));
	const i = names.indexOf(still);
	const e = aTag[i];
	if (! e || names.includes(name)) return false;

	let add = e.tag.replace(attr('name'), ()=> `name=${q(name)}`);
	// 末尾に足すと、タグ内のコメントに飲まれるので、名前の直後に足す
	if (! attr('fn').test(add)) add = add.replace(/^\[\s*add_face/, v=> `${v} fn=${q(still)}`);
	const txt = read(join(prj, e.to));
	write(join(prj, e.to), txt.slice(0, e.end) +add +txt.slice(e.end));
	return true;
}

// 元の作品が足すレイヤ（ふきだし等）がテンプレートに無ければ、元の重ね順で定義し直す
function carryLayers(prj: string, main: string, sImp: Set<string>, notes: string[]): void {
	const aFound = [...main.matchAll(/\[add_lay\s[^\]\n]*\]/g)].map(m=> m[0]);
	const attr = (tag: string, key: string)=> new RegExp(`(?<!\\w)${key}\\s*=\\s*(["'#]?)([^\\s"'#|;\\]]+)\\1`).exec(tag)?.[2];
	const names = (a: string[])=> a.map(v=> attr(v, 'layer') ?? '');
	// 属性がマクロの引数（`%…`）や式（`&…`）の物は、設定に書けない
	// 作品の変数は、設定を読む時点ではまだ無い。組込変数（const.）だけの式は評価できる
	const usesVar = (val: string)=> /^["'#]?&/.test(val) && [...val.replace(/^["'#]?&/, '').replaceAll(/(["'#])[^"'#]*\1/g, '')
		.matchAll(/(?<![\p{L}\p{M}\p{N}_.])[\p{L}_][\p{L}\p{M}\p{N}_.:]*(?![\p{L}\p{M}\p{N}_.:]|\s*\()/gu)].some(([v])=> ! /^(const\.|(true|false|null)$)/.test(v));
	const aVar = aFound.filter(v=> {
		const aVal: string[] = [];
		mapArgs(splitTag(v)[2], (_, val)=> {aVal.push(val); return undefined});
		// レイヤ名と種類は、組込変数の式でも書けない
		return aVal.some(val=> /^["'#]?%/.test(val) || usesVar(val)) || [attr(v, 'layer'), attr(v, 'class')].some(val=> val?.startsWith('&'));
	});
	if (aVar.length > 0) notes.push(tr('These definitions in main.an and sub.an were not carried over; add them by hand if needed: {0}', [...new Set(aVar)].join(', ')));
	const pSet = join(prj, 'theme/setting.sn');
	const txt = existsSync(pSet) ?read(pSet) :'';
	const aTmpl = txt.match(/^[ \t]*\[add_lay\s[^\]\n]*\]/gm) ?? [];
	const sTmpl = new Set(names(aTmpl));
	// テンプレートが setting.sn の外で定義するレイヤ（mes_sysmenu）は、足すと重なる
	const sElse = new Set([...listFiles(prj)].filter(([k, rel])=> k.endsWith('.sn') && k !== 'theme/setting.sn' && ! sImp.has(nfc(rel)))
		.flatMap(([, rel])=> names(read(join(prj, rel)).match(/^[ \t]*\[add_lay\s[^\]\n]*\]/gm) ?? [])));
	// `_` で始まるレイヤは、AIRNovel のシステム画面用
	const aAll = aFound.filter(v=> ! aVar.includes(v) && ! (sElse.has(attr(v, 'layer') ?? '') && ! sTmpl.has(attr(v, 'layer') ?? '')) && ! attr(v, 'layer')?.startsWith('_'));
	// 同じレイヤを2度足すと止まる
	const aOrg = aAll.filter((v, i)=> names(aAll).indexOf(attr(v, 'layer') ?? '') === i);
	// 全部テンプレートにあり、重ね順も同じなら、そのまま
	const sSame = new Set(names(aOrg));
	if (names(aOrg).every(v=> sTmpl.has(v)) && names(aOrg).join() === names(aTmpl).filter(v=> sSame.has(v)).join()) return;
	if (aTmpl.length === 0) {
		notes.push(tr('Not changed because the expected line is missing in the template: {0}', '[add_lay]'));
		return;
	}

	const sOrg = new Set(names(aOrg));
	const aLay = [...aOrg.map(v=> `${v.trim()}${MARK_ORG}`), ...aTmpl.filter(v=> ! sOrg.has(attr(v, 'layer') ?? '')).map(v=> v.trim())];
	const grp = names(aLay.filter(v=> attr(v, 'class') === 'grp'));
	const txtLay = names(aLay.filter(v=> attr(v, 'class') === 'txt' && ! sTmpl.has(attr(v, 'layer') ?? '')));
	let i = 0;
	let s = txt.replaceAll(/^[ \t]*\[add_lay\s[^\]\n]*\].*\n/gm, ()=> i++ === 0 ?`${rewrite(aLay.join('\n')).txt}\n` :'');
	s = replaceOne(s, /(?<=&dsp_lays_grp\s*=\s*')[^']*/, grp.join(','), 'dsp_lays_grp', notes);
	if (txtLay.length > 0) s = s.replaceAll(/(dsp_lays_grp\s*\+\s*',mes)/g, `$1,${txtLay.join(',')}`);
	write(pSet, s);
}

// 題名画面から [jump] などでたどれない章（章メニューなどからだけ入る章）
function noteUnreached(prj: string, aSn: string[], notes: string[]): void {
	const mSn = new Map<string, string>();
	for (const [key, rel] of listFiles(prj)) {
		if (key.endsWith('.sn')) mSn.set(key.slice(key.lastIndexOf('/') +1, -3), join(prj, rel));
	}
	const seen = new Set(['title', 'airnovel_pos', 'airnovel_txtlay']);
	for (const nm of seen) {	// 走査中に足した分も回る
		const path = mSn.get(nm);
		if (path === undefined) continue;
		for (const token of new Grammar().resolveScript(read(path)).aToken) {
			if (! token.startsWith('[') || ! token.endsWith(']') || token.length <= 2) continue;
			const [, name, args] = splitTag(token);
			if (! REG_SN_TAG.test(name)) continue;
			const fn = /(?<!\w)fn\s*=\s*(["'#]?)([^"'#|;\]]+?)\1(?=\s|$|\|)/.exec(args)?.[2];
			if (fn === undefined) continue;
			if (fn.endsWith('*')) for (const v of mSn.keys()) {if (v.startsWith(fn.slice(0, -1))) seen.add(v)}
			else seen.add(fn);
		}
	}
	const a = aSn.filter(v=> v.startsWith('script/')).map(v=> v.slice(7, -3))
		.filter(v=> ! seen.has(v) && ! REG_AUTO.test(v));
	if (a.length > 0) notes.push(tr('No route from the title screen leads to these scripts: {0}', a.join(', ')));
}


// エンジンが読む素材台帳。開き直せば拡張機能が作り直す
export function writePathJson(prj: string, notes: string[]): void {
	const h: {[name: string]: {[ext: string]: string | number}} = {};
	for (const [, real] of [...listFiles(prj)].sort(([a], [b])=> a < b ?-1 :1)) {
		const ext = extname(real).slice(1);
		const fn = real.slice(real.lastIndexOf('/') +1);
		if (! ext || fn === 'prj.json' || fn === 'path.json') continue;

		const name = nfc(fn.slice(0, -ext.length -1));
		const e = h[name] ??= {':cnt': 0};
		if (ext in e) {
			notes.push(tr('Duplicate name: {0}.{1} ({2} and {3})', name, ext, String(e[ext]), real));
			continue;
		}
		e[ext] = real;
		e[':cnt'] = Number(e[':cnt']) +1;
	}
	writeFileSync(join(prj, 'path.json'), JSON.stringify(h));
}
