/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2024-2026 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

import type {T_BJ_Psd2Layer} from '../types';

import sharp from 'sharp';
sharp.cache(false);

import {fileURLToPath} from 'node:url';
import {styleText} from 'node:util';
import {readJson, writeJsonSync} from 'fs-extra/esm';

const __filename = fileURLToPath(import.meta.url);
const fnBJ = __filename +'on';
const PATH_PRJ = process.cwd() +'/doc/prj/';

// 別プロセスなので vscode の l10n が使えない。訳の表は環境変数 SN_L10N で受け取る（PrjCmn.exeBatch）
// eslint-disable-next-line no-process-env, @typescript-eslint/dot-notation
const hL10n = <{[en: string]: string}>JSON.parse(process.env['SN_L10N'] ?? '{}');
// VS Code の端末は右から左の文字を扱えず、逆順に出る。端末には英語を出す（訳は画面に出る）
const hTermEn: {[out: string]: string} = {};
const t = (en: string, ...a: (string | number)[])=> {
	const fmt = (s: string)=> s.replaceAll(/\{(\d)\}/g, (_, i: string)=> String(a[Number(i)] ?? ''));
	const out = fmt(hL10n[en] ?? en);
	if (/[\u0590-\u08FF]/.test(out)) hTermEn[out] = fmt(en);
	return out;
};

function exit(mes: string, exit_code = 0) {
	if (exit_code === 0)
		console.log(styleText(['bgGreen', 'black'], '  [OK] %o'), hTermEn[mes] ?? mes);
	else console.log(styleText(['bgRed', 'white'], '  [ERR] %o'), hTermEn[mes] ?? mes);

	process.exit(exit_code);
}


readJson(fnBJ, {encoding: 'utf8'})
.then(async (oBJ: T_BJ_Psd2Layer)=> {try {
	function log_exit(mes: string, exit_code = 0) {
		writeJsonSync(fnBJ, oBJ, {encoding: 'utf8'});
		exit(mes, exit_code);
	}

	const aRes = await Promise.allSettled(oBJ.aOrder.map(({fp_tmp, extend, pp_out})=>
		sharp(fp_tmp)
		.extend(extend)
		.toFile(PATH_PRJ + pp_out)
	));
	const aNG = aRes.filter(r=> r.status === 'rejected');
	for (const r of aNG) console.error(r.reason);
	if (aNG.length > 0) {exit(String(aNG[0]?.reason), 20); return}

	// ここまで来れば、やり直しても結果は同じ。呼び出し側は終了コードでなくこれを見る
	oBJ.done = true;
	writeJsonSync(fnBJ, oBJ, {encoding: 'utf8'});

	// 一部のレイヤーに問題があっても、残りは作ってから知らせる
	if (oBJ.err) {exit(oBJ.err, 5); return}

	log_exit(t('Done'));

} catch (e) {exit(oBJ.err = String(e), 20)}})
.catch((e: unknown)=> {exit(String(e), 10)});
