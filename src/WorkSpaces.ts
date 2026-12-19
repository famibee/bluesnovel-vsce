/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2019-2026 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

import {docsel, normFp, longestUnderPath, is_win, is_mac, type FULL_PATH, type HArg, REQ_ID, chkBun} from './CmnLib';
import {type ActivityBar, oIcon} from './ActivityBar';
import {Project} from './Project';
import {initDebug} from './DebugAdapter';
import {Debugger} from './Debugger';
import {PrjTreeItem, SCHEME_NA, TASK_TYPE, updStatBreak} from './PrjTreeItem';
import type {T_MES_L2S} from '../server/src/LangSrv';
import type {T_ALL_L2S, T_ALL_S2L, T_ALL_S2L_WS} from '../server/src/LspWs';
import type {MD_STRUCT} from './md2json';

import {l10n, commands, EventEmitter, ExtensionContext, TaskProcessEndEvent, tasks, TreeDataProvider, TreeItem, TreeItemCollapsibleState, window, workspace, WorkspaceFolder, WorkspaceFoldersChangeEvent, languages, LanguageStatusItem, QuickPickItem, Uri, Hover, Position, ProviderResult, TextDocument, HoverProvider, DocumentDropEditProvider, CancellationToken, DataTransfer, DocumentDropEdit, env, window as vsc_win, ThemeIcon, ThemeColor} from 'vscode';
import {ensureDirSync, existsSync, readJsonSync} from 'fs-extra';
import {
	LanguageClient,
	type LanguageClientOptions,
	type ServerOptions,
	TransportKind
} from 'vscode-languageclient/node';


export type QuickPickItemEx = QuickPickItem & {
	uri?	: Uri;
}
/** SKYNovel プロジェクト用のタグ一覧。プロジェクトを開いていない時に使う */
const aPickItems	: QuickPickItemEx[] = [];

/** md.json から取り出した [タグ名, 概要]。#start() で一度だけ埋める */
let aTagSum: [string, string][] = [];

/**
 * 廃止タグ。**リファレンス検索パレットには出さない**（調べに行く意味がないので）。
 *
 * ⚠️ **`src/md/` の md ファイルは消さないこと。** LSP のタグ表
 * （`LspWs.#hTag`）は md.json から作られるので、md を消すとタグとして
 * 認識されなくなり、既存シナリオの `[set_cancel_skip]` に
 * **「未定義マクロを使用、あるいはスペルミスです」の誤診断**が出る。
 * md は残したまま、概要文で廃止であることを伝え、ここで一覧から外す
 */
const SET_HAISHI_TAG = new Set(['set_cancel_skip']);

/**
 * タグリファレンス検索パレットの項目を作る。
 * リンク先はエンジンごとに別サイトなので、プロジェクト種別で切り替える。
 * 【エンジンによって載せるタグを変えない】。リファレンスは「調べられること」が
 * 役目なので、相手側エンジンで未実装・未整備のタグも隠さない
 * （実装状況は各サイトの記載に従う）。
 * ⚠️ 廃止タグ（`SET_HAISHI_TAG`）だけは別で、**両エンジンとも載せない**。
 * エンジン差ではなく「もう使わないもの」なので、調べに行く先が無い
 */
export function mkTagPickItems(is_blues: boolean): QuickPickItemEx[] {
	const url = is_blues
		? 'https://famibee.github.io/bluesnovel/tag.html#'
		: 'https://famibee.github.io/SKYNovel/tag.html#';
	return aTagSum.map(([tag_nm, sum])=> ({
		label		: tag_nm,
		description	: sum,
		//detail,	// 別の行になる
		uri			: Uri.parse(url + tag_nm),
	}));
}


