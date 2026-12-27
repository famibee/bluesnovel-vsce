/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2026-2027 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

// 変換した結果を、縦横比を変えずに大きくする（移行ツールの段階3。設計 2.5）

import {Grammar} from '../../server/src/Grammar';
import {listFiles} from './Analyze';
import {MARK_ORG, mapArgs, splitTag} from './Rewrite';
import {tr} from './tr';

import {readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import sharp from 'sharp';


// テンプレートの画像のうち拡大するもの。frames/ の画像は、フレームごと拡大される
const REG_TMPL_IMG = /^(rule\/.+|bg\/(black|white|title)|theme\/(wafuu1w?|_c2p))\.png$/;
// コマ割りの画像（名前.横x縦.拡張子）
const REG_SHEET = /\.(\d+)x(\d+)\.(png|jpe?g|webp)$/i;
// t= が文字のタグ
const REG_TEXT_TAG = /^(ch|span|ruby2|tcy)$/;
const REG_IMG = /\.(png|jpe?g|webp)$/i;
// テンプレートの画面部品が前提にする大きさ
const TMPL = {width: 1024, height: 768};
// 座標・寸法の属性
const REG_KEY = /^(x|y|left|top|right|bottom|center|middle|s_right|s_bottom|pos[0-2]?|left[0-2]|top[0-2]|break_fixed_left|break_fixed_top|sysmenu_top|dx|dy|l|t|w|h|width|height|pivot_x|pivot_y|b_left|b_top|b_width|b_height|pl|pr|pt|pb|blur_x|blur_y|hmax|vmax)$/;
// この2タグの x, y の '=n' は、文字の大きさに対する割合
const REG_CH_STYLE = /^ch_(in|out)_style$/;
const REG_PURE = /^(["']?)[-+=]*\d+(\.\d+)?(,[-+=]*\d+(\.\d+)?)*\1$/;
const REG_NUM = /\d+(\.\d+)?/g;
// 式の中では、倍率や割り算の数（一桁）は直さない。
// 二桁以上の寸法に足し引きする一桁は直す（`275-6`。番号の `f.i-1` は直さない）
// 比較する数、剰余の法、割る数、画面寸法に掛ける数は寸法ではない
const REG_NUM_EXPR = /(?<![\w.]|(?:%|\/|(?:width|height)\s*\*|[<>]=?|[=!]==?)\s*)(?:\d{2,}(?:\.\d+)?(?![\w.]|\s*(?:%|<|>|[=!]=))|(?<=(?<![\w.]|(?:[*/%]|[<>]=?|[=!]=)\s*)\d{2,}(?:\.\d+)?\s*[-+]\s*)\d(?![\w.]|\s*[*/%]|\s*\)\s*[*/%]))/g;

const mul = (s: string, r: number)=> String(Math.round(Number(s) *r));
// 位置の変数の値。数値だけなら一桁も直す
const mulExpr = (v: string, r: number, note?: T_NOTE)=> REG_PURE.test(v.trim())
	// 一桁の小数は、倍率や不透明度
	?v.replaceAll(REG_NUM, n=> n.includes('.') && Number(n) < 10 ?n :mul(n, r))
	:mulFormula(v, r, note);
// 比較する数は番号などのことがある。同じ数が寸法としても出る時（`x<200?200:x`）だけ直す。どちらも知らせる
type T_NOTE = (expr: string)=> void;
const REG_CMP = /(?<=[<>]=?\s*)\d{2,}(?![\w.])|(?<![\w.])\d{2,}(?=\s*[<>])/g;
function mulFormula(v: string, r: number, note?: T_NOTE): string {
	const sDim = new Set(v.match(REG_NUM_EXPR));
	const aCmp: string[] = [];
	// 寸法を直してから、比較の数を直す。REG_NUM_EXPR は比較の隣を直さないので、二重には掛からない
	const to = v.replaceAll(REG_NUM_EXPR, n=> mul(n, r)).replaceAll(REG_CMP, n=> {
		aCmp.push(n);
		return sDim.has(n) ?mul(n, r) :n;
	});
	if (aCmp.length > 0) note?.(v);
	return to;
}
// 文字枠マクロ（airnovel_txtlay.sn）の、寸法の変数
const REG_BOX_VAR = /^(&\s*(?:l|t|w|h|pl|pr|pt|pb)\s*=|&\s*air_(?:[wh]|p[lrtb])\s*=)/;
const REG_BOX_LET = /\bname\s*=\s*["']?(l|t|w|h|pl|pr|pt|pb|air_w|air_h|air_t|air_l)(?![\w.])/;
// 変換で作る余白と大きさの式は項の和なので、単独の数は一桁でも寸法
const REG_BOX_SUM = /^&\s*air_(?:[wh]|p[lrtb])\s*=/;
const mulSum = (v: string, r: number, note?: T_NOTE)=> v.split(/([-+])/)
	.map(t=> /^\s*\d+(\.\d+)?\s*$/.test(t) ?t.replace(t.trim(), n=> mul(n, r)) :mulFormula(t, r, note)).join('');
const mulAssign = (s: string, r: number, note?: T_NOTE)=> s.replace(/^([^=]*=)([\s\S]*)$/, (_, head: string, v: string)=> head + (REG_BOX_SUM.test(s) ?mulSum :mulExpr)(v, r, note));


// [tsy path=…] の `(x,y,透明度)` と `{x:…, y:…}` の座標
function scalePath(v: string, r: number): string {
	// 式で組み立てる物は、変数名の数字まで変わるので触らない
	if (/^["'#]?&/.test(v)) return v;

	const num = (s: string)=> s.replaceAll(REG_NUM, n=> mul(n, r));
	return v
		.replaceAll(/(\(\s*)([-=\d.]+|'[-=\d.,]*'|"[-=\d.,]*")?(?:(\s*,\s*)([-=\d.]+|'[-=\d.,]*'|"[-=\d.,]*"))?/g,
			(_, p: string, x = '', c = '', y = '')=> p +num(String(x)) +String(c) +num(String(y)))
		.replaceAll(/((?<![\w.])["']?[xy]["']?\s*:\s*["']?)([-=\d.,]+)/g, (_, head: string, n: string)=> head +num(n));
}


// 本文・顔の定義：タグの属性だけを直す
export function scaleSn(txt: string, r: number, note?: T_NOTE, isBox = false): string {
	return new Grammar().resolveScript(txt).aToken.map(token=> {
		if (token.startsWith('&')) return /^&\s*pos\./.test(token) || isBox && REG_BOX_VAR.test(token) ?mulAssign(token, r, note) :token;
		if (! token.startsWith('[') || ! token.endsWith(']')) return token;

		const [pre, name, args] = splitTag(token);
		if (name === 'let' && (/\bname\s*=\s*["']?pos\./.test(args) || isBox && REG_BOX_LET.test(args))) {
			return `${pre}${name}${mapArgs(args, (k, v)=> k === 'text' ?`text=${mulExpr(v, r, note)}` :undefined)}]`;
		}
		return `${pre}${name}${mapArgs(args, (k, v)=> {
			if (/^tsy(_frame)?$/.test(name) && k === 'path') return `${k}=${scalePath(v, r)}`;
			// CSS の中の px
			if (k.includes('style') && /\dpx/.test(v)) return `${k}=${v.replaceAll(/(\d+(\.\d+)?)px/g, (_, n: string)=> `${mul(n, r)}px`)}`;
			if (! REG_KEY.test(k) || (k === 't' && REG_TEXT_TAG.test(name))) return undefined;
			// こちらの pos は文字の番号
			if (k === 'pos' && /^let_(substr|char_at)$/.test(name)) return undefined;
			if (REG_CH_STYLE.test(name) && /^["'#]?=/.test(v)) return undefined;
			if (REG_PURE.test(v)) return `${k}=${v.replaceAll(REG_NUM, n=> mul(n, r))}`;
			return /^["'#]?&/.test(v) ?`${k}=${mulFormula(v, r, note)}` :undefined;
		})}]`;
	}).join('');
}


// テンプレートの sub.sn：数値を直す書き方を決めておく（色・時間・回数を混ぜない）
export function scaleSub(txt: string, r: number): string {
	const n = (_: string, head: string, v: string)=> head + mul(v, r);
	return txt.split('\n').map(line=> {
		if (/^\s*(;|%)|^\s*(sum|detail)=/.test(line)) return line;
		if (line.startsWith('&pos.')) return line.replaceAll(REG_NUM_EXPR, v=> mul(v, r));

		let s = line
			.replace(/(\[let name=(?:l|t|w|pr) text=(?:%(?:l|t|w|pr)\|)?)(\d+)/, n)
			.replace(/^(\s*&(?:pl|pt|pr|pb) = )(\d+)/, n)
			.replace(/(\[let name=sysmenu_left text=)(\d+)/, n)
			.replaceAll(/((?:sysmenu_left|\bt|\+w|&l|mp:h)\s*[-+])(\d+)/g, n)
			.replaceAll(/("offset":\[0,-?)(\d+)/g, n)
			.replaceAll(/( -)(40)(?=\*2)/g, n)
			// 寸法の無い文字ボタンは既定の 100x30 になるので、指定を足す
			.replace(/\[button layer=mes_sysmenu (?![^\]]*\swidth=)/, `$&width=${mul('100', r)} height=${mul('30', r)} `);
		if (/^\s*(\[txt_lay_|b_pic=)/.test(s)) s = s
			.replaceAll(/(%[lt]\|)(\d+)/g, n)
			.replaceAll(/((?<![\w.])(?:l|t|w|h|pl|pr|pt|pb|sysmenu_top)=-?)(\d+)(?![\d.*])/g, n)
			// 800x600 から拡大した名残の形
			.replaceAll('1.28*', `${String(Math.round(1.28 *r *1000) /1000)}*`)
			.replaceAll(/([-+])(36)(?!\d)/g, n);
		return s;
	}).join('\n');
}


// off は、元の作品の高さに合わせて置いた top を、テンプレートの基準に直す分
export function scaleTitle(txt: string, r: number, off = 0): string {
	return txt.split('\n').map(line=> line.includes('[button ')
		?line.replaceAll(/( (?:left|top|width|height)=)(\d+)/g, (_, head: string, v: string)=> head + String(Math.round(Number(v) *r +(head === ' top=' ?off :0))))
		:line).join('\n');
}


// テンプレートのファイル。直さないものは null
function scaleTmpl(key: string, src: string, r: number, frame: string, off: number): string | null {
	if (key.startsWith('frames/')) return src.replaceAll(/(\[add_frame [^\]]*?)(\])/g, `$1 ${frame}$2`);
	if (key === 'script/sub.sn') return scaleSub(src, r);
	if (key === 'theme/title.sn') return scaleTitle(src, r, off);
	if (key === 'theme/setting.sn') return src.replace(/(&font_size = )(\d+)/, (_, head: string, v: string)=> head + mul(v, r));
	return null;
}


// スプライトシートの定義のコマ座標
// r は横、ry は縦の倍率
export function scaleSheet(txt: string, r: number, ry = r): string {
	const o = <{frames?: unknown}>JSON.parse(txt);
	if (! o.frames) return txt;

	const walk = (v: unknown): unknown=> {
		if (Array.isArray(v)) return v.map(walk);
		if (typeof v !== 'object' || v === null) return v;
		// pivot と anchor は割合なので、中も直さない
		return Object.fromEntries(Object.entries(v).map(([k, c])=> {
			if (k === 'pivot' || k === 'anchor') return [k, <unknown>c];
			if (k === 'frame' && isRect(c)) return [k, frame(c, (<{rotated?: boolean}>v).rotated === true)];
			return [k, typeof c === 'number' && /^[xywh]$/.test(k) ?Math.round(c *(/[xw]/.test(k) ?r :ry)) :walk(c)];
		}));
	};
	// 位置と幅を別々に丸めると画像の外へはみ出すので、右端・下端を丸めてから引く。
	// rotated のコマは、画像の中では幅と高さが入れ替わっている
	type T_RECT = {x: number; y: number; w: number; h: number};
	// `frame` という名前のアニメーションもあるので、矩形だけを扱う
	const isRect = (c: unknown): c is T_RECT=> typeof c === 'object' && c !== null
		&& ['x', 'y', 'w', 'h'].every(k=> typeof (<{[k: string]: unknown}>c)[k] === 'number');
	const frame = ({x, y, w, h}: T_RECT, rotated: boolean)=> {
		const span = (from: number, len: number, m: number)=> Math.round((from +len) *m) -Math.round(from *m);
		return {
			x: Math.round(x *r), y: Math.round(y *ry),
			w: rotated ?span(y, w, ry) :span(x, w, r),
			h: rotated ?span(x, h, r) :span(y, h, ry),
		};
	};
	return JSON.stringify(walk(o));
}


// 拡大すると1コマ目だけになる画像。APNG は sharp では1枚の絵に見えるので、acTL の有無で知る
const isAnime = (key: string, buf: Buffer, pages = 1)=> pages > 1 || /\.png$/i.test(key) && isApng(buf);
// `acTL` チャンクは最初の `IDAT` より前にある。画素データの中の同じ並びは数えない
function isApng(buf: Buffer): boolean {
	// 署名 8 バイトの後は「長さ 4・種類 4・中身・CRC 4」の繰り返し
	for (let i = 8; i +8 <= buf.length; i += buf.readUInt32BE(i) +12) {
		const type = buf.toString('latin1', i +4, i +8);
		if (type === 'acTL') return true;
		if (type === 'IDAT') break;
	}
	return false;
}

// imported は convert() が返す、元の作品から作ったファイル。素材は元の高さ、テンプレートは 768 を基準に拡大する
export async function scale(out: string, height: number, imported: string[]): Promise<{images: number; notes: string[]}> {
	const prj = join(out, 'doc/prj');
	const notes: string[] = [];
	const pPrj = join(prj, 'prj.json');
	const oPrj = <{window: {width: number; height: number}}>JSON.parse(readFileSync(pPrj, 'utf8'));
	const org = oPrj.window;
	const rA = height /org.height;
	const rT = height /TMPL.height;
	if (rA === 1 && rT === 1) return {images: 0, notes};

	const win = {width: Math.round(org.width *rA), height};
	oPrj.window = win;
	writeFileSync(pPrj, JSON.stringify(oPrj, null, '\t') +'\n');

	// フレームは中身を変えず、全体を拡大する（拡大の基準点は中央）
	const frame = `x=${String((win.width -TMPL.width) /2)} y=${String((win.height -TMPL.height) /2)} width=${String(TMPL.width)} height=${String(TMPL.height)} scale_x=${String(rT)} scale_y=${String(rT)}`;
	const off = rT *(TMPL.height -org.height);
	const sImp = new Set(imported.map(v=> v.normalize('NFC')));

	let images = 0;
	const aSvg: string[] = [];
	const aAnime: string[] = [];
	const aBadJson: string[] = [];
	// コマ割りの画像は、1コマを丸めてから並べる（割り切れる大きさを保つ）。
	// 対の JSON も同じ倍率にするので、画像を直す前に求める
	const size = (v: number, n: string, r: number)=> Math.round(v /Number(n) *r) *Number(n);
	const mSheet = new Map<string, [x: number, y: number]>();
	const sAsIs = new Set<string>();
	for (const [key, rel] of listFiles(prj)) {
		if (rA !== 1 && sImp.has(key) && REG_IMG.test(key) && ! REG_SHEET.test(key)) {
			const buf = readFileSync(join(prj, rel));
			if (isAnime(key, buf, (await sharp(buf).metadata()).pages)) sAsIs.add(key.replace(REG_IMG, '.json'));
		}
		const m = REG_SHEET.exec(key);
		if (! m || ! sImp.has(key) || rA === 1) continue;

		const buf = readFileSync(join(prj, rel));
		const meta = await sharp(buf).metadata();
		const json = `${key.slice(0, m.index)}.json`;
		if (isAnime(key, buf, meta.pages)) {sAsIs.add(json); continue}	// 画像を拡大しないので、JSON もそのまま

		const {width: w, height: h} = meta;
		const [, cols = '1', rows = '1'] = m;
		mSheet.set(json, [size(w, cols, rA) /w, size(h, rows, rA) /h]);
	}

	for (const [key, rel] of listFiles(prj)) {
		const path = join(prj, rel);
		const own = sImp.has(key);
		if (own && /\.svg$/i.test(key)) aSvg.push(key);
		if (REG_IMG.test(key) && (own || REG_TMPL_IMG.test(key))) {
			const r = own ?rA :rT;
			if (r === 1) continue;
			const buf = readFileSync(path);
			const img = sharp(buf);
			const {width, height: h, pages = 1} = await img.metadata();
			if (isAnime(key, buf, pages)) {
				aAnime.push(key);
				continue;
			}
			const [, cols = '1', rows = '1'] = REG_SHEET.exec(key) ?? [];
			const to = img.resize(size(width, cols, r), size(h, rows, r), {fit: 'fill'});
			if (/\.jpe?g$/i.test(key)) to.jpeg({quality: 95});
			writeFileSync(path, await to.toBuffer());
			++images;
			continue;
		}

		if (own && key.endsWith('.json')) {
			if (rA === 1 || sAsIs.has(key)) continue;
			// スプライトシートでない JSON が壊れていても、拡大は続ける
			try {writeFileSync(path, scaleSheet(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''), ...mSheet.get(key) ?? <const>[rA, rA]))}
			catch {aBadJson.push(key)}
			continue;
		}
		if (! key.endsWith('.sn')) continue;

		const src = readFileSync(path, 'utf8');
		const note = (expr: string)=> {notes.push(tr('Check the numbers compared in {0}; they are enlarged only when the same number is used as a size: {1}', key, expr))};
		let dst = own ?scaleSn(src, rA, note, key === 'script/airnovel_txtlay.sn') :scaleTmpl(key, src, rT, frame, off);
		if (dst === null) continue;
		const changed = dst !== src;
		// テンプレートのファイルに引き継いだ行は、元の作品の座標
		if (! own) dst = dst.split('\n').map(v=> v.endsWith(MARK_ORG) ?scaleSn(v, rA, note) :v).join('\n');

		if (dst !== src) writeFileSync(path, dst);
		if (! changed && ! own && rT !== 1 && /^(script\/sub|theme\/(title|setting))\.sn$/.test(key)) notes.push(tr('Settings to enlarge were not found: {0}', key));
	}

	if (aAnime.length > 0) notes.push(tr('Animated images were not enlarged: {0}', aAnime.join(', ')));
	if (aBadJson.length > 0) notes.push(tr('These JSON files could not be read, so they were not changed: {0}', aBadJson.join(', ')));
	if (aSvg.length > 0 && rA !== 1) notes.push(tr('SVG images were not enlarged: {0}', aSvg.join(', ')));
	return {images, notes};
}
