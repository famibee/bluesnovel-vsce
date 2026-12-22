/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2021-2026 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

import {is_win, normFp, type FULL_PATH, SET_CMD_NO_NPM} from './CmnLib';
import {ActivityBar, oIcon} from './ActivityBar';

import {readJsonSync} from 'fs-extra';

import type {ExtensionContext, WorkspaceFolder} from 'vscode';
import {l10n, TreeItem, TreeItemCollapsibleState, commands, ThemeIcon, ThemeColor, Uri} from 'vscode';


export type PrjBtnName =
	'Batch'|
	'SnUpd'|
	'SnUpd_waited'|
	'ReBuild'|
	'PrjSet'|
	'Crypto'|
	'Crypto_waited'|
	'SwitchEngine'|
	'SwitchEngine_waited'|
	'TaskWeb'|
	'TaskWebDbg'|
	'TaskWebStop'|
	'TaskApp'|
	'TaskAppStop'|
	'TaskAppDbg'|
	'TaskAppDbgStop'|
	'PackWin'|
	'PackWin32'|
	'PackMac'|
	'PackMacArm64'|
	'PackMacUniv'|
	'PackLinux'|
	'PackFreem';

export type TASK_TYPE = 'Sys'|'Web'|'App'|'Pkg';

export type TREEITEM_CFG = {
	cmd		: PrjBtnName | '',
	exe?	: boolean,
	icon	: string,
	label	: string,
	task_type?	: TASK_TYPE,
	desc?	: string,
	npm?	: string,
	children?	: TREEITEM_CFG[],
	forMac?		: boolean,
	chkIa32?	: boolean,	// プロジェクトの Electron に ia32 の配布物が無ければ使えない
	hide?		: boolean,	// ボタンを隠す（コマンド自体は常に登録する。multi-rootでプロジェクトごとに
							// 出し分けると、最初に開いたプロジェクトで登録が決まる既存の仕組みと噛み合わない）
}

type ON_BTN = (ti: TreeItem, btn_nm: PrjBtnName, cfg: TREEITEM_CFG)=> void;


export let statBreak = ';';		// これは依存が少ないここで
export function updStatBreak(s: string) {statBreak = s}

export const enum eDevTreeView {
	SnUpd = 0,
	ReBuild,
	PrjSet,
	Crypto,
	SwitchEngine,
	TaskWeb,
	TaskApp,
	Pack,
}


// これ以降の Electron には win32-ia32 の配布物が無い（43.0.0 は有り、44.0.0 は 404）
const VER_ELECTRON_NO_IA32 = 44;
/** プロジェクトが指定する Electron のメジャー版。分からなければ 0 */
function verElectron(pathWs: string): number {
	try {
		const o = <{devDependencies?: {electron?: string}}>readJsonSync(pathWs +'/package.json');
		return Number(/\d+/.exec(o.devDependencies?.electron ?? '')?.[0] ?? 0);
	}
	catch {return 0}
}


/** 使えない行の resourceUri の scheme。文字を灰色にする装飾の目印 */
export const SCHEME_NA = 'skynovel-na';


