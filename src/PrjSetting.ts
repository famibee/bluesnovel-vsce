/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2019-2027 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

import {setTimeout} from 'node:timers/promises';
import {isUnsafeDirName} from './unsafeDirName';
import type {T_E2V, T_V2E, T_E2V_INIT, T_E2V_NOTICE_COMPONENT, T_WSS, TK_WSS} from './types';
import {DEF_WSS} from './types';
import {escJsonStr, escRep, parseJson, strPkgJson} from './CmnShare';
import {l10nHtml} from './WvL10n';
import {chkBoolean, replaceRegsFile, repWvUri, type FULL_PATH, type T_PKG_JSON} from './CmnLib';
import {ActivityBar, getNonce} from './ActivityBar';
import type {Config} from './Config';
import {openURL} from './WorkSpaces';
import type {T_LocalSNVer, T_reqPrj2LSP} from './Project';
import type {PrjCmn} from './PrjCmn';
import type {WfbOptPic} from './batch/WfbOptPic';
import type {WfbOptSnd} from './batch/WfbOptSnd';
import {BatOptSnd} from './batch/BatOptSnd';
import type {WfbOptFont} from './batch/WfbOptFont';
import {WPFolder} from './WPFolder';
import {WfbSettingSn} from './batch/WfbSettingSn';
import {isMask} from './mask/state';
import {switchMask} from './mask/Command';

import type {Disposable, WebviewPanel, WorkspaceFolder} from 'vscode';
import {l10n, env, Uri, ViewColumn, window} from 'vscode';
import {copy, copyFile, ensureFile, existsSync, readFile, readFileSync, readJson, readJsonSync, writeFile} from 'fs-extra';
import {basename} from 'path';
import {randomUUID} from 'crypto';
import {userInfo} from 'os';


