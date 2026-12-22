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
const t = (en: string, ...a: (string | number)[])=> (hL10n[en] ?? en).replaceAll(/\{(\d)\}/g, (_, i: string)=> String(a[Number(i)] ?? ''));

function exit(mes: string, exit_code = 0) {
	if (exit_code === 0)
		console.log(styleText(['bgGreen', 'black'], '  [OK] %o'), mes);
	else console.log(styleText(['bgRed', 'white'], '  [ERR] %o'), mes);

	process.exit(exit_code);
}


readJson(fnBJ, {encoding: 'utf8'})
.then(async (oBJ: T_BJ_Psd2Layer)=> {try {
	if (oBJ.err) {exit(oBJ.err, 5); return}

	function log_exit(mes: string, exit_code = 0) {
		writeJsonSync(fnBJ, oBJ, {encoding: 'utf8'});
		exit(mes, exit_code);
	}

	const aRes = await Promise.allSettled(oBJ.aOrder.map(({fp_tmp, extend, pp_out})=>
		sharp(fp_tmp)
		.extend(extend)
		.toFile(PATH_PRJ + pp_out)
	));
	for (const r of aRes) if (r.status === 'rejected') console.error(r.reason);

	log_exit(t('Done'));

} catch (e) {exit(oBJ.err = String(e), 20)}})
.catch((e: unknown)=> {exit(String(e), 10)});
