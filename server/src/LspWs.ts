/* eslint-disable @typescript-eslint/no-unnecessary-condition */
/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2022-2027 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

import type {T_H_FONT2STR, T_INF_INTFONT} from '../../src/types';
import {H_FONTJSON_nm_DEF_FONT} from '../../src/types';
import type {FULL_PATH, PROJECT_PATH} from '../../src/CmnShare';
import {getFn, int, normFp, REG_SCRIPT, REG_SYS_FN, REQ_ID} from '../../src/CmnShare';
	// ⚠️ CmnLib.ts を import してはいけない（fs-extra 一式が LSP に混入する）
import {URI} from 'vscode-uri';
	// vscode 本体から切り出された同一実装。DocumentUri（file:///c%3A/... の
	// ように : が %3A エンコードされる）と toString() の形式が一致するのが
	// 必須要件で、Node 標準の pathToFileURL では一致しない（file:///c:/...
	// になる）ため代替できない（src/docs/build.md §3.10）

/** LSP の DocumentUri（文字列）から FULL_PATH を作る、唯一の入口 */
export const uri2fp = (uri: string): FULL_PATH=> normFp(URI.parse(uri).fsPath);
import {Grammar, type Script} from './Grammar';
import {chkQuote} from './chkQuote';
import {t} from './L10n';
import type {HPRM, PRM_RANGE} from '../../src/AnalyzeTagArg';
import {AnalyzeTagArg, GenCache, idx2LnCol} from '../../src/AnalyzeTagArg';
import type {MD_PARAM_DETAILS, MD_STRUCT} from '../../src/md2json';
	// 【import type】のまま維持すること。md2json.ts は実行すると md.json を
	// 生成するスクリプトなので、値として import すると LSP 起動時に走ってしまう
	// （型は消えるので実行時には何も残らない）
// eslint-disable-next-line @typescript-eslint/no-require-imports
const hMd = <{[tag_nm: string]: MD_STRUCT}>require('./md.json');

/**
 * md.json に焼き込まれているドキュメント URL を BlueSNovel 側へ向け直す。
 *
 * md2json.ts がビルド時に `[[タグ名]](.../SKYNovel/tag.html#タグ名)` を展開して
 * 本文へ埋め込んでいるので、ホバーや補完の説明文も差し替えないと
 * BlueSNovel のプロジェクトから SKYNovel のドキュメントへ飛んでしまう。
 *
 * 描画箇所ごとに置換すると漏れるので、**辞書ごと一度だけ**作り替える。
 * SKYNovel のプロジェクトは module スコープのものをそのまま使う（費用ゼロ）
 *
 * 末尾の「/」が要点。`SKYNovel_gallery/` は「_」で続くのでこの置換に掛からない
 * （BlueSNovel 版のギャラリーが無いため、そのままにしておく）
 */
const URL_SKY_DOC	= 'famibee.github.io/SKYNovel/';
const URL_BLUES_DOC	= 'famibee.github.io/bluesnovel/';
function md2blues(h: {[tag_nm: string]: MD_STRUCT}) {
	return <{[tag_nm: string]: MD_STRUCT}>JSON.parse(
		JSON.stringify(h).replaceAll(URL_SKY_DOC, URL_BLUES_DOC)
	);
}
// import hMd from './md.json' with {type: 'json'};
// import hMd from './md.json' assert {type: 'json'};
import type {T_Exts, T_Fn2Path, T_CFG} from '../../src/ConfigBase';
import {creCFG, SEARCH_PATH_ARG_EXT} from '../../src/ConfigBase';

import {CodeAction, CodeActionKind, CompletionItemKind, Diagnostic, DiagnosticRelatedInformation, DiagnosticSeverity, DocumentSymbol, InlayHint, InlayHintKind, InsertTextFormat, Location, Position, Range, SignatureInformation, SymbolKind, TextDocumentEdit, TextEdit} from 'vscode-languageserver/node';
import type {CodeActionParams, CompletionItem, Connection, Definition, DefinitionLink, DefinitionParams,DocumentLink, DocumentLinkParams, DocumentSymbolParams, InlayHintParams, MarkupContent, ParameterInformation, PrepareRenameParams, ReferenceParams, RenameParams, SignatureHelp, SignatureHelpParams, SymbolInformation, TextDocumentChangeEvent, TextDocumentPositionParams, TextDocuments, WorkspaceEdit, WorkspaceFolder} from 'vscode-languageserver/node';
import type {DocumentUri, TextDocument} from 'vscode-languageserver-textdocument';


export type T_Ext2Snip = [SEARCH_PATH_ARG_EXT, string];
export type T_aExt2Snip = T_Ext2Snip[];

export type T_PP2SNSTR = {[pp: PROJECT_PATH]: string};
export type T_hT2Pp2Kw = {[key in T_KW]: {[pp: PROJECT_PATH]: Set<string>}};

export type T_QuickPickItemEx = {label: string, description: string, uri: string};


//MARK: Lsp local 2 srv
/** LSP が走査するための元データ。`ready`（初回）と `go.res`（以降）で共有 */
type T_SCAN_SRC = {
	pp2s	: T_PP2SNSTR;
	hDefPlg	: {[def_nm: string]: PluginDef};	// 'file:///'なし
	haDiag	: T_H_ADIAG_L2S;
};
type T_L2S_ready = {
	cmd		: 'ready';
	/**
	 * BlueSNovel のプロジェクトか。**LSP 側で判定しない**（拡張機能が知っている）。
	 * 判定は web.ts を読む＝ファイル I/O で、LSP に持ち込むと
	 * ブラウザ版（web worker 拡張ホストは fs / path / process が使えない）への
	 * 移植を塞いでしまう。この LSP は解析専用で I/O を持たない方針
	 */
	is_blues: boolean;
};
export type T_L2S_go_res = T_SCAN_SRC & {
	cmd		: 'go.res';
};
/**
 * **path.json だけが変わったときの再走査**（2026-07-28）。
 *
 * スクリプト本文（実測で送信物の 97.8%・約177KB）を送らない。S は保持済みの
 * `#hPp2Scr`（本文＋パース結果）を使い、パースを飛ばして走査する。
 * スクリプトの追加・変更・削除は `onchg_scr` が別に運ぶ
 */
export type T_L2S_upd_path = {
	cmd			: 'upd_path';
	sPathJson	: string;
	hDefPlg		: {[def_nm: string]: PluginDef};
	haDiag		: T_H_ADIAG_L2S;
};
	export type T_H_ADIAG = {
		mes: string,
		sev: 'E'|'W'|'I'|'H',
	};
	export type T_H_ADIAG_L2S = {[fp: FULL_PATH]: T_H_ADIAG[]};

export type T_L2S_def_plg_upd = {
	cmd		: 'def_plg.upd';
	hDefPlugin	: T_H_PLGDEF;
};
	export type T_H_PLGDEF = {[def_nm: string]: PluginDef};
/**
 * スクリプトの追加・変更・削除を知らせる唯一の口。**何が起きたかは問わない**。
 * S は保持している本文と比べ、変わっていなければ何もしないので、C は気軽に送ってよい
 */
export type T_L2S_onchg_scr = {
	cmd		: 'onchg_scr';
	pp2s	: T_PP2SNSTR;
	aDel?	: PROJECT_PATH[];	// 消えたファイル、またはフォルダ
	haDiag?	: T_H_ADIAG_L2S;
};
export type T_L2S_upd_prj = {
	cmd		: 'upd_prj';
	sPrjJson: string;
};
/** 入力の待ち合わせ中の変更を、いま走査する */
export type T_L2S_flush = {
	cmd		: 'flush';
};
export type T_L2S_hover = {
	cmd		: 'hover';
	fp		: FULL_PATH;
	pos		: Position;
};
export type T_L2S_upd_diag = {
	cmd		: 'upd_diag';
	haDiag	: T_H_ADIAG_L2S;
};

export type T_ALL_L2S
	= T_L2S_ready
	| T_L2S_go_res
	| T_L2S_upd_path
	| T_L2S_def_plg_upd
	| T_L2S_upd_prj
	| T_L2S_flush
	| T_L2S_onchg_scr
	| T_L2S_hover
	| T_L2S_upd_diag
;

// cmd ごとに、その cmd 専用のペイロード型を受け取るハンドラの表
type T_H_CMD2PROC = {
	[K in T_ALL_L2S['cmd']]?: (o: Extract<T_ALL_L2S, {cmd: K}>)=> void;
};


//MARK: Lsp srv 2 local
type T_S2L_LOG = {
	cmd		: 'log';
	txt		: string;
};
type T_S2L_ERR = {
	cmd		: 'error';
	txt		: string;
};

type T_S2L_WS = {
	pathWs	: FULL_PATH;
};
type T_S2L_go = T_S2L_WS & {
	cmd		: 'go';
	// InfFont は載せない。拡張機能は走査完了時の analyze_inf で受け取るので、
	// ここで渡しても初回は初期値（空）、以降は前回分の重複だった
};
/**
 * `#scanAll()` の所要時間の内訳（ms）。§3.7 の「内訳の測定」用。
 *
 * S に fs を持たせない方針は保ったまま計時だけ足している（`performance` のみ）。
 * C 側で `traceMs` に載せ、統合テストから読めるようにする。
 * **「パースが支配的か、検証が支配的か」で改修の可否が変わる**ため、
 * 推定ではなく実測が要る
 */
export type T_MS_SCAN = {
	init	: number;	// #scanBegin + #scanInitAll + #updPath（状態の作り直し）
	parse	: number;	// #grm.resolveScript（パース）
	scan	: number;	// #scanScript（検証・診断・シンボル）
	nfd		: number;	// #scanNFD
	diag	: number;	// #addDiag
	job		: number;	// #scanEnd 内の #aEndingJob（**遅延された検証の本体**）
	end		: number;	// #scanEnd の残り（キーワード集約・マクロ一覧・スニペット）
};
type T_S2L_analyze_inf = T_S2L_WS & {
	cmd		: 'analyze_inf';
	msScan	: T_MS_SCAN;
	aQuickPickMac	: T_QuickPickItemEx[];
	aQuickPickPlg	: T_QuickPickItemEx[];
	aExt2Snip		: T_aExt2Snip;
	InfFont			: T_INF_INTFONT;
};
export type T_S2L_hover_res = T_S2L_WS & {
	cmd		: 'hover.res';
	fp		: FULL_PATH;
	value	: string;
	range	: Range;
};

export type T_ALL_S2L_WS
	= T_S2L_go
	| T_S2L_analyze_inf
	| T_S2L_hover_res;

export type T_ALL_S2L
	= T_S2L_LOG
	| T_S2L_ERR
	| T_ALL_S2L_WS;


type ARG_TAG_PROC = {
	hArg	: HPRM;
	uri		: string;
	pp		: PROJECT_PATH;
	token	: string;
	rng		: Range;
	aDi		: Diagnostic[];
	pBefore	: Position;
	p		: Position;
	rng_nm	: Range;
	aDsOutline	: DocumentSymbol[];
	hRng	: {[key: string]: PRM_RANGE};
	f2s		: T_H_FONT2STR;
};
type MacroDef = {
	loc		: Location;
	hPrm	: HPRM;

	sum?	: string;
	param	: MD_PARAM_DETAILS[];
/*	// NOTE: スニペット
	snippet: {
		nm: string;
		txt: string;
	}[];
 */
	detail?	: string;

	name_v_ln	: number;
	name_v_ch	: number;
}

type PluginDef = {
	uri: string, sl: number, sc: number, el: number, ec: number,
};


type ArgDesc = {[name: string]: {
	label	: string;
	doc		: string;
}};


type TH_FN2LBLRNG = {[label: string]: Range};


type MAP_KW2ALOC = Map<string, Location[]>;

type T_DIAG = {
	mes	: string;
	sev	: DiagnosticSeverity;
};


const	AA_EXT2SNIP: T_aExt2Snip	= [
	[SEARCH_PATH_ARG_EXT.SP_GSM	, '[${1|lay|} layer=${2{{画像レイヤ名}}} fn=...]$0'],
	[SEARCH_PATH_ARG_EXT.SOUND	, '[${1|playse,playbgm|} fn=...]$0'],
	[SEARCH_PATH_ARG_EXT.FONT	, '[span style=\'font-family: ...;\']$0'],
	[SEARCH_PATH_ARG_EXT.SCRIPT	, '[${1|jump,call|} fn=...]$0'],
];
const H_SPAE2IDX: {[spae: string]: number}	= {
	'SP_GSM'	: 0,
	'SOUND'		: 1,
	'FONT'		: 2,
	'SCRIPT'	: 3,
};


const CHK重複_KEY = <const>[
	'マクロ定義',
	'差分名称',
	'レイヤ定義',
	'フレーム定義',
	'文字出現演出定義',
	'文字消去演出定義',
	'一文字マクロ定義',
	'サウンドバッファ宣言',
];
type T_CHK重複_KEY = typeof CHK重複_KEY[number]; // union type

/** 重複警告に出す、定義種別の表示名（キーは識別子なので翻訳しない） */
const DISP_KW: {[key in T_CHK重複_KEY]: ()=> string} = {
	マクロ定義		: ()=> t('Macro definition'),
	差分名称		: ()=> t('Difference name'),
	レイヤ定義		: ()=> t('Layer definition'),
	フレーム定義	: ()=> t('Frame definition'),
	文字出現演出定義: ()=> t('Text-in effect definition'),
	文字消去演出定義: ()=> t('Text-out effect definition'),
	一文字マクロ定義: ()=> t('Single-character macro definition'),
	サウンドバッファ宣言: ()=> t('Sound buffer declaration'),
};

const hInfKw: {[key in T_CHK重複_KEY]: T_KW_VAR} = {
	マクロ定義		: 'マクロ名',
	差分名称		: '差分名称',
	レイヤ定義		: 'レイヤ名',
	フレーム定義	: 'フレーム名',
	文字出現演出定義	: '文字出現演出名',
	文字消去演出定義	: '文字消去演出名',
	一文字マクロ定義	: '一文字マクロ文字',
	サウンドバッファ宣言	: 'サウンドバッファ',
};


const KW_FIX = <const>[	// #scanAll() - #updPath() で設定
	// 実存ファイル組
	'スクリプトファイル名',
	'画像ファイル名',
	'音声ファイル名',
	'HTMLファイル名',
];
type T_KW_FIX = typeof KW_FIX[number]; // union type

// T_NMKW組。スクリプトに登場
const KW_VAR = <const>[
	// CHK重複
	'マクロ名',		// #recDefKw()でついでに #hT2Pp2Kw[i][pp] 記録、
	'差分名称',			// #scanEnd()で #hKey2KW に集積
	'レイヤ名',			// 〃
		'文字レイヤ名',		// #hTagProc -> [add_lay]
		'画像レイヤ名',		// #hTagProc -> [add_lay]
	'フレーム名',		// 〃
	'文字出現演出名',	// 〃
	'文字消去演出名',	// 〃
	'一文字マクロ文字',	// 〃
	'サウンドバッファ',	// 〃

	// 以外
	'代入変数名',	// & 変数操作、[let_ml][let]
	'ジャンプ先',	// * ラベル ほか（スニペット作成に使ってる）
];
type T_KW_VAR = typeof KW_VAR[number]; // union type

type T_KW = T_KW_FIX | T_KW_VAR;

/** 診断に出す、値の種類の表示名（キーは識別子なので翻訳しない） */
const DISP_TYPE: {[key in T_KW]: ()=> string} = {
	スクリプトファイル名	: ()=> t('script file'),
	画像ファイル名	: ()=> t('image file'),
	音声ファイル名	: ()=> t('sound file'),
	HTMLファイル名	: ()=> t('HTML file'),
	マクロ名	: ()=> t('macro'),
	差分名称	: ()=> t('difference name'),
	レイヤ名	: ()=> t('layer'),
	文字レイヤ名	: ()=> t('text layer'),
	画像レイヤ名	: ()=> t('image layer'),
	フレーム名	: ()=> t('frame'),
	文字出現演出名	: ()=> t('text-in effect'),
	文字消去演出名	: ()=> t('text-out effect'),
	一文字マクロ文字	: ()=> t('single-character macro'),
	サウンドバッファ	: ()=> t('sound buffer'),
	代入変数名	: ()=> t('assignment variable'),
	ジャンプ先	: ()=> t('jump target'),
};

const	ACT_NFD_CODE	= 'NFD警告';
const	DATA_DIAG_CLI	= 'cli';	// 拡張機能本体から届いた警告の目印


