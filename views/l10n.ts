/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2026-2027 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

// webview 側の多言語化。
// 拡張機能側（src/WvL10n.ts の l10nHtml()）が、現在の言語の l10n バンドル
// （l10n/bundle.l10n.*.json と同じ内容）を
// 	<script type="application/json" id="l10n">…</script>
// として html に埋めるので、ここで読んで引く。**キーは英語の原文**で、
// 拡張機能本体の `l10n.t()` と同じ。引けなければ原文（英語）のまま出す

let hDic: {[en: string]: string} | undefined;

/** `{0}` `{1}` を args で埋める（vscode の l10n.t() と同じ書式） */
export function t(en: string, ...args: (string | number)[]): string {
	hDic ??= (()=> {
		try {return <{[en: string]: string}>JSON.parse(document.getElementById('l10n')?.textContent ?? '{}')}
		catch {return {}}
	})();
	return (hDic[en] ?? en).replaceAll(/\{(\d+)\}/g, (_, i: string)=> String(args[Number(i)] ?? ''));
}
