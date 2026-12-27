/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2026-2027 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

// 値（`=` か `|既定値` の後）の引用を順に読む。閉じた引用は丸ごと飛ばし、閉じていない引用は
//	2 番目の組に入る。`#` の引用は、中に引用符や = があれば引用とみなさない（色指定が2つあると、
//	その間を飛ばすので）。`color=#fff` は、エンジンも属性名として読んで捨てる
const REG_VAL = /(?<=[=|]\s*)(?:(["'])(?:(?!\1)[\s\S])*\1|#[^#'"=|]*#|#[^#\n]*#(?=[\s|;\]]|$)|(["'#]))/g;
// コメントと、値の位置の引用。引用の中の `;` は残す
const REG_CMT = /(?<=[=|](?:\s|;[^\n]*\n)*)(?:(["'])(?:(?!\1)[\s\S])*\1|#[^#\n]*#(?=[\s|;\]]|$))|;[^\n]*/g;

/**
 * タグの引数部の書き間違い。`quote` は引用符の対応が取れない（値が無視される）、
 * `close` は `]` を忘れて次のタグまで1つになっている
 */
export function chkQuote(args: string): 'quote' | 'close' | undefined {
	// コメントは先に除く。中の引用符を数えないように
	const s = args.replaceAll(REG_CMT, v=> v.startsWith(';') ?'' :v);
	// 閉じ引用符の直後に続きがあると、値はそこで切れる（`'it's'` は `it`）。
	//	引用符が偶数個の形は、テンプレートが説明文の中で使っているので知らせない
	for (const m of s.matchAll(REG_VAL)) {
		if (m[2] || m[1] && /^(?![\w.]+\s*=)[^\s|;*\]]/.test(s.slice(m.index +m[0].length))
			&& s.split(m[1]).length % 2 === 0) return 'quote';	// 奇数個
	}
	const rest = s.replaceAll(REG_VAL, '');
	// 引用符で始まらない値の途中の引用符（`text=it's`）も、そこで切れる
	if (['\'', '"'].some(q=> rest.split(q).length % 2 === 0)) return 'quote';
	// 値の途中の `#`（`a.html#top`）も、そこで切れる
	if (rest.includes('#')) return 'quote';
	// 引用の外に `]` があれば、引用符の組み違いで後ろまで1つのタグになっている
	//	後ろの行の `[` まで含む形は `]` の忘れ（引用の中の改行と `[` は数えない）
	if (rest.includes(']')) return 'quote';	// 値の外の `]` は、組み違いでしか残らない
	return /\n[\s\S]*\[/.test(rest) ?'close' :undefined;
}
