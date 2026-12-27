/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2026-2027 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

// 解析だけを単体で実行する
// bun src/airnovel/reportMain.ts <プロジェクト> [--plain 暗号化前フォルダ] [--out 出力.md]

import {analyze, type T_TAGDIC} from './Analyze';
import {toMarkdown} from './report';

import {readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {parseArgs} from 'node:util';


const {values: {plain, out}, positionals: [root]} = parseArgs({
	options: {plain: {type: 'string'}, out: {type: 'string'}},
	allowPositionals: true,
});
if (! root) throw new Error('使い方: bun src/airnovel/reportMain.ts <プロジェクト> [--plain 暗号化前フォルダ] [--out 出力.md]');

const tagDic = <T_TAGDIC>JSON.parse(readFileSync(join(import.meta.dirname, '../../server/src/md.json'), 'utf8'));
const md = toMarkdown(analyze(root, tagDic, plain));
if (out) writeFileSync(out, md);
else process.stdout.write(md);
