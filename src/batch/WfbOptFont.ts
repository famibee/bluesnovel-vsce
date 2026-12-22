/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2025-2026 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

import type {T_H_ADIAG, T_H_ADIAG_L2S} from '../../server/src/LspWs';
import {type T_H_FONTJSON, type T_H_BJ_subset_font, type T_E2V_CNVFONT, type T_E2V_NOTICE_COMPONENT, type T_BJ_subset_font, type T_INF_INTFONT, H_FONTJSON_nm_DEF_FONT} from '../types';
import type {FULL_PATH} from '../CmnLib';
import {foldProc, getFn, is_win, normFp} from '../CmnLib';
import type {PrjCmn} from '../PrjCmn';
import {maskPaths, SubsetWorker} from './SubsetWorker';
import {WatchFile} from './WatchFile';

import {basename, extname, join} from 'node:path';
import {userInfo} from 'node:os';
import {stat} from 'node:fs/promises';
import {copy, existsSync, outputFile, outputFileSync, outputJson, readFileSync, readJson, removeSync} from 'fs-extra';
import {l10n, window, ProgressLocation, type Progress, CancellationToken} from 'vscode';

const PROC_ID = 'cnv.font.subset';


export class WfbOptFont extends WatchFile {
	readonly	#PATH_FONT_JSON	: FULL_PATH;
	readonly	#A_DIR_FONT		: FULL_PATH[]	= [];
	readonly	#A_REP_MASKP2FP	: ((path: string)=> string)[]	= [];
	readonly	#A_REP_FP2MASKP	: ((path: string)=> string)[]	= [];
	readonly	#maskAll		: (mes: string)=> string;	// 文中の全箇所を伏せる
	readonly	#PATH_BATOUT_JSON	: FULL_PATH;

	readonly	#getHead2Mes	: (inp: string)=> string;


	//MARK: コンストラクタ
	constructor(pc: PrjCmn) {
		super(pc);

		const PATH_FONT = <FULL_PATH>`${pc.PATH_WS}/${pc.FLD_SRC}/font`;
		this.#PATH_FONT_JSON = <FULL_PATH>`${PATH_FONT}/font.json`;
		this.#PATH_BATOUT_JSON = <FULL_PATH>`${PATH_FONT}/subset_font.json`;

		const {username} = userInfo();
		const aMat: {mask_path: string, fp: FULL_PATH}[] = [
			{mask_path: '::PATH_PRJ_FONTS::', fp: PATH_FONT},
			{mask_path: '::PATH_USER_FONTS::', fp: <FULL_PATH>(is_win
				? `C:/Users/${username}/AppData/Local/Microsoft/Windows/Fonts`
				: `/Users/${username}/Library/Fonts`)},
			{mask_path: '::PATH_OS_FONTS::', fp: <FULL_PATH>(is_win
				? 'C:/Windows/Fonts'
				: '/Library/Fonts')},
			{mask_path: '::PATH_WS::', fp: pc.PATH_WS},
		];
		for (const o of aMat) {
			this.#A_DIR_FONT.push(o.fp);
			this.#A_REP_MASKP2FP.push(p=> p.replace(o.mask_path, o.fp));
			this.#A_REP_FP2MASKP.push(p=> p.replace(o.fp, o.mask_path));
		}

		this.#maskAll = mes=> maskPaths(mes, aMat, is_win);

		// 匿名フォントディレクトリ名（前端）とその説明
		const H_HEAD2MES: {[head: string]: string} = {
			'::PATH_PRJ_'	: l10n.t('Under {0}/font/', pc.FLD_SRC),
			'::PATH_USER'	: l10n.t('Fonts installed on the OS (per user)'),
			'::PATH_OS_F'	: l10n.t('Fonts installed on the OS (all users)'),
		};
		this.#getHead2Mes = inp=> H_HEAD2MES[inp.slice(0, 11)] ?? inp;
	}

	//MARK: 初期化
	async init(
		noticeChgTxt	: (fp: FULL_PATH)=> Promise<void>,
		noticeDelTxt	: (fp: FULL_PATH)=> Promise<boolean>,
		flushScan		: ()=> Promise<void>,
	) {
		this.#flushScan = flushScan;

		// フォントファイルやテキスト系ファイルの監視
		return this.watchFld(
			// この glob が広いのは**暗号化の網**だから（フォント最適化のためではない）。
			// watchFld は `doc/prj/*/` 始まりのパターンに暗号化を仕込むので、
			// 拡張子を削ると**その拡張子の暗号化が黙って漏れる**。狭めないこと
			'doc/prj/*/*.{sn,json,woff2,woff,otf,ttf,htm,html,css,js}', '',
			async ()=> { /* empty */ },
				// 中身は空。**findFiles(pat) 全件への初回の暗号化を走らせるため**に
				// 渡している（watchFld 内で init の有無が分岐条件になっている）
			async uri=> {
				// 改竄検査のハッシュは path.json にあるので、内容の変更でも作り直す
				if (/\.(js|css)$/.test(uri.path)) this.pc.lasyPathJson();
				await noticeChgTxt(normFp(uri.fsPath));
			},
			async uri=> noticeDelTxt(normFp(uri.fsPath)),
			true,
		);
	}

