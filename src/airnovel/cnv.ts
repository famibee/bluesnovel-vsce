/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2026-2027 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

// 変換の実行
// bun src/airnovel/cnv.ts <AIRNovelプロジェクト> --tmpl <テンプレート> --out <出力先> [--name 名前] [--height 1080] [--plain 暗号化前フォルダ]

import {convert} from './Convert';
import {scale} from './Scale';

import {readFileSync} from 'node:fs';
import {basename, join, resolve} from 'node:path';
import {parseArgs} from 'node:util';


const {values: {tmpl, out, name, plain, height}, positionals: [src]} = parseArgs({
	options: {tmpl: {type: 'string'}, out: {type: 'string'}, name: {type: 'string'}, plain: {type: 'string'}, height: {type: 'string'}},
	allowPositionals: true,
});
if (! src || ! tmpl || ! out) throw new Error('使い方: bun src/airnovel/cnv.ts <プロジェクト> --tmpl <テンプレート> --out <出力先> [--name 名前] [--height 1080] [--plain 暗号化前フォルダ]');

const {scripts, assets, notes, imported, scalable} = convert({
	src, tmpl, out,
	builtin	: new Set(Object.keys(<object>JSON.parse(readFileSync(join(import.meta.dirname, '../../dist/md.json'), 'utf8')))),
	nsh		: join(import.meta.dirname, '../../res/installer.nsh'),
	saveNs	: name ?? basename(resolve(out)),
	...plain ?{plainDir: plain} :{},
	...height ?{height: Number(height)} :{},
});
process.stdout.write(`スクリプト ${String(scripts)}、素材 ${String(assets)} を出力しました\n`);

if (scalable) {
	const r = await scale(out, Number(height), imported);
	notes.push(...r.notes);
	process.stdout.write(`画像 ${String(r.images)} 枚を拡大しました\n`);
}
process.stdout.write(notes.map(v=> `- ${v}\n`).join(''));
