/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2025-2027 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

import type {FULL_PATH, PROJECT_PATH, T_PKG_JSON, WORKSPACE_PATH} from './CmnLib';
import {cnvPM, isNewTmp, newTaskDef, normFp} from './CmnLib';
import {PRE_TASK_TYPE} from './WorkSpaces';
import type {HDiff} from './HDiff';
import type {PrjSetting} from './PrjSetting';
import {PrjBtnName, statBreak} from './PrjTreeItem';

import type {Disposable, ExtensionContext, Memento, TaskExecution, WorkspaceFolder} from 'vscode';
import {l10n, ProgressLocation, window, tasks, Task, ShellExecution, Uri} from 'vscode';
import {copySync, existsSync, move, readJsonSync, remove} from 'fs-extra';


export	const	FLD_PRJ_BASE	= 'prj_base';


//MARK: バッチ処理情報
const hTask2Inf = {
	cnv_mat_pic: {
		title		: l10n.t('Optimizing image files'),
		aNeedLib	: ['fs-extra','sharp'],
	},
	cnv_mat_snd: {
		title		: l10n.t('Optimizing audio files'),
		aNeedLib	: [],	// 非バッチ・内蔵化につき
	},
	cnv_psd_face: {
		title		: l10n.t('Converting PSD files'),
		aNeedLib	: ['fs-extra','sharp'],
	},
	cut_round: {
		title		: l10n.t('Generating and processing icons'),
		aNeedLib	: ['fs-extra','sharp', 'png2icons'],
	},
	subset_font: {
		title		: l10n.t('Optimizing font size'),
		aNeedLib	: [],	// 非バッチ・内蔵化につき
	},
};
type T_CMD = keyof typeof hTask2Inf;

type T_QSeq = {
	uniq	: string;
	fnc		: ()=> Promise<void>;
};


//MARK: プロジェクトごとの共通情報委譲クラス
// 関数ではなく状態やプロパティが必要なメソッドごと保持
export class PrjCmn {
	/** ワークスペースフォルダの Uri。相対パスから Uri を作るときは uri4pp()/uri4wp() を使い、裸で持ち出さない */
	readonly	uriWs		: Uri;

	readonly	PATH_WS		: FULL_PATH;
	readonly	LEN_PATH_WS;
	readonly	PATH_PRJ	: FULL_PATH;
	readonly	LEN_PATH_PRJ;

	readonly	IS_NEW_TMP;
	readonly	FLD_SRC;
	readonly	PATH_PLG_PRE	: FULL_PATH;

	readonly	PATH_PRJ_BASE	: FULL_PATH;
	readonly	LEN_PATH_PRJ_BASE;

	readonly	wss			: Memento;

	readonly	hTaskExe	= new Map<PrjBtnName, TaskExecution>;

