/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2026-2027 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

// フォント最適化の実処理（subset-font = HarfBuzz の WASM）を行う worker スレッド。
//
// WASM は同期で動く。メインスレッド（拡張機能ホスト）で動かすと、13MB のフォントで
// 約6秒、他の拡張機能も含めて固まる（mac・Win で実測）ので、ここに逃がしている。
// WfbOptFont が起動して、1フォント1メッセージで頼む。
//
// 出力は旧 pyftsubset（--layout-features=* --flavor=woff2）に揃える：
//   ・機能タグはすべて残す（subset-font の既定）
//   ・hinting は残す（noHinting にしない）
//   ・name テーブルは nameID 0〜25 を残す。subset-font の既定だと 7〜9・11・14・16・17 が
//     落ちる。fontTools 4.69 は残し、4.53 は落とすなど、pyftsubset も版で違った

import {parentPort} from 'node:worker_threads';
import {readFile} from 'node:fs/promises';
import subsetFont from 'subset-font';
import {cmapSet} from './cmap_set';

export type T_SUBSET_REQ = {id: number, inp: string, out: string, txt: string};
// data は変換結果。書き込みは呼び出し側がする（書き込み中に worker を止めると、
// 0 バイトのファイルが残り、Windows では終了まで開けなくなる）
export type T_SUBSET_RES = {id: number, err: string, aMiss: number[], warn: string, data?: Uint8Array};

const aNameId = [...Array(26).keys()];

if (! parentPort) throw new Error('Run this as a worker');
const port = parentPort;
port.on('message', (rq: T_SUBSET_REQ)=> {void (async ()=> {
	const res: T_SUBSET_RES = {id: rq.id, err: '', aMiss: [], warn: ''};
	try {
		const buf = await readFile(rq.inp);
		// 制御文字（改行・タブなど）と BOM は字形が要らず、欠落文字の警告にも出したくない
		const aCp = [...new Set(rq.txt)].filter(c=> ! /[\p{Cc}\uFEFF]/u.test(c));
		res.data = await subsetFont(buf, aCp.join(''), {
			targetFormat	: 'woff2',
			preserveNameIds	: aNameId,
		});

		// フォントに無い文字。出力は出来ているので、この検出の失敗は変換の失敗にしない
		// （cmap を読めない形式でも変換は成功しうる。警告が出せないだけ）
		try {
			const cm = await cmapSet(buf);
			res.aMiss = aCp.map(c=> c.codePointAt(0) ?? 0).filter(cp=> ! cm.has(cp));
		}
		catch (e) {
			res.warn = e instanceof Error && e.message ?e.message :String(e);	// 呼び出し側で訳す
		}
	}
	catch (e) {
		res.err = e instanceof Error ?e.message :String(e);
	}
	port.postMessage(res);
})()});
