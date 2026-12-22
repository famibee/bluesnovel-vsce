/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2025-2026 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

import type {T_BJ_Psd2Layer} from '../types';
import type {FULL_PATH} from '../CmnLib';
import {getFn} from '../CmnLib';
import type {PrjCmn} from '../PrjCmn';

import {l10n} from 'vscode';
import * as T_PSD from 'psd';
import PSD from 'psd.js';

import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {remove, outputFile, ensureDir, writeJson, readJson} from 'fs-extra/esm';
import {ActivityBar} from '../ActivityBar';


export class BatPsdFace {
	readonly	#PATH_BJ;


	constructor(private readonly pc: PrjCmn) {
		this.#PATH_BJ = `${this.pc.PATH_WS}/${this.pc.FLD_SRC}/batch/cnv_psd_face.json`;
	}

	//MARK: バッチ処理
	// 指示ファイル（#PATH_BJ）を共有するので、一つずつ処理する
	#last	: Promise<void>	= Promise.resolve();
	go(src: string): Promise<void> {
		const p = this.#last.then(async ()=> {
			// 画像の書き出しは node で行う。face.sn だけができないよう、先に調べる
			if (! await ActivityBar.chkNpmForBatch()) return;

			const pathTmp = mkdtempSync(join(tmpdir(), 'SKYNovel_PsdFace-'));
			try {await this.#go(src, pathTmp)}
			finally {await remove(pathTmp)}
		});
		this.#last = p.catch(()=> { /* 失敗は呼び出し元へ。次の処理は続ける */ });
		return p;
	}
	async #go(src: string, pathTmp: string) {
		const oBJ: T_BJ_Psd2Layer = {
			aOrder: [],
			err: '',
		};
		const aP: Promise<void>[] = [];
		// レイヤーの書き出しより先に作る。psd.js の saveAsPng は書き込みの失敗を
		// 拾わないので、フォルダが無いと Promise が解決せず、以降の PSD も止まる
		await ensureDir(this.pc.PATH_PRJ +'face');

		// eslint-disable-next-line @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access
		const psd = <T_PSD>await PSD.open(src);

		const t = psd.tree();
		const {document: {width, height}} = t.export();
		let out = `;#ED FACE
; *******************************************************
;#ED {"width":${String(width)}, "height":${String(height)}}
`;

		const a = t.descendants(); // =lay+grp に注意
		const len = a.length;
		let idxLast = len;
		// 末尾のフォルダかレイヤ群を「is_canvas_size」とする
		while (0 <= --idxLast) {
			// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
			const {type, parent} = a[idxLast]!;
			if (type === 'group' || parent.isRoot()) break;
		}

		let nm = '';
		const hn = getFn(src);
		a.forEach((nc, i)=> {
			const {type, name, parent} = nc;
			if (type === 'group') {
				out += `;#ED FACE_FOLDER ${name}\n`;
				nm = '_'+ name;
				return;
			}

			if (parent.isRoot()) {
				if (nm !== '') out += ';#ED FACE_FOLDER /\n';
				nm = '';
			}
			out += this.#genPsd2Layer(hn + nm, nc, idxLast <= i, width, height, aP, oBJ, pathTmp);
		});

		out += `
; *******************************************************

[return]\n`;

		await Promise.allSettled(aP);


		await writeJson(this.#PATH_BJ, oBJ, {encoding: 'utf8'});
		await this.pc.exeBatch('cnv_psd_face', '');
		// npm i の失敗・中止などは、書かずに次の機会でやり直す。
		// PSD 側の問題（はみ出し等）は、やり直しても同じなので書く
		if (! (<T_BJ_Psd2Layer>await readJson(this.#PATH_BJ, {encoding: 'utf8'})).done) return;

		// 次に開いた時は、この日付で変換の要否を決める。途中で閉じても
		// やり直せるように、画像が出揃ってから書く
		await outputFile(this.pc.PATH_PRJ +`face/face${hn}.sn`, out, 'utf8');
	}
	#genPsd2Layer(fld: string, {name, left, top, width, height, layer}: T_PSD.Node.Layer, is_canvas_size: boolean, cvsW: number, cvsH: number, aP: Promise<void>[], oLog: T_BJ_Psd2Layer, pathTmp: string) {
		const fn = fld +'_'+ name.replaceAll(this.#REG_NG_PSD_LAYNM, '#');	// ファイル名的にアカン文字を置換
		const pp_out = `face/${fn}.png`;
		const path_out = this.pc.PATH_PRJ + pp_out;
		const bm = layer.blendingMode();
		this.#skipEmptyMask(layer);
		const ret = `${
			is_canvas_size ?';' :''
		}\t[add_face name=${fn} dx=${String(left)} dy=${String(top)}${
			bm === 'normal' ?'' :` blendmode=${bm}`
		}]\n`;

		if (! is_canvas_size) {
			aP.push((async ()=> {
				// console.log(`fn:cnv_psd_face.ts f canvas(${cvsW},${cvsH}) layer(${String(left).padStart(4)}, ${String(top).padStart(4)}, ${String(width).padStart(4)}, ${String(height).padStart(4)}) name:${fn}:`);

				await layer.image.saveAsPng(path_out);
			})());
			// aP.push(layer.image.saveAsPng(path_out));
			return ret;
		}

		// tmp に出力 -> キャンバス拡大してprj下へ
		const fp_tmp = <FULL_PATH>`${pathTmp}/${fn}.png`;
		const right = cvsW -left -width;
		const bottom= cvsH -top -height;
		if (left < 0 || right < 0 || top < 0 || bottom < 0) {
			const err1 = l10n.t('The PSD is invalid. Layer ({0}) extends beyond the canvas. Move or trim the layer', fn);
			const err2 = ` extend(left:${String(left)}, right:${String(right)}, top:${String(top)}, bottom:${String(bottom)})`;
			oLog.err += err1 +'\n';
			oLog.err += err2 +'\n';
			console.error(err1 + err2);
			return ret;
		}
		aP.push((async ()=> {
			try {
				// console.log(`fn:cnv_psd_face.ts b canvas(${String(cvsW)},${String(cvsH)}) layer(${String(left).padStart(4)}, ${String(top).padStart(4)}, ${String(width).padStart(4)}, ${String(height).padStart(4)}) name:${fn}:`);
				await layer.image.saveAsPng(fp_tmp);

				oLog.aOrder.push({
					fp_tmp,	// sharp が fnTmp を掴むため temp を使う
					extend: {
						left, right, top, bottom,
						background: {r: 0, g: 0, b: 0, alpha: 0},
					},
					pp_out,
				})
			}
			catch (e) {
				const err1 = `  [ERR] ${l10n.t('The PSD is invalid {0}', String(e))}`;
				oLog.err += err1 +'\n';
				console.error(err1);
			}
		})());

		return ret;
	}
	// べた塗りなどは大きさ 0 のマスクを持ち、psd.js は画像の解析で例外にする。
	// 中身は圧縮方式の 2 バイトだけなので、長さ 0 として読み飛ばさせる
	#skipEmptyMask(layer: T_PSD.Node.Layer['layer']) {
		const {mask, channelsInfo} = <{
			mask: {width?: number; height?: number};
			channelsInfo: {id: number; length: number}[];
		}><unknown>layer;
		if (mask.width && mask.height) return;

		for (const c of channelsInfo) if (c.id === -2 && c.length === 2) c.length = 0;
	}

		readonly #REG_NG_PSD_LAYNM	= /[\\/:*?"<>|.\s]/g;

}