	#flushScan	: ()=> Promise<void>	= async ()=> { /* empty */ };

	//MARK: 変換有効化
	enable() {return this.#procOnOff(true)}

	//MARK: 変換無効化
	disable() {return this.#procOnOff(false)}

	// 成否を返す。false ならフォント変換は行っていないので、呼び出し元は設定を戻すこと
	async	#procOnOff(minify: boolean): Promise<boolean> {
		// 走査待ちの編集があると、古い使用文字でサブセット化してしまう
		if (minify) await this.#flushScan();

		const o: T_E2V_NOTICE_COMPONENT = {cmd: 'notice.Component', id: PROC_ID, mode: 'wait'};
		await this.pc.ps.cmd2Vue(o);	// 処理中はトグルスイッチを無効にする
		try {
			return await this.pc.muteWatch(async ()=> {
				// 監視を止めているので、暗号化版と path.json はここで合わせる
				const REG = /\.(woff2?|otf|ttf)$/i;
				await this.delOldDiff(REG);
				try {return await this.#switchFont(minify)}
				// 例外は画面の通知に出るので、実パスを伏せる
				catch (e) {throw new Error(this.#maskAll(e instanceof Error ?e.message :String(e)), {cause: e})}
				finally {
					await this.encByReg(REG);
					await this.pc.updPathJson();
				}
			});
		}
		finally {
			o.mode = 'comp';
			await this.pc.ps.cmd2Vue(o);
		}
	}
	async	#switchFont(minify: boolean): Promise<boolean> {
		if (! minify) {
			const oFont = existsSync(this.#PATH_FONT_JSON)
				? <T_H_FONTJSON>await readJson(this.#PATH_FONT_JSON, {encoding: 'utf8'})
				: {};
			await this.#proc(false, oFont);	// 実処理
			return true;
		}

		// フォント出現箇所から生成すべき最小限のフォント情報についてまとめる。
		// キーは font-family の並び（A,B,…）。前のフォントに無い字は後ろで表示する
		let txtDef = '';	// フォント指定の無い本文
		const hGrp: {[nms: string]: string} = {};	// 並びごとの、直接指定された文字
		const addGrp = (aNm: string[], str: string)=> {
			const k = aNm.join(',');
			if (k) hGrp[k] = (hGrp[k] ?? '') + str;
		};
		for (const f2s of Object.values(this.#InfFont.hSn2Font2Str)) {
			for (const [key, str] of Object.entries(f2s)) {
				if (key === H_FONTJSON_nm_DEF_FONT) {txtDef += str; continue}

				const aNm = key.split(',').map(nm=> nm.trim()).filter(Boolean);
				const aOk = aNm.filter(nm=> this.#getFontNm2path(nm));
					// serif など総称フォント名は除く。一つも無ければ、
					// 「未検出」を表示するために先頭だけ残す
				addGrp(aOk.length > 0 ?aOk :aNm.slice(0, 1), str);
			}
		}
		const aNm = this.#getDefFontNms();
		const aDefFontNm = aNm.filter(nm=> this.#getFontNm2path(nm));
			// serif など総称フォント名（ファイルが無いもの）は最適化しようがないので除く
		if (aDefFontNm.length === 0) {	// フォント情報が未取得のまま進むと、名前なしの
			// 変換（.woff2 という出力）に失敗した上でフォントを失うので、ここで中断
			void window.showErrorMessage(l10n.t('Cannot enable font optimization'), {modal: true, detail: `${
				aNm.length === 0
				? l10n.t('Could not identify the default font. Check &def_fonts in setting.sn.')
				: l10n.t('The font file for the default font [{0}] was not found.', aNm.join(', '))
			}
${l10n.t('(The font files were not deleted.)')}`});
			return false;
		}
		addGrp(aDefFontNm, txtDef);
			// &def_fonts も同じ「並び」。二つめ以降も同じ本文で全部サブセット化する

		const hFont: T_H_FONTJSON = {};
		for (const [key, str] of Object.entries(hGrp)) {
			for (const nm of key.split(',')) {
				this.#ensureFont2Str(nm, hFont);
				// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
				hFont[nm]!.txt += str;	// ensureFont2Str により !
			}
		}

		// 文字の重複をなくし最小限とする
		for (const fj of Object.values(hFont)) {
			const s = new Set<string>(Array.from(fj.txt));	// 一意化
				// txt.split('')や [...txt] はサロゲートペアで問題
			fj.txt = [...s].sort().join('');
				// sort()は不要だが中を目視したとき綺麗、github的にも差分が見やすい
		}
		await outputJson(this.#PATH_FONT_JSON, hFont);
			// 非バッチ・内蔵化で不要になったが、処理ログとoff時に元通りにするため

		// 実処理（旧ファイルの削除は変換成功後）
		if (! await this.#proc(true, hFont, hGrp)) return true;

		// 途中で止めた時は、元のフォントへ戻して、スイッチも戻す
		await this.#proc(false, hFont);
		return false;
	}
	/**
	 * デフォルトフォント名（&def_fonts に並べた全部）。
	 * LSP のスクリプト走査結果（#InfFont）が持つのは一つめだけで、走査タイミングに
	 * よっては空のこともあるので、doc/prj/ * /setting.sn の &def_fonts も直接読む
	 */
	#getDefFontNms(): string[] {
		const aNm: string[] = [];
		const add = (nm: string)=> {if (nm && ! aNm.includes(nm)) aNm.push(nm)};

		add(this.#InfFont.defaultFontName);	// setting.sn 以外での指定にも対応

		foldProc(this.pc.PATH_PRJ, ()=> { /* empty */ }, dir=> {
			const fp = <FULL_PATH>`${this.pc.PATH_PRJ}${dir}/setting.sn`;
			if (! existsSync(fp)) return;

			// &def_fonts = 'ipamjm, "Source Han Sans CN"'	; デフォルトフォント
			const m = /(?<!;.*)&def_fonts\s*=\s*((["'#])(.+?)\2|[^;\s]+)/.exec(
				readFileSync(fp, {encoding: 'utf8'})
			);
			if (! m) return;

			for (const s of (m[3] ?? m[1] ?? '').split(',')) {
				add(/^["'\s]*([^,;"']+)/.exec(s)?.[1]?.trim() ?? '');
					// 引用符と前後の空白を落とす。LspWs #getFonts2ANm と同じ扱い
			}
		});
		return aNm;
	}

	/**
	 * 変換に成功したフォントについてだけ、拡張子違いの旧ファイルを削除する。
	 * - 変換対象でないフォント（&def_fonts の二つめ以降など、実行時に
	 *   フォールバックとして使われるもの）は作り直せないので消さない
	 * - 変換に失敗したフォントも、消すと元に戻せないので残す
	 */
	#delOldFont(oBJ: T_H_BJ_subset_font) {foldProc(
		<FULL_PATH>(this.pc.PATH_PRJ +'script/'),
		(fp, nm)=> {
			if (! this.#REG_EXT_FONT.test(nm)) return;

			const ssf = oBJ[getFn(nm)];
			if (! ssf || ssf.err) return;
			if (nm === basename(ssf.out)) return;	// 今回作ったファイル

			// 一つ消せなくても、残りは消す
			try {removeSync(fp)}
			catch (e) {ssf.err += this.#maskAll(e instanceof Error ?e.message :String(e)) +'\n'}
		},
		()=> { /* empty */ },
	)}
	readonly	#REG_EXT_FONT	= /\.(woff2?|otf|ttf)$/i;
				#InfFont	: T_INF_INTFONT	= {	// フォントと使用文字情報
		defaultFontName	: '',
		hSn2Font2Str	: {},
		hFp2FontErr		: {},
	};
	readonly	#ensureFont2Str = (font_nm: string, hFont: T_H_FONTJSON)=> {hFont[font_nm] ??= {
		inp	: this.#getFontNm2path(font_nm)
			.replace(new RegExp(`^.+/${this.pc.FLD_SRC}/font`), '::PATH_PRJ_FONTS::')
				// (new RegExp('\')) の場合は、バックスラッシュは２つ必要
			.replace(
				is_win
				? /C:\/Users\/[^/]+\/AppData\/Local\/Microsoft\/Windows\/Fonts/
				: /\/Users\/[^/]+\/Library\/Fonts/,
				'::PATH_USER_FONTS::'
			)
			.replace(is_win ?'C:/Windows/Fonts' :'/Library/Fonts', '::PATH_OS_FONTS::'),
		txt	: '',
	}};

	//MARK: 実処理
	async #proc(minify: boolean, hFont?: T_H_FONTJSON, hGrp: {[nms: string]: string} = {}) {
		const oFont = hFont ?? <T_H_FONTJSON>await readJson(this.#PATH_FONT_JSON, {encoding: 'utf8'});

		// 実処理（subset-font = WASM）は同期で拡張機能ホストを固めるので、別スレッドで行う。
		// 呼び出しごとに専用の worker を持つ（共有すると、片方の終了がもう片方を止める）
		const sw = new SubsetWorker(join(this.pc.ctx.extensionPath, 'dist', 'subset_font_worker.js'));

		const aP: Promise<void>[] = [];
		let start_cnt = 0;
		const hMissChr: {[nm: string]: Set<string>} = {};	// フォントに無い文字

const cnv: (ssf: T_BJ_subset_font, nm: string, str: string, prg: Progress<{
	message?: string;
	increment?: number;
}>, tknCancel: CancellationToken)=> Promise<void> = minify
	? async (ssf, nm, str, prg, tknCancel)=> {
		try {
			if (tknCancel.isCancellationRequested) return;

			// 処理中のログ（[Open]ボタンから開く）。変換後に欠落文字の一覧で上書きする
			const fnTmp = this.#PATH_BATOUT_JSON.slice(0, -5) +`_${nm}.txt`;
			await outputFile(fnTmp, str, {encoding: 'utf8'});
				// views/vue/StgPkg.vue のボタンから開けるログ

			// 実処理は worker スレッドで行う（WASM は同期で、拡張機能ホストを固めるため）
			const sub = await sw.run({inp: ssf.inp, out: ssf.out, txt: str}, tknCancel);
			if (sub.err) throw new Error(sub.err);

			prg.report({
				increment: 100 /aP.length,
				message: l10n.t('Processing {0}/{1} tasks', String(++start_cnt), String(aP.length)),
			});

			// 出力はできているので失敗扱いにせず、警告は後でまとめる
			const aMiss = sub.aMiss.map(cp=> `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`);
			outputFileSync(fnTmp, sub.warn
				? l10n.t('Could not check for missing characters: {0}', {	// worker は英語で返す
					'Font collections (.ttc) are not supported'	: l10n.t('Font collections (.ttc) are not supported'),
					'The font has no cmap table'	: l10n.t('The font has no cmap table'),
				}[sub.warn] ?? sub.warn) +'\n'
				: aMiss.length === 0
				? l10n.t('No missing characters (no missing glyphs)\n')
				: `Missing glyphs for requested Unicodes: [${aMiss.map(c=> `'${c}'`).join(', ')}]\n`, {encoding: 'utf8'});
			if (sub.aMiss.length > 0) hMissChr[nm] = new Set(sub.aMiss.map(cp=> String.fromCodePoint(cp)));
		} catch (e) {
			ssf.err += (e instanceof Error ?e.message :`err subset "${ssf.inp}"`) +'\n';
			ssf.err = this.#maskAll(ssf.err);	// 例外メッセージに生パスが含まれうる
		}
	}
	: ssf=> copy(ssf.inp, ssf.out);


		const oBJ: T_H_BJ_subset_font = {};
		let cancelled = false;
		await window.withProgress({
			location	: ProgressLocation.Notification,
			title		: l10n.t('Font optimization process'),
			cancellable	: true,
		}, async (prg: Progress<{
			message?: string;
			increment?: number;
		}>, tknCancel: CancellationToken)=> {
			for (const [nm, {inp, txt}] of Object.entries(oFont)) {
				let inp2 = inp;
				for (const fnc of this.#A_REP_MASKP2FP) inp2 = fnc(inp2);
				const ssf = oBJ[nm] = {
					inp: inp2,
					out: `${this.pc.PATH_WS}/doc/prj/script/${nm}${minify ?'.woff2' :extname(inp)}`,
					iSize: 0, oSize: 0, err: '',
				};
				if (! inp2 || ! existsSync(inp2)) {
					ssf.err = l10n.t('Conversion failed. Check that the input file {1} for font [{0}] exists.', nm, inp ?getFn(inp) + extname(inp) :l10n.t('(not found)'));
					continue;
				}

				aP.push(cnv(ssf, nm, txt, prg, tknCancel));
			}
			try {await Promise.allSettled(aP)}
			finally {sw.term()}
			cancelled = minify && tknCancel.isCancellationRequested;
		});

		for (const [nm, ssf] of Object.entries(oBJ)) {
			if (! ssf.err) {	// 既に失敗しているものは二重にメッセージを出さない
				if (existsSync(ssf.out)) {
					ssf.iSize = (await stat(ssf.inp)).size;
					ssf.oSize = (await stat(ssf.out)).size;
				}
				else ssf.err += this.#maskAll(l10n.t('Conversion failed. The output file {0} does not exist.', ssf.out));
			}
			// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
			ssf.inp = oFont[nm]!.inp;	// プライベートな環境値を塗りつぶす（失敗時も）
		}

		// 成功したものだけ、拡張子違いの旧ファイルを削除する（disp() が
		// ssf.out を書き換えるので、その前に。また警告を ssf.err へ入れる前に）
		this.#delOldFont(oBJ);

		this.#addWarnMissChr(oBJ, hMissChr, hGrp);

		// フォント情報更新
		await this.disp(oBJ);
		return cancelled;
	}


	/**
	 * フォントに含まれない文字の警告を ssf.err へ追加する。
	 * font-family の並びのどれかが持っていれば表示できるので、並びのどれにも
	 * 無い文字だけを、並びの先頭（変換できたもの）で警告する
	 */
	#addWarnMissChr(oBJ: T_H_BJ_subset_font, hMissChr: {[nm: string]: Set<string>}, hGrp: {[nms: string]: string}) {
		const hWarn: {[nm: string]: Set<string>} = {};
		for (const [key, str] of Object.entries(hGrp)) {
			const aOk = key.split(',').filter(nm=> oBJ[nm] && ! oBJ[nm].err);
			const [top] = aOk;
			if (! top) continue;	// 全部失敗。エラーは表示済み

			for (const c of str) {
				if (this.#REG_VARIATION_SEL.test(c)) continue;
				if (aOk.every(nm=> hMissChr[nm]?.has(c))) (hWarn[top] ??= new Set).add(c);
			}
		}
		for (const [nm, s] of Object.entries(hWarn)) {	// 上の判定が終わってから書き込む
			const ssf = oBJ[nm];
			if (ssf) ssf.err += l10n.t('{0} output warning: the font file does not contain these characters [{1}]. Press the [Open] button to check the log (Missing glyphs ...).\n', nm, [...s].sort().join());
		}
	}
		// 異体字セレクタ。フォントは通常の文字対応表でなく異体字の表に持つので、
		// 対応していても、cmap（format 4/12）だけを見る cmapSet() では「無い」と出る
		readonly	#REG_VARIATION_SEL	= /[\uFE00-\uFE0F\u{E0100}-\u{E01EF}]/u;

	updDiag(InfFont: T_INF_INTFONT): T_H_ADIAG_L2S {
		this.#InfFont = InfFont;

		const haDiag: T_H_ADIAG_L2S = {};
		for (const [fp, a] of Object.entries(InfFont.hFp2FontErr)) {
			const aD: T_H_ADIAG[] = [];
			for (const {err, nm} of a) {
				if (this.#getFontNm2path(nm)) continue;

				aD.push({mes: err, sev: 'E'});
			}
			if (aD.length > 0) haDiag[<FULL_PATH>fp] = aD;
		}
		return haDiag;
	}
		#getFontNm2path(font_nm: string): FULL_PATH {
			for (const base of this.#A_DIR_FONT) {
				for (const ext of ['woff2','otf','ttf','WOFF2','OTF','TTF']) {
					const path = <FULL_PATH>`${base}/${font_nm}.${ext}`;
					if (existsSync(path)) return path;
				}
			}
			return <FULL_PATH>'';
		}

	async disp(oBJ?: T_H_BJ_subset_font) {
		if (oBJ) {
			for (const ssf of Object.values(oBJ)) {
				let i = ssf.out;
				for (const fnc of this.#A_REP_FP2MASKP) i = fnc(i);
				ssf.out = i;
			}
			await outputJson(this.#PATH_BATOUT_JSON, oBJ);
		}
		else {
			if (! existsSync(this.#PATH_BATOUT_JSON)) {
				await this.pc.ps.cmd2Vue({cmd: 'update.cnvFont', aCnvFont: []});
				return;
			}

			// eslint-disable-next-line no-param-reassign
			oBJ = <T_H_BJ_subset_font>await readJson(this.#PATH_BATOUT_JSON);
		}

		const o: T_E2V_CNVFONT = {
			cmd		: 'update.cnvFont',
			aCnvFont: Object.entries(oBJ).map(([nm, ssf])=> ({
				nm,
				mes		: this.#getHead2Mes(ssf.inp),
				iSize	: ssf.iSize,
				oSize	: ssf.oSize,
				err		: ssf.err,
			})).sort((a, b)=> a.nm.localeCompare(b.nm)),
		};
		await this.pc.ps.cmd2Vue(o);
	}

}
