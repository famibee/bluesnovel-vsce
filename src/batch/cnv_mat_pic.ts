/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2022-2026 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

import type {T_BJ_OPTPIC, T_OPTPIC_FILE} from '../types';

import sharp from 'sharp';
sharp.cache(false);

import {fileURLToPath} from 'node:url';
import {parse, basename} from 'node:path';
import {styleText} from 'node:util';
import {statSync} from 'node:fs';
import {move, readJson, writeJsonSync} from 'fs-extra/esm';

const __filename = fileURLToPath(import.meta.url);
const fnBJ = __filename +'on';
const PATH_PRJ = process.cwd();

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
.then(async (oBJ: T_BJ_OPTPIC)=> {try {
	function log_exit(mes: string, exit_code = 0) {
		writeJsonSync(fnBJ, oBJ, {encoding: 'utf8'});
		exit(mes, exit_code);
	}

	const {quality, FLD_PRJ_BASE} = oBJ.order;
	const aFail: NonNullable<T_BJ_OPTPIC['aFail']> = [];
	await Promise.allSettled(oBJ.aOrder.map(async ({
		pathPrj,
		pathBase,
		moved,
	})=> {try {
		const src = PATH_PRJ +'/doc/prj/'+ pathPrj;
		const dest = PATH_PRJ +'/'+ FLD_PRJ_BASE + pathBase;

		// 退避素材フォルダから元々フォルダに最適化中間ファイル生成
		const {dir, name} = parse(src);
		const {dir: dirBase, ext} = parse(dest);
		const pathWk = dirBase +'/'+ name +'.webp';
		const fi = oBJ.hSize[name] ?? {fld_nm: basename(dir) +'/'+ name, baseSize: 0, webpSize: 0, ext: ''};

		const info = await sharp(dest)
		//.grayscale()	// TEST
		.webp({quality: fi.webp_q ?? quality})
		.toFile(pathWk);	// 一度作業中ファイルは退避先に作る

		const baseSize = statSync(dest).size;
		const webpSize = info.size;
		oBJ.hSize[name] = {...fi, baseSize, webpSize, ext: <T_OPTPIC_FILE['ext']>ext.slice(1),};
		oBJ.sum.baseSize += baseSize;
		oBJ.sum.webpSize += webpSize;

		await move(pathWk, dir +'/'+ name +'.webp', {overwrite: true});
	}
	catch (e) {
		console.error(e);
		aFail.push({pathPrj, err: String(e)});
		// 元画像は呼び出し側が戻すので、一覧には残さない
		// eslint-disable-next-line @typescript-eslint/no-dynamic-delete
		if (moved) delete oBJ.hSize[parse(pathPrj).name];
	}}));
	oBJ.aFail = aFail;

	// 合計は一覧から出し直す（失敗した素材があっても、ずれが残らない）
	const aSize = Object.values(oBJ.hSize);
	oBJ.sum.baseSize = aSize.reduce((n, v)=> n + v.baseSize, 0);
	oBJ.sum.webpSize = aSize.reduce((n, v)=> n + v.webpSize, 0);

	log_exit(t('Done'));

} catch (e) {exit(String(e), 20)}})
.catch((e: unknown)=> {exit(String(e), 10)});
