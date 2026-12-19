/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2018-2026 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

import {cnvPM, docsel, isNewTmp} from './CmnLib';
import {Debugger} from './Debugger';

import {basename} from 'node:path';
import type {DebugConfiguration, DebugAdapterDescriptorFactory, ProviderResult, ExtensionContext, WorkspaceFolder} from 'vscode';
import {l10n, debug, DebugAdapterInlineImplementation, window} from 'vscode';
import {Breakpoint, BreakpointEvent, Handles, InitializedEvent, logger, Logger, LoggingDebugSession, OutputEvent, Scope, Source, StackFrame, StoppedEvent, TerminatedEvent, Thread} from '@vscode/debugadapter';
import type {DebugProtocol} from '@vscode/debugprotocol';


const URL_VITE_DEV	= 'http://localhost:5173';	// Vite の既定ポート（新テンプレート）
const URL_WDS_DEV	= 'http://localhost:8080';	// webpack-dev-server の既定ポート（旧テンプレート）

function isNewTmpFld(folder: WorkspaceFolder | undefined): boolean {
	return !! folder && isNewTmp(folder.uri.fsPath);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function initDebug(ctx: ExtensionContext, hookTag: (o: any)=> void): void {
	// デバッグ構成解決【.vscode/launch.json がない場合のデバッグ構成作成初期値】
	const lng = docsel.language || '';
	debug.registerDebugConfigurationProvider(lng, {
		// 旧テンプレート（webpack-dev-server）は 8080・watch:wdsdbg。新テンプレート（Vite）は 5173・web
		provideDebugConfigurations: folder=> [
			isNewTmpFld(folder)
			? {	// vite --open は dip（デバッガの印）の無い URL を開くので、vite を直に起動して dip 付きで開く
				name	: '10.ブラウザ版',
				request	: 'launch',
				type	: 'pwa-node',
				program	: '${workspaceFolder}/node_modules/vite/bin/vite.js',
				args	: ['--port', '5173', '--strictPort'],
				serverReadyAction	: {
					pattern		: 'Local(?:\\x1b\\[[0-9;]*m)*:.*http://localhost:(?:\\x1b\\[[0-9;]*m)*(\\d+)',
					uriFormat	: 'http://localhost:%s/?dip={"dbg":true,"port":3776}',
					action		: 'openExternally',
				},
				skipFiles	: ['<node_internals>/**'],
				console		: 'internalConsole',
				internalConsoleOptions	: 'openOnSessionStart'
			}
			: {
				name	: '10.ブラウザ版',
				request	: 'launch',
				type	: 'pwa-node',
				runtimeExecutable	: 'npm',
				runtimeArgs	: ['run-script', 'watch:wdsdbg'],
				skipFiles	: ['<node_internals>/**'],
				console		: 'internalConsole',
				internalConsoleOptions	: 'openOnSessionStart'
			},
			{
				name	: '1.アプリ版',
				request	: 'launch',
				type	: 'node',
				port	: 3776,
				console	: 'internalConsole',
				internalConsoleOptions	: 'openOnSessionStart',
			},
			{
				name	: '2.デバッガ',
				request	: 'attach',
				type	: 'skynovel',
				port	: 3776,
				weburi	: isNewTmpFld(folder) ?URL_VITE_DEV :URL_WDS_DEV,
				stopOnEntry	: false,
			},
		]
	});

	// デバッグセッション開始をインターセプト、launch.jsonの一つの{}を受け取る
	ctx.subscriptions.push(debug.registerDebugConfigurationProvider('node', {
		resolveDebugConfiguration(folder: WorkspaceFolder | undefined, cfg: DebugConfiguration): ProviderResult<DebugConfiguration> {
			if (cfg.request !== 'launch') return cfg;	// attach など、起動の構成でないものには触らない

			// 新テンプレート（Vite + Electron）は、アプリ版を `npm run app`（vite --config vite.electron.config.ts）で
			// 起動する。旧テンプレートが固定していた `doc/app.js` も `.bin/electron.cmd`（bun は作らない）も無い。
			// 起動は npm スクリプトに任せ、デバッグの印（環境変数）だけを渡す
			// 利用者が program・runtimeExecutable を自分で書いた node の構成には触らない
			if (isNewTmpFld(folder) && ! cfg.program && ! cfg.runtimeExecutable) {
				const [runtimeExecutable, ...runtimeArgs] = cnvPM('npm run app').split(' ');	// bun があれば bun run app
				return {
					runtimeExecutable,
					runtimeArgs,
					console: 'integratedTerminal',
					autoAttachChildProcesses: true,
					skipFiles: ['<node_internals>/**/*.js'],
					...cfg,
					// eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
					env: {SKYNOVEL_DBG: 'on', SKYNOVEL_PORT: cfg.port ?? 3776, ...cfg.env,},
				};
			}

			// const bro: any = {
			// 	runtimeExecutable	: 'npm',
			// };
			// if (is_new_tmp) {
			// 	bro.runtimeExecutable = '${workspaceRoot}/node_modules/.bin/electron-vite';
			// 	bro.windows = {
			// 		runtimeExecutable: bro.runtimeExecutable +'.cmd',
			// 	};
			// 	bro.env = {
			// 		"REMOTE_DEBUGGING_PORT": "9222"
			// 	};
			// }
				// https://electron-vite.org/guide/debugging
			const ex = '${workspaceFolder}/node_modules/.bin/electron';
			return {
				program: '${workspaceFolder}/doc/app.js',
				runtimeExecutable: ex,
				windows: {runtimeExecutable: ex +'.cmd'},
				console: 'integratedTerminal',
				autoAttachChildProcesses: true,
				skipFiles: [
					'<node_internals>/**/*.js'
				],
				...cfg,
				// eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
				env: {SKYNOVEL_DBG: 'on', SKYNOVEL_PORT: cfg.port ?? 3776, ...cfg.env,},
			};
		}
	}));
	ctx.subscriptions.push(debug.registerDebugConfigurationProvider(lng, {
		resolveDebugConfiguration(folder: WorkspaceFolder | undefined, cfg: DebugConfiguration): ProviderResult<DebugConfiguration> {
			// デバッグセッション開始をインターセプト、launch.jsonの一つの{}を受け取る
			// weburi は、接続してよいページの origin。Debugger.ts が Origin の一致で接続を選ぶ。
			// 新テンプレートの開発サーバー（Vite）は、Web 版・アプリ版とも既定で 5173。
			// 旧テンプレート（webpack-dev-server）の 8080 は、旧い launch.json に書かれたまま残るので、
			// 新テンプレートでは 8080 を指定していても 5173 を足して許す
			const uri0 = <string | string[] | undefined>cfg.weburi;
			const weburi = isNewTmpFld(folder)
				? [...new Set([...[uri0 ?? URL_VITE_DEV].flat(), URL_VITE_DEV])]
				: uri0 ?? URL_WDS_DEV;
			// 旧テンプレートのエンジン（@famibee/skynovel 2.0.x）は、デバッガに対応していない（2026-12-06 に接続できないことを確認）
			if (folder && ! isNewTmpFld(folder)) void window.showWarningMessage(l10n.t('This project uses the engine of the old template, so the debugger cannot connect. To use the debugger, migrate to the new template (Vite version).'));
			return {cwd: '${workspaceFolder}', port: 3776, ...cfg, weburi,};
		}
	}));

	// デバッグアダプタ工場（request は attach/launch どちらも）
	/* この形（function）は動かない。現行の形( ()=> {} )にする
	const dadf: DebugAdapterDescriptorFactory = {
		createDebugAdapterDescriptor(ss: DebugSession): ProviderResult<DebugAdapterDescriptor> {
			return daii ?? (daii = new DebugAdapterInlineImplementation(new DebugAdapter(ss.workspaceFolder, hookTag)));
		},
	};	*/
	const dadf: DebugAdapterDescriptorFactory = {
		createDebugAdapterDescriptor: ds=> {
			if (! ds.workspaceFolder) return undefined;

			return new DebugAdapterInlineImplementation(new DebugAdapter(ds.workspaceFolder, hookTag));
		},
	};
	ctx.subscriptions.push(debug.registerDebugAdapterDescriptorFactory(lng, dadf));
//	if ('dispose' in dadf) ctx.subscriptions.push(dadf);
}


// function timeout(ms: number) {return new Promise(re=> setTimeout(()=> re(0), ms));}
//function timeout(ms: number) {return new Promise(re=> setTimeout(re, ms));}

class DebugAdapter extends LoggingDebugSession {
	// 複数のスレッドをサポートしないので、デフォルトのスレッドにハードコードされたID
	static	readonly	#THREAD_ID	= 1;

	readonly	#dbg		: Debugger;	// runtime (or debugger)

	// セッションごと【▶（デバッグの開始）や⟲（再起動ボタン）】に生成する
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	constructor(readonly wsFld: WorkspaceFolder, hookTag: (o: any)=> void) {
		super('sn_debug.txt');

		this.setDebuggerLinesStartAt1(true);
		this.setDebuggerColumnsStartAt1(true);

		this.#dbg = new Debugger(wsFld, hookTag);
		this.#dbg.on('stopOnEntry', ()=> {
			this.sendEvent(new StoppedEvent('entry', DebugAdapter.#THREAD_ID));
		});
		this.#dbg.on('stopOnStep', ()=> {		// F10
			this.sendEvent(new StoppedEvent('step', DebugAdapter.#THREAD_ID));
		});
		this.#dbg.on('stopOnBreakpoint', ()=> {
			this.sendEvent(new StoppedEvent('breakpoint', DebugAdapter.#THREAD_ID));
		});
		this.#dbg.on('stopOnDataBreakpoint', ()=> {
			this.sendEvent(new StoppedEvent('data breakpoint', DebugAdapter.#THREAD_ID));
		});
		this.#dbg.on('stopOnException', ()=> {
//console.log(`fn:DebugAdapter.ts line:122 dbg -> exception`);
			this.sendEvent(new StoppedEvent('exception', DebugAdapter.#THREAD_ID));
		});
		this.#dbg.on('breakpointValidated', (bp: DebugProtocol.Breakpoint)=> {
			this.sendEvent(new BreakpointEvent('changed', bp));
		});
		this.#dbg.on('output', (text: string, filePath: string, line: number, column: number)=> {
//console.log(`fn:DebugAdapter.ts line:129 dbg -> output`);
			const e: DebugProtocol.OutputEvent = new OutputEvent(`${text}\n`);

			if (text === 'start' || text === 'startCollapsed' || text === 'end') {
				e.body.group = text;
				e.body.output = `group-${text}\n`;
			}

			e.body.source = this.#createSource(filePath);
			e.body.line = this.convertDebuggerLineToClient(line);
			e.body.column = this.convertDebuggerColumnToClient(column);
			this.sendEvent(e);
		});
		this.#dbg.on('end', ()=> this.sendEvent(new TerminatedEvent));
	}

	// initialize ... デバッグアダプタが提供する機能を調べるためにフロントエンドから呼び出される最初のリクエスト
	protected override initializeRequest(res: DebugProtocol.InitializeResponse, _args: DebugProtocol.InitializeRequestArguments): void {
		// https://microsoft.github.io/debug-adapter-protocol/overview
		// Specification https://microsoft.github.io/debug-adapter-protocol/specification#Types_InitializeRequestArguments
//console.log(`"res":${JSON.stringify(res)}, "args":${JSON.stringify(_args, null, 2)}`);
/*{
	"args": {
		"clientID": "vscode",
		"clientName": "Visual Studio Code",
		"adapterID": "skynovel",
		"pathFormat": "path",
		"linesStartAt1": true,
		"columnsStartAt1": true,
		"supportsVariableType": true,
		"supportsVariablePaging": true,
		"supportsRunInTerminalRequest": true,
		"locale": "ja",
		"supportsProgressReporting": true
	}
}*/

//		if (args.supportsProgressReporting) this._reportProgress = true;

		// build and return the capabilities of this debug adapter:
		res.body ??= {};

		// the adapter implements the configurationDoneRequest.
		res.body.supportsConfigurationDoneRequest = true;

		// 関数ブレークポイントをサポート
		res.body.supportsFunctionBreakpoints = true;

		// 式評価ブレークポイントをサポート
		res.body.supportsConditionalBreakpoints = true;

		// ヒットカウントブレークポイントをサポート
		res.body.supportsHitConditionalBreakpoints = true;

		// ソースにカーソルホバーしたときの 'evaluate' をサポート
		res.body.supportsEvaluateForHovers = true;

	// Available filters or options for the setExceptionBreakpoints request.
//		res.body.exceptionBreakpointFilters?: ExceptionBreakpointsFilter[];

		// '戻る' ボタンをサポート
	// The debug adapter supports stepping back via the 'stepBack' and 'reverseContinue' requests.
		res.body.supportsStepBack = false;
//		res.body.supportsStepBack = true;

		// 変数値変更をサポート
		res.body.supportsSetVariable = true;

		// スタックフレームの実行を再開
//		res.body.supportsRestartFrame = true;

	// The debug adapter supports the 'gotoTargets' request.
//		res.body.supportsGotoTargetsRequest?: boolean;
		// あまりサポートすべき機能ではない気がする

	// The debug adapter supports the 'stepInTargets' request.
//		res.body.supportsStepInTargetsRequest?: boolean;

		// REPLでの補完は未実装
	// The set of characters that should trigger completion in a REPL. If not specified, the UI should assume the '.' character.
	// REPL で完了をトリガすべき文字のセット。指定されていない場合、UI は '.' 文字を想定する必要があります。
//		res.body.completionTriggerCharacters?: string[];
//		res.body.completionTriggerCharacters = ['.', '['];

	// The debug adapter supports the 'modules' request.
//		res.body.supportsModulesRequest?: boolean;

	// The set of additional module information exposed by the debug adapter.
//		res.body.additionalModuleColumns?: ColumnDescriptor[];

	// Checksum algorithms supported by the debug adapter.
//		res.body.supportedChecksumAlgorithms?: ChecksumAlgorithm[];

		// 再起動（falseなら停止→開始でエミュレート）
		res.body.supportsRestartRequest = true;

	// The debug adapter supports 'exceptionOptions' on the setExceptionBreakpoints request.
//		res.body.supportsExceptionOptions?: boolean;

	// The debug adapter supports a 'format' attribute on the stackTraceRequest, variablesRequest, and evaluateRequest.
//		res.body.supportsValueFormattingOptions?: boolean;

	// The debug adapter supports the 'exceptionInfo' request.
//		res.body.supportsExceptionInfoRequest?: boolean;

	// The debug adapter supports the 'terminateDebuggee' attribute on the 'disconnect' request.
//		res.body.supportTerminateDebuggee?: boolean;

	// The debug adapter supports the delayed loading of parts of the stack, which requires that both the 'startFrame' and 'levels' arguments and the 'totalFrames' result of the 'StackTrace' request are supported.
//		res.body.supportsDelayedStackTraceLoading?: boolean;

	// The debug adapter supports the 'loadedSources' request.
//		res.body.supportsLoadedSourcesRequest = true;
		// VSCode GUIに反映されないのでまだ実装されてないか

	// ログポイント：ブレークせずに、コンソールにメッセージを記録
//		res.body.supportsLogPoints = true;

	// The debug adapter supports the 'terminateThreads' request.
//		res.body.supportsTerminateThreadsRequest?: boolean;

	// The debug adapter supports the 'setExpression' request.
//		res.body.supportsSetExpression?: boolean;

	// The debug adapter supports the 'terminate' request.
//		res.body.supportsTerminateRequest?: boolean;
		// res.body.supportsTerminateRequest = true;

		// データブレークポイントをサポート
		res.body.supportsDataBreakpoints = true;

	// The debug adapter supports the 'readMemory' request.
//		res.body.supportsReadMemoryRequest?: boolean;

	// The debug adapter supports the 'disassemble' request.
//		res.body.supportsDisassembleRequest?: boolean;

		// make VS Code to send cancelRequests
		// cancelRequestsを送信する
	// The debug adapter supports the 'cancel' request.
		res.body.supportsCancelRequest = false;
//		res.body.supportsCancelRequest = true;
			// 長時間レスポンスがないリクエストのキャンセル機能らしい
			// 実装例は mockDebug.ts に

		// breakpointLocationsリクエストを送信する
	// The debug adapter supports the 'breakpointLocations' request.
//		res.body.supportsBreakpointLocationsRequest = true;
			// イベント発生しないので VSCodeでは未実装？

	// The debug adapter supports the 'clipboard' context value in the 'evaluate' request.
//		res.body.supportsClipboardContext?: boolean;

	// The debug adapter supports stepping granularities (argument 'granularity') for the stepping requests.
//		res.body.supportsSteppingGranularity?: boolean;

	// The debug adapter supports adding breakpoints based on instruction references.
//		res.body.supportsInstructionBreakpoints?: boolean;

		this.sendResponse(res);

		this.sendEvent(new InitializedEvent);
	}

	// 停止ボタンなど
	//	ただしVSCode終了・フォルダを閉じるなどではコールされない場合あり
	//	子プロセスなどは終了してくれるらしい
	protected override disconnectRequest(res: DebugProtocol.DisconnectResponse, _args: DebugProtocol.DisconnectArguments, _req?: DebugProtocol.Request): void {
		this.#dbg.end();
		this.sendResponse(res);
	}

	// コンフィギュレーションシーケンスの最後にコールされる
	// すべてのブレークポイントなどがDAに送信され、「起動」を開始できることを示す
	protected override configurationDoneRequest(_res: DebugProtocol.ConfigurationDoneResponse, _args: DebugProtocol.ConfigurationDoneArguments): void {this.#cfgDone()}	// 設定が完了したことを VSCode に通知
	// eslint-disable-next-line @typescript-eslint/no-invalid-void-type
	readonly #cfgDone = Promise.withResolvers<void>().resolve;


//	protected sendErrorResponse(response: DebugProtocol.Response, codeOrMessage: number | DebugProtocol.Message, format?: string, variables?: any, dest?: ErrorDestination): void;

//	runInTerminalRequest(args: DebugProtocol.RunInTerminalRequestArguments, timeout: number, cb: (response: DebugProtocol.RunInTerminalResponse) => void): void;


//	protected launchRequest(_res: DebugProtocol.LaunchResponse, args: DebugProtocol.LaunchRequestArguments) {}	// 現状使わない
	protected override attachRequest(res: DebugProtocol.AttachResponse, args: DebugProtocol.AttachRequestArguments): void {
		logger.setup(Logger.LogLevel.Stop, false);
		this.#dbg.attach(<DebugConfiguration>args);
//		res.body = {};
		this.sendResponse(res);
	}

	/**
	 * 「終了」要求は、デバッグ対象が自分自身を終了する機会を与えるために、クライアントからデバッグアダプターに送信されます。
	 * クライアントは、機能 'supportsTerminateRequest'がtrueの場合にのみこのリクエストを呼び出す必要があります。
	 */
	// A value of true indicates that this 'terminate' request is part of a restart sequence.
	//	_args.restart		restart?: boolean;
/*	protected terminateRequest(res: DebugProtocol.TerminateResponse, args: DebugProtocol.TerminateArguments, req?: DebugProtocol.Request): void {
	console.log(`fn:DebugAdapter.ts terminateRequest(res:${JSON.stringify(res)}) args:${JSON.stringify(args)} req:${JSON.stringify(req)}`);

	}
*/

	// （エミュレートではない）再起動
	protected override restartRequest(res: DebugProtocol.RestartResponse, _args: DebugProtocol.RestartArguments) {
		void this.#dbg.restart(res.request_seq);
//		res.body = {};
		this.sendResponse(res);	// この変更はウォッチ式にも反映される
	}

	protected override setBreakPointsRequest(res: DebugProtocol.SetBreakpointsResponse, args: DebugProtocol.SetBreakpointsArguments): void {
		// スクリプト別に呼ばれる。後の追加・削除でもそのスクリプトだけ呼ばれる
//console.log(`fn:DebugAdapter.ts setBreakPointsRequest() "res":${JSON.stringify(res)}, "args":${JSON.stringify(args, null, 2)}`);
/*{
	"args":{
		"source": {
			"name": "main.sn",
			"path": "/Users/==/==/doc/prj/script/main.sn"	// 絶対パス
		},
		"lines": [50, 53],	// ブレイクポイント行番号（表示と同じ）
		"breakpoints": [
			{"line": 50, "condition": "a>2"},
			{"line": 53,}
		],
		"sourceModified": false		// trueは、基礎となるソースが変更され、新しいブレークポイントの位置が変更されたことを示します。
	}
}*/
		const a = args.breakpoints ?? [];
		res.body = {
			breakpoints: this.#dbg.setBreakPoints(
				// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
				args.source.path!,
				a.map(o=> ({
					...o,
					line: this.convertClientLineToDebugger(o.line),
				})),
			)
			// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
			.map((o, i)=> new Breakpoint(o.verified, a[i]!.line, o.col,))
		};
		this.sendResponse(res);
	}

	// 関数ブレークポイント
	protected override setFunctionBreakPointsRequest(res: DebugProtocol.SetFunctionBreakpointsResponse, args: DebugProtocol.SetFunctionBreakpointsArguments, _req?: DebugProtocol.Request) {
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		const a: any[] = [];
		res.body = {breakpoints: []};
		for (const dbp of args.breakpoints) {
			a.push(dbp);
			res.body.breakpoints.push({verified: true,});
		}
		void this.#dbg.setFuncBreakpoint(res.request_seq, a);

		this.sendResponse(res);
	}

