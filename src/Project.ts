/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2019-2027 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

import {isMask} from './mask/state';
import type {FULL_PATH, IDecryptInfo, PROJECT_PATH, T_PKG_JSON} from './CmnLib';
import {treeProc, foldProc, realFp, replaceFile, replaceRegsFile, is_win, docsel, getFn, normFp, cnvPM, newTaskDef, drainSet, findFp, REG_SCRIPT, hDiagL2s, isBluesPrj, SET_CMD_NO_NPM} from './CmnLib';
import {REG_SYS_FN, addAboutFiles, chkMainTs, isRefSpec, migMainTs, needInstEB, parseJson, strPkgJson} from './CmnShare';
import {PrjSetting} from './PrjSetting';
import {Encryptor, ab2hexStr, encStrBase64} from './Encryptor';
import {ActivityBar} from './ActivityBar';
import {EncryptorTransform} from './EncryptorTransform';
import type {TREEITEM_CFG, PrjBtnName, TASK_TYPE} from './PrjTreeItem';
import {PrjTreeItem, statBreak, eDevTreeView} from './PrjTreeItem';
import type {QuickPickItemEx} from './WorkSpaces';
import {mkTagPickItems, openURL, PRE_TASK_TYPE} from './WorkSpaces';
import {T_BOOT, trace, traceMs} from './Trace';
import {Config, SysExtension} from './Config';
import {SEARCH_PATH_ARG_EXT, type T_Fn2Path} from './ConfigBase';
import type {T_PP2SNSTR, T_ALL_L2S, T_H_PLGDEF, T_H_ADIAG_L2S, T_S2L_hover_res, T_ALL_S2L} from '../server/src/LspWs';
import {FLD_PRJ_BASE, PrjCmn} from './PrjCmn';
import {WfbOptPic} from './batch/WfbOptPic';
import {WfbOptSnd} from './batch/WfbOptSnd';
import {WfbOptFont} from './batch/WfbOptFont';
import {HDiff} from './HDiff';

import {imageSizeFromFile} from 'image-size/fromFile';
import {webcrypto, randomUUID, getRandomValues} from 'crypto';	// 後ろ二つはここでないとerr
const {subtle} = webcrypto;	// https://github.com/nodejs/node/blob/dae283d96fd31ad0f30840a7e55ac97294f505ac/doc/api/webcrypto.md
import * as archiver from 'archiver';
import {execFileSync} from 'child_process';
import AsyncReplace from 'str-async-replace';
import Encoding from 'encoding-japanese';

import type {DebugSession, Disposable, DocumentDropEdit, EventEmitter, ExtensionContext, Position, ProviderResult, TaskProcessEndEvent,  TextDocument, TreeItem, WorkspaceFolder} from 'vscode';
import {CancellationError, l10n, commands, debug, env, EvaluatableExpression, Hover, languages, MarkdownString, ProgressLocation, QuickPickItemKind, Range, RelativePattern, ShellExecution, SnippetString, Task, tasks, ThemeIcon, Uri, window, workspace, WorkspaceEdit} from 'vscode';
import {basename, extname} from 'node:path';
import {glob, readFile} from 'node:fs/promises';
import {pipeline} from 'node:stream/promises';
import {readFileSync, writeFileSync} from 'node:fs';
import {createReadStream, createWriteStream, existsSync, outputFile, outputJson, readJsonSync, remove, removeSync, copy, readJson, ensureFile, copyFile, statSync, writeFile, unlink, move, mkdirs, moveSync, ensureDirSync} from 'fs-extra';


type BtnEnable = '_off'|'Stop'|'';

export	const	FLD_CRYPT_DOC	= 'doc_crypto';

export	const	REG_NEEDCRYPTO		= /\.(ss?n|json|html?|jpe?g|png|svg|webp|mp3|m4a|ogg|aac|flac|wav|mp4|webm|ogv|html?)$/;
export	const	REG_FULLCRYPTO		= /\.(ss?n|json|html?)$/;


export type T_reqPrj2LSP = (o: T_ALL_L2S)=> Promise<void>;

/**
 * 生成物を OS のファイルマネージャで開く（そのファイルを選択した状態になる）。
 * env.openExternal(Uri.file(フォルダ)) は Windows で
 * 【Failed to open：指定されたファイルが見つかりません。(0x2)】になる
 */
async function revealInOS(fp: FULL_PATH) {
	if (! existsSync(fp)) {
		void window.showErrorMessage(l10n.t('File not found'), {modal: true, detail: fp});
		return;
	}
	try {await commands.executeCommand('revealFileInOS', Uri.file(fp))}
	catch (e) {
		void window.showErrorMessage(l10n.t('Could not open the folder'), {modal: true, detail: `${fp}\n${String(e)}`});
	}
}

const	mExt2aFld = new Map<SEARCH_PATH_ARG_EXT, string[]>([
	[SEARCH_PATH_ARG_EXT.SP_GSM,	['bg','image']],
	[SEARCH_PATH_ARG_EXT.SOUND,		['music','sound']],
	[SEARCH_PATH_ARG_EXT.FONT,		['script']],
	[SEARCH_PATH_ARG_EXT.SCRIPT,	['script']],
]);


export type T_LocalSNVer = {
	nm			: string;	// ワークスペースフォルダ名
	ver_sn		: string;
	is_new_tmp	: boolean;
	is_blues	: boolean;
	ver_temp	: string;
}


export class Project {
	readonly	#pc;

	readonly	#PATH_CRYPT	: FULL_PATH;
	#isCryptoMode	= false;

	readonly	#encry;
	readonly	#diff;	// ファイル更新検知ハッシュ
	readonly	#ps;

//	readonly	#ds		= new DisposableStack;
	readonly	#ds		: Disposable[]	= [];

	#dspCryptoMode;		// 暗号化状態
	#dspSwitchEngineLabel;	// SKYNovel⇔BlueSNovel 切替ボタンの表示（切替先エンジン名）

	readonly	#aTiFlat: TreeItem[]	= [];
	enableBtn(enabled: boolean): void {
		if (enabled) for (const ti of this.#aTiFlat) {
			ti.contextValue = ti.contextValue?.trimEnd();
			this.emPrjTD.fire(ti);
		}	// 値を戻してボタン表示
		else for (const ti of this.#aTiFlat) {
			if (! ti.contextValue) continue;	// 隠している行はそのまま
			ti.contextValue += ' ';
			this.emPrjTD.fire(ti);
		}	// 値を壊してボタン消去
	}

	#haDiagFont		: T_H_ADIAG_L2S	= {};
	#haDiagChrCd	: T_H_ADIAG_L2S	= {};

	readonly	#cfg;
				#haDiagFn	: T_H_ADIAG_L2S	= {};

	readonly	#optPic;
	readonly	#optSnd;
	readonly	#optFont;


	//MARK: コンストラクタ
	constructor(
		private readonly ctx	: ExtensionContext,
		private readonly actBar	: ActivityBar,
		private readonly wsFld	: WorkspaceFolder,
				readonly aTiRoot: TreeItem[],
		private readonly emPrjTD: EventEmitter<TreeItem | undefined>,
		private readonly hOnEndTask	: Map<TASK_TYPE, (e: TaskProcessEndEvent)=> void>,
		private	readonly reqPrj2LSP	: T_reqPrj2LSP,
	) {
// console.log(`020 fn:Project.ts construct #PATH_WS=${this.#pc.PATH_WS}=`);
		this.#pc = new PrjCmn(
			ctx,
			wsFld,
		);

		// 暗号化処理
		this.#PATH_CRYPT = <FULL_PATH>`${this.#pc.PATH_WS}/${FLD_CRYPT_DOC}/prj/`;
		{	// v4.25.2 暗号化フォルダ移動
			const OLD_FLD_DOC_CRYPTO = `${this.#pc.PATH_WS}/doc/crypto_prj/`;
			if (existsSync(OLD_FLD_DOC_CRYPTO)) {
				moveSync(OLD_FLD_DOC_CRYPTO, this.#PATH_CRYPT);
			}
			const gi = <FULL_PATH>`${this.#pc.PATH_WS}/.gitignore`;
			if (existsSync(gi)) replaceFile(
				gi,
				/\/doc\/crypto_prj\n/,
				`/${FLD_CRYPT_DOC}\n`,
				false,
			);
			replaceFile(
				<FULL_PATH>(this.#pc.PATH_WS +'/package.json'),
				/"doc\/crypto_prj\/",/,
				`"${FLD_CRYPT_DOC}/prj/",`,
				false,
			);
		}
		this.#isCryptoMode = existsSync(this.#PATH_CRYPT);
		const fnPass = this.#pc.PATH_WS +'/pass.json';
		const exists_pass = existsSync(fnPass);
		this.#encry = new Encryptor(exists_pass
			? <IDecryptInfo>readJsonSync(fnPass, {throws: false})
			: {
				pass	: randomUUID(),
				salt	: ab2hexStr(getRandomValues(new Uint32Array(128 / 8)).buffer),
				iv		: ab2hexStr(getRandomValues(new Uint32Array(128 / 8)).buffer),
				keySize	: 512 / 32,
				ite		: 500 + Math.floor((new Date).getTime() % 300),
				stk		: ab2hexStr(getRandomValues(new Uint32Array(128 / 8)).buffer),
			}, subtle);
		const is_new_tmp = this.#pc.IS_NEW_TMP;
		if (! exists_pass) void outputFile(fnPass, this.#encry.strHPass);
		this.#aRepl = is_new_tmp
		? [
			`${this.#pc.FLD_SRC}/web.ts`,
			`${this.#pc.FLD_SRC}/renderer/renderer.ts`,
		]
		: [
			`${this.#pc.FLD_SRC}/app4webpack.js`,
			`${this.#pc.FLD_SRC}/web4webpack.js`,
		];

		// プロジェクト管理系
		const sr = new SysExtension({cur: this.#pc.PATH_PRJ, crypto: this.#isCryptoMode, dip: ''});
		this.#cfg = new Config(sr, this.#encry);

		const pti = PrjTreeItem.create(
			ctx,
			wsFld,
			(ti, btn_nm, cfg)=> {void this.#onBtn(ti, btn_nm, cfg)},
			is_new_tmp,
			this.is_blues,
		);
		aTiRoot.push(pti);

		this.#ds.push(this.#ps = new PrjSetting(
			this.#pc,
			this.#cfg,
			title=> {
				pti.label = title;
				emPrjTD.fire(pti);
			},
			this.reqPrj2LSP,
			this.#optPic	= new WfbOptPic(this.#pc),
			this.#optSnd	= new WfbOptSnd(this.#pc),
			this.#optFont	= new WfbOptFont(this.#pc),
		));

		// ファイル変更チェック・暗号化ファイル名辞書
		this.#diff = new HDiff(
			<FULL_PATH>`${this.#pc.PATH_WS}/${this.#pc.FLD_SRC}/diff.json`,
			this.#pc.FLD_SRC,
			this.#PATH_CRYPT,
			this.#encry,
			()=> this.is_blues,
		);

		this.#pc.init(
			()=> this.#updPathJson(),
			uri=> this.#encIfNeeded(uri),
			this.#diff,
			()=> this.#isCryptoMode,
			this.#ps,
			// 監視処理中に捨てたイベントの穴埋め。どれも内容で判定するので、
			// 変化が無ければ何も起きない
			()=> {
				void this.#initCrypto()
				.catch((e: unknown)=> {console.error('fn:Project.ts onDropped %o', e)})
				.finally(()=> {	// 暗号化と同時に元素材を動かさない
					this.#optPic.rescan();
					this.#optSnd.rescan();
				});
				this.#pc.lasyPathJson();
			},
		);
		this.#optPic.initOnce();

		// スクリプトの監視。暗号化などの直列キュー（`addSeq`）とは分ける。
		// あちらは処理中に届いたイベントを捨てるが、こちらは本文を送るだけで
		// 何度呼んでも安全なので、すべて受け取れる。
		// ⚠️ フォルダの削除・改名・移し入れは、中のファイル単位のイベントが
		// 来ないので、作成と削除は拡張子で絞らない（何階層でも拾う）
		const fwScr = workspace.createFileSystemWatcher(
			new RelativePattern(wsFld, 'doc/prj/**')
		);
		const onScr = (uri: Uri)=> this.#noticeScr(normFp(uri.fsPath));
		this.#ds.push(
			fwScr,
			fwScr.onDidCreate(onScr),
			fwScr.onDidChange(uri=> {if (REG_SCRIPT.test(uri.fsPath)) onScr(uri)}),
			fwScr.onDidDelete(onScr),
			// 保存せずに閉じたら、ディスクの内容へ戻す
			workspace.onDidCloseTextDocument(({uri})=> {
				if (uri.scheme === 'file' && REG_SCRIPT.test(uri.fsPath)) onScr(uri);
			}),
		);

