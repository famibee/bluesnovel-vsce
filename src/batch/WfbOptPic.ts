/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2025-2026 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

import type {T_BJ_cut_round, T_V2E_CHG_RANGE_WEBP_Q, T_V2E_CHG_RANGE_WEBP_Q_DEF, T_V2E_selectFile} from '../types';
import type {FULL_PATH} from '../CmnLib';
import {getFn, normFp, WORKSPACE_PATH} from '../CmnLib';
import {FLD_PRJ_BASE} from '../PrjCmn';
import {WatchFile} from './WatchFile';
import {BatOptPic, PROC_ID_PIC} from './BatOptPic';
import {BatPsdFace} from './BatPsdFace';

import {l10n, Uri, window, workspace} from 'vscode';
import {existsSync} from 'node:fs';
import {mkdirs, readJsonSync, remove, writeJson} from 'fs-extra/esm';
import {ActivityBar} from '../ActivityBar';


const ptnSrcBaseInPrj	= 'doc/prj/*/*.{jpg,jpeg,png}';
const ptnSrcOptInPrj	= 'doc/prj/*/*.webp';


// 変換できず、設定だけが変わった時の目印（workspaceState）
const KEY_PENDING = 'pending.reconv.pic';
// Node.js が無くて、置かれた画像を変換しなかった目印（workspaceState）
const KEY_LEFT = 'pending.scan.pic';

export class WfbOptPic extends WatchFile {
	#bat		: BatOptPic;
	#batPsdFace	: BatPsdFace;

	readonly	#PATH_BJ_cut_round = this.pc.PATH_WS +`/${this.pc.FLD_SRC}/batch/cut_round.json`;