export	function openURL(url: Uri, pathWs: FULL_PATH) {
	switch (url.scheme) {
		case 'ws-file':
			workspace.openTextDocument(pathWs + url.path)
			.then(doc=> vsc_win.showTextDocument(doc));
			break;

		case 'ws-folder': {
			// 無いフォルダを openExternal しても OS は何も言わず、利用者には無反応に見える。
			// 開く先は利用者が作るものではない（.vscode/storage/ など）ので、先に作る
			const fp = pathWs + url.path;
			try {ensureDirSync(fp)}
			catch (e) {
				vsc_win.showErrorMessage(l10n.t('Cannot open the folder: {0}\n{1}', fp, String(e)));
				break;
			}
			env.openExternal(Uri.file(fp));
		}	break;

		default:	env.openExternal(url);
	}
}

export const PRE_TASK_TYPE = 'SKYNovel Task';


export class WorkSpaces implements TreeDataProvider<TreeItem>, HoverProvider, DocumentDropEditProvider {
	readonly	#aTiRoot		: TreeItem[] = [];

	readonly	#mPrj	= new Map<FULL_PATH, Project>;
	readonly	#lsp;

	//MARK: コンストラクタ
	constructor(private readonly ctx: ExtensionContext, private readonly actBar: ActivityBar) {
		ctx.subscriptions.push(window.registerFileDecorationProvider({
			provideFileDecoration: uri=> uri.scheme === SCHEME_NA
				? {color: new ThemeColor('disabledForeground')}
				: undefined,
		}));

		const itmStt = this.#addStatusItem('init');
		itmStt.text = l10n.t('Initializing...');	// $(icon-name)使用可能
		itmStt.busy = true;	// ピン留めしてなくてもアイコン回転で表示してくれる
		itmStt.detail = 'refresh';	// text - detail と表示される

// console.log(`Seq_ 1 fn:WorkSpaces.ts constructor`);
		// LSP
		const module = ctx.asAbsolutePath('dist/LangSrv.js');
		const so: ServerOptions = {
			run		: {module, transport: TransportKind.ipc},
			debug	: {module, transport: TransportKind.ipc,
				options: {execArgv: ['--nolazy',
				'--inspect='+ String(7000 + Math.round(Math.random() *999))
				// '--inspect=6009'	// .vscode/launch.json とポート番号を合わせる
			]},}
		};
		const co: LanguageClientOptions = {
			documentSelector: [docsel],
			// 言語サーバーは別プロセスで l10n が使えないので、現在言語の翻訳表を渡す
			initializationOptions: {l10n: l10n.bundle ?? {}},
			synchronize: {
				fileEvents: [
					// workspace.createFileSystemWatcher('**/.clientrc'),
					workspace.createFileSystemWatcher('**/doc/prj/path.json'),
						// LSPへファイル名キーワード更新のための情報提供
				],
			},
		};
		this.#lsp = new LanguageClient(
			'SKYNovelLangSrv',
			'SKYNovel Language Server',	// 開発ホストの【出力】タブに出る名前
			so,
			co,
		);
		ctx.subscriptions.push(
			languages.registerHoverProvider(docsel, this),
			window.registerTreeDataProvider('skynovel-ws', this),
			{dispose: ()=> this.#lsp.stop()},
			this.#lsp.onRequest(REQ_ID, (hd: T_ALL_S2L)=> {
				switch (hd.cmd) {
					case 'log':	// 本来はリリース版で 'log' をコメントすべきだが
					case 'error':	console.error(hd.txt);	return;
				}
				this.onRequest(hd);
			}),

			workspace.onDidChangeWorkspaceFolders(e=> this.#refresh(e)),
		);

		const LEN_PRE_TASK_TYPE = PRE_TASK_TYPE.length;
		tasks.onDidEndTaskProcess(e=> {
			const {definition, scope} = e.execution.task;
			if (typeof scope !== 'object') return;

			this.#mHOnEndTask.get(normFp(scope.uri.fsPath))?.get(
				<TASK_TYPE>(definition.type.slice(LEN_PRE_TASK_TYPE))
			)?.(e);
		});

		// デバッガ
		itmStt.detail = 'initDebug';	// text - detail と表示される
		const emDbgLayTd = new EventEmitter<TreeItem | undefined>;