		const aTi = pti.children;
		const aC = (<PrjTreeItem>aTi.at(-1)).children;
		this.#aTiFlat = [...aTi.slice(0, -1), ...aC];
		// package.json の Electron の版で、ia32 の行の使用可否が変わる
		const fwPkg = workspace.createFileSystemWatcher(new RelativePattern(wsFld, 'package.json'));
		const redraw = ()=> emPrjTD.fire(pti);
		this.#ds.push(fwPkg, fwPkg.onDidChange(redraw), fwPkg.onDidCreate(redraw));
		// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
		const tiSnUpd = aTi[eDevTreeView.SnUpd]!;
		this.getLocalSNVer = ()=> {
			const o = this.#ps.getLocalSNVer(this.is_blues);
			tiSnUpd.description = o.ver_sn
				? isRefSpec(o.ver_sn)
				? l10n.t('(reference specified)')
				: `-- ${o.ver_sn}${o.ver_temp ?` - ${o.ver_temp}` :''}`
				: l10n.t('Cannot be retrieved');
			emPrjTD.fire(tiSnUpd);
			return o;
		};
		// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
		const tiCrypto = aTi[eDevTreeView.Crypto]!;
		this.#dspCryptoMode = ()=> {
			tiCrypto.description = `-- ${this.#isCryptoMode ?l10n.t('On') :l10n.t('Off')}`;
			emPrjTD.fire(tiCrypto);
		};
		// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
		const tiSwitchEngine = aTi[eDevTreeView.SwitchEngine]!;
		this.#dspSwitchEngineLabel = ()=> {
			tiSwitchEngine.label = l10n.t('Switch to {0}', this.is_blues ?'SKYNovel' :'BlueSNovel');
			emPrjTD.fire(tiSwitchEngine);
		};

		void this.#encry.init()
		.then(()=> this.#diff.init())
		.catch((e: unknown)=> {console.error('fn:Project.ts diff.init %o', e)})
		.then(()=> Promise.allSettled([
			async ()=> {
				this.#delPlainCopy();	// #initCrypto より先に
				await this.#initCrypto();
				this.#dspCryptoMode();
			},

			async ()=> {
				// 旧テンプレ置換
				if (! is_new_tmp) {
					// == 以下は updPrjFromTmp() で全置き換えされるのでそのままとする
					// core/webpack.config.js
					// 旧ビルドによる中間ファイルを削除
					for await (const fn of glob(this.#pc.PATH_WS +'/doc/{app/app,web}.vendors-node_modules_*.js')) await unlink(fn);

					// == 以下は 置き換えない系（せいぜい値持ち越し）
					// package.json
					replaceFile(	// テンプレ更新のために必ず更新
						<FULL_PATH>(this.#pc.PATH_WS +'/package.json'),
						/github.com:famibee\/SKYNovel_/,
						'github.com:famibee/tmp_cjs_',
						false,
					);

					replaceFile(	// テンプレ更新しなくても最低限動作するように
						<FULL_PATH>(this.#pc.PATH_WS +'/package.json'),
						/ && npm i && npm run webpack:dev/,
						' && npm i",\n\t\t"postinstall": "npm run webpack:dev',
						false,
					);
				}

				// rimraf依存除去。旧テンプレ: webpack:pro / rebuild、新テンプレ: rebuild
				// （該当しない方の正規表現は単に不一致になるだけ）
				replaceRegsFile(
					<FULL_PATH>(this.#pc.PATH_WS +'/package.json'),
					[
						[/rimraf doc\/web\.\*\.js && /, ''],
						[/rimraf package-lock\.json && rimraf node_modules && /, ''],
						[/rimraf dist && rimraf out && /, ''],
					],
					false,
				);

				this.#migElectron();

				// v4.21.4 バッチファイル位置移動
				for await (const fn of glob(this.#pc.PATH_WS +'/build/{cnv_*,cut_round,subset_font}.{js,json}')) {
					const dest = fn.replace('/build/', `/${this.#pc.FLD_SRC}/batch/`);
					await move(fn, dest);
				}
				// v4.21.4 画像・音声最適化処理の元ファイル退避先フォルダ移動
				const OLD_FLD_PRJ_BASE = `${this.#pc.PATH_WS}/doc/${FLD_PRJ_BASE}/`;
				if (existsSync(OLD_FLD_PRJ_BASE)) await move(OLD_FLD_PRJ_BASE, this.#pc.PATH_PRJ_BASE);

				// v4.21.2 パス通し設定を settings.json に追記
				const pathStgJS = this.#pc.PATH_WS +'/.vscode/settings.json';
				if (existsSync(pathStgJS)) {
					// eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
					const o = await readJson(pathStgJS, {encoding: 'utf8'});
					if (! ('terminal.integrated.env.windows' in o)) {
						// eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
						o['terminal.integrated.env.windows'] = {
							'PATH': '${workspaceRoot}\\node_modules\\.bin;${env:PATH}'
						};
						// eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
						o['terminal.integrated.env.osx'] = {
							'PATH': '${workspaceRoot}/node_modules/.bin:${env:PATH}'
						};
						await writeFile(pathStgJS, JSON.stringify(o, null, '\t'));
					}
				}
				else await copy(ctx.extensionPath +'/res/settings.json', pathStgJS);
			},

			async ()=> {
				const firstInit = ! existsSync(this.#pc.PATH_WS +'/node_modules');
				await this.#updPlugin(firstInit);	// updPlugin で goAll() が走る
				// 初回は「自動ビルド」の進捗通知（#runBuild）が、完了まで「初期化中」と出す
				if (! firstInit) void actBar.chkLastSNVer([this.getLocalSNVer()]);	// 通知だけなので準備完了を待たせない
			},

			// {jpg,jpeg,png} -> webp
			()=> this.#optPic.init(),

			// {mp3,wav} -> {m4a,aac,ogg}
			()=> this.#optSnd.init(),

			// {sn, htm ...} -> {woff2,woff,otf,ttf}
			()=> this.#optFont.init(
				async fp=> {
					if (! /\.(ss?n|json)$/.test(fp)) return;

					// sn,json は ASCII と UTF8 以外の文字コードをエラーに
					this.#chkChrCd(fp);
					await this.reqPrj2LSP({cmd: 'upd_diag', haDiag: this.#haDiag});
				},
				// 戻り値 true で暗号化版も削除する。フォントや htm なども対象
				async fp=> {
					if (! /\.(ss?n|json)$/.test(fp)) return true;

					// eslint-disable-next-line @typescript-eslint/no-dynamic-delete
					delete this.#haDiagChrCd[fp];
					await this.reqPrj2LSP({cmd: 'upd_diag', haDiag: this.#haDiag});

					return true;
				},
				()=> this.#flushScan(),
			),

			()=> Promise.try(()=> {
				// prj.json 変更時に暗号化処理起動。fw 自身も dispose 対象に持つ
				// （src/docs/multiroot.md リソースの解放1）
				const fw = workspace.createFileSystemWatcher(
					new RelativePattern(wsFld, 'doc/prj/prj.json')
				);
				const onPrj = (uri: Uri)=> {
					void this.#encIfNeeded(uri);
					try {void this.reqPrj2LSP({cmd: 'upd_prj', sPrjJson: readFileSync(uri.fsPath, 'utf8')})}
					catch (e: unknown) {console.error('fn:Project.ts prj.json %o', e)}
				};
				this.#ds.push(
					fw,
					// 削除＋作成で置き換える保存もあるので、作成も受ける
					fw.onDidChange(onPrj),
					fw.onDidCreate(onPrj),

					debug.onDidTerminateDebugSession(ds=> {
						if (! this.#isMyDbgSS(ds)) return;

						this.#aDbgSS = this.#aDbgSS.filter(v=> v !== ds);
						this.#onDidTermDbgSS();
					}),
					debug.onDidStartDebugSession(ds=> {if (this.#isMyDbgSS(ds)) this.#aDbgSS.push(ds)}),

					// デバッグ中のみ有効なホバー
					languages.registerEvaluatableExpressionProvider(docsel, {provideEvaluatableExpression(doc, pos): ProviderResult<EvaluatableExpression> {
						const r = doc.getWordRangeAtPosition(pos, /;.+|[[*]?[\d\w.]+=?/);	// https://regex101.com/r/G77XB6/3 20 match, 188 step(~1ms)
						if (! r) throw new Error('No word here.');

						const txt = doc.getText(r);
						const hc = txt.at(0);
						if (hc === '[' || hc === '*' || hc === ';'
						|| txt.endsWith('=')) throw new Error('No word here.');
						return new EvaluatableExpression(r, txt);
					}}),
				);
			}),
		].map(p=> p().catch((e: unknown)=> {	// 一つ失敗しても他は続ける
			console.error('fn:Project.ts 初期化 %o', e);
		})))).then(async ()=> {
			await this.#optPic.init2th();
			void this.#ps.openIfTemplate()	// ここまでで prj.json を読み終えている
			.catch((e: unknown)=> console.error('fn:Project.ts openIfTemplate %o', e));

// console.log('Seq_ 3 fn:Project.ts constructor.ready');
			await this.reqPrj2LSP({cmd: 'ready', is_blues: this.is_blues});	// 準備完了
		});
	}

	readonly	getLocalSNVer	: ()=> T_LocalSNVer;
				#aDbgSS			: DebugSession[]	= [];
	#onDidTermDbgSS = ()=> { /* empty */ }
	#isMyDbgSS(ds: DebugSession) {
		return ds.workspaceFolder?.uri.toString() === this.wsFld.uri.toString();
	}

	//MARK: デストラクタ
	// DisposableStack is not implemented
//	[Symbol.dispose]() {this.#ds.dispose()}
	#disposed = false;
	dispose() {
		this.#disposed = true;
		clearTimeout(this.#tmUpdPath);
		clearTimeout(this.#tmNoticeScr);
		for (const d of this.#ds) d.dispose();
		void this.#termDbgSS();
		this.#pc.hTaskExe.forEach(v=> v.terminate());
		this.#pc.hTaskExe.clear();
		this.#pc.dispose();
	}


	#termDbgSS() {
		this.#pc.hTaskExe.get('TaskWeb')?.terminate();
		this.#pc.hTaskExe.delete('TaskWeb');
		this.#pc.hTaskExe.get('TaskApp')?.terminate();
		this.#pc.hTaskExe.delete('TaskApp');

		const a = this.#aDbgSS.map(ds=> debug.stopDebugging(ds));
		this.#aDbgSS = [];
		return Promise.allSettled(a);
	}


	//MARK: path.json 更新
	#readPathJson() {
		const fp = `${this.#pc.PATH_WS}/doc/prj/path.json`;
		try {return existsSync(fp) ?readFileSync(fp, 'utf8') :''}
		catch {return ''}	// 読めないなら「変わった」扱いにして従来どおり走らせる
	}

	// path.json 本体の更新＋暗号化は**ここ「のみ」**で行う
	async #updPathJsonCore() {
		// 集め終えてから差し替える。先に空にすると、待っている間に送る haDiag から欠ける
		const haDiagFn: T_H_ADIAG_L2S = {};
		await this.#cfg.loadEx(uri=> this.#encFile(uri), haDiagFn);
		this.#haDiagFn = haDiagFn;
	}

	// ドロップ時コピー先候補の再計算
	#updDropCandidates() {
		for (const [spae, aFld] of mExt2aFld) this.#mExt2ToPath.set(
			spae,
			aFld.filter(fld_nm=> existsSync(this.#pc.PATH_WS +`/doc/prj/${fld_nm}/`)),
		);
	}

	/**
	 * §3.8 (C)：上3つのオーケストレーター（path.json 更新＋暗号化／
	 * ドロップ先候補の再計算／LSP の全再走査要求）。画像を1枚追加するだけで
	 * 前2つは必ず走る。
	 *
	 * 3つめ（全再走査）は **path.json が実際に変わったときだけ**にした。
	 * LSP が全走査を要るのは「ファイル名キーワードが変わったから」なので、
	 * path.json が同一内容なら全再パースは無駄（同 (F)）。
	 * スクリプトの変化は別の監視（`#noticeScr()`）が知らせるので、
	 * ここを抑えても取りこぼさない
	 *
	 * 実証済み：追加してすぐ削除すると path.json.同一 1 / 全走査 0（統合テスト）
	 */
	#updPathJson() {	// 重なると書きかけの path.json を読むので直列にする
		const q = this.#qPathJson
		.then(()=> this.#updPathJsonProc())
		.catch((e: unknown)=> console.error('fn:Project.ts #updPathJson %o', e));
		this.#qPathJson = q;
		return q;
	}
	#qPathJson	= Promise.resolve();
	/** LSP へ渡し済みの path.json とファイル名の警告 */
	#sPathJsonSent	= '';
	#sDiagFnSent	= '{}';
	async #updPathJsonProc() {
		await this.#updPathJsonCore();
		this.#updDropCandidates();

		// 比べる相手は**LSP に渡した内容**。再生成前のファイルと比べると、git の
		// 切り替えなどで path.json ごと入れ替わったとき、変化に気付けない
		const after = this.#readPathJson();
		const sDiagFn = JSON.stringify(this.#haDiagFn);
		if (after !== '' && after === this.#sPathJsonSent) {
			trace('path.json.同一');
			if (sDiagFn !== this.#sDiagFnSent) {
				this.#sDiagFnSent = sDiagFn;
				await this.reqPrj2LSP({cmd: 'upd_diag', haDiag: this.#haDiag});
			}
			return;
		}

		trace('path.json.変化');
		this.#sPathJsonSent = after;
		this.#sDiagFnSent = sDiagFn;
		// 変わったのは path.json だけ。本文（約177KB）は送らずに済む（§3.7 の宿題「upd_path」）。
		// `after` は上で読んだものをそのまま渡す＝追加の I/O は無い
		this.#sendUpdPath(after);
	}


	#tmUpdPath	: ReturnType<typeof setTimeout> | undefined;
	/** path.json の変化を LSP へ知らせる。300ms まとめ、本文は送らない（`upd_path`） */
	#sendUpdPath(sPathJson: string) {
		clearTimeout(this.#tmUpdPath);
		trace('need_go.req');
		this.#tmUpdPath = setTimeout(()=> {
			trace('upd_path.send');
			this.#tScanReq = performance.now();
			void this.reqPrj2LSP({
				cmd: 'upd_path', sPathJson,
				hDefPlg: this.#hDefPlg, haDiag: this.#haDiag,
			});
		}, 300);
	}

	//MARK: スクリプトの変化を LSP へ
	#sNoticeScr	= new Set<FULL_PATH>;
	#tmNoticeScr: ReturnType<typeof setTimeout> | undefined;
	/**
	 * 作成・変更・削除・閉じた、を区別せず受け付ける。送る時点のディスク
	 * （開いていればエディタ）の状態を見るので、イベントの順番や欠けに影響されない。
	 * 内容が同じかは LSP が判定する
	 */
	#noticeScr(fp: FULL_PATH) {
		if (! fp.startsWith(this.#pc.PATH_PRJ)) return;
		// 全走査（treeProc）が見ないものは、ここでも見ない
		if (this.#pc.fp2pp(fp).split('/').some(nm=> REG_SYS_FN.test(nm))) return;

		// 全走査（treeProc）と同じ NFC のキーにする。違うと同じファイルが二重になる
		this.#sNoticeScr.add(<FULL_PATH>(this.#pc.PATH_PRJ + this.#pc.fp2pp(fp).normalize('NFC')));
		clearTimeout(this.#tmNoticeScr);
		this.#tmNoticeScr = setTimeout(()=> {void this.#sendScr()}, 100);
	}
	async #sendScr() {
		clearTimeout(this.#tmNoticeScr);
		if (this.#sNoticeScr.size === 0) return;

		const pp2s: T_PP2SNSTR = {};
		const aDel: PROJECT_PATH[] = [];
		const read = (fp: FULL_PATH)=> {
			if (! REG_SCRIPT.test(fp)) return;
			try {this.#chkChrCd(fp, pp2s)}
			catch (e: unknown) {console.error(`fn:Project.ts #sendScr ${fp} %o`, e)}
		};
		drainSet(this.#sNoticeScr, fp=> {
			const real = findFp(this.#pc.PATH_PRJ, this.#pc.fp2pp(fp));
			if (real === undefined) {
				// フォルダなら、中のファイルの警告も消す
				for (const k of <FULL_PATH[]>Object.keys(this.#haDiagChrCd)) {
					// eslint-disable-next-line @typescript-eslint/no-dynamic-delete
					if (k === fp || k.startsWith(fp +'/')) delete this.#haDiagChrCd[k];
				}
				aDel.push(this.#pc.fp2pp(fp));
			}
			else if (statSync(real).isDirectory()) treeProc(fp, read);
			else read(fp);
		});
		if (Object.keys(pp2s).length === 0 && aDel.length === 0) return;

		trace('upd_scr.send');
		this.#tScanReq = performance.now();
		await this.reqPrj2LSP({cmd: 'onchg_scr', pp2s, aDel, haDiag: this.#haDiag});
	}
	/** 待ち合わせ中の変更をすべて走査させ、結果（analyze_inf）を受け取るまで待つ */
	async #flushScan() {
		await this.#sendScr();
		await this.reqPrj2LSP({cmd: 'flush'});
	}


	/**
	 * LSP へ渡す走査元データを作る。`ready`（初回）と `go.res`（以降）で共有する。
	 * LSP は解析専用で fs を持たないので、本文はここで読んで渡す
	 */
	/**
	 * 走査を依頼した時刻。`analyze_inf`（LSP の走査完了通知）を受けた時に引いて、
	 * **LSP 側の全再パースに何 ms かかっているか**を実測する。
	 *
	 * LSP に計時を入れないのは、`server/src/` を fs フリーに保つ方針
	 * （§3.7）と、往復ぶんも込みで「体感される待ち時間」を測りたいため
	 */
	#tScanReq = 0;
	/** 最初の走査完了を1度だけ記録するため（プロジェクトが複数でも1回） */
	static #doneBoot = false;

	#scanSrc() {
		this.#tScanReq = performance.now();
		// sn,json は ASCII と UTF8 以外の文字コードをエラーに
		const pp2s: T_PP2SNSTR = {};
		this.#haDiagChrCd = {};
		treeProc(this.#pc.PATH_PRJ, fp=> {
			if (! /\.(ss?n|json)$/.test(fp)) return;
			try {this.#chkChrCd(fp, pp2s)}
			catch (e: unknown) {	// 走査中に消えた・読めないファイルで全体を止めない
				console.error(`fn:Project.ts #scanSrc ${fp} %o`, e);
			}
		});
		this.#sPathJsonSent = pp2s['path.json'] ?? '';
		this.#sDiagFnSent = JSON.stringify(this.#haDiagFn);
		trace('scanSrc', `${String(Object.keys(pp2s).length)} ファイル`);
		traceMs('scanSrc.ms', performance.now() - this.#tScanReq);
		return {pp2s, hDefPlg: this.#hDefPlg, haDiag: this.#haDiag};
	}

	//MARK: LSPから受信
	onRequest(o: T_ALL_S2L) {
// console.log(`Seq_21 ⬇受 cmd:${o.cmd} fn:Project.ts onRequest o:%o`, o);	//NOTE: S2L通信要点
		switch (o.cmd) {
			case 'go':	// #noticeGo() から。何度も来る
				trace('go');
				void this.reqPrj2LSP({cmd: 'go.res', ...this.#scanSrc()});
				break;

			case 'analyze_inf':{	// #scanEnd() から
				trace('analyze_inf');
				// 走査依頼から完了まで＝本体の読み取り＋往復＋LSP の全再パース。
				// 「支配的なのは LSP 側」という見立てを実測で確かめるため（§3.7）
				traceMs('全走査.ms', performance.now() - this.#tScanReq);
				// 最初の1回だけ＝ホバーや補完が効くようになるまで（§4.5）
				if (! Project.#doneBoot) {
					Project.#doneBoot = true;
					traceMs('起動.LSP準備まで.ms', performance.now() - T_BOOT);
				}
				// LSP 側の内訳。パースと検証のどちらが支配的かで、
				// 「全文を送り直さない」改修が効くかどうかが決まる（§3.7 の「内訳の測定」）
				for (const [k, v] of Object.entries(o.msScan)) traceMs(`S.${k}.ms`, v);

				this.#aPickItems = [
					// タグリファレンスのリンク先はエンジンごとに別サイトなので、
					// このプロジェクトの種別で切り替える
					...mkTagPickItems(this.is_blues),

					{kind: QuickPickItemKind.Separator, label: ''},

					...o.aQuickPickMac
					.map(({label, description, uri})=> ({
						label, description, uri: Uri.parse(uri),
					})),

					{kind: QuickPickItemKind.Separator, label: ''},

					...o.aQuickPickPlg
					.map(({label, description, uri})=> ({
						label, description, uri: Uri.parse(uri),
					})),
				];

				this.#mExt2Snip = new Map(o.aExt2Snip);

				// 言語サーバーは走査のたびに haDiag を足し直すので、変わったら送り返す
				const haDiagFont = this.#optFont.updDiag(o.InfFont);
				if (JSON.stringify(haDiagFont) !== JSON.stringify(this.#haDiagFont)) {
					this.#haDiagFont = haDiagFont;
					void this.reqPrj2LSP({cmd: 'upd_diag', haDiag: this.#haDiag});
				}
			}	break;

			case 'hover.res':
				this.#hFp2AHoverProc[o.fp]?.shift()?.(o);	break;
		}
	}
	//MARK: 文字コードチェック（オマケでLSPに渡すファイルデータを連想配列に）
	#chkChrCd(fp: FULL_PATH, pp2s?: T_PP2SNSTR) {
		const td = workspace.textDocuments.find(v=> normFp(v.uri.fsPath) === fp);
		const pp = this.#pc.fp2pp(fp);
		const str = REG_SCRIPT.test(fp) ?td?.getText() :undefined;
		let cc: string;
		if (str) {		// 「開いた sn」のみが来る？
			if (pp2s) pp2s[pp] = str;
			cc = td?.encoding ?? '';	// Encoding で UNICODE でも詳細が取れる
		}
		else {
			const buf = readFileSync(realFp(fp));
			if (pp2s) pp2s[pp] = buf.toString('utf-8');
			cc = buf.length === 0 ?'ASCII' :<string>Encoding.detect(buf);
		}
		// eslint-disable-next-line @typescript-eslint/no-dynamic-delete
		if (/(UTF8|ASCII)$/i.test(cc)) {delete this.#haDiagChrCd[fp]; return}
			// td?.encoding が小文字「utf8」なので

		// 同じ警告は削除
		// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
		const {mes, sev} = hDiagL2s.文字コード異常!;
		this.#haDiagChrCd[fp] = [{mes: l10n.t(mes).replace('$', cc), sev}];
	}
		get #haDiag() {return {
			...this.#haDiagFn,
			...this.#haDiagFont,
			...this.#haDiagChrCd,
		}}

	//MARK: ホバーイベント始動
	//	この後 cmd:hover -> LSP -> cmd:hover.res）
	#hFp2AHoverProc: {[fp: FULL_PATH]: ((o: T_S2L_hover_res)=> void)[]} = {};
	provideHover(doc: TextDocument, pos: Position): ProviderResult<Hover> {
		const fp = normFp(doc.uri.fsPath);
		const {promise, resolve, reject} = Promise.withResolvers<Hover | null>();
		(this.#hFp2AHoverProc[fp] ??= []).push(({value})=> {
			if (! value) {resolve(null); return}	// 表示するものがない

			const a = value.split(/(?=\n---\n)/);
// console.log(`fn:Project.ts hover.res 受信 len:${String(a.length)} o:${value}:`);
			if (a.length !== 3) {
				const ms = new MarkdownString(value);
				ms.isTrusted = true;
			//	ms.supportHtml = true;
				resolve(new Hover(ms));
				return;
			}

			// 中央部分のみ置換。SQLジャンクション的なものの対策
			const [args='', ...detail] = a;
			new AsyncReplace(detail.join('')).replaceAll(
				/<!-- ({.+?}) -->/g,
				async (e1: string)=> {
const {name, val} = <{name: string, val: string}>JSON.parse(e1.slice(5, -4));
const ppImg = this.#cfg.searchPath(val, SEARCH_PATH_ARG_EXT.SP_GSM);
const uriImg = this.#pc.uri4pp(ppImg);
// console.log(`fn:Project.ts   uriImg=${String(uriImg)}`);

const srcEx = `${String(uriImg)}|width=${String(this.#whThumbnail)}|height=${String(this.#whThumbnail)}`;
// console.log(`fn:Project.ts   srcEx =${srcEx}`);

const {width, height} = await imageSizeFromFile(uriImg.fsPath);
// console.log(`fn:Project.ts   w:${String(width)} h:${String(height)}`);

const exImg = encodeURIComponent(JSON.stringify([uriImg]));
	// これが file で下が parse なのは動作と以下資料から
	// visual studio code - How to open a file externally using built-in commands? - Stack Overflow https://stackoverflow.com/questions/72194573/how-to-open-a-file-externally-using-built-in-commands
	// Opening folders in Visual Studio Code from an extension | Elio Struyf https://www.eliostruyf.com/opening-folders-visual-studio-code-extension/

return `- ${name} = ${val} (${String(width)}x${String(height)}) [${l10n.t('View file')}](${String(uriImg)} "${l10n.t('View file')}") [${l10n.t('Show in sidebar')}](${
	String(Uri.parse(`command:revealInExplorer?${exImg}`))
} "${l10n.t('Show in sidebar')}")
[${l10n.t('Open folder')}](${
	String(Uri.parse(`command:revealFileInOS?${exImg}`))
} "${l10n.t('Open folder')}")  \n`
//	+ `<img src="${vfpImg}?t=${timestamp}" title="${val}" width="${this.#whThumbnail}" height="${this.#whThumbnail *height /width}">`;
	// TODO: 画像ファイルを更新してもサムネイルが更新されない
//	+ `![${val}](${srcEx}?t=${timestamp} "${val}")`;
+ `![${val}](${srcEx} "${val}")`;

				}
			)
			.then(ar=> {
				const ms = new MarkdownString(args + ar.toString());
				ms.isTrusted = true;
			//	ms.supportHtml = true;
// console.log(`fn:Project.ts Hover 最終文字列=${ms.value}`);
				resolve(new Hover(ms));
			})
			.catch((e: unknown)=> {console.error(e); reject()});
		});

		void this.reqPrj2LSP({cmd: 'hover', fp, pos});
			// 【file:///Users/...】 LSPの doc 特定で使う

		return promise;
	}
		readonly	#whThumbnail = 200;


	#is_blues	: boolean | undefined;
	/**
	 * BlueSNovel のプロジェクトか（false なら SKYNovel）。
	 * web.ts の import 先が途中で変わることは普通ないので、一度調べて覚える
	 */
	get is_blues(): boolean {
		this.#is_blues ??= isBluesPrj(this.#pc.PATH_WS);
		return this.#is_blues;
	}

	#aPickItems	: QuickPickItemEx[] = [];
	openReferencePallet() {
		window.showQuickPick<QuickPickItemEx>(this.#aPickItems, {
			placeHolder			: l10n.t('Which reference do you want to open?'),
			matchOnDescription	: true,
		})
		.then(q=> {if (q?.uri) openURL(q.uri, this.#pc.PATH_WS);});
	}


	//MARK: ビューオープン
	opView(uri: Uri) {this.#ps.pnlWVFolder.open(uri)}


	//MARK: ボタンの処理
	// ⚠️ 配列の添字は aTiFlat の並びと一致させること。
	// eDevTreeView の Pack より前の7行に、Pack配下7行が続く（全14個）
	static	readonly	#aNOP		: BtnEnable[]	= Array<BtnEnable>(14).fill('');
	static	readonly	#aALL_OFF	: BtnEnable[]	= Array<BtnEnable>(14).fill('_off');
	readonly	#hPush2BtnEnable = new Map<PrjBtnName, BtnEnable[]>([
		['Crypto',		Project.#aNOP],
		['SwitchEngine',	Project.#aALL_OFF.with(4, '')],
		['TaskWeb',		Project.#aALL_OFF.with(2, '').with(5, 'Stop')],
		['TaskWebDbg',	Project.#aALL_OFF.with(2, '').with(5, 'Stop')],
		['TaskWebStop',	Project.#aNOP],
	//	['TaskApp',		Project.#aALL_OFF.with(2, '').with(6, 'Stop')],
	//	['TaskAppDbg',	Project.#aALL_OFF.with(2, '').with(6, 'Stop')],
			// NOTE: Stop 実装方法策定中につき無効化中
		['TaskAppDbgStop',	Project.#aNOP],
	]);
	async #onBtn(ti: TreeItem, btn_nm: PrjBtnName, cfg: TREEITEM_CFG) {
		// 停止・設定画面・暗号化は npm を使わないので、環境確認の結果に関わらず受け付ける
		if (! btn_nm.endsWith('Stop') && ! SET_CMD_NO_NPM.has(btn_nm)
		&& ! ActivityBar.chkNpm()) return;

		// 値を壊してボタン消去など
		const aBtnEnable = this.#hPush2BtnEnable.get(btn_nm) ?? Project.#aALL_OFF;
		this.#aTiFlat.forEach((ti, i)=> {
			if (! ti.contextValue) return;	// 隠している行はそのまま

			ti.contextValue += aBtnEnable[i] ?? '';
			this.emPrjTD.fire(ti);
		});

		if (btn_nm === 'TaskWebStop' || btn_nm === 'TaskAppStop') {
			await this.#onBtn_sub(ti, btn_nm, cfg, ()=> { /* empty */ });
			return;
		}
		await window.withProgress({
			location	: ProgressLocation.Notification,
			title		: typeof ti.label === 'string'
						? ti.label :ti.label?.label,
			cancellable	: false,
		}, prg=> new Promise(done=> {
			const iconPath = ti.iconPath;
			ti.iconPath = new ThemeIcon('sync~spin');

			void this.#onBtn_sub(ti, btn_nm, cfg, (timeout = 4000)=> {
				ti.iconPath = iconPath;

				for (const ti of this.#aTiFlat) {
					const tc = ti.contextValue;
					// 末尾の空白は enableBtn(false) が足したもの。実行中に無効化されても
					// 接尾辞は外し、空白は残す
					if (tc) ti.contextValue = tc.replace(/(?:_off|Stop)( *)$/, '$1');
					this.emPrjTD.fire(ti);
				}	// 値を戻してボタン表示

				prg.report({message: l10n.t('Done'), increment: 100});
				setTimeout(()=> done(0), timeout);
			})
		}));
	}
	async #onBtn_sub(ti: TreeItem, btn_nm: PrjBtnName, cfg: TREEITEM_CFG, done: (timeout?: number)=> void, isPackStarted = false) {
		// 切り替えの途中の素材で、パッケージを作らない
		if (btn_nm.startsWith('Pack') && ! isPackStarted && this.#pc.isBusy) {this.#pc.warnBusy(); done(0); return}
		if (btn_nm.startsWith('Pack') && ! isPackStarted && isMask(this.#pc.PATH_WS) && await window.showWarningMessage(l10n.t('The project is still masked. Make the package with masked text and images?'), {modal: true}, l10n.t('Yes')) !== l10n.t('Yes')) {done(0); return}
		// 完了（done）まで処理中にする。タスクが終わった後の処理の間も、切り替えを受けない
		if (btn_nm.startsWith('Pack') && ! isPackStarted) {
			if (this.#pc.isBusy) {this.#pc.warnBusy(); done(0); return}	// 確認を待つ間に始まった

			this.#pc.packing = true;
			const end = (timeout?: number)=> {this.#pc.packing = false; done(timeout)};
			try {await this.#onBtn_sub(ti, btn_nm, cfg, end, true)}
			catch (e) {end(0); throw e}
			return;
		}

		let cmd = '';	// 作業フォルダは cd ではなく ShellExecution の cwd で渡す（下）
		if (btn_nm === 'SnUpd_waited') {
			// package.json の依存を minor まで更新。拡張機能内に npm-check-updates を
			// バンドルせず、ユーザーに見えるタスクターミナルで npx 実行する
			cmd += `npx --yes npm-check-updates@22 -u --target minor ${statBreak} `;
		}
		// メイン処理
		// Node.js 無しでも暗号化は切り替えられる。旧テンプレの npm run は飛ばす
		if (cfg.npm && ! (ActivityBar.isNoNpm && btn_nm.startsWith('Crypto'))) cmd += cfg.npm;
		switch (btn_nm) {	// タスク前処理
			case 'SnUpd':
				try {
					await this.#termDbgSS();
					try {
						await this.actBar.updPrjFromTmp(this.#pc.PATH_WS);
					}
					finally {
						// updPrjFromTmp が vite.electron.config.ts をテンプレ版（非暗号化）で
						// 上書きするため、暗号化モード中のプロジェクトはここで再パッチする。
						// 途中で失敗しても上書き済みのことがあるので、必ず行う
						if (this.#isCryptoMode && this.#pc.IS_NEW_TMP) this.#patchViteElectronPublicDir(true);
						this.#migElectron();
					}
					// package.json の更新（ncu 相当）は SnUpd_waited のタスク内で行う
					await this.#onBtn_sub(ti, 'SnUpd_waited', cfg, done);
				} catch (e) {
					if (e instanceof CancellationError) {done(0); return}	// 取り消しは通知済み

					const mes = 'fn:Project.ts onBtn_sub SnUpd ';
					console.error(`${mes}e:%o`, e);
					window.showErrorMessage(l10n.t('An error occurred while updating the base'), {detail: mes+ String(e), modal: true});

					done(0);
				}
				return;

			case 'SnUpd_waited':	break;	// Promise待ち後

			case 'PrjSet':	this.#ps.open();	done(0);	return;

			case 'Crypto':
				try {
					const ans = await window.showInformationMessage(l10n.t('Toggle encryption (on / off)?'), {modal: true}, l10n.t('Yes'));
					if (ans !== l10n.t('Yes')) {done(0); return}

					if (! await this.#pc.atomic(async ()=> {
						await this.#termDbgSS();
						try {await this.#tglCryptoMode()}
						catch (e) {
							// 途中で失敗したら元の状態へ戻す。設定や素材が半分だけ切り替わったままにしない
							await this.#tglCryptoMode().catch((e2: unknown)=> {console.error('fn:Project.ts onBtn_sub Crypto restore %o', e2)});
							throw e;
						}
					})) {done(0); return}
					await this.#onBtn_sub(ti, 'Crypto_waited', cfg, done);
				} catch (e) {
					const mes = 'fn:Project.ts onBtn_sub Crypto ';
					console.error(`${mes}e:%o`, e);
					window.showErrorMessage(l10n.t('An error occurred during encryption'), {detail: mes+ String(e), modal: true});
					this.#dspCryptoMode();	// 途中で失敗しても、表示は実際の状態に合わせる

					done(0);
				}
				return;
			case 'Crypto_waited':	break;	// Promise待ち後

			case 'SwitchEngine':{
				const toBlues = ! this.is_blues;
				try {
					let dirty = '';
					try {
						dirty = execFileSync('git', ['status', '--porcelain'], {cwd: this.#pc.PATH_WS, encoding: 'utf8'});
					}
					catch { /* gitが無い・未初期化などは確認できないだけなので無視 */ }

					const nmTo = toBlues ?'BlueSNovel' :'SKYNovel';
					const ans = await window.showWarningMessage(
						l10n.t('Switch the project to {0}?', nmTo),
						{modal: true, detail: l10n.t('Dependencies, import targets and build settings will be rewritten. Use git to revert.')
							+(dirty.trim() ?'\n\n⚠️ '+ l10n.t('There are uncommitted changes. We recommend committing first.') :'')},
						l10n.t('Yes'),
					);
					if (ans !== l10n.t('Yes')) {done(0); return}

					await this.#termDbgSS();
					await this.#switchEngine(toBlues);
					this.#dspSwitchEngineLabel();
					await this.#onBtn_sub(ti, 'SwitchEngine_waited', cfg, done);
				} catch (e) {
					if (e instanceof CancellationError) {done(0); return}	// 取り消しは通知済み

					const mes = 'fn:Project.ts onBtn_sub SwitchEngine ';
					console.error(`${mes}e:%o`, e);
					window.showErrorMessage(l10n.t('An error occurred while switching to {0}', toBlues ?'BlueSNovel' :'SKYNovel'), {detail: mes+ String(e), modal: true});

					done(0);
				}
				return;
			}
			case 'SwitchEngine_waited':	break;	// Promise待ち後（npm i タスク）

			case 'TaskWebDbg':
			case 'TaskAppDbg':
				await this.#termDbgSS();
				this.#onDidTermDbgSS = ()=> {
					this.#onDidTermDbgSS = ()=> { /* empty */ };
					done(0);
				};
				await debug.startDebugging(
					this.wsFld,
					`${btn_nm === 'TaskWebDbg' ?'web' :'app'}デバッグ`,
				);
				return;

			case 'TaskWebStop':
			case 'TaskAppStop':
				await this.#termDbgSS();	done(0);	return;

			case 'PackWin':
			case 'PackWin32':
			case 'PackMac':
			case 'PackMacArm64':
			case 'PackMacUniv':
			case 'PackLinux':
				await this.#termDbgSS();
				// 過去のビルドで 26.0.15 固定になったプロジェクトを引き上げる。足りている場合は
				// 実行しない（package.json の指定が下限の値に書き戻されるため）。
				// 下限まで指定するのは、bun はロック済みの版が範囲を満たすと再解決しないため
				// （`@26` では上がらない）。引用符は Windows の cmd.exe で `^` が消えないように
				if (needInstEB(readFileSync(this.#pc.PATH_WS +'/package.json', 'utf8'))) {
					cmd = `npm i -D "electron-builder@^26.18.0" ${statBreak} ${cmd}`;
				}
				break;

			case 'PackFreem':{
				await this.#termDbgSS();

				let find_ng = false;
				treeProc(this.#pc.PATH_PRJ, fp=> {
					if (find_ng || ! fp.endsWith('.svg')) return;

					find_ng = true;
					window.showErrorMessage(
						l10n.t('svg files are not allowed on Freem!. Please replace them with png or similar.'), l10n.t('Open folder'), 'Online Converter',
					)
					.then(async ans=> {switch (ans) {
						case l10n.t('Open folder'):
							await revealInOS(fp);	break;
						case 'Online Converter':
							await env.openExternal(Uri.parse('https://cancerberosgx.github.io/demos/svg-png-converter/playground/'));
							break;
					}});
				});
				// eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
				if (find_ng) {done(); return}
			}	break;
		}

		// Windowsでの PowerShell スクリプト実行ポリシーについて警告
		switch (btn_nm) {
			case 'PackWin':
			case 'PackWin32':
				if (! is_win) break;
				try {
					if (! /(Restricted|AllSigned)/.test(
						execFileSync('powershell', ['-NoProfile', '-Command', 'Get-ExecutionPolicy'])
						.toString()
					)) break;
						// シェルを介さず、読み取り専用のコマンドだけを直接実行する
				}
				catch (e) {console.error('fn:Project.ts Get-ExecutionPolicy %o', e); break}	// 確認できないだけ

				done();
				await window.showErrorMessage(l10n.t('In PowerShell opened as administrator, change the execution policy to RemoteSigned or similar.\nExample: Set-ExecutionPolicy RemoteSigned'), {modal: true}, l10n.t('Open reference site'))
				.then(async a=> {if (a) await env.openExternal(Uri.parse('https://qiita.com/Targityen/items/3d2e0b5b0b7b04963750'));});
				return;
		}

		const task_type = cfg.task_type ?? 'Pkg';
		const t = new Task(
			newTaskDef(PRE_TASK_TYPE + task_type),
			this.wsFld,
			cfg.label,		// UIに表示
			'SKYNovel',		// source
			new ShellExecution(cnvPM(cmd || 'cd .'), {cwd: this.#pc.PATH_WS}),
		);
		this.hOnEndTask.set(task_type, ()=> done());
		switch (btn_nm) {	// タスク後処理
			//case 'SnUpd':	// ここには来ない
			case 'SnUpd_waited':	// Promise待ち後
				this.hOnEndTask.set(task_type, ()=> {this.getLocalSNVer(); done()});
				break;

			case 'Crypto_waited':
				this.hOnEndTask.set(task_type, ()=> {this.#dspCryptoMode(); done()});
				break;

			case 'SwitchEngine_waited':
				this.hOnEndTask.set(task_type, ()=> {
					this.getLocalSNVer();
					this.#dspCryptoMode();
					void window.showInformationMessage(
						l10n.t('Switching is complete. Reload the window to apply it.'),
						l10n.t('Reload window'),
					).then(a=> {if (a) void commands.executeCommand('workbench.action.reloadWindow');});
					done();
				});
				break;

			case 'PackWin':
			case 'PackWin32':
			case 'PackMac':
			case 'PackMacArm64':
			case 'PackMacUniv':
			case 'PackLinux':
				if (this.#ps.is体験版) break;	// 後処理なし。完了は上で登録した処理で

				this.hOnEndTask.set(task_type, ()=> void (async ()=> {
	const pathPkg = <FULL_PATH>(this.#pc.PATH_WS +'/build/package');
	let path: string | undefined;
	try {
		// アップデート用ファイル作成
		const oPkg = <T_PKG_JSON>await readJson(this.#pc.PATH_WS +'/package.json', {encoding: 'utf8'});

		const pathUpd = <FULL_PATH>(pathPkg +'/update');
		const fnUcJs = pathUpd +'/_index.json';
		// eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
		let oUc = existsSync(fnUcJs)
			? await readJson(fnUcJs, {encoding: 'utf8'})
			: {};

//console.log(`fn:Project.ts line:492 pkg ver:${oPkg.version}: @${btn_nm.slice(4, 7)}@`);
		const isMacBld = btn_nm.slice(4, 7) === 'Mac';
		const isLinBld = btn_nm.slice(4, 7) === 'Lin';
		const fnYml = pathPkg +`/latest${
			isMacBld ?'-mac' :isLinBld ?'-linux' :''
		}.yml`;
		if (! existsSync(fnYml)) throw l10n.t('The required file was not generated');
		const sYml = await readFile(fnYml, {encoding: 'utf8'});
		const mv = /version: (.+)/.exec(sYml);
		if (! mv) throw l10n.t('[Pack...] version not found in .yml');
		const ver = mv[1];
//console.log(`fn:Project.ts line:499 ver=${ver}= eq=${oPkg.version == ver}`);
		// eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
		if (oUc.version !== ver || oUc.name !== oPkg.name) {
			oUc = {};
			await remove(pathUpd);
			await mkdirs(pathUpd);
		}
		// eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
		oUc.version = oPkg.version;
		// eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
		oUc.name = oPkg.name;

		const mp = /path: (.+)/.exec(sYml);
		if (! mp) throw l10n.t('[Pack...] path not found in .yml');
		// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
		path = mp[1]!;

		const ms = /size: (.+)/.exec(sYml);
		if (! ms) throw l10n.t('[Pack...] size not found in .yml');
		const size = Number(ms[1] ?? NaN);

		const mc = /sha512: (.+)/.exec(sYml);
		if (! mc) throw l10n.t('[Pack...] sha512 not found in .yml');
		const sha512 = mc[1] ?? '';
		const cn = encStrBase64(this.#encry.uuidv5(sha512));

		const ma = /-(\w+)\.\D/.exec(path);
			// https://regex101.com/r/yH7nLk/1	13 steps, 0.0ms
		if (! ma) throw l10n.t('arch not found in path');
		// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
		const arch = ma[1]!;

		const key = (isMacBld ?'darwin' :isLinBld ?'linux' :'win32') +'_'+ arch;
		// eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
		oUc[key] = {path, size, sha512, cn,};
		await outputJson(fnUcJs, oUc, {spaces: '\t'});

		// 古い（暗号化ファイル名）更新ファイルを削除
		const REG_OLD_SAMEKEY = new RegExp('^'+ key +'-');
		const aDel: Promise<void>[] = [];
		foldProc(pathUpd, (fp, nm)=> {
			if (REG_OLD_SAMEKEY.test(nm)) aDel.push(remove(fp));
		}, ()=> { /* empty */ });
		await Promise.all(aDel);

		// （暗号化ファイル名）更新ファイルをコピー
		await copy(pathPkg +'/'+ path, pathUpd +'/'+ key +'-'+ cn);
			// ランダムなファイル名にしたいがkeyは人に分かるようにして欲しい、
			// という相反する要望を充たすような
			// 既存ファイル削除にも便利
	} catch (e: unknown) {
		console.error(e);
		void window.showErrorMessage(l10n.t('Failed to build the package for {0}…{1}', cfg.label, String(e)));
		done();
		return;
	}
	done();

	// 通知の応答待ちで done() が遅延しないよう、アイコンを戻した後に非同期で表示する
	const pathBld = path;
	void window.showInformationMessage(
		l10n.t('Built the package for {0}', cfg.label),
		l10n.t('Open output folder'),
	).then(async a=> {if (a) await revealInOS(<FULL_PATH>(pathPkg +'/'+ pathBld))});
				})());
				break;

			case 'PackFreem':	this.hOnEndTask.set(task_type, ()=> {
				const fail = (e: unknown)=> {
					console.error('fn:Project.ts PackFreem %o', e);
					void window.showErrorMessage(l10n.t('Failed to export {0}…{1}', cfg.label, String(e)));
					done();
				};
				const cwd = `${this.#pc.PATH_WS}/${
					this.#isCryptoMode ?FLD_CRYPT_DOC :'doc'
				}/`;
				const fn_out = `${basename(this.#pc.PATH_WS)}_1.0freem.zip`;
				const fp_out = <FULL_PATH>`${this.#pc.PATH_WS}/build/package/${fn_out}`;
				const aSrc = <const>[
					[cwd +'web.htm', 'index.html'],
					[this.#pc.PATH_WS +'/build/include/readme.txt', 'readme.txt'],
				];
				const lost = aSrc.find(([fp])=> ! existsSync(fp));
				if (lost) {fail(l10n.t('File not found {0}', lost[0])); return}

				ensureDirSync(this.#pc.PATH_WS +'/build/package');
				const arc = new archiver.ZipArchive({zlib: {level: 9}});
				for (const [fp, name] of aSrc) arc.append(createReadStream(fp), {name});
				arc.glob('web.js', {cwd})
				.glob('web.*.js', {cwd})
				.glob('prj/**/*', {cwd})
				.glob('favicon.ico', {cwd});

				const ws = createWriteStream(fp_out);
				pipeline(arc, ws)
				.then(()=> {
					done();
					void window.showInformationMessage(
						l10n.t('Exported in Freem! format ({0})', fn_out),
						l10n.t('Open output folder'),
					).then(a=> {if (a) void revealInOS(fp_out)});
				})
				.catch(fail);
				void arc.finalize();	// zip圧縮実行
			});
				break;
		}
		// プロセスが起動せずに終わると、完了処理（onDidEndTaskProcess）が来ない
		const isMine = (e: {execution: {task: Task}})=> e.execution.task.definition.task === t.definition.task;
		let ran = false;
		const aD = [
			tasks.onDidEndTaskProcess(e=> {if (isMine(e)) ran = true}),
			tasks.onDidEndTask(e=> {
				if (! isMine(e)) return;

				setTimeout(()=> {
					for (const d of aD) d.dispose();
					if (! ran) done(0);
				}, 1000);
			}),
		];
		await tasks.executeTask(t)
		.then(
			re=> this.#pc.hTaskExe.set(btn_nm, re),
			(e: unknown)=> {	// 起動に失敗すると完了イベントは来ない
				console.error(`fn:Project onBtn_sub() rj:${String(e)}`);
				for (const d of aD) d.dispose();
				done(0);
			}
		);
	}


	//MARK: 廃止した「暗号化しないフォルダ」の後始末
	// 該当フォルダは暗号化版に平文のコピーがある。素材の内容は変わらないので
	// 作り直されないため、消して #initCrypto に暗号化させる
	#delPlainCopy() {
		const fp = `${this.#pc.PATH_PRJ}prj.json`;
		try {
			const o = <{code?: {[fld_nm: string]: boolean}}>readJsonSync(fp);
			const a = Object.entries(o.code ?? {}).filter(([nm, v])=> v && /^(?!\.\.?$)[^/\\]+$/.test(nm));
			if (a.length === 0) return;

			for (const [nm] of a) removeSync(this.#PATH_CRYPT + nm);
			delete o.code;
			writeFileSync(fp, JSON.stringify(o, null, '\t'));
		}
		catch (e: unknown) {console.error('fn:Project.ts #delPlainCopy %o', e)}
	}


	//MARK: 暗号化
	async #initCrypto() {
		const aEnc: Promise<void>[] = [];
		const fnc: (fp: string)=> void = this.#isCryptoMode
			? fp=> {
				const uri = Uri.file(fp);
				if (this.#diff.isDiff(uri)) aEnc.push(this.#encFile(uri));
			}
			: fp=> {
				const uri = Uri.file(fp);
				this.#diff.isDiff(uri);
			};
		const sPp = new Set<string>;
		treeProc(this.#pc.PATH_PRJ, fp=> {
			sPp.add(this.#pc.fp2pp(fp));
			fnc(fp);
		});

		// 監視が取りこぼした削除の分。元が無い暗号化版はアプリに同梱されてしまう
		for (const pp of this.#diff.keysPP) {
			// treeProc が見ない種類のファイルもあるので、無い時は実体を確かめる
			if (sPp.has(pp.normalize('NFC')) || findFp(this.#pc.PATH_PRJ, pp)) continue;

			const cn = this.#diff.get(pp)?.cn;
			if (cn) aEnc.push(remove(this.#PATH_CRYPT + cn));
			this.#diff.del(pp);
		}
		await Promise.all(aEnc);	// #encFile は失敗を投げない
		await this.#diff.save();
	}
	//MARK: （必要なら）ファイルを暗号化する
	async #encIfNeeded(uri: Uri) {
		// isDiff() を必ず処理したいので先に
		if (this.#diff.isDiff(uri) && this.#isCryptoMode) await this.#encFile(uri);
		await this.#diff.save();
	}


	readonly	#aRepl;
	// vite.electron.config.ts の publicDir を doc ⇔ doc_crypto に切り替える。
	// updPrjFromTmp（ベース更新）がこのファイルをテンプレ版（doc）で
	// 上書きしてしまうため、暗号化モード中のプロジェクトでは更新後に
	// 再適用する必要がある（#tglCryptoMode と同じ処理を共通化）
	#patchViteElectronPublicDir(toCrypto: boolean) {
		return replaceFile(
			<FULL_PATH>(this.#pc.PATH_WS +'/vite.electron.config.ts'),
			toCrypto
				? /publicDir: '\.\.\/\.\.\/doc'/
				: new RegExp(`publicDir: '\\.\\.\\/\\.\\.\\/${FLD_CRYPT_DOC}'`),
			toCrypto ?`publicDir: '../../${FLD_CRYPT_DOC}'` :'publicDir: \'../../doc\'',
		);
	}
	async #tglCryptoMode() {
		this.#isCryptoMode = ! this.#isCryptoMode;
		this.#cfg.setCryptoMode(this.#isCryptoMode);
		if (! this.#isCryptoMode) {
			// to 暗号化解除
			await remove(`${this.#pc.PATH_WS}/${FLD_CRYPT_DOC}/`);

			await remove(this.#pc.PATH_PLG_PRE);

			// ビルド関連：SKYNovelが見に行くプロジェクトフォルダ名変更
			for (const url of this.#aRepl) replaceFile(
				<FULL_PATH>(this.#pc.PATH_WS +'/'+ url),
				/\(hPlg, {.+?}\);/,
				'(hPlg);',
			);
			// ビルド関連：パッケージするフォルダ名変更
			if (this.#pc.IS_NEW_TMP) {
				this.#patchViteElectronPublicDir(false);
				replaceFile(
					<FULL_PATH>(this.#pc.PATH_WS +'/vite.config.ts'),
					new RegExp(`publicDir: '${FLD_CRYPT_DOC}'`),
					'publicDir: \'doc\'',
				);
			}
			else {
				replaceFile(
					<FULL_PATH>(this.#pc.PATH_WS +'/package.json'),
					new RegExp(`${FLD_CRYPT_DOC}\\/`, 'g'),
						// (new RegExp('\')) の場合は、バックスラッシュは２つ必要
					'doc/',
				);
				replaceFile(
					<FULL_PATH>(this.#pc.PATH_WS +'/core/wds.config.js'),
					new RegExp(`\\/${FLD_CRYPT_DOC}'`, 'g'),
						// (new RegExp('\')) の場合は、バックスラッシュは２つ必要
					'/doc\'',
				);
				replaceFile(
					<FULL_PATH>(this.#pc.PATH_WS +'/core/webpack.config.js'),
					new RegExp(`'\\/${FLD_CRYPT_DOC}`, 'g'),
						// (new RegExp('\')) の場合は、バックスラッシュは２つ必要
					'\'/doc',
				);
			}
			await this.#updPlugin();

			return;
		}

		// to 暗号化
		await mkdirs(this.#PATH_CRYPT);

		// ビルド関連：SKYNovelが見に行くプロジェクトフォルダ名変更
		for (const url of this.#aRepl) replaceFile(
			<FULL_PATH>(this.#pc.PATH_WS +'/'+ url),
			/\(hPlg\);/,
			'(hPlg, {cur: \'prj/\', crypto: true, dip: \'\'});',
		);
		// ビルド関連：パッケージするフォルダ名変更
		if (this.#pc.IS_NEW_TMP) {
			this.#patchViteElectronPublicDir(true);
			replaceFile(
				<FULL_PATH>(this.#pc.PATH_WS +'/vite.config.ts'),
				/publicDir: 'doc'/,
				`publicDir: '${FLD_CRYPT_DOC}'`,
			);
			// アイコンは任意。無いプロジェクトで、切り替えを途中で止めない
			const fnIcon = this.#pc.PATH_WS +'/doc/icon.png';
			if (existsSync(fnIcon)) await copy(fnIcon, this.#pc.PATH_WS +`/${FLD_CRYPT_DOC}/icon.png`);
		}
		else {
			replaceFile(
				<FULL_PATH>(this.#pc.PATH_WS +'/package.json'),
				/doc\//g,
				`${FLD_CRYPT_DOC}/`,
			);
			replaceFile(
				<FULL_PATH>(this.#pc.PATH_WS +'/core/wds.config.js'),
				/\/doc'/g,
				`/${FLD_CRYPT_DOC}'`,
			);
			replaceFile(
				<FULL_PATH>(this.#pc.PATH_WS +'/core/webpack.config.js'),
				/'\/doc/g,
				`'/${FLD_CRYPT_DOC}`,
			);
			await Promise.allSettled([
				copy(
					this.#pc.PATH_WS +'/doc/web.htm',
					this.#pc.PATH_WS +`/${FLD_CRYPT_DOC}/web.htm`
				),
				copy(
					this.#pc.PATH_WS +'/doc/app.js',
					this.#pc.PATH_WS +`/${FLD_CRYPT_DOC}/app.js`
				),
				copy(
					this.#pc.PATH_WS +'/doc/app/icon.png',
					this.#pc.PATH_WS +`/${FLD_CRYPT_DOC}/app/icon.png`
				),
				copy(
					this.#pc.PATH_WS +'/doc/app/index.htm',
					this.#pc.PATH_WS +`/${FLD_CRYPT_DOC}/app/index.htm`
				),
			]);
		}
		// ビルド関連：プラグインソースに埋め込む
		//	BlueSNovelはgetStKの消費先が無いため専用テンプレを使う（CmnLib.ts IPluginInitArgBlues参照）
		replaceFile(
			<FULL_PATH>(this.ctx.extensionPath +`/dist/snsys_pre${this.is_blues ?'_blues' :''}.js`),
			/[^\s=]+\.tstDecryptInfo\(\)/,
			this.#encry.strHPass,
			true,
			<FULL_PATH>(this.#pc.PATH_PLG_PRE +`index.${this.#pc.IS_NEW_TMP ?'ts' :'js'}`),
		);
		await this.#updPlugin();

		this.#diff.clear();
		await this.#initCrypto();
	}

	//MARK: SKYNovel⇔BlueSNovel 切替
	// ESMテンプレ（IS_NEW_TMP）だけが対象。呼び出し元（#onBtn_sub 'SwitchEngine'）が
	// hide: true でボタン自体を出さないため、ここでは is_new_tmp を確認しない
	async #swapPkgJsonEngine(toBlues: boolean) {
		const fnPkgJs = <FULL_PATH>(this.#pc.PATH_WS +'/package.json');
		const sPkg = await readFile(fnPkgJs, 'utf8');
		const oPkg = <T_PKG_JSON>parseJson(sPkg, fnPkgJs);
		const fromKey = toBlues ?'@famibee/skynovel_esm' :'@famibee/bluesnovel';
		const toKey   = toBlues ?'@famibee/bluesnovel'   :'@famibee/skynovel_esm';
		if (fromKey in oPkg.dependencies) {
			// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
			const v = oPkg.dependencies[fromKey]!;
			// 参照先の指定は旧エンジンを指しているので持ち越さない（テンプレの版になる）
			if (isRefSpec(v)) void window.showWarningMessage(l10n.t('The engine reference ({0}) will not be carried over; the template\'s version will be used', v));
			else oPkg.dependencies[toKey] = v;
			// eslint-disable-next-line @typescript-eslint/no-dynamic-delete
			delete oPkg.dependencies[fromKey];
		}
		if (oPkg.repository?.url) oPkg.repository.url = toBlues
			? oPkg.repository.url.replace('tmp_esm_uc', 'tmp_blues')
			: oPkg.repository.url.replace('tmp_blues', 'tmp_esm_uc');
			// updPrjFromTmp（ActivityBar.ts）はここのリポジトリ名で取得元テンプレを決める
		await outputFile(fnPkgJs, strPkgJson(oPkg, sPkg));
	}

	// src/**/*.ts・vite*.config.ts の import 先（サブパスはそのまま）を書き換える
	async #replEngineImports(toBlues: boolean) {
		const from = toBlues ?'skynovel_esm' :'bluesnovel';
		const to   = toBlues ?'bluesnovel'   :'skynovel_esm';
		const reg = new RegExp(`@famibee/${from}(?=['"/])`, 'g');
		for (const pattern of [
			`${this.#pc.PATH_WS}/${this.#pc.FLD_SRC}/**/*.ts`,
			`${this.#pc.PATH_WS}/vite*.config.ts`,
		]) for await (const fn of glob(pattern)) replaceFile(<FULL_PATH>fn, reg, `@famibee/${to}`, false);
	}

	// src/main/main.ts の構造差分（パッケージ版アプリの起動方式。tmp_esm_uc/tmp_blues の
	// 現行差分から。該当しなければ書き換えず false を返す＝ブラウザ実行には影響しない
	#switchMainTs(toBlues: boolean): boolean {
		const fnMain = <FULL_PATH>(this.#pc.PATH_WS +`/${this.#pc.FLD_SRC}/main/main.ts`);
		return toBlues
		? replaceRegsFile(fnMain, [
			[
				/if \(! app\.requestSingleInstanceLock\(\)\) app\.quit\(\);\n\nlet guiWin/,
				'if (! app.requestSingleInstanceLock()) app.quit();\n\n'
				+'// パッケージ版はfile://になりfetch()がスキームを受け付けない（prj.json等が読めず起動できない）ため、\n'
				+'//\thttpと同じ扱いのカスタムスキームで開く。app のready前にしか登録できないのでトップレベルで呼ぶ\n'
				+'import {appMain} from \'@famibee/bluesnovel/appMain\';\n'
				+'appMain.registerScheme();\n\nlet guiWin',
			],
			[
				// ⚠️ #replEngineImports() が先に走っているので、この時点で import 先は
				// 既に新エンジン名（bluesnovel）に書き換わっている
				/const \{appMain\} = await import\('@famibee\/bluesnovel\/appMain'\);/,
				'appMain.handleScheme(resolve(__dirname, \'../renderer\'));',
			],
			[
				/else w\.loadFile\(resolve\(__dirname, '\.\.\/renderer\/index\.html'\)\);/,
				'else w.loadURL(\'app://bundle/index.html\');\n\t// else w.loadFile(\'./index.html\');\t\tとかはダメ（2025/01/05）',
			],
		], false)
		: replaceRegsFile(fnMain, [
			[
				// ⚠️ #replEngineImports() が先に走っているので、この時点で import 先は
				// 既に新エンジン名（skynovel_esm）に書き換わっている
				/\/\/ パッケージ版はfile:\/\/になりfetch\(\)がスキームを受け付けない（prj\.json等が読めず起動できない）ため、\n\/\/\thttpと同じ扱いのカスタムスキームで開く。app のready前にしか登録できないのでトップレベルで呼ぶ\nimport \{appMain\} from '@famibee\/skynovel_esm\/appMain';\nappMain\.registerScheme\(\);\n\nlet guiWin/,
				'let guiWin',
			],
			[
				/appMain\.handleScheme\(resolve\(__dirname, '\.\.\/renderer'\)\);/,
				'const {appMain} = await import(\'@famibee/skynovel_esm/appMain\');',
			],
			[
				/else w\.loadURL\('app:\/\/bundle\/index\.html'\);\n\t\/\/ else w\.loadFile\('\.\/index\.html'\);\t\tとかはダメ（2025\/01\/05）/,
				'else w.loadFile(resolve(__dirname, \'../renderer/index.html\'));',
			],
		], false);
	}

	async #switchEngine(toBlues: boolean) {
		// 1. 暗号化中なら解除し、後で（新エンジン判定後に）戻す
		const wasCrypto = this.#isCryptoMode;
		if (wasCrypto) await this.#tglCryptoMode();

		// 2. package.json
		await this.#swapPkgJsonEngine(toBlues);

		// 3. import 先
		await this.#replEngineImports(toBlues);

		// 4. main.ts（パッケージ版アプリの起動方式）
		if (! this.#switchMainTs(toBlues)) void window.showWarningMessage(
			l10n.t('The main.ts rewrite pattern did not match. Please check it manually.'),
			{modal: true, detail: l10n.t('{0}/main/main.ts (does not affect browser execution)', this.#pc.FLD_SRC)},
		);

		// 5. キャッシュ破棄。以降の暗号化判定（snsys_pre_blues・.bin化）がこれを見る
		this.#is_blues = isBluesPrj(this.#pc.PATH_WS);

		// 6. テンプレ取り込み（依存・scripts・vite.electron.config.ts）。
		// 3. で repository.url を直してあるので切替先テンプレから取得される
		try {
			await this.actBar.updPrjFromTmp(this.#pc.PATH_WS);
		}
		catch (e) {
			// ここまでの書き換えは済んでいるので、表示を合わせて知らせる
			this.#dspSwitchEngineLabel();
			this.getLocalSNVer();
			void window.showWarningMessage(l10n.t('Switching the engine is incomplete. package.json and other files have been rewritten. Revert with git, or run "Update base" to finish.'), {modal: true});
			throw e;
		}
		finally {
			this.#migElectron();

			// 7. 再暗号化（is_blues 更新後なので正しいテンプレ・.bin化可否で作り直される）
			// 取り込みに失敗しても、解除した暗号化は戻す
			if (wasCrypto) await this.#tglCryptoMode();
		}
	}


	async #encFile(uri: Uri) {
		const fsp = normFp(uri.fsPath);
		const rfsp = realFp(fsp);	// NFD 名は Windows / Linux で NFC のままだと開けない
		const pp = this.#diff.fp2pp(fsp);
// console.log(`fn:Project.ts #encFile pp=${pp}= =${this.#diff.get(pp)!.cn}`);
		try {
			// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
			const fsp_enc = <FULL_PATH>(this.#PATH_CRYPT + this.#diff.get(pp)!.cn);
			if (! REG_NEEDCRYPTO.test(pp)) {
				await copy(rfsp, fsp_enc, {overwrite: true});
				//.catch((e: any)=> console.error(`enc cp1 ${e}`));
					// ファイル変更時に「Error: EEXIST: file already exists」エラーとなるだけなので
				return;
			}

			if (REG_FULLCRYPTO.test(pp)) {	// この中はSync
				if (pp === 'path.json') {
					await this.#encFile_pathjson(fsp, fsp_enc);
					return;
				}

				const s = await readFile(rfsp, {encoding: 'utf8'});
				await outputFile(fsp_enc, await this.#encry.enc(s));
				return;
			}

			// BlueSNovelは拡張子を秘匿しないため.bin化しない（HDiff.ts参照）
			const u2 = this.is_blues ?fsp_enc :fsp_enc.replace(/\.[^.]+$/, '.bin');
			await ensureFile(u2);	// touch
			await pipeline(
				createReadStream(rfsp),
				new EncryptorTransform(this.#encry, fsp),
				createWriteStream(u2),
			);
		}
		catch (e) {
			console.error(`enc other ${
				e instanceof Error ?e.message :''
			} src:${fsp}`);
		}
	}
		async #encFile_pathjson(fsp: FULL_PATH, fsp_enc: FULL_PATH) {
			const hPath = <T_Fn2Path>await readJson(fsp, {encoding: 'utf8'});
			for (const hExt2N of Object.values(hPath)) {
				for (const [ext, pp] of Object.entries(hExt2N)) {
					if (ext === ':cnt') continue;

					const d = this.#diff.get(<string>pp);
					if (! d) continue;

					hExt2N[ext] = d.cn;
				}
			}
			const s = JSON.stringify(hPath);
			await outputFile(fsp_enc, await this.#encry.enc(s));
		}


	readonly	#REG_PLGADDTAG	= /(?<=\.\s*addTag\s*\(\s*)(["'])(.+?)\1/g;
	#hDefPlg	: T_H_PLGDEF	= {};
	async #updPlugin(build = true) {
		const pathPlg = <FULL_PATH>`${this.#pc.PATH_WS}/${this.#pc.FLD_SRC}/plugin/`;
		if (! existsSync(pathPlg)) {
			await mkdirs(pathPlg);
			this.#build();
			return;
		}

		const h4json	: {[def_nm: string]: number}	= {};
		this.#hDefPlg = {};
		const aP: Promise<void>[] = [];
		foldProc(pathPlg, ()=> { /* empty */ }, nm=> {
			h4json[nm] = 0;

			let path = `${pathPlg}${nm}/index.`;
			if (existsSync(path +'js')) path += 'js'; else
			if (existsSync(path +'ts')) path += 'ts'; else return;

			aP.push((async ()=> {
				const txt = await readFile(path, 'utf8');
				let a;
				// 全ループリセットかかるので不要	.lastIndex = 0;	// /gなので必要
				// eslint-disable-next-line no-cond-assign
				while (a = this.#REG_PLGADDTAG.exec(txt)) {
					// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
					const nm = a[2]!;
					const len_nm = nm.length;
					const idx_nm = this.#REG_PLGADDTAG.lastIndex -len_nm -1;

					let line = 0;
					let j = idx_nm;
					while ((j = txt.lastIndexOf('\n', j -1)) >= 0) ++line;

					const col = idx_nm -txt.lastIndexOf('\n', idx_nm) -1;
					this.#hDefPlg[nm] = {
						uri	: path,
						sl	: line,
						sc	: col,
						el	: line,
						ec	: col +len_nm,
					};
				}
			})());
		});
		await Promise.allSettled(aP);
		await this.reqPrj2LSP({cmd: 'def_plg.upd', hDefPlugin: this.#hDefPlg});

		const sPlgIdx = pathPlg.slice(0, -1);
		await outputJson(sPlgIdx +'.json', h4json);
		if (build) try {
			this.#build();
		} catch (e: unknown) {console.error(`Project updPlugin ${String(e)}`)}

		// 旧式プラグインインデックスを更新
		if (existsSync(sPlgIdx +'.js')) {
			await remove(sPlgIdx +'.js');

			for (const url of this.#aRepl) replaceFile(
				<FULL_PATH>(this.#pc.PATH_WS +'/'+ url),
				/'\.\/plugin\.js';/,
				'\'./plugin.json\';',
			);
		}
	}
	//MARK: vite-plugin-electron 移行に伴う書き換え
	// プロジェクトを開くときと、テンプレ取り込み（ベース更新・エンジン切替）の直後に呼ぶ。
	// 他の書き換えに割り込まれないよう同期で読み書き
	#migElectron() {
		if (! this.#pc.IS_NEW_TMP) return;

		try {
			const fnPkg = this.#pc.PATH_WS +'/package.json';
			const fnMain = this.#pc.PATH_WS +`/${this.#pc.FLD_SRC}/main/main.ts`;
			if (! existsSync(fnMain)) return;

			const sPkg = readFileSync(fnPkg, 'utf8');
			let sMain = readFileSync(fnMain, 'utf8');

			// electron-vite のままの作品は、書き換えると開発起動できなくなる
			const {devDependencies = {}} = <{devDependencies?: {[nm: string]: string}}>parseJson(sPkg, fnPkg);
			if ('vite-plugin-electron' in devDependencies) {
				const ret = migMainTs(sMain);
				if (ret !== sMain) writeFileSync(fnMain, sMain = ret);
			}

			const mes = chkMainTs(sMain, 'vite-plugin-electron' in devDependencies);
			if (mes) void window.showWarningMessage(`${basename(this.#pc.PATH_WS)}：${mes === 'update'
				?l10n.t('main.ts is written for the new build configuration, so development launch fails as it is. Run [Update base]')
				:l10n.t('Part of main.ts could not be rewritten automatically. Fix the `?url&asset` import, the undefined __dirname and require() by hand')
			}`);

			// 実パスで参照するファイルは、build.files に無いとパッケージに入らない
			const ret = addAboutFiles(sPkg, sMain);
			if (ret) writeFileSync(fnPkg, ret);
		}
		catch (e) {console.error('fn:Project.ts migElectron %o', e)}	// 呼び出し元の処理は続ける
	}

	#build = ()=> {
		this.#build = ()=> { /* empty */ };	// onceにする
		// 環境確認と並行して呼ばれるので、npm が使えると分かるまで待つ
		void ActivityBar.whenNpmOk()
		.then(()=> {if (! this.#disposed) this.#runBuild()})
		.catch((e: unknown)=> console.error('Project build() e:%o', e));
	}
	#runBuild() {
		// 起動時にビルドが走るのはこれ
		// 終了イベントは Project.ts の tasks.onDidEndTaskProcess で
		const aCmd: string[] = [];	// statBreak で連結する。作業フォルダは cd ではなく cwd で渡す（下）
		const firstInit = ! existsSync(this.#pc.PATH_WS +'/node_modules');
		if (firstInit) {
			aCmd.push('npm i');		// 自動で「npm i」
			removeSync(this.#pc.PATH_WS +'/package-lock.json');
		}
		// 初回は node_modules/electron がまだ無い。bun は postinstall を走らせず、Electron 本体が
		// 落ちないので、package.json に electron があれば、導入の直後に install.js も走らせる
		// （これが無いと、初回のアプリ版の起動・デバッグが、次にプロジェクトを開き直すまで失敗する）
		const hasElectronDep = firstInit && (()=> {
			try {
				const {dependencies = {}, devDependencies = {}} = <{dependencies?: {[nm: string]: string}, devDependencies?: {[nm: string]: string}}>
					readJsonSync(this.#pc.PATH_WS +'/package.json');
				return 'electron' in dependencies || 'electron' in devDependencies;
			}
			catch {return false}	// 読めなければ、従来どおり（次回起動時に任せる）
		})();
		if (hasElectronDep || existsSync(this.#pc.PATH_WS +'/node_modules/electron')) {
			// Electron本体（100MB超）のダウンロードがpostinstallで完了しないまま
			// node_modules/electron 自体は生成されている場合、以降の npm i / bun i は
			// 「変更なし」と判定して再実行しない（electron-vite はそれを検知できず
			// 起動時に「Electron uninstall」で失敗する）。install.js は導入済みなら
			// 即終了する軽量処理なので、プロジェクトオープン時のこの一本化された
			// 遅延処理でだけ毎回実行して自己修復する
			aCmd.push('node node_modules/electron/install.js');
		}
		// 何も無ければ何もしない命令（cd . は cmd・PowerShell・sh のどれでも通る）
		const cmd = aCmd.length ?aCmd.join(` ${statBreak} `) :'cd .';
		const def = newTaskDef(PRE_TASK_TYPE +'Build');
		const name = l10n.t('Auto build');
		const t = new Task(
			def,
			this.wsFld,
			name,			// UIに表示
			'SKYNovel',		// source
			new ShellExecution(cnvPM(cmd), {cwd: this.#pc.PATH_WS}),
		);

		this.enableBtn(false);
		window.withProgress({
			location	: ProgressLocation.Notification,
			// 初回は node_modules の導入に時間がかかる。終われば通知ごと消える（モーダルだと、終わっても OK を押すまで残った）
			title		: firstInit ?l10n.t('{0}: initializing. Please wait until it finishes.', name) :name,
			cancellable	: false
		}, _prg=> new Promise<void>(done=> {
			const finish = ()=> {
				for (const d of aD) d.dispose();
				this.enableBtn(true);
				done();
			};
			const isMine = (t: Task)=> t.definition.task === def.task;
			const aD = [
				tasks.onDidEndTaskProcess(e=> {if (isMine(e.execution.task)) finish()}),
				// プロセスが起動せずに終わると、上は来ない
				tasks.onDidEndTask(e=> {if (isMine(e.execution.task)) finish()}),
			];

			tasks.executeTask(t).then(
				()=> { /* 終了は onDidEndTaskProcess で受ける */ },
				(e: unknown)=> {console.error('Project build() e:%o', e); finish()},
			);
		}));
	}


	#mExt2ToPath	= new Map<SEARCH_PATH_ARG_EXT, string[]>;
	#getコピー先候補(ext: string): string[] {
		let aコピー先候補: string[] = [];
		for (const [spae, a] of this.#mExt2ToPath.entries()) {
			if (! new RegExp(spae).test(ext)) continue;

			aコピー先候補 = a;
			break;
		}

		return aコピー先候補;
	}

	//MARK: ドロップ処理
	async	drop(td: TextDocument, pos: Position, aUri: Uri[]): Promise<DocumentDropEdit | null | undefined> {
		// td.fileName	=c:\Users\[略]]\doc\prj\mat\main.sn=
		// td.uri.path	=/c:/Users/[略]/doc/prj/mat/main.sn=
		const aFpNew: string[] = [];
		for (const uri of aUri) {
			const {scheme} = uri;
			const fp = normFp(uri.fsPath);
			const ext = extname(fp).slice(1);
//console.log(`fn:Project.ts drop scheme:${scheme} fp:${fp}: uri:${uri.toString()}: fsPath-${uri.fsPath}-`);

			let fpNew = fp;
			const fn_ext = '/'+ basename(fp);
			const aコピー先候補 = this.#getコピー先候補(ext);
			switch (scheme) {
			case 'file':
				if (statSync(fp).isDirectory()) {	// フォルダドロップ
					if (! fp.startsWith(this.#pc.PATH_PRJ)) return null;	// プロジェクト外なら鼻も引っ掛けない

					if (fp === this.#pc.PATH_PRJ +'prj.json') this.#ps.open()
					else this.#ps.pnlWVFolder.open(uri);
				}
				if (! ext) continue;	// 拡張子なしは無視（.gitignore 系も）

				if (fp.startsWith(this.#pc.PATH_PRJ)) break;	// プロジェクト内からのドラッグ

				// プロジェクト外からのドラッグ
				// ファイルコピー
				switch (aコピー先候補.length) {
					case 0:	{	// 候補もなし、スクリプトと同じフォルダにコピー
						fpNew = normFp(Uri.joinPath(td.uri, '..', basename(fp)).fsPath);
					}	break;

					case 1:		// 選ぶまでもなく確定
						// eslint-disable-next-line @typescript-eslint/restrict-plus-operands
						fpNew = <FULL_PATH>(this.#pc.PATH_PRJ + aコピー先候補[0] + fn_ext);
						break;

					default:{
						const ans = await window.showInformationMessage(
							l10n.t('Choose where to copy {0}', basename(fp)),
							...aコピー先候補, l10n.t('Cancel'),
						);
						if (! ans || ans === l10n.t('Cancel')) return null;

						fpNew = <FULL_PATH>(this.#pc.PATH_PRJ + ans + fn_ext);
					}	break;
				}
				await copyFile(fp, fpNew);
				break;

			case 'http':
			case 'https':{	// webブラウザ画像やURLリンクの場合はダウンロード
				if (! ext) continue;	// 拡張子なしは無視（.gitignore 系も）

				// webviewからのドラッグ
				if (this.#ps.pnlWVFolder.isOpend(uri.path)) break;// from WV

				const uriDL = uri.toString();
//console.log(`fn:Project.ts urlDL=${uriDL}=`);
				const res = await fetch(uriDL);
				if (! res.ok) {
					window.showErrorMessage(l10n.t('Download failed. Please copy it locally by hand. uri={0}', uriDL));
					return null;
				}

				let ppNew: string;
				switch (aコピー先候補.length) {
					case 0:		// 候補もなし
						return null;	// サポートしないものとする

				//	case 1:		// 選ぶまでもなく確定
					default:	// 決め打ち
						// eslint-disable-next-line @typescript-eslint/restrict-plus-operands
						ppNew = aコピー先候補[0] + fn_ext;
						break;
				}
				fpNew = <FULL_PATH>(this.#pc.PATH_PRJ + ppNew);
				await writeFile(fpNew, new Uint8Array(await res.arrayBuffer()));

				window.showInformationMessage(l10n.t('Downloaded the asset. path={0}', ppNew));
				// サイドバーに表示
				await commands.executeCommand('revealInExplorer', this.#pc.uri4pp(ppNew));

			}	break;

			default:	return null;
			}

			aFpNew.push(fpNew);
		}

		// スニペット挿入・値部を書き換え
		if (aFpNew.length === 0) return null;
		// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
		const fp = aFpNew[0]!;
		const ext = extname(fp).slice(1);
		const fn = getFn(fp);
		for (const [spae, snip] of this.#mExt2Snip.entries()) {
			if (! new RegExp(spae).test(ext)) continue;

			// 属性値にドロップした場合は、値部を書き換える
			const {range, nm} = this.#getWordRangeAtPosition(td, pos, this.#REG_FIELD);
			if (nm) return {insertText: '', additionalEdit: this.#createWsEd_repVal(td.uri, range, nm, fn)};

			// スニペット挿入
			const sni = snip.replace('...', fn)
			.replaceAll(/\${\d\|([^,]+)\|}/g, '$1');
				// https://regex101.com/r/QAiATp/1
//console.log(`fn:Project.ts sni=${sni}=`);
			return {insertText: new SnippetString(sni)};
		}

		return null;
	}
		#mExt2Snip = new Map<SEARCH_PATH_ARG_EXT, string>;

		readonly	#REG_FIELD	= /(?<=\s)[^\s=[\]]+(?:=(?:[^"'#\s;\]]+|(["'#]).*?\1)?)?/g;	// https://regex101.com/r/1m4Hgp/1 7 matches 95 steps, 0.4ms
		#createWsEd_repVal(uri: Uri, range: Range, nm: string, val: string) {
			const we = new WorkspaceEdit;
			const v2 = /[\s=]/.test(val)
				? /['#]/.test(val) ? `"${val}"` : `'${val}'`
				: val;
			we.replace(uri, range, nm + '=' + v2);
			return we;
		}

		#getWordRangeAtPosition(td: TextDocument, {line, character}: Position, reg: RegExp): {hit: string, range: Range, nm: string, val: string} {
//			if (reg.flags.indexOf('g') === -1) console.log(`fn:LspWs.ts #getWordRangeAtPosition gフラグが必要です`);// TO DO: あとでコメントアウト

			const s = td.getText(new Range(line, 0, line, 9999));
			let e;
			reg.lastIndex = 0;	// /gなので必要
			// eslint-disable-next-line no-cond-assign
			while (e = reg.exec(s)) {
				const [hit] = e, b = reg.lastIndex -hit.length;

				const [nm='', ...v] = hit.split('=');
				const val = v.join('=');

				if (b <= character && character <= reg.lastIndex) return {
					hit,
					range: new Range(line, b, line, reg.lastIndex),
					nm, val,
				};
			}
			return {hit: '', range: new Range(0, 0, 0, 0), nm: '', val: ''};
		}

}
