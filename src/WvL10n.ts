/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2026-2027 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

// webview（html）の多言語化。使い方は views/l10n.ts の冒頭にも書いた。
//	- html 内の静的な文言は、英語の原文を `{{English text}}` と書く。ここで
//	  `l10n.t()` の結果（html エスケープ済み）に置き換える
//	- 文中に `<strong>` などのタグを含めたいものは `{{{English <b>text</b>}}}`
//	  （エスケープしない。**原文はこのリポジトリのファイルだけ**なので安全）
//	- スクリプトから引く用に、現在の言語のバンドルを json として埋める
//	  （`<script type="application/json">` は実行されないので CSP の影響を受けない）

import {env, l10n} from 'vscode';
import {escHtml} from './CmnLib';

// 右から左へ書く言語（言語コードの先頭部分）。`<html dir="rtl">` にして、
// 論理プロパティ（text-align: start 等）で左右が自動で入れ替わるようにする
const RTL_LANG = new Set(['ar', 'he', 'fa', 'ur']);

export function l10nHtml(html: string): string {
	const lang = env.language;
	const dir = RTL_LANG.has(lang.split('-')[0] ?? '') ? ' dir="rtl"' : '';
	const dic = JSON.stringify(l10n.bundle ?? {}).replaceAll('<', String.raw`\u003c`);
	return html
	.replace('<html>', `<html lang="${lang}"${dir}>`)
	.replaceAll(/\{\{\{(.+?)\}\}\}/g, (_, en: string)=> l10n.t(en))
	.replaceAll(/\{\{(.+?)\}\}/g, (_, en: string)=> escHtml(l10n.t(en)))
	.replace('</head>', ()=> `<script type="application/json" id="l10n">${dic}</script>\n</head>`);	// 関数で渡す（文字列だと訳文中の `$&` `$'` が置換パターンと解釈される）
}