// 診断メッセージ表。キーを型として使えるよう satisfies で（index signature に
// すると noUncheckedIndexedAccess で全アクセスが undefined 可能になる）
const H_DIAG_MES = {
	ラベル重複: {
		get mes() {return t('Label [$] is duplicated in the same script')},
		sev	: DiagnosticSeverity.Error,
	},
	タグ記述異常: {
		get mes() {return t('Invalid tag syntax [$]')},
		sev	: DiagnosticSeverity.Error,
	},
	タグ閉じ忘れ: {
		get mes() {return t('The tag is not closed. Check that the quotes are paired')},
		sev	: DiagnosticSeverity.Error,
	},
	引用符未対応: {
		get mes() {return t('Check that the quotes are paired. A value may be ignored')},
		sev	: DiagnosticSeverity.Warning,
	},
	属性値改行: {
		get mes() {return t('The quoted value of attribute $ contains a line break')},
		sev	: DiagnosticSeverity.Error,
	},
	マクロ定義_名称異常: {
		get mes() {return t('The name attribute of the macro definition is invalid')},
		sev	: DiagnosticSeverity.Error,
	},
	マクロ定義_同名タグ: {
		get mes() {return t('A macro cannot have the same name as the existing tag [$]')},
		sev	: DiagnosticSeverity.Error,
	},
	マクロ定義_同名プラグイン: {
		get mes() {return t('A macro cannot have the same name as the plugin-defined tag [$]')},
		sev	: DiagnosticSeverity.Error,
	},
	マクロ定義異常: {
		get mes() {return t('Invalid macro definition ([$])')},
		sev	: DiagnosticSeverity.Error,
	},
	一文字マクロ定義_属性異常: {
		get mes() {return t('Invalid attributes in the single-character macro definition [$]')},
		sev	: DiagnosticSeverity.Error,
	},
	ラベル不明: {
		get mes() {return t('Label $ does not exist')},
		sev	: DiagnosticSeverity.Error,
	},
	ラベル先頭: {
		get mes() {return t('Label $ must start with *')},
		sev	: DiagnosticSeverity.Error,
	},
	フォントファイル不明: {
		get mes() {return t('Font file $ does not exist')},
		sev	: DiagnosticSeverity.Error,
	},
	キーワード不明: {
		get mes() {return t('Attribute $: $ not found')},
		sev	: DiagnosticSeverity.Error,
	},
	属性値異常: {
		get mes() {return t('Attribute $ has an invalid value: $')},
		sev	: DiagnosticSeverity.Error,
	},
	未定義マクロ: {
		get mes() {return t('Undefined macro [$] is used, or it is a typo')},
		sev	: DiagnosticSeverity.Warning,
	},
	未使用マクロ: {
		get mes() {return t('Unused macro [$]')},
		sev	: DiagnosticSeverity.Information,
	},
	改行64行超: {
		get mes() {return t('The line-break tags exceed 64 lines')},
		sev	: DiagnosticSeverity.Information,
	},
	snippet_ext属性異常: {
		get mes() {return t('The value must be one of [SP_GSM, SOUND, FONT, SCRIPT]')},
		sev	: DiagnosticSeverity.Error,
	},
	NFD警告: {
		get mes() {return t('The Unicode normalization form of the text is NFD ($)')},
		sev	: DiagnosticSeverity.Warning,
	},
} satisfies {[code_name: string]: T_DIAG};
type T_DIAG_KEY = keyof typeof H_DIAG_MES;

/**
 * 診断メッセージテンプレート（`H_DIAG_MES` / `hDiagL2s`）の `$` を、渡した値で
 * 先頭から順に埋める。`属性値異常`・`キーワード不明` のようにテンプレートに
 * `$` が複数あるものは、呼び出し側で値を複数渡すこと。
 * `String.replace('$', v)` を複数回つなげる旧実装は、置換のたびに文字列を
 * 再スキャンして「最初の `$`」を探すため1回ごとは正しく動くが、
 * 呼び出し回数とテンプレート内の `$` の数が一致しているかはコードの目視でしか
 * 保証できなかった（CodeQL js/incomplete-sanitization 対応でここへ集約した）
 */
function fmtDiagMes(tmpl: string, ...vals: string[]): string {
	// 右から左の文（RLI で始まる訳）では、値を FSI〜PDI で囲む。`*label` の `*` が後ろへ回るため
	const rtl = tmpl.startsWith('\u2067');
	let i = 0;
	return tmpl.replace(/\$/g, ()=> {
		const v = vals[i++] ?? '$';
		return rtl ?`\u2068${v}\u2069` :v;
	});
}

/**
 * ⚠️ **fs を持たせない方針を維持すること。** `server/src/*.ts` の fs 呼び出しは
 * 0件が前提（web worker 拡張ホストでは fs / path / process が使えないため。
 * vscode.dev 対応は要求仕様ではないが、緩い縛りとして維持している）。
 *
 * **C/S の役割分担：C は全文を持たない。S（このクラス）が持ち続け、
 * C は結果だけもらう。** 送信物の 97.8% はスクリプト本文（実測 25ファイル）
 * なので、path.json だけが変わったときはそれを送らない（`T_L2S_upd_path` 参照）。
 */
export class LspWs {
	// === キーワードスニペット（#prepareSnippet() でkey追加・更新。既存はノータッチ）
	readonly	#hK2Snp	: {[key: string]: string}	= {
		イベント名:
`|Click
RightClick
MiddleClick
longpress
swiperight
swipeleft
swipeup
swipedown
UpWheel
DownWheel
Control
Alt
Meta
Backspace
Enter
=
dom=\\S👾+
sn:chgDarkMode
sn:chgNavLang
sn:exported
sn:imported
<ワンキー>
alt+<ワンキー>
ctrl+<ワンキー>
meta+<ワンキー>
shift+<ワンキー>
alt+ctrl+<ワンキー>
ctrl+shift+<ワンキー>
alt+shift+<ワンキー>
alt+ctrl+shift+<ワンキー>
alt+meta+<ワンキー>
ctrl+meta+<ワンキー>
meta+shift+<ワンキー>
alt+ctrl+meta+<ワンキー>
ctrl+meta+shift+<ワンキー>
alt+meta+shift+<ワンキー>
alt+ctrl+meta+shift+<ワンキー>
 
ArrowLeft
ArrowRight
ArrowUp
ArrowDown
F1
F\\d
Tab
Shift
Delete
Home
End
Escape
PageUp
PageDown|`,
		'animation-timing-function':
`|ease
ease-in
ease-out
ease-in-out
linear
step-start
step-end
cubic-bezier(...)|`,
		イージング名:
`|Back.In
Back.InOut
Back.Out
Bounce.In
Bounce.InOut
Bounce.Out
Circular.In
Circular.InOut
Circular.Out
Cubic.In
Cubic.InOut
Cubic.Out
Elastic.In
Elastic.InOut
Elastic.Out
Exponential.In
Exponential.InOut
Exponential.Out
Linear.None
Quadratic.In
Quadratic.InOut
Quadratic.Out
Quartic.In
Quartic.InOut
Quartic.Out
Quintic.In
Quintic.InOut
Quintic.Out
Sinusoidal.In
Sinusoidal.InOut
Sinusoidal.Out|`,
		ブレンドモード名:
`|normal
add
multiply
screen|`,
		フィルター名:
`|blur
noise
color_matrix
black_and_white
brightness
browni
color_tone
contrast
grayscale
hue
kodachrome
lsd
negative
night
polaroid
predator
saturate
sepia
technicolor
tint
to_bgr
vintage|`,
	};

	readonly	#hRegPreWords	: {[key: string]: RegExp}	= {};
	static readonly	#aPredefWrtVar	=