export class PrjTreeItem extends TreeItem {
	static	create(
		ctx			: ExtensionContext,
		wsFld		: WorkspaceFolder,
		onBtn		: ON_BTN,
		is_new_tmp	: boolean,
		is_blues	: boolean,
	): PrjTreeItem {
		const bld = `npm run webpack:pro ${statBreak} npx electron-builder --publish never`;
			// --publish never … 手元で生成するだけ。GH_TOKEN を要求する公開処理に入らせない

		const cfg: TREEITEM_CFG = {
			cmd		: '',
			icon	: '',
			label	: '',
			desc	: wsFld.name,
			children: [
				{cmd: 'SnUpd',		icon: 'skynovel',	label: l10n.t('Update base'),
					task_type: 'Sys',
					npm: `npm update${
						is_new_tmp
						? ''
						: ` ${statBreak} npm run webpack:dev`
					}`,
				},
				{cmd: 'ReBuild',	icon: 'refresh',	label: l10n.t('Rebuild'),
					task_type: 'Sys', npm: 'npm run rebuild'},
				{cmd: 'PrjSet',		icon: 'gear',	label: l10n.t('Settings'),	task_type: 'Sys',},
				{cmd: 'Crypto',		icon: 'gear',	label: l10n.t('Encryption'),task_type: 'Sys', npm: is_new_tmp
					? 'echo "Crypto"'
					: 'npm run webpack:dev'},
				{cmd: 'SwitchEngine',	icon: 'skynovel',
					label: l10n.t('Switch to {0}', is_blues ?'SKYNovel' :'BlueSNovel'),
					task_type: 'Sys', npm: 'npm i',
					hide: ! is_new_tmp},	// cjsテンプレには BlueSNovel が無い
				{cmd: 'TaskWeb',	icon: 'browser',	label: l10n.t('Run: browser version'),
					task_type: 'Web',npm: 'npm run web',	exe: true,},
				{cmd: 'TaskApp',	icon: 'electron',	label: l10n.t('Run: app version'),
					task_type: 'App',
					npm: `npm run ${is_new_tmp ?'app' :'start'}`,
					exe: true,},
				{cmd: '', icon: '', label: l10n.t('Build'), children: [
					{cmd: 'PackWin',	icon: 'windows',	label: 'Windows exe x64', npm: `${bld} -w --x64`},
					//	-w --x64 --ia32`},
							// 一パッケージに統合型、ファイルサイズ二倍になる
					{cmd: 'PackWin32',	icon: 'windows',	label: 'Windows exe ia32', npm: `${bld} -w --ia32`,
						chkIa32: true},
					{cmd: 'PackMacUniv',	icon: 'macosx',	label: 'macOS dmg universal', npm: `${bld} -m --universal`, forMac: true,},
					{cmd: 'PackMacArm64',	icon: 'macosx',	label: 'macOS dmg arm64', npm: `${bld} -m --arm64`, forMac: true,},
					{cmd: 'PackMac',	icon: 'macosx',		label: 'macOS dmg x64', npm: `${bld} -m --x64`, forMac: true,},
						// Appleシリコンサポート| Electronブログ https://www.electronjs.org/blog/apple-silicon
							// 将来的にはarm64、x64アプリを1つのユニバーサルバイナリに「マージ」できるパッケージをリリースする予定ですが、このバイナリは巨大であり、ユーザーへの出荷にはおそらく理想的ではないことに注意してください。
							// → 現在は --universal フラグでマージ可能。サイズは大きくなるが配布を一本化できる。
					{cmd: 'PackLinux',	icon: 'linux',		label: 'Linux AppImage', npm: `${bld} -l`},
						// Command Line Interface (CLI) - electron-builder https://www.electron.build/cli
					{cmd: 'PackFreem',	icon: 'freem',		label: l10n.t('Freem! format zip'), npm: 'npm run webpack:pro'},
				]},
			],
		};
		if (is_new_tmp) {
			// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
			const ePack = cfg.children![eDevTreeView.Pack]!;
			// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
			ePack.children = ePack.children!.map(e=> ({...e, npm: e.npm?.replace('webpack:pro', 'app_bld')}));
		}

		const pathWs = normFp(wsFld.uri.fsPath);
		const pti = new PrjTreeItem(ctx, pathWs, cfg);
		pti.collapsibleState = TreeItemCollapsibleState.Collapsed;

		// registerCommand()の登録が複数プロジェクトで重複しないよう
		PrjTreeItem.regCmds = ()=> { /* empty */ };
		PrjTreeItem.#hPathWs2onBtn[pathWs] = onBtn;

		return pti;
	}
	static	#hPathWs2onBtn	: {[pathWs: string]: ON_BTN}	= {};


