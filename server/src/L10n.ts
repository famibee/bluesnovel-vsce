/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2026-2027 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

// 言語サーバー側の多言語化。LSP は別プロセスで `vscode` の l10n が使えないため、
// 拡張機能側（src/WorkSpaces.ts）が `initializationOptions.l10n` に現在の言語の
// バンドル（l10n/bundle.l10n.*.json と同じ内容）を載せて渡し、ここで引く。
// **キーは英語の原文**で、拡張機能本体の `l10n.t()` と同じ。
// 引けなければ原文（英語）のまま出す

let hDic: {[en: string]: string} = {};

export function setL10nBundle(dic: unknown) {
	hDic = dic && typeof dic === 'object' ?<{[en: string]: string}>dic :{};
}

/** `{0}` `{1}` を args で埋める（vscode の l10n.t() と同じ書式） */
export function t(en: string, ...args: (string | number)[]): string {
	return (hDic[en] ?? en).replaceAll(/\{(\d+)\}/g, (_, i: string)=> String(args[Number(i)] ?? ''));
}