//		const hLay2TI: {[layer: string]: TreeItem} = {};
		initDebug(ctx, (o: HArg)=> {
			switch (o.タグ名) {
				case ':connect':
					this.#tiLayers = [];
					break;
				case ':disconnect':
					this.#tiLayers = [];
					emDbgLayTd.fire(undefined);
					break;

				case 'add_lay':{
					const t = new TreeItem(o.layer ?? '');
					// hLay2TI[o.layer] = t;
					if (o.class === 'txt') {
						t.iconPath = oIcon('comment');
						t.tooltip = l10n.t('Text layer layer={0}', o.layer ?? '');
//						t.tooltip = new MarkdownString(`文字レイヤ layer=${o.layer}`);
						t.collapsibleState = TreeItemCollapsibleState.Expanded;
					}
					else {
						t.iconPath = oIcon(o.layer === 'base' ?'image' :'user');
						t.tooltip = l10n.t('Image layer layer={0}', o.layer ?? '');
//						t.tooltip = new MarkdownString(`画像レイヤ layer=${o.layer}`);
					}
					// t.collapsibleState = TreeItemCollapsibleState.Expanded;
					t.command = {
						command		: 'skynovel.tiLayers.selectNode',
						title		: 'Select Node',
						arguments	: [o.layer],
					};
					this.#tiLayers.push(t);
					emDbgLayTd.fire(undefined);
				}	break;

/*
				default:
					if ('layer' in o && 'fn' in o) {
						const t = hLay2TI[o.layer];
						t.tooltip = new MarkdownString(
`画像レイヤ layer=${o.layer}
***
| 属性名 | 属性説明 | 属性値 |
|--|--|--|
| layer | レイヤ名 | ${o.layer} |
| fn | 画像ファイル名 | ${o.fn} $(pencil) |`,
							true,
						);


	/* === OK、美しい or 役立つ
- 列挙
~~取り消し文字列~~
$(info)	$(warning)	$(symbol-event) $(globe)	https://microsoft.github.io/vscode-codicons/dist/codicon.html

> 引用文章
> > 引用文章
					}
					break;
*/
			}
		});

		ctx.subscriptions.push(
			// eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
			commands.registerCommand('skynovel.tiLayers.selectNode', node=> Debugger.send2SN('_selectNode', {node})),
		);

		itmStt.detail = 'layers';	// text - detail と表示される
		ctx.subscriptions.push(window.registerTreeDataProvider('skynovel-layers', {
			getChildren: t=> {
				if (! t) return this.#tiLayers;
				const icon = t.iconPath;
				if (! icon) return this.#tiLayers;
//
				const a: {label: string, icon: string}[]
				= typeof icon === 'string'
				|| icon instanceof ThemeIcon
				|| icon instanceof Uri
				|| icon.dark.path.endsWith('comment.svg')
				? [
					{label: l10n.t('Button'),		icon: 'hand-point-down'},
//					{label: 'トゥイーン',	icon: 'object-group'},
				]
				: [
//					{label: '差分画像',		icon: 'images'},
//					{label: 'トゥイーン',	icon: 'object-group'},
				];
				return a.map(v=> Object.assign(new TreeItem(v.label), {
					iconPath: oIcon(v.icon),
					command	: {
						command		: 'skynovel.tiLayers.selectNode',
						title		: 'Select Node',
						// eslint-disable-next-line @typescript-eslint/restrict-plus-operands, @typescript-eslint/no-base-to-string
						arguments	: [t.label +'/'+ v.label],
					},
				}));
			},
			/*getTreeItem: t=> {
				if (t.label === 'mes') treeView.reveal(t, {focus: true, select: true});
				return t;
			},*/
			getTreeItem: t=> t,
			onDidChangeTreeData: emDbgLayTd.event,
		}));

		ctx.subscriptions.push(languages.registerDocumentDropEditProvider(docsel, this));

		// CteScore（スコアエディタ、SKYNovel.score）は未使用のまま凍結中（2026-10-22）。
		// 配線・package.json の customEditors ごと外した。再開時は src/docs/TODO.md 参照
		// CteScore.init(ctx);

		this.#removeStatusItem('init');

		// md.json は 150KB ほどあり、バンドルに含めると起動時のパース対象になる。
		// src/md2json.ts が dist/md.json へ出すので、そちらを実行時に読む。
		// ここはコンストラクタなので、投げると拡張機能が丸ごと起動しない
		// （ツリーもコマンドも登録されない）。リファレンス検索だけ諦める
		const fpMd = `${this.ctx.extensionPath}/dist/md.json`;
		try {
			const hMd = <{[tag_nm: string]: MD_STRUCT}>readJsonSync(fpMd);
			aTagSum = Object.entries(hMd)
				.filter(([tag_nm])=> ! SET_HAISHI_TAG.has(tag_nm))
				.map(([tag_nm, {sum}])=> [tag_nm, sum]);
		}
		catch (e: unknown) {
			aTagSum = [];
			console.error(`fn:WorkSpaces.ts タグ辞書が読めません（リファレンス検索が空になります）${fpMd} %o`, e);
		}
		aPickItems.push(...mkTagPickItems(false));
	}
	#tiLayers	: TreeItem[]	= [];


	// ファイルドロップ（＋Shiftボタンを押す必要がある）
	async	provideDocumentDropEdits(td: TextDocument, pos: Position, dataTransfer: DataTransfer, tkn: CancellationToken): Promise<DocumentDropEdit | null | undefined> {
		// データ転送をチェックして、uris のリストを削除したかどうかを確認します
		const dti = dataTransfer.get('text/uri-list');
			// L3,5 というフラグメントをサポートするらしい（3 は行番号、5 は列番号）
		if (! dti) return null;

		// 'text/uri-list' には改行で区切られた URI のリストが含まれる
		const urlList = await dti.asString();
		if (tkn.isCancellationRequested) return null;
		const aUri: Uri[] = [];
		for (const res of urlList.split(/\r?\n/)) {
			if (! res || res.startsWith('#')) continue;	// 空行とコメント行
			try { aUri.push(Uri.parse(res)); } catch {/* noop */}
		}
		if (aUri.length === 0) return null;

		const fp = normFp(td.uri.fsPath);
		const prj = longestUnderPath(fp, this.#aPrjDocEntries());
		if (! prj) return null;

		return await prj.drop(td, pos, aUri) ?? {insertText: ''};
			// なにもさせない（null だと簡易な文字列が挿入される）
	}


	provideHover(doc: TextDocument, pos: Position): ProviderResult<Hover> {
		const fp = normFp(doc.uri.fsPath);
		return longestUnderPath(fp, this.#aPrjDocEntries())?.provideHover(doc, pos) ?? null;
	}

	/** #mPrj のキー（ワークスペースフォルダのパス）を `doc/prj/` 配下として比較するための entries */
	#aPrjDocEntries(): [FULL_PATH, Project][] {
		return [...this.#mPrj.entries()].map(([pathWs, prj])=>
			[<FULL_PATH>(pathWs +'/doc/prj/'), prj]);
	}


	//MARK: 処理開始
	async start() {
// console.log('req_ 2 fn:WorkSpaces.ts lsp.start');
		await this.#lsp.start();
		this.#req2LSP = (uriWs, o)=> {
			// console.error - 本番でも【出力】-【ログ（ウインドウ）】に出力される
// console.log(`Seq_11 ⬆送 cmd:${o.cmd} fn:WorkSpaces.ts lsp.sendRequest pathWs=${normFp(uriWs.fsPath)}=`);
			// sendRequest の引数は any なので、この型注入だけが型チェックになる

			// ✅ 2026-09-13 決着：旧実装は fullSchPath2fp(uriWs.path) で、
			// uriWs.path が 'file://' を含まないため正規表現が一致せず、
			// Windows ではドライブ文字が残ったまま LSP へ送られていた
			// （サーバー側 mLspWs の鍵と不一致になり ready/go.res/hover 等が
			// 黙って捨てられるバグ）。LSP 側を vscode-uri（uri2fp = normFp(URI.parse(uri).fsPath)）
			// に統一したことで、拡張側もここで normFp(uriWs.fsPath) を使えば
			// 両者の表現が一致する（src/docs/build.md §3.10 Stage1 B-2）
			const mes: T_MES_L2S = {...o, pathWs: normFp(uriWs.fsPath)};
			return this.#lsp.sendRequest(REQ_ID, mes);
		};

		this.ctx.subscriptions.push(
			commands.registerCommand('skynovel.openReferencePallet', ()=> this.#openReferencePallet()),
			// コマンドパレットの見出し（category）は package.json の静的な値なので
			// 実行時に変えられない。同じ処理のコマンドを2つ置き、コンテキストキー
			// skynovel.isBlues で package.json の when 句が出し分ける
			commands.registerCommand('bluesnovel.openReferencePallet', ()=> this.#openReferencePallet()),
			window.onDidChangeActiveTextEditor(()=> void this.#updCtxBlues()),
			commands.registerCommand('skynovel.opView', (uri: Uri)=> {
				const fp = normFp(uri.fsPath);
				longestUnderPath(fp, this.#mPrj.entries())?.opView(uri);
			}),
		);


		// これは #refresh() 直前のここで
		if (is_mac) updStatBreak('&&');
		else if (is_win) {
			// 既定シェルは env.shell で見る（旧設定 terminal.integrated.shell.windows は廃止され、
			// 今の VSCode では未設定のため、cmd.exe 既定の環境でも判定できなかった）。
			// && が使えないのは Windows PowerShell 5.1（powershell.exe）だけ。cmd・pwsh 7・bash は &&
			const nmShell = (env.shell.split(/[\\/]/).pop() ?? '').toLowerCase();
			updStatBreak(/^(powershell(\.exe)?)?$/.test(nmShell) ?';' :'&&');	// 空（不明）は従来どおり ;
		}
		// タスク生成前に済ませたいので（アクティビティバーの表示は ActivityBar #chkEnv で）
		// ActivityBar #chkEnv と同じ Promise を待つ。二重に exec しない
		await chkBun();
		this.#refresh();
		await this.#updCtxBlues();	// 起動直後に開いているファイルの分

/*		// server/src/LspWs.ts constructor 冒頭を参照
		// コード補完機能から「スクリプト再捜査」「引数の説明」を呼ぶ、内部コマンド
		commands.registerCommand('extension.skynovel.scanScr_trgParamHints', ()=> {
console.error(`fn:WorkSpaces.ts scanScr_trgParamHints `);
			commands.executeCommand('editor.action.triggerParameterHints')});
*/
	}
	//MARK: LSP サーバーへメッセージ送信
	#req2LSP: (uriWs: Uri, o: T_ALL_L2S)=> Promise<void>	= async ()=> { /* empty */ };

	/**
	 * いま対象とみなすプロジェクトを返す。開いているファイルの属するもの。
	 * ファイルを開いていない（または属するものが無い）場合、プロジェクトが
	 * 1つだけならそれを使う。複数あれば決められないので undefined
	 */
	#prjOfActiveEditor(): Project | undefined {
		const uri = window.activeTextEditor?.document.uri;
		if (uri) {
			const prj = longestUnderPath(normFp(uri.fsPath), this.#mPrj.entries());
			if (prj) return prj;
		}
		return this.#mPrj.size === 1
			? this.#mPrj.values().next().value
			: undefined;
	}

	/**
	 * コマンドパレットの見出しを SKYNovel / BlueSNovel で出し分けるための
	 * コンテキストキー更新。開いているファイルの属するプロジェクトで決める
	 * （特定できなければ SKYNovel 扱い＝従来の挙動）
	 */
	async #updCtxBlues() {
		await commands.executeCommand('setContext',
			'skynovel.isBlues', this.#prjOfActiveEditor()?.is_blues ?? false);
	}

	#openReferencePallet() {
		// 対象プロジェクトが決まればそちらへ（マクロ・プラグインも一覧に入る）
		const prj = this.#prjOfActiveEditor();
		if (prj) {prj.openReferencePallet(); return}

		// 決まらない場合はタグのみ。コマンドパレットの見出しと同じ既定＝SKYNovel
		window.showQuickPick<QuickPickItemEx>(aPickItems, {
			placeHolder			: l10n.t('Which reference do you want to open?'),
			matchOnDescription	: true,
		})
		.then(q=> {if (q?.uri) openURL(q.uri, <FULL_PATH>'');});
	}


	get aLocalSNVer() {
		return [...this.#mPrj.values()].flatMap(v=> {
			try {return [v.getLocalSNVer()]}
			catch (e) {console.error('fn:WorkSpaces.ts aLocalSNVer %o', e); return []}	// package.json が壊れているものは飛ばす
		});
	}

/*
		itm.accessibilityInformation = {
			label: 'label',
			role: 'checkbox',	// https://w3c.github.io/aria/#widget_roles
		};
		// itm.name = 'name';	// どこにも表示されない、なにに使う？？
		itmStt.severity = LanguageStatusSeverity.Error;
			// Information, Error, Warning
		itmStt.text = l10n.t('Initializing...') +'$(loading~spin)';	// $(icon-name)使用可能
		itmStt.detail = 'detail';	// text - detail と表示される
		itmStt.busy = true;	// ピン留めしてなくてもアイコン回転で表示してくれる
	//	itm.command: Command | undefined
*/
	readonly	#hItmLangStt	: {[id: string]: LanguageStatusItem} = {};
	#addStatusItem(id: string): LanguageStatusItem {
		const ret = this.#hItmLangStt[id] = languages.createLanguageStatusItem(id, docsel);
		return ret;
	}
	#removeStatusItem(id: string) {
		this.#hItmLangStt[id]?.dispose();
		// eslint-disable-next-line @typescript-eslint/no-dynamic-delete
		delete this.#hItmLangStt[id];
	}


	#refresh(e?: WorkspaceFoldersChangeEvent): void {
		const aWsFld = workspace.workspaceFolders;
		if (! aWsFld) return;	// undefinedだった場合はファイルを開いている

		// フォルダーを開いている（len>1 ならワークスペース）
		if (! e)  {		// 起動時
			for (const wsFld of aWsFld) this.#makePrj(wsFld);
			if (this.#aTiRoot.length === 0) return;
			// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
			this.#aTiRoot[0]!.collapsibleState = TreeItemCollapsibleState.Expanded;	// 利便性的に先頭は開く
			this.#emPrjTD.fire(undefined);
			return;
		}

		// フォルダ増減時。追加・削除は同じイベントで同時に起こりうる（並べ替え等）ので
		// どちらも e.added / e.removed を全件回す（src/docs/multiroot.md 不具合5）
		for (const wsFld of e.added) this.#makePrj(wsFld);

		for (const removed of e.removed) {
			const pathWs = normFp(removed.uri.fsPath);

			// ルート行の label は常に空文字（PrjTreeItem.create() 参照）で
			// フォルダ名では引けないため、生成時に持たせた pathWs で照合する
			// （src/docs/multiroot.md 不具合4）
			const del = this.#aTiRoot.findIndex(v=> (<PrjTreeItem>v).pathWs === pathWs);
			if (del !== -1) this.#aTiRoot.splice(del, 1);

			// dispose するだけでなく Map からも消す。残したままだと破棄済みの
			// Project が対象判定などで選ばれうる（src/docs/multiroot.md 不具合3）
			this.#mPrj.get(pathWs)?.dispose();
			this.#mPrj.delete(pathWs);
			this.#mHOnEndTask.delete(pathWs);
		}
		this.#emPrjTD.fire(undefined);
	}
	readonly #emPrjTD = new EventEmitter<TreeItem | undefined>;
	readonly onDidChangeTreeData = this.#emPrjTD.event;


	onRequest(hd: T_ALL_S2L_WS) {
// console.log(`056 fn:WorkSpaces.ts ⬇ onRequest hd.cmd:${hd.cmd} hd.pathWs=${hd.pathWs}=`);
		// ✅ 2026-09-13 決着：LSP 側が vscode-uri で FULL_PATH（normFp）に
		// 統一されたため、拡張側との表現差を吸収する変換は不要になった
		const prj = this.#mPrj.get(hd.pathWs);
		if (! prj) {
			console.error(`fn:WorkSpaces.ts onRequest 'project ${hd.pathWs} does not exist'`);	// 本番でも【出力】-【ログ（ウインドウ）】に出力される
			return;
		}
		prj.onRequest(hd);
	}


	#makePrj(wsFld: WorkspaceFolder) {
		const pathWs = normFp(wsFld.uri.fsPath);
