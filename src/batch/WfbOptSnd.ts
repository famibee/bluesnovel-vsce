/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2025-2026 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

import type {FULL_PATH} from '../CmnLib';
import {normFp} from '../CmnLib';
import {FLD_PRJ_BASE} from '../PrjCmn';
import {WatchFile} from './WatchFile';
import {ActivityBar} from '../ActivityBar';
import {BatOptSnd, PROC_ID_SND} from './BatOptSnd';

import {Uri} from 'vscode';
import {existsSync, remove} from 'fs-extra';


const ptnSrcBaseInPrj	= 'doc/prj/*/*.{mp3,wav}';


// 変換できず、設定だけが変わった時の目印（workspaceState）
const KEY_PENDING = 'pending.reconv.snd';
// ffmpeg が無くて、置かれた音声を変換しなかった目印（workspaceState）
const KEY_LEFT = 'pending.scan.snd';

export class WfbOptSnd extends WatchFile {
	#bat: BatOptSnd;

	//MARK: 初期化
	async init() {
		this.#bat = new BatOptSnd(this.pc);

		await Promise.allSettled([
			// 音声最適化
			this.watchFld(
				ptnSrcBaseInPrj,
				'doc/prj/*/[FN].{m4a,aac,ogg}',
				async ()=> { /* empty */ },	// 処理はないが処理を動かしたい
				(uri, cre)=> this.#onCreChg(uri, cre),
				uri=> this.#onDel(uri),
				true,
			),
			// 退避素材の更新
			this.watchFld(
				`${this.pc.FLD_SRC}/${FLD_PRJ_BASE}/*/*.{mp3,wav}`,
				'',
				undefined,
				(uri, cre)=> this.#onCreChg(uri, cre),
				uri=> this.#onDel(uri),
				true,
			),
		]);

		// ffmpeg は、開き直した時か、開発環境の再確認ボタンで調べ直す
		this.pc.push(ActivityBar.onDidRefresh(()=> {void this.#catchUp()}));
		void this.#catchUp();	// 全件の変換になりうるので、初期化は待たせない
		// 変換の途中で閉じると、後から置いた音声が、目印も残らず未変換になる
		const ws = this.pc.ctx.workspaceState;
		if (! (ws.get(KEY_PENDING) || ws.get(KEY_LEFT))) this.rescan();
	}
	//MARK: 監視で受けられなかった音声の変換
	rescan() {
		if (! this.pc.ps.oWss[PROC_ID_SND]) return;

		this.rescanSrc('doc/prj/*/*.{mp3,wav}', async ()=> {
			// 順番を待つ間に OFF にされたら、戻した元素材を動かさない
			if (! this.pc.ps.oWss[PROC_ID_SND]) return;

			if (! await BatOptSnd.chkFfmpeg()) {
				await this.pc.ctx.workspaceState.update(KEY_LEFT, true);
				return;
			}

			// 直列キューの中では監視が届かないので、暗号化版はここで作り直す
			await this.delOldDiff(this.#REG_DiffExtSnd);
			try {await this.#bat.go('prj_scan')}
			finally {
				await this.encByReg(this.#REG_DiffExtSnd);
				this.pc.lasyPathJson();
			}
		});
	}
	//MARK: ffmpeg が無くてできなかった変換をする
	#catching	= false;
	async #catchUp() {
		const ws = this.pc.ctx.workspaceState;
		if (this.#catching || ! (ws.get(KEY_PENDING) || ws.get(KEY_LEFT))) return;

		this.#catching = true;
		try {
			if (! await BatOptSnd.chkFfmpeg()) return;

			if (ws.get(KEY_PENDING)) await this.reconv();
			// 変換し直しだけが残っていた時は起動時の走査を省いたので、ここで拾う
			if (! ws.get(KEY_LEFT)) {this.rescan(); return}
			if (! this.pc.ps.oWss[PROC_ID_SND]) return;

			const done = await this.pc.muteWatch(async ()=> {
				// 監視を止めて元素材を移すので、暗号化版はここで作り直す
				await this.delOldDiff(this.#REG_DiffExtSnd);
				try {
					const base = await this.#bat.go('base_scan');
					return await this.#bat.go('prj_scan') && base;
				}
				finally {
					await this.encByReg(this.#REG_DiffExtSnd);
					await this.pc.updPathJson();
				}
			});
			if (done) await ws.update(KEY_LEFT, false);	// 残っていれば次に開いた時にやり直す
		}
		catch (e) {console.error('fn:WfbOptSnd.ts catchUp %o', e)}
		finally {this.#catching = false}
	}

	//MARK: #on追加・更新
	async #onCreChg(uri: Uri, _cre=false) {
// console.log(`fn:WfbOptSnd.ts onCreChgInp sw:${! WatchFile2Batch.ps.oWss[PROC_ID]} uri:${uri.path} cre:${_cre}`);
		if (! this.pc.ps.oWss[PROC_ID_SND]) return;

		// 素材ファイルを追加・更新時、退避に上書き移動して最適化
		const path = normFp(uri.fsPath);
		const isBase = this.pc.isBaseUrl(path);
		// まとめて置かれた時は、先の走査で退避済みになっている
		if (isBase || existsSync(path)) await this.#bat.go(isBase ?'base_scan' :'prj_scan');
		if (! await BatOptSnd.chkFfmpeg()) await this.pc.ctx.workspaceState.update(KEY_LEFT, true);

		// 最適化ファイルを暗号化
		// 置かれた素材が残っているのは、変換できなかった時。それを暗号化する
		const pathEncOpt = ! isBase && existsSync(path) ?path :this.#prjBase2Prj(path);	// isBase 両対応
		await this.pc.encIfNeeded(Uri.file(pathEncOpt));
	}
		#prjBase2Prj(path: string) {
			const pathRet = path
			.replace(this.pc.PATH_PRJ_BASE, this.pc.PATH_PRJ);
			for (const ext of ['m4a','aac','ogg']) {
				const pathDest = pathRet
				.replace(this.#REG_SRC_EXT, '.'+ ext);
				if (existsSync(pathDest)) return pathDest;
			}

			return pathRet;
		}
		readonly	#REG_SRC_EXT	= /\.(mp3|wav)$/;

	//MARK: #on削除
	async #onDel(uri: Uri): Promise<boolean> {
// console.log(`fn:OptSnd.ts onDelInp sw:${! WatchFile2Batch.ps.oWss[PROC_ID]} uri:${uri.path}`);
		if (! this.pc.ps.oWss[PROC_ID_SND]) return true;

		const path = normFp(uri.fsPath);
		const isBase = this.pc.isBaseUrl(path);
		if (! isBase) {
			// 変換後ファイルを消したら退避ファイルも削除
			const path2 = path.replace(this.pc.PATH_PRJ, this.pc.PATH_PRJ_BASE);
			await Promise.allSettled(
				['mp3','wav']
				.map(ext=> remove(path2.replace(/(m4a|aac|ogg)$/, ext)))
			);
			return true;
		}

		// 退避ファイルを消したら変換後ファイルも削除
		await Promise.allSettled(
			['m4a','aac','ogg']
			.map(async ext=> {
				const pathOpt = <FULL_PATH>path
				.replace(this.pc.PATH_PRJ_BASE, this.pc.PATH_PRJ)
				.replace(this.#REG_SRC_EXT, '.'+ ext);
				await remove(pathOpt);
				await this.delEnc(pathOpt);
			})
		);

		// 退避を消したケースでのみログ更新（このメソッドが多重発生）
		await this.#bat.delRes(path);

		return true;
	}

	//MARK: 情報出力・表示更新
	disp() {return this.#bat.disp()}


	//MARK: 変換有効化
	enable() {return this.#procOnOff('enable')}

	//MARK: 変換無効化
	disable() {return this.#procOnOff('disable')}

	#procOnOff(proc: 'enable'|'disable') {return this.pc.muteWatch(async ()=> {
		// 暗号化状態での最適化状態切り替えの場合、切り替え前の暗号化ファイルを削除
		await this.delOldDiff(this.#REG_DiffExtSnd);

		// 最適化・バッチ処理
		try {
			await this.#bat.go(proc);
			// 全件を今の設定にしたので、後で変換し直すものは無い
			await this.pc.ctx.workspaceState.update(KEY_PENDING, false);
			await this.pc.ctx.workspaceState.update(KEY_LEFT, false);
		}
		finally {
			// 最適化ファイル・復元したファイルを暗号化
			await this.encByReg(this.#REG_DiffExtSnd);

			// 拡張子が変わったので path.json を作り直す。暗号化版は匿名ファイル名を
			// 指すので、暗号化して辞書が揃った後でないと平文名のまま残る
			await this.pc.updPathJson();
		}
	})}
	readonly	#REG_DiffExtSnd	= /\.(mp3|m4a|ogg|aac|flac|wav)$/;


	//MARK: 再変換
	async reconv() {
		if (! this.pc.ps.oWss[PROC_ID_SND]) return;

		// ffmpeg が無ければ設定だけが変わる。次に開いた時に変換し直せるよう覚えておく
		// 変換し終えるまで目印を残す（途中で閉じても、次に開いた時にやり直せる）
		await this.pc.ctx.workspaceState.update(KEY_PENDING, true);
		if (! await BatOptSnd.chkFfmpeg(true)) return;

		const done = await this.pc.muteWatch(async ()=> {
			// 現状、UI的に「常にエンコーダー変更」なので、旧全生成物削除→全変換
			// 暗号化状態でのエンコーダー変更の場合、変更前の暗号化ファイルを削除
			await this.delOldDiff(this.#REG_DiffExtSnd);

			try {return await this.#bat.go('reconv')}
			finally {
				await this.encByReg(this.#REG_DiffExtSnd);
				await this.pc.updPathJson();	// コーデックで拡張子が変わる
			}
		});
		if (done) await this.pc.ctx.workspaceState.update(KEY_PENDING, false);
	}

}
