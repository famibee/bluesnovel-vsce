/*
	シナリオ(.sn、AIRNovel の .an)と画像の伏せ字化・復元。vscode には依存しない。
	設定画面のスイッチ（main.ts）と、コマンドライン版（tools/mask）が使う

	約束：本文は一切出力しない。出すのは件数・ファイル名・行番号・段落番号だけ。
	例外の message にも本文が混じり得るので、表示するのは種類だけにする
*/

// 添字は直前に自分で作った配列の中だけを指す
/* eslint-disable @typescript-eslint/no-non-null-assertion */

import {copyFile, mkdir, readdir, readFile, rename, rm, writeFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {createHash, randomBytes} from 'node:crypto';
import {basename, dirname, extname, join, relative, sep} from 'node:path';
import type {Sharp} from 'sharp';
import {Grammar} from '../../server/src/Grammar';
import {dirVault, isMask} from './state';


// ==== 文字の置き換え
// 禁則処理に関わる文字と繰り返し記号は、行の折り返しが変わらないよう残す
const KEEP = new Set('ーｰ々〆ゝゞヽヾﾞﾟ');
const A_PH: [RegExp, string][] = [
	[/[ぁぃぅぇぉっゃゅょゎゕゖ]/u,	'っ'],
	[/\p{sc=Hiragana}/u,			'あ'],
	[/[ァィゥェォッャュョヮヵヶㇰ-ㇿｧ-ｯ]/u, 'ッ'],
	[/[ｦ-ﾝ]/u,						'ｱ'],
	[/\p{sc=Katakana}/u,			'ア'],
	[/\p{sc=Han}/u,					'漢'],
	[/[Ａ-Ｚ]/u, 'Ａ'], [/[ａ-ｚ]/u, 'ａ'], [/[０-９]/u, '０'],
	[/[A-Z]/u, 'A'], [/[a-z]/u, 'a'], [/[0-9]/u, '0'],
	[/[\p{L}\p{Nd}]/u,				'他'],
];
// 置き換え先（伏せ字化する文字でなければ undefined）。asciiKeep は [let_ml] の中身用
function toPh(c: string, asciiKeep: boolean): string | undefined {
	if (KEEP.has(c) || (asciiKeep && c <= '\x7F')) return undefined;
	return A_PH.find(([r])=> r.test(c))?.[1];
}


// ==== トークン分割
type Tkn = {s: string; kind: 'body' | 'letml' | 'code' | 'nl'; ln: number};

function tokenize(grm: Grammar, src: string): Tkn[] {
	const a: string[] = [];
	let cur = 0;
	for (const s of grm.resolveScript(src).aToken) {
		const i = src.indexOf(s, cur);
		if (i > cur) a.push(src.slice(cur, i));	// 取りこぼしは本文扱い（伏せ字化する側へ倒す）
		a.push(s);
		cur = i +s.length;
	}
	if (cur < src.length) a.push(src.slice(cur));

	let ln = 1, letml = false;
	return a.map(s=> {
		const kind: Tkn['kind'] = letml ?'letml'
			: s.startsWith('\n') ?'nl'
			: s.startsWith('\t') || (s.length > 1 && /^[[*&]/.test(s)) || s === '[' ?'code'
			: 'body';	// コメントもここ
		letml = ! letml && grm.testTagLetml(s);
		const t = {s, kind, ln};
		ln += s.split('\n').length -1;
		return t;
	});
}

const REG_MARK = /^;【(\d+)】[ \t]*$/;
const REG_SN = /\.(sn|an)$/i;
const REG_JA = /[\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Han}]/u;


// ==== シナリオの伏せ字化
type Key = {
	paras	: {[no: string]: string};	// 段落番号 → 元の文字列
	cmts	: {[no: string]: string[]};	// 段落番号 → 伏せ字にしたコメント（後から足した物と区別する）
	bk?		: string[];					// 最適化の退避素材で伏せ字にした画像（プロジェクトからの相対パス）
	hash?	: {[rel: string]: string};	// 伏せ字にした画像の内容。差し替えられたかを見る
	derived?: string[];					// 伏せ字にした時点で、退避素材から作られていた webp
	files	: {[rel: string]: {nos: string[]}};
	images	: string[];
};

function maskSn(grm: Grammar, src: string, nextNo: ()=> string, {paras, cmts}: Pick<Key, 'paras' | 'cmts'>) {
	const aTkn = tokenize(grm, src);
	const nos: string[] = [];
	const aWarn: number[] = [];	// コード部分に日本語が残る行
	let out = '', chunk = '', org = '';
	let aCmt: string[] = [];
	const flush = ()=> {
		if (org) {
			const no = nextNo();
			paras[no] = org;
			cmts[no] = aCmt;
			nos.push(no);
			out += `;【${no}】\n`;
		}
		out += chunk;
		chunk = org = '';
		aCmt = [];
	};
	for (const {s, kind, ln} of aTkn) {
		if (kind === 'nl') {flush(); out += s; continue}
		if (REG_MARK.test(s)) throw Object.assign(Error(), {code: `原文に段落番号と同じ形のコメントがあります（${String(ln)} 行目） / A comment in the original looks like a paragraph number (line ${String(ln)})`});
		if (kind === 'code') {
			if (REG_JA.test(s)) aWarn.push(ln);
			chunk += s;
			continue;
		}
		let masked = '';
		for (const c of s) {
			const ph = toPh(c, kind === 'letml');
			if (ph) org += c;
			masked += ph ?? c;
		}
		if (kind === 'body' && s.startsWith(';')) aCmt.push(masked);
		chunk += masked;
	}
	flush();
	return {out, nos, aWarn};
}


// ==== シナリオの復元
function restoreSn(grm: Grammar, src: string, {paras, cmts}: Pick<Key, 'paras' | 'cmts'>, used: Set<string>) {
	const aTkn = tokenize(grm, src);
	const aErr: string[] = [];
	type Seg = {no: string; mark: number; a: number[]};
	const aSeg: Seg[] = [{no: '', mark: -1, a: []}];
	const drop = new Set<number>;
	aTkn.forEach((t, i)=> {
		const m = t.kind === 'body' ?REG_MARK.exec(t.s) :null;
		if (m) {
			aSeg.push({no: m[1] ?? '', mark: i, a: []});
			drop.add(i);
		}
		else if (t.kind === 'body' || t.kind === 'letml') aSeg.at(-1)?.a.push(i);
	});

	for (const {no, mark, a} of aSeg) {
		const org = Array.from(paras[no] ?? '');
		let k = 0, ok = true, dupCmt = false;
		const aNew: string[] = [];
		const aCmt = [...cmts[no] ?? []];
		// 元からあるコメントと同じ物が増えていたら、どれが元の行か分からない
		for (const c of new Set(aCmt)) {
			if (a.filter(i=> aTkn[i]!.kind === 'body' && aTkn[i]!.s === c).length > aCmt.filter(v=> v === c).length) {ok = false; dupCmt = true}
		}
		for (const i of a) {
			const {s, kind} = aTkn[i]!;
			if (kind === 'body' && s.startsWith(';')) {	// 伏せ字の間に足したコメントは、そのまま残す
				const j = aCmt.indexOf(s);
				if (j < 0) {aNew.push(s); continue}
				aCmt.splice(j, 1);
			}
			let r = '';
			for (const c of s) {
				const letml = kind === 'letml';
				if (toPh(c, letml) !== c && ! isPh(c, letml)) {r += c; continue}

				const o = org[k++];
				if (o === undefined || toPh(o, letml) !== c) ok = false;
				r += o ?? c;
			}
			aNew.push(r);
		}
		const dup = no !== '' && used.has(no);
		if (no) used.add(no);
		if (ok && k === org.length && ! dup && (! no || no in paras)) {
			a.forEach((i, j)=> {aTkn[i]!.s = aNew[j]!});
			if (mark >= 0) {
				aTkn[mark]!.s = '';
				const nx = aTkn[mark +1];
				if (nx?.s.startsWith('\n')) nx.s = nx.s.slice(1);
			}
		}
		else {
			const ln = aTkn[mark >= 0 ?mark :a[0] ?? 0]?.ln ?? 1;
			aErr.push(no
				? `段落 / paragraph【${no}】（${String(ln)} 行目 / line）：${dup ?'番号が重複 / duplicated number' :dupCmt ?'元からあるコメントと同じ内容の行が増えている / a comment line was duplicated' :no in paras ?`伏せ字の数か種類が合わない（元 ${String(org.length)} 字、今 ${String(k)} 字） / masked characters do not match` :'知らない番号 / unknown number'}`
				: `${String(ln)} 行目以降：段落番号の無い所に伏せ字がある / masked characters without a paragraph number (from this line)`);
		}
	}
	return {out: aTkn.map(t=> t.s).join(''), aErr};
}
// 伏せ字化の置き換え先そのものか
const S_PH = new Set(A_PH.map(([, ph])=> ph));
const isPh = (c: string, asciiKeep: boolean)=> S_PH.has(c) && ! (asciiKeep && c <= '\x7F');


// ==== 改行コードと BOM
type Fmt = {bom: string; crlf: boolean};
async function readText(path: string): Promise<{txt: string; fmt: Fmt}> {
	let raw: string;
	try {raw = new TextDecoder('utf-8', {fatal: true, ignoreBOM: true}).decode(await readFile(path))}
	catch {throw Object.assign(Error(), {code: `UTF-8 でないファイルがあるので中止しました / Aborted, not UTF-8: ${path}`})}
	const bom = raw.startsWith('\uFEFF') ?'\uFEFF' :'';
	return {txt: raw.slice(bom.length).replaceAll('\r\n', '\n'), fmt: {bom, crlf: raw.includes('\r\n')}};
}
const encodeText = (txt: string, {bom, crlf}: Fmt)=> bom +(crlf ?txt.replaceAll('\n', '\r\n') :txt);
const writeText = (path: string, txt: string, fmt: Fmt)=> writeSafe(path, encodeText(txt, fmt));
// 別名で書いてから置き換える。途中で落ちても、欠けたファイルは残らない（'.' 始まりは走査しない）
async function writeSafe(path: string, data: string | Uint8Array) {
	const tmp = join(dirname(path), `.${basename(path)}.tmp`);
	await writeFile(tmp, data);
	await rename(tmp, path);
}


// ==== 保管データの暗号化
// RC4 は脆弱。狙いは秘密を守ることではなく、復号しない限り本文が目に入らないようにすること
export function rc4(data: Uint8Array, key: Uint8Array): Buffer {
	const S = Uint8Array.from({length: 256}, (_, i)=> i);
	const swap = (i: number, j: number)=> {const t = S[i]!; S[i] = S[j]!; S[j] = t};
	for (let i = 0, j = 0; i < 256; ++i) {
		j = (j +S[i]! +key[i %key.length]!) & 255;
		swap(i, j);
	}
	const out = Buffer.alloc(data.length);
	for (let n = 0, i = 0, j = 0; n < data.length; ++n) {
		i = (i +1) & 255;
		j = (j +S[i]!) & 255;
		swap(i, j);
		out[n] = data[n]! ^ S[(S[i]! +S[j]!) & 255]!;
	}
	return out;
}
const FN_KEY = 'rc4_key.txt';
// 鍵はファイルの文字列（前後の空白は除く）。無ければ作る
async function loadKey(dir: string, make = true): Promise<Buffer> {
	const path = join(dir, FN_KEY);
	if (make && ! existsSync(path)) await writeFile(await put(path), randomBytes(16).toString('hex') +'\n');
	const key = Buffer.from((await readFile(path, 'utf8')).trim());
	if (key.length === 0 || key.length > 256) throw Object.assign(Error(), {code: `${FN_KEY} は 1〜256 バイトにしてください / must be 1-256 bytes`});
	return key;
}
const writeEnc = async (path: string, data: Uint8Array, key: Buffer)=> writeSafe(await put(`${path}.rc4`), rc4(data, key));
const readEnc = async (path: string, key: Buffer)=> rc4(await readFile(`${path}.rc4`), key);
async function readKey(dir: string, rc4Key: Buffer): Promise<Key> {
	const txt = (await readEnc(join(dir, 'key.json'), rc4Key)).toString('utf8');
	try {	// Windows で作った物の区切りもそろえる
		return <Key>JSON.parse(txt, (k, v: unknown)=> {
			if (typeof v === 'string' && k !== '' && /\.(sn|ssn|an|jpe?g|png|webp)$/i.test(v)) return slash(v);
			if (k === 'files' || k === 'hash') return Object.fromEntries(Object.entries(<object>v).map(([p, w])=> [slash(p), w]));
			return v;
		});
	}
	catch {throw Object.assign(Error(), {code: '保管データを復号できません（rc4_key.txt が違うか、壊れています） / Cannot decrypt the vault (wrong rc4_key.txt or damaged)'})}
}


// ==== 画像
const esc = (s: string)=> s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
async function maskImg(src: string, dst: string) {
	// 画像を作る時だけ読み込む（戻すだけなら sharp は要らない）。NODE_PATH が効くように require で読む
	// eslint-disable-next-line @typescript-eslint/no-require-imports
	const sharp = <typeof import('sharp').default><unknown>require('sharp');
	const ext = extname(src).toLowerCase();
	const img = sharp(await readFile(src)).rotate();
	const {data, info} = await img.ensureAlpha().raw().toBuffer({resolveWithObject: true});
	const {width, height, channels} = info;
	let opaque = true;
	for (let i = 3; i < data.length; i += channels) if (data[i] !== 255) {opaque = false; break}

	let out: Sharp;
	if (ext === '.jpg' || ext === '.jpeg' || opaque) {	// 背景：灰一色とファイル名
		const name = basename(src);
		const size = Math.max(8, Math.min(height /8, width /(name.length *0.65)));
		const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${String(width)}" height="${String(height)}"><text x="50%" y="50%" font-family="sans-serif" font-size="${String(size)}" fill="#fff" text-anchor="middle" dominant-baseline="central">${esc(name)}</text></svg>`;
		out = sharp({create: {width, height, channels: 3, background: '#808080'}}).composite([{input: Buffer.from(svg)}]);
	}
	else {	// 立ち絵：透明度はそのまま、色を濃い灰にする
		for (let i = 0; i < data.length; i += channels) data.fill(0x40, i, i +3);
		out = sharp(data, {raw: {width, height, channels}});
	}
	await (ext === '.png' ?out.png() :ext === '.webp' ?out.webp({lossless: true}) :out.jpeg()).toFile(dst);
}


// ==== 共通
// 保管データは OS をまたぐので、相対パスは '/' 区切りにそろえる
const slash = (p: string)=> p.replaceAll('\\', '/');
async function walk(dir: string, base = dir, aLink?: string[]): Promise<string[]> {
	const a: string[] = [];
	for (const d of await readdir(dir, {withFileTypes: true})) {
		if (d.name.startsWith('.') || d.name === 'node_modules') continue;
		const p = join(dir, d.name);
		if (d.isSymbolicLink()) aLink?.push(relative(base, p));
		if (d.isDirectory()) a.push(...await walk(p, base, aLink));
		else if (d.isFile()) a.push(slash(relative(base, p)));
	}
	return a.sort();
}
const isEmpty = async (dir: string)=> {	// 鍵ファイルだけなら空とみなす
	try {return (await readdir(dir)).every(v=> v === FN_KEY)}
	catch (e) {return (<NodeJS.ErrnoException>e).code === 'ENOENT'}
};
function chkApart(a: string[]) {
	if (a.some((p, i)=> a.some((q, j)=> i !== j && (p +sep).startsWith(q +sep))))
		throw Object.assign(Error(), {code: 'フォルダ同士は、同じや入れ子にできません / Folders must not be the same or nested'});
}
const put = async (path: string)=> {await mkdir(dirname(path), {recursive: true}); return path};

async function grammar(dir: string, a: string[]): Promise<Grammar> {
	const grm = new Grammar;
	const prj = a.find(p=> basename(p) === 'prj.json');
	if (prj) {
		const o = <{init?: {escape?: string}}>JSON.parse(await readFile(join(dir, prj), 'utf8'));
		grm.setEscape(o.init?.escape ?? '');
	}
	const anprj = a.find(p=> basename(p) === 'config.anprj');	// AIRNovel
	if (anprj) {
		const ce = /<init\s[^>]*?\bescape="([^"]*)"/.exec(await readFile(join(dir, anprj), 'utf8'))?.[1];
		if (ce) grm.setEscape(ce);
	}
	return grm;
}

