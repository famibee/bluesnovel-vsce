/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2025-2026 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

import type {FULL_PATH} from '../CmnLib';
import {chkUpdate, getFn, normFp, treeProc} from '../CmnLib';
import type {PrjCmn} from '../PrjCmn';

import {basename} from 'node:path';
import {minimatch} from 'minimatch';
import {trace} from '../Trace';

import {FileType, RelativePattern, Uri, workspace} from 'vscode';
import {existsSync, remove, statSync} from 'fs-extra';


type T_WATCHRP2CREDELPROC = {
	pat		: string,
	crechg?	: (uri: Uri, cre: boolean)=> Promise<void>,
	del?	: (uri: Uri)=> Promise<boolean>,
}


export class WatchFile {
	//MARK: コンストラクタ
	constructor(protected readonly pc: PrjCmn) {}

	//MARK: 初期化
	// ⚠️ updPathJson / encIfNeeded は引数で受けない。`this.pc`（PrjCmn、
	// ワークスペースフォルダ＝プロジェクトごとに1個）が既に持っているので、
	// それを使う（src/docs/file-watch.md(A)。旧実装は static で後勝ちだった）
	initOnce() {
		// フォルダ追加・削除イベント検知。
		// ⚠️ `doc/prj/*` と、watchFld の `doc/prj/*/…` が **1階層だけ**なのは意図的。
		// frame など多段フォルダになるものもあるが、そこまで複雑な構造を一つの開発で
		// 同時には扱わない（htm をブラウザで開いて直している間、エンジン側は放置する）
		// という判断。その他のフォルダはエンジン自身の素材変更なので鋭敏に反応させる。
		// 「入れ子が拾えていない＝バグ」と誤認して直さないこと
		const ptnFld = 'doc/prj/*';
		const fwFld = workspace.createFileSystemWatcher(new RelativePattern(this.pc.wsFld, ptnFld));
		this.pc.push(
			fwFld,
			fwFld.onDidCreate(newUri=> this.pc.addSeq(()=> this.#seqDidCreate(newUri), `CRE ${ptnFld} ${newUri.path}`)),
			fwFld.onDidDelete(oldUri=> this.pc.addSeq(()=> this.#seqDidDelete(oldUri), `DEL ${ptnFld} ${oldUri.path}`)),
		);
	}
	// 変名は VSCode API・外部操作を問わず FS 監視の del+cre だけで拾える
	// （src/docs/file-watch.md(D)。エディタ主導の変名だけ `onDidRenameFiles` が
	// 追加で発火し二重処理になっていたため、2026-09-13 に購読自体を削除した）
	#aWatchRp2CreDelProc: T_WATCHRP2CREDELPROC[]	= [];

	async #seqDidCreate(newUri: Uri) {
// console.log(`fn:WatchFile.ts FLD/Create uri:${newUri.path}`);
		if (! statSync(newUri.fsPath).isDirectory()) return;

		// パターンマッチを考慮しつつ、擬似的に削除イベントを発生させる
		const nm = basename(newUri.fsPath) +'/';	// フォルダ名の「.」は拡張子ではない
		const aPp2 = (await workspace.fs.readDirectory(newUri))
		.filter(([, ty])=> ty === FileType.File)
		.map(([fp2pp, ])=> 'doc/prj/'+ nm + fp2pp);
		for (const w of this.#aWatchRp2CreDelProc) {
			const {pat} = w;
			if (! w.crechg || ! pat.startsWith('doc/prj/')) continue;

			for (const pp2 of aPp2) {
				const match = minimatch(pp2, pat);
// console.log(`fn:WatchFile.ts ++ match:${match} pattern:${pattern} pp2:${pp2}`);
				if (match) await w.crechg(Uri.file(this.pc.PATH_WS +'/'+ pp2), true);
			}
		}
		// 中身ごと移し入れたフォルダは、ファイル単位のイベントが来ない。
		// 上の購読はこのインスタンス（画像）の分だけなので、暗号化は全ファイルへ直接かける
		for (const pp2 of aPp2) {
			const fp = this.pc.PATH_WS +'/'+ pp2;
			if (existsSync(fp)) await this.pc.encIfNeeded(Uri.file(fp));
		}
		this.pc.lasyPathJson();
	}
	async #seqDidDelete(oldUri: Uri) {
// console.log(`fn:WatchFile.ts FLD/Delete uri:${oldUri.path}`);
		// if (! statSync(uri.path).isDirectory()) return;	// 無いのでエラーになる

		this.pc.ps.onDelDir();

		// パターンマッチを考慮しつつ、擬似的に削除イベントを発生させる
		const nm = basename(oldUri.fsPath).normalize('NFC') +'/';	// 記録のキーは NFC（Windows の NFD 名は実名のまま来る）
		const aPP2 = this.pc.diff.keysPP
		.filter(pp=> pp.startsWith(nm))
		.map(pp=> 'doc/prj/'+ pp);
		for (const w of this.#aWatchRp2CreDelProc) {
			const {pat} = w;
			if (! w.del || ! pat.startsWith('doc/prj/')) continue;

			for (const pp2 of aPP2) {
				const match = minimatch(pp2, pat);
// console.log(`fn:WatchFile.ts -- match:${match} pattern:${pattern} pp2:${pp2}`);
				if (! match) continue;

				trace('watch.del.fld', pat);	// 統合テストが数える（擬似削除イベントの発火）
				await w.del(Uri.file(this.pc.PATH_WS +'/'+ pp2));
			}
		}
		// フォルダごとの削除は、ファイル単位のイベントが来ない。上の購読は画像など
		// 一部の種類の分だけなので、js・音声など残りの暗号化版と記録もここで消す
		if (! existsSync(oldUri.fsPath)) {	// 同名で作り直されていたら触らない
			for (const pp of aPP2) {
				const fp = normFp(this.pc.PATH_WS +'/'+ pp);
				const {pathCn, pp: ppD} = this.pc.diff.path2cn(fp);
				if (pathCn) await remove(pathCn);
				this.pc.diff.del(ppD);
			}
			await this.pc.diff.save();
		}
		this.pc.lasyPathJson();
	}

	async init2th() {await this.pc.updPathJson()}


	//MARK: 監視で受けられなかった元素材の処理
	#sLeftSrc	= new Set<string>();	// 前回の処理で残った元素材
	/** 前回の残り以外に元素材があれば、直列キューで fnc を実行する */
	protected rescanSrc(ptn: string, fnc: ()=> Promise<void>) {
		const find = async ()=> (await workspace.findFiles(new RelativePattern(this.pc.wsFld, ptn)))
		.map(({fsPath})=> {
			const {mtimeMs, size} = statSync(fsPath);
			return `${fsPath}:${String(mtimeMs)}:${String(size)}`;
		});
		this.pc.addOwnSeq(async ()=> {
			const before = await find();
			if (before.every(k=> this.#sLeftSrc.has(k))) return;

			await fnc();
			// 失敗して戻した分で繰り返さないように覚える。処理中に置かれた分は含めない
			const sBefore = new Set(before);
			this.#sLeftSrc = new Set((await find()).filter(k=> sBefore.has(k)));
		}, `RESCAN ${ptn}`);
	}


	//MARK: フォルダ監視
	protected async watchFld(
		pat		: string,	// 生成物入力パス Grb パターン
		pathDest: string,	// 生成物出力パス Grb パターン
		init?	: (uri: Uri)=> Promise<void>,
		crechg?	: (uri: Uri, cre: boolean)=> Promise<void>,
		del?	: (uri: Uri)=> Promise<boolean>,
		updPathJson	= false,
	) {
		this.#aWatchRp2CreDelProc.push({pat, crechg, del});

		// ⚠️ **`doc/prj/*/` で始まるパターンには暗号化が自動で付く。**
		// さらに `init` を渡すと findFiles(pat) 全件に初回の暗号化を回す。
		// そのため監視パターンを「狭めて発火を減らす」最適化は
		// **該当拡張子の暗号化を黙って漏らす**。狭めないこと
		const encIfNeeded = pat.startsWith('doc/prj/*/')
			? async (uri: Uri)=> {
				// 最適化などで拡張子変更の場合あり、ファイル存在確認必須
				if (existsSync(uri.fsPath)) await this.pc.encIfNeeded(uri)
			}
			: async ()=> { /* empty */ };
		if (init) await Promise.allSettled((await workspace.findFiles(pat))
			.map(async uri=> {
				await init(uri);	// バッチ処理等なので並列処理しない
				return encIfNeeded(uri);
			})
		);
		const fw = workspace.createFileSystemWatcher(
			new RelativePattern(this.pc.wsFld, pat),
			! crechg,	// ignore なので無効にするときに true
			! crechg,
			! del,
		);
		this.pc.push(fw);
		if (crechg) this.pc.push(
			fw.onDidCreate(uri=> {
// console.log(`fn:WatchFile.ts watchFld CRE pat【${pat}】 uri:${uri.path}`);
				this.pc.addSeq(async ()=> {
// console.log('fn:WatchFile.ts watchFld CRE - START');
					await crechg(uri, true);
					await encIfNeeded(uri);
					this.pc.ps.pnlWVFolder.updateDelay(uri);
					if (updPathJson) this.pc.lasyPathJson();
					trace('watch.cre', pat);
// console.log('fn:WatchFile.ts watchFld CRE - END');
				}, `CRE ${pat} ${uri.path}`);
			}),
			fw.onDidChange(uri=> {
// console.log(`fn:WatchFile.ts watchFld CHG uri:${uri.path}`);
				this.pc.addSeq(async ()=> {
// console.log('fn:WatchFile.ts watchFld CHG = START');
					await this.#delDest(pathDest, uri);
					await crechg(uri, false);
					await encIfNeeded(uri);
					this.pc.ps.pnlWVFolder.updateDelay(uri);
					trace('watch.chg', pat);
// console.log('fn:WatchFile.ts watchFld CHG = END');
				}, `CHG ${pat} ${uri.path}`);
			}),
		);
		if (del) this.pc.push(fw.onDidDelete(uri=> {
// console.log(`fn:WatchFile.ts watchFld DEL pat【${pat}】 uri:${uri.path}`);
			this.pc.addSeq(async ()=> {
// console.log('fn:WatchFile.ts watchFld DEL --- START');
				// 最適化の元素材は、退避へ移したり、変換に失敗して戻したりする。削除の通知は
				// 遅れて届くことがあり、後始末すると出力や元素材まで消える
				const isSrc = this.#isPrjSrc(uri);
				if (! (isSrc && existsSync(uri.fsPath))) {	// いまもあるなら何もしない
					const moved = isSrc && existsSync(normFp(uri.fsPath).replace(this.pc.PATH_PRJ, this.pc.PATH_PRJ_BASE));
					if (! moved) await this.#delDest(pathDest, uri);
					if (moved || await del(uri)) {
						const {pathCn, pp} = this.pc.diff.path2cn(normFp(uri.fsPath));
						if (pathCn) await remove(pathCn);

						this.pc.diff.del(pp);
						await this.pc.diff.save();
					}
				}
				this.pc.ps.pnlWVFolder.updateDelay(uri);
				if (updPathJson) this.pc.lasyPathJson();
				trace('watch.del', pat);
// console.log('fn:WatchFile.ts watchFld DEL --- END');
			}, `DEL ${pat} ${uri.path}`);
		}));
	}

	/** prj にある、最適化の元素材か */
	#isPrjSrc(uri: Uri): boolean {
		const fp = normFp(uri.fsPath);
		return /\.(jpe?g|png|mp3|wav)$/.test(fp) && fp.startsWith(this.pc.PATH_PRJ);
	}

	//MARK: 暗号化対応ファイル新旧チェック
	protected chkUpdateByDiff(pathSrc: FULL_PATH, pathDest: FULL_PATH) {
		if (this.pc.isCryptoMode()) {
			const {pathCn} = this.pc.diff.path2cn(pathDest);
			if (! pathCn) return true;
			return chkUpdate(pathSrc, pathCn);
		}

		return chkUpdate(pathSrc, pathDest);
	}

	//MARK: 自分で消した生成物の、暗号化版と記録を消す
	// 退避素材の削除に連れて消すファイルは、監視が暗号化版まで後始末しない
	protected async delEnc(fp: FULL_PATH) {
		const {pathCn, pp} = this.pc.diff.path2cn(fp);
		if (! pathCn) return;

		await remove(pathCn);
		this.pc.diff.del(pp);
		await this.pc.diff.save();
	}

	//MARK: パターンマッチファイル削除・暗号化ファイルも削除
	async #delDest(ptDest: string, uri: Uri) {
		if (ptDest === '') return;

		const hn = getFn(uri.path);
		const aUri = await workspace.findFiles(ptDest.replaceAll('[FN]', hn));
		await Promise.allSettled(aUri.map(async uri2=> {
			// パターンにマッチするファイルを削除
			await remove(uri2.fsPath);

			// 暗号化ファイルも削除
			const {pathCn, pp} = this.pc.diff.path2cn(normFp(uri2.fsPath));
			if (pathCn) await remove(pathCn);
			this.pc.diff.del(pp);
		}));
		await this.pc.diff.save();
	}


	protected async delOldDiff(reg: RegExp) {
		if (! this.pc.isCryptoMode()) return;

		await this.pc.diff.filter(reg);
	}

	// delOldDiff(reg) で消した分を作り直す。消す側と同じ範囲（全階層）を対象にする
	protected async encByReg(reg: RegExp) {
		const aP: Promise<void>[] = [];
		treeProc(this.pc.PATH_PRJ, fp=> {
			if (reg.test(fp)) aP.push(this.pc.encIfNeeded(Uri.file(fp)));
		});
		await Promise.allSettled(aP);
	}

}
