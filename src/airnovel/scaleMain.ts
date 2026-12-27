/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2026-2027 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

// 拡張機能からタスクとして拡大する。sharp は出力先プロジェクトのもの（NODE_PATH で指す）
// node dist/airnovel_scale.js <出力先> <画面の高さ> <注記を書くファイル> <元の作品から作ったファイルの一覧>

import {scale} from './Scale';
import {setTr} from './tr';

import {readFileSync, writeFileSync} from 'node:fs';

const [, , out = '', height = '', fnNotes = '', fnImported = ''] = process.argv;
// このプロセスには訳が無いので、注記は [原文, ...値] で返して、呼び出し側で訳す
setTr((en, ...a)=> JSON.stringify([en, ...a]));
scale(out, Number(height), <string[]>JSON.parse(readFileSync(fnImported, 'utf8')))
.then(({images, notes})=> {
	writeFileSync(fnNotes, JSON.stringify(notes));
	process.stdout.write(`${String(images)} images\n`);
})
.catch((e: unknown)=> {
	process.stderr.write(String(e));
	process.exitCode = 1;
});