	/**
	 * プロジェクト単位の破棄口。ワークスペースフォルダを閉じるまで生きる
	 * ファイル監視・購読はここへ集約する（`ctx.subscriptions` は拡張機能の
	 * 寿命なので、プロジェクト単位のものを入れてはいけない。
	 * src/docs/multiroot.md リソースの解放1・2・4）
	 */
	readonly	#ds			: Disposable[]	= [];
	push(...ds: Disposable[]) {this.#ds.push(...ds)}


	//MARK: 時間のかかる切り替えは、一度に一つだけ
	#busy = false;
	/** パッケージ作成の開始から、後処理（zip の圧縮など）の完了まで */
	packing = false;
	/** 切り替えかパッケージ作成の最中か */
	get isBusy() {return this.#busy || this.packing || tasks.taskExecutions.some(e=> e.task.definition.type === `${PRE_TASK_TYPE}Pkg`
		&& typeof e.task.scope === 'object' && e.task.scope.uri.toString() === this.wsFld.uri.toString())}
	/** 他の処理中でなければ fnc を実行して true。最中なら知らせて false */
	async atomic(fnc: ()=> Promise<unknown>): Promise<boolean> {
		if (this.isBusy) {this.warnBusy(); return false}

		this.#busy = true;
		try {await fnc(); return true}
		finally {this.#busy = false}
	}
	warnBusy() {void window.showWarningMessage(l10n.t('Another process is running. Try again after it finishes.'))}
	/** 監視の処理と同じ順番待ちに並べ、監視を止めて実行する */
	inSeq(fnc: ()=> Promise<void>, uniq: string): Promise<void> {
		return new Promise((re, rej)=> {
			this.addOwnSeq(()=> this.muteWatch(fnc).then(re, rej), uniq);
		});
	}


	//MARK: コンストラクタ
	constructor(
		readonly ctx		: ExtensionContext,
		readonly wsFld		: WorkspaceFolder,
	) {
		this.uriWs = wsFld.uri;

		this.PATH_WS = normFp(wsFld.uri.fsPath);
		this.LEN_PATH_WS = this.PATH_WS.length;

		this.PATH_PRJ = <FULL_PATH>`${this.PATH_WS}/doc/prj/`;
		this.LEN_PATH_PRJ = this.PATH_PRJ.length;

		this.IS_NEW_TMP = isNewTmp(this.PATH_WS);
		this.FLD_SRC = this.IS_NEW_TMP ?'src' :'core';	// src なら 2025 新テンプレ
		this.PATH_PLG_PRE = <FULL_PATH>`${this.PATH_WS}/${this.FLD_SRC}/plugin/snsys_pre/`;

		this.PATH_PRJ_BASE = <FULL_PATH>`${this.PATH_WS}/${this.FLD_SRC}/${FLD_PRJ_BASE}/`;
		this.LEN_PATH_PRJ_BASE = this.PATH_PRJ_BASE.length;

		this.wss = ctx.workspaceState;
	}
	fp2pp(fp: FULL_PATH): PROJECT_PATH {return fp.slice(this.LEN_PATH_PRJ)}
	fp2wp(fp: FULL_PATH): WORKSPACE_PATH {return fp.slice(this.LEN_PATH_WS)}

	/** 基準（uriWs）から導出する。相対パスを裸で外へ出さないための唯一の口 */
	uri4pp(pp: PROJECT_PATH): Uri {return Uri.joinPath(this.uriWs, 'doc/prj', pp)}
	uri4wp(wp: WORKSPACE_PATH): Uri {return Uri.joinPath(this.uriWs, wp)}

	src2pp(fp: FULL_PATH): PROJECT_PATH {return fp.slice(this.LEN_PATH_PRJ_BASE)}

	//MARK: prj（変換後フォルダ）下の変化か prj_base（退避素材ファイル）か判定
	isBaseUrl(fp :FULL_PATH) {return fp.startsWith(this.PATH_PRJ_BASE)}


	//MARK: 初期化
	init(
		updPathJson	: ()=> Promise<void>,
		encIfNeeded	: (uri: Uri)=> Promise<void>,
		diff		: HDiff,
		isCryptoMode: ()=> boolean,
		ps			: PrjSetting,
		onDropped	: ()=> void,
	) {
		this.updPathJson = updPathJson;
		this.encIfNeeded = encIfNeeded;
		this.#diff = diff;
		this.isCryptoMode = isCryptoMode;
		this.ps = ps;
		this.#onDropped = onDropped;
	}
	updPathJson	: ()=> Promise<void>;

	//MARK: 遅延 PathJson 更新
	/**
	 * path.json 再生成をまとめて呼ぶ（500ms）。**プロジェクトに1個**（`PrjCmn`）
	 * の持ち物なので、`WfbOptPic` / `WfbOptSnd` / `WfbOptFont` のどれから
	 * 呼んでも同じタイマーを共有する。画像と音声を同時に置いても
	 * `updPathJson()` は1回で済む（src/docs/file-watch.md(B)。旧実装は
	 * `WatchFile` のインスタンスフィールドだったため種類ごとに別々に数えていた）
	 */
	lasyPathJson() {
		if (this.#tiLasyPathJson) clearTimeout(this.#tiLasyPathJson);
		this.#tiLasyPathJson = setTimeout(()=> {void this.updPathJson()}, 500);
	}
	#tiLasyPathJson: NodeJS.Timeout | undefined = undefined;

	encIfNeeded	: (uri: Uri)=> Promise<void>;

	#diff	: HDiff;
	get diff() {return this.#diff}

	ps: PrjSetting

	isCryptoMode: ()=> boolean;


	//MARK: タスク実行
	async	exeBatch(nm: T_CMD, arg: string, fisish = (_exit_code: number)=> { /* empty */ }): Promise<void> {
		const inf = hTask2Inf[nm];
		return window.withProgress({
			location	: ProgressLocation.Notification,
			title		: inf.title,
			cancellable	: false,
		}, prg=> new Promise(donePrg=> {
			const oPkg = <T_PKG_JSON>readJsonSync(this.PATH_WS +'/package.json', {encoding: 'utf8'});
			const sNeedInst = inf.aNeedLib
			// .filter(nm=> ! oPkg.devDependencies[nm])
			.filter(nm=> ! oPkg.devDependencies[nm]).join(' ');

			const pathJs = this.PATH_WS +`/${this.FLD_SRC}/batch/${nm}.js`;
			copySync(this.ctx.extensionPath +`/dist/${nm}.js`, pathJs);

			const def = newTaskDef(PRE_TASK_TYPE +'Batch');
			let finished = false;
			const finish = (exit_code: number)=> {
				if (finished) return;

				finished = true;
				for (const d of aD) d.dispose();
				prg.report({message: l10n.t('Done'), increment: 100});
				if (! this.#disposed) fisish(exit_code);
				setTimeout(donePrg, 4000);
			};
			const isMine = (t: Task)=> t.definition.task === def.task;
			const aD = [
				tasks.onDidEndTaskProcess(e=> {
					// 途中で止めると exitCode は無い。成功とは扱わない
					if (isMine(e.execution.task)) finish(e.exitCode ?? 1);
				}),
				// プロセスが起動せずに終わると、上は来ない
				tasks.onDidEndTask(e=> {if (isMine(e.execution.task)) setTimeout(()=> finish(1), 1000)}),
			];

			tasks.executeTask(new Task(
				def,
				this.wsFld,
				inf.title,		// UIに表示
				'SKYNovel',		// source
				new ShellExecution(cnvPM(
					`${
						sNeedInst
						? `npm i -D ${sNeedInst} ${statBreak} `
						: ''
					}node ./${this.FLD_SRC}/batch/${nm}.js ${arg}`
				), {
					cwd	: this.PATH_WS,	// cd ではなく cwd で渡す（Windows の PowerShell は、空白入りパスの cd で失敗する）
					// 変換スクリプト（src/batch/）が使う訳
					env	: {SN_L10N: JSON.stringify({
						'Done'	: l10n.t('Done'),
						'The image size is unknown'	: l10n.t('The image size is unknown'),
						'Generation failed'	: l10n.t('Generation failed'),
						'The source image must be at least {0} x {0}. (width:{1} height:{2})'	: l10n.t('The source image must be at least {0} x {0}. (width:{1} height:{2})'),
					})},
				}),
			))
			.then(
				r=> this.hTaskExe.set('Batch', r),
				(e: unknown)=> {	// 起動に失敗すると完了イベントは来ない
					console.error('fn:PrjCmn.ts exeBatch() rj:%o', e);
					finish(1);
				},
			);
		}));
	}


	//MARK: 直列実行キュー追加
	addSeq(fnc: ()=> Promise<void>, uniq: string) {	// 追加は必ず同期で
// console.log(`fn:WatchFile2Batch.ts addSeq watchFile:${String(this.watchFile)}`);
		if (! this.watchFile) {
			this.#dropped = true;	// 終了後に突き合わせる
			return;
		}

		this.addOwnSeq(fnc, uniq);
	}
	/** 監視の届けでない処理の追加。監視を止めている間でも捨てない */
	addOwnSeq(fnc: ()=> Promise<void>, uniq: string) {
		// 末尾に追加 - push。実行中なら、その続きで処理される
		if (this.#aQSeq.push({uniq, fnc}) !== 1 || this.#running) return;
			// 空じゃなかったならすでに動いてる
			// const isEmpty = this.#aQ.length === 0;
			// this.#aQSeq.push(fnc);	// 末尾に追加 - push
			// if (! isEmpty) return;
		if (this.#tiLasyQ) clearTimeout(this.#tiLasyQ);	// 遅延
		this.#tiLasyQ = setTimeout(()=> {void this.doSeq()}, 100);
			// 実行する段でキューが空でも構わない
			// 遅延するのは、ファイル置き換えのときに onDidDelete -> onDidCreate イベントが発生するが、それより後に処理を開始したいので
	}
	#aQSeq: T_QSeq[] = [];
	#tiLasyQ: NodeJS.Timeout | undefined = undefined;

	/** 監視の届けを受けるか。直列キューの実行中と、止めている間は受けない */
	get watchFile() {return ! this.#running && this.#nMute === 0}
	#nMute		= 0;

	#onDropped	: ()=> void	= ()=> { /* empty */ };
	#running	= false;
	#dropped	= false;

	//MARK: 直列実行キュー実行
	async doSeq() {
		this.#running = true;

		let q: T_QSeq | undefined;
		// eslint-disable-next-line no-cond-assign
		while (q = this.#aQSeq.shift()) {
			const uniq = q.uniq;
			this.#aQSeq = this.#aQSeq.filter(v=> v.uniq !== uniq)
			// 一件の失敗で、残りと以後の監視を止めない
			try {await q.fnc()}
			catch (e) {console.error('fn:PrjCmn.ts doSeq() %s %o', uniq, e)}
		}

		this.#running = false;
		this.#flushDropped();
	}
	// 直列キューも監視停止も無い時に、その間に捨てた分を拾う
	#flushDropped() {
		if (! this.#dropped || ! this.watchFile) return;

		this.#dropped = false;
		if (! this.#disposed) this.#onDropped();
	}

	/**
	 * 変換に失敗して元素材を戻した時、古い出力を退避先へ退ける（並ぶと素材の指定が
	 * 重複する）。最後の正常な版かもしれないので消さない。作業ファイルと重ならない名前にする
	 */
	// 同じ名前の元素材が並んで失敗すると重なるので、一つずつ処理する
	#qRetire	: Promise<void>	= Promise.resolve();
	retireOutput(fpOut: FULL_PATH, fpBaseOut: string): Promise<void> {
		// 掴まれていて移せない時も、呼び出し元の後始末は続ける
		const p = this.#qRetire
		.then(()=> this.#retire(fpOut, fpBaseOut))
		.catch((e: unknown)=> {console.error('fn:PrjCmn.ts retireOutput %o', e)});
		this.#qRetire = p;
		return p;
	}
	async #retire(fpOut: FULL_PATH, fpBaseOut: string) {
		if (! existsSync(fpOut)) return;

		await move(fpOut, fpBaseOut +'.bak', {overwrite: true});
		const {pathCn, pp} = this.diff.path2cn(normFp(fpOut));
		if (! pathCn) return;

		await remove(pathCn);
		this.diff.del(pp);
		await this.diff.save();
	}

	/** ファイル監視を止めて処理する（自分の書き換えに反応しないように） */
	async muteWatch<T>(fnc: ()=> Promise<T>): Promise<T> {
		// 重なって呼ばれるので数える。先に終わった方が、後の分まで解除しないように
		++this.#nMute;
		try {return await fnc()}
		finally {--this.#nMute; this.#flushDropped()}
	}


	//MARK: デストラクタ
	#disposed	= false;
	dispose() {
		this.#disposed = true;
		for (const d of this.#ds) d.dispose();
		if (this.#tiLasyPathJson) clearTimeout(this.#tiLasyPathJson);
		if (this.#tiLasyQ) clearTimeout(this.#tiLasyQ);
	}

}
