/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2025-2026 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

import type {FULL_PATH, PROJECT_PATH} from './CmnLib';
import {normFp, realFp} from './CmnLib';
import {FLD_CRYPT_DOC, REG_FULLCRYPTO, REG_NEEDCRYPTO} from './Project';
import {FLD_PRJ_BASE} from './PrjCmn';
import type {Encryptor} from './Encryptor';

import {Uri} from 'vscode';
import * as crc32 from 'crc-32';
import {closeSync, existsSync, openSync, readFileSync, readSync} from 'node:fs';
import {readJson, remove, writeJson} from 'fs-extra/esm';


export type T_DIFF = {
	hash: number,	// ファイル変更検知ハッシュ
	cn	: string,	// ファイル名匿名化辞書
};
export type H_T_DIFF = {[pp: PROJECT_PATH]: T_DIFF};

export type T_CN = {
	pathCn	: FULL_PATH | undefined,
	diff	: T_DIFF | undefined,
	pp		: PROJECT_PATH,
};


export class HDiff {
	#pp2hDiff	: H_T_DIFF	= <H_T_DIFF>Object.create(null);

	constructor(
		private readonly PATH_DIFF	: FULL_PATH,
				readonly FLD_SRC	: string,
		private readonly PATH_CRYPT	: FULL_PATH,
		private readonly encry		: Encryptor,
		// ⚠️ boolean ではなく取得関数。SKYNovel⇔BlueSNovel切替ボタンで実行中に値が変わりうるため
		private readonly getIsBlues	: ()=> boolean,
	) {
		const REG_path2 = `\\/(doc\\/prj|${FLD_SRC}\\/${FLD_PRJ_BASE})\\/`;	// (new RegExp('\')) の場合は、バックスラッシュは２つ必要
		this.#REG_path2cn = new RegExp(REG_path2 +'.+$');
		this.#REG_fp2pp	= new RegExp('^.+'+ REG_path2);
	}

