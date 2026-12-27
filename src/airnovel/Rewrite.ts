/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2026-2027 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

// .an の中身を .sn へ書き換える（設計 2.3）。触るのはタグと & 代入だけで、本文は変えない

import {Grammar, REG_TAG, tagToken2Name_Args} from '../../server/src/Grammar';
import {chkQuote} from '../../server/src/chkQuote';
import {tr} from './tr';


// AnalyzeTagArg と同じ区切り方。先頭はコメント
const REG_ARG = /;[^\n]*|([^\s="'#|;]+)((?:\s|;[^\n]*\n)*=(?:\s|;[^\n]*\n)*)([^\s"'#|;]+|(["'#]).*?\4)(\|(?:[^\s"'#;]+|(["'#]).*?\6))?/g;

// 属性を1つずつ書き換える。f は新しい「名前=値」を返す（null で削除、undefined でそのまま）。
// `|既定値` も同じ f で直して引き継ぐ
export function mapArgs(args: string, f: (key: string, val: string)=> string | null | undefined): string {
	return args.replaceAll(REG_ARG, (all, key?: string, _eq?: string, val?: string, _q?: string, def?: string)=> {
		if (key === undefined || val === undefined) return all;
		const r = f(key, val);
		if (r === null) return '';
		const d = def === undefined ?undefined :f(key, def.slice(1));
		if (r === undefined && d === undefined) return all;

		const head = r ?? `${key}=${val}`;
		if (def === undefined || d === null) return head;
		return `${head}|${d === undefined ?def.slice(1) :d.slice(d.indexOf('=') +1)}`;
	});
}

// 元の作品から引き継いで、テンプレートのファイルに書いた行の印。拡大の時は元の倍率で直す
export const MARK_ORG = '\t; airnovel';

// タグの属性値にする。区切りになる文字があれば引用符で囲む
export const quote = (v: string)=> /[\s"'#|;=\]]/.test(v) ?v.includes("'") ?`"${v}"` :`'${v}'` :v;

export const unquote = (v: string)=> /^(["'#]).*\1$/s.test(v) ?v.slice(1, -1) :v;
const cssColor = (v: string)=> v.replace(/^0x/i, '#');

// `[` と名前の間の空白・改行を保ったまま分ける。組み直しは pre + 名前 + 属性 + `]`
export function splitTag(token: string): [pre: string, name: string, args: string] {
	// `[ ]` のような名前の無いタグは、例外にせず name を空にする
	if (! REG_TAG.test(token.slice(1, -1))) return ['[', '', token.slice(1, -1)];

	const [name] = tagToken2Name_Args(token);
	const i = token.indexOf(name, 1);
	return [token.slice(0, i), name, token.slice(i +name.length, -1)];
}

// TLF の layout 属性（k="v" の並び）を CSS にする。変換できない指定は dropped に入れる
const H_CSS: {[k: string]: [css: string, unit: string]} = {
	color		: ['color', ''],
	fontFamily	: ['font-family', ''],
	fontSize	: ['font-size', 'px'],
};
// 1つも読めない時は undefined（元の属性を残す）
function layout2style(val: string, dropped: string[]): string | null | undefined {
	const a: string[] = [];
	const aAttr = [...unquote(val).matchAll(/(\w+)\s*=\s*(["'])(.*?)\2/g)];
	if (aAttr.length === 0) return undefined;
	for (const [, k = '', , v = ''] of aAttr) {
		const c = Object.hasOwn(H_CSS, k) ?H_CSS[k] :undefined;
		if (! c) {
			if (k !== 'fontLookup') dropped.push(k);
			continue;
		}
		a.push(`${c[0]}: ${k === 'color' ?cssColor(v) :v}${c[1]};`);
	}
	return a.length > 0 ?quoteStyle(a.join(' ')) :null;
}

// layout や f_color から作った style が、元の style と重なると片方が失われるので、1つにする
function mergeStyle(tag: string, args: string, note: (msg: string)=> void): string {
	// 数えるのは属性だけ。`|既定値` は含めない
	const a = [...args.matchAll(REG_ARG)].filter(m=> m[1] === 'style');
	if (a.length < 2) return args;

	const v = a.map(m=> unquote(m[3] ?? ''));
	const byVar = v.some(s=> /^[&%]/.test(s));
	const style = a.some(m=> m[5] !== undefined) || byVar
		?undefined
		:quoteStyle(v.map(s=> s.trim().replace(/;?$/, ';')).join(' '));
	if (style === undefined) {
		note(byVar
			?tr('[{0} {1}=] uses a variable, so it was left as is; fix it by hand', tag, 'style')
			:tr('[{0} {1}=] could not be merged into one, so it was left as is; fix it by hand', tag, 'style'));
		return args;
	}
	let i = 0;
	return mapArgs(args, k=> k === 'style' ?i++ === 0 ?style :null :undefined);
}

// 中身に含まれない引用符で囲む。両方含むと書けないので undefined
function quoteStyle(css: string): string | undefined {
	const c = ["'", '"'].find(c=> ! css.includes(c));
	return c === undefined ?undefined :`style=${c}${css}${c}`;
}

// AIRNovel（Tweensy）の ease 名を、今の名前にする
const H_EASE: {[nm: string]: string} = {
	Back: 'Back', Bounce: 'Bounce', Circ: 'Circular', Circular: 'Circular', Cubic: 'Cubic', Elastic: 'Elastic',
	Expo: 'Exponential', Exponential: 'Exponential', Quad: 'Quadratic', Quadratic: 'Quadratic',
	Quart: 'Quartic', Quartic: 'Quartic', Quint: 'Quintic', Quintic: 'Quintic', Sine: 'Sinusoidal', Sinusoidal: 'Sinusoidal',
};
function cnvEase(val: string, note: (msg: string)=> void): string | undefined {
	const nm = unquote(val);
	if (nm === 'Linear.easeNone') return 'ease=Linear.None';

	const e = /^(\w+)\.ease(In|Out|InOut)$/.exec(nm);
	if (! e) return undefined;
	const [, fam = '', io = ''] = e;
	const to = Object.hasOwn(H_EASE, fam) ?H_EASE[fam] :undefined;
	if (! to) {
		note(tr('ease={0} has no matching name', nm));
		return undefined;
	}
	return `ease=${to}.${io}`;
}

// 値が文字列の属性。& で始まる式の時だけ、変数名を直す
export const REG_TEXT_KEY = /^(url|href|t|hint|text|r)$/;

// 素材やラベルの名前の属性。`an.ogg` や `*an.end` は変数ではない
export const REG_NAME_KEY = /^(fn|pic|label|face|bg|rule|join|[fl]\d)$/;

// 組込変数。順番に意味がある
export function cnvVar(token: string): string {
	return token
	.replaceAll('const.an.xmlConfig.', 'const.sn.config.')
	.replaceAll('const.flash.display.Stage.stageWidth', 'const.sn.config.window.width')
	.replaceAll('const.flash.display.Stage.stageHeight', 'const.sn.config.window.height')
	.replaceAll('const.an.eventArg', 'sn.eventArg')
	.replaceAll('const.an.', 'const.sn.')
	.replaceAll(/(?<![\w.]|\/\/)an\./g, 'sn.');
}


// 整数除算の ¥ は変数名の文字にも数えられるので、直前の名前と離す
const spaceYen = (v: string)=> v.replaceAll(/(?<=[\w.)\]])¥/g, ' ¥');


export type T_REWRITE = {
	txt		: string;
	notes	: {ln: number; msg: string}[];	// 手で確かめる箇所
};

// 本家 SKYNovel が受ける合成モード
const REG_SN_BLEND = /^(normal|add|multiply|screen)$/;

type T_SIZE_OF = (pic: string)=> {width: number; height: number} | undefined;

type T_AS_NAME = (v: string)=> string | undefined;
// 値に素材の名前が入る属性
const REG_PIC_KEY = /^(fn|pic|face|bg|rule|join|[fl]\d|b_pic|enter_pic|over_pic|enterse|clickse|leavese)$/;
// 分家の [add_fx] に同じ名前がある、粒子演出
const REG_FX = /^(snow|rain)$/;

// name・cond と `*`、コメントだけを残す
function onlyNameCond(args: string): string {
	const a = mapArgs(args, k=> k === 'name' || k === 'cond' ?undefined :null).replaceAll(/[ \t]{2,}/g, ' ').trim();
	return a === '' ?'' :` ${a}`;
}

function cnvTag(token: string, note: (msg: string)=> void, isSkyNovel: boolean, sizeOf?: T_SIZE_OF, asName?: T_AS_NAME, fxOf?: ReadonlyMap<string, string>): string {
	if (token.length < 2 || ! token.endsWith(']')) {
		note(tr('Unclosed tag'));
		return token;
	}
	if (! splitTag(token)[1]) {
		note(tr('Invalid tag syntax [{0}] (tag parsing)', token.replaceAll(/\s+/g, ' ')));
		return token;
	}
	const bad = chkQuote(splitTag(token)[2]);
	if (bad) note(bad === 'quote' ?tr('Check that the quotes are paired. A value may be ignored') :tr('Unclosed tag'));
	const [pre, name, args] = splitTag(token);
	let newName = name;
	const dropped: string[] = [];
	let newArgs = args;
	// 形を変える属性が変数だと中身が分からないので、そのまま残して知らせる
	const byVar = (key: string)=> {
		if (! new RegExp(`(?<!\\w)${key}\\s*=\\s*["'#]?[%&]`).test(args)) return false;

		note(tr('[{0} {1}=] uses a variable, so it was left as is; fix it by hand', name, key));
		return true;
	};
	// テンプレートの文字レイヤ設定マクロは style を自分で決めるので、layout は効かない
	if (name.startsWith('txt_lay_') && /(?<!\w)layout\s*=/.test(args)) note(tr('[{0} layout=] is ignored by the template macro; set the font by hand', name));
	switch (name) {
		case 'span':	// fall through
		case 'lay':
			if (! byVar('layout')) newArgs = mapArgs(args, (k, v)=> {
				if (k !== 'layout') return undefined;
				const r = layout2style(v, dropped);
				if (r === undefined) note(tr('[{0} layout=] could not be read, so it was left as is', name));
				return r;
			});
			break;

		case 'grp':		// 元は属性があれば抑止
			newArgs = mapArgs(args, k=> {
				if (k === 'nofo_txt') return 'fo_txt=false';
				if (k === 'nofi_txt') return 'fi_txt=false';
				return k === 'sysmenu_draw' ?null :undefined;
			});
			break;

		case 'link': {
			const keepColor = byVar('f_color');
			newArgs = mapArgs(args, (k, v)=> {
				if (k === 'href') return `url=${v}`;
				return k === 'f_color' && ! keepColor ?`style='color: ${cssColor(unquote(v))};'` :undefined;
			});
			break;
		}

		case 'wait_tsy':
			newArgs = mapArgs(args, k=> k === 'arrive' || k === 'backlay' ?null :undefined);
			break;

		case 'graph': {		// 元は画像の大きさで出る。今は省くと文字1字分
			if (! sizeOf) break;

			// コメントと他の属性値の中は見ない
			const h: {[k: string]: string} = {};
			mapArgs(args, (k, v)=> {h[k] ??= unquote(v); return undefined});	// `|既定値` で上書きしない
			const {pic, width, height} = h;
			if (width !== undefined && height !== undefined) break;
			// `*` で呼び出し側の大きさを受けるマクロでは、ここに書くとそちらが効かなくなる
			if (mapArgs(args, ()=> null).replaceAll(/;[^\n]*/g, '').includes('*')) {
				note(tr('[graph] could not be sized automatically, so add width= and height= by hand'));
				break;
			}
			if (pic === undefined || byVar('pic') || byVar('width') || byVar('height')) break;

			const size = sizeOf(pic);
			if (! size) {
				note(tr('The size of the image {0} could not be determined, so add width= and height= to [graph] by hand', pic));
				break;
			}
			// 片方だけある時は、画像の縦横比で補う
			const w = width === undefined
				?Math.round(height === undefined ?size.width :size.width *Number(height) /size.height)
				:undefined;
			const ht = height === undefined
				?Math.round(width === undefined ?size.height :size.height *Number(width) /size.width)
				:undefined;
			if (Number.isNaN(w) || Number.isNaN(ht)) {
				note(tr('[graph] could not be sized automatically, so add width= and height= by hand'));
				break;
			}

			// 末尾に足すと、タグ内のコメントに飲まれるので前に足す
			newArgs = `${w === undefined ?'' :` width=${String(w)}`}${ht === undefined ?'' :` height=${String(ht)}`}${args}`;
			break;
		}

		// AIRNovel の演出プラグイン。本家には同じ機能が無いので、空の定義を置く
		case 'add_tsyfx': {
			if (isSkyNovel) break;
			const h: {[k: string]: string} = {};
			mapArgs(args, (k, v)=> {h[k] ??= unquote(v); return undefined});
			const fx = h.class ?? '';
			if (! REG_FX.test(fx)) break;

			newName = 'add_fx';
			const layer = fxOf?.get(h.name ?? '') ?? 'base';
			newArgs = ` layer=${layer} fx=${fx}${onlyNameCond(args)}`;
			note(tr('[add_tsyfx] was changed to [add_fx] on the {0} layer; its position and size were dropped, so check it', layer));
			break;
		}

		case 'del_tsyfx':
			if (isSkyNovel) break;
		{
			const h: {[k: string]: string} = {};
			mapArgs(args, (k, v)=> {h[k] ??= unquote(v); return undefined});
			newName = 'clear_fx';
			newArgs = ` layer=${fxOf?.get(h.name ?? '') ?? 'base'}${onlyNameCond(args)}`;
			break;
		}

		case 'clear_asfilter':
			newName = 'clear_filter';
			break;

		case 'add_asfilter':
			newName = 'add_filter';
			newArgs = mapArgs(args, (k, v)=> k.startsWith('f_') ?`${k.slice(2)}=${v}` :undefined);
			break;
	}
	newArgs = mergeStyle(name, newArgs, note);
	newArgs = mapArgs(newArgs, (k, v)=> k === 'ease' ?cnvEase(v, note) :undefined);
	// マクロの文字色は CSS に埋め込まれる。属性値の # は引用符として読まれるので囲む
	newArgs = mapArgs(newArgs, (k, v)=> k === 'fcol' && /^["'#]?0x/i.test(v) ?`fcol='${cssColor(unquote(v))}'` :undefined);
	if (isSkyNovel) newArgs = mapArgs(newArgs, (k, v)=> {
		const nm = unquote(v);
		if (k !== 'blendmode' || /^[&%]/.test(nm) || REG_SN_BLEND.test(nm)) return undefined;

		note(tr('blendmode={0} is not supported by SKYNovel; changed to multiply', nm));
		return 'blendmode=multiply';
	});
	for (const k of dropped) note(tr('[{0} layout=]: {1} was dropped', name, k));

	newArgs = mapArgs(newArgs, (k, v)=> {
		if ((REG_TEXT_KEY.test(k) || REG_NAME_KEY.test(k)) && ! /^["'#]?&/.test(v)) return undefined;
		const to = cnvVar(v);
		return to === v ?undefined :`${k}=${to}`;
	});
	if (asName) newArgs = mapArgs(newArgs, (k, v)=> {
		if (/^["'#]?[&%]/.test(v) || k === 'url' || k === 'href') return undefined;
		const s = unquote(v);
		// 素材名の属性は `a,b` の並びもある。他の属性は、ファイル名そのものの時だけ
		const to = REG_PIC_KEY.test(k)
			?s.split(',').map(n=> asName(n) ?? n).join(',')
			:/\.[a-z0-9]+$/i.test(s) ?asName(s) ?? s :s;
		return to === s ?undefined :`${k}=${quote(to)}`;
	});
	newArgs = mapArgs(newArgs, (k, v)=> {
		if (! /^["'#]?&/.test(v) && k !== 'exp' && k !== 'cond') return undefined;
		const to = spaceYen(v);
		if (to === v) return undefined;
		return /^["'#]/.test(v) ?`${k}=${to}` :`${k}="${to}"`;
	});
	const t = `${pre}${newName}${newArgs}]`;
	if (/\bconst\.flash\./.test(t)) note(tr('const.flash.* needs manual fixing'));
	return t;
}

// 演出を出すマクロが、同じ中で絵を置くレイヤ（窓の外の景色など）。演出もそこに掛けると、
//	手前のレイヤの絵が窓枠になって、元の範囲指定に近い見た目になる。名前 → レイヤ
export function fxLayers(src: string, into: Map<string, string>): void {
	let layer = '', aName: string[] = [], inMacro = false;
	for (const token of new Grammar().resolveScript(src.replaceAll(/\r\n?/g, '\n')).aToken) {
		if (! token.startsWith('[') || ! token.endsWith(']')) continue;
		const [, name, args] = splitTag(token);
		const h: {[k: string]: string} = {};
		mapArgs(args, (k, v)=> {h[k] ??= unquote(v); return undefined});
		if (name === 'macro') {inMacro = true; layer = ''; aName = []}
		else if (name === 'endmacro') {
			if (layer) for (const v of aName) into.set(v, layer);
			inMacro = false;
		}
		else if (! inMacro) continue;
		else if (name === 'lay' && h.fn !== undefined && /^[^%&]/.test(h.layer ?? '%') && h.layer !== 'base') layer ||= h.layer ?? '';
		else if (name === 'add_tsyfx') aName.push(h.name ?? '');
	}
}

export function rewrite(src: string, {isSkyNovel = false, sizeOf, asName, fxOf}: {isSkyNovel?: boolean; sizeOf?: T_SIZE_OF; asName?: T_AS_NAME; fxOf?: ReadonlyMap<string, string>} = {}): T_REWRITE {
	const txt = src.replace(/^\uFEFF/, '').replaceAll(/\r\n?/g, '\n');
	const {aToken} = new Grammar().resolveScript(txt);
	if (aToken.join('') !== txt) throw new Error(tr('Some characters would be lost when tokenizing'));

	const notes: T_REWRITE['notes'] = [];
	let ln = 1;
	const a = aToken.map(token=> {
		const note = (msg: string)=> {notes.push({ln, msg})};
		const c = token.charAt(0);
		const r = c === '[' ?cnvTag(token, note, isSkyNovel, sizeOf, asName, fxOf) :c === '&' ?spaceYen(cnvVar(token)) :token;
		ln += token.split('\n').length -1;
		return r;
	});
	return {txt: a.join(''), notes};
}
