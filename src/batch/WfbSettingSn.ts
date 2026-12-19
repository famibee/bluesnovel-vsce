/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2025-2026 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

import type {T_TEMP, T_V2E_aTemp} from '../types';
import {REG_SN2TEMP, regSnVal} from '../types';
import type {FULL_PATH} from '../CmnLib';
import {escJsonStr, escRep, pickSnQuote} from '../CmnShare';
import {replaceRegsFile, normFp} from '../CmnLib';
import type {T_reqPrj2LSP} from '../Project';
import type {PrjCmn} from '../PrjCmn';
import {WatchFile} from './WatchFile';
import type {T_PP2SNSTR} from '../../server/src/LspWs';
import type {Config} from '../Config';

import {l10n, window, workspace} from 'vscode';
import {existsSync, readFile, readFileSync} from 'fs-extra';


export class WfbSettingSn extends WatchFile {
	//MARK: コンストラクタ
	constructor(
							pc			: PrjCmn,
		private readonly	reqPrj2LSP	: T_reqPrj2LSP,
		private readonly	cfg			: Config,
	) {super(pc)}

	//MARK: 初期化
	async init() {
		// 設定スクリプトの更新
		await this.watchFld(
			'doc/prj/*/setting.sn', '',
			async uri=> {
				const path = normFp(uri.fsPath);
				this.#fnSetting = path;	// 存在しない場合も
				this.chkMultiMatch = ()=> this.#chkMultiMatch_proc();
				this.chkMultiMatch();
				this.update = e=> this.#update_proc(e);

				if (! existsSync(path)) return;
				const s = await readFile(path, {encoding: 'utf-8'});
				const m = regSnVal('const.体験版').exec(s);
				if (m) this.#is体験版 = (m[4] ?? m[2]) === 'true';
				// &const.体験版 = false	; 体験版か
			},
			async (_uri, cre)=> Promise.try(()=> {
				if (cre) this.chkMultiMatch();
				// else this.onChgSettingSn(uri);	// ここでやると変更が戻るループ
			}), async ()=> Promise.resolve(true),
		);

		this.pc.push(
			workspace.onDidSaveTextDocument(e=> {
				if (normFp(e.uri.fsPath).endsWith('/setting.sn')) this.chkMultiMatch();
			}),
			// 破棄時にタイマーを止める（src/docs/multiroot.md リソースの解放5）
			{dispose: ()=> {if (this.#tiDelay) clearTimeout(this.#tiDelay)}},
		);
	}

	#is体験版 = false;
	get is体験版() {return this.#is体験版}


	//MARK: 重複チェック
	chkMultiMatch = ()=> { /* empty */ };
	#chkMultiMatch_proc() {
		const aTemp	: T_TEMP[]	= [];

		const src = readFileSync(this.#fnSetting, {encoding: 'utf8'});
		for (const [full, nm1, nm2, val='', sep='', lbl_json=''] of src.matchAll(REG_SN2TEMP)) {
			if (full.at(0) === ';') continue;

			const lbl = lbl_json.trim();
			if (lbl === '' || lbl.startsWith('(HIDE GUI)')) continue;

			const nm = nm1 ?? nm2 ?? '';
			let o: T_TEMP = {
				id	: '/setting.sn:'+ nm,
				nm,
				lbl,
				type: 'txt',
				val	: sep ?val.slice(1, -1) :val,
			};
			if (lbl.at(0) === '{') o = {...o, ...<T_TEMP>JSON.parse(lbl)};
			switch (o.type) {	// 型チェック
				case 'rng':	break;
		/*
			document.querySelectorAll('.form-range').forEach(c=> {
				const rngV = c.closest('.range-wrap').querySelector('.range-badge');
				const setValue = ()=> {
					const	val = Number( (c.value - c.min) *100 /(c.max - c.min) ),
							pos = 10 -(val *0.2);
					rngV.innerHTML = `<span>${c.value}</span>`;
					rngV.style.left = `calc(${val}% + (${pos}px))`;
				};
				setValue();
				c.addEventListener('input', setValue, {passive: true});
			});
		*/

				default:
					if (o.val === 'true' || o.val === 'false') o.type = 'chk';	// 囲みを外した値で見る
			}
			aTemp.push(o);
		}

		// 同じ変数が二度出ると、設定画面には2項目出るが、書き換わるのは最初の行だけ（regSnVal）
		const sSeen = new Set<string>();
		const sDup = new Set<string>();
		for (const {nm} of aTemp) (sSeen.has(nm) ?sDup :sSeen).add(nm);
		const keyDup = [...sDup].join(', ');
		if (keyDup !== this.#keyDup && keyDup !== '') void window.showWarningMessage(l10n.t('The same variable is defined more than once in setting.sn: {0} (editing it in the settings screen rewrites only the first line. Delete or comment out one of them.)', keyDup));
		this.#keyDup = keyDup;

		void this.pc.ps.cmd2Vue({
			cmd		: 'update.aTemp',
			err		: '',
			aTemp,
		});
	}
		#fnSetting	= <FULL_PATH>'';
		#keyDup		= '';	// 警告済みの重複（同じ内容で何度も出さない）

	//MARK: 更新
	update = (_e: T_V2E_aTemp)=> { /* empty */ };
	#update_proc(e: T_V2E_aTemp) {
		// ⚠️ 設定画面は「利用者が操作したとき」しか送ってこない（views/stg/store.ts）。
		// 以前はこちらが送った 'update.aTemp' を画面がそのまま送り返してきたので、
		// 一回分を捨てるフラグがあった。いま同じことをすると最初の編集が消える

		if (this.#tiDelay) clearTimeout(this.#tiDelay);	// 遅延
		this.#tiDelay = setTimeout(()=> {
			const a: [r: RegExp, rep: (...m: string[])=> string][] = [];
			const aNg: string[] = [];	// 値に使えない文字があり、書き込まなかった項目
			for (const {nm, val} of e.aRes) {
				a.push([
					regSnVal(nm),
					// 値に含まれない囲み文字を選ぶ。どれも使えなければ元の行のまま
					(m, p1 = '', _p2, q = '')=> {
						// [let] の値は、裸だと ] などでタグが壊れるので必ず囲む
						const quote = pickSnQuote(val, q || (p1.startsWith('[') ?'"' :''));
						if (quote === null) {aNg.push(nm); return m}

						return p1 + quote + val + quote;
					},		// https://regex101.com/r/jD2znK/1
				]);	// (new RegExp('\')) の場合は、バックスラッシュは２つ必要

				// 値変化時に処理
				switch (nm) {
					case 'const.体験版':
						this.#is体験版 = val === 'true';
						replaceRegsFile(
							<FULL_PATH>(this.pc.PATH_WS +'/package.json'),
							[[
								/("productName": ").*"/,	// 最初のだけ
	// 二つ目（build内）のはインストール exe 名になり、
	// 製品版インストール時に別扱いになり、上書き置き換えできないので
								'$1'+ escRep(escJsonStr(this.cfg.oCfg.book.title)) + (val === 'true' ?' 体験版' :'') +'"',
							], [
								/(\${arch})(_ex)?(\.\${ext})/,
								'$1'+ (this.#is体験版 ?'_ex' :'') +'$3',
							]],	// https://regex101.com/r/EClPCg/1
						);
						break;
				}
			}
			const isChg = replaceRegsFile(this.#fnSetting, a, false);
			if (aNg.length > 0) void window.showErrorMessage(l10n.t('The following items were not updated because the values contain unusable characters (setting.sn cannot hold a value with a line break, or one containing all of " \' #): {0}', aNg.join(', ')));
			if (isChg) {
				const fp = this.#fnSetting;
				const pp = this.pc.diff.fp2pp(fp);
				const pp2s: T_PP2SNSTR = {};
				pp2s[pp] = readFileSync(fp, {encoding: 'utf8'});
				void this.reqPrj2LSP({cmd: 'onchg_scr', pp2s});
			}
				// 【file:///Users/...】 LSPの doc 特定で使う
		}, 500);
	}
		#tiDelay: NodeJS.Timeout | undefined = undefined;

}
