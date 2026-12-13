/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2018-2026 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

export type PRM = {
	val		: string;
	def?	: string;
}
export type HPRM = {
	[key: string]: PRM,
}

export type PRM_RANGE = {
	k_ln	: number;
	k_ch	: number;
	v_ln	: number;
	v_ch	: number;
	v_len	: number;
}

export function idx2LnCol(sSn: string, idx: number, lenNm = 0, ln = 0, ch = 0): {ln: number; ch: number;} {
	const sBefore = sSn.slice(0, idx);
	const a = sBefore.split('\n');
	const len = a.length;
	return {
		ln	: ln +len -1,
		ch	: len < 2 ?ch +1+lenNm +idx :a.at(-1)?.length ?? 0,
	};
}


/**
 * 世代つきのキャッシュ。`nextGen()` をまたいで一度も引かれなかった値は捨てる。
 * 走査ごとに呼べば、消した行や古い本文の分が残り続けない
 */
export class GenCache<V> {
	#now	= new Map<string, V>;
	#prev	= new Map<string, V>;

	get(key: string, create: ()=> V): V {
		let v = this.#now.get(key);
		if (v !== undefined) return v;

		v = this.#prev.get(key) ?? create();
		this.#now.set(key, v);
		return v;
	}

	nextGen(): void {
		this.#prev = this.#now;
		this.#now = new Map;
	}
}


export class AnalyzeTagArg {
	// 87 match 2725 step(0.5ms) PCRE2 https://regex101.com/r/aeN57J/1
	/*
;[^\n]*
|	(?<key>[^\s="'#|;]+)
	(?: \s | ;[^\n]*\n)*
	=
	(?: \s | ;[^\n]*\n)*
	(?:	(?<val> [^\s"'#|;]+)
	|	(["'#]) (?<val2>.*?) \3 )
	(?: \|
		(?: (?<def> [^\s"'#;]+)
	|	(["'#]) (?<def2>.*?) \6 ) )?
|	(?<literal>[^\s;]+)
	*/
	readonly	#REG_TAGARG	= /;[^\n]*|(?<key>[^\s="'#|;]+)(?:\s|;[^\n]*\n)*=(?:\s|;[^\n]*\n)*(?:(?<val>[^\s"'#|;]+)|(["'#])(?<val2>.*?)\3)(?:\|(?:(?<def>[^\s"'#;]+)|(["'#])(?<def2>.*?)\6))?|(?<literal>[^\s;]+)/g;

	// 同じ内容を解析し直さないためのキャッシュ
	readonly	#cchPrm	= new GenCache<{hPrm: HPRM; isKomeParam: boolean}>;
	readonly	#cchRng	= new GenCache<{[key: string]: PRM_RANGE}>;
	/** 走査の区切りで呼ぶ */
	nextGen(): void {
		this.#cchPrm.nextGen();
		this.#cchRng.nextGen();
	}

	// 【属性 = 値 | 省略値】の分析
	parse(args: string): void {
		const {hPrm, isKomeParam} = this.#cchPrm.get(args, ()=> this.#parse(args));
		this.#hPrm = {...hPrm};		// 呼び出し側が書き足すので複製して渡す
		this.#isKomeParam = isKomeParam;
	}
	#parse(args: string): {hPrm: HPRM; isKomeParam: boolean} {
		const hPrm: HPRM = {};
		let isKomeParam = false;
		for (const {groups} of args.matchAll(this.#REG_TAGARG)) {
			// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
			const {key, val, val2, def, def2, literal} = groups!;
			if (key) hPrm[key] = {
				val: val ?? val2 ?? '',
				def: def ?? def2
			};
			else if (literal) {
				if (literal === '*') isKomeParam = true;
				else hPrm[literal] = {val: '1'};
			}
		}
		return {hPrm, isKomeParam};
	}

	// 属性と値の位置をまとめて返す。戻り値は使い回すので書き換えないこと
	parseinDetail(token: string, lenNm: number, ln: number, ch: number): {[key: string]: PRM_RANGE} {
		return this.#cchRng.get(
			`${String(lenNm)},${String(ln)},${String(ch)},${token}`,
			()=> this.#parseinDetail(token, lenNm, ln, ch),
		);
	}
	#parseinDetail(token: string, lenNm: number, ln: number, ch: number): {[key: string]: PRM_RANGE} {
		const hRng: {[key: string]: PRM_RANGE} = {};

		const sSn = token.slice(1+lenNm, -1);
		for (const {groups, index, 0: z} of sSn.matchAll(this.#REG_TAGARG)) {
			if (! index) continue;
			// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
			const {key, val, val2='', literal} = groups!;
			if (literal) {
				if (literal.endsWith('=')) {
					const lenVnm = literal.length -1;
					const {ch: k_ch} = idx2LnCol(sSn, index +lenVnm, lenNm, ln, ch);
					hRng[literal.slice(0, -1)] = {
						k_ln: ln,
						k_ch: k_ch -lenVnm,
						v_ln: ln,
						v_ch: k_ch +1,
					//	v_ch: ch +1+lenNm +literal.length +1,
						v_len: 0,
					};
				}
				continue;
			}
			if (! key) continue;

			const {ln: k_ln, ch: k_ch} = idx2LnCol(sSn, index, lenNm, ln, ch);
			const {ln: v_ln, ch: v_ch} = idx2LnCol(sSn, index +z.lastIndexOf(val ?? val2) -(val ?0 :1), lenNm, ln, ch);
			hRng[key] = {k_ln, k_ch, v_ln, v_ch, v_len: val ?val.length :val2.length +2};
		}

		return hRng;
	}

	#hPrm: HPRM	= {};
	get hPrm() {return this.#hPrm}

	#isKomeParam	= false;
	get isKomeParam() {return this.#isKomeParam}

}