	//MARK: 初期化
	async init() {
		// 監視の初回処理（PSD）が使うので、先に作る
		this.#bat = new BatOptPic(this.pc);
		this.#batPsdFace = new BatPsdFace(this.pc);

		await Promise.allSettled([
			// 画像最適化
			this.watchFld(
				ptnSrcBaseInPrj,
				'doc/prj/*/[FN].webp',
				async ()=> { /* empty */ },	// 処理はないが処理を動かしたい
				(uri, cre)=> this.#onCreChg(uri, cre),
				uri=> this.#onDel(uri),
				true,
			),
			// 退避素材の更新
			this.watchFld(
				`${this.pc.FLD_SRC}/${FLD_PRJ_BASE}/*/*.{jpg,jpeg,png}`,
				'',
				undefined,
				(uri, cre)=> this.#onCreChg(uri, cre),
				uri=> this.#onDel(uri),
				true,
			),

			// 立ち絵素材生成機能
			mkdirs(this.pc.PATH_WS +`/${this.pc.FLD_SRC}/resource/`),
			this.watchFld(
				`${this.pc.FLD_SRC}/resource/*.psd`,
				`{doc/prj,${this.pc.FLD_SRC}/${FLD_PRJ_BASE}}/face/{[FN]_*.png,[FN]_*.webp,face[FN].sn}`,
				uri=> this.#onInitFacePsd(uri),
				(uri, cre)=> this.#onCreChgFacePsd(uri, cre),
				()=> Promise.resolve(true),	// 処理はないが処理を動かしたい
				true,
			),
		]);

		// 前回 Node.js が無くてできなかった変換
		const ws = this.pc.ctx.workspaceState;
		if (ws.get(KEY_PENDING) || ws.get(KEY_LEFT)) this.#waitNpm();
		// 変換の途中で閉じると、後から置いた画像が、目印も残らず未変換になる
		else this.rescan();
	}
	//MARK: 監視で受けられなかった画像の変換
	rescan() {
		if (! this.pc.ps.oWss[PROC_ID_PIC]) return;

		this.rescanSrc('doc/prj/*/*.{jpg,jpeg,png}', async ()=> {
			// 順番を待つ間に OFF にされたら、戻した元素材を動かさない
			if (! this.pc.ps.oWss[PROC_ID_PIC]) return;

			if (! await ActivityBar.chkNpmForBatch()) {
				await this.pc.ctx.workspaceState.update(KEY_LEFT, true);
				this.#waitNpm();
				return;
			}

			// 直列キューの中では監視が届かないので、暗号化版はここで作り直す
			await this.delOldDiff(this.#REG_DiffExtPic);
			try {await this.#bat.go('prj_scan')}
			finally {
				await this.encByReg(this.#REG_DiffExtPic);
				this.pc.lasyPathJson();
			}
		});
	}
	//MARK: Node.js が使えるようになったら、できなかった変換をする
	#waitingNpm	= false;
	readonly	#sLeftPsd	= new Set<string>();
	#waitNpm() {
		if (this.#waitingNpm) return;
		this.#waitingNpm = true;
		void ActivityBar.whenNpmOk()	// 環境の再確認で見つかった時にも解決する
		.then(()=> this.#catchUp())
		.catch((e: unknown)=> {console.error('fn:WfbOptPic.ts catchUp %o', e)})
		.finally(()=> {this.#waitingNpm = false});
	}
	async #catchUp() {
		// 処理中にまた登録された分は残す
		for (const fsPath of [...this.#sLeftPsd]) {
			this.#sLeftPsd.delete(fsPath);
			await this.#onCreChgFacePsd(Uri.file(fsPath));
		}

		const ws = this.pc.ctx.workspaceState;
		if (ws.get(KEY_PENDING)) await this.#reconvAll();
		// 変換し直しだけが残っていた時は起動時の走査を省いたので、ここで拾う
		if (! ws.get(KEY_LEFT)) {this.rescan(); return}
		if (! this.pc.ps.oWss[PROC_ID_PIC]) return;

		const done = await this.pc.muteWatch(async ()=> {
			// 監視を止めて元画像を移すので、暗号化版はここで作り直す
			await this.delOldDiff(this.#REG_DiffExtPic);
			try {
				const base = await this.#bat.go('base_scan');
				return await this.#bat.go('prj_scan') && base;
			}
			finally {
				await this.encByReg(this.#REG_DiffExtPic);
				await this.pc.updPathJson();
			}
		});
		if (done) await ws.update(KEY_LEFT, false);	// 残っていれば次に開いた時にやり直す
	}
	async #reconvAll() {
		if (! this.pc.ps.oWss[PROC_ID_PIC]) return;

		// Node.js が無ければ設定だけが変わる。次に開いた時に変換し直せるよう覚えておく
		// 変換し終えるまで目印を残す（途中で閉じても、次に開いた時にやり直せる）
		await this.pc.ctx.workspaceState.update(KEY_PENDING, true);
		if (! await ActivityBar.chkNpmForBatch(true)) {this.#waitNpm(); return}

		const done = await this.pc.muteWatch(async ()=> {
			const ret = await this.#bat.go('reconv');
			await this.#encAll(ptnSrcOptInPrj);
			return ret;
		});
		if (done) await this.pc.ctx.workspaceState.update(KEY_PENDING, false);
	}

	//MARK: #on追加・更新
	async #onCreChg(uri: Uri, _cre=false) {
// console.log(`fn:WfbOptPic.ts onCreChgInp sw:${! WatchFile2Batch.ps.oWss[PROC_ID]} uri:${uri.path} cre:${_cre}`);
		if (! this.pc.ps.oWss[PROC_ID_PIC]) return;

		// 素材ファイルを追加・更新時、退避に上書き移動して最適化
		const path = normFp(uri.fsPath);
		const isBase = this.pc.isBaseUrl(path);
		// まとめて置かれた時は、先の走査で退避済みになっている
		if (isBase || existsSync(path)) await this.#bat.go(isBase ?'base_scan' :'prj_scan');
		if (! await ActivityBar.chkNpmForBatch()) {
			await this.pc.ctx.workspaceState.update(KEY_LEFT, true);
			this.#waitNpm();
		}

		// 最適化ファイルを暗号化
		// 置かれた画像が残っているのは、Node.js が無くて変換しなかった時。それを暗号化する
		const pathEncOpt = ! isBase && existsSync(path) ?path :this.#prjBase2Prj(path);
		await this.pc.encIfNeeded(Uri.file(pathEncOpt));
	}
		#prjBase2Prj(path: string) {
			return path
			.replace(this.pc.PATH_PRJ_BASE, this.pc.PATH_PRJ)
			.replace(this.#REG_SRC_EXT, '.webp');
		}
		readonly	#REG_SRC_EXT	= /\.(jpeg|jpg|png)$/;

	//MARK: #on削除
	async #onDel(uri: Uri) {
// console.log(`fn:WfbOptPic.ts onDelInp sw:${! WatchFile2Batch.ps.oWss[PROC_ID]} uri:${uri.path}`);
		if (! this.pc.ps.oWss[PROC_ID_PIC]) return true;

		const path = normFp(uri.fsPath);
		const isBase = this.pc.isBaseUrl(path);
		if (! isBase) {
			// 変換後ファイルを消したら退避ファイルも削除
			await remove(this.wpOpt2Base(path));
			// 以下は乱暴版
			// const path2 = path.replace(this.pc.PATH_PRJ, this.pc.PATH_PRJ_BASE);
			// await Promise.allSettled(
			// 	['jpeg','jpg','png']
			// 	.map(ext=> remove(path2.replace(/webp$/, ext)))
			// );
			return true;
		}

		// 退避ファイルを消したら変換後ファイルも削除
		const pathOpt = <FULL_PATH>this.#prjBase2Prj(path);
		await remove(pathOpt);
		await this.delEnc(pathOpt);

		// 退避を消したケースでのみログ更新（このメソッドが多重発生）
		await this.#bat.delRes(path);

		return true;
	}

	//MARK: 画像パス、最適化状態なら元画像へのパスを返す
	wpOpt2Base(wp: WORKSPACE_PATH): WORKSPACE_PATH {
		if (! wp.endsWith('.webp')) return wp;

		const ret = wp
		.replace(this.pc.PATH_PRJ, this.pc.PATH_PRJ_BASE)
		.slice(0, -4);

		const ext = ['jpeg','jpg','png'].find(ext=> existsSync(ret + ext));
		return ext ?ret + ext :wp;
	}

	//MARK: 情報出力・表示更新
	disp() {return this.#bat.disp()}


	//MARK: 変換有効化
	enable() {return this.#procOnOff('enable')}

	//MARK: 変換無効化
	disable() {return this.#procOnOff('disable')}

	#procOnOff(proc: 'enable'|'disable') {return this.pc.muteWatch(async ()=> {
		// 暗号化状態での最適化状態切り替えの場合、切り替え前の暗号化ファイルを削除
		await this.delOldDiff(this.#REG_DiffExtPic);

		// 最適化・バッチ処理
		try {
			await this.#bat.go(proc);
			// 全件を今の設定にしたので、後で変換し直すものは無い
			await this.pc.ctx.workspaceState.update(KEY_PENDING, false);
			await this.pc.ctx.workspaceState.update(KEY_LEFT, false);
		}
		finally {
			// 最適化ファイル・復元したファイルを暗号化
			await this.encByReg(this.#REG_DiffExtPic);

			// 拡張子が変わったので path.json を作り直す。暗号化版は匿名ファイル名を
			// 指すので、暗号化して辞書が揃った後でないと平文名のまま残る
			await this.pc.updPathJson();
		}
	})}
	readonly	#REG_DiffExtPic	= /\.(jpe?g|png|svg|webp)$/;
	async #encAll(ptn: string) {
		await Promise.allSettled((await workspace.findFiles(ptn))
			.map(uri=> this.pc.encIfNeeded(uri))
		);
	}


	//MARK: アイコン加工
	async cnvIconShape({title, openlabel, path}: T_V2E_selectFile, pathIcon: string) {
		//if (id !== 'icon') return;
		if (! await ActivityBar.chkNpmForBatch(true)) return;

		const fileUri = await window.showOpenDialog({
			title	: l10n.t('Please select {0}', title),
			openLabel		: openlabel || l10n.t('Select file'),
			canSelectMany	: false,
			canSelectFiles	: false,
			canSelectFolders: false,
		});
		const fsPath = fileUri?.[0]?.fsPath;
		if (! fsPath) return;	// キャンセル
		const src = normFp(fsPath);

		const cmd2Vue = (err_mes: string)=> {void this.pc.ps.cmd2Vue({
			cmd		: 'updpic',
			pathIcon,
			err_mes,
		})};
		const is_src_pp = src.startsWith(this.pc.PATH_PRJ_BASE);
		const oBJ: T_BJ_cut_round = {
			order: {
				wp_src		: is_src_pp ?this.pc.src2pp(src) :src,
				is_src_pp,
				shape		: this.pc.ps.oWss['cnv.icon.shape'],
				wp_dest		: path,
				is_new_tmp	: this.pc.IS_NEW_TMP,
			},
			err: '',
		};
		await writeJson(this.#PATH_BJ_cut_round, oBJ, {encoding: 'utf8'});
		await this.pc.exeBatch('cut_round', '', exit_code=> {
			const oBJRes = <T_BJ_cut_round>readJsonSync(this.#PATH_BJ_cut_round, {encoding: 'utf8'});
			// 起動前の失敗（npm i など）は理由が書かれないので、決まった文を出す
			cmd2Vue(oBJRes.err || (exit_code ?l10n.t('Generation failed') :''));
		});
	}


	//MARK: PSD から立ち絵素材生成・素材最適化・暗号化
	async #onInitFacePsd(uri: Uri) {
		const fsPath = normFp(uri.fsPath);
// console.log(`fn:WfbOptPic.ts onInitFacePsd fsPath:${fsPath}`);
		const hn = getFn(fsPath);
		if (this.chkUpdateByDiff(fsPath, <FULL_PATH>`${this.pc.PATH_PRJ}face/face${hn}.sn`)) await this.#onCreChgFacePsd(uri, false);
	}
	//MARK: PSD 変更
	async #onCreChgFacePsd(uri: Uri, _cre=false) {
		const {fsPath} = uri;
// console.log(`fn:WfbOptPic.ts onCreChgFacePsd _cre:${String(_cre)} fsPath:${fsPath}`);
		if (! await ActivityBar.chkNpmForBatch()) {
			this.#sLeftPsd.add(fsPath);
			this.#waitNpm();
			return;
		}
		await this.#batPsdFace.go(fsPath);


		// 画像ファイルを追加・更新時、退避に上書き移動して最適化
		if (this.pc.ps.oWss[PROC_ID_PIC]) await this.#bat.go('prj_scan');

		// 生成ファイルを暗号化
		const hn = getFn(fsPath);
		const aUri = await workspace.findFiles('doc/prj/*/[FN]_*.{jpg,jpeg,png,webp}'.replaceAll('[FN]', hn));

		// （aUri は画像素材だけなので）doc/prj/*/face[FN].sn をねじ込む
		const fp0 = aUri.at(0)?.fsPath;
		const pathSn = fp0 && normFp(fp0).replace(/[^/]+\.\w+$/, `face${hn}.sn`);
		if (pathSn && existsSync(pathSn)) aUri.push(Uri.file(pathSn));

		await Promise.allSettled(aUri.map(u=> this.pc.encIfNeeded(u)));
	}


	//MARK: 基本の変換画質変更
	async chgWebp_q_def(e: T_V2E_CHG_RANGE_WEBP_Q_DEF) {
		// 変化のたびに動作するので 'update.oWss' と統合してはいけない
		if (! this.pc.ps.oWss[PROC_ID_PIC]) return;

		await this.pc.wss.update('cnv.mat.webp_quality', this.pc.ps.oWss['cnv.mat.webp_quality'] = e.webp_q);
		await this.#reconvAll();
	}

	//MARK: ファイル個別変換画質変更
	async chgWebp_q(o: T_V2E_CHG_RANGE_WEBP_Q) {
		if (! this.pc.ps.oWss[PROC_ID_PIC]) return;

		await this.pc.muteWatch(async ()=> {
			const fi = this.#bat.oBJ.hSize[o.nm];
			if (! fi) return;

			await this.#bat.setWebpQ(o.nm, o.no_def ?o.webp_q :undefined);

			// 変換できない時は、次に開いた時の再変換（全件）に任せる
			const was = this.pc.ctx.workspaceState.get(KEY_PENDING, false);
			await this.pc.ctx.workspaceState.update(KEY_PENDING, true);
			if (! await ActivityBar.chkNpmForBatch(true)) {this.#waitNpm(); return}

			// 素材の日付は変わらないので、走査ではなく指定して再変換する
			const done = await this.#bat.go('reconv', o.nm);
			await this.pc.encIfNeeded(Uri.file(`${this.pc.PATH_PRJ}${fi.fld_nm}.webp`));
			if (done) await this.pc.ctx.workspaceState.update(KEY_PENDING, was);
		});
	}

}
