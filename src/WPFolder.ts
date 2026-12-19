/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2025-2026 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

import {l10nHtml} from './WvL10n';
import {escHtml, foldProc, repWvUri, normFp, isUnderPath} from './CmnLib';
import {getNonce} from './ActivityBar';
import {SEARCH_PATH_ARG_EXT} from './ConfigBase';
import type {PrjCmn} from './PrjCmn';

import type {WebviewPanel} from 'vscode';
import {l10n, ViewColumn, Uri, window} from 'vscode';
import {readFile} from 'fs-extra';


export class WPFolder {
	#wp			: WebviewPanel | undefined	= undefined;
	#uriOpen	: Uri | null				= null;
	#uriWvPrj	: Uri | null				= null;

	readonly	#uriRes	: Uri;
				#htmSrc	: string;


	//MARK: コンストラクタ
	constructor(
		private readonly pc		: PrjCmn,
	) {
		const path_res = this.pc.ctx.extensionPath +'/views/';
		this.#uriRes = Uri.file(path_res);
		void readFile(path_res +'folder.htm', {encoding: 'utf8'})
		.then(t=> {this.#htmSrc = t
			.replace('<meta_autooff ', '<meta ')// ローカルデバッグしたいので
			.replaceAll('${nonce}', getNonce())
			.replace('.ts"></script>', '.js"></script>')
		});

		// プロジェクトが閉じるときにビューとタイマーも片付ける
		// （src/docs/multiroot.md リソースの解放2・5）
		this.pc.push({dispose: ()=> this.close()});
	}


	//MARK: ビューオープン
	open(uri: Uri) {
		// フォルダビュー
		const column = window.activeTextEditor?.viewColumn;
		const wp = this.#wp;
		if (wp) wp.reveal(column);
		else {
			const wp = this.#wp = window.createWebviewPanel('SKYNovel-folder', '', column ?? ViewColumn.One, {
				enableScripts		: true,
			//	retainContextWhenHidden: true,// 楽だがメモリオーバーヘッド高らしい
				localResourceRoots	: [
					this.#uriRes,
					Uri.file(this.pc.PATH_WS),
				],
			});
			const wv = wp.webview;
			this.pc.push(
				wp.onDidDispose(()=> {this.#wp = undefined}),	// 閉じられたとき

				wv.onDidReceiveMessage(({cmd, text}: {cmd: string, text: string})=> {switch (cmd) {
					// 画面は読み込みのたびに空なので、求められたら一覧を送る
					// （別タブから戻ると作り直される）
					case 'ready': if (this.#uriOpen) this.#update(this.#uriOpen); break;
					case 'info': window.showInformationMessage(text); break;
					case 'warn': window.showWarningMessage(text); break;
				}}),
			);

			wv.html = l10nHtml(repWvUri(this.#htmSrc, wv, this.#uriRes))
			.replace(/<!--SOL-->.+?<!--EOL-->/s, '');
				// https://regex101.com/r/8RaTsD/1
		}
		this.#uriOpen = uri;

		this.#update(uri);
	}
	//MARK: ビュー更新
	#update(uri: Uri) {
		const wp = this.#wp;
		if (! wp) return;	// 閉じられた

		const fp = normFp(uri.fsPath);
		const pp = this.pc.diff.fp2pp(fp);
		wp.title = l10n.t('{0} folder', pp);

		let htm = '';
		const wv = wp.webview;
		this.#uriWvPrj = wv.asWebviewUri(Uri.file(this.pc.PATH_PRJ));
		const pathWp = String(this.#uriWvPrj);	// 必ず String() で
		foldProc(fp, (vfp2, nm)=> {
			// foldProc() は既に正規化済み（'/' 区切り）の fp を返すので、
			// Uri.file() 往復での再正規化は不要（src/docs/build.md §3.10）
			const fp2 = vfp2;
			const pp2 = this.pc.diff.fp2pp(fp2);
			// nm（ファイル名）・pp2（相対パス）はプロジェクト内の実ファイル由来で、
			// 利用者が決めた文字列が含まれ得る。webview へ innerHTML で渡すので
			// エスケープ必須（CodeQL js/xss 対応）。pathWp は VSCode が生成する
			// webview URI なので対象外
			const nmEsc = escHtml(nm);
			const pp2Esc = escHtml(pp2);
			if (this.#REG_MOV.test(fp2)) {	// GrpよりMovを先に
				htm +=
`<div class="col pe-0">
	<div class="card text-bg-secondary">
		<video controls controlsList="nodownload" playsinline preload="metadata" class="w-100" src="${pathWp}${pp2Esc}" class="card-img-top"></video>
		<div class="card-body">
			<a href="${pathWp}${pp2Esc}" title="${l10n.t('Can be dragged to the editor')}" class="btn btn-primary" title="${l10n.t('Can be dragged to the editor')}">${nmEsc}</a>
		</div>
	</div>
</div>`;
				return;
			}

			if (this.#REG_GRP.test(pp2)) {
				htm +=
`<div class="col pe-0">
	<img loading="lazy" src="${pathWp}${pp2Esc}" title="${nmEsc}"/>
</div>`;
				return;
			}

			if (this.#REG_SND.test(pp2)) {
				htm +=
`<div class="col pe-0">
	<div class="card text-bg-secondary">
		<audio controls src="${pathWp}${pp2Esc}" class="card-img-top"></audio>
		<div class="card-body">
			<a href="${pathWp}${pp2Esc}" title="${l10n.t('Can be dragged to the editor')}" class="btn btn-primary" title="${l10n.t('Can be dragged to the editor')}">${nmEsc}</a>
		</div>
	</div>
</div>`;
				return;
			}

		}, ()=> { /* empty */ });
		wv.postMessage({cmd: 'refresh', o: {htm}});
	}
		readonly #REG_MOV = /\.(mp4|webm)$/;
		// (new RegExp('\')) の場合は、バックスラッシュは２つ必要
		readonly #REG_GRP = /\.(png|jpg|jpeg|svg|webp)$/;	// SP_GSM のうち静止画
		readonly #REG_SND = new RegExp(`\\.(${SEARCH_PATH_ARG_EXT.SOUND})$`);

	//MARK: ビュー遅延更新
	updateDelay(uriChg: Uri) {
		const uri = this.#uriOpen;
		if (! this.#wp || ! uri) return;
		const fp = normFp(uriChg.fsPath);
		const fpOF = normFp(uri.fsPath);
		if (! isUnderPath(fp, fpOF)) return;

		if (this.#tiDelay) clearTimeout(this.#tiDelay);	// 遅延
		this.#tiDelay = setTimeout(()=> {
			this.#tiDelay = undefined;
			this.#update(uri);
		}, 500);
	}
		#tiDelay: NodeJS.Timeout | undefined = undefined;


	//MARK: ？？？
	isOpend(path: string) {
		return this.#uriWvPrj && path.startsWith(this.#uriWvPrj.path);
	}

	//MARK: ビュークローズ
	close() {
		if (this.#tiDelay) clearTimeout(this.#tiDelay);
		this.#wp?.dispose();
		this.#wp = undefined;
		this.#uriOpen = null;
	}

}