	#children	: TreeItem[]	= [];
	private	constructor(readonly ctx: ExtensionContext, readonly pathWs: FULL_PATH, readonly cfg: TREEITEM_CFG) {
		const forMacHidden = is_win && cfg.forMac;
		super(forMacHidden || cfg.hide ?'' :cfg.label);

		if (forMacHidden) this.description = l10n.t('(Not available on Windows)');
		else if (! cfg.hide) this.description = cfg.desc ?? '';

		if (cfg.cmd) {
			const cntVal = 'skynovel.dev'+ <string>cfg.cmd;
			// ⚠️ 登録は hide（forMac含む）の有無に関わらず常に行う。multi-root で
			// 最初に開いたプロジェクトが hide=true（例：cjsテンプレ）だと、
			// regCmds が以降no-opになり（下記）、hide=falseな別プロジェクトが
			// 後から開かれてもコマンドが永久に登録されない
			PrjTreeItem.regCmds(ctx, cntVal, cfg);
			if (! forMacHidden && ! cfg.hide) this.contextValue = cntVal;
		}

		if (cfg.children) {
			this.iconPath = ThemeIcon.Folder;
			this.collapsibleState = TreeItemCollapsibleState.Collapsed;
			this.#children = cfg.children.map(c=> new PrjTreeItem(ctx, pathWs, c));
		}
		else {
			this.iconPath = oIcon(cfg.icon);
			this.collapsibleState = TreeItemCollapsibleState.None;
		}
	}
	private	static	regCmds(ctx: ExtensionContext, cntVal: string, cfg: TREEITEM_CFG) {
		if (cfg.cmd === '') return;

		PrjTreeItem.#regCmd(ctx, cntVal, cfg.cmd);
		if (cfg.exe) {
			PrjTreeItem.#regCmd(ctx, cntVal +'Dbg', <PrjBtnName>(<string>cfg.cmd +'Dbg'));
			PrjTreeItem.#regCmd(ctx, cntVal +'Stop',<PrjBtnName>(<string>cfg.cmd +'Stop'));
		}
	}
	static	#regCmd(ctx: ExtensionContext, cntVal: string, btn_nm2: PrjBtnName) {
		// ⚠️ cfg は登録時のものを掴まず、押された項目（ti）のものを使う。
		// コマンド登録は最初のプロジェクトで一度きり（create() が regCmds を
		// 空にする）なので、掴むと2つ目以降のプロジェクトでも最初のプロジェクトの
		// npm コマンド（旧テンプレ/新テンプレで異なる）が走ってしまう
		ctx.subscriptions.push(commands.registerCommand(
			cntVal,
			(ti: PrjTreeItem)=> PrjTreeItem.#hPathWs2onBtn[ti.pathWs]?.(ti, btn_nm2, ti.cfg),
		));
	}

	get children() {return this.#children}

	/**
	 * 画面に出す姿。使えない行は、ホバーしなくても分かるように灰色にして注記する。
	 * 本体は書き換えない（版の表示や実行中アイコンを Project が更新するため）
	 */
	get view(): TreeItem {
		const {cmd, chkIa32} = this.cfg;
		if (! cmd || ! this.label) return this;
		// 実行中（停止ボタンか回転アイコンの行）は、そのまま見せる
		if (this.contextValue?.trimEnd().endsWith('Stop')
		|| this.iconPath instanceof ThemeIcon && this.iconPath.id === 'sync~spin') return this;

		// ベース更新で Electron が変わるので、描くたびに読む
		const na = chkIa32 === true && verElectron(this.pathWs) >= VER_ELECTRON_NO_IA32;
		if (! na && (! ActivityBar.isNoNpm || SET_CMD_NO_NPM.has(cmd))) return this;

		const why = na
			? l10n.t('Cannot be built with this project\'s Electron (v44 or later)')
			: l10n.t('Needs Node.js / npm (see the Development Environment section). You can write scenarios without it');
		const ti = new TreeItem(this.label);
		ti.iconPath = new ThemeIcon('circle-slash', new ThemeColor('disabledForeground'));
		const desc = typeof this.description === 'string' ?this.description :'';
		ti.description = l10n.t('Unavailable {0}', desc).trimEnd();	// 長いと切れる。理由は tooltip
		ti.tooltip = why;
		ti.resourceUri = Uri.from({scheme: SCHEME_NA, path: '/'+ cmd});
		// 末尾 Na は、package.json で常に無効なコマンドを割り当てる
		const cv = this.contextValue;
		if (cv !== undefined) ti.contextValue = na
			? cv.replace('skynovel.dev'+ cmd, `skynovel.dev${cmd}Na`)
			: cv;
		return ti;
	}
}
