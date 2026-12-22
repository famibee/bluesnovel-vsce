/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2025-2026 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

import type {T_E2V_NOTICE_COMPONENT, T_BJ_OPTPIC} from '../types';
import {creBJ_OPTPIC} from '../types';
import type {FULL_PATH} from '../CmnLib';
import {chkUpdate, foldProc, getFn, normFp, replaceFile} from '../CmnLib';
import {FLD_PRJ_BASE} from '../PrjCmn';
import type {PrjCmn} from '../PrjCmn';

import {resolve, parse} from 'node:path';
import {l10n, window, ProgressLocation, type Progress, type CancellationToken} from 'vscode';
import {existsSync, statSync} from 'node:fs';
import {mkdirsSync, move, readJson, readJsonSync, remove, writeJson} from 'fs-extra/esm';
import {ActivityBar} from '../ActivityBar';

// ⚠️ resolve() は OS ネイティブの区切り文字を使うため、Windows では戻り値に
// '\' が混ざる。foldProc/treeProc の正規化と食い違うが、このファイルは
// パス表現の整理（src/docs/build.md §3.10）のスコープ外（要再検討）。
// ひとまず型だけ揃えるためのラッパー
const rsv = (...a: string[]): FULL_PATH=> <FULL_PATH>resolve(...a);


export const PROC_ID_PIC = 'cnv.mat.pic';

type T_modeInp
	= 'enable'
	| 'disable'
	| 'reconv'
	| 'prj_scan'
	| 'base_scan';


const REG_EXT_ORG	= /\.(jpe?g|png)$/;
// (jpe?g|png|svg|webp|mp3|m4a|ogg|aac|flac|wav|mp4|webm|ogv)
const REG_EXT_HTML	= /\.(htm|html)$/;
const REG_REP_WEBPFLAG	= /\w+\/\*WEBP\*\//g;

