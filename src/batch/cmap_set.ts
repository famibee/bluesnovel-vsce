/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2026-2027 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

// フォントの文字対応表（cmap）から、フォントが持つ Unicode の集合を得る。
// 旧 pyftsubset の stderr「Missing glyphs for requested Unicodes」の代替
// （フォントに無い文字の警告に使う）。mac で3種のフォント、Win で glyf・可変フォントを
// 試し、pyftsubset の欠落集合と完全に一致することを確かめてある（src/docs/font-subset.md 参照）。
//
// 読むのは format 4（BMP）と 12（全面）のみ。format 14（異体字の表）は読まない。
// 限界：シンボル符号化（platform 3 / encoding 0）のフォントは文字が 0xF0xx に載るので、
// 本来の文字は「無い」と出る（Web フォントでは稀）。.ttc は例外。壊れた表は RangeError になり、
// 呼び出し側（subset_font_worker）が警告として残すだけで、変換は成功扱いにする。
// 異体字セレクタは、旧 pyftsubset でも「Missing glyphs」に挙がっていたが、
// 呼び出し側（WfbOptFont）が警告の対象から外している。

import fontverter from 'fontverter';

const TAG_CMAP = 0x636d6170;	// 'cmap'
const TAG_TTCF = 0x74746366;	// 'ttcf'

export async function cmapSet(buf: Buffer): Promise<Set<number>> {
	// woff / woff2 は sfnt に戻してから読む
	const sig = buf.toString('latin1', 0, 4);
	const sf = sig === 'wOF2' || sig === 'wOFF' ?await fontverter.convert(buf, 'sfnt') :buf;
	const dv = new DataView(sf.buffer, sf.byteOffset, sf.byteLength);
	if (dv.getUint32(0) === TAG_TTCF) throw new Error('Font collections (.ttc) are not supported');

	let off = -1;
	const nTbl = dv.getUint16(4);
	for (let i = 0; i < nTbl; ++i) {
		const p = 12 + i *16;
		if (dv.getUint32(p) === TAG_CMAP) {off = dv.getUint32(p +8); break}
	}
	if (off < 0) throw new Error('The font has no cmap table');

	const set = new Set<number>();
	const nSub = dv.getUint16(off +2);
	for (let i = 0; i < nSub; ++i) {
		const so = off + dv.getUint32(off +4 +i *8 +4);
		const fmt = dv.getUint16(so);
		if (fmt === 4) {
			const segX2 = dv.getUint16(so +6);
			const end = so +14, start = end +segX2 +2, delta = start +segX2, ro = delta +segX2;
			for (let s = 0; s < segX2; s += 2) {
				const e = dv.getUint16(end +s), b = dv.getUint16(start +s), r = dv.getUint16(ro +s);
				for (let c = b; c <= e && c !== 0xFFFF; ++c) {
					const g = r === 0
						? (c +dv.getInt16(delta +s)) & 0xFFFF
						: dv.getUint16(ro +s +r +(c -b) *2);	// 0 はグリフ無し（idDelta は足さない）
					if (g === 0) continue;

					// idRangeOffset が 0 でないときの glyph id は、(取り出した値 + idDelta) の下位16bit
					if (r !== 0 && ((g +dv.getInt16(delta +s)) & 0xFFFF) === 0) continue;
					set.add(c);
				}
			}
		}
		else if (fmt === 12) {
			const nGrp = dv.getUint32(so +12);
			for (let g = 0; g < nGrp; ++g) {
				const p = so +16 +g *12;
				const b = dv.getUint32(p), e = dv.getUint32(p +4), gid = dv.getUint32(p +8);
				if (gid === 0 && b === 0) continue;
				for (let c = b; c <= e; ++c) set.add(c);
			}
		}
	}
	return set;
}
