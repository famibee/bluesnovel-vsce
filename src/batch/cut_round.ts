/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2022-2026 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

import type {T_BJ_cut_round} from '../types';

import sharp from 'sharp';
sharp.cache(false);
import {BICUBIC2, BILINEAR, createICNS, createICO} from 'png2icons';

import {fileURLToPath} from 'node:url';
import {styleText} from 'node:util';
import {existsSync} from 'node:fs';
import {readFile, writeFile} from 'node:fs/promises';
import {copy, mkdirs, readJson, writeJsonSync} from 'fs-extra/esm';

const __filename = fileURLToPath(import.meta.url);
const fnBJ = __filename +'on';
const PATH_WORKSPACE = process.cwd() +'/';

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
.then(async (oBJ: T_BJ_cut_round)=> {try {
	function log_exit(mes: string, exit_code = 0) {
		writeJsonSync(fnBJ, oBJ, {encoding: 'utf8'});
		exit(mes, exit_code);
	}

	const {order} = oBJ;
	const sh = sharp((order.is_src_pp ?PATH_WORKSPACE :'') + order.wp_src);
	const {width, height} = await sh.metadata();
	if (! width || ! height) throw t('The image size is unknown');

	const wh = 1024;
	if (width < wh || height < wh) {
		throw t('The source image must be at least {0} x {0}. (width:{1} height:{2})', wh, width, height);
	}
	const s = sh.png().resize({
		width	: wh,
		height	: wh,
		fit		: 'cover',
		background	: {r: 0, g: 0, b: 0, alpha: 0},
	});
	// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-conversion
	switch (Number(order.shape)) {	// JSON がうまく number にできないので
		case 1:		// 丸
			s.composite([{
				input	: Buffer.from(`<svg><circle cx="${String(wh /2)}" cy="${String(wh /2)}" r="${String(wh /2)}"/></svg>`),
				blend	: 'dest-in',
			}]);
			break;

		case 2:		// 角丸
			s.composite([{
				input	: Buffer.from(`<svg><rect width="${String(wh)}" height="${String(wh)}" rx="${String(wh/4.5)}" ry="${String(wh/4.5)}"/></svg>`),
				blend	: 'dest-in',
			}]);
			break;

	//	default:
	}

	await s.toFile(PATH_WORKSPACE + order.wp_dest);

	const fnIcon = PATH_WORKSPACE +'build/icon.png';
	if (! existsSync(fnIcon)) throw t('Generation failed');

	// サムネイル更新
	const bIconPng = await readFile(fnIcon);
	await mkdirs(PATH_WORKSPACE +'build/icon/');

	const fldIcon = order.is_new_tmp ?'' :'app/';
	// 暗号化 ON の配布物は doc_crypto から作るので、そちらにも置く
	const aDirDoc = existsSync(PATH_WORKSPACE +'doc_crypto/prj/') ?['doc/', 'doc_crypto/'] :['doc/'];

	const aRes = await Promise.allSettled([
		(async ()=> {
			const fn = PATH_WORKSPACE +'build/icon/icon.icns';
			const b = createICNS(bIconPng, BILINEAR, 0);
			if (b) await writeFile(fn, b);
		})(),
		(async ()=> {
			const fn = PATH_WORKSPACE +'build/icon/icon.ico';
			const b = createICO(bIconPng, BICUBIC2, 0, false, true);
			if (b) await writeFile(fn, b);
		})(),
		// 「このアプリについて」用
		...aDirDoc.map(d=> copy(fnIcon, PATH_WORKSPACE + d + fldIcon +'icon.png')),
	]);
	for (const r of aRes) if (r.status === 'rejected') console.error(r.reason);

	log_exit(t('Done'));

} catch (e) {
	oBJ.err = String(e);
	writeJsonSync(fnBJ, oBJ, {encoding: 'utf8'});	// 失敗の理由を設定画面へ返す
	exit(oBJ.err, 20);
}})
.catch((e: unknown)=> {exit(String(e), 10)});