const REG_REP_JSON_CNV	= /("image"\s*:\s*")([^.]+(?:\.\d+x\d+)?).*\.(jpe?g|png)"/;
const DEST_REP_JSON_CNV	= '$1$2.webp","image_bkup":"$2.$3"';
	// https://regex101.com/r/Vd8HQp/1	テスト用に /g をつけている

const REG_REP_JSON_RESTORE	= /webp","image_bkup":".+(jpe?g|png)"/;
const DEST_REP_JSON_RESTORE	= '$1"';
	// https://regex101.com/r/7dqoPZ/1	テスト用に /g をつけている


export class BatOptPic {
				oBJ	: T_BJ_OPTPIC	= creBJ_OPTPIC();
	readonly	#PATH_BJ;
	readonly	#ready;

	constructor(private readonly pc: PrjCmn) {
		this.#PATH_BJ	= this.pc.PATH_WS +`/${this.pc.FLD_SRC}/batch/cnv_mat_pic.json`;

		this.#ready = this.#load()
		.catch((e: unknown)=> {console.error('fn:BatOptPic.ts load %o', e)});
	}
	async #load() {
		if (existsSync(this.#PATH_BJ)) {
			const o = <T_BJ_OPTPIC>await readJson(this.#PATH_BJ, {encoding: 'utf8'});
			// eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
			if (o.order) {this.oBJ = o; return}	// v4.26.0 以前への対応
		}
		await writeJson(this.#PATH_BJ, this.oBJ);
	}

	//MARK: バッチ処理
	// 一覧（oBJ）と指示ファイルを共有するので、一つずつ処理する
	#last	: Promise<void>	= Promise.resolve();
	#serial<T>(fnc: ()=> Promise<T>): Promise<T> {
		const p = this.#last.then(fnc);
		this.#last = p.then(()=> { /* 値は使わない */ }, ()=> { /* 失敗は呼び出し元へ。次の処理は続ける */ });
		return p;
	}
	/** 戻り値は全件を処理できたか。個別の変換失敗（元画像を戻す）は処理済みに含む */
	go(modeInp: T_modeInp, target?: string) {
		return this.#serial(()=> this.#go(modeInp, target));
	}
	// ファイル個別の画質。実行中の変換の結果に上書きされないよう、順番を待つ
	setWebpQ(nm: string, webp_q: number | undefined) {
		return this.#serial(async ()=> {
			const fi = this.oBJ.hSize[nm];
			if (! fi) return;

			if (webp_q === undefined) delete fi.webp_q;
			else fi.webp_q = webp_q;
			await this.chgBJ();
		});
	}
	async #go(modeInp: T_modeInp, target?: string) {
		await this.#ready;
		// 無効化（元画像を戻すだけ）以外は node で変換する
		if (modeInp !== 'disable' && ! await ActivityBar.chkNpmForBatch(modeInp === 'reconv')) return false;	// 再変換は操作なので毎回知らせる

		const o: T_E2V_NOTICE_COMPONENT = {cmd: 'notice.Component', id: PROC_ID_PIC, mode: 'wait'};
		await this.pc.ps.cmd2Vue(o);	// 処理中はトグルスイッチを無効にする

		const oWp = {
			location	: ProgressLocation.Notification,
			title		: l10n.t('Image optimization process'),
			cancellable	: true,
		};
		switch (modeInp) {
			case 'enable':		oWp.title = l10n.t('Enable conversion');	break;
			case 'disable':		oWp.title = l10n.t('Disable conversion');	break;
			case 'reconv':		oWp.title = l10n.t('Reconvert');	break;
			case 'prj_scan':	oWp.title = l10n.t('Scan the prj folder');	break;
			case 'base_scan':	oWp.title = l10n.t('Scan the base folder');	break;
		}
		const done = await window.withProgress(oWp, (prg, tknCancel)=> this.#proc(modeInp, prg, tknCancel, target));

		o.mode = 'comp';
		await this.pc.ps.cmd2Vue(o);
		return done;
	}

	//MARK: 情報出力・表示更新
	async disp() {
		await this.#ready;
		return this.pc.ps.cmd2Vue({
			cmd: 'update.optPic',
			oOptPic: {...this.oBJ, sum: {
				...this.oBJ.sum,
				pathPicCmpWebP	: this.pc.ps.wvuWs +'/doc/prj/',
				pathPicCmpBase	: this.pc.ps.wvuWs +`/${this.pc.FLD_SRC}/${FLD_PRJ_BASE}/`,
			}},
		});
	}

	//MARK: バッチログ更新
	async chgBJ(fnc = async ()=> { /* empty */ }) {
	// async chgBJ(fnc: (oBJ: T_BJ_OPTPIC)=> Promise<void>) {	// 不具合の元
		await fnc();
		await writeJson(this.#PATH_BJ, this.oBJ);
		await this.disp();
	}


	//MARK: 実処理
	async #proc(modeInp: T_modeInp, prg: Progress<{
		message?: string;
		increment?: number;
	}>, tknCancel: CancellationToken, target?: string) {
		// 有効化・無効化はログを作り直す。他は引き継ぐ（サイズ一覧と個別画質を持つ）
		const {sum, hSize} = modeInp === 'enable' || modeInp === 'disable'
			? creBJ_OPTPIC()
			: this.oBJ;
		this.oBJ = {
			sum,
			hSize,
			aOrder	: [],
			order: {
				quality		: this.pc.ps.oWss['cnv.mat.webp_quality'],
				FLD_PRJ_BASE: `${this.pc.FLD_SRC}/${FLD_PRJ_BASE}/`,
			},
		};

// console.log(`** start ** #cnv_mat_pic modeInp:${modeInp}`);
// console.log(`--  quality   =${String(this.oBJ.order.quality)}`);
// console.log(`--  curPrj    =${this.pc.PATH_PRJ}`);
// console.log(`--  curPrjBase=${this.pc.PATH_PRJ_BASE}`);


		// 実処理
		prg.report({message: l10n.t('Checking files to process')});
		const aP: (()=> Promise<void>)[] = [];
		switch (modeInp) {
			case 'enable':		// 変換有効化
				this.#mFailed.clear();	// 操作し直した時は、もう一度試す
				mkdirsSync(this.pc.PATH_PRJ_BASE);
				foldProc(this.pc.PATH_PRJ, ()=> { /* empty */ }, dir=> {
					const wdBase = rsv(this.pc.PATH_PRJ_BASE, dir);
					mkdirsSync(wdBase);
					foldProc(rsv(this.pc.PATH_PRJ, dir), (url, nm)=> {
						// 退避素材フォルダに元素材を移動
						if (REG_EXT_ORG.test(nm)) {
							aP.push(()=> this.#cnv(url, rsv(wdBase, nm)));
							return;
						}

						// htm置換（true/*WEBP*/）
						if (REG_EXT_HTML.test(nm)) {
							aP.push(()=> Promise.try(()=> {replaceFile(
								url,
								REG_REP_WEBPFLAG,
								'true/*WEBP*/',
								false,
							)}));
							return;
						}

						// json置換（アニメpng）
						if (nm.endsWith('.json')) aP.push(()=> Promise.try(()=> {replaceFile(
							url,
							REG_REP_JSON_CNV,
							DEST_REP_JSON_CNV,
						)}));
					}, ()=> { /* empty */ });
				});
				break;

			case 'disable':		// 変換無効化
				foldProc(this.pc.PATH_PRJ_BASE, ()=> { /* empty */ }, dir=> {
					foldProc(rsv(this.pc.PATH_PRJ_BASE, dir), (url, nm)=> {
						if (! REG_EXT_ORG.test(nm)) return;

						// 対応する素材ファイルが無い場合、削除しないように
						const urlPrj = rsv(this.pc.PATH_PRJ, dir, nm);
						aP.push(()=> move(url, urlPrj, {overwrite: true}));
						const {name} = parse(nm);
						const delDest = rsv(this.pc.PATH_PRJ, dir, name +'.webp');
						aP.push(()=> remove(delDest));
					}, ()=> { /* empty */ });
				});

				foldProc(this.pc.PATH_PRJ, ()=> { /* empty */ }, dir=> {
					foldProc(rsv(this.pc.PATH_PRJ, dir), (url, nm)=> {
						// htm置換・(true/*WEBP*/)
						if (REG_EXT_HTML.test(nm)) {
							REG_REP_WEBPFLAG.lastIndex = 0;	// /gなので必要
							aP.push(()=> Promise.try(()=> {replaceFile(
								url,
								REG_REP_WEBPFLAG,
								'false/*WEBP*/',
								false,
							)}));
							return;
						}

						// json置換（アニメpng）
						if (nm.endsWith('.json')) aP.push(()=> Promise.try(()=> {replaceFile(
							url,
							REG_REP_JSON_RESTORE,
							DEST_REP_JSON_RESTORE,
						)}));
					}, ()=> { /* empty */ });
				});
				break;

			case 'reconv':		// 再変換
				// 現状、UI的に「常にエンコーダー同一・パラメータ変更」なので、上書き全変換でよい
				this.#log_enter(this.pc.PATH_PRJ, this.pc.PATH_PRJ_BASE);
				for (const [nm, {ext, fld_nm, baseSize, webpSize}] of Object.entries(this.oBJ.hSize)) {
					if (target !== undefined && nm !== target) continue;

					// 合計値から過去サイズを差し引く（変換後に足される）
					this.oBJ.sum.baseSize -= baseSize;
					this.oBJ.sum.webpSize -= webpSize;
					aP.push(()=> this.#cnv(
						rsv(this.pc.PATH_PRJ, fld_nm + '.'+ ext),
						rsv(this.pc.PATH_PRJ_BASE, fld_nm + '.'+ ext),
						false,
					));
				}
				break;

			case 'prj_scan':	// prjフォルダ走査
				this.#log_enter(this.pc.PATH_PRJ, this.pc.PATH_PRJ_BASE);

				mkdirsSync(this.pc.PATH_PRJ_BASE);
				foldProc(this.pc.PATH_PRJ, ()=> { /* empty */ }, dir=> {
					const wdBase = rsv(this.pc.PATH_PRJ_BASE, dir);
					mkdirsSync(wdBase);
					foldProc(rsv(this.pc.PATH_PRJ, dir), (url, nm)=> {
						// 退避素材フォルダに元素材を移動
						if (REG_EXT_ORG.test(nm)) {
							if (this.#mFailed.get(normFp(url)) === this.#sig(url)) return;

							// ログにあるならいったん合計値から過去サイズを差し引く（log_enter() とセット）
							const {name} = parse(nm);
							const size = this.oBJ.hSize[name];
							if (size) {
								const {baseSize, webpSize} = size;
								this.oBJ.sum.baseSize -= baseSize;
								this.oBJ.sum.webpSize -= webpSize;
							}

							// 変換
							aP.push(()=> this.#cnv(url, rsv(wdBase, nm)));
							return;
						}

						// htm置換（true/*WEBP*/）
						if (REG_EXT_HTML.test(nm)) {
							aP.push(async ()=> Promise.try(()=> {replaceFile(
								url,
								REG_REP_WEBPFLAG,
								'true/*WEBP*/',
								false,
							)}));
							return;
						}

						// json置換（アニメpng）
						if (nm.endsWith('.json')) aP.push(()=> Promise.try(()=> {replaceFile(
							url,
							REG_REP_JSON_CNV,
							DEST_REP_JSON_CNV,
						)}));
					}, ()=> { /* empty */ });
				});
				break;

			case 'base_scan':	// baseフォルダ走査
				this.#log_enter(this.pc.PATH_PRJ, this.pc.PATH_PRJ_BASE);

				foldProc(this.pc.PATH_PRJ_BASE, ()=> { /* empty */ }, dir=> {
					const wdBase = rsv(this.pc.PATH_PRJ_BASE, dir);
					mkdirsSync(wdBase);
					const wdPrj = rsv(this.pc.PATH_PRJ, dir);
					foldProc(wdBase, (url, nm)=> {
						if (! REG_EXT_ORG.test(url)) return;

						const toPath = rsv(wdPrj, nm.replace(REG_EXT_ORG, '.webp'));
						if (! chkUpdate(url, toPath)) return;

						// ログにあるならいったん合計値から過去サイズを差し引く（log_enter() とセット）
						const {name} = parse(nm);
						const size = this.oBJ.hSize[name];
						if (size) {
							const {baseSize, webpSize} = size;
							this.oBJ.sum.baseSize -= baseSize;
							this.oBJ.sum.webpSize -= webpSize;
						}

						aP.push(()=> this.#cnv(toPath, url, false));
					}, ()=> { /* empty */ });
				});
				break;

			default:	console.error('fn:BatOptPic.ts line:288 ERR');
		}


		let start_cnt = 0;
		const cnt = ()=> prg.report({
			increment: 100 /aP.length,
			message: l10n.t('Processing {0}/{1} tasks', String(++start_cnt), String(aP.length)),
		});

		const aRes = await Promise.allSettled(aP.map(v=> (async ()=> {
			if (tknCancel.isCancellationRequested) return false;	// 飛ばした
			await v();
			cnt();
			return true;
		})()));
		const aNG = aRes.filter(r=> r.status === 'rejected');
		if (aNG.length > 0) {
			for (const r of aNG) console.error('fn:BatOptPic.ts %o', r.reason);
			window.showErrorMessage(l10n.t('{0} item(s) failed to process. {1}', String(aNG.length), String(aNG[0]?.reason)));
		}


		// finish
		// eslint-disable-next-line @typescript-eslint/require-await
		await this.chgBJ(async ()=> {
		// await this.chgLog(async oBJ=> {	// 不具合の元
			const oBJ = this.oBJ;
			oBJ.aOrder
			.sort((k1, k2)=> {
				const n1 = k1.pathBase.toUpperCase();
				const n2 = k2.pathBase.toUpperCase();
				if (n1 < n2) return -1;
				if (n1 > n2) return 1;
				return 0;
			});

			const a = Object.entries(oBJ.hSize)
			.sort(([k1], [k2])=> {
				const n1 = k1.toUpperCase();
				const n2 = k2.toUpperCase();
				if (n1 < n2) return -1;
				if (n1 > n2) return 1;
				return 0;
			});
			oBJ.hSize = Object.fromEntries(a);
		});

		let code: number | undefined;
		const tiStart = Date.now() - 2000;	// 更新日時の粗いファイルシステムの分の余裕
		if (this.oBJ.aOrder.length > 0) await this.pc.exeBatch(
			'cnv_mat_pic', '', exit_code=> {
			code = exit_code;
			if (exit_code) return;

			this.oBJ = <T_BJ_OPTPIC>readJsonSync(this.#PATH_BJ, {encoding: 'utf8'});
			void this.disp();

			switch (modeInp) {
				case 'enable':		// 変換有効化
				case 'disable':		// 変換無効化
				case 'reconv':		// 再変換
				void this.pc.updPathJson();	break;
			}
		});
		if (code !== undefined) await this.#restoreFailed(code, tiStart);

		prg.report({message: l10n.t('Done')});
		return aRes.every(r=> r.status === 'rejected' || r.value) && (code === undefined || code === 0);
	}
	//MARK: コア変換処理
	async #cnv(pathPrj: FULL_PATH, pathBase: FULL_PATH, do_move = true) {
		if (do_move) await move(pathPrj, pathBase, {overwrite: true});

		this.oBJ.aOrder.push({
			pathPrj	: this.pc.fp2pp(pathPrj),
			pathBase: this.pc.src2pp(pathBase),
			moved	: do_move,
		})
	}

	//MARK: 変換に失敗した元画像を戻す
	async #restoreFailed(exit_code: number, tiStart: number) {
		const {aOrder, aFail = [], order: {FLD_PRJ_BASE: fld}} = this.oBJ;
		const full = ({pathPrj, pathBase}: {pathPrj: string; pathBase: string})=> ({
			prj		: rsv(this.pc.PATH_WS, 'doc/prj', pathPrj),
			base	: rsv(this.pc.PATH_WS, fld + pathBase),
		});
		// スクリプトごと失敗した時は、今回書かれた出力が無いものを失敗とする。
		// 元画像の日時との比較では、古い日時のまま置き換えた画像を見落とす
		const aNG = exit_code === 0
			? aOrder.filter(v=> aFail.some(f=> f.pathPrj === v.pathPrj))
			: aOrder.filter(v=> {
				const out = full(v).prj.replace(REG_EXT_ORG, '.webp');
				return ! existsSync(out) || statSync(out).mtimeMs < tiStart;
			});
		if (aNG.length === 0) return;

		let cnt = 0;
		for (const v of aNG) {
			if (! v.moved) continue;	// 元から退避先にある（再変換など）

			const {prj, base} = full(v);
			try {
				await move(base, prj, {overwrite: true});
				// 同じ名前の元画像が他に退避されていれば、出力はそちらのもの
				const stem = base.replace(REG_EXT_ORG, '');
				if (! ['.jpg', '.jpeg', '.png'].some(ext=> existsSync(stem + ext))) {
					await this.pc.retireOutput(<FULL_PATH>prj.replace(REG_EXT_ORG, '.webp'), stem +'.webp');
					this.#restoreJson(prj);
				}
				this.#mFailed.set(normFp(prj), this.#sig(prj));
				// eslint-disable-next-line @typescript-eslint/no-dynamic-delete
				delete this.oBJ.hSize[getFn(prj)];
				++cnt;
			}
			catch (e) {console.error('fn:BatOptPic.ts restore %o', e)}
		}

		const why = `${aNG.map(v=> v.pathPrj).join(', ')} ${aFail[0]?.err ?? ''}`;
		void window.showErrorMessage(cnt > 0
			? l10n.t('Could not convert {0} image(s). The original images have been put back. {1}', String(cnt), why)
			: l10n.t('{0} item(s) failed to process. {1}', String(aNG.length), why));

		await this.chgBJ();
		void this.pc.updPathJson();
	}
		// アニメ png の json は走査で webp へ向けてある。戻した画像の分は元へ
		#restoreJson(pathImg: string) {
			const {dir, name, base} = parse(pathImg);
			const stem = (/^[^.]+(?:\.\d+x\d+)?/.exec(name)?.[0] ?? name)
			.replace(/[$()*+?[\\\]^{|}.]/g, '\\$&');
			const r = new RegExp(`("image"\\s*:\\s*")${stem}\\.webp","image_bkup":"[^"]*"`);
			foldProc(<FULL_PATH>dir, (url, nm)=> {
				if (nm.endsWith('.json')) replaceFile(url, r, `$1${base}"`, false);
			}, ()=> { /* empty */ });
		}

		// 戻した画像は監視が拾うので、中身が変わるまでは変換しない（繰り返しを防ぐ）
		readonly	#mFailed	= new Map<string, string>;
		#sig(path: string) {
			const {mtimeMs, size} = statSync(path);
			return `${String(mtimeMs)}:${String(size)}`;
		}


	//MARK: ログ準備
	#log_enter(curPrj: FULL_PATH, curPrjBase: FULL_PATH) {
		const o = this.oBJ;
		for (const [fn, of] of Object.entries(this.oBJ.hSize)) {
			const {fld_nm, ext, baseSize, webpSize} = of;
			const pp = fld_nm + '.'+ ext;
			if (existsSync(rsv(curPrj, pp))
			|| existsSync(rsv(curPrjBase, pp))) continue;

			o.sum.baseSize -= baseSize;
			o.sum.webpSize -= webpSize;
			// eslint-disable-next-line @typescript-eslint/no-dynamic-delete
			delete o.hSize[fn];
		}
	}


	//MARK: リソース削除
	async delRes(path: string) {
		await this.#ready;
		const fn = getFn(path);
		if (! (fn in this.oBJ.hSize)) return;

		const s = this.oBJ.hSize[fn];
		if (! s) return;

		const {baseSize, webpSize} = s;
		this.oBJ.sum.baseSize -= baseSize;
		this.oBJ.sum.webpSize -= webpSize;
		// eslint-disable-next-line @typescript-eslint/no-dynamic-delete
		delete this.oBJ.hSize[fn];

		await this.disp();

		await writeJson(this.#PATH_BJ, this.oBJ, {encoding: 'utf8'});
	}

}