`const.Date.getDateStr
const.Date.getTime
const.sn.aIfStk.length
const.sn.bookmark.json
const.sn.config.book.title
const.sn.config.book.creator
const.sn.config.book.cre_url
const.sn.config.book.publisher
const.sn.config.book.pub_url
const.sn.config.book.detail
const.sn.config.book.version
const.sn.config.init.bg_color
const.sn.config.init.tagch_msecwait
const.sn.config.init.auto_msecpagewait
const.sn.config.init.escape
const.sn.config.window.height
const.sn.config.window.width
const.sn.displayState
const.sn.fn2ext.json
const.sn.frm.（フレーム名）
const.sn.frm.（フレーム名）.alpha
const.sn.frm.（フレーム名）.height
const.sn.frm.（フレーム名）.rotate
const.sn.frm.（フレーム名）.scale_x
const.sn.frm.（フレーム名）.scale_y
const.sn.frm.（フレーム名）.visible
const.sn.frm.（フレーム名）.width
const.sn.frm.（フレーム名）.x
const.sn.frm.（フレーム名）.y
const.sn.isApp
const.sn.isDarkMode
const.sn.isDbg
const.sn.isDebugger
const.sn.isFirstBoot
const.sn.isKidoku
const.sn.isPackaged
const.sn.isPaging
const.sn.key.alternate
const.sn.key.back
const.sn.key.command
const.sn.key.control
const.sn.key.end
const.sn.key.escape
const.sn.last_page_plain_text
const.sn.last_page_text
const.sn.lay.（レイヤ名）
const.sn.lay.（レイヤ名）.（foreかback）.alpha
const.sn.lay.（レイヤ名）.（foreかback）.height
const.sn.lay.（レイヤ名）.（foreかback）.visible
const.sn.lay.（レイヤ名）.（foreかback）.width
const.sn.lay.（レイヤ名）.（foreかback）.x
const.sn.lay.（レイヤ名）.（foreかback）.y
const.sn.log.json
const.sn.Math.PI
const.sn.navigator.language
const.sn.needClick2Play
const.sn.platform
const.sn.screenResolutionX
const.sn.screenResolutionY
const.sn.sound.codecs
const.sn.sound.【buf】.playing
const.sn.vctCallStk.length
save:const.sn.autowc.enabled
save:const.sn.autowc.text
save:const.sn.autowc.time
save:const.sn.layer.（文字レイヤ名）.enabled
save:const.sn.loopPlaying
save:const.sn.mesLayer
save:const.sn.scriptFn
save:const.sn.scriptIdx
save:const.sn.sLog
save:const.sn.styPaging
save:sn.doRecLog
sn.auto.enabled
sn.button.fontFamily
sn.event.domdata.（任意）
sn.eventArg
sn.eventLabel
sn.skip.all
sn.skip.enabled
sn.tagL.enabled
sys:const.sn.aPageLog
sys:const.sn.nativeWindow.x
sys:const.sn.nativeWindow.y
sys:const.sn.save.place
sys:const.sn.sound.BGM.volume
sys:const.sn.sound.SE.volume
sys:const.sn.sound.SYS.volume
sys:const.sn.sound.【buf】.volume
sys:sn.auto.msecLineWait
sys:sn.auto.msecLineWait_Kidoku
sys:sn.auto.msecPageWait
sys:sn.auto.msecPageWait_Kidoku
sys:sn.skip.mode
sys:sn.sound.global_volume
sys:sn.sound.movie_volume
sys:sn.tagCh.canskip
sys:sn.tagCh.doWait
sys:sn.tagCh.doWait_Kidoku
sys:sn.tagCh.msecWait
sys:sn.tagCh.msecWait_Kidoku
sys:TextLayer.Back.Alpha`.split('\n');


	static		#hTag		: {[tag_nm: string]: boolean}	= {};
	static		#hSnippet	: {[tag_nm: string]: string}	= {};
	static	readonly	#aCITag	: CompletionItem[]			= [];

	readonly	#PATH_WS		: FULL_PATH;
	// 以下3つは 'ready' で確定する。既定は SKYNovel（従来の挙動）
	/** このワークスペースのタグ辞書。BlueSNovel ならリンク先を差し替えたもの */
	#hMd			= hMd;
	/** タグリファレンスの基底 URL（末尾は #）。エンジンごとに別サイト */
	#urlTagDoc		= `https://${URL_SKY_DOC}tag.html#`;
	#is_blues		= false;
	readonly	#PATH_PRJ		: FULL_PATH;
	readonly	#LEN_PATH_PRJ	: number;

	readonly	#grm	= new Grammar;


	#fp2pp(fp: FULL_PATH): PROJECT_PATH {return fp.slice(this.#LEN_PATH_PRJ)}
	#pp2fp(pp: PROJECT_PATH): FULL_PATH {return <FULL_PATH>(this.#PATH_PRJ + pp)}

	/** URI を導出する唯一の口。ドライブ・%3A 等は vscode-uri が面倒を見る */
	#uri4fp(fp: FULL_PATH): URI {return URI.file(fp)}
	// 内部の Location.uri はファイルパス。クライアントへ返す時はここで URI にする
	// （Windows の 'c:/…' はそのままだと 'c' という scheme の URI と解釈される）
	#uriStr(fp: string): string {
		return /^https?:/.test(fp) ?fp :String(this.#uri4fp(<FULL_PATH>fp));
	}
	#loc2cli({uri, range}: Location): Location {return {uri: this.#uriStr(uri), range}}


	//MARK: コンストラクタ
	constructor(readonly wf: WorkspaceFolder, private readonly conn: Connection, private readonly docs:TextDocuments<TextDocument>, readonly hasDiagRelatedInfCap: boolean) {
			// wf.uri=file:///c%3A/Users/[略]/win=
			// wf.uri=file:///Users/[略]/mac=
		this.#PATH_WS = uri2fp(wf.uri);
// console.log(`005 fn:LspWs.ts constructor      u2p=${this.#PATH_WS}=  wf.uri=${wf.uri}=`);
		this.#PATH_PRJ = <FULL_PATH>(this.#PATH_WS +'/doc/prj/');
		this.#LEN_PATH_PRJ = this.#PATH_PRJ.length;

		LspWs.#init();

		this.#hTagProc.let_abs =
		this.#hTagProc.let_char_at =
		this.#hTagProc.let_index_of =
		this.#hTagProc.let_length =
		this.#hTagProc.let_replace =
		this.#hTagProc.let_round =
		this.#hTagProc.let_search =
		// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
		this.#hTagProc.let_substr = this.#hTagProc.let!;
		// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
		this.#hTagProc.set_frame = this.#hTagProc.let_frame!;

		this.#hTagProc.event =
		this.#hTagProc.jump =
		// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
		this.#hTagProc.return = this.#hTagProc.s!;
		// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
		this.#hTagProc.else = this.#hTagProc.elsif!;

		for (const [key, sn] of Object.entries(this.#hK2Snp)) {
			const re = sn.slice(1, -1)
			.replaceAll(/([|.+])/g, '\\$1')	// 正規表現のエスケープ
			.replaceAll('<ワンキー>', '\\w+')
			.replaceAll('👾\\', '')		// 特殊文字処理だけど初期値なので問題なし
			.replaceAll('\n', '|');
			this.#hRegPreWords[key] = new RegExp(
				`^(${re})$`,
				key === 'イベント名' ?'i': ''
			);

			this.#hK2Snp[key] = `|${sn.slice(1, -1)
			.replaceAll(/([|,])/g, '\\$1')	// スニペット構文のエスケープ
			.replaceAll('\n', ',')}|`;
		}

		this.#hT2DefKw2ALoc = <{[key in T_CHK重複_KEY]: MAP_KW2ALOC}>Object
		.fromEntries( CHK重複_KEY.map(v=> [v, new Map]) );

		const aKw = [...KW_FIX, ...KW_VAR];
		this.#hKey2KW = <{[key in T_KW]: Set<string>}>Object
		.fromEntries( aKw.map(kw=> [kw, new Set]) );

		this.#hT2Pp2Kw = <T_hT2Pp2Kw>Object.fromEntries( aKw.map(kw=> [kw, {}]) );
	}
	static #init = ()=> {
		this.#init = ()=> { /* empty */ };

		//const command = {title: '「スクリプト再捜査」「引数の説明」', command: 'extension.skynovel.scanScr_trgParamHints'};
		// NOTE: Lsp が呼んでくれない
		// onCompletion() if (trgChr === '[') で呼ぶはず
		for (const [tag_nm, {sum, snippet}] of Object.entries(hMd)) {
			this.#hTag[tag_nm] = true;

			const doc = sum.split(' ')[0] ?? '';
			this.#hTagArgDesc[tag_nm] = {
				label: `[${tag_nm} ...]`,
				doc,
			};

			const documentation: string | MarkupContent = sum
			? {
				// URL_SKY_DOC を使うこと。BlueSNovel 用の差し替えがこの文字列を
				// 探すので、直書きすると置換が黙って効かなくなる
				kind: 'markdown', value: `[${t('Tag reference')}](https://${URL_SKY_DOC}tag.html#${tag_nm})

---
${sum}`,
			} // --- の前に空行がないとフォントサイズが大きくなる
			: '';

			for (const {nm, txt} of snippet) {
				this.#hSnippet[nm] = txt;

				this.#aCITag.push({
					label: nm,
					//	labelDetails: {detail: '=LSP=', description: '***'},
					// 選択で消える不具合
					// detail: labelのすぐ右にくっつく
					// description: 左端
					kind: CompletionItemKind.Snippet,
					//	tags?	: CompletionItemTag[];
					detail: doc, // 最初に出る一覧の右二つ
					documentation,
				});
			}
		}
	}

	destroy() {
		clearTimeout(this.#tmPend);
		this.#mPend.clear();
		for (const re of this.#aWaitFlush.splice(0)) re();	// 応答を返さないまま残さない
	}


	// =======================================
	onRequest(o: T_ALL_L2S) {
// console.log(`Seq_12 ⬆受 cmd:${o.cmd} fn:LspWs.ts onRequest #PATH_WS=${this.#PATH_WS}= o:${Object.keys(o).join(',')}:`);	//NOTE: L2S通信要点
		// 表から引くと cmd ごとに引数型が違う関数のユニオンになるので、
		// 振り分けるこの一箇所だけ型を合わせる（各ハンドラ側は専用の型で受け取れる）
		const proc = <((o: T_ALL_L2S)=> void) | undefined>this.#hCmd2ReqProc[o.cmd];
		proc?.(o);
	}
	#sendRequest(o: T_ALL_S2L) {
// console.log(`Seq_20 ⬇送 cmd:${cmd} fn:LspWs.ts #sendRequest o:${JSON.stringify(o).slice(0, 200)}`);
		void this.conn.sendRequest(REQ_ID, {...o, pathWs: this.#PATH_WS});
	}
	#hCmd2ReqProc: T_H_CMD2PROC	= {
		'ready'		: (o: T_L2S_ready)=> {	// src/Project.ts 準備完了
			if (o.is_blues) {	// リンク先が別サイトなので辞書ごと差し替える
				this.#is_blues = true;
				this.#hMd = md2blues(hMd);
				this.#urlTagDoc = `https://${URL_BLUES_DOC}tag.html#`;
			}
			this.#hCmd2ReqProc = this.#hCmd2ReqProc_Inited;
			this.#noticeGo();
			// ⚠️ ここで #scanAll(o) を直接呼ぶ実装（ready に走査元を同梱して
			// go/go.res の往復を省く）にすると、**ホバーが出なくなる**。
			// 原因未特定。省けるのは IPC 1往復（約1ms）だけなので、
			// 原因が分かるまで従来の go/go.res 経路を維持する
		},
		// これ以上ここに追加してはいけない
	};
	readonly	#hCmd2ReqProc_Inited: T_H_CMD2PROC	= {
		'go.res'		: (o: T_L2S_go_res)=> this.#scanAll(o),	// 終了時に 'analyze_inf'
		'def_plg.upd'	: (o: T_L2S_def_plg_upd)=> {
			const chg = JSON.stringify(this.#hDefPlugin) !== JSON.stringify(o.hDefPlugin);
			this.#hDefPlugin = o.hDefPlugin;
			if (chg && this.#scanned) this.#scanHeld();
		},
		'upd_path'		: ({sPathJson, hDefPlg, haDiag}: T_L2S_upd_path)=> {	// 終了時に 'analyze_inf'
			// 検証結果が変わり得ないなら、素材の一覧だけを更新する
			const skip = this.#scanned
				&& JSON.stringify(this.#hDefPlugin) === JSON.stringify(hDefPlg)
				&& JSON.stringify(this.#haDiag) === JSON.stringify(haDiag)
				&& ! this.#isRefChanged(this.#sPathJson, sPathJson);
			this.#sPathJson = sPathJson;
			this.#hDefPlugin = hDefPlg;
			this.#haDiag = haDiag;
			if (skip) this.#updPathOnly();
			else this.#scanHeld();
		},

		// エディタを介さない変更（外部ツール・追加削除・設定画面の書き換え）
		'onchg_scr'	: (o: T_L2S_onchg_scr)=> this.#onChgScripts(o),
		'upd_prj'	: ({sPrjJson}: T_L2S_upd_prj)=> this.#updPrj(sPrjJson),
		'flush'		: ()=> this.flush(),

		'hover'		: ({fp, pos}: T_L2S_hover)=> {
			this.flush();
			this.#sendRequest(<T_S2L_hover_res>{
				cmd: 'hover.res', pathWs: '', fp, ...this.#genHover(fp, pos),
			});
		},
		'upd_diag'	: ({haDiag}: T_L2S_upd_diag)=> {
			this.#haDiag = haDiag;
			this.#addDiag(haDiag);
			this.#updDiag();
		},
	};
	/** 初回の全走査を要求する（`ready` の応答）。必ず go.res が返ってくる */
	#noticeGo() {this.#sendRequest({cmd: 'go', pathWs: <FULL_PATH>''})}	// #sendRequest が送信直前に上書きする


	// === ファイル開きイベント ===
	onDidOpen({document}: TextDocumentChangeEvent<TextDocument>) {
		const {uri} = document;		// 'file://'付き
		if (! REG_SCRIPT.test(uri)) return;

		const fp = uri2fp(uri);
		const pp = this.#fp2pp(fp);
		// 前の NFD 警告を除いてから調べ直す
		const aOld = this.#fp2Diag[fp];
		if (aOld) this.#fp2Diag[fp] = aOld.filter(d=> d.code !== ACT_NFD_CODE);
		this.#scanNFD(pp, document.getText());

		// == 情報集積仕上げ（ここまでの情報を必要とする）
		// ⚠️ `#scanNFD()` も `#chkTagMacArg()` も**ここに遅延して溜まる**。
		// つまり「検証」の実体の一部はこのループにある。ここを条件付きにする案は
		// **やらない**（2026-07-28 測定）：内訳は #aEndingJob 実行 23.3ms／残り 4.6ms で、
		// 飛ばせるのは残り 4.6ms（全体の 4.7%）だけ。割に合わない
		const tJob = performance.now();
		for (const j of this.#aEndingJob) j();
		this.#aEndingJob = [];
		this.#msScan.job = performance.now() - tJob;

		const aNew = this.#fp2Diag[fp];
		if (aNew) void this.#sendDiag(fp, aNew);
	}
		async #sendDiag(fp: FULL_PATH, diagnostics: Diagnostic[]) {
			await this.conn.sendDiagnostics({uri: String(this.#uri4fp(fp)), diagnostics});
		}


	// === sn変更イベント（手入力が対象・保存前のキー入力で発生） ===
	// 打つたびに走査せず、入力が途切れるまで待つ
	static	readonly	#MS_PEND = 300;
	#mPend	= new Map<PROJECT_PATH, TextDocument>;
	#tmPend	: ReturnType<typeof setTimeout> | undefined;
	#aWaitFlush	: (()=> void)[]	= [];
	onDidChangeContent({document}: TextDocumentChangeEvent<TextDocument>) {
		const {uri} = document;		// 'file://'付き
// console.log(`fn:LspWs.ts onDidChangeContent uri=${uri}=`);
		// 初回の全走査より前は不要（全走査が最新の本文を持ってくる）
		if (! this.#scanned || ! REG_SCRIPT.test(uri)) return;

		const fp = uri2fp(uri);
		if (! fp.startsWith(this.#PATH_PRJ)) return;
		// 全走査（本体の treeProc）が見ないものは、開いても混ぜない。
		// 混ぜると削除が知らされず、残り続ける
		const pp = this.#fp2pp(fp).normalize('NFC');
		if (pp.split('/').some(nm=> REG_SYS_FN.test(nm))) return;

		this.#mPend.set(pp, document);
		clearTimeout(this.#tmPend);
		this.#tmPend = setTimeout(()=> this.flush(), LspWs.#MS_PEND);
	}
	/** 待ち合わせ中の変更をいま走査する。位置を使う要求（名前変更など）の前に呼ぶ */
	flush() {
		clearTimeout(this.#tmPend);
		const pp2s: T_PP2SNSTR = {};
		for (const [pp, doc] of this.#mPend) pp2s[pp] = doc.getText();
		this.#mPend.clear();
		this.#onChgScripts({cmd: 'onchg_scr', pp2s});

		for (const re of this.#aWaitFlush.splice(0)) re();
	}
	/** 待ち合わせ中なら、その走査の後で処理する（アウトラインなど、急がない要求用） */
	afterFlush<T>(fnc: ()=> T): T | Promise<T> {
		if (this.#mPend.size === 0) return fnc();

		return new Promise<void>(re=> this.#aWaitFlush.push(re)).then(fnc);
	}

	/** 本文が変わったか、消えたときだけ走査する */
	#onChgScripts({pp2s, aDel = [], haDiag}: T_L2S_onchg_scr) {
		if (haDiag) this.#haDiag = haDiag;

		let chg = false;
		for (const [pp, s] of Object.entries(pp2s)) {
			if (! REG_SCRIPT.test(pp)) continue;

			this.#mPend.delete(pp);	// こちらの方が新しい
			if (this.#hPp2Scr[pp]?.s === s) continue;

			this.#hPp2Scr[pp] = {s, scr: this.#grm.resolveScript(s)};
			chg = true;
		}
		for (const del of aDel) {
			for (const pp of Object.keys(this.#hPp2Scr)) {
				if (pp !== del && ! pp.startsWith(del +'/')) continue;

				this.#mPend.delete(pp);
				// eslint-disable-next-line @typescript-eslint/no-dynamic-delete
				delete this.#hPp2Scr[pp];
				chg = true;
			}
		}
		if (chg && this.#scanned) this.#scanHeld();
	}
	/** prj.json のうち解析に効くのはエスケープ文字だけ。変われば全ファイルをパースし直す */
	#updPrj(sPrjJson: string) {
		const old = this.#oCfg?.init?.escape ?? '';
		this.#setPrj(sPrjJson);
		if ((this.#oCfg?.init?.escape ?? '') === old) return;

		for (const v of Object.values(this.#hPp2Scr)) v.scr = this.#grm.resolveScript(v.s);
		if (this.#scanned) this.#scanHeld();
	}
	#setPrj(sPrjJson: string) {
		// 書きかけなどで壊れていたら、前の内容のまま進める
		try {this.#oCfg = <T_CFG>JSON.parse(sPrjJson)}
		catch (e) {console.error('fn:LspWs.ts prj.json %o', e)}
		this.#grm.setEscape(this.#oCfg?.init?.escape ?? '');
	}

		static	readonly	#REG_NFD = /.\p{Mn}/ug;
			// https://regex101.com/r/zK46R1/1
			// \p{Lm} ... 【んﾞ】にマッチ。だがここでは関係なさげ
		// 本文ごとの NFD 文字の位置
		readonly	#cchNFD	= new GenCache<{str: string; ln: number; ch: number}[]>;
		#findNFD(s: string) {
			return this.#cchNFD.get(s, ()=> [...s.matchAll(LspWs.#REG_NFD)]
			.filter(([c])=> c !== c.normalize('NFC'))	// NFC 変換しても変化がない NFD 文字は警告しない
			.map(m=> ({str: m[0], ...idx2LnCol(s, m.index)})));
		}
		#scanNFD(pp: PROJECT_PATH, s: string) {
			this.#aEndingJob.push(()=> {
				const fp = this.#pp2fp(pp);	// loc.uri is fp
				const {mes, sev} = this.#hDiagMes.NFD警告;

				for (const {str, ln, ch} of this.#findNFD(s)) {
					(this.#fp2Diag[fp] ??= []).push(Diagnostic.create(
						Range.create(ln, ch +1, ln, ch +2),
						fmtDiagMes(mes, str), sev, ACT_NFD_CODE
					));
				}
			});
		}

	// === ファイル保存前イベント ===
	// onWillSave({document}: TextDocumentWillSaveEvent<TextDocument>) {
	// 	const {uri} = document;		// 'file://'付き
	// 	console.log(`fn:LspWs.ts onWillSave uri=${uri}=`);

	// }

	// === ファイル変更イベント（手入力以外が対象） ===
	// LanguageClientOptions.synchronize.fileEvents（ActivityBar.ts）での設定による
	//	// Changed は保存時に発生する
// 	onDidChangeWatchedFiles({changes}: DidChangeWatchedFilesParams) {
// 		const {uri} = changes[0];	// 'file://'付き
// // console.log(`fn:LspWs.ts onDidChangeWatchedFiles uri=${uri}=`);

// /*
// 		for (const {type, uri} of changes) {
// 			const pp = this.#fp2pp(this.#uri2fp(uri));
// 			if (pp === 'path.json'
// 			&& (type === FileChangeType.Created ||
// 				type === FileChangeType.Changed)) {this.#fullScan(); continue;}
// 					// ここでさせない、Project.ts 主導で
// 		}
// */
// 	}


	// === 識別子上にマウスホバーしたとき表示するヒント ===
	#genHover(fp: FULL_PATH, p: Position): Omit<T_S2L_hover_res, 'cmd'|'pathWs'|'fp'> | undefined {	// 'file:///'なし
		const pp = this.#fp2pp(fp);
		const aUse = this.#hDoc2TagMacUse[pp] ??= [];
		const u = aUse.find(u=> this.#contains(u.rng, p));
		if (! u) return undefined;

		const d = this.docs.get(String(this.#uri4fp(fp)));
		if (! d) return undefined;

		const token = d.getText(u.rng);
		const hVal: {[nm: string]: string} = {};
		const args = token.slice(1 +u.nm.length, -1);
		this.#alzTagArg.parse(args);
		for (const pr of Object.entries(this.#alzTagArg.hPrm)) {
			const [k, v] = pr;
			hVal[k] = v.val;
		}
		const hRng = this.#alzTagArg.parseinDetail(token, u.nm.length, u.rng.start.line, u.rng.start.character);

		// マクロ
		const md = this.#hDefMacro[u.nm];
		if (md) {
			const {param, sum='', loc} = md;
			const onePrmMd = this.#p_prm2md(p, hRng, param, hVal);
			return {range: u.rng, value: `~~~skynovel
(${t('Macro')}) [${u.nm}${
	onePrmMd ?? 	// オンマウスの属性のみ
		param.slice(0, this.#属性表示最大数)	// 属性群を列挙
		.map(mpd=> this.#genPrm2Md(mpd)).join('')
		+ (param.length > this.#属性表示最大数 ?t(' ...(omitted)'): '') +`]
~~~`}
---
${
	(sum +' \n').replace('\n', `[${ t('Defined at: {0}', getFn(loc.uri)) }](${ this.#uriStr(loc.uri) }#L${ String(loc.range.start.line +1) })${ onePrmMd ?'' :'\n\n---\n'+ this.#prmMat2md(param, hVal) }  \n`)	// --- の前に空行がないとフォントサイズが大きくなる
}`
			};
		}

		// タグ
		const td = this.#hMd[u.nm];
		if (td) {
			const {param, sum} = td;
			const onePrmMd = this.#p_prm2md(p, hRng, param, hVal);
			return {range: u.rng, value: `~~~skynovel
(${t('Tag')}) [${u.nm}${
	onePrmMd ?? 	// オンマウスの属性のみ
		param.slice(0, this.#属性表示最大数)	// 属性群を列挙
		.map(mpd=> this.#genPrm2Md(mpd)).join('')
		+ (param.length > this.#属性表示最大数 ?t(' ...(omitted)'): '') +`]
~~~`}
---
${
	sum.replace('\n', `[${ t('Tag reference') }](${this.#urlTagDoc}${u.nm})${ onePrmMd ?'' :'\n\n---\n'+ this.#prmMat2md(param, hVal) }  \n`)	// --- の前に空行がないとフォントサイズが大きくなる
}`
			};
		}

		// プラグイン定義タグ
		const pd = this.#hDefPlugin[u.nm];
		if (pd) return {range: u.rng, value:
`~~~skynovel
(${t('Plugin-defined tag')}) [${u.nm}]
~~~
---
[${ t('Defined at: {0}', getFn(pd.uri)) }](${ this.#uriStr(pd.uri) }#L${ String(pd.sl +1) })`
		};

		return undefined;
	}
	readonly	#属性表示最大数 = 5;
		#p_prm2md(p: Position, hRng: {[key: string]: PRM_RANGE}, param: MD_PARAM_DETAILS[], hVal: {[nm: string]: string}): string | null {
			const pr = Object.entries(hRng).find(([, prm])=> this.#contains(this.#genPrm2Rng(prm), p));
			if (! pr) return null;

			const [prK] = pr;
			const mpd = param.find(({name})=> name === prK);
			if (! mpd) return null;

			return this.#genPrm2Md(mpd) + t(' ...(omitted)') +`]
~~~
---`+ this.#prmMat2md([mpd], hVal);
		}
		#prmMat2md(param: MD_PARAM_DETAILS[], hVal: {[nm: string]: string}): string {
			if (param.length === 0) return '';

			return '\n  \n'+ param.flatMap(({rangetype, name})=> {
// console.log(`fn:LspWs.ts rangetype:${rangetype} 属性名=${name}=`);
				switch (rangetype) {
					case '画像ファイル名':
					case '差分名称（カンマ区切りで複数可）':
					case '差分名称':	break;

					default:	return [];
				}

				return (hVal[name] ?? '').split(',').map(val=> {
					return this.#hKey2KW.画像ファイル名.has(val)
					? `<!-- ${JSON.stringify({name, val})} -->\n`
					: '';
				});
			}).join('  \n');	// 【半角空白二つ + \n】で改行
		}

		readonly	#genPrm2Md = ({name, required, def, rangetype}: MD_PARAM_DETAILS)=> ` ${name}=${
			required === 'y'
			? t('[Required]')+ this.#escHighlight(rangetype)
			: this.#escHighlight(rangetype) +'|'+ this.#escHighlight(def)
		}`;
		readonly	#escHighlight = (s = '')=> {
			if (s.at(0) === '\'' && s.at(-1) === '\'') return s;
			return [']',' '].some(el=> s.includes(el)) ?`'${s}'` :s;
		}


	// === コード補完機能 ===
	//	// 自動補完（初期リストを返すハンドラー）
	onCompletion(prm: TextDocumentPositionParams): CompletionItem[] | undefined {
		const {uri} = prm.textDocument;		// 'file://'付き
		const d = this.docs.get(uri);
		if (! d) return undefined;

		const {position: p, position: {line: l, character: c}} = prm;
		const trgChr = d.getText({start: {line: l, character: c -1}, end: p});
		if (trgChr === '[') return this.#aCITagMacro;	// タグやマクロ候補を表示

		const pp = this.#fp2pp(uri2fp(uri));
		const aUse = this.#hDoc2TagMacUse[pp];
		if (! aUse) return undefined;
		const u = aUse.find(o=> this.#contains(o.rng, p));
		if (! u) return undefined;
		const md = this.#hDefMacro[u.nm] ?? this.#hMd[u.nm];
		if (! md) return undefined;

		// 属性候補を表示
		const {param} = md;
		if (trgChr === ' ') return param.map(({name, comment})=> ({
			label	: name,
			kind	: CompletionItemKind.Field,
			detail	: comment,	// 属性候補選択時のコメント
		}));

		// 属性値候補を表示
		// if (trgChr === '=')
		const token = d.getText(u.rng);
		const hRng = this.#alzTagArg.parseinDetail(token, u.nm.length, u.rng.start.line, u.rng.start.character);
		const pr = Object.entries(hRng).find(([, prm])=> this.#contains(this.#genPrm2Rng(prm), p));
		if (! pr) return undefined;
		const [prK] = pr;
		const mpd = param.find(({name})=> name === prK);
		if (! mpd) return undefined;

		let {rangetype} = mpd;
		switch (rangetype) {
			case 'Boolean':	rangetype = 'true、false'; break;
		}
		if (rangetype.includes('、')) return rangetype.split('、')
		.map(label=> ({label, kind: CompletionItemKind.Keyword,}));

		let kind: CompletionItemKind = CompletionItemKind.Value;
		const words = this.#hK2Snp[rangetype];
		if (! words) return mpd?.def ?[{label: mpd.def, kind,}] :[];

		switch (rangetype) {
			case 'イベント名':	kind = CompletionItemKind.Event;	break;

			case '代入変数名':	kind = CompletionItemKind.Variable;	break;
			case 'ジャンプ先':	kind = CompletionItemKind.Reference;	break;
			case 'レイヤ名':
			case '文字レイヤ名':
			case '画像レイヤ名':	kind = CompletionItemKind.Folder;	break;
			case 'マクロ名':	kind = CompletionItemKind.Function;	break;
			case 'スクリプトファイル名':
			case '画像ファイル名':
			case '音声ファイル名':
			case 'HTMLファイル名':	kind = CompletionItemKind.File;	break;
			case '差分名称':	kind = CompletionItemKind.Struct;	break;

		//	case 'フレーム名':
		//	case 'サウンドバッファ':
		//	case '文字出現演出名':
		//	case '文字消去演出名':

			default:	kind = CompletionItemKind.EnumMember;	break;
		}
		return words.slice(1, -1).split(',').map(label=> ({
			label,
			kind: label.startsWith('const.') ? CompletionItemKind.Constant :kind,
		}));
	}
		#contains({start, end}: Range, {line: l, character: c}: Position): boolean {
			if (l < start.line || end.line < l) return false;
			if (l === start.line && c < start.character) return false;
			if (l === end.line && end.character < c) return false;

			return true;
		}
	#activeUri = '';
	// 自動補完候補の選択
	//	// 補完リストで選択された項目の追加情報を解決するハンドラー
	onCompletionResolve(ci: CompletionItem): CompletionItem {
		// 遅延で各要素の詳細な情報(detail, documentationプロパティ)を
		if (ci.kind === CompletionItemKind.Snippet) {
			const sn = LspWs.#hSnippet[ci.label];
			if (sn) {
			//	ci.insertTextMode = InsertTextMode.asIs;
			//	ci.insertTextMode = InsertTextMode.adjustIndentation;
				ci.insertTextFormat = InsertTextFormat.Snippet;
				ci.insertText = this.#cnvSnippet(sn, getFn(this.#activeUri));
			}
		}

		return ci;
	}
	#cnvSnippet	= (sn: string, _fn_cur_sn: string)=> sn;
	#aCITagMacro		: CompletionItem[]	= [];
	#hFn2JumpSnippet	: {[fn: string]: string}	= {};
	#prepareSnippet() {
		// this.#hK2Snpに key追加・更新するメソッド。既存 key はノータッチ
		for (const [key, set] of Object.entries(this.#hKey2KW)) {
			const str = `|${
				[...set.values()].sort().join('\n')
				// スニペット構文のエスケープ。set はファイル名・識別子等、プロジェクト内を
				// スキャンして集めた値（#scanEnd()）なので、利用者が決めた文字列が含まれ得る。
				// \ もエスケープしないと、値に \ を含むものがあったとき構文が壊れる
				.replaceAll(/[\\|,]/g, '\\$&')
				.replaceAll('\n', ',')
			}|`;
		//	if (this.#hK2Snp[key] !== str) this.#cteScore.updWords(key, set);	// NOTE: Score
				// この中は参照渡しとReq/Res型なので、更新確認は別にいらない
			this.#hK2Snp[key] = str === '||' ?`:${key}` :str;
		}
		// マクロの説明やプラグインの変化はキーワードに現れないので、一覧は毎回作る
		this.#aCITagMacro = [
			// static なので全ワークスペース共有。BlueSNovel はリンク先が違うので
			// 元の要素を書き換えず、複製して差し替える
			...this.#is_blues ?LspWs.#aCITag.map(ci=> ({...ci,
				documentation: typeof ci.documentation === 'object'
				? {...ci.documentation, value: ci.documentation.value
					.replaceAll(URL_SKY_DOC, URL_BLUES_DOC)}
				: ci.documentation,
			})) :LspWs.#aCITag,

			...Object.entries(this.#hDefMacro).map(([nm, {sum}])=> ({
				label	: nm,
			//	labelDetails: {detail: '=LSP=', description: '***'},
				// 選択で消える不具合
					// detail: labelのすぐ右にくっつく
					// description: 左端
				kind	: CompletionItemKind.Snippet,
			//	tags?	: CompletionItemTag[];
				detail	: sum?.split(' ')[0],	// 最初に出る一覧の右二つ
		//		documentation	: docu,
			/*	// 以下は未検討
				deprecated?: boolean;
				preselect?: boolean;
				sortText?: string;
				filterText?: string;
				insertText?: string;
				insertTextFormat?: InsertTextFormat;
				insertTextMode?: InsertTextMode;
				textEdit?: TextEdit | InsertReplaceEdit;
				textEditText?: string;
				additionalTextEdits?: TextEdit[];
				commitCharacters?: string[];
			*/
		//		command	: cmdScanScr_trgPrm,
			//	data?: LSPAny;
			})),

			...Object.entries(this.#hDefPlugin).map(([nm])=> ({
				label	: nm,
				kind	: CompletionItemKind.Snippet,
			//	tags?	: CompletionItemTag[];
				detail	: t('(Tag added by a plugin)'),// 最初に出る一覧の右二つ
			})),
		];

		// NOTE: マクロやプラグインのスニペットは未実装。優先順位低い
		this.#hFn2JumpSnippet = {};
		this.#cnvSnippet = (sn, fn_cur_sn)=> {
			const jsn = this.#hFn2JumpSnippet[fn_cur_sn];
			if (jsn) this.#hK2Snp.ジャンプ先 = jsn;
			else {
				let cur_sn = '';
				const sn = ((this.#hK2Snp.ジャンプ先 ?? '').slice(1, -1) +',')
				.replace(
					new RegExp(`fn=${fn_cur_sn},(?:fn=${fn_cur_sn} [^,|]+,)*`),
					m=> {cur_sn = m; return '';}
				);
				this.#hK2Snp.ジャンプ先
				= this.#hFn2JumpSnippet[fn_cur_sn]
				= `|${(cur_sn + sn).slice(0, -1)}|`;
			}

			return sn.replaceAll(/{{([^}]+)}}/g, (_, key: string)=> this.#hK2Snp[key] ?? '');
		};
	}


	// === 引数の説明 ===
						#hArgDesc		: ArgDesc	= {};
	static	readonly	#hTagArgDesc	: ArgDesc	= {};
	onSignatureHelp(prm: SignatureHelpParams): SignatureHelp | undefined {
		const {uri} = prm.textDocument;		// 'file://'付き
		const pp = this.#fp2pp(uri2fp(uri));
		const aUse = this.#hDoc2TagMacUse[pp];
		if (! aUse) return undefined;

		const {position: p} = prm;
		const u = aUse.find(u=> this.#contains(u.rng, p));
		if (! u) return undefined;
		const md = this.#hDefMacro[u.nm] ?? this.#hMd[u.nm];
		if (! md) return undefined;

		const retSh: SignatureHelp = {signatures: []};
		const {param} = md;
		{
			const ad = this.#hArgDesc[u.nm];
			if (! ad) {
				console.error(`fn:LspWs.ts hArgDesc[${u.nm}] 定義なし`);
				return undefined;
			}
			let sPrm = '';
			const aPI: ParameterInformation[] = [];
			if (param[0]?.name) for (const md of param) {
				const p = this.#genPrm2Md(md);
				sPrm += ' '+ p;
				// 検索文字列、属性概要
				aPI.push({label: p, documentation: {kind: 'markdown', value: md.comment}});
			}

			// 全体、タグ説明
			const si = SignatureInformation.create(`[${u.nm}${sPrm}]`, ad.doc);
			si.parameters = aPI;
			retSh.signatures = [si];
		}

		const d = this.docs.get(uri);
		if (! d) return retSh;
		const token = d.getText(u.rng);
//console.log(`fn:LspWs.ts token:${token}: u.nm:${u.nm}: p(${p.line}, ${p.character}) u.rng.start(${JSON.stringify(u.rng.start)})`);
		const hRng = this.#alzTagArg.parseinDetail(token, u.nm.length, u.rng.start.line, u.rng.start.character);
		const pr = Object.entries(hRng).find(([, prm])=> this.#contains(this.#genPrm2Rng(prm), p));
		if (pr) {
			const [prK] = pr;
			retSh.activeParameter = param.findIndex(p=> p.name === prK);
		}
		//else ret.activeParameter = -1;

		return retSh;
	}


	// === 定義へ移動、定義をここに表示 ===
	onDefinition(prm: DefinitionParams): Definition | DefinitionLink[] | undefined {
		const {uri} = prm.textDocument;		// 'file://'付き
		const pp = this.#fp2pp(uri2fp(uri));
		const aUse = this.#hDoc2TagMacUse[pp] ??= [];
		const p = prm.position;
		const u = aUse.find(u=> this.#contains(u.rng, p));
		if (! u) return undefined;

		let name = u.nm;
		switch (u.nm) {
			case 'macro':
			case 'char2macro':{
				const d = this.docs.get(uri);
				if (! d) return undefined;

				const token = d.getText(u.rng);
				const hRng = this.#alzTagArg.parseinDetail(token, u.nm.length, u.rng.start.line, u.rng.start.character);
				const prm = hRng.name;
				if (! prm) return undefined;

				name = d.getText(this.#genPrm2Rng(prm));
			}
		}

		const locMd = this.#hDefMacro[name]?.loc;
	//	if (locMd) return locMd;	// シンプル版
		return locMd ?[{
			targetUri	: this.#uriStr(locMd.uri),
			targetRange	: locMd.range,
			targetSelectionRange	: locMd.range,	// 一瞬だけ選択する？
		}] :[];
	}

	// === 参照へ移動、参照をここに表示 ===
	onReferences(prm: ReferenceParams): Location[] | undefined {
		const {uri} = prm.textDocument;		// 'file://'付き
		const pp = this.#fp2pp(uri2fp(uri));
		const aUse = this.#hDoc2TagMacUse[pp] ??= [];
		const p = prm.position;
		const u = aUse.find(u=> this.#contains(u.rng, p));
		if (! u) return undefined;

		let name = u.nm;
		switch (u.nm) {
			case 'macro':
			case 'char2macro':{
				const d = this.docs.get(uri);
				if (! d) return undefined;

				const token = d.getText(u.rng);
				const hRng = this.#alzTagArg.parseinDetail(token, u.nm.length, u.rng.start.line, u.rng.start.character);
				const prm = hRng.name;
				if (! prm) return undefined;

				name = d.getText(this.#genPrm2Rng(prm));
				break;
			}
		}

		return this.#hMacro2aLocUse[name]?.map(l=> this.#loc2cli(l));
	}


	// === ドキュメントアウトライン ===
	onDocumentSymbol(prm: DocumentSymbolParams): SymbolInformation[] | DocumentSymbol[] | undefined {
		const {uri} = prm.textDocument;		// 'file://'付き
		const pp = this.#fp2pp(uri2fp(uri));
// console.log(`fn:LspWs.ts onDocumentSymbol pp=${pp} A:${String(pp in this.#hSn2aDsOutline)} B:${JSON.stringify(this.#hSn2aDsOutline[pp])}`);
		return this.#hSn2aDsOutline[pp];
	}

	// === コードアクション ===
	onCodeAction({context :{diagnostics}, textDocument: {uri}}: CodeActionParams): CodeAction[] | undefined {
		// この拡張機能が生成した警告のみを対象とする
		// lsp-sampleで生成した警告の発行元は"ex"であるのでこれでフィルタリング
		const aDiag = diagnostics.filter(d=> d.code === ACT_NFD_CODE);
		if (aDiag.length === 0) return undefined;

		// uriからドキュメントを取得
		const d = this.docs.get(uri);
		if (! d) return undefined;

		return aDiag.map(di=> {
			// 警告範囲のテキスト、つまり大文字のみで構成された単語を取得
			const {start, end} = di.range;
			const rng = Range.create(start.line, start.character -1, end.line, end.character);
			const sOrg = d.getText(rng);
			// コードアクションを生成
			const act = CodeAction.create(
				t('Convert to NFC'),
				{documentChanges: [TextDocumentEdit.create(
				//x	d,	// これだと電球が出ない
					{uri: d.uri, version: d.version},
					[TextEdit.replace(rng, sOrg.normalize('NFC'))],
				)]},
				CodeActionKind.QuickFix,
			);
			act.diagnostics = [di];	// コードアクションと警告を関連付ける
			return act;
		});
	}

	// === リンク ===
	onDocumentLinks(prm: DocumentLinkParams): DocumentLink[] | DocumentSymbol[] | undefined {
		const {uri} = prm.textDocument;		// 'file://'付き
		const fp = uri2fp(uri);
// console.log(`fn:LspWs.ts onDocumentLinks fp:${fp} = ${JSON.stringify(this.#Uri2Links[fp])}`);
		return this.#Uri2Links[fp];
	}
/*
	onDocumentLinkResolve(prm: DocumentLink): DocumentLink | null {
//console.log(`fn:LspWs.ts onDocumentLinkResolve prm:${JSON.stringify(prm)}`);

		return null;
	}
*/

	// === シンボルの名前変更・準備 ===
	onPrepareRename(prm: PrepareRenameParams): Range | {range: Range; placeholder: string;} | undefined {
		const {uri} = prm.textDocument;
		const pp = this.#fp2pp(uri2fp(uri));
		const aUse = this.#hDoc2TagMacUse[pp] ??= [];
		const p = prm.position;
		const u = aUse.find(u=> this.#contains(u.rng, p));
		if (! u) return undefined;
		if (u.nm in LspWs.#hTag) return undefined;		// タグは変名不可
		if (u.nm in this.#hDefPlugin) return undefined;	// プラグイン定義タグは変名不可

		this.#oldName = u.nm;
		return Range.create(	// 変名対象の選択範囲
			u.rng.start.line, u.rng.start.character +1,
			u.rng.start.line, u.rng.start.character +1 +u.nm.length,
		);
	//	return {range: r.range, placeholder: '変更後のマクロ名'};
		// placeholder というより変更前の単語を置き換える
	}
	#oldName = '';
		// eslint-disable-next-line no-irregular-whitespace
		static	readonly	#REG_NG4MAC_NM = /[\s"'#;\]　]+/;
	// === シンボルの名前変更 ===
	onRenameRequest(prm: RenameParams): WorkspaceEdit | undefined {
		const {newName} = prm;
		if (LspWs.#REG_NG4MAC_NM.test(newName)) return undefined;// 異常な文字があります
		if (newName in LspWs.#hTag) return undefined;		// 既にあるタグ名です
		if (newName in this.#hDefMacro) return undefined;	// 既にあるマクロ名です
		if (newName in this.#hDefPlugin) return undefined;	// 既にあるプラグイン定義タグ名です

		const oldName = this.#oldName;
		const md = this.#hDefMacro[oldName];
		if (! md?.loc) return undefined;	// 未定義マクロです
		const locMd = md.loc;

		const changes: {[uri: DocumentUri]: TextEdit[]} = {};
		// 使用箇所
		const aUse = this.#hMacro2aLocUse[oldName];
		if (aUse) {
			this.#hMacro2aLocUse[newName] = aUse;
			// eslint-disable-next-line @typescript-eslint/no-dynamic-delete
			delete this.#hMacro2aLocUse[oldName];

			for (const {uri, range} of aUse) {
				(changes[this.#uriStr(uri)] ??= []).push(TextEdit.replace(range, newName));
			}
		}

		// マクロ定義
		this.#hDefMacro[newName] = md;
		// eslint-disable-next-line @typescript-eslint/no-dynamic-delete
		delete this.#hDefMacro[oldName];

		(changes[this.#uriStr(locMd.uri)] ??= []).push(TextEdit.replace(
			Range.create(
				md.name_v_ln, md.name_v_ch,
				md.name_v_ln, md.name_v_ch +oldName.length,
			),
			newName,
		));

		return {changes};

/*
WorkspaceEdit
	ワークスペースの編集は、ワークスペースで管理されている多くのリソースへの変更を表します。 編集は、`changes` または `documentChanges` のいずれかを提供する必要があります。 documentChanges が存在する場合、クライアントがバージョン管理されたドキュメントの編集を処理できる場合は、`changes` よりも優先されます。
	*
	* バージョン 3.13.0 以降、ワークスペースの編集にリソース操作も含めることができます。 リソース操作が存在する場合、クライアントは提供された順序で操作を実行する必要があります。 たとえば、ワークスペースの編集は、次の 2 つの変更で構成できます。
	* (1) ファイル a.txt の作成と (2) ファイル a.txt にテキストを挿入するテキスト ドキュメントの編集。
	*
	* 無効なシーケンス (例: (1) ファイル a.txt を削除し、(2) ファイル a.txt にテキストを挿入する) は、操作の失敗を引き起こします。 クライアントが障害から回復する方法は、クライアント機能によって記述されます: `workspace.workspaceEdit.failureHandling`

クライアントの機能に応じて、`workspace.workspaceEdit.resourceOperations` ドキュメントの変更は、n 個の異なるテキスト ドキュメントへの変更を表す `TextDocumentEdit` の配列であり、各テキスト ドキュメント編集はテキスト ドキュメントの特定のバージョンに対応します。 または、上記の `TextDocumentEdit` を、ファイル/フォルダの作成、名前変更、および削除操作と混合して含めることができます。
*
* クライアントがバージョン管理されたドキュメントの編集をサポートするかどうかは、`workspace.workspaceEdit.documentChanges` クライアント機能によって表現されます。
*
* クライアントが「documentChanges」も「workspace.workspaceEdit.resourceOperations」もサポートしない場合は、「changes」プロパティを使用したプレーンな「TextEdit」のみがサポートされます。

	documentChanges?: (TextDocumentEdit | CreateFile | RenameFile | DeleteFile)[];

`AnnotatedTextEdit` で参照できる変更注釈のマップ、またはファイル/フォルダ操作の作成、名前変更、および削除。
*
* クライアントがこのプロパティを尊重するかどうかは、クライアントの機能 `workspace.changeAnnotationSupport` によって異なります。

	changeAnnotations?: {
		[id: ChangeAnnotationIdentifier]: ChangeAnnotation;
	};
*/
	}

	// === コード内に挿入して表示するインレイヒント ===
	onInlayHint(prm: InlayHintParams): InlayHint[] | undefined {
		const {uri} = prm.textDocument;		// 'file://'付き
		const pp = this.#fp2pp(uri2fp(uri));
		return [
			this.#hDoc2InlayHint[pp],
			this.#pp2AQuoteInlayHint[pp],
		]
		.flatMap(v=> v ?? []);
			// JavaScriptにおける配列の空要素除去filterパターン #JavaScript - Qiita https://qiita.com/akameco/items/1636e0448e81e17e3646
	}


	// =======================================
	#oCfg = creCFG();
	/** 直近の `#scanAll()` の内訳（ms）。`analyze_inf` で C へ送る */
	#msScan: T_MS_SCAN = {init: 0, parse: 0, scan: 0, nfd: 0, diag: 0, job: 0, end: 0};
	/** `#scanEnd()` に入った時刻。送る直前に `end` を埋めるため */
	#tScanEnd = 0;

	#scanAll({pp2s, hDefPlg, haDiag}: T_SCAN_SRC) {
		this.#setPrj(pp2s['prj.json'] ?? '{}');
		this.#hDefPlugin = hDefPlg;
		this.#haDiag = haDiag;
		this.#sPathJson = pp2s['path.json'] ?? '{}';

		// 消えたスクリプトの残骸を持ち越さないよう、毎回作り直す
		// （本文とパース結果が同じ Map なので、片方だけ残ることがない）
		const t = performance.now();
		this.#hPp2Scr = {};
		for (const [pp, s] of Object.entries(pp2s)) {
			if (REG_SCRIPT.test(pp)) this.#hPp2Scr[pp] = {s, scr: this.#grm.resolveScript(s)};
		}
		const parse = performance.now() - t;

		this.#scanned = true;
		this.#scanHeld(parse);
	}
	#scanned	= false;	// 初回の全走査が済んだか
	#sPathJson	= '{}';
	#haDiag		: T_H_ADIAG_L2S	= {};

	/**
	 * 保持している全ファイルを、**状態を空にしてから**走査する。パースはしない。
	 *
	 * 変わったファイルだけを走査して状態を差し替える方式は、消し忘れが
	 * そのまま不具合になった（消した文字がフォントに残る、など）。
	 * 実測（2026-12-11、50ファイル・367KB、bun）で全走査約35ms・差分約18msと
	 * 差が小さく、打つたびではなく入力が途切れてから走るので、こちらを取る
	 */
	#scanHeld(parse = 0) {
		const ms: T_MS_SCAN = {init: 0, parse, scan: 0, nfd: 0, diag: 0, job: 0, end: 0};
		const now = ()=> performance.now();
		let t = now();

		this.#alzTagArg.nextGen();
		this.#cchNFD.nextGen();
		this.#scanBegin();
		this.#scanInitAll();
		this.#updPath(this.#sPathJson);	// 必ず #scanInitAll() 後
		ms.init = now() - t;

		// 重複定義などは走査順で結果が変わるので、追加の経緯によらない順にする
		for (const pp of Object.keys(this.#hPp2Scr).sort()) {
			t = now();
			this.#scanScript(this.#pp2fp(pp));
			ms.scan += now() - t;

			t = now();
			this.#scanNFD(pp, this.#hPp2Scr[pp]?.s ?? '');
			ms.nfd += now() - t;
		}

		// ⚠️ `#scanEnd()` の**中で** analyze_inf を送るので、先に代入しておく。
		// `end`（#scanEnd 自身の時間）だけは送る直前に埋める
		this.#msScan = ms;
		this.#tScanEnd = now();
		this.#scanEnd();
	}

		// 直近の全走査で参照した素材名（**見つからなかった名前も含む**）と、ワイルドカード指定
		#setRefFn	= new Set<string>;
		#aRefPtn	: RegExp[]	= [];
		/** path.json の変化が、参照している素材に当たるか */
		#isRefChanged(sOld: string, sNew: string): boolean {
			let o: T_Fn2Path, n: T_Fn2Path;
			try {
				o = <T_Fn2Path>JSON.parse(sOld);
				n = <T_Fn2Path>JSON.parse(sNew);
			}
			catch {return true}

			return [...new Set([...Object.keys(o), ...Object.keys(n)])].some(fn=>
				JSON.stringify(o[fn]) !== JSON.stringify(n[fn])
				&& (this.#setRefFn.has(fn) || this.#aRefPtn.some(r=> r.test(fn))));
		}

		/**
		 * 参照している素材に変化が無いときの更新。診断・リンクなどは前回のまま、
		 * 素材の名前一覧とそれを使う補完候補だけを作り直す。
		 * **部分的な再検証はしない**（要るなら `#scanHeld()` で全部やり直す）
		 */
		#updPathOnly() {
			const t = performance.now();
			for (const key of KW_FIX) this.#hKey2KW[key].clear();
			this.#updPath(this.#sPathJson);
			this.#mergeDiffNm();
			this.#msScan = {init: performance.now() - t, parse: 0, scan: 0, nfd: 0, diag: 0, job: 0, end: 0};

			this.#tScanEnd = performance.now();
			this.#sendAnalyzeInf();
		}
		/** 差分名称には画像ファイル名も含める */
		#mergeDiffNm() {
			this.#hKey2KW.差分名称 = new Set([
				...this.#hKey2KW.画像ファイル名,
				...Object.values(this.#hT2Pp2Kw.差分名称).flatMap(v=> [...v.keys()]),
			]);
		}

		#updPath(sJson: string) {
			this.#hPathFn2Exts = {};
			let oJs: T_Fn2Path = {};
			try {oJs = <T_Fn2Path>JSON.parse(sJson)}
			catch (e) {console.error('fn:LspWs.ts path.json %o', e)}
			for (const [nm, v] of Object.entries(oJs)) {
				const h = this.#hPathFn2Exts[nm] = v;
				for (const [ext, w] of Object.entries(h)) {
					if (ext === ':cnt') continue;
					h[ext] = this.#PATH_PRJ + <string>w;

					if (LspWs.#REG_SCRIPT.test(ext)) {
						this.#hKey2KW.スクリプトファイル名.add(nm);
						continue;
					}
					if (LspWs.#REG_SP_GSM.test(ext)) {
						this.#hKey2KW.画像ファイル名.add(nm);
						continue;
					}
					if (LspWs.#REG_SOUND.test(ext)) {
						this.#hKey2KW.音声ファイル名.add(nm);
						continue;
					}
					if (LspWs.#REG_HTML.test(ext)) {
						this.#hKey2KW.HTMLファイル名.add(nm);
						continue;
					}
				}
			}
		}
		static	readonly	#REG_SCRIPT	= new RegExp(SEARCH_PATH_ARG_EXT.SCRIPT);
		static	readonly	#REG_SP_GSM	= new RegExp(SEARCH_PATH_ARG_EXT.SP_GSM);	// https://regex101.com/r/DPaLv3/1
		static	readonly	#REG_SOUND	= new RegExp(SEARCH_PATH_ARG_EXT.SOUND);
		static	readonly	#REG_HTML	= new RegExp(SEARCH_PATH_ARG_EXT.HTML);


	//MARK: ファイル走査系情報追加
	#addDiag(haDiag	: T_H_ADIAG_L2S) {
		// haDiag はクライアントが持つ警告の全部。前回の分は一度全て外す
		for (const [fp, aD] of <[FULL_PATH, Diagnostic[]][]>Object.entries(this.#fp2Diag)) {
			this.#fp2Diag[fp] = aD.filter(d=> d.data !== DATA_DIAG_CLI);
		}

		for (const [fp, aD] of <[FULL_PATH, T_H_ADIAG[]][]>Object.entries(haDiag)) {
			// クライアントからの情報を追加
			(this.#fp2Diag[fp] ??= []).push(...aD.map(d=> ({
				...Diagnostic.create(
					Range.create(0,0,0,0), d.mes, this.#cnvDiagCh2DS(d.sev),
				),
				data	: DATA_DIAG_CLI,
			})));
		}

		// 重複削除
		for (const [fp, aD] of <[FULL_PATH, Diagnostic[]][]>Object.entries(this.#fp2Diag)) {
			this.#fp2Diag[fp] = [...new Map(aD.map(
				d=> [`r:${JSON.stringify(d.range)} m:${
					typeof d.message === 'string' ?d.message :d.message.value
				}`, d]	// LSP 3.18 で message は string | MarkupContent になった
			))].map(([,d])=> d);
		}
	}

	//MARK: ファイル走査系情報表示
	#updDiag() {
		for (const [fp, aD] of Object.entries(this.#fp2Diag)) {
			void this.#sendDiag(<FULL_PATH>fp, aD);
		}
		// スクリプト削除時にエラーや警告を消す
		for (const fp of this.#aOldFp2Diag) {
			if (fp in this.#fp2Diag) continue;
			void this.#sendDiag(fp, []);
		}

		this.#aOldFp2Diag = <FULL_PATH[]>Object.keys(this.#fp2Diag);
	}
	#aOldFp2Diag: FULL_PATH[]	= [];	// スクリプト削除時にエラーや警告を消す用


	#scanBegin() { /* empty */ }
	#aEndingJob	: (()=> void)[]	= [];
	#scanEnd() {
		// == キーワードを全てマージ（スクリプトに登場したもの＋組み込み初期値）
		// 【実存ファイル組】を触ってはいけないので全ループ禁止
		for (const key of KW_VAR) this.#hKey2KW[key] = new Set(
			Object.values(this.#hT2Pp2Kw[key] ??= {})
			.flatMap(v=> [...v.keys()]),
		);
		this.#mergeDiffNm();
		for (const kw of LspWs.#aPredefWrtVar) this.#hKey2KW.代入変数名.add(kw);
		this.#hKey2KW.文字出現演出名.add('default');
		this.#hKey2KW.文字消去演出名.add('default');

		this.#hKey2KW.サウンドバッファ.add('BGM');
		this.#hKey2KW.サウンドバッファ.add('SE');
		this.#hKey2KW.サウンドバッファ.add('SYS');


		// == 情報集積仕上げ（ここまでの情報を必要とする）
		// ⚠️ `#scanNFD()` も `#chkTagMacArg()` も**ここに遅延して溜まる**。
		// つまり「検証」の実体の一部はこのループにある。ここを条件付きにする案は
		// **やらない**（2026-07-28 測定）：内訳は #aEndingJob 実行 23.3ms／残り 4.6ms で、
		// 飛ばせるのは残り 4.6ms（全体の 4.7%）だけ。割に合わない
		const tJob = performance.now();
		for (const j of this.#aEndingJob) j();
		this.#aEndingJob = [];
		this.#msScan.job = performance.now() - tJob;


		// == 本体から届いた警告を足す
		// ⚠️ 遅延検証より後で。`#addDiag()` は配列を作り直すので、先に呼ぶと
		// 検証側が持つ配列（`aDi`）と別物になる
		const tDiag = performance.now();
		this.#addDiag(this.#haDiag);
		this.#msScan.diag = performance.now() - tDiag;


		// == 情報集積ここまで、結果からDB作成系
		for (const i of CHK重複_KEY) this.#chkDupDefKw(i);

		// @@@引用
		for (const [ppBase, setPp] of Object.entries(this.#pp2SetQuotePp)) {
			setPp.forEach(pp=> {
				const scr = this.#hPp2Scr[ppBase]?.scr;
				// eslint-disable-next-line @typescript-eslint/no-dynamic-delete
				if (! scr) {delete this.#pp2AQuoteInlayHint[pp]; return;}

				this.#pp2AQuoteInlayHint[pp] = (this.#pp2AQuoteLine[pp] ?? []).flatMap(ln=> {
					let h = '';
					const len = scr.aToken.length;
					for (let i=0; i<len; ++i) {
						const lnum = (scr.aLNum[i] ?? 0) +1;
						if (lnum < ln) continue;
						if (lnum > ln) break;

						const token = scr.aToken[i] ?? '';
						const uc = token.charCodeAt(0);	// TokenTopUnicode
						if (uc === 10) break;	// \n 改行
						h += token;
					}
					h = h.trim();
					if (! h) return [];

					const i = InlayHint.create(Position.create(ln -1, 0), t('<inherited> ')+ h, InlayHintKind.Parameter);
					i.paddingLeft = true;
					i.paddingRight = true;
					i.tooltip = t('Inherited from the base script');
					return [i];
				});
			});
		}
//this.conn.languages.inlayHint.refresh();

		const {mes, sev} = this.#hDiagMes.未使用マクロ;
		for (const [nm, {hPrm, loc}] of Object.entries(this.#hDefMacro)) {
			if (nm in this.#hMacro2aLocUse) continue;
			if (hPrm?.nowarn_unused?.val) continue;

			const m = fmtDiagMes(mes, nm);
			// 同じ警告は一度全て削除
			for (const [fp2, aD] of <[FULL_PATH, Diagnostic[]][]>Object.entries(this.#fp2Diag)) {
				this.#fp2Diag[fp2] = aD.flatMap(d=> d.message === m ?[] :d);
			}

			// loc.uri is fp
				// loc.uri=/Users/[略]/win/doc/prj/script/main.sn:
				// loc.uri=/Users/[略]/mac/doc/prj/script/main.sn:
			(this.#fp2Diag[<FULL_PATH>loc.uri] ??= []).push(Diagnostic.create(
				loc.range, m, sev
			));
		}




		const d未定義 = this.#hDiagMes.未定義マクロ;
		for (const [nm, aUse] of Object.entries(this.#hMacro2aLocUse)) {
			if (nm in this.#hDefMacro) continue;
			if (nm in this.#hDefPlugin) continue;

			const mes = fmtDiagMes(d未定義.mes, nm);
			// 同じ警告は一度全て削除
			for (const [fp, aD] of <[FULL_PATH, Diagnostic[]][]>Object.entries(this.#fp2Diag)) {
				this.#fp2Diag[fp] = aD.flatMap(d=> d.message === mes ?[] :d);
			}

			for (const {uri, range} of aUse) (this.#fp2Diag[<FULL_PATH>uri] ??= [])
			.push(Diagnostic.create(range, mes, d未定義.sev));
		}
		this.#updDiag();

		const hMacArgDesc: ArgDesc	= {};
		for (const [mac_nm, {sum}] of Object.entries(this.#hDefMacro)) {
			// 重複後の解消時対策としてここでやる
			//（重複時はどれともいえないが、一つならそれが正解・最初の一個を取ればいい）
			hMacArgDesc[mac_nm] = {
				label	: `[${mac_nm} ...]`,
				doc		: sum ?? '',
			};
		}
		this.#hArgDesc = {...LspWs.#hTagArgDesc, ...hMacArgDesc};

		this.#sendAnalyzeInf();
	}
	/** 補完候補を作り直し、結果を通知する */
	#sendAnalyzeInf() {
		const aaExt2Snip = [...AA_EXT2SNIP];
		const aaSnipAdd: string[][] = aaExt2Snip.map(_=> []);
		for (const [mac_nm, {hPrm}] of Object.entries(this.#hDefMacro)) {
			const {snippet_ext} = hPrm;
			if (snippet_ext) {
				const i = H_SPAE2IDX[snippet_ext.val];
				if (i !== undefined) aaSnipAdd[i]?.push(mac_nm);
			}
		}

		this.#prepareSnippet();

		// == 結果を通知系
		this.#sendRequest({
			cmd: 'analyze_inf', pathWs: <FULL_PATH>'',	// #sendRequest が送信直前に上書きする

			// `end` は #scanEnd 全体から `job`（遅延検証）を引いた残り。
			// そうしないと二重に数えて合計が全走査を超える
			msScan	: {
				...this.#msScan,
				end: performance.now() - this.#tScanEnd - this.#msScan.job - this.#msScan.diag,
			},

			aQuickPickMac	: Object.entries(this.#hDefMacro)
			.map(([nm, {sum, loc: {uri}}])=> ({
		//	.map(([nm, {sum, loc: {uri, range}}])=> (<T_QuickPickItemEx>{
				label		: nm,
				description	: `${t('(Macro)')}${sum?.split(' ')[0] ?? ''}`,
				//detail,	// 別の行になる
			//	uri	: `ws-file://${this.#fp2wp(uri)}#L${range.start.line}`,	// 効かない
				uri	: String(this.#uri4fp(<FULL_PATH>uri)),
			})),

			aQuickPickPlg	: Object.entries(this.#hDefPlugin)
			.map(([nm, {uri}])=> ({
				label		: nm,
				description	: t('(Defined by a plugin)'),
				//detail,	// 別の行になる
				uri	: String(this.#uri4fp(<FULL_PATH>uri)),
			})),

			aExt2Snip: aaExt2Snip.map(([spae, snip], i)=> [
				spae,
				snip
				.replace('[${1|', m=> m + (aaSnipAdd[i] ?? []).sort().reverse().map(nm=> nm +',').join(''))
				.replaceAll(/{{([^}]+)}}/g, (_, key: string)=> this.#hK2Snp[key] ?? '')
			]),

			InfFont			: this.#InfFont,
		});
	}
		#cnvDiagCh2DS(sev: string): DiagnosticSeverity {
			switch (sev) {
				case 'E':	return DiagnosticSeverity.Error;
				case 'W':	return DiagnosticSeverity.Warning;
				case 'I':	return DiagnosticSeverity.Information;
			}
			return DiagnosticSeverity.Hint;
		}


	readonly	#hDiagMes = H_DIAG_MES;


	/**
	 * スクリプトの**スナップショット**。本文とパース結果を**必ず対で**持つ。
	 *
	 * - `s`   … 本文。変化の判定と、C から本文を送らない再走査（`#scanHeld()`）に要る
	 * - `scr` … `s` をパースした結果
	 *
	 * ⚠️ **別々の Map にしない。** 以前は `#hScript` と `#hPp2S` に分かれており、
	 * 全走査で片方（本文）だけ作り直していたため、**削除されたスクリプトの
	 * パース結果が `#hScript` に残り続けていた**。
	 *
	 * ⚠️ **`TextDocuments`（開いているファイル）で代用しない。** あちらは
	 * 編集中の最新テキストなので、`scr` をパースした時点のスナップショットと
	 * ずれる。位置情報が食い違い、診断が別の場所を指す。
	 * 二重に持つのは**同じ瞬間の内容であることを保証するため**（実測 25ファイルで約177KB）
	 */
	#hPp2Scr		: {[pp: PROJECT_PATH]: {s: string, scr: Script}}	= {};

	#hDefPlugin		: {[nm: string]: PluginDef}		= {};
	#hDefMacro		: {[nm: string]: MacroDef}		= {};
	#hMacro2aLocUse	: {[nm: string]: Location[]}	= {};
	#hDoc2TagMacUse	: {[pp: PROJECT_PATH]: {nm: string, rng: Range}[]}	= {};


	#hSn2aDsOutline	: {[pp: PROJECT_PATH]: DocumentSymbol[]}	= {};

	#hFn2label		: {[fn: string]: TH_FN2LBLRNG}	= {};	// ラベル存在チェック用

	#hDoc2InlayHint	: {[pp: PROJECT_PATH]: InlayHint[]}	= {};

	#fp2Diag	: {[fp: FULL_PATH]: Diagnostic[]}	= {};
	#Uri2Links	: {[fp: FULL_PATH]: DocumentLink[]}	= {};

	#pp2AQuoteLine	: {[pp: PROJECT_PATH]: number[]}			= {};
	#pp2SetQuotePp	: {[pp: PROJECT_PATH]: Set<PROJECT_PATH>}	= {};
	#pp2AQuoteInlayHint: {[pp: PROJECT_PATH]: InlayHint[]}		= {};

	// === 新キーワード選択値はここに追加する。存在チェックもなるべく同時に
	// #scanInitAll() （やその前後の流れ）でクリア・初期値
	readonly	#hKey2KW	: {[key in T_KW]: Set<string>};
	// キーワード集積・存在チェック用
	readonly	#hT2Pp2Kw	: T_hT2Pp2Kw;

	// キーワード重複チェック用
	readonly	#hT2DefKw2ALoc	: {[key in T_CHK重複_KEY]: MAP_KW2ALOC};


	#scanInitAll() {
		this.#hDefMacro = {};
		this.#hMacro2aLocUse = {};
		this.#hDoc2TagMacUse = {};

		for (const key of KW_VAR) this.#hT2Pp2Kw[key] = {};
		this.#hSn2aDsOutline = {};
		this.#InfFont = {defaultFontName: '', hSn2Font2Str: {}, hFp2FontErr: {}};

		this.#hFn2label = {};

		this.#hDoc2InlayHint = {};

		this.#fp2Diag = {};
		this.#Uri2Links = {};

		for (const m of Object.values(this.#hKey2KW)) m.clear();
		this.#setRefFn.clear();
		this.#aRefPtn = [];
		for (const m of Object.values(this.#hT2DefKw2ALoc)) m.clear();

		this.#pp2AQuoteLine = {};
		this.#pp2SetQuotePp = {};
		this.#pp2AQuoteInlayHint = {};
	}


	// フォントと使用文字情報
	#InfFont	: T_INF_INTFONT	= {
		defaultFontName	: '',
		hSn2Font2Str	: {},
		hFp2FontErr		: {},
	};
	// 戻り値は並び全体を「,」で連結した名前。二つめ以降はフォールバックで使われるので、
	// 使用文字は並びの全フォントへ渡す必要がある（分解は WfbOptFont 側）
	#getFonts2ANm(fonts: string, fp: FULL_PATH, rng: Range): string {
		const aNm = fonts.split(',')
		.map(nm=> /^["'\s]*(?<text>[^,;"']+)/.exec(nm)?.groups?.text ?? '');
			// https://regex101.com/r/TA5y7N/1
			// fonts = Meiryo, "Hiragino Sans", sans-serif;

		for (const nm of aNm) {
			(this.#InfFont.hFp2FontErr[fp] ??= []).push({
				err	: fmtDiagMes(this.#hDiagMes.フォントファイル不明.mes, nm),
				nm,
				sl	: rng.start.line,
				sc	: rng.start.character,
				el	: rng.end.line,
				ec	: rng.end.character,
			});
		}

		return aNm.filter(Boolean).join(',');
	}


			readonly	#alzTagArg	= new AnalyzeTagArg;
	static	readonly	#regValName
		= /(?<=name\s*=\s*)([^"'#;\]]+|(["'#])(.*?)\2)/m;
	#nowFontNm			= H_FONTJSON_nm_DEF_FONT;
	#nowModeVal2font	= false;
	#nowModeVal2fontNm	= H_FONTJSON_nm_DEF_FONT;
	#scanScript(fp: FULL_PATH) {
		const pp = this.#fp2pp(fp);
		this.#hDoc2TagMacUse[pp] = [];

		for (const pp2s of Object.values(this.#hT2Pp2Kw)) pp2s[pp] = new Set;
		this.#InfFont.hFp2FontErr[fp] = [];

		this.#hDoc2InlayHint[pp] = [];

		this.#pp2AQuoteInlayHint[pp] = [];
		let fncCR = (_line: number, _len: number)=> { /* empty */ };
		const mQuoteSn = /([^@.]+)@@@([^@]+)\.sn$/.exec(pp);
			// https://regex101.com/r/RNiWBm/1
		if (mQuoteSn) {
			this.#pp2AQuoteLine[pp] = [];
			fncCR = (line: number, len: number)=> {
				if (line === 0) (this.#pp2AQuoteLine[pp] ??= []).push(1);
				if (len < 2) return;
				for (let i=line +1; i<line +len; ++i) (this.#pp2AQuoteLine[pp] ??= []).push(i +1);
			};

			const ppBase = (mQuoteSn[1] ?? '') +'.sn';
			(this.#pp2SetQuotePp[ppBase] ??= new Set).add(pp);
		}

		const fn = getFn(pp);
		(this.#hT2Pp2Kw.ジャンプ先[pp] ??= new Set()).add(`fn=${fn}`);


		const aDsOutline: DocumentSymbol[] = this.#hSn2aDsOutline[pp] = [];

		const f2s: T_H_FONT2STR = this.#InfFont.hSn2Font2Str[pp] = {};
			// 走査のたびに作り直す。引き継ぐと、消した文字がフォントに残り続ける
		this.#nowFontNm = H_FONTJSON_nm_DEF_FONT;
		this.#nowModeVal2font = false;
		this.#nowModeVal2fontNm	= H_FONTJSON_nm_DEF_FONT;

		// メッセージをクリア
		const aDi: Diagnostic[] = this.#fp2Diag[fp] = [];
		this.#Uri2Links[fp] = [];
		this.#hChkDup = {};

		// procTokenBase を定義、procToken も同値で始める
		this.#procToken = this.#procTokenBase = (p: Position, token: string)=> {
			const uc = token.charCodeAt(0);	// TokenTopUnicode
			const len = token.length;
			if (uc === 9) {p.character += len; return;}	// \t タブ
			if (uc === 10) {fncCR(p.line, len); p.line += len; p.character = 0; return;}// \n 改行
			if (uc === 59) {p.character += len; return;}	// ; コメント
			const rng = Range.create(
				p.line, p.character,
				p.line, p.character +len
			);
			if (uc === 38) {	// & 変数操作・変数表示
				p.character += len;
				if (token.at(-1) === '&') return;

				//変数操作
				try {
					const {name, text} = LspWs.#splitAmpersand(token.slice(1));
					if (name.startsWith('&')) return;

					const kw = name.trim();
					(this.#hT2Pp2Kw.代入変数名[pp] ??= new Set()).add(kw);

					// doc/prj/*/setting.sn の デフォルトフォント
					if (kw === 'def_fonts') {
						[this.#InfFont.defaultFontName = ''] = this.#getFonts2ANm(text, fp, rng).split(',');
						return;
					}

					// 変数代入文字列をフォント生成対象とする機能
					const tx = text.trim();
					if ('"\'#'.includes(tx.at(0) ?? '')) {
						if (this.#nowModeVal2font) f2s[this.#nowModeVal2fontNm] = (f2s[this.#nowModeVal2fontNm] ?? '') + tx.slice(1, -1);
					}
				} catch (e) {console.error('fn:LspWs.ts #scanScriptSrc & %o', e);}
				return;
			}
			if (uc === 42 && token.length > 1) {	// * ラベル
				p.character += len;

				(this.#hT2Pp2Kw.ジャンプ先[pp] ??= new Set()).add(`fn=${fn} label=${token}`);

				const [lbl = ''] = token.split('|');
					// 吉里吉里仕様のセーブラベル名にあたる機能は無いが、属性指定時に
					//「|」後はデフォルト値解釈で無視されるので、この処理がいる
				aDsOutline.push({
					name	: token,
					detail	: '',
					kind	: SymbolKind.Key,
					range	: rng,
					selectionRange	: rng,
				});
				if (lbl.charAt(1) === '*') return;	// 無名ラベルは除外

				this.#chkDupDiag(aDi, 'ラベル重複', lbl, fp, rng);
				(this.#hFn2label[fn] ??= {})[lbl] = rng;
				return;
			}
			if (uc !== 91) {	// 文字表示
				p.character += len;

				aDsOutline.push({
					name	: token,
					detail	: '',
					kind	: SymbolKind.String,
					range	: rng,
					selectionRange	: rng,
				});

				f2s[this.#nowFontNm] = (f2s[this.#nowFontNm] ?? '') + token;
				return;
			}

			// [ タグ開始
			const a_tag = this.#REG_TAG_NAME.exec(token.slice(1, -1));
			const use_nm = a_tag?.groups?.name;
			if (! use_nm) {	// []、[ ]、閉じていないタグの [ など
				const {mes, sev} = this.#hDiagMes[token === '[' ?'タグ閉じ忘れ' :'タグ記述異常'];
				aDi.push(Diagnostic.create(rng, fmtDiagMes(mes, token), sev));
				p.character += len;
				return;
			}

			const pBefore = {...p};
			// 複数行タグでの行カウント補正
			let lineTkn = 0;
			let j = -1;
			while ((j = token.indexOf('\n', j +1)) >= 0) ++lineTkn;
			if (lineTkn <= 0) p.character += len;
			else {
				p.line += lineTkn;
				p.character = len -token.lastIndexOf('\n') -1;
				const {mes, sev} = this.#hDiagMes.改行64行超;
				if (lineTkn > 64) aDi.push(Diagnostic.create(Range.create(
					rng.start.line, Math.max(rng.start.character -1, 0),
					p.line, 0
				), mes, sev));
			}

			(this.#hDoc2TagMacUse[pp] ??= []).push({nm: use_nm, rng: {
				start: rng.start, end: {...p}	// 値が変わるので、この瞬間の値を
			}});

			const rng_nm = Range.create(
				rng.start.line,
				rng.start.character,
				rng.end.line,
				rng.end.character +use_nm.length -len,
			);
			const rngp1 = Range.create(
				rng_nm.start.line,
				rng_nm.start.character +1,
				rng_nm.end.line,
				rng_nm.end.character +1,
			);

			const args = token.slice(1 +use_nm.length, -1);
			// 閉じ忘れでも後ろに ] があるとタグとして切り出され、値が黙って捨てられる
			const bad = chkQuote(args);
			if (bad) {
				const {mes, sev} = this.#hDiagMes[bad === 'quote' ?'引用符未対応' :'タグ閉じ忘れ'];
				// 後ろの行まで飲み込むと、ラベルなども読めなくなる
				aDi.push(Diagnostic.create(Range.create(rng.start, {...p}), mes, lineTkn > 0 ?DiagnosticSeverity.Error :sev));
			}
			if (lineTkn > 0) this.#chkMultiLineVal(aDi, token, use_nm.length, pBefore);
			this.#alzTagArg.parse(args);
			const hArg = this.#alzTagArg.hPrm;
			hArg[':タグ名'] = {val: use_nm};
			if (use_nm in this.#hDefPlugin) return;	// プラグインはここまで

			// 引数検査（マクロ＋タグ）
			const hRng = this.#alzTagArg.parseinDetail(token, use_nm.length, pBefore.line, pBefore.character);
			this.#aEndingJob.push(()=> this.#chkTagMacArg(fp, aDi, use_nm, hArg, hRng));

			if (use_nm in LspWs.#hTag) {this.#hTagProc[use_nm]?.({
				hArg, uri: fp, pp, token, rng: rngp1, aDi, pBefore, p, rng_nm, aDsOutline, hRng, f2s,
			}); return;}

			// ここからマクロのみ
			(this.#hMacro2aLocUse[use_nm] ??= []).push(Location.create(fp, rngp1));
		};

		const p = {line: 0, character: 0};
		try {
			const {aLNum, aToken} = this.#hPp2Scr[pp]?.scr ?? {aLNum: [], aToken: []};
			aToken.forEach((token, i)=> {
				aLNum[i] = p.line;
				if (token === '') return;
				this.#procToken(p, token);
			});
		} catch (e: unknown) {
			console.error(`#scanScript Err ${pp}(${String(p.line)},${String(p.character)}) e:${String(e)}`);
		}

//		if (isUpdScore && path.endsWith('.ssn')) this.#cteScore.updScore(path, this.curPrj, a);		// NOTE: Score
	}

	// コメント／「属性 = 値 |省略値」／それ以外、の順に区切る。$1:属性名、$2:引用符、$3:値、$4:引用符、$5:省略値
	static	readonly	#REG_ATTR_QUOTE = /;[^\n]*|([^\s="'#|;]+)(?:\s|;[^\n]*\n)*=(?:\s|;[^\n]*\n)*(?:(["'#])((?:(?!\2)[^])*)\2|[^\s"'#|;]+)(?:\|(?:(["'#])((?:(?!\4)[^])*)\4|[^\s"'#;]+))?|[^\s;]+/g;
	/** 引用符の中の改行は非サポート（複数行の値は [let_ml] を使う） */
	#chkMultiLineVal(aDi: Diagnostic[], token: string, lenNm: number, from: Position) {
		const pos = (i: number)=> {
			const a = token.slice(0, i).split('\n');
			return Position.create(
				from.line +a.length -1,
				(a.length > 1 ?0 :from.character) +(a.at(-1)?.length ?? 0),
			);
		};
		const top = 1 +lenNm;
		for (const m of token.slice(top, -1).matchAll(LspWs.#REG_ATTR_QUOTE)) {
			const [z, key, , val, , def] = m;
			if (! key || ! (val?.includes('\n') || def?.includes('\n'))) continue;

			const {mes, sev} = this.#hDiagMes.属性値改行;
			aDi.push(Diagnostic.create(
				Range.create(pos(top +m.index), pos(top +m.index +z.length)),
				fmtDiagMes(mes, key), sev,
			));
		}
	}

		#chkTagMacArg(fp: FULL_PATH, aDi: Diagnostic[], use_nm: string, hArg: HPRM, hRng: {[key: string]: PRM_RANGE;}) {
			const param = this.#hDefMacro[use_nm]?.param ?? this.#hMd[use_nm]?.param;
			if (! param) return;

			for (const {name, rangetype} of param) {
				if (rangetype === 'ラベル名') this.#chkJumpArg(fp, aDi, use_nm, name, hArg, hRng);	// ラベルがあればジャンプ系タグ
				const prmArg = hArg[name];
				const rngArg = hRng[name];
				if (! prmArg || ! rngArg) continue;
				// 未使用・未定義はここまで
				const {val} = prmArg;
				if (! this.#chkLiteral(val)) continue; // 変数・文字列操作系ならチェック不能

				const rng = {...rngArg};
				rng.k_ln = rng.v_ln;
				rng.k_ch = rng.v_ch;
				// カンマ区切りで複数可
				const [rt = ''] = rangetype.split('；', 2);	// コメント以後をのぞく
				const a = rt.match(this.#REG_複数指定);
				if (a) {
					const [, one_rt = ''] = a;
					for (const v of val.split(',')) {
						rng.v_len = v.length;
						this.#chkRangeType(aDi, use_nm, hArg, one_rt, v, name, rng);	// Position から作り直さないと反映されない
						rng.k_ch = rng.v_ch += rng.v_len +1;
					}
					continue;
				}
				rng.v_len = val.length;
				this.#chkRangeType(aDi, use_nm, hArg, rt, val, name, rng);
			}
		}
			readonly #REG_複数指定 = /(\S+)（カンマ区切りで複数可）/;

		/** ラベル名を取る属性（label・onenter・onleave）の検査と、飛び先へのリンク作成 */
		#chkJumpArg(fp: FULL_PATH, aDi: Diagnostic[], use_nm: string, name: string, hArg: HPRM, hRng: {[key: string]: PRM_RANGE;}) {
			if (Boolean(hArg.del?.val) && use_nm === 'event') return;

			const argFn = hArg.fn?.val ?? getFn(fp);
			const argLbl = hArg[name]?.val ?? '';
			const prmLbl = hRng[name];

			// エンジンは「*」で始まらないラベルをエラーにする
			if (prmLbl && this.#chkLiteral(argLbl)) {
				const {mes, sev} = this.#hDiagMes.ラベル先頭;
				aDi.push(Diagnostic.create(this.#genPrm2Rng(prmLbl), fmtDiagMes(mes, argLbl), sev));
				return;
			}

			if (! this.#chkLiteral(argFn)) return;	// 変数・文字列操作系ならチェック不能
			this.#setRefFn.add(argFn);
			if (! this.#hKey2KW.スクリプトファイル名.has(argFn)) {
				// [event] の fn は値域が「ジャンプ先」で #chkRangeType() が見ないので、ここで見る。
				// 他のタグは「スクリプトファイル名」としてそちらで検査する
				const prmFn = hRng.fn;
				if (use_nm === 'event' && name === 'label' && prmFn) this.#chkKW(aDi, 'fn', 'スクリプトファイル名', argFn, prmFn);
				return;
			}

			if (this.#chkLiteral4lbl(argLbl) && ! this.#hFn2label[argFn]?.[argLbl]) {
				if (prmLbl) {
					const {mes, sev} = this.#hDiagMes.ラベル不明;
					aDi.push(Diagnostic.create(this.#genPrm2Rng(prmLbl), fmtDiagMes(mes, argLbl), sev));
				}
				return;
			}

			// label は fn のみ指定（冒頭へ）の場合もリンクする。onenter・onleave は指定があるときだけ
			if (name !== 'label' && ! prmLbl) return;

			const to_uri = this.#searchPath(argFn, SEARCH_PATH_ARG_EXT.SCRIPT);
			const lnOpen = (this.#hFn2label[argFn]?.[argLbl]?.start.line ?? 0) + 1;
			const lbl = argLbl ? t('label {0}', argLbl) : t('the top');
			for (const nmArg of name === 'label' ?['fn', 'label'] :[name]) {
				const prm = hRng[nmArg];
				if (! prm) continue;

				(this.#Uri2Links[fp] ??= []).push({
					range: this.#genPrm2Rng(prm),
					target: `${this.#uriStr(to_uri)}#L${String(lnOpen)}`,
					tooltip: t('Open {1} in {0}.sn', argFn, lbl),
				});
			}
		}

		#chkRangeType(aDi: Diagnostic[], use_nm: string, hArg: HPRM, rangetype: string, val: string, name: string, prm: PRM_RANGE) {
			let is属性値正常 = true;
			switch (rangetype) {
				// メソッド系
				case '一文字':	is属性値正常 = val.length === 1;	break;
				case '整数':	is属性値正常 = this.#REG_整数.test(val);	break;
				case '実数':	is属性値正常 = this.#REG_実数.test(val);	break;

				// #hSetWords系
			//	case '代入変数名':	// 観察者効果により存在チェック不可

			//	case 'ジャンプ先':

				case '差分名称':
					if (use_nm === 'add_face') {
						if ('fn' in hArg) break;

						// nameがfnになるので、画像ファイル名としてチェック
						this.#chkKW(aDi, name, '画像ファイル名', val, prm);
						return;
					}

					// KW差分名称 は KW画像ファイル名も含んでいる
					this.#chkKW(aDi, name, rangetype, val, prm);
					return;

				case 'レイヤ名':
				case '文字レイヤ名':
				case '画像レイヤ名':
				case 'マクロ名':
				case 'スクリプトファイル名':
				case '画像ファイル名':
				case '音声ファイル名':
				case 'HTMLファイル名':
				case 'フレーム名':
				case '文字出現演出名':
				case '文字消去演出名':
			//	case 'サウンドバッファ名':	// 観察者効果により存在チェック不可
					this.#chkKW(aDi, name, rangetype, val, prm);
					return;
				// フォントファイルは #getFonts2ANm()→ローカルにて。システムフォントを調べる必要がある

				// #hPreWords系
				case 'イベント名':
				case 'イージング名':
				case 'ブレンドモード名':
					is属性値正常 = this.#hRegPreWords[rangetype]?.test(val) ?? false;	break;

				default:{
	// 値域型（〜、上限省略可能）
	const a値域 = rangetype.match(this.#REG_値域型);
	if (a値域) {
		is属性値正常 = this.#REG_実数.test(val);
		if (! is属性値正常) break;

		const [, 下限, 上限=''] = a値域;
		const v = Number(val);
		if (Number(下限) > v) {is属性値正常 = false; break;}
		if (上限 && v > Number(上限)) {is属性値正常 = false; break;}
		break;
	}

	// 列挙型（,区切り）
	const a列挙型 = rangetype.split('、');
	if (a列挙型.length > 1) is属性値正常 = a列挙型.includes(val);
				}
			}
			if (is属性値正常) return;

			const {mes, sev} = this.#hDiagMes.属性値異常;
			aDi.push(Diagnostic.create(
				this.#genPrm2Rng(prm),
				fmtDiagMes(mes, `${name} (${rangetype})`, val),
				sev
			));
		}
			readonly #REG_整数 = /^[+-]?(?:[1-9]\d*|0)$/;
			readonly #REG_実数 = /^[+-]?\d+(?:\.\d+)?$/;
				// https://regex101.com/r/qnTUaH/1
			readonly #REG_値域型 = /(.+)〜(.+)?/;
				// https://regex101.com/r/qEJo77/1

		#chkDupDiag(aDi: Diagnostic[], key: T_DIAG_KEY, name: string, uri: string, rng: Range) {
			const {mes, sev} = this.#hDiagMes[key];
			if (! this.hasDiagRelatedInfCap) {
				aDi.push(Diagnostic.create(rng, fmtDiagMes(mes, name), sev));
				return;
			}

			const m = this.#hChkDup[key] ??= new Map;
			const d = m.get(name);
			if (! d) {
				m.set(name, Diagnostic.create(rng, fmtDiagMes(mes, name), sev));
				return;
			}
			if (! d.relatedInformation) {
				d.relatedInformation = [];
				aDi.push(d);
			}
			d.relatedInformation.push(DiagnosticRelatedInformation.create(
				Location.create(this.#uriStr(uri), rng),
				t('Other locations')
			));
		}
		#hChkDup	: {[name: string]: Map<string, Diagnostic>}		= {};

		#chkKW(aDi: Diagnostic[], name: string, rangetype: T_KW, val: string, prm: PRM_RANGE): void {
			if (! (rangetype in this.#hKey2KW)) return;
			this.#setRefFn.add(val);	// 素材名でない値も混ざるが、全走査が増えるだけ
			if (this.#hKey2KW[rangetype].has(val)) return;

			const {mes, sev} = this.#hDiagMes.キーワード不明;
			aDi.push(Diagnostic.create(
				this.#genPrm2Rng(prm),
				fmtDiagMes(mes, `${name} (${DISP_TYPE[rangetype]()})`, val),
				sev
			));
		}
		#genPrm2Rng(prm: PRM_RANGE): Range {
			const {k_ln, k_ch, v_ln, v_ch, v_len} = prm;
			return Range.create(k_ln, k_ch, v_ln, v_ch +v_len);
		}

		#chkLiteral(fn: string): boolean {return /^[^*%&"'#]/.test(fn) && fn.at(-1) !== '*'}
		#chkLiteral4lbl(lbl: string): boolean {return /^\*[^*%&"'#]/.test(lbl)}
		#REG_TAG_NAME	= /(?<name>[^\s;\]]+)/;


		#procTokenBase = (_p: Position, _token: string)=> { /* empty */ };
		#procToken:  (p: Position, token: string)=> void= this.#procTokenBase;
		// トークン解析実行するのはこのメソッド
		// [let_ml]処理中は一時差し替え → procToken に復帰
	readonly	#hTagProc: {[nm: string]: (arg: ARG_TAG_PROC)=> void}	= {
		// constructor で上書きしているので注意

		let_ml: ({hArg, pp})=> {
			this.#procToken = (p, token)=> {
				const len2 = token.length;
				let lineTkn = 0;
				let j = -1;
				while ((j = token.indexOf('\n', j +1)) >= 0) ++lineTkn;
				if (lineTkn === 0) p.character += len2; else {
					p.line += lineTkn;
					p.character = len2 -token.lastIndexOf('\n') -1;
				}
				this.#procToken = this.#procTokenBase;
			};

			const nm = hArg.name?.val;
			if (! nm || this.#REG_NO_LITERAL.test(nm)) return;

			(this.#hT2Pp2Kw.代入変数名[pp] ??= new Set()).add(nm);
		},

		let: ({hArg, pp, f2s})=> {
			const nm = hArg.name?.val;
			if (! nm || this.#REG_NO_LITERAL.test(nm)) return;

			(this.#hT2Pp2Kw.代入変数名[pp] ??= new Set()).add(nm);

			// 変数代入文字列をフォント生成対象とする／しない切り替える機能
			if ('val2font' in hArg) this.#nowModeVal2font = Boolean(hArg.val2font.val);
			if ('val2fontNm' in hArg) this.#nowModeVal2fontNm = hArg.val2fontNm.val ?? H_FONTJSON_nm_DEF_FONT;

			if (this.#nowModeVal2font) {
				const tx = (hArg.text?.val ?? '').trim();
				if (tx.at(0) !== '&') f2s[this.#nowModeVal2fontNm] = (f2s[this.#nowModeVal2fontNm] ?? '') + tx;
			}
		},

		// 画面に表示する文字列を属性で持つタグ（フォント生成対象とする）
		ch: arg=> this.#recFontStr(arg, ['text'], this.#getStyleFontNm(arg, this.#nowFontNm)),
		rec_ch: arg=> this.#recFontStr(arg, ['text'], this.#getStyleFontNm(arg, this.#nowFontNm)),
		tcy: arg=> this.#recFontStr(arg, ['t', 'r'], this.#getStyleFontNm(arg, this.#nowFontNm)),
		ruby2: arg=> this.#recFontStr(arg, ['t', 'r'], this.#getStyleFontNm(arg, this.#nowFontNm)),
		graph: arg=> this.#recFontStr(arg, ['r'], this.#getStyleFontNm(arg, this.#nowFontNm)),

		link: arg=> {
			this.#hTagProc.s?.(arg);
			this.#recFontStr(arg, ['hint'], H_FONTJSON_nm_DEF_FONT);

			this.#recAddKw('サウンドバッファ', 'clicksebuf', arg);
			this.#recAddKw('サウンドバッファ', 'entersebuf', arg);
			this.#recAddKw('サウンドバッファ', 'leavesebuf', arg);
		},

		add_frame: arg=> this.#recDefKw('フレーム定義', 'id', arg),

		s: arg=> {
			const {token, rng} = arg;
			arg.aDsOutline.push(DocumentSymbol.create(token, '', SymbolKind.Function, rng, rng));
		},

		fadeoutse: arg=> {this.#recAddKw('サウンドバッファ', 'buf', arg);},
		fadese: arg=> {this.#recAddKw('サウンドバッファ', 'buf', arg);},
		playse: arg=> {this.#recAddKw('サウンドバッファ', 'buf', arg);},
		stopfadese: arg=> {this.#recAddKw('サウンドバッファ', 'buf', arg);},
		stopse: arg=> {this.#recAddKw('サウンドバッファ', 'buf', arg);},
		volume: arg=> {this.#recAddKw('サウンドバッファ', 'buf', arg);},
		wf: arg=> {this.#recAddKw('サウンドバッファ', 'buf', arg);},
		ws: arg=> {this.#recAddKw('サウンドバッファ', 'buf', arg);},
		xchgbuf: arg=> {
			this.#recAddKw('サウンドバッファ', 'buf', arg);
			this.#recAddKw('サウンドバッファ', 'buf2', arg);
		},

		if: arg=> {this.#hTagProc.s?.(arg)},
		elsif: arg=> {this.#hTagProc.s?.(arg)},
		// else:  = elsif

		// event:  = s

		button: arg=> {
			this.#hTagProc.s?.(arg);
			this.#recFontStr(arg, ['text'], this.#getStyleFontNm(arg, H_FONTJSON_nm_DEF_FONT));
			this.#recFontStr(arg, ['hint'], H_FONTJSON_nm_DEF_FONT);

			this.#recAddKw('サウンドバッファ', 'clicksebuf', arg);
			this.#recAddKw('サウンドバッファ', 'entersebuf', arg);
			this.#recAddKw('サウンドバッファ', 'leavesebuf', arg);
		},
		call: arg=> {
			this.#hTagProc.s?.(arg);

			const {pp, hArg, p} = arg;
			const fn = hArg.fn?.val ?? getFn(pp);
			if (fn?.at(-1) !== '*') return;

			const a = this.#cnvFnWildcard2A(fn);
			const i = InlayHint.create({...p}, a.length === 0 ?t('No target') :a.join(','), InlayHintKind.Parameter);
			i.paddingLeft = true;
			i.paddingRight = true;
			i.tooltip = t('Script names matched by the wildcard expression');
			(this.#hDoc2InlayHint[pp] ??= []).push(i);
		},
		// jump:  = s

		// return:  = s

		char2macro: arg=> {
			const {uri, rng, aDi, hArg, hRng} = arg;
			const char = hArg.char?.val ?? '';
			const use_nm = hArg.name?.val ?? '';
			if (! char || ! use_nm) {	// [macro name=]など
				const {mes, sev} = this.#hDiagMes.一文字マクロ定義_属性異常;
				aDi.push(Diagnostic.create(rng, fmtDiagMes(mes, use_nm), sev));
				return;
			}
			this.#recDefKw('一文字マクロ定義', 'char', arg);
			if (use_nm in LspWs.#hTag || use_nm in this.#hDefPlugin) return;

			const {v_ln = 0, v_ch = 0, v_len = 0} = hRng.name ?? {};
			(this.#hMacro2aLocUse[use_nm] ??= []).push(Location.create(uri, Range.create(
				v_ln, v_ch,
				v_ln, v_ch +v_len,
			)));
		},
		macro: arg=> {
			const {uri, token, rng, aDi, pBefore, p, hArg, hRng} = arg;
			const nm = hArg.name?.val;
			if (! nm) {	// [macro name=]など
				const {mes, sev} = this.#hDiagMes.マクロ定義_名称異常;
				aDi.push(Diagnostic.create(rng, mes, sev));
				return;
			}

			if (nm in LspWs.#hTag) {
				const {mes, sev} = this.#hDiagMes.マクロ定義_同名タグ;
				aDi.push(Diagnostic.create(rng, fmtDiagMes(mes, nm), sev));
				return;
			}
			if (nm in this.#hDefPlugin) {
				const {mes, sev} = this.#hDiagMes.マクロ定義_同名プラグイン;
				aDi.push(Diagnostic.create(rng, fmtDiagMes(mes, nm), sev));
				return;
			}

			this.#recDefKw('マクロ定義', 'name', arg);
			if (nm in this.#hDefMacro) return;

			// 新規マクロ定義を登録
			const m = token.match(LspWs.#regValName);
			if (! m) {	// 失敗ケースが思い当たらない
				const {mes, sev} = this.#hDiagMes.マクロ定義異常;
				aDi.push(Diagnostic.create(rng, fmtDiagMes(mes, nm), sev));
				return;
			}

			const param: MD_PARAM_DETAILS[] = [];
			for (const [nm, {val}] of Object.entries(hArg)) {
				if (nm.at(0) !== '%') continue;

				const isRequired = nm.at(-1) !== '?';
				const name = nm.slice(1, isRequired ?undefined :-1);
				const [rangetype = '', def = '', comment = ''] = val.split('|');
//console.log(`fn:LspWs.ts [macro] nm:${nm} name:${name}= rangetype:${rangetype} def:${def} comment:${comment}`);
				param.push({
					name,
					required	: isRequired ?'y' :'',
					def,
					rangetype,
					comment,
				});
			}

			const rng2 = Range.create(
				pBefore.line, pBefore.character,
				p.line, p.character,
			);
			const sum = hArg.sum?.val.replaceAll('\\n', '  \n');
			const {v_ln = 0, v_ch = 0} = hRng.name ?? {};
			this.#hDefMacro[nm] = {
				loc		: Location.create(uri, rng2),
				hPrm	: hArg,
				sum,
				param,
				detail	: hArg.detail?.val.replaceAll('\\n', '  \n'),
				name_v_ln	: v_ln,
				name_v_ch	: v_ch,
			};

			const {snippet_ext} = hArg;
			if (snippet_ext) {
				if (H_SPAE2IDX[snippet_ext.val] === undefined) {
					const {mes, sev} = this.#hDiagMes.snippet_ext属性異常;
					const {k_ln = 0, k_ch = 0, v_ln = 0, v_ch = 0, v_len = 0} = hRng.snippet_ext ?? {};
					aDi.push(Diagnostic.create(Range.create(
						k_ln, k_ch,
						v_ln, v_ch +v_len,
					), fmtDiagMes(mes, nm), sev));
				}
			}

			const ds = DocumentSymbol.create(nm, t('Macro definition'), SymbolKind.Class, rng2, rng2, sum ?[
				DocumentSymbol.create(sum.split(' ')[0] ?? '', undefined, SymbolKind.String, rng2, rng2),
			] :undefined);
			arg.aDsOutline.push(ds);
/*	// NOTE: Score
			if (uri.endsWith('.ssn')) {
				const o: {[k: string]: string} = {};
				for (const [k, v] of Object.entries(hArg)) o[k] = v.val ?? '';
//				this.#cteScore.defMacro(nm, o);
			}
*/
		},

		ch_in_style: arg=> this.#recDefKw('文字出現演出定義', 'name', arg),
		ch_out_style: arg=> this.#recDefKw('文字消去演出定義', 'name', arg),
		add_lay: arg=> {
			const {hArg, pp} = arg;
			const lay = hArg.layer?.val;
			if (! lay) return;
			if ('cond' in hArg && hArg.cond.val === '!const.sn.lay.'+ lay) return;	// タグが実行されない場合があり得るので無視

			(this.#hT2Pp2Kw[
				hArg.class?.val === 'grp' ?'画像レイヤ名' :'文字レイヤ名'
			][pp] ??= new Set()).add(lay);

			this.#recDefKw('レイヤ定義', 'layer', arg);
		},
		add_face: arg=> {
			const {hArg} = arg;
			const nm = hArg.name?.val;
			if (! nm || this.#REG_NO_LITERAL.test(nm)) return;

			this.#recDefKw('差分名称', 'name', arg);
		},
		span: arg=> {
			const s = this.#getStyleFontNm(arg, H_FONTJSON_nm_DEF_FONT);
			if (s) this.#nowFontNm = s;
		},
		lay: arg=> {
			this.#hTagProc.span?.(arg);
		},
	}
		#cnvFnWildcard2A(fn: string): string[] {
			const EXT = 'sn';
			return this.#matchPath('^'+ fn.slice(0, -1) +'.*', EXT).map(v=> decodeURIComponent(getFn(v[EXT] ?? '')))
		}


	readonly	#REG_NO_LITERAL	= /^[%&]/;
	/** style 属性の font-family から使用フォント名を得る。指定が無ければ def */
	#getStyleFontNm({rng, uri, hArg}: ARG_TAG_PROC, def: string): string {
		// [span style='font-family: my_himajihoso; color: skyblue;']
		const fonts = /font-family\s*:\s+(?<fonts>[^;]+)/.exec(hArg.style?.val ?? '')
		?.groups?.fonts ?? '';	// https://regex101.com/r/b93jbp/1
		if (! fonts || fonts.startsWith('#{')) return def;

		return this.#getFonts2ANm(fonts, <FULL_PATH>uri, rng) || def;
	}
	/** 属性値の文字列をフォント生成対象とする。変数・マクロ引数は中身が分からないので除く */
	#recFontStr(arg: ARG_TAG_PROC, aNmArg: string[], font_nm: string) {
		const {hArg, f2s} = arg;
		const str = aNmArg.map(nm=> {
			const v = hArg[nm]?.val ?? '';
			return this.#REG_NO_LITERAL.test(v) ?'' :v;
		}).join('');
		if (! str) return;

		f2s[font_nm] = (f2s[font_nm] ?? '') + str;
	}
	#recAddKw(i: T_KW_VAR, nmArg: string, {hArg, pp}: ARG_TAG_PROC) {
		const kw = hArg[nmArg]?.val;
		if (! kw || this.#REG_NO_LITERAL.test(kw)) return;

		(this.#hT2Pp2Kw[i][pp] ??= new Set()).add(kw);
	}


	// === 重複チェック系 ===
	#recDefKw(i: T_CHK重複_KEY, nmArg: string, {hArg, uri, hRng, pp}: ARG_TAG_PROC) {
		const kw = hArg[nmArg]?.val;
		const rngArg = hRng[nmArg];
		if (! kw || ! rngArg || this.#REG_NO_LITERAL.test(kw)) return;

		const m = this.#hT2DefKw2ALoc[i];
		const a = m.get(kw) ?? [];
		a.push(Location.create(uri, this.#genPrm2Rng(rngArg),));
		m.set(kw, a);

		(this.#hT2Pp2Kw[hInfKw[i]][pp] ??= new Set()).add(kw);
	}
	#chkDupDefKw(i: T_CHK重複_KEY) {
		const diag = t('{0} $ is duplicated', DISP_KW[i]());
		for (const [kw, aLoc] of this.#hT2DefKw2ALoc[i].entries()) {
			if (aLoc.length < 2) continue;

			// 同じ警告は一度全て削除
			const mes = fmtDiagMes(diag, kw);
			for (const [fp, a] of <[FULL_PATH, Diagnostic[]][]>Object.entries(this.#fp2Diag)) {
				this.#fp2Diag[fp] = a.flatMap(d=> d.message === mes ?[] :d);
			}

			const [loc] = aLoc;
			if (this.hasDiagRelatedInfCap && loc) {
				const {uri, range} = loc;
				(this.#fp2Diag[<FULL_PATH>uri] ??= []).push(Diagnostic.create(
					range, mes, undefined, undefined, undefined,
					aLoc.map(location=> ({location, message: t('Other locations')}))
				));
			}
			else for (const {uri, range} of aLoc) (this.#fp2Diag[<FULL_PATH>uri] ??= []).push(Diagnostic.create(range, mes, DiagnosticSeverity.Error));
		}
	}


	static	#splitAmpersand(token: string): {
		name: string;
		text: string;
		cast: string | null;
	} {
		const equa = token.replaceAll('==', '＝').replaceAll('!=', '≠').split('=');
			// != を弾けないので中途半端ではある
		const cnt_equa = equa.length;
		if (cnt_equa < 2 || cnt_equa > 3) throw t('The "&expression" form requires one or two "="');
		const [e0='', e1='', e2=''] = equa;
		if (e1.startsWith('&')) throw t('The "&expression" form does not need "&"');
		return {
			name: e0.replaceAll('＝', '==').replaceAll('≠', '!='),
			text: e1.replaceAll('＝', '==').replaceAll('≠', '!='),
			cast: cnt_equa === 3 ?e2.trim() :null,
		};
	}


	readonly	#REG_PATH = /([^/\s]+)\.([^\d]\w+)/;
		// 4 match 498 step(~1ms)  https://regex101.com/r/tpVgmI/1
	#searchPath(fn: string, extptn: SEARCH_PATH_ARG_EXT = SEARCH_PATH_ARG_EXT.DEFAULT): string {
		if (! fn) throw t('[searchPath] fn is empty');
		if (fn.startsWith('http://')) return fn;
/*
		if (fn.startsWith('downloads:/')) {
			const fp = this.sys.path_downloads + fn.slice(11);
			this.sys.ensureFileSync(fp);
			return fp;
		}
		if (fn.startsWith('userdata:/')) {
			const fp = this.sys.path_userdata + 'storage/'+ fn.slice(10);
			this.sys.ensureFileSync(fp);
			return fp;
		}
*/
		const a = fn.match(this.#REG_PATH);
		let fn0 = a?.[1] ?? fn;
		this.#setRefFn.add(fn0);	// `.` を含む名前は、先頭部分を引く
		const ext = a?.[2] ?? '';
		if (this.#userFnTail) {
			const utn = fn0 +'@@'+ this.#userFnTail;
			if (utn in this.#hPathFn2Exts) {
				if (extptn === SEARCH_PATH_ARG_EXT.DEFAULT) fn0 = utn;
				else for (const e3 of Object.keys(this.#hPathFn2Exts[utn] ?? {})) {
					if (! `|${extptn}|`.includes(`|${e3}|`)) continue;

					fn0 = utn;
					break;
				}
			}
		}
		const h_exts = this.#hPathFn2Exts[fn0];
		if (! h_exts) throw t('File [{0}] does not exist in the search path', fn);

		if (! ext) {	// fnに拡張子が含まれていない
			//	extのどれかでサーチ（ファイル名サーチ→拡張子群にextが含まれるか）
			const hcnt = int(h_exts[':cnt']);
			if (extptn === SEARCH_PATH_ARG_EXT.DEFAULT) {
				if (hcnt > 1) throw t('The specified file [{0}] matches several files. Narrow it down with the search extensions [{1}], or make the file names distinct.', fn, extptn);

				return fn;
			}

			const search_exts = `|${extptn}|`;
			if (hcnt > 1) {
				let cnt = 0;
				for (const e2 of Object.keys(h_exts)) {
					if (! search_exts.includes(`|${e2}|`)) continue;
					if (++cnt > 1) throw t('The specified file [{0}] matches several files. Narrow it down with the search extensions [{1}], or make the file names distinct.', fn, extptn);
				}
			}
			for (const [e, v] of Object.entries(h_exts)) {
				if (search_exts.includes(`|${e}|`)) return String(v);
			}
			throw t('No file matching the search extensions [{0}] exists in the search path. File name searched: [{1}]', extptn, fn);
		}

		// fnに拡張子xが含まれている
		//	ファイル名サーチ→拡張子群にxが含まれるか
		if (extptn !== SEARCH_PATH_ARG_EXT.DEFAULT && ! `|${extptn}|`.includes(`|${ext}|`)) {
			throw t('The extension [{0}] of the specified file does not match the search extensions [{1}]. File name searched: [{2}]', ext, extptn, fn);
		}

		const ret = h_exts[ext];
		if (! ret) throw t('The extension [{0}] does not exist in the search path. File name searched: [{1}], search extensions: [{2}]', ext, fn, extptn);

		return ret;
	}
	#userFnTail		= '';
	#hPathFn2Exts	: T_Fn2Path	= {};

	#matchPath(fnptn: string, extptn: string = SEARCH_PATH_ARG_EXT.DEFAULT): readonly T_Exts[] {
		const aRet :T_Exts[] = [];
		const regPtn = new RegExp(fnptn);
		this.#aRefPtn.push(regPtn);
		const regExt = new RegExp(extptn);
		for (const [fn, h_exts] of Object.entries(this.#hPathFn2Exts)) {
			if (fn.search(regPtn) === -1) continue;
			if (extptn === '') {aRet.push(h_exts); continue;}

			const o :T_Exts = {};
			let isa = false;
			for (const ext of Object.keys(h_exts)) {
				if (ext.search(regExt) === -1) continue;

				o[ext] = fn;
				isa = true;
			}
			if (isa) aRet.push(o);
		}
		return aRet;
	}

}

