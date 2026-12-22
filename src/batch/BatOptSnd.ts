/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2025-2026 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

import type {T_E2V_NOTICE_COMPONENT, T_OPTSND, T_OPTSND_FILE} from '../types';
import {creOPTSND} from '../types';
import type {FULL_PATH} from '../CmnLib';
import {chkUpdate, foldProc, getFn, is_win, normFp} from '../CmnLib';
import {type PrjCmn, FLD_PRJ_BASE} from '../PrjCmn';

import ffmpeg from 'fluent-ffmpeg';

import {resolve, parse, basename, delimiter, join} from 'node:path';
import {existsSync, statSync} from 'node:fs';
import {mkdirsSync, move, moveSync, readJson, remove, writeJson} from 'fs-extra/esm';
import {l10n, window, ProgressLocation, type Progress, type CancellationToken} from 'vscode';

// ⚠️ BatOptPic.ts と同じ理由の暫定ラッパー（src/docs/build.md §3.10 スコープ外）
const rsv = (...a: string[]): FULL_PATH=> <FULL_PATH>resolve(...a);


export const PROC_ID_SND = 'cnv.mat.snd';

type T_modeInp
	= 'enable'
	| 'disable'
	| 'reconv'
	| 'prj_scan'
	| 'base_scan';


const REG_EXT_ORG	= /\.(mp3|wav)$/;	// (mp3|opus|m4a|ogg|aac|flac|wav)