//	protected setExceptionBreakPointsRequest(response: DebugProtocol.SetExceptionBreakpointsResponse, args: DebugProtocol.SetExceptionBreakpointsArguments, request?: DebugProtocol.Request): void {}

	protected override restartFrameRequest(_res: DebugProtocol.RestartFrameResponse, _args: DebugProtocol.RestartFrameArguments, _req?: DebugProtocol.Request): void {
//console.log(`fn:DebugAdapter.ts line:386 restartFrameRequest(res:${JSON.stringify(res)} args:${JSON.stringify(args)} req:${JSON.stringify(req)})`);

// args.frameId: number ... 0〜	SKYNovelでいうスタック深さ
		// バックステップなど、状態戻し機構が出来ないとこれもできないかなと。


	}

//	protected gotoRequest(response: DebugProtocol.GotoResponse, args: DebugProtocol.GotoArguments, request?: DebugProtocol.Request): void {}

	protected override pauseRequest(_res: DebugProtocol.PauseResponse, _args: DebugProtocol.PauseArguments): void {this.#dbg.pause();}

/*
	protected sourceRequest(res: DebugProtocol.SourceResponse, _args: DebugProtocol.SourceArguments, req?: DebugProtocol.Request): void {
	console.log(`fn:DebugAdapter.ts sourceRequest(res:${JSON.stringify(res)} _args:${JSON.stringify(_args)} req:${JSON.stringify(req)})`);
	}
*/

	protected override threadsRequest(res: DebugProtocol.ThreadsResponse): void {
		// ランタイムはスレッドをサポートしていないので、デフォルトのスレッドを返すだけ
		res.body = {threads: [new Thread(DebugAdapter.#THREAD_ID, 'thread 1')]};
		this.sendResponse(res);
	}
//	protected terminateThreadsRequest(response: DebugProtocol.TerminateThreadsResponse, args: DebugProtocol.TerminateThreadsArguments, request?: DebugProtocol.Request): void;


	// スタックトレースビュー
	protected override stackTraceRequest(res: DebugProtocol.StackTraceResponse, args: DebugProtocol.StackTraceArguments) {
		const start = typeof args.startFrame === 'number' ?args.startFrame :0;
		const maxLevels = typeof args.levels === 'number' ?args.levels :1000;
		const end = start + maxLevels;
		void this.#dbg.stack(res.request_seq, start, end)
		.then(stk=> {
			res.body = {	// これによりVSCodeは現在地を知る
				stackFrames: stk.map((f, i)=> new StackFrame(
					i,
					f.nm,
					this.#createSource(f.fn),
					this.convertDebuggerLineToClient(f.ln),
					this.convertDebuggerColumnToClient(f.col),
				)),
				totalFrames: stk.length,
			};
			this.sendResponse(res);
		});
	}


	// 変数ビュー
	readonly	#hdlsVar = new Handles<string>;
	readonly	#hNm2HdlNm: {[nm: string]: number}	= {};
	protected override scopesRequest(res: DebugProtocol.ScopesResponse, _args: DebugProtocol.ScopesArguments): void {
		// fn:DebugAdapter.ts line:88 dbg -> stopOnStep のたびに呼ばれる
		this.#hScope = {
			'tmp'	: {},
			'sys'	: {},
			'save'	: {},
			'mp'	: {},
		};
		res.body = {
			scopes: [
				new Scope(l10n.t('Temporary variables tmp:'), this.#hdlsVar.create('tmp'), false),
				new Scope(l10n.t('Temporary variables tmp: (SKYNovel built-in)'), this.#hdlsVar.create('tmp:sn'), false),
				new Scope(l10n.t('Macro variables mp:'), this.#hdlsVar.create('mp'), false),
				new Scope(l10n.t('Macro variables mp: (SKYNovel built-in)'), this.#hdlsVar.create('mp:sn'), false),
				new Scope(l10n.t('System variables sys:'), this.#hdlsVar.create('sys'), false),
				new Scope(l10n.t('System variables sys: (SKYNovel built-in)'), this.#hdlsVar.create('sys:sn'), false),
				new Scope(l10n.t('Save variables save:'), this.#hdlsVar.create('save'), false),
				new Scope(l10n.t('Save variables save: (SKYNovel built-in)'), this.#hdlsVar.create('save:sn'), false),
			]
		};
		this.sendResponse(res);
	}
	static	readonly	#REG_SN_VAR	= /^(?:const\.)?sn\./;
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	#hScope	: {[scope: string]: {[nm: string]: any}}	= {
		'tmp'	: {},
		'sys'	: {},
		'save'	: {},
		'mp'	: {},
	};
	protected override variablesRequest(res: DebugProtocol.VariablesResponse, args: DebugProtocol.VariablesArguments, _req?: DebugProtocol.Request) {
		const aVar: DebugProtocol.Variable[] = [];
		const send = ()=> {
			res.body = {variables: aVar.sort((a, b)=> {
				if (a.name < b.name) return -1;
				if (a.name > b.name) return 1;
				return 0;
			})};
			this.sendResponse(res);
		};

		let id = this.#hdlsVar.get(args.variablesReference);
			// 一度の stopOnStep 中には同じ ID が二度と呼ばれない。VSCodeがキャッシュか
		if (! id) {send(); return}

		let tst_sn = true;
		if (id.endsWith(':sn')) {
			tst_sn = false;
			id = id.slice(0, -3);
		}
		const scope = id;

		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		type T_H = {[nm: string]: any};
		const p: Promise<T_H> = scope in this.#hScope
			? this.#dbg.var(res.request_seq, scope)
				.then(h=> {this.#hScope[scope] = h; return h})
			: Promise.try(()=> {
				const a = `${scope}:`.split(':', 2);
				// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
				const h2 = this.#hScope[a[0]!];
				if (! h2) return {};

				// eslint-disable-next-line @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-non-null-assertion
				const v2 = h2[a[1]!];
				return v2 ?<T_H>JSON.parse(String(v2)) :{};
			});

		void p.then(h=> {
			for (const [key, v2] of Object.entries(h)) {
				if (DebugAdapter.#REG_SN_VAR.test(key) === tst_sn) continue;

				const v = String(v2);
				const o: DebugProtocol.Variable = {
					name	: key,
					type	: this.#getType(v),
					value	: v,
					presentationHint: {
						kind	: 'property',
						visibility	: 'public',
					//	lazy	: true,		// NOTE: 使えるとこで使うべし
					},
					variablesReference: 0,	// > 0の場合、変数は構造化されている
				};
				// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
				if (key.startsWith('const.')) o.presentationHint!.attributes = ['constant'];
				if (v === '[object Object]') o.value = JSON.stringify(v2);
				else if (o.type === 'object' || o.type === 'array')
				this.#hNm2HdlNm[`${scope}:${key}`] = o.variablesReference
				= this.#hdlsVar.create(`${scope}:${key}`);

				aVar.push(o);
			}
		})
		.catch((e: unknown)=> {console.error('fn:DebugAdapter.ts variablesRequest %o', e)})
		.finally(send);
	}
	#getType(v: string): string {
		let type = 'string';
		if (v === 'true' || v === 'false') type = 'boolean';
		else if (v === '[object Object]') type = 'object';
		else if (/^[+-]?[0-9]+([0-9]*)?$/.test(v)) type = 'integer';
		else if (/^[+-]?[0-9]+(\.[0-9]*)?([eE][+-]?[0-9]+)?$/.test(v)) type = 'float';
		else if (v) {
			const bc = v.at(0);
			if (bc === '{' || bc === '[') type = bc === '{' ?'object' :'array';
		}
		return type;
	}

	// 変数値変更
	protected override setVariableRequest(res: DebugProtocol.SetVariableResponse, args: DebugProtocol.SetVariableArguments, _req?: DebugProtocol.Request) {
		void this.#dbg.setVariable(res.request_seq, args.name, args.value);
		res.body = {value: args.value,};
		this.sendResponse(res);	// この変更はウォッチ式にも反映される
	}

//	protected setExpressionRequest(response: DebugProtocol.SetExpressionResponse, args: DebugProtocol.SetExpressionArguments, request?: DebugProtocol.Request): void;

	// 続行
	protected override continueRequest(res: DebugProtocol.ContinueResponse, _args: DebugProtocol.ContinueArguments): void {
		this.#dbg.continue();
		this.sendResponse(res);
	}
	// 戻る
	protected override reverseContinueRequest(res: DebugProtocol.ReverseContinueResponse, _args: DebugProtocol.ReverseContinueArguments) : void {
		this.#dbg.continue(true);
		this.sendResponse(res);
	}
	// ステップオーバー
	protected override nextRequest(res: DebugProtocol.NextResponse, _args: DebugProtocol.NextArguments): void {
		this.#dbg.step();
		this.sendResponse(res);
	}
	// ステップイン
	override stepInRequest(res: DebugProtocol.StepInResponse, _args: DebugProtocol.StepInArguments, _req?: DebugProtocol.Request): void {
		this.#dbg.stepin();
		this.sendResponse(res);
	}
	// ステップアウト
	override stepOutRequest(res: DebugProtocol.StepOutResponse, _args: DebugProtocol.StepOutArguments, _req?: DebugProtocol.Request): void {
		this.#dbg.stepout();
		this.sendResponse(res);
	}
	// ステップバック
	protected override stepBackRequest(res: DebugProtocol.StepBackResponse, _args: DebugProtocol.StepBackArguments): void {
		this.#dbg.step(true);
		this.sendResponse(res);
	}

	protected override evaluateRequest(res: DebugProtocol.EvaluateResponse, args: DebugProtocol.EvaluateArguments) {
		switch (args.context) {
			case 'hover':{
				// 変数の値を表示
				const v = this.#getVar(args.expression);	// 評価する式
				if (! v.exist) {
					res.body = {
						result: l10n.t('Variable {0} does not exist', v.fullnm ?? '?'),
						variablesReference: 0,
					};
					break;
				}

				const hdlnm = this.#hNm2HdlNm[v.fullnm ?? ''];
				res.body = {
					result: l10n.t('Value of variable ({0})', v.fullnm ?? '?') +`${
						hdlnm ?'' :`【${ String(v.ret) }】`
					}`,
					presentationHint: {
						kind: 'property', visibility: 'public',
						attributes: v.const ?['readOnly'] :undefined,
					},
					variablesReference: hdlnm ?? 0,	// > 0の場合、評価結果は構造化
				};
			}	break;

			case 'watch':
				void this.#dbg.eval(res.request_seq, args.expression)
				.then(v=> {
					if (v) res.body = {
						result: v,
						presentationHint: {kind: 'formula', visibility: 'public',},
						variablesReference: 0,
					};
					else res.body = {result: '【null】', variablesReference: 0,};
					this.sendResponse(res);
				});
				return;

			case 'repl':
				void this.#dbg.eval(res.request_seq, args.expression)
				.then(v=> {
					res.body = {
						result: v ?`=${v}` :'【null】',
						variablesReference: 0,
					};
					this.sendResponse(res);
				});
				return;
/*
				let reply: string | undefined = undefined;
				// 'evaluate' は 'repl' からのブレークポイントの作成と削除をサポート
				const matches = /new +([0-9]+)/.exec(args.expression);
				if (matches?.length === 2) {
					const mbp = this.dbg.setBreakPoint(this.dbg.scriptFn, this.convertClientLineToDebugger(parseInt(matches[1])));
					const bp = <DebugProtocol.Breakpoint> new Breakpoint(mbp.verified, this.convertDebuggerLineToClient(mbp.ln), undefined, this.createSource(this.dbg.scriptFn));
					bp.id = mbp.id;
					this.sendEvent(new BreakpointEvent('new', bp));
					reply = 'breakpoint created';
				}
				else {
					const matches = /del +([0-9]+)/.exec(args.expression);
					if (matches?.length === 2) {
						const mbp = this.dbg.delBreakPoint(this.dbg.scriptFn, this.convertClientLineToDebugger(parseInt(matches[1])));
						if (mbp) {
							const bp = <DebugProtocol.Breakpoint> new Breakpoint(false);
							bp.id = mbp.id;
							this.sendEvent(new BreakpointEvent('removed', bp));
							reply = 'breakpoint deleted';
						}
					}
					else {
						const matches = /progress/.exec(args.expression);
						if (matches?.length === 1) {
							if (this._reportProgress) {
								reply = 'progress started';
								this.progressSequence();
							} else {
								reply = `frontend doesn't support progress (capability 'supportsProgressReporting' not set)`;
							}
						}
					}
				}
				res.body = {
					result: reply ?reply :`evaluate(context: '${args.context}', '${args.expression}')`,
					variablesReference: 0,
				};
*/
		/**
		 * 'clipboard': evaluate is run to generate the value that will be stored in the clipboard.
		 * The attribute is only honored by a debug adapter if the capability 'supportsClipboardContext' is true.
		 * etc.
			* 'clipboard'：クリップボードに格納される値を生成するために評価が実行されます。
			*この属性は、機能 'supportsClipboardContext'がtrueの場合にのみ、デバッグアダプターで使用されます。
			*など
		 */
		}

		this.sendResponse(res);
	}
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	#getVar(txt: string): {exist: boolean, ret?: any, fullnm?: string, const?: boolean,} {
		const a = `${txt}:`.split(':', 2);
		const scope = a[1] === '' ?'tmp' :a[0];
		// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
		const nm = a[1] === '' ?a[0]! :a[1]!;
		switch (scope) {
			case 'tmp':
			case 'sys':
			case 'save':
			case 'mp':	break;
			default: return {exist: false};
		}

		// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
		const h = this.#hScope[scope]!;
		return nm in h
			// eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
			? {exist: true, fullnm: `${scope}:${nm}`, ret: h[nm], const: nm.startsWith('const.')}
			: {exist: false,fullnm: `${scope}:${nm}`};
	}

//	protected stepInTargetsRequest(response: DebugProtocol.StepInTargetsResponse, args: DebugProtocol.StepInTargetsArguments, request?: DebugProtocol.Request): void;
//	protected gotoTargetsRequest(response: DebugProtocol.GotoTargetsResponse, args: DebugProtocol.GotoTargetsArguments, request?: DebugProtocol.Request): void;

/*
	private	isProgressCancellable	= true;
	private async progressSequence() {
		const ID = '' + this._progressId++;

		await timeout(100);

		const title = this.isProgressCancellable ? 'Cancellable operation' : 'Long running operation';
		const startEvent: DebugProtocol.ProgressStartEvent = new ProgressStartEvent(ID, title);
		startEvent.body.cancellable = this.isProgressCancellable;
		this.isProgressCancellable = !this.isProgressCancellable;
		this.sendEvent(startEvent);
		this.sendEvent(new OutputEvent(`start progress: ${ID}\n`));

		let endMessage = 'progress ended';
		for (let i = 0; i < 100; ++i) {
			await timeout(500);
			this.sendEvent(new ProgressUpdateEvent(ID, `progress: ${i}`));
			if (this._cancelledProgressId === ID) {
				endMessage = 'progress cancelled';
				this._cancelledProgressId = undefined;
				this.sendEvent(new OutputEvent(`cancel progress: ${ID}\n`));
				break;
			}
		}
		this.sendEvent(new ProgressEndEvent(ID, endMessage));
		this.sendEvent(new OutputEvent(`end progress: ${ID}\n`));

		this._cancelledProgressId = undefined;
	}
*/
/*
	protected breakpointLocationsRequest(res: DebugProtocol.BreakpointLocationsResponse, args: DebugProtocol.BreakpointLocationsArguments, _request?: DebugProtocol.Request): void {
	console.log(`fn:DebugAdapter.ts breakpointLocationsRequest() args.source.path:${args.source.path}`);

		if (args.source.path) {
			const bps = this.dbg.getBreakpoints(args.source.path, this.convertClientLineToDebugger(args.line));
			res.body = {
				breakpoints: bps.map(col=> ({
					line: args.line,
					column: this.convertDebuggerColumnToClient(col)
				}))
			};
		}
		else res.body = {breakpoints: []};


		res.body = {breakpoints: []};
		this.sendResponse(res);
	}
*/

	// （変数を右クリックで）データブレークポイント設定ＵＩ
	protected override dataBreakpointInfoRequest(res: DebugProtocol.DataBreakpointInfoResponse, args: DebugProtocol.DataBreakpointInfoArguments): void {
		if (args.variablesReference && args.name) {
			const v = this.#getVar(args.name);
			if (v.exist) res.body = {
				// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
				dataId: v.fullnm!,
				// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
				description: l10n.t('Change variable value: {0}', v.fullnm!),
			//	accessTypes: ['readWrite'],	// 'read'|'write'|'readWrite'
					// readWriteは【値がアクセスされたときに中断】でしか設定できず、
					// 【参照されたときに】という「read時のみ」なブレークができない。
				accessTypes: ['write'],
				canPersist: true,	// 潜在的なデータブレークポイントをセッション間保持
			};
		}
		else res.body = {
			dataId: null,
			description: 'cannot break on data access',
		};

		this.sendResponse(res);
	}

	// データブレークポイントをデバッガーへ
	// NOTE: これのみ、フォルダ開き時にブレークポイント情報再送が行われない挙動
	protected override setDataBreakpointsRequest(res: DebugProtocol.SetDataBreakpointsResponse, args: DebugProtocol.SetDataBreakpointsArguments) {
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		const a: any[] = [];
		res.body = {breakpoints: []};
		for (const dbp of args.breakpoints) {
			a.push(dbp);
			res.body.breakpoints.push({verified: true,});
		}
		// 現状設定されたすべてのデータブレークポイント群を渡す。削除時も同様
		// チェックボックスOFFは削除扱い
		void this.#dbg.setDataBreakpoint(res.request_seq, a);

		this.sendResponse(res);
	}

//	protected exceptionInfoRequest(response: DebugProtocol.ExceptionInfoResponse, args: DebugProtocol.ExceptionInfoArguments, request?: DebugProtocol.Request): void;

//	protected readMemoryRequest(response: DebugProtocol.ReadMemoryResponse, args: DebugProtocol.ReadMemoryArguments, request?: DebugProtocol.Request): void;
//	protected disassembleRequest(response: DebugProtocol.DisassembleResponse, args: DebugProtocol.DisassembleArguments, request?: DebugProtocol.Request): void;


/*
	// Override this hook to implement custom requests.

	protected customRequest(command: string, response: DebugProtocol.Response, args: any, request?: DebugProtocol.Request): void;
	protected convertClientLineToDebugger(line: number): number;
	protected convertDebuggerLineToClient(line: number): number;
	protected convertClientColumnToDebugger(column: number): number;
	protected convertDebuggerColumnToClient(column: number): number;
	protected convertClientPathToDebugger(clientPath: string): string;
	protected convertDebuggerPathToClient(debuggerPath: string): string;
*/


	//---- helpers

	#createSource(filePath: string): Source {
		return new Source(basename(filePath), this.convertDebuggerPathToClient(filePath), undefined, undefined, 'mock-adapter-data');
	}
}
