/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2026-2027 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

// レポートと注記の翻訳。キーは英語。拡張機能は Command.ts で l10n.t に差し替える

export let tr = (en: string, ...a: (string | number)[])=> en.replaceAll(/\{(\d)\}/g, (_, i: string)=> String(a[Number(i)] ?? ''));
export function setTr(f: typeof tr) {tr = f}