export class PrjSetting implements Disposable {
	readonly	#wss;
				#oWss	= DEF_WSS;
	get			oWss() {return this.#oWss}

	readonly	#PATH_PRJ_JSON	: string;
	readonly	#PATH_APP_JS	: FULL_PATH;
	readonly	#PATH_PKG_JSON	: FULL_PATH;

	readonly	#PATH_INS_NSH		: FULL_PATH;
	readonly	#PATH_ICON			: string;
	readonly	#PATH_README4FREEM	: FULL_PATH;
	readonly	#uriRes: Uri;

				#htmSrc	= '';

				#pnlWVFolder;
	get pnlWVFolder() {return this.#pnlWVFolder}

	readonly	#stgSn;

	// DisposableStack is not implemented
//	readonly	#ds		= new DisposableStack;
	readonly	#ds		: Disposable[]	= [];

	readonly	#setEscape: (sPrjJson: string)=> Promise<void>;


	//MARK: コンストラクタ
	constructor(
		private readonly pc		: PrjCmn,
		private readonly cfg	: Config,
		private readonly setTitle	: (title: string)=> void,
				readonly reqPrj2LSP	: T_reqPrj2LSP,
		private readonly optPic	: WfbOptPic,
		private readonly optSnd	: WfbOptSnd,
		private readonly optFont: WfbOptFont,
	) {
		this.#wss = this.pc.ctx.workspaceState;
		const oWss = {...DEF_WSS};	// 定数は書き換えない（プロジェクトごとに別の値）
		for (const [nm, v] of Object.entries(oWss)) {
			const d = this.#wss.get(nm);
			if (d !== undefined) oWss[<TK_WSS>nm] = <never>d;
			else void this.#wss.update(nm, v);
		}
		this.#oWss = oWss;

		this.#PATH_PRJ_JSON = this.pc.PATH_PRJ +'prj.json';
		this.#PATH_APP_JS = <FULL_PATH>(this.pc.PATH_WS +'/doc/app.js');
		this.#PATH_PKG_JSON = <FULL_PATH>(this.pc.PATH_WS +'/package.json');

		this.#pnlWVFolder = new WPFolder(this.pc);
		this.#stgSn = new WfbSettingSn(this.pc, reqPrj2LSP, cfg);

		this.#PATH_README4FREEM = <FULL_PATH>(this.pc.PATH_WS +'/build/include/readme.txt');
		this.#PATH_INS_NSH = <FULL_PATH>(this.pc.PATH_WS +'/build/installer.nsh');
		this.#PATH_ICON = this.pc.PATH_WS +'/build/icon.png';

		// setEscape();	// 非同期禁止

		this.#setEscape = sPrjJson=> reqPrj2LSP({cmd: 'upd_prj', sPrjJson});

		const path_ext = this.pc.ctx.extensionPath;
		const path_vue_root = path_ext +'/views/';
		this.#uriRes = Uri.file(path_vue_root);
		this.#pInit = Promise.allSettled([
			()=> Promise.try(()=> {
				setTitle(cfg.oCfg.book.title);
				PrjSetting.#hWsFld2token[this.pc.wsFld.uri.path] = ()=> cfg.oCfg.debuger_token;
			}),

			// 設定画面
			async ()=> {
				this.#htmSrc = (await readFile(
					path_vue_root +'setting.htm', {encoding: 'utf8'}
				))
				.replace('<meta_autooff ', '<meta ')// ローカルデバッグしたいので
				.replaceAll('${nonce}', getNonce());
			},

			// setting.sn
			()=> this.#stgSn.init(),

			// ふりーむ向け
			async ()=> {
				if (! existsSync(this.#PATH_README4FREEM)) {
					await ensureFile(this.#PATH_README4FREEM);
					await copyFile(path_ext +'/res/readme.txt', this.#PATH_README4FREEM);
				}

				if (! existsSync(this.#PATH_INS_NSH)) await copyFile(
					path_ext +'/res/installer.nsh', this.#PATH_INS_NSH
				);

				if (! existsSync(this.#PATH_ICON)) await copyFile(
					path_ext +'/res/img/icon.png', this.#PATH_ICON
				);

				const fnLaunchJs = this.pc.PATH_WS +'/.vscode/launch.json';
				// 雛形は新テンプレート（Vite）用と旧テンプレート（webpack-dev-server）用がある
				if (! existsSync(fnLaunchJs)) await copy(	// .vscode が無くてもよい
					path_ext +(this.pc.IS_NEW_TMP ?'/res/launch.json' :'/res/launch.old.json'),
					fnLaunchJs
				);
				else if (this.pc.IS_NEW_TMP) await this.#migLaunch(fnLaunchJs);
			},
		].map(p=> p().catch((e: unknown)=> {	// 一つ失敗しても他は続ける
			console.error('fn:PrjSetting.ts 初期化 %o', e);
		})));
	}
	readonly	#pInit	: Promise<unknown>;

	/**
	 * テンプレのままなら、変更をうながすため設定画面を開く。prj.json を読んだ後に呼ぶ。
	 * Node.js が無くても使える画面なので、環境確認は待たない
	 */
	async openIfTemplate() {
		await this.#pInit;	// 画面の素材が揃ってから
		if (! this.#disposed && this.#htmSrc
		&& this.#setTmp_save_ns.has(this.cfg.oCfg.save_ns)) this.open();
	}
	/**
	 * 新テンプレート（Vite）なのに、旧テンプレート向けの `10.ブラウザ版`（npm run-script watch:wdsdbg）が
	 * 書かれた launch.json は、そのスクリプトが無く起動できない。旧い雛形のまま配られたものなので、
	 * その構成だけ、Vite を直接起動して dip 付きで開く形（res/launch.json と同じ）へ差し替える。
	 * 利用者が watch:wdsdbg を自分で定義している（package.json の scripts にある）場合は触らない
	 */
	async #migLaunch(fnLaunchJs: string) {
		const REG_OLD = /^([ \t]*)"runtimeExecutable":\s*"npm",\s*"runtimeArgs":\s*\[\s*"run-script",\s*"watch:wdsdbg"\s*\],?[ \t]*$/m;
		const txt = await readFile(fnLaunchJs, 'utf8');
		const a = REG_OLD.exec(txt);
		if (! a) return;

		try {
			const {scripts = {}} = <{scripts?: {[nm: string]: string}}>await readJson(this.pc.PATH_WS +'/package.json');
			if ('watch:wdsdbg' in scripts) return;
		}
		catch {return}	// 読めなければ触らない

		const ind = a[1] ?? '';
		const rep = [
			'"program": "${workspaceFolder}/node_modules/vite/bin/vite.js",',
			'"args": ["--port", "5173", "--strictPort"],',
			'"serverReadyAction": {',
			'\t"pattern": "Local(?:\\\\x1b\\\\[[0-9;]*m)*:.*http://localhost:(?:\\\\x1b\\\\[[0-9;]*m)*(\\\\d+)",',
			'\t"uriFormat": "http://localhost:%s/?dip={\\"dbg\\":true,\\"port\\":3776}",',
			'\t"action": "openExternally"',
			'},',
		].map(l=> ind + l).join('\n');
		await writeFile(fnLaunchJs, txt.replace(REG_OLD, ()=> rep));
	}
	readonly	#setTmp_save_ns	= new Set([
		'tmp_esm_uc',
		'tmp_blues',
		'tmp_cjs_sample',
		'tmp_cjs_hatsune',
		'tmp_cjs_uc',
		'sn_sample',
		'hatsune',
		'uc',
	]);

	//MARK: デストラクタ
	#disposed = false;
	dispose() {
		this.#disposed = true;
		this.#wp?.dispose();
		for (const d of this.#ds) d.dispose();
	}


	get is体験版() {return this.#stgSn.is体験版}

	getLocalSNVer(isBlues: boolean): T_LocalSNVer {
		// eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
		const oPkg = readJsonSync(this.#PATH_PKG_JSON, {encoding: 'utf8'});
		const fnCngLog = this.pc.PATH_WS +'/CHANGELOG.md';
		const lib_name = this.pc.IS_NEW_TMP
			? `@famibee/${isBlues ?'bluesnovel' :'skynovel_esm'}`
			: '@famibee/skynovel';
		const ver_temp = existsSync(fnCngLog)
			? /\n## v(.+)\s/.exec(
				readFileSync(fnCngLog, {encoding: 'utf8'})
			)?.[1] ?? ''
			: '';
		return {
			nm		: basename(this.pc.PATH_WS),
			// eslint-disable-next-line @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access
			ver_sn	: oPkg.dependencies?.[lib_name]?.replace(/^[\^~]/, '') ?? '',
			is_new_tmp	: this.pc.IS_NEW_TMP,
			is_blues	: isBlues,
			ver_temp,
		};
	}

	static	readonly	#hWsFld2token: {[path: string]: ()=> string} = {};
	static	getDebugertoken(wsFld: WorkspaceFolder | undefined) {
		if (! wsFld) return '';
		return PrjSetting.#hWsFld2token[wsFld.uri.path]?.() ?? '';
	}

	onDelDir() {this.#pnlWVFolder.close()}
	#writePrjJs() {
		const o = <{code?: unknown}>{...this.cfg.oCfg};
		delete o.code;	// 廃止した「暗号化しないフォルダ」
		return writeFile(this.#PATH_PRJ_JSON, JSON.stringify(o, null , '\t'));
	}


	//MARK: 設定ビューを開く
	#wp	: WebviewPanel | undefined = undefined;
	#pathIcon	: string;
	open() {
		const column = window.activeTextEditor?.viewColumn;
		if (this.#wp) {
			this.#wp.reveal(column);

			const wv = this.#wp.webview;
			wv.html = l10nHtml(repWvUri(this.#htmSrc, wv, this.#uriRes));
			return;
		}
		const p = this.#wp = window.createWebviewPanel('SKYNovel-setting', l10n.t('Settings'), column ?? ViewColumn.One, {
			enableScripts		: true,
		//	retainContextWhenHidden: true,	// 楽だがメモリオーバーヘッド高らしい
			localResourceRoots	: [
				this.#uriRes,
				Uri.file(this.pc.PATH_WS),
			],
		});
		this.#ds.push(p.onDidDispose(()=> {
			this.#wp = undefined;
			this.cmd2Vue = _=> Promise.resolve(false);
		}));
		const wv = p.webview;
		this.#wvuWs = wv.asWebviewUri(Uri.file(this.pc.PATH_WS));
		this.#pathIcon = `${String(this.#wvuWs)}/build/icon.png`;	// 必ず String() で
		this.cmd2Vue = async mes=> wv.postMessage(mes);
		this.#ds.push(wv.onDidReceiveMessage((m: T_V2E)=> this.#onDidReceiveMessage(m)));
		wv.html = l10nHtml(repWvUri(this.#htmSrc, wv, this.#uriRes));
	}
		cmd2Vue: (mes: T_E2V)=> Promise<boolean> = _=> Promise.resolve(false);

		#wvuWs	: Uri;
		get	wvuWs() {return String(this.#wvuWs)}	// 必ず String() で

	//MARK: パネル入力の対応
	async #onDidReceiveMessage(m: T_V2E) {switch (m.cmd) {
		case '?':
			await Promise.allSettled([
				(async ()=> {
					await this.cmd2Vue(<T_E2V_INIT>{
						cmd		: '!',
						oCfg	: this.cfg.oCfg,
						oWss	: this.#oWss,
						pathIcon: this.#pathIcon,
						fld_src	: this.pc.FLD_SRC,
					});
					this.#stgSn.chkMultiMatch();
				})(),
				this.optFont.disp(),
				this.optPic.disp(),
				this.optSnd.disp(),
				this.#dispMask(),
			]);
			break;

		case 'mask':
			if (this.#maskBusy) break;
			this.#maskBusy = true;
			try {await this.pc.atomic(()=> switchMask(this.pc, m.on))}
			catch (e) {void window.showErrorMessage(l10n.t('Switching failed. {0}', String(e)))}
			finally {
				this.#maskBusy = false;
				await this.#dispMask();
			}
			break;

		case 'update.oCfg':{
			const {oCfg} = m;
			const escOld = this.cfg.oCfg.init.escape;
			// コピー
			const oc = this.cfg.oCfg;
			const save_ns = oCfg.save_ns ?? oc.save_ns;
			const c = this.cfg.oCfg = {
				...oc,
				book	: {...oc.book, ...oCfg.book},
				save_ns,
				window	: {...oc.window, ...oCfg.window},
				log		: {...oc.log, ...oCfg.log},
				init	: {...oc.init, ...oCfg.init},
				debug	: {...oc.debug, ...oCfg.debug},
				debuger_token	:
					this.#setTmp_save_ns.has(save_ns)
					? ''	// テンプレのままなら空白とする（使用者のみセットさせる）
					: (oCfg.debuger_token ?? oc.debuger_token) || randomUUID(),
			};

			if (c.init.escape !== escOld) await this.#setEscape(JSON.stringify(c));
			await this.#writePrjJs();

			this.setTitle(c.book.title);

			// package.json
			const CopyrightYear = new Date().getFullYear();
			const sPkg = await readFile(this.#PATH_PKG_JSON, {encoding: 'utf8'});
			const p = <T_PKG_JSON>parseJson(sPkg, this.#PATH_PKG_JSON);
			p.name = c.save_ns;
			p.version = c.book.version;
			p.productName = c.book.title;
			p.description = c.book.detail;
			p.appBundleId = p.appId = `com.fc2.blog.famibee.skynovel.${c.save_ns}`;
			p.appCopyright = `(c)${c.book.creator}`;
			p.author = c.book.creator;
			// 発行者名を変えた時だけ知らせる（他の項目を直すたびに出さない）
			if (p.publisher !== c.book.publisher && c.book.publisher !== '' && isUnsafeDirName(c.book.publisher)) void window.showWarningMessage(l10n.t('The publisher name cannot be used as a folder name, so a placeholder is written to build/installer.nsh'));
			p.publisher = c.book.publisher;
			p.homepage = c.book.pub_url;

			p.build.appId = p.appId;
			p.build.productName = c.book.title.normalize('NFD');
			// p.build.productName = c.book.title;
				// electron-builder 不具合対策
				// macOS app crashes when build.productName contains NFC characters · Issue #9264 · electron-userland/electron-builder https://github.com/electron-userland/electron-builder/issues/9264
			p.build.artifactName = '${name}-${version}-${arch}.${ext}';
			await writeFile(this.#PATH_PKG_JSON, strPkgJson(p, sPkg));

			// src/main/main.ts, doc/app.js
			if (this.pc.IS_NEW_TMP) replaceRegsFile(<FULL_PATH>(this.pc.PATH_WS +'/src/main/main.ts'), [
			[	// ついでに発表年を
				/(pkg.appCopyright \+' )\d+/,
				`$1${String(CopyrightYear)}`
			],
			], false);
			else replaceRegsFile(this.#PATH_APP_JS, [
			[
				/(companyName\s*:\s*)(['"]).*\2/,
				`$1"${escRep(escJsonStr(c.book.publisher))}"`
			],		// https://regex101.com/r/JydRMl/1
			[	// ついでに発表年を
				/(pkg.appCopyright \+' )\d+/,
				`$1${String(CopyrightYear)}`
			],
			], false);

			// build/include/readme.txt
			replaceRegsFile(this.#PATH_README4FREEM, [
			[/(【Version】)[^\r\n]*/g, `$1${escRep(c.book.version)}`],
			[/(【タイトル】)[^\r\n]*/g, `$1${escRep(c.book.title)}`],
			[/(【著 作 者】)[^\r\n]*/g, `$1${escRep(c.book.creator)}`],
			[/(【連 絡 先】メール： )[^\r\n]*/, `$1${escRep(c.book.cre_url)}`],
			[	// ついでに発表年を
				/(Copyright \(C\) )\d+ "(?:[^\r\n]*?"(?=[ \t]+All Rights|[ \t]*\r?$)|[^"\r\n]*")/gm,
				`$1${String(CopyrightYear)} "${escRep(c.book.publisher)}"`
			],
			// eslint-disable-next-line no-irregular-whitespace
			[/(　　　　　　ＷＥＢ： )[^\r\n]*/g, `$1${escRep(c.book.pub_url)}`],
			], false);

			// build/installer.nsh
			replaceRegsFile(this.#PATH_INS_NSH, [
				// NSIS の文字列では `$` は `$$`、`"` は `$\"`
				[/(!define PUBLISHER ")[^\r\n]*"/, `$1${escRep((isUnsafeDirName(c.book.publisher) ?'⚠️未設定⚠️' :c.book.publisher).replaceAll('$', '$$$$').replaceAll('"', '$\\"'))}"`],
			], false);

		}	break;

		case 'change.range.webp_q_def':
			this.#chgQ(()=> this.optPic.chgWebp_q_def(m));
			break;

		case 'change.range.webp_q':
			this.#chgQ(()=> this.optPic.chgWebp_q(m));
			break;

		case 'update.oWss':
			// 順番を確保するのは、素材を変換する切り替えだけ（画質のスライダーは続けて届く）
			if (! (<const>['cnv.font.subset', 'cnv.mat.pic', 'cnv.mat.snd', 'cnv.mat.snd.codec']).some(id=> m.oWss[id] !== this.#oWss[id])) await this.#updWss(m.oWss);
			else if (! await this.pc.atomic(()=> this.#updWss(m.oWss))) {	// 画面のスイッチを、本体の値へ戻す
				await this.cmd2Vue(<T_E2V_INIT>{cmd: '!', oCfg: this.cfg.oCfg, oWss: this.#oWss, pathIcon: this.#pathIcon, fld_src: this.pc.FLD_SRC});
			}
			break;

		case 'update.aTemp': this.#stgSn.update(m); break;

		case 'info':	window.showInformationMessage(m.mes);	break;
		case 'warn':	window.showWarningMessage(m.mes);	break;
		case 'openURL':	openURL(Uri.parse(m.url), this.pc.PATH_WS);	break;

		case 'copyTxt':{
			if (m.id !== 'copy.folder_save_app') break;

			const {username} = userInfo();
			switch (process.platform) {
			case 'win32':
				await env.clipboard.writeText(`C:\\Users\\${username}\\AppData\\Roaming\\${this.cfg.oCfg.save_ns}\\storage\\`);
				break;
			case 'darwin':
				await env.clipboard.writeText(`/Users/${username}/Library/Application Support/${this.cfg.oCfg.save_ns}/storage/`);
				break;
			case 'linux':
				await env.clipboard.writeText(`~/.config/${this.cfg.oCfg.save_ns}/storage/`);
				break;
			}
			window.showInformationMessage(l10n.t('Copied the [save data folder path (app version, normal run)] to the clipboard'));
		}	break;

		case 'selectFile':
			await this.optPic.cnvIconShape(m, this.#pathIcon);
			break;
	}}


	// 伏せ字化のスイッチは、状態ファイルの有無をそのまま映す
	#maskBusy = false;
	#dispMask() {
		return this.cmd2Vue({cmd: 'mask', on: isMask(this.pc.PATH_WS), busy: this.#maskBusy});
	}


	// 画質の変更は、前の変換し直しが終わってから順に適用する
	#qQ: Promise<void> = Promise.resolve();
	#chgQ(fnc: ()=> Promise<void>) {
		this.#qQ = this.#qQ.then(async ()=> {
			// 値は保存済みなので、断らずに空くまで待つ（断ると、画面の値と画像の画質がずれる）
			while (this.pc.isBusy) await setTimeout(1000);
			await this.pc.atomic(fnc);
		}).catch((e: unknown)=> {console.error('fn:PrjSetting.ts chgQ %o', e)});
	}


	async #updWss(oWss: T_WSS) {
		for (const [id, val] of Object.entries(oWss)) {
			const old_val = <never>this.#oWss[<TK_WSS>id];
			if (old_val === val) continue;

			await this.#wss.update(id, val);
			this.#oWss[<TK_WSS>id] = <never>val;
			switch (id) {
				case 'cnv.font.subset':		break;
			//	case 'cnv.icon.shape':		continue;
				case 'cnv.mat.pic':			break;
			//	case 'cnv.mat.webp_quality':continue;		//===
				case 'cnv.mat.snd':			break;
				case 'cnv.mat.snd.codec':	break;
				default:	continue;
			}

			const o: T_E2V_NOTICE_COMPONENT = {cmd: 'notice.Component', id, mode: 'wait'};
			await this.cmd2Vue(o);

			const go = await this.#onSettingEvt(id, String(val))
			.catch((e: unknown)=> {	// 失敗しても画面を操作中のままにしない
				console.error('fn:PrjSetting.ts onSettingEvt %o', e);
				window.showErrorMessage(l10n.t('Switching failed. {0}', String(e)));
				return false;
			});
			if (go && id === 'cnv.font.subset' && chkBoolean(String(val)) && isMask(this.pc.PATH_WS)) void window.showWarningMessage(l10n.t('A font made while masked lacks characters. Recreate it after restoring.'));
			if (go) o.mode = 'comp';
			else {
				await this.#wss.update(id, this.#oWss[<TK_WSS>id] = old_val);
				o.mode = 'cancel';
			}
			await this.cmd2Vue(o);
			break;
		}
	}


	//MARK: 設定パネルイベント
	// 主に設定画面からのアクション。falseを返すとスイッチなどコンポーネントを戻せる
	async #onSettingEvt(nm: string, val: string): Promise<boolean> {
//console.log(`fn:Project.ts #cmd nm:${nm} val:${val}`);
		// 最新は val。this.pc.ctx.workspaceState.get(（など）) は前回値
		switch (nm) {
		case 'cnv.font.subset':
			if (await window.showInformationMessage(l10n.t('Toggle font size optimization (on / off)?'), {modal: true}, l10n.t('Yes')) !== l10n.t('Yes')) return false;

			// enable() が false（デフォルトフォントが見つからない場合など）なら、
			// スイッチを元に戻す
			if (chkBoolean(val)) {if (! await this.optFont.enable()) return false}
			else await this.optFont.disable();
			break;

		case 'cnv.mat.pic':
			if (chkBoolean(val) && ! await ActivityBar.chkNpmForBatch(true)) return false;

			if (await window.showInformationMessage(l10n.t('Toggle image file optimization (on / off)?'), {modal: true}, l10n.t('Yes')) !== l10n.t('Yes')) return false;

			if (chkBoolean(val)) await this.optPic.enable();
			else await this.optPic.disable();
			break;

		case 'cnv.mat.snd':
			if (chkBoolean(val) && ! await BatOptSnd.chkFfmpeg(true)) return false;

			if (await window.showInformationMessage(l10n.t('Toggle audio file optimization (on / off)?'), {modal: true}, l10n.t('Yes')) !== l10n.t('Yes')) return false;

			if (chkBoolean(val)) await this.optSnd.enable();
			else await this.optSnd.disable();
			break;

		case 'cnv.mat.snd.codec':
			await this.optSnd.reconv();
			break;
		}

		return true;
	}

}