// console.log(`010 fn:WorkSpaces.ts #makePrj  pathWs=${pathWs}=`);
		if (! existsSync(pathWs +'/package.json')
		|| ! existsSync(pathWs +'/doc/prj/prj.json')) return;

		const hOnEndTask = new Map<TASK_TYPE, (e: TaskProcessEndEvent)=> void>;
		this.#mHOnEndTask.set(pathWs, hOnEndTask);
		try {
			this.#mPrj.set(pathWs, new Project(this.ctx, this.actBar, wsFld, this.#aTiRoot, this.#emPrjTD, hOnEndTask, (o: T_ALL_L2S)=> this.#req2LSP(wsFld.uri, o)));
		}
		catch (e) {	// 一つのプロジェクトが壊れていても、他は開く
			console.error('fn:WorkSpaces.ts #makePrj %o', e);
			window.showErrorMessage(l10n.t('Cannot load project [{0}]. {1}', wsFld.name, String(e)));
			const i = this.#aTiRoot.findIndex(v=> (<PrjTreeItem>v).pathWs === pathWs);
			if (i !== -1) this.#aTiRoot.splice(i, 1);
			this.#mHOnEndTask.delete(pathWs);
		}
	}

	// タスク完了の処理はプロジェクトごと。共有すると別プロジェクトの完了で呼ばれる
	readonly #mHOnEndTask = new Map<string, Map<TASK_TYPE, (e: TaskProcessEndEvent)=> void>>;

	getTreeItem = (t: TreeItem)=> t instanceof PrjTreeItem ?t.view :t;
	/** 環境確認の結果が変わった時に描き直す */
	redraw() {this.#emPrjTD.fire(undefined)}
	getChildren = (t?: TreeItem)=> t
		?(<PrjTreeItem>t).children.filter(c=> ! (<PrjTreeItem>c).cfg.hide)	// 隠す項目は空行も出さない
		:this.#aTiRoot;

	/**
	 * 統合テストから観測するための入口（src/extension.ts の activate() 戻り値経由）。
	 * ツリーのルート行＝開いているワークスペースフォルダの pathWs 一覧
	 * （src/docs/multiroot.md 不具合4 の回帰確認用）
	 */
	getRootPathWs(): FULL_PATH[] {
		return this.#aTiRoot.map(v=> (<PrjTreeItem>v).pathWs);
	}

	dispose() {
		for (const prj of this.#mPrj.values()) prj.dispose();
		this.#mPrj.clear();
		for (const [itm, v] of Object.entries(this.#hItmLangStt)) {
			if (Object.prototype.hasOwnProperty.call(this.#hItmLangStt, itm)) {
				v.dispose();
			}
		}
	}

}
