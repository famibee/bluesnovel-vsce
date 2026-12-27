/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2026-2027 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

// 解析結果を Markdown にする。本文は載せない（タグ名・件数・ファイル:行だけ）
// 単体で実行するのは reportMain.ts

import type {T_ANALYSIS, T_POS} from './Analyze';
import {tr} from './tr';



const MAX_POS = 20;
const at = ({fn, ln}: T_POS)=> `${fn}:${String(ln)}`;
const list = (a: string[])=> a.slice(0, MAX_POS).join(', ')
	+ (a.length > MAX_POS ?` ${tr('and {0} more', a.length -MAX_POS)}` :'');

export function toMarkdown({window, book, files, scripts, tags, issues}: T_ANALYSIS): string {
	const none = tr('None');
	const a = [
		`# ${tr('AIRNovel project analysis')}`,
		'',
		`- ${tr('Title: {0}', `${book.title ?? tr('(not set)')} ${book.version ?? ''}`)}`,
		`- ${tr('Screen: {0}', window ?`${String(window.width)}x${String(window.height)}` :tr('(not set)'))}`,
		`- ${tr('Assets: {0} files ({1} encrypted, {2} NFD names)', files.total, files.encrypted, files.nfd)}`,
		`- ${tr('Scripts: body {0}, project-specific {1}, replaced by the template {2}', scripts.body, scripts.own, scripts.tmpl)}`,
		'',
		`## ${tr('Files without an unencrypted version')}`,
		'',
		...files.missing.length === 0 ?[none] :files.missing.map(v=> `- ${v}`),
	];

	const used = tags.filter(t=> t.cnt.body +t.cnt.own > 0);
	a.push('', `## ${tr('Tags used in the body and project-specific scripts')}`, '', `| ${tr('Tag')} | ${tr('Type')} | ${tr('Body')} | ${tr('Project-specific')} |`, '|---|---|--:|--:|');
	const H_TYPE = {std: tr('standard'), macro: tr('macro'), unknown: `**${tr('unknown')}**`};
	for (const {name, type, cnt, defined} of used) a.push(`| ${name} | ${H_TYPE[type]}${defined ?` (${defined.fn})` :''} | ${String(cnt.body)} | ${String(cnt.own)} |`);

	const unknown = used.filter(t=> t.type === 'unknown');
	a.push('', `## ${tr('Positions of unknown tags')}`, '', ...unknown.length === 0
		?[none]
		:unknown.map(t=> `- \`${t.name}\`: ${list(t.pos.map(at))}`));

	a.push('', `## ${tr('Places to convert or fix by hand')}`, '');
	const mRule = new Map<string, string[]>();
	for (const i of issues) {
		const v = mRule.get(i.rule);
		if (v) v.push(at(i));
		else mRule.set(i.rule, [at(i)]);
	}
	if (mRule.size === 0) a.push(none);
	for (const [rule, v] of mRule) a.push(`- ${rule} [${String(v.length)}]: ${list(v)}`);

	return a.join('\n') +'\n';
}