	async init() {
		if (existsSync(this.PATH_DIFF)) {
			// 以前の版が NFD のキーで記録したものは、NFC に直す（二重なら後のものを採用）
			const h = <H_T_DIFF>await readJson(this.PATH_DIFF);
			const hNew = <H_T_DIFF>Object.create(null);
			for (const [pp, v] of Object.entries(h)) {
				const k = pp.normalize('NFC');
				const old = hNew[k];
				// 二重だった分は、捨てる方の暗号化版が doc_crypto に残らないよう消す
				if (old && old.cn !== v.cn) void remove(`${this.PATH_CRYPT}${old.cn}`).catch(()=> { /* 無くてもよい */ });
				hNew[k] = v;
			}
			this.#pp2hDiff = hNew;
		}

		for (const [pp, {cn}] of Object.entries(this.#pp2hDiff)) {
			const fp = `${this.PATH_CRYPT}${cn}`;
			// 存在しなくなってるファイルの情報を削除
			if (! existsSync(fp)) this.del(pp);
		}
	}
	clear() {this.#pp2hDiff = <H_T_DIFF>Object.create(null)}
	// eslint-disable-next-line @typescript-eslint/no-dynamic-delete
	del(pp: PROJECT_PATH) {delete this.#pp2hDiff[pp]}
	get(pp: PROJECT_PATH) {return this.#pp2hDiff[pp]}
	get keysPP(): PROJECT_PATH[] {return Object.keys(this.#pp2hDiff)}


	// ⚠️ 呼び出し元は必ず正規化済み FULL_PATH を渡すこと（normFp() 経由）。
	// 以前はここで vsc2fp(Uri.file(afp).path) の往復により未正規化の値も
	// 救っていたが、正規化は呼び出し元の責務に統一した（src/docs/build.md §3.10）
	path2cn(fp: FULL_PATH): T_CN {
		// 暗号化版があるのは doc/prj/ の素材だけ。退避元（prj_base/）の素材を
		// 同じ pp と見なすと、最適化を戻して退避元が無くなった時に、復元した
		// 素材の暗号化版と記録を消してしまう
		if (! fp.includes('/doc/prj/')) return {pathCn: undefined, diff: undefined, pp: fp};

		const pp = this.fp2pp(fp);
		const diff = this.get(pp);
		return {
			pathCn: diff
				? <FULL_PATH>fp.replace(this.#REG_path2cn, `/${FLD_CRYPT_DOC}/prj/${diff.cn}`)
				: undefined,
			diff,
			pp,
		};
	}
	readonly	#REG_path2cn;
	readonly	#REG_fp2pp;
	// ⚠️ キーは NFC に揃える。監視は実名（Windows の NFD 名はそのまま）、全走査は NFC で
	// 渡してくるので、揃えないと同じファイルが二重に記録され、暗号化版も二重になる
	fp2pp(fp: FULL_PATH): PROJECT_PATH {return fp.replace(this.#REG_fp2pp, '').normalize('NFC')}


	filter(regDiff: RegExp) {
		return Promise.allSettled(
			Object.entries(this.#pp2hDiff)
			.filter(([pp, ])=> regDiff.test(pp))
			.map(([, {cn}])=> remove(`${this.PATH_CRYPT}${cn}`))
		);
	}

	//MARK: ファイルハッシュの保存
	// 並行して呼ばれるので直列にする。重なって書くと壊れる
	save() {
		const q = this.#qSave
		.then(()=> this.#saveProc())
		.catch((e: unknown)=> console.error('fn:HDiff.ts save %o', e));
		this.#qSave = q;
		return q;
	}
	#qSave	= Promise.resolve();
	async #saveProc() {
		// ソート
		const a = Object.entries(this.#pp2hDiff)
		.sort(([k1], [k2])=> {
			const n1 = k1.toUpperCase();
			const n2 = k2.toUpperCase();
			if (n1 < n2) return -1;
			if (n1 > n2) return 1;
			return 0;
		});
		this.#pp2hDiff = Object.fromEntries(a);

		// 変化が無ければ書かない（writeJson と同じ書式で比べる）
		const s = JSON.stringify(this.#pp2hDiff) +'\n';
		if (existsSync(this.PATH_DIFF) && readFileSync(this.PATH_DIFF, 'utf8') === s) return;

		await writeJson(this.PATH_DIFF, this.#pp2hDiff);
	}


	//MARK: ファイルハッシュの検知と辞書更新
	//	ファイル差異があるか返す
	isDiff(uri: Uri): boolean {
		const fp = normFp(uri.fsPath);
		const rfp = realFp(fp);	// NFD 名は Windows / Linux で NFC のままだと開けない
		if (! fp.includes('/doc/prj/')) return false;	// 記録するのは doc/prj/ の素材だけ

		const {pathCn, diff, pp} = this.path2cn(fp);
// console.log(`fn:Project.ts #isDiff fp:${fp} pp:${pp} pathCn:${pathCn} A:${! existsSync(pathCn ?? '')}`);
		if (pathCn && ! existsSync(pathCn)) return true;

		let hash: number;
		if (REG_FULLCRYPTO.test(fp)) {
			hash = crc32.buf(Buffer.from(readFileSync(rfp, {encoding: 'utf8'}), 'binary'), 0);
		//	hash = crc32.str(readFileSync(fp, {encoding: 'utf8'}));
				// 高速らしい SheetJS/js-crc32: :cyclone: JS 標準 CRC-32 および CRC32C の実装 https://github.com/SheetJS/js-crc32
		}
		// 改竄検査の対象は、コピーが少しでも古いと起動できないので全体を見る
		else if (/\.(js|css)$/.test(fp)) hash = crc32.buf(readFileSync(rfp), 0);
		else {
			this.#bufChkDiff.fill(0, 0, this.#LEN_CHKDIFF);
			const fd = openSync(rfp, 'r');
			readSync(fd, this.#bufChkDiff, 0, this.#LEN_CHKDIFF, 0);
			closeSync(fd);
			hash = crc32.buf(this.#bufChkDiff, 0);
		}
// console.log(`fn:Project.ts      B:${diff?.hash !== hash} b0:${diff?.hash} b1:${hash}`);
		if (diff?.hash === hash) return false;

		let cn = pp;
		if (REG_NEEDCRYPTO.test(pp)) {
			cn = pp.replace(this.#REG_SPATH2HFN, `$1/${this.encry.uuidv5(pp)}$2`);
			// BlueSNovelはファイル名（拡張子含む）を秘匿対象にしていないため.bin化しない
			//	（decryptPicUrlがURLの拡張子からMIMEを判定するため、.bin化すると
			//	画像・動画が復号されず真っ暗になる。bluesnovel/src/ts/Crypto.ts参照）
			if (! this.getIsBlues()) cn = cn.replace(this.#REG_REPPATHJSON, '.bin');
		}
		this.#pp2hDiff[pp] = {hash, cn};
		return true;
	}
		readonly	#LEN_CHKDIFF	= 1024 *20;	// o
	//	readonly	#LEN_CHKDIFF	= 1024 *10;	// x 変更を検知しない場合があった
	//	readonly	#LEN_CHKDIFF	= 1024;		// x 変更を検知しない場合があった
		readonly	#REG_SPATH2HFN	= /([^/]+)\/[^/]+(\.\w+)/;
		#bufChkDiff = new Uint8Array(this.#LEN_CHKDIFF);
		readonly	#REG_REPPATHJSON	= /\.(jpe?g|png|svg|webp|mp3|m4a|ogg|aac|flac|wav|mp4|webm|ogv)/g;

}
