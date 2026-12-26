/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2019-2026 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

import type {T_TMPWIZ} from './types';
import {escRep, isPrjFldName, isRefSpec, isVerNum, parseJson, strPkgJson} from './CmnShare';
import {l10nHtml} from './WvL10n';
import {chkBun, isNewTmp, replaceRegsFile, repWvUri, type FULL_PATH, type T_PKG_JSON} from './CmnLib';
import {T_BOOT, traceMs} from './Trace';
import type {WorkSpaces} from './WorkSpaces';
import type {T_LocalSNVer} from './Project';
import type {T_CFG_RAW} from './ConfigBase';

import type {TreeDataProvider, ExtensionContext, WebviewPanel} from 'vscode';
import {CancellationError, l10n, TreeItem, window, commands, Uri, EventEmitter, ViewColumn, ProgressLocation, workspace, env, ConfigurationTarget, extensions} from 'vscode';
import {exec} from 'child_process';
import {tmpdir} from 'os';
import {copyFile, mkdirs, existsSync, move, outputJson, readFile, readJson, remove, writeFile} from 'fs-extra';
// eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/no-unsafe-assignment
const AdmZip = require('adm-zip');

// テンプレートの取得元。進捗表示でユーザーに見せる
const URL_TMP_ZIP = (nm: string)=> `https://github.com/famibee/${nm}/archive/main.zip`;

// 拡張機能自身の更新確認。【通知のみ】で、取得もインストールもしない
const REPO_EXT = 'famibee/bluesnovel-vsce';
const URL_EXT_LATEST = `https://api.github.com/repos/${REPO_EXT}/releases/latest`;
	// master の package.json ではなく Releases を見る。リリース手順では
	// 版を上げてコミットした後に Releases を作るので、master を見ると
	// 「まだダウンロードできない版」を告知してしまう
const URL_EXT_RELEASES = `https://github.com/${REPO_EXT}/releases`;
const URL_EXT_REPO = `https://github.com/${REPO_EXT}`;
const KEY_SKIP_EXT_VER = 'skynovel.notifiedExtVer';	// 同じ版で繰り返し通知しない
const CFG_CHK_EXT_VER = 'skynovel.chkExtUpdate';

// Marketplace 削除により、再公開は新しい extension name になった（src/docs/features.md §3.5）。
// 旧 ID は復活しないので、この2つは**別の拡張機能として共存できてしまう**
const ID_OLD_EXT = 'famibee2.skynovel2';

/**
 * 「4.31.1」を比較可能な数値に。`v` 接頭辞にも対応。
 * compare-versions は Windows10 で不具合が出たので手作り。
 *
 * ⚠️ **数字以外は落とす。** `v5.0.0-rc1` のような綴りだと `Number('0-rc1')` が
 * NaN になり、`NaN <= x` が false なので**全利用者に「新版あり」と誤通知**する。
 * Marketplace は `major.minor.patch` しか許さないので本来そうならないが、
 * タグの打ち間違い1回で起きるため、ここで吸収する
 */
function verNum(ver: string): number {
	const [a=0, b=0, c=0] = ver.replace(/^v/, '').split('.')
		.map(s=> Number(/^\d+/.exec(s)?.[0] ?? 0));
	return a *1_000_000 + b *1_000 + c;
}

export function getNonce() {
	let text = '';
	const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
	for (let i=0; i<32; ++i) {
		text += possible.charAt(Math.floor(Math.random() * possible.length));
	}
	return text;
}

let extPath = '';
export function oIcon(name: string) {return {
	light	: Uri.file(extPath +`/res/light/${name}.svg`),
	dark	: Uri.file(extPath +`/res/dark/${name}.svg`),
}}


type T_ENV_SRC = {
	nm		: string;
	icon	: string;
	label	: string;
}

type T_ENV = {
	ti		: TreeItem;
	ready	: boolean;
	icon	: string;	// 確認中の表示に戻す時に使う
}
type T_H_ENV = {
	EXT_VER			: T_ENV;
	NODE			: T_ENV;
	NPM				: T_ENV;
	BUN				: T_ENV;
	SN_ESM_VER		: T_ENV;
	SN_CJS_VER		: T_ENV;
	SN_BLUES_VER	: T_ENV;
	TEMP_ESM_VER	: T_ENV;
	TEMP_CJS_VER	: T_ENV;
	TEMP_BLUES_VER	: T_ENV;
}


export class ActivityBar implements TreeDataProvider<TreeItem> {
	//MARK: 処理冒頭
	static start(ctx: ExtensionContext) {
		extPath = ctx.extensionPath;

		ActivityBar.#hEnv = <T_H_ENV>Object.fromEntries(
			(<T_ENV_SRC[]>[
				{nm: 'EXT_VER',
					icon: 'plugin',			label: l10n.t('Extension')},
				{nm: 'NODE',
					icon: 'node-js-brands',	label: 'Node.js'},
				{nm: 'NPM',
					icon: 'npm-brands',		label: 'npm'},
				{nm: 'BUN',
					icon: 'npm-brands',		label: 'bun'},
				{nm: 'SN_ESM_VER',
					icon: 'skynovel',		label: '(web) SKYNovel esm'},
				{nm: 'TEMP_ESM_VER',
					icon: 'skynovel',		label: `(web) ${l10n.t('Template')} esm`},
				{nm: 'SN_CJS_VER',
					icon: 'skynovel',		label: '(web) SKYNovel'},
				{nm: 'TEMP_CJS_VER',
					icon: 'skynovel',		label: `(web) ${l10n.t('Template')}`},
				{nm: 'SN_BLUES_VER',
					icon: 'skynovel',		label: '(web) BlueSNovel'},
				{nm: 'TEMP_BLUES_VER',
					icon: 'skynovel',		label: `(web) ${l10n.t('Template')} blues`},
			])
			.map(({nm, icon, label})=> {
				const ti = new TreeItem(label);
				ti.iconPath = oIcon(icon);
				ti.contextValue = nm;
				return [nm, {ti, ready: false, icon}]
			})
		);