let now = '';	// 失敗した時に示すファイル名
const err = (code: string)=> Object.assign(Error(), {code});


export async function mask(src: string, out: string, vault: string, aCopy: string[] = [], given?: Buffer) {
	chkApart([src, out, vault]);
	if (! await isEmpty(out) || ! await isEmpty(vault)) throw Object.assign(Error(), {code: '出力先と保管先は、空のフォルダにしてください / Output and vault folders must be empty'});

	const aLink: string[] = [];
	const a = await walk(src, src, aLink);
	if (aLink.length > 0) throw err(`リンクの先は伏せ字にできないので中止しました / Aborted, symbolic links: ${aLink.join(', ')}`);
	const grm = await grammar(src, a);
	const key: Key = {paras: {}, cmts: {}, files: {}, images: []};
	let no = 0;
	const nextNo = ()=> String(no += 10).padStart(3, '0');
	const aWarn: string[] = [];
	let skip = 0;
	await mkdir(vault, {recursive: true});
	const rc4Key = given ?? await loadKey(vault);
	for (const rel of a) {
		now = rel;
		const ext = extname(rel).toLowerCase();
		const from = join(src, rel);
		if (REG_SN.test(ext)) {
			const {txt, fmt} = await readText(from);
			const r = maskSn(grm, txt, nextNo, key);
			// 戻せることをその場で確かめる
			const back = restoreSn(grm, r.out, key, new Set);
			if (back.aErr.length > 0 || back.out !== txt) throw Object.assign(Error(), {code: '元に戻せないことが分かったので中止しました / Aborted, the result could not be restored'});

			await writeText(await put(join(out, rel)), r.out, fmt);
			key.files[rel] = {nos: r.nos};
			if (r.aWarn.length > 0) aWarn.push(`${rel}: ${r.aWarn.join(',')} 行目`);
		}
		else if (['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) {
			await maskImg(from, await put(join(out, rel)));
			await writeEnc(join(vault, 'img', rel), await readFile(from), rc4Key);
			key.images.push(rel);
		}
		else if (aCopy.includes(ext.slice(1))) await copyFile(from, await put(join(out, rel)));
		else ++skip;
	}
	now = '';
	await writeEnc(join(vault, 'key.json'), Buffer.from(JSON.stringify(key)), rc4Key);

	console.log(`シナリオ ${String(Object.keys(key.files).length)} 件・段落 ${String(no /10)}・画像 ${String(key.images.length)} 件を伏せ字化。コピーしなかったファイル ${String(skip)} 件`);
	if (aWarn.length > 0) console.log(`⚠️ タグ・ラベル・&式の中に日本語が残っています（本文扱いしないので、そのままです）\n  ${aWarn.join('\n  ')}`);
}


export async function restore(maskDir: string, vault: string, out: string): Promise<boolean> {
	chkApart([maskDir, vault, out]);
	if (! await isEmpty(out)) throw Object.assign(Error(), {code: '出力先は、空のフォルダにしてください / The output folder must be empty'});

	const rc4Key = await loadKey(vault, false);
	const key = await readKey(vault, rc4Key);
	const a = await walk(maskDir);
	const grm = await grammar(maskDir, a);
	const used = new Set<string>;
	const aErr: string[] = [];
	const sImg = new Set(key.images);
	for (const rel of a) {
		now = rel;
		const from = join(maskDir, rel);
		const to = await put(join(out, rel));
		if (REG_SN.test(rel)) {
			const {txt, fmt} = await readText(from);
			const r = restoreSn(grm, txt, key, used);
			aErr.push(...r.aErr.map(e=> `${rel} ${e}`));
			await writeText(to, r.out, fmt);
		}
		else if (sImg.has(rel)) await writeFile(to, await readEnc(join(vault, 'img', rel), rc4Key));
		else await copyFile(from, to);
	}
	now = '';

	const lost = Object.keys(key.paras).filter(no=> ! used.has(no));
	const lostF = [...Object.keys(key.files), ...key.images].filter(rel=> ! a.includes(rel));
	console.log(`${String(a.length)} ファイルを出力しました`);
	if (lost.length > 0) console.log(`⚠️ 消えた段落番号 / missing paragraphs: ${lost.join(',')}`);
	if (lostF.length > 0) console.log(`⚠️ 消えた・改名されたファイル / missing or renamed files:\n  ${lostF.join('\n  ')}`);
	if (aErr.length > 0) console.log(`❌ 戻せなかった段落（伏せ字のまま番号を残しています） / paragraphs not restored\n  ${aErr.join('\n  ')}`);
	return aErr.length === 0;
}


// ==== その場で切り替える（設定画面のスイッチ）
const A_BK = ['src/prj_base', 'core/prj_base'];	// 画像最適化の退避先（新旧テンプレート）
const REG_IMG = /\.(jpe?g|png|webp)$/i;
const stemOf = (p: string)=> p.slice(0, p.length -extname(p).length);

// 伏せ字の間に最適化を切り替えると、画像は doc/prj と退避フォルダの間を移る。今ある場所へ原本を戻す。
// ここでは書かずに、書く内容を組み立てる（途中で失敗しても、何も書き換わらないように）
async function planImgs(root: string, prj: string, data: string, key: Key, rc4Key: Buffer) {
	const relPrj = relative(root, prj).split(sep).join('/');
	const aBk = A_BK.filter(fld=> existsSync(join(root, fld.split('/')[0]!)));
	const a = [
		...key.images.map(r=> ({rel: `${relPrj}/${r}`, vault: join(data, 'img', r)})),
		...(key.bk ?? []).map(r=> ({rel: r, vault: join(data, 'bk', r)})),
	];
	const subOf = (rel: string)=> rel.startsWith(`${relPrj}/`) ?rel.slice(relPrj.length +1) :rel.replace(/^\w+\/prj_base\//, '');
	// その画像の元素材が、指定のフォルダにあるか
	const find = (dirs: string[], sub: string)=> dirs.flatMap(d=> ['.jpg', '.jpeg', '.png'].map(x=> `${d}/${stemOf(sub)}${x}`)).find(p=> existsSync(join(root, p)));
	const cur = async (rel: string)=> existsSync(join(root, rel)) ?await readFile(join(root, rel)) :undefined;

	const aW: {to: string; buf: Buffer}[] = [];
	const aWarn: string[] = [];
	const sKeep = new Set<string>;	// 差し替えられたので残した物
	const reWebp = new Map<string, Buffer>;	// 作り直す webp → 元素材
	const aDerived: typeof a = [];
	for (const e of a) {
		const {rel, vault} = e;
		const sub = subOf(rel);
		const inPrj = rel.startsWith(`${relPrj}/`);
		const webpSrc = extname(sub).toLowerCase() === '.webp';
		const derived = key.derived?.includes(rel) === true;
		if (derived) {aDerived.push(e); continue}	// 退避素材から作られた物は後で

		let to = rel;
		if (! existsSync(join(root, rel))) {
			const other = webpSrc ?undefined :find(inPrj ?aBk :[relPrj], sub);
			if (other) to = other;
			else aWarn.push(`${rel}: 消えていたので原本を戻しました（改名していた場合、改名後の画像は伏せ字のままです） / was missing, original restored (a renamed copy stays masked)`);
		}
		const org = await readEnc(vault, rc4Key);
		const now = await cur(to);
		if (now && ! now.equals(org) && sha(now) !== key.hash?.[rel]) {
			sKeep.add(stemOf(sub));
			aWarn.push(`${to}: 伏せ字の間に変わっているので、上書きしません / changed while masked, not overwritten`);
			continue;
		}
		if (! now?.equals(org)) aW.push({to, buf: org});
		const webp = `${relPrj}/${stemOf(sub)}.webp`;
		if (! to.startsWith(`${relPrj}/`) && existsSync(join(root, webp))) reWebp.set(webp, org);
	}
	for (const {rel, vault} of aDerived) {
		reWebp.delete(rel);
		const sub = subOf(rel);
		if (sKeep.has(stemOf(sub))) continue;
		const now = await cur(rel);
		const src = find(aBk, sub) ?? find([relPrj], sub);
		if (! now && ! find(aBk, sub)) continue;	// 最適化を OFF にして消えた
		const org = await readEnc(vault, rc4Key);
		// 伏せ字の素材から作り直した物（画質の変更など）は、戻してよい
		if (now && ! now.equals(org) && sha(now) !== key.hash?.[rel] && ! (src && await isFrom(now, await readFile(join(root, src))))) {
			aWarn.push(`${rel}: 伏せ字の間に変わっているので、上書きしません / changed while masked, not overwritten`);
			continue;
		}
		aW.push({to: rel, buf: org});
	}
	// 元の webp を保管していない物は、戻した元素材から作り直す（画質は既定値）
	for (const [webp, org] of reWebp) {
		// eslint-disable-next-line @typescript-eslint/no-require-imports
		const sharp = <typeof import('sharp').default><unknown>require('sharp');
		aW.push({to: webp, buf: await sharp(org).webp().toBuffer()});
	}
	return {aW, aWarn};
}
const sha = (v: Uint8Array | string)=> createHash('sha256').update(v).digest('hex');
// 画像 a が、画像 b を変換しただけの物か（寸法が同じで、画素がほぼ同じ）
async function isFrom(a: Buffer, b: Buffer) {
	// eslint-disable-next-line @typescript-eslint/no-require-imports
	const sharp = <typeof import('sharp').default><unknown>require('sharp');
	const raw = (v: Buffer)=> sharp(v).rotate().ensureAlpha().raw().toBuffer({resolveWithObject: true});
	const [x, y] = await Promise.all([raw(a), raw(b)]);
	if (x.info.width !== y.info.width || x.info.height !== y.info.height) return false;

	let t = 0;
	for (let i = 0; i < x.data.length; i += 4) {
		const ax = x.data[i +3]!, ay = y.data[i +3]!;
		t += Math.abs(ax -ay);
		for (let j = i; j < i +3; ++j) t += Math.abs(x.data[j]! *ax -y.data[j]! *ay) /255;
	}
	return t /x.data.length < 6;
}


export async function maskOn(root: string, prj: string) {
	if (isMask(root)) throw err('すでに伏せ字化されています / Already masked');

	const base = dirVault(root);
	const data = join(base, 'data');
	const tmp = join(base, 'tmp');
	// 前の回で警告が出て残した原本は、上書きせずによける
	if (existsSync(data)) await rename(data, `${data}_${String(Date.now())}`);
	await rm(tmp, {recursive: true, force: true});
	const tmpBk = join(base, 'tmp_bk');
	await rm(tmpBk, {recursive: true, force: true});
	const rc4Key = await loadKey(base);
	// 原本と鍵が揃っているので、このフォルダは git に入れない
	await writeFile(join(base, '.gitignore'), '*\n');
	try {
		await mask(prj, tmp, data, [], rc4Key);	// 段落番号がある本文は、ここで中止になる
		for (const rel of await walk(prj)) {
			if (REG_SN.test(rel)) await writeEnc(join(data, 'org', rel), await readFile(join(prj, rel)), rc4Key);
		}
		// 画像の最適化が ON だと、原本は退避フォルダにある。そちらも伏せる
		const bk: string[] = [];
		for (const fld of A_BK) {
			if (! existsSync(join(root, fld))) continue;
			const aLink: string[] = [];
			const aF = await walk(join(root, fld), join(root, fld), aLink);
			if (aLink.length > 0) throw err(`リンクの先は伏せ字にできないので中止しました / Aborted, symbolic links: ${fld} ${aLink.join(', ')}`);
			for (const f of aF) {
				if (! REG_IMG.test(f)) continue;
				const rel = `${fld}/${f}`;
				now = rel;
				await maskImg(join(root, rel), await put(join(tmpBk, rel)));
				await writeEnc(join(data, 'bk', rel), await readFile(join(root, rel)), rc4Key);
				bk.push(rel);
			}
		}
		now = '';
		const k = await readKey(data, rc4Key);
		const hash: {[rel: string]: string} = {};
		const relPrj = relative(root, prj).split(sep).join('/');
		for (const r of k.images) hash[`${relPrj}/${r}`] = sha(await readFile(join(tmp, r)));
		for (const r of bk) hash[r] = sha(await readFile(join(tmpBk, r)));
		const sBk = new Set(bk.filter(r=> ! r.endsWith('.webp')).map(r=> stemOf(r.replace(/^\w+\/prj_base\//, ''))));
		const derived = k.images.filter(r=> r.endsWith('.webp') && sBk.has(stemOf(r))).map(r=> `${relPrj}/${r}`);
		await writeEnc(join(data, 'key.json'), Buffer.from(JSON.stringify({...k, bk, hash, derived})), rc4Key);
	}
	catch (e) {
		await rm(data, {recursive: true, force: true});
		await rm(tmp, {recursive: true, force: true});
		await rm(tmpBk, {recursive: true, force: true});
		throw e;
	}

	// 上書きの途中で止まっても戻せるように、状態を先に書く
	await writeFile(join(data, 'on'), '');
	await putAll(tmp, prj);
	await rm(tmp, {recursive: true, force: true});
	if (existsSync(tmpBk)) await putAll(tmpBk, root);
	await rm(tmpBk, {recursive: true, force: true});
	console.log(`保管先: ${data}`);
}

// フォルダの中身を、1ファイルずつ置き換える
async function putAll(from: string, to: string) {
	for (const rel of await walk(from)) await writeSafe(await put(join(to, rel)), await readFile(join(from, rel)));
}

export async function maskOff(root: string, prj: string) {
	if (! isMask(root)) throw err('伏せ字化されていません / Not masked');

	const base = dirVault(root);
	const data = join(base, 'data');
	const rc4Key = await loadKey(base, false);
	const key = await readKey(data, rc4Key);
	const a = await walk(prj);
	const grm = await grammar(prj, a);
	const used = new Set<string>;
	const aErr: string[] = [];
	const aOut: {rel: string; buf: Buffer}[] = [];
	// 前の OFF が途中で止まった時の、戻し済みのシナリオ
	const fnDone = join(data, 'done.json');
	const done = <{[rel: string]: {sha: string; nos: string[]}}>(existsSync(fnDone) ?JSON.parse(await readFile(fnDone, 'utf8')) :{});
	for (const rel of a) {
		if (! REG_SN.test(rel)) continue;
		now = rel;
		const {txt, fmt} = await readText(join(prj, rel));
		const f = key.files[rel];
		if (f && (await readEnc(join(data, 'org', rel), rc4Key)).equals(await readFile(join(prj, rel)))) {	// 置き換える前のまま
			for (const no of f.nos) used.add(no);
			continue;
		}
		const d = done[rel];
		// 戻した後で編集されていても、段落番号が無ければ戻し済み
		if (d && (! txt.includes(';【') || d.sha === sha(await readFile(join(prj, rel))))) {
			for (const no of d.nos) used.add(no);
			continue;
		}
		if (! f && ! txt.includes(';【')) continue;	// ON の間に足したファイル

		const before = new Set(used);
		const r = restoreSn(grm, txt, key, used);
		aErr.push(...r.aErr.map(e=> `${rel} ${e}`));
		// 編集されていなければ、改行コードの混在なども含めて元のまま戻す
		const org = f ?await readEnc(join(data, 'org', rel), rc4Key) :undefined;
		const buf = org?.toString('utf8').replace(/^\uFEFF/, '').replaceAll('\r\n', '\n') === r.out
			?org :Buffer.from(encodeText(r.out, fmt));
		aOut.push({rel, buf});
		done[rel] = {sha: sha(buf), nos: [...used].filter(no=> ! before.has(no))};
	}
	now = '';
	if (aErr.length > 0) {	// 一部だけ戻した状態を作らない
		console.log(`❌ 何も書き換えていません。直してから、もう一度 OFF にしてください / Nothing was changed. Fix these and switch OFF again\n  ${aErr.join('\n  ')}`);
		throw err('戻せない段落があります / Some paragraphs cannot be restored');
	}

	const {aW, aWarn} = await planImgs(root, prj, data, key, rc4Key);

	await writeSafe(fnDone, JSON.stringify(done));
	for (const {rel, buf} of aOut) await writeSafe(join(prj, rel), buf);
	for (const {to, buf} of aW) await writeSafe(await put(join(root, to)), buf);

	const lost = Object.keys(key.paras).filter(no=> ! used.has(no));
	const lostF = Object.keys(key.files).filter(rel=> ! a.includes(rel));
	if (aWarn.length > 0) console.log(`⚠️ ${aWarn.join('\n⚠️ ')}`);
	if (lost.length > 0) console.log(`⚠️ 消えた段落番号 / missing paragraphs: ${lost.join(',')}`);
	if (lostF.length > 0) console.log(`⚠️ 消えた・改名されたシナリオ / missing or renamed scripts: ${lostF.join(',')}`);
	await rm(join(data, 'on'));
	if (lost.length === 0 && lostF.length === 0 && aWarn.length === 0) {
		// 念のため、原本は次に OFF にするまで1世代だけ残す
		const last = join(base, 'last');
		await rm(last, {recursive: true, force: true});
		await rename(data, last);
	}
	else console.log(`原本は残しています / Originals are kept: ${data}`);
	console.log('伏せ字化を解除しました / Unmasked');
}


// 失敗を、本文を出さずに知らせる
export function fail(e: unknown): never {
	const {code, name} = <{code?: string; name?: string}>e;
	console.error(`失敗しました / Failed: ${code ?? name ?? '不明'} ${now}`);
	process.exit(1);
}