export class BatOptSnd {
	/**
	 * 変換の前に呼ぶ。ffmpeg が使えなければ知らせて false。
	 * 素材を退避してから失敗しないよう、始める前に調べる
	 */
	static async chkFfmpeg(byUser = false): Promise<boolean> {
		const probe = ()=> new Promise<boolean>(re=> ffmpeg.getAvailableFormats(e=> re(! e)));
		let ok = await probe();
		if (! ok) {
			// fluent-ffmpeg は「見つからない」も覚え込むので、後から入れた分は自分で探して教える
			// eslint-disable-next-line no-process-env, @typescript-eslint/dot-notation
			const fp = (process.env['PATH'] ?? '').split(delimiter)
			.map(d=> join(d, is_win ?'ffmpeg.exe' :'ffmpeg'))
			.find(f=> existsSync(f));
			if (fp) {ffmpeg.setFfmpegPath(fp); ok = await probe()}
		}
		if (ok) {this.#toldNoFfmpeg = false; return true}

		if (byUser || ! this.#toldNoFfmpeg) {
			this.#toldNoFfmpeg = true;
			void window.showWarningMessage(l10n.t('ffmpeg is needed to convert audio. The files are left as they are.'));
		}
		return false;
	}
	static #toldNoFfmpeg = false;

				#oBJ	: T_OPTSND	= creOPTSND();
	readonly	#PATH_BJ;
	readonly	#ready;

	constructor(private readonly pc: PrjCmn) {
		this.#PATH_BJ = this.pc.PATH_WS +`/${this.pc.FLD_SRC}/batch/cnv_mat_snd.json`;

		this.#ready = this.#load()
		.catch((e: unknown)=> {console.error('fn:BatOptSnd.ts load %o', e)});
	}
	async #load() {
		if (existsSync(this.#PATH_BJ)) this.#oBJ = <T_OPTSND>await readJson(this.#PATH_BJ, {encoding: 'utf8'});
		else await writeJson(this.#PATH_BJ, this.#oBJ);
	}

	//MARK: バッチ処理
	// 一覧（oBJ）と指示ファイルを共有するので、一つずつ処理する
	#last	: Promise<void>	= Promise.resolve();
	#serial<T>(fnc: ()=> Promise<T>): Promise<T> {
		const p = this.#last.then(fnc);
		this.#last = p.then(()=> { /* 値は使わない */ }, ()=> { /* 失敗は呼び出し元へ。次の処理は続ける */ });
		return p;
	}
	/** 戻り値は全件を処理できたか。個別の変換失敗（元素材を戻す）は処理済みに含む */
	go(modeInp: T_modeInp) {
		return this.#serial(()=> this.#go(modeInp));
	}
	async #go(modeInp: T_modeInp) {
		await this.#ready;
		// 無効化（元素材を戻すだけ）以外は ffmpeg で変換する
		if (modeInp !== 'disable' && ! await BatOptSnd.chkFfmpeg(modeInp === 'reconv')) return false;	// 再変換は操作なので毎回知らせる

		const o: T_E2V_NOTICE_COMPONENT = {cmd: 'notice.Component', id: PROC_ID_SND, mode: 'wait'};
		await this.pc.ps.cmd2Vue(o);	// 処理中はトグルスイッチを無効にする

		const oWp = {
			location	: ProgressLocation.Notification,
			title		: l10n.t('Audio optimization process'),
			cancellable	: true,
		};
		switch (modeInp) {
			case 'enable':		oWp.title = l10n.t('Enable conversion');	break;
			case 'disable':		oWp.title = l10n.t('Disable conversion');	break;
			case 'reconv':		oWp.title = l10n.t('Reconvert');	break;
			case 'prj_scan':	oWp.title = l10n.t('Scan the prj folder');	break;
			case 'base_scan':	oWp.title = l10n.t('Scan the base folder');	break;
		}
		const done = await window.withProgress(oWp, (prg, tknCancel)=> this.#proc(modeInp, prg, tknCancel));

		o.mode = 'comp';
		await this.pc.ps.cmd2Vue(o);
		return done;
	}

	//MARK: 情報出力・表示更新
	async disp() {
		await this.#ready;
		return this.pc.ps.cmd2Vue({
			cmd: 'update.optSnd',
			oOptSnd: {...this.#oBJ, sum: {
				...this.#oBJ.sum,
				pathSndOpt	: this.pc.ps.wvuWs +'/doc/prj/',
				pathSndBase	: this.pc.ps.wvuWs +`/${this.pc.FLD_SRC}/${FLD_PRJ_BASE}/`,
			}},
		});
	}

	//MARK: ログ更新
	async #chgBJ(fnc = async ()=> { /* empty */ }) {
		await fnc();
		await writeJson(this.#PATH_BJ, this.#oBJ);
		await this.disp();
	}


	//MARK: 実処理
	async #proc(modeInp: T_modeInp, prg: Progress<{
		message?: string;
		increment?: number;
	}>, tknCancel: CancellationToken) {
		const codec = this.pc.ps.oWss['cnv.mat.snd.codec'];
// console.log(`** start ** #cnv_mat_snd modeInp:${modeInp}`);
// console.log(`--  codec     =${codec}`);
// console.log(`--  curPrj    =${this.#PATH_PRJ}`);
// console.log(`--  curPrjBase=${this.#PATH_PRJ_BASE}`);

		const extCnv = '.'+ codec;
		const extOut = '.'+ (codec === 'opus' ?'m4a' :codec);

		// 有効化・無効化はログを作り直す。他は引き継ぐ（サイズ一覧を持つ）
		if (modeInp === 'enable' || modeInp === 'disable') this.#oBJ = creOPTSND();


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
						if (! REG_EXT_ORG.test(nm)) return;

						aP.push(()=> this.#cnv(extCnv, extOut, url, rsv(wdBase, nm)));
					}, ()=> { /* empty */ });
				});
				break;

			case 'disable':		// 変換無効化
				foldProc(this.pc.PATH_PRJ_BASE, ()=> { /* empty */ }, dir=> {
					foldProc(rsv(this.pc.PATH_PRJ_BASE, dir), (url, nm)=> {
						if (! REG_EXT_ORG.test(nm)) return;

						// 対応する素材ファイルが無い場合、削除しないように
						const urlPrj = rsv(this.pc.PATH_PRJ, dir, nm);
						aP.push(async ()=> move(url, urlPrj, {overwrite: true}));
						const delDest = urlPrj.slice(0, -3);
						for (const ext of ['m4a','aac','ogg']) aP.push(()=> remove(delDest + ext));
					}, ()=> { /* empty */ });
				});
				break;

			case 'reconv':		// 再変換
				// 現状、UI的に「常にエンコーダー同一・パラメータ変更」なので、上書き全変換でよい
				this.#log_enter(this.pc.PATH_PRJ, this.pc.PATH_PRJ_BASE);
				for (const {ext, fld_nm, baseSize, optSize} of Object.values(this.#oBJ.hSize)) {
					// 合計値から過去サイズを差し引く（変換後に足される）
					this.#oBJ.sum.baseSize -= baseSize;
					this.#oBJ.sum.optSize -= optSize;
					aP.push(()=> this.#cnv(
				 		extCnv, extOut,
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
							const size = this.#oBJ.hSize[name];
							if (size) {
								const {baseSize, optSize} = size;
								this.#oBJ.sum.baseSize -= baseSize;
								this.#oBJ.sum.optSize -= optSize;
							}

							// 変換
							aP.push(()=> this.#cnv(extCnv, extOut, url, rsv(wdBase, nm)));
						}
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

						const toPath = rsv(wdPrj, nm.replace(REG_EXT_ORG, extOut));
						if (! chkUpdate(url, toPath)) return;

						// ログにあるならいったん合計値から過去サイズを差し引く（log_enter() とセット）
						const {name} = parse(nm);
						const size = this.#oBJ.hSize[name];
						if (size) {
							const {baseSize, optSize} = size;
							this.#oBJ.sum.baseSize -= baseSize;
							this.#oBJ.sum.optSize -= optSize;
						}

						aP.push(()=> this.#cnv(extCnv, extOut, toPath, url, false));
					}, ()=> { /* empty */ });
				});
				break;

			default:	console.error('fn:BatOptSnd.ts line:216 ');
		}


		this.#aRestored = [];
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
			for (const r of aNG) console.error('fn:BatOptSnd.ts %o', r.reason);
			const n = this.#aRestored.length;
			void window.showErrorMessage(n > 0
				? l10n.t('Could not convert {0} audio file(s). The original files have been put back. {1}', String(n), `${this.#aRestored.join(', ')} ${String(aNG[0]?.reason)}`)
				: l10n.t('{0} item(s) failed to process. {1}', String(aNG.length), String(aNG[0]?.reason)));
		}


		// finish
		// eslint-disable-next-line @typescript-eslint/require-await
		await this.#chgBJ(async ()=> {
			const a = Object.entries(this.#oBJ.hSize)
			.sort(([k1], [k2])=> {
				const n1 = k1.toUpperCase();
				const n2 = k2.toUpperCase();
				if (n1 < n2) return -1;
				if (n1 > n2) return 1;
				return 0;
			});
			this.#oBJ.hSize = Object.fromEntries(a);

			// 合計は一覧から出し直す（失敗した素材があっても、ずれが残らない）
			this.#oBJ.sum.baseSize = a.reduce((n, [, v])=> n + v.baseSize, 0);
			this.#oBJ.sum.optSize = a.reduce((n, [, v])=> n + v.optSize, 0);
		});

		switch (modeInp) {
			case 'enable':		// 変換有効化
			case 'disable':		// 変換無効化
			case 'reconv':		// 再変換
			void this.pc.updPathJson();	break;
		}

		prg.report({message: l10n.t('Done')});
		return aRes.every(r=> r.status === 'rejected' || r.value);
	}


	//MARK: ログ準備
	#log_enter(curPrj: string, curPrjBase: string) {
		const o = this.#oBJ;
		for (const [fn, of] of Object.entries(o.hSize)) {
			const {fld_nm, ext, baseSize, optSize} = of;
			const pp = fld_nm + '.'+ ext;
			if (existsSync(rsv(curPrj, pp))
			|| existsSync(rsv(curPrjBase, pp))) continue;

			o.sum.baseSize -= baseSize;
			o.sum.optSize -= optSize;
			// eslint-disable-next-line @typescript-eslint/no-dynamic-delete
			delete o.hSize[fn];
		}
	}


	/**
	 *
	 * @param {string} pathPrj	退避元パス (jpe?g|png)
	 * @param {string} pathBase	退避先パス (jpe?g|png)
	 * @param {boolean} do_move	退避moveするか
	 * @returns {void} 返り値
	 */
	//MARK: コア変換処理
	async #cnv(extCnv: string, extOut: string, pathInp: string, pathBase: string, do_move = true): Promise<void> {
		const {dir, name} = parse(pathInp);
		if (do_move) await move(pathInp, pathBase, {overwrite: true});
		else await Promise.allSettled(
			['m4a','aac','ogg']
			.map(ext=> remove(dir +'/'+ name +'.'+ ext))
		);

		// 退避素材フォルダから元々フォルダに最適化中間ファイル生成
		const {dir: dirBase, ext} = parse(pathBase);
		const pathWk = dirBase +'/'+ name + extCnv;
		const fi = this.#oBJ.hSize[name] ??= {fld_nm: basename(dir) +'/'+ name, baseSize: 0, optSize: 0, ext: '',};

		try {await new Promise<void>((re, rj)=> ffmpeg(pathBase)
	//	.on('start', (cl: any)=> console.log(`@@ ${cl} @@`))
		.on('error', (e: Error)=> {
			void remove(pathWk);
			rj(e);
		})
		.on('end', ()=> {try {
			const baseSize = statSync(pathBase).size;
			const optSize = statSync(pathWk).size;
			this.#oBJ.hSize[name] = {...fi, baseSize, optSize, ext: <T_OPTSND_FILE['ext']>ext.slice(1),};
			// this.#oBJ.hSize[name] = {...fi, baseSize, optSize, ext: <any>ext.slice(1),};
			this.#oBJ.sum.baseSize += baseSize;
			this.#oBJ.sum.optSize += optSize;

			moveSync(pathWk, dir +'/'+ name + extOut, {overwrite: true});
			re();
		} catch (e) {rj(e instanceof Error ?e :new Error(String(e)))}})
		.save(pathWk));}	// 一度作業中ファイルは退避先に作る
		catch (e) {
			const msg = e instanceof Error ?e.message :String(e);
			// 出力が無いままにしないよう、元素材を戻す。退避側の走査では pathInp が出力名
			const pathBack = dir +'/'+ name + ext;
			try {await move(pathBase, pathBack, {overwrite: true})}
			catch {throw new Error(l10n.t('Audio conversion failed. The original material is at {0}: {1}', pathBase, msg), {cause: e})}

			// 同じ名前の元素材が他に退避されていれば、出力はそちらのもの
			const stem = dirBase +'/'+ name;
			if (do_move && ! ['.mp3', '.wav'].some(e2=> existsSync(stem + e2))) {
				for (const e2 of ['.m4a', '.aac', '.ogg']) await this.pc.retireOutput(<FULL_PATH>(dir +'/'+ name + e2), stem + e2);
			}

			this.#mFailed.set(normFp(pathBack), this.#sig(pathBack));
			// eslint-disable-next-line @typescript-eslint/no-dynamic-delete
			delete this.#oBJ.hSize[name];
			this.#aRestored.push(basename(pathBack));
			throw new Error(msg, {cause: e});
		}
	}
		#aRestored	: string[]	= [];
		// 戻した素材は監視が拾うので、中身が変わるまでは変換しない（繰り返しを防ぐ）
		readonly	#mFailed	= new Map<string, string>;
		#sig(path: string) {
			const {mtimeMs, size} = statSync(path);
			return `${String(mtimeMs)}:${String(size)}`;
		}


	//MARK: リソース削除
	async delRes(path: string) {
		await this.#ready;
		const fn = getFn(path);
		if (! (fn in this.#oBJ.hSize)) return;

		const s = this.#oBJ.hSize[fn];
		if (! s) return;

		const {baseSize, optSize} = s;
		this.#oBJ.sum.baseSize -= baseSize;
		this.#oBJ.sum.optSize -= optSize;
		// eslint-disable-next-line @typescript-eslint/no-dynamic-delete
		delete this.#oBJ.hSize[fn];

		await this.#chgBJ();
	}

}