		this.#actBar = new ActivityBar(ctx);
	}
	static #actBar: ActivityBar;
	static stop() {this.#actBar.#dispose()}


	#workSps: WorkSpaces;
	static #hEnv: T_H_ENV;
	static getReady(nm: keyof T_H_ENV): boolean {return this.#hEnv[nm].ready}

	/** 統合テストから観測するための入口。WorkSpaces がまだ無ければ undefined */
	static getWsRootPathWs(): string[] | undefined {
		const ab = this.#actBar;
		// eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- start() 前は未初期化
		return ab ?ab.#workSps.getRootPathWs() :undefined;
	}


	//MARK: コンストラクタ
	private constructor(private readonly ctx: ExtensionContext) {
		import('./WorkSpaces')
		.then(async ({WorkSpaces})=> {
			ctx.subscriptions.push(this.#workSps = new WorkSpaces(ctx, this));
			this.#canTempWizard = true;

			// ツリーとコマンドの登録は、環境確認（#chkEnv）や LSP 起動
			// （#workSps.start）を待たずに済ませる。待つと npm の
			// 呼び出しが終わるまでアクティビティバーが空になり、コマンドも
			// 「見つかりません」になってしまう。各項目の表示は #chkEnv が
			// 項目ごとに onDidChangeTreeData を fire して埋めていく
			ctx.subscriptions.push(
				window.registerTreeDataProvider('skynovel-dev', this),
				commands.registerCommand('skynovel.TempWizard', ()=> this.#openTempWizard()),
				commands.registerCommand('skynovel.importAirNovel', ()=> import('./airnovel/Command').then(({importAirNovel})=> importAirNovel(ctx))),
				commands.registerCommand('skynovel.refreshEnv', ()=> this.#refreshEnv()),	// refreshボタン
				commands.registerCommand('skynovel.dlNode', ()=> this.#openEnvInfo()),
				commands.registerCommand('skynovel.openExtRepo', ()=> env.openExternal(Uri.parse(URL_EXT_REPO))),
				commands.registerCommand('skynovel.dlExtVsix', ()=> {
					if (ActivityBar.#urlExtVsixNew) void env.openExternal(Uri.parse(ActivityBar.#urlExtVsixNew));
				}),
			);
			// ここまでで利用者はツリーもコマンドも使える（§4.5 起動時間の実測）
			traceMs('起動.操作可能まで.ms', performance.now() - T_BOOT);

			// 環境確認は start() と並行に。start() は中で bun の有無を待つが、
			// これは chkBun() で結果を共有するので二重に exec しない
			const pEnv = this.#chkEnv();
			const pDoc = import('./TreeDPDoc')
				.then(({TreeDPDoc})=> ctx.subscriptions.push(
					window.registerTreeDataProvider('skynovel-doc', new TreeDPDoc(ctx)),
				));
			const pTb = import('./ToolBox')
				.then(({ToolBox})=> ctx.subscriptions.push(ToolBox.init(ctx)));
			// 拡張機能自身の更新確認（通知のみ）。通知はボタンを押すまで
			// 解決しないので、起動の待ち合わせには入れない
			void this.#chkLastExtVer();
			void this.#chkOldExt();

			await this.#workSps.start();
			await Promise.allSettled([pEnv, pDoc, pTb]);
			traceMs('起動.環境確認まで.ms', performance.now() - T_BOOT);
		})
		.catch((e: unknown)=> console.error('fn:ActivityBar.ts constructor %o', e))
	}

	#dispose() {this.#wpEnv?.dispose(); this.#wpTmp?.dispose()}

	/**
	 * npm を使う操作の前に呼ぶ。使えない時のボタンは灰色（package.json の
	 * `skynovel.noNpm`）なので、ここに来るのは主に起動直後などの確認中
	 */
	static chkNpm(): boolean {
		if (this.getReady('NPM')) return true;

		void window.showInformationMessage(l10n.t('Node.js / npm is being checked or is unavailable. It is needed to run and build. See the Development Environment section.'));
		return false;
	}
	/** node / npm が使えないと分かっている（再確認中は直前の結果のまま） */
	static get isNoNpm() {return this.#noNpm}
	static #noNpm = false;
	/**
	 * 変換スクリプト（`node` で実行）の前に呼ぶ。確認中なら結果を待つ。
	 * 使えなければ知らせて false。素材を退避してから失敗しないよう、始める前に調べる
	 */
	static async chkNpmForBatch(byUser = false): Promise<boolean> {
		await this.#pNpmJudge;
		if (this.getReady('NPM')) {this.#toldNoNpm = false; return true}

		// ファイルを置くたびに呼ばれるので、自動の時は一度だけ。操作した時は毎回
		if (byUser || ! this.#toldNoNpm) {
			this.#toldNoNpm = true;
			void window.showWarningMessage(l10n.t('Node.js / npm is needed to convert images. The images are left as they are. See the Development Environment section.'));
		}
		return false;
	}
	static #toldNoNpm = false;
	/** npm が使える状態になったら解決する。bun の有無の判定も済ませる */
	static async whenNpmOk() {
		do {
			while (! this.getReady('NPM')) await new Promise<void>(re=> this.#aReNpmOk.push(re));
			await chkBun();	// 調べ直し中なら、その結果を待つ
		} while (! this.getReady('NPM'));	// 待つ間に再確認が始まっていたら待ち直す
	}
	static #aReNpmOk	: (()=> void)[]	= [];
	/** 必要な版は package.json の engines.node（`>=24.19` の形）だけに書く */
	get #verNodeReq() {
		return (<{engines: {node: string}}>this.ctx.extension.packageJSON)
			.engines.node.replace(/^\D+/, '');
	}
	#genChkEnv		= 0;
	// node / npm の判定が出るまで待つための Promise。追い越された確認は解決せず、
	// 最新の確認が解決する
	static #npmJudged	= false;
	static #reNpmJudge	: ()=> void = ()=> { /* empty */ };
	static #pNpmJudge	= new Promise<void>(re=> {this.#reNpmJudge = re});

	//MARK: 環境確認
	// ここでは「検出」のみ行う。ユーザー環境へのインストールはしない
	// 起動時の確認中にも更新ボタンで呼ばれる。後から始めた確認を正とし、
	// 追い越された確認は結果を書き込まず undefined を返す
	async #chkEnv(again = false): Promise<boolean | undefined> {
		const gen = ++this.#genChkEnv;
		const isOld = ()=> gen !== this.#genChkEnv;
		if (ActivityBar.#npmJudged) {
			ActivityBar.#npmJudged = false;
			ActivityBar.#pNpmJudge = new Promise<void>(re=> {ActivityBar.#reNpmJudge = re});
		}
		const tiNode = ActivityBar.#hEnv.NODE.ti;
		const tiNpm = ActivityBar.#hEnv.NPM.ti;
		const tiBun = ActivityBar.#hEnv.BUN.ti;
		// 再確認（refresh ボタン）で前回の error / warn アイコンが残らないよう戻す
		for (const nm of <const>['NODE', 'NPM', 'BUN']) {
			const e = ActivityBar.#hEnv[nm];
			e.ready = false;
			e.ti.description = l10n.t('-- Checking…');
			e.ti.iconPath = oIcon(e.icon);
			this.#onDidChangeTreeData.fire(e.ti);
		}

		const verNodeReq = this.#verNodeReq;

		// npm の判定は node の判定結果を使う
		const pNode = new Promise<void>(re=> exec('node -v', (e, stdout)=> {
			if (isOld()) {re(); return}

			if (e) {
				tiNode.description = l10n.t('-- Not found (needed to run and build)');
				tiNode.iconPath = oIcon('warn');
				this.#onDidChangeTreeData.fire(tiNode);
				re();
				return;
			}

			const vNode = stdout.trim().replace(/^v/, '');
				// compare-versions だと windows10 で不具合になるので手作りに
			if (verNum(vNode) < verNum(verNodeReq)) {
				tiNode.description = l10n.t('-- {0} ({1} or later required)', vNode, verNodeReq);
				tiNode.iconPath = oIcon('warn');
				this.#onDidChangeTreeData.fire(tiNode);
				re();
				return;
			}
			ActivityBar.#hEnv.NODE.ready = true;
			tiNode.description = `-- ${vNode}`;
			tiNode.iconPath = oIcon('node-js-brands');
			this.#onDidChangeTreeData.fire(tiNode);
			re();
		}));

		await Promise.allSettled([
			pNode,
			new Promise<void>(re=> exec('npm -v', (e, stdout)=> void pNode.then(()=> {
				if (isOld()) {re(); return}

				// NPM.ready がタスク実行の可否になるので、node が使えなければ立てない
				if (! ActivityBar.#hEnv.NODE.ready) {
					tiNpm.description = l10n.t('-- (skipped)');
					tiNpm.iconPath = oIcon('warn');
				}
				else if (e) {
					tiNpm.description = l10n.t('-- Not found (needed to run and build)');
					tiNpm.iconPath = oIcon('warn');
				}
				else {
					ActivityBar.#hEnv.NPM.ready = true;
					tiNpm.description = `-- ${stdout.trimEnd()}`;
					tiNpm.iconPath = oIcon('npm-brands');
				}
				this.#onDidChangeTreeData.fire(tiNpm);
				// 灰色表示。ボタンは package.json の menus、行は WorkSpaces.getTreeItem
				ActivityBar.#noNpm = ! ActivityBar.#hEnv.NPM.ready;
				void commands.executeCommand('setContext', 'skynovel.noNpm', ActivityBar.#noNpm);
				this.#workSps.redraw();
				if (! ActivityBar.#noNpm) for (const re of ActivityBar.#aReNpmOk.splice(0)) re();
				ActivityBar.#npmJudged = true;
				ActivityBar.#reNpmJudge();
				re();
			}))),
			// bun の有無は WorkSpaces.start() も待つので、結果を共有して二重に
			// exec しない（again=true で再確認）
			chkBun(again).then(({ok, ver})=> {
				if (isOld()) return;

				if (! ok) {
					tiBun.description = l10n.t('-- Not found (npm will be used)');
					tiBun.iconPath = oIcon('warn');
					this.#onDidChangeTreeData.fire(tiBun);
					return;
				}
				ActivityBar.#hEnv.BUN.ready = true;
				tiBun.description = l10n.t('-- {0} (preferred)', ver);
				tiBun.iconPath = oIcon('npm-brands');
				this.#onDidChangeTreeData.fire(tiBun);
			}),
		]);
		return isOld() ?undefined :ActivityBar.#hEnv.NPM.ready;
	}


	// 再確認ボタンを押した時に、調べ直したいもの（ffmpeg など）が登録する
	static readonly #aOnRefresh	= new Set<()=> void>();
	static onDidRefresh(fnc: ()=> void): {dispose(): void} {
		this.#aOnRefresh.add(fnc);
		return {dispose: ()=> {this.#aOnRefresh.delete(fnc)}};
	}
	// refreshEnvボタン
	async #refreshEnv() {
		for (const fnc of ActivityBar.#aOnRefresh) fnc();
		const ok = await this.#chkEnv(true);	// 再確認なので bun も調べ直す
		if (ok === undefined) return;	// 後から押された確認に任せる

		if (ok) await this.chkLastSNVer(this.#workSps.aLocalSNVer);
		else this.#openEnvInfo();
	}
	readonly #onDidChangeTreeData = new EventEmitter<TreeItem | undefined>;
	readonly onDidChangeTreeData = this.#onDidChangeTreeData.event;

	readonly getTreeItem = (t: TreeItem)=> t;

	// 起動時？ と refreshボタンで呼ばれる
	getChildren(t?: TreeItem): TreeItem[] {
		if (! t) return Object.values(ActivityBar.#hEnv).map(v=> v.ti);

		const ret: TreeItem[] = [];
		if (t.label === 'Node.js') ActivityBar.#hEnv.NODE.ti.iconPath = oIcon(ActivityBar.#hEnv.NODE.ready ?'node-js-brands' :'warn');
		return ret;
	}

	//MARK: 旧版の同居検出
	/**
	 * 旧版（`famibee2.skynovel2`）が入ったままなら警告する。
	 *
	 * Marketplace から削除された拡張機能の ID は復活しないため、再公開は
	 * **新しい extension name** になった（src/docs/features.md §3.5）。結果、旧版と新版は
	 * VSCode から見て別の拡張機能で、**両方インストールできてしまう**。
	 * どちらも同じコマンド ID・ビュー ID を登録するので衝突する。
	 *
	 * 移行案内に書くだけでは読まれないので、実際に同居していたら知らせる。
	 * **記録して黙らせることはしない**（衝突は続いているのだから、
	 * 解消されるまで毎回出てよい）。
	 *
	 * ⚠️ **アンインストールはこちらから行わない。** 拡張機能の導入・削除を
	 * 自動で行わないのがこのプロジェクトの方針（src/docs/build.md §5）。
	 * 拡張機能ビューを開くところまでで、押すのは利用者。
	 *
	 * 手順そのものは **GitHub Releases のリリースノートが担う**（専用ページは作らない）。
	 * この警告を見た人がまさに手順を知りたい相手なので、そこへの導線も出す
	 */
	async #chkOldExt() {
		if (! extensions.getExtension(ID_OLD_EXT)) return;

		const OPEN = l10n.t('Open Extensions view');
		const DOC = l10n.t('View migration steps');
		const a = await window.showWarningMessage(
			l10n.t('The old extension ({0}) is still installed. Commands and views conflict and cause malfunctions, so please uninstall the old version.', ID_OLD_EXT),
			OPEN, DOC,
		);
		if (a === OPEN) await commands.executeCommand(
			'workbench.extensions.search', '@installed skynovel',
		);
		else if (a === DOC) await env.openExternal(Uri.parse(URL_EXT_RELEASES));
	}

	//MARK: 拡張機能自身の更新確認
	/**
	 * 拡張機能の新版が出ていたら通知する。**通知のみで、取得もインストールもしない**
	 * （README・src/docs/build.md §5 の方針）。vsix の直接 DL リンクをボタンに出すが、
	 * 開くのはブラウザでのダウンロードで、拡張機能自身がファイルを取得するわけではない。
	 * Marketplace 配布が止まっている間、vsix で入れた拡張機能は VSCode が
	 * 自動更新しないため、これが唯一の告知手段になる。
	 *
	 * 同じ結果を【開発環境】ツリーの先頭（`EXT_VER`）にも出す。通知は見逃せば
	 * 消えるが、ツリーは次に開いた時も見える
	 */
	static #urlExtVsixNew: string | undefined;
	async #chkLastExtVer() {
		const tiExt = ActivityBar.#hEnv.EXT_VER.ti;
		const verNow = (<T_PKG_JSON>this.ctx.extension.packageJSON).version;
		tiExt.description = l10n.t('-- v{0} checking…', verNow);
		this.#onDidChangeTreeData.fire(tiExt);

		if (! workspace.getConfiguration().get<boolean>(CFG_CHK_EXT_VER, true)) {
			tiExt.description = l10n.t('-- v{0} (update check off)', verNow);
			this.#onDidChangeTreeData.fire(tiExt);
			return;
		}

		try {
			const res = await fetch(URL_EXT_LATEST, {
				headers: {accept: 'application/vnd.github+json'},
			});
			if (! res.ok) {	// レート制限（未認証は60回/時）等。黙って諦める
				tiExt.description = l10n.t('-- v{0} (check failed)', verNow);
				this.#onDidChangeTreeData.fire(tiExt);
				return;
			}

			const {tag_name, assets} = <{tag_name?: string; assets?: {name: string; browser_download_url: string}[]}>await res.json();
			if (! tag_name) {
				tiExt.description = l10n.t('-- v{0} (check failed)', verNow);
				this.#onDidChangeTreeData.fire(tiExt);
				return;
			}

			const verNew = tag_name.replace(/^v/, '');
			if (verNum(verNew) <= verNum(verNow)) {
				tiExt.description = l10n.t('-- v{0} (latest)', verNow);
				this.#onDidChangeTreeData.fire(tiExt);
				return;
			}

			// GitHub Releases の Assets から vsix 本体の直接 URL を探す。
			// リリースページ経由（スクロールして Assets を探してクリック）より1手少ない
			const urlVsix = assets?.find(({name})=> name.endsWith('.vsix'))?.browser_download_url;
			ActivityBar.#urlExtVsixNew = urlVsix;

			tiExt.description = l10n.t('-- v{0} → v{1} available', verNow, verNew);
			if (urlVsix) tiExt.contextValue = 'extNewVer';	// view/item/context の inline ボタン表示に使う
			this.#onDidChangeTreeData.fire(tiExt);

			// 一度応答した版は繰り返し知らせない
			if (this.ctx.globalState.get<string>(KEY_SKIP_EXT_VER) === verNew) return;

			const DL = l10n.t('Download vsix');
			const OPEN = l10n.t('View release notes');
			const STOP = l10n.t('Don\'t notify again');
			const a = await window.showInformationMessage(
				l10n.t('A new version v{0} of the SKYNovel extension is available (you have v{1}). It will not update automatically because the Marketplace is unavailable.', verNew, verNow),
				...urlVsix ? [DL, OPEN, STOP] : [OPEN, STOP],
			);
			// ボタンを押さずに閉じた場合は記録しない。見逃した人に次回も知らせる
			// （これが唯一の告知手段なので）。うるさい場合は STOP で止められる
			if (! a) return;
			await this.ctx.globalState.update(KEY_SKIP_EXT_VER, verNew);

			if (a === DL && urlVsix) await env.openExternal(Uri.parse(urlVsix));
			else if (a === OPEN) await env.openExternal(Uri.parse(URL_EXT_RELEASES));
			else await workspace.getConfiguration()
				.update(CFG_CHK_EXT_VER, false, ConfigurationTarget.Global);
		}
		catch (e: unknown) {
			console.error('fn:ActivityBar.ts #chkLastExtVer %o', e);
			tiExt.description = l10n.t('-- v{0} (check failed)', verNow);
			this.#onDidChangeTreeData.fire(tiExt);
		}
	}

	//MARK: ネットの更新確認
	async chkLastSNVer(aLocalSNVer: T_LocalSNVer[]) {
		let newVerEsmSN = '';
		let newVerCjsSN = '';
		let newVerBluesSN = '';
		let newVerEsmTemp = '';
		let newVerCjsTemp = '';
		let newVerBluesTemp = '';
		await Promise.allSettled([
			fetch('https://raw.githubusercontent.com/famibee/skynovel_esm/main/package.json')
			.then(async res=> {
				const json = <{version: string}>await res.json();
				if (! ('version' in json)) throw l10n.t('The package.json on the web is invalid (esm)');
				newVerEsmSN = json.version;
				const tiSV = ActivityBar.#hEnv.SN_ESM_VER.ti;
				tiSV.description = '-- ' + newVerEsmSN;
				ActivityBar.#actBar.#onDidChangeTreeData.fire(tiSV);
			})
			.catch((e: unknown)=> console.error('fn:ActivityBar.ts esm %o', e))
			,
			fetch('https://raw.githubusercontent.com/famibee/tmp_esm_uc/main/CHANGELOG.md')
			.then(async res=> {
				const txt = await res.text();
				newVerEsmTemp = /\n## v(.+)\s/.exec(txt)?.[1] ?? '';
				const tiSV = ActivityBar.#hEnv.TEMP_ESM_VER.ti;
				tiSV.description = '-- ' + newVerEsmTemp;
				ActivityBar.#actBar.#onDidChangeTreeData.fire(tiSV);
			}),

			fetch('https://raw.githubusercontent.com/famibee/SKYNovel/master/package.json')
			.then(async res=> {
				const json = <{version: string}>await res.json();
				if (! ('version' in json)) throw l10n.t('The package.json on the web is invalid (cjs)');
				newVerCjsSN = json.version;
				const tiSV = ActivityBar.#hEnv.SN_CJS_VER.ti;
				tiSV.description = '-- ' + newVerCjsSN;
				ActivityBar.#actBar.#onDidChangeTreeData.fire(tiSV);
			})
			.catch((e: unknown)=> console.error('fn:ActivityBar.ts cjs %o', e))
			,
			fetch('https://raw.githubusercontent.com/famibee/tmp_cjs_uc/main/CHANGELOG.md')
			.then(async res=> {
				const txt = await res.text();
				newVerCjsTemp = /\n## v(.+)\s/.exec(txt)?.[1] ?? '';
				const tiSV = ActivityBar.#hEnv.TEMP_CJS_VER.ti;
				tiSV.description = '-- ' + newVerCjsTemp;
				ActivityBar.#actBar.#onDidChangeTreeData.fire(tiSV);
			}),

			fetch('https://raw.githubusercontent.com/famibee/bluesnovel/main/package.json')
			.then(async res=> {
				const json = <{version: string}>await res.json();
				if (! ('version' in json)) throw l10n.t('The package.json on the web is invalid (blues)');
				newVerBluesSN = json.version;
				const tiSV = ActivityBar.#hEnv.SN_BLUES_VER.ti;
				tiSV.description = '-- ' + newVerBluesSN;
				ActivityBar.#actBar.#onDidChangeTreeData.fire(tiSV);
			})
			.catch((e: unknown)=> console.error('fn:ActivityBar.ts blues %o', e))
			,
			fetch('https://raw.githubusercontent.com/famibee/tmp_blues/main/CHANGELOG.md')
			.then(async res=> {
				const txt = await res.text();
				newVerBluesTemp = /\n## v(.+)\s/.exec(txt)?.[1] ?? '';
				const tiSV = ActivityBar.#hEnv.TEMP_BLUES_VER.ti;
				tiSV.description = '-- ' + newVerBluesTemp;
				ActivityBar.#actBar.#onDidChangeTreeData.fire(tiSV);
			}),
		]);

		// node / npm が使えない時は【ベース更新】が押せないので、案内しない
		await ActivityBar.#pNpmJudge;
		if (ActivityBar.#noNpm) return;

		for (const o of aLocalSNVer) {
			const newVerSN = o.is_blues ?newVerBluesSN :o.is_new_tmp ?newVerEsmSN :newVerCjsSN;
			const newVerTemp = o.is_blues ?newVerBluesTemp :o.is_new_tmp ?newVerEsmTemp :newVerCjsTemp;

			// 最新版が空なのは取得失敗。比べない
			if (o.ver_temp && newVerTemp && newVerTemp !== o.ver_temp) {
				window.showInformationMessage(l10n.t('[{0}] An update is available. Press the "Update base" button (template {1}->{2})', o.nm, o.ver_temp, newVerTemp));
				continue;	// 通知はプロジェクトごとに一つ
			}
			// 版番号でない指定（相対パス・link:・latest・範囲など）は比べない
			if (! isVerNum(o.ver_sn)) continue;

			if (newVerSN && newVerSN !== o.ver_sn) window.showInformationMessage(l10n.t('[{0}] An update is available. Press the "Update base" button (engine {1}->{2})', o.nm, o.ver_sn, newVerSN));
		}
	}

	//MARK: 環境確認パネル
	#wpEnv	: WebviewPanel | null = null;
	#wpTmp	: WebviewPanel | null = null;
	#openEnvInfo() {
		const column = window.activeTextEditor?.viewColumn;
		if (this.#wpEnv) {this.#wpEnv.reveal(column); return;}

		const path_doc = this.ctx.extensionPath +'/views';
		const uf_path_doc = Uri.file(path_doc);
		this.#wpEnv = window.createWebviewPanel('SKYNovel-envinfo', l10n.t('Prepare development environment'), column ?? ViewColumn.One, {
			enableScripts: false,
			localResourceRoots: [uf_path_doc],
		});
		this.#wpEnv.onDidDispose(()=> {this.#wpEnv = null});	// 閉じられたとき

		readFile(path_doc +'/envinfo.htm', 'utf-8', (e, inp)=> {
			if (e) throw e;
			if (! this.#wpEnv) return;

			const wv = this.#wpEnv.webview;
			this.#wpEnv.webview.html = l10nHtml(repWvUri(inp, wv, uf_path_doc));
		});
	}

	//MARK: テンプレ選択パネル
	#openTempWizard() {
		const column = window.activeTextEditor?.viewColumn;
		if (this.#wpTmp) {this.#wpTmp.reveal(column); return;}

		const path_doc = this.ctx.extensionPath +'/views';
		const uf_path_doc = Uri.file(path_doc);
		const wp = this.#wpTmp = window.createWebviewPanel('SKYNovel-tmpwiz', l10n.t('Start from a template'), column ?? ViewColumn.One, {
			enableScripts: true,
			localResourceRoots: [uf_path_doc],
		});
		wp.onDidDispose(()=> {this.#wpTmp = null});	// 閉じられたとき

		wp.webview.onDidReceiveMessage((m: T_TMPWIZ)=> {
//console.log(`fn:ActivityBar.ts line:198 common m:%o`, m);
			switch (m.cmd) {
			case 'get':		wp.webview.postMessage({cmd: 'res', o: {save_ns: this.#save_ns}});	break;
			case 'info':	window.showInformationMessage(m.text); break;

			case 'input':
				if (m.id !== 'save_ns') break;

				// プロジェクトフォルダ名（半角英数記号）を指定
				this.#save_ns = m.val;
//console.log(`fn:ActivityBar.ts #openTempWizard id:${m.id} v:${m.val} chk:${this.#chkSave_ns()}`);
				wp.webview.postMessage({cmd: 'vld', o: {
					id		: 'save_ns',
					valid	: this.#chkSave_ns(),
				}});
				break;

			case 'tmp_cjs_hatsune':
			case 'tmp_cjs_uc':
			case 'tmp_cjs_sample':
			case 'tmp_esm_uc':
				if (! this.#chkSave_ns()) break;
				if (! this.#canTempWizard) {
					window.showInformationMessage(l10n.t('The extension is starting up. Please wait a moment.'));
					break;
				}

				// プロジェクトフォルダを置くパスを選んでもらう
				window.showOpenDialog({
					title	: l10n.t('Choose where to put the project folder'),
					canSelectMany	: false,
					openLabel		: l10n.t('Select folder'),
					canSelectFiles	: false,
					canSelectFolders: true,
				})
				.then(fileUri=> {
					const path_dl = fileUri?.[0]?.fsPath;
					if (! path_dl) return;	// キャンセル

					// 既存のフォルダがある際はエラー中断で検討させる
					const fnTo = path_dl +'/'+ this.#save_ns;
					if (existsSync(fnTo)) {
						window.showErrorMessage(l10n.t('The folder {0} already exists', this.#save_ns), {detail: l10n.t('Change the folder name, or delete the existing folder.'), modal: true});
						return;
					}

					// テンプレートからプロジェクト作成
					this.#crePrjFromTmp(m.cmd, fnTo);
				});
				break;
			}
		}, false);

		readFile(path_doc +'/tmpwiz.htm', 'utf-8', (e, inp)=> {
			if (e) throw e;
			if (! this.#wpTmp) return;

			const wv = this.#wpTmp.webview;
			this.#wpTmp.webview.html = l10nHtml(repWvUri(inp, wv, uf_path_doc));
		});
	}
		#canTempWizard	= false;
	//MARK: テンプレから作成
	readonly	#crePrjFromTmp = (nm: string, fnTo: string)=> window.withProgress({
		location	: ProgressLocation.Notification,
		title		: l10n.t('Create project from template'),
		cancellable	: true,
	}, async (prg, tknCancel)=> {
		const td = tmpdir() +`/${nm}/`;
		await remove(td);
		await mkdirs(td);
		const pathZip = td +`${nm}.zip`;
		await remove(pathZip);
		const ac = new AbortController;
		let fncAbort = ()=> ac.abort();
		tknCancel.onCancellationRequested(()=> fncAbort());

		return new Promise<void>(re=> {
			// == zipダウンロード＆解凍
			const url = URL_TMP_ZIP(nm);
			prg.report({increment: 10, message: l10n.t('Downloading {0}', url),});	// 取得元を明示
			const {signal} = ac;
			fetch(url, {signal})
			.then(async res=> {
				fncAbort = ()=> { /* empty */ };
				prg.report({increment: 40, message: l10n.t('Creating ZIP'),});
				if (tknCancel.isCancellationRequested) throw new CancellationError;
				if (! res.ok) throw new Error(l10n.t('Cannot fetch the template {0} {1}', String(res.status), url));

				const ab = await res.arrayBuffer();
				await writeFile(pathZip, Buffer.from(ab));
				prg.report({increment: 10, message: l10n.t('Extracting ZIP'),});
				// eslint-disable-next-line @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access
				new AdmZip(pathZip).extractAllTo(td, true);	// overwrite
				// eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
				if (tknCancel.isCancellationRequested) throw new CancellationError;

				// == ファイル調整
				prg.report({increment: 10, message: l10n.t('Adjusting files'),});

				// prj.json の置換
				const pathUnZip = td +`${nm}-main/`;
				const fnPrjJs = pathUnZip +'doc/prj/prj.json';
				const oPrj = <T_CFG_RAW>await readJson(fnPrjJs, {encoding: 'utf8'});
				oPrj.save_ns = this.#save_ns;
				oPrj.debuger_token = '';
				await outputJson(fnPrjJs, oPrj, {spaces: '\t'});

				// package.json の置換
				const fnPkgJs = <FULL_PATH>(pathUnZip +'package.json');
				replaceRegsFile(fnPkgJs, [
					[
						/("name"\s*:\s*").*(")/,
						`$1${escRep(this.#save_ns)}$2`,
					],
					[
						/("(?:appBundleId|appId)"\s*:\s*").*(")/g,
						`$1com.fc2.blog.famibee.skynovel.${escRep(this.#save_ns)}$2`,
					],
					[
						/("artifactName"\s*:\s*").*(")/,
						'$1${name}-${version}-${arch}.${ext}$2',
					],
				], false);

				// フォルダ名変更と移動
				await move(pathUnZip, fnTo);

				prg.report({increment: 30, message: l10n.t('Done. Opening the folder'),});
				setTimeout(()=> {
					if (tknCancel.isCancellationRequested) {
						void window.showInformationMessage(l10n.t('Cancelled (the folder has already been created: {0})', fnTo));
						re();
						return;
					}

					// フォルダをワークスペースで開く
					commands.executeCommand('vscode.openFolder', Uri.file(fnTo), false);
					re();
				}, 4000);
			})
			.catch(async (e: unknown)=> {
				// td配下の後始末は、書き込み中の処理が完全に終わってから一箇所でだけ行う
				// （キャンセル直後に割り込ませると、書き込み・展開中のtdと競合してADM-ZIPが
				// 破損zip扱いで Invalid filename を出す）
				await remove(td).catch((e2: unknown)=> console.error('remove %o', e2));	// 失敗しても必ず決着させる
				if (tknCancel.isCancellationRequested) {
					window.showInformationMessage(l10n.t('Cancelled'));
					re();	// 進捗表示を終える
					return;
				}
				window.showErrorMessage(l10n.t('Error: {0}', String(e)));
				re();
			});
		});
	});
	#save_ns	= '';
	#chkSave_ns = ()=> isPrjFldName(this.#save_ns);


	//MARK: テンプレから更新
	readonly updPrjFromTmp = (fnTo: string)=> window.withProgress({
		location	: ProgressLocation.Notification,
		title		: l10n.t('Update project from template'),
		cancellable	: true,
	}, async (prg, tknCancel)=> {
		if (! existsSync(fnTo + '/CHANGELOG.md')) return Promise.reject(new Error(l10n.t('CHANGELOG.md not found')));

		const sOldPkg = await readFile(fnTo +'/package.json', 'utf8');
		const oOldPkgJS = <T_PKG_JSON & {repository: {url: string}}>parseJson(sOldPkg, fnTo +'/package.json');
		const nm: string = /git@github\.com:famibee\/(\w+)\./.exec(oOldPkgJS.repository.url)?.[1] ?? '';

		const td = tmpdir() +'/SKYNovel/';
		await remove(td);
		await mkdirs(td);
		const pathZip = td +`${nm}.zip`;
		const ac = new AbortController;
		let fncAbort = ()=> ac.abort();
		tknCancel.onCancellationRequested(()=> fncAbort());

		return new Promise<void>((re, rj)=> {
			// == zipダウンロード＆解凍
			const url = URL_TMP_ZIP(nm);
			prg.report({increment: 10, message: l10n.t('Downloading {0}', url),});	// 取得元を明示
			const {signal} = ac;
			fetch(url, {signal})
			.then(async res=> {
				fncAbort = ()=> { /* empty */ };
				prg.report({increment: 40, message: l10n.t('Creating ZIP'),});
				if (tknCancel.isCancellationRequested) throw new CancellationError;
				if (! res.ok) throw new Error(l10n.t('Cannot fetch the template {0} {1}', String(res.status), url));

				const ab = await res.arrayBuffer();
				await writeFile(pathZip, Buffer.from(ab));
				prg.report({increment: 10, message: l10n.t('Extracting ZIP'),});
				// eslint-disable-next-line @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access
				new AdmZip(pathZip).extractAllTo(td, true);	// overwrite
				// eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
				if (tknCancel.isCancellationRequested) throw new CancellationError;

				// == ファイル調整
				prg.report({increment: 10, message: l10n.t('Adjusting files'),});

				const pathUnZip = td +`${nm}-main/`;
				const copy = async (fn: string, chkExists = false)=> {
					if (chkExists && ! existsSync(fnTo +'/'+ fn)) return (()=> { /* empty */ })();
					return copyFile(pathUnZip + fn, fnTo +'/'+ fn)
				};
				// build/		// しばしノータッチ

				const is_new_tmp = isNewTmp(pathUnZip);
				const fld_src = is_new_tmp ?'src' :'core';
				await Promise.allSettled([
					copy(`${fld_src}/plugin/humane/index.js`, true),
					// src/app4webpack.js	やや難
					copy(`${fld_src}/wds.config.js`),
					// src/web4webpack.js	やや難
					copy(`${fld_src}/webpack.config.js`),
					// vite-plugin-electron移行（新テンプレのみ）のビルド設定。
					// package.json の scripts はここで参照するファイル名に更新されるが、
					// このファイル自体は別途コピーしないと存在しないままになる
					...is_new_tmp ?[copy('vite.electron.config.ts')] :[],

					// doc/prj/		// しばしノータッチ

					copy('CHANGELOG.md'),
				]);

				// package.json
				const oNewPkgJS = <T_PKG_JSON>await readJson(pathUnZip +'package.json', {encoding: 'utf8'});
				// ⚠️ 新テンプレが esm（@famibee/skynovel_esm）か BlueSNovel（@famibee/bluesnovel）かは
				// 取得したテンプレ自身の package.json で判別する（SKYNovel⇔BlueSNovel切替は
				// repository.url 経由でテンプレそのものを差し替えるため、呼び出し側では決め打てない）
				const lib_name = ! is_new_tmp ?'@famibee/skynovel'
					: '@famibee/bluesnovel' in oNewPkgJS.dependencies
					? '@famibee/bluesnovel' :'@famibee/skynovel_esm';
				const v = oOldPkgJS.dependencies[lib_name];
					// 旧package.jsonに同名の依存が無い場合がある（cjs→esm移行・SKYNovel⇔BlueSNovel切替等で
					// キー名が変わる）ため未定義を許容
				if (v && isRefSpec(v)) {
					oNewPkgJS.dependencies[lib_name] = v;
				}
				await writeFile(fnTo +'/package.json', strPkgJson({
					...oOldPkgJS,
					dependencies	: oNewPkgJS.dependencies,
					devDependencies	: oNewPkgJS.devDependencies,
					scripts			: oNewPkgJS.scripts,
				}, sOldPkg));
					// TODO: プラグインはまた別個にライブラリを考慮し更新

				prg.report({increment: 30, message: l10n.t('Files are ready'),});
				setTimeout(re, 4000);
			})
			.catch(async (e: unknown)=> {
				// td配下の後始末は、書き込み中の処理が完全に終わってから一箇所でだけ行う
				// （キャンセル直後に割り込ませると、書き込み・展開中のtdと競合してADM-ZIPが
				// 破損zip扱いで Invalid filename を出す）
				await remove(td).catch((e2: unknown)=> console.error('remove %o', e2));	// 失敗しても必ず決着させる
				if (tknCancel.isCancellationRequested) {
					window.showInformationMessage(l10n.t('Cancelled'));
					rj(new CancellationError);
					return;
				}
				rj(e instanceof Error ?e :new Error(String(e)));	// 表示は呼び出し元
			});
		});
	});

}
