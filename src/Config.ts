/* eslint-disable @typescript-eslint/no-unsafe-member-access */
/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2022-2026 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

import type {FULL_PATH} from './CmnLib';
import {fmtDiagMes, foldProc, hDiagL2s, realFp, uint} from './CmnLib';
import {ConfigBase, creCFG, setTr} from './ConfigBase';
import type {T_HSysBaseArg, T_Fn2Path, T_SysRoots, T_CFG_RAW} from './ConfigBase';
import type {Encryptor} from './Encryptor';
import type {T_H_ADIAG, T_H_ADIAG_L2S} from '../server/src/LspWs';

import {imageSizeFromFile} from 'image-size/fromFile';

import {l10n, Uri, window} from 'vscode';
import {parse, resolve} from 'node:path';
import {readFileSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {readJson, existsSync, outputFile, outputJson, writeJson} from 'fs-extra';


export class SysExtension implements T_SysRoots {
	constructor(readonly arg: T_HSysBaseArg) {}

	readonly	dec	= (_ext: string, d: string)=> Promise.resolve(d);
	readonly	decAB = (ab: ArrayBuffer)=> Promise.resolve(ab);

	set crypto(v: boolean) {this.arg.crypto = v;}
	readonly	fetch = async (url: string)=> new Response(
		await readFile(url, {encoding: 'utf8'})
	);
	readonly	hash: (_data: string)=> '';

	protected $path_downloads	= '';
	get path_downloads() {return this.$path_downloads}
	protected $path_userdata	= '';
	get path_userdata() {return this.$path_userdata}
}


setTr((en, ...a)=> l10n.t(en, ...a));

export class Config extends ConfigBase {
	constructor(override readonly sys: SysExtension, private encry: Encryptor) {super(sys)}

	setCryptoMode(v: boolean) {this.sys.crypto = v}

	async loadEx(encFile: (uri: Uri)=> Promise<void>, haDiagFn: T_H_ADIAG_L2S) {
		const fpPrj = this.sys.arg.cur +'prj.json';
		const fpPath= this.sys.arg.cur +'path.json';
		try {
			// super.load() は path.json を読む。無い・壊れている時は、ここで作り直せるように空にする
			await readJson(fpPath).catch(()=> outputJson(fpPath, {}));

			const o = <T_CFG_RAW>await readJson(fpPrj, {encoding: 'utf8'});
			const d = creCFG();
			await super.load({
				...d,
				...o,
				book	: {...d.book, ...o.book},
				window	: {...d.window, ...o.window},
				log		: {...d.log, ...o.log},
				init	: {...d.init, ...o.init},
				debug	: {...d.debug, ...o.debug},
			});

			this.hPathFn2Exts = await this.#get_hPathFn2Exts(this.sys.arg.cur, haDiagFn);
			// 変化が無ければ書かない。暗号化は匿名化辞書の変化もあるので毎回
			const s = JSON.stringify(this.hPathFn2Exts) +'\n';
			if (await readFile(fpPath, 'utf8') !== s) await outputFile(fpPath, s);

			if (this.sys.crypto) await encFile(Uri.file(fpPath));

			// this.#codSpt.updPath(this.#hPathFn2Exts);	// NOTE: Score
		}
		catch (e: unknown) {console.error(`Project loadPrjJs ${String(e)} fpPrj=${fpPrj}= fpPath=${fpPath}=`);}
	}

	// js,css：暗号化HTMLから読み込む非暗号化ファイルにつき、改竄を検査する
	readonly	#REG_NEEDHASH	= /^(.+)\.(js|css)$/;
	readonly #REG_SPRSHEETIMG	= /^(.+)\.(\d+)x(\d+)\.(png|jpe?g)$/;
	async #get_hPathFn2Exts($cur: FULL_PATH, haDiagFn: T_H_ADIAG_L2S): Promise<T_Fn2Path> {
		const hFn2Path: T_Fn2Path = {};
		const aDo: Promise<void>[] = [];

	//	const REG_FN_RATE_SPRIT	= /(.+?)(?:%40(\d)x)?(\.\w+)/;
		// ｛ファイル名：｛拡張子：パス｝｝形式で格納。
		//		検索が高速なハッシュ形式。
		//		ここでの「ファイル名」と「拡張子」はスクリプト経由なので
		//		URLエンコードされていない物を想定。
		//		パスのみURLエンコード済みの、File.urlと同様の物を。
		//		あとで実際にロード関数に渡すので。
		// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
		const {mes: mes0, sev} = hDiagL2s.ファイル名合成文字!;
		const mes = l10n.t(mes0);
		foldProc($cur, ()=> { /* empty */ }, dir=> {
			const wd = <FULL_PATH>resolve($cur, dir);
			foldProc(wd, (fp, nm)=> {
				const aD: T_H_ADIAG[] = [];
				this.#addPath(hFn2Path, dir, nm, aD);

				// 合成文字が含まれてたら警告を出す
				if (nm.normalize('NFC').length !== nm.normalize('NFD').length) aD.push({mes, sev});
				if (aD.length > 0) haDiagFn[fp] = aD;

				// 改竄検査用のハッシュ。エンジン（ConfigBase.ts の load()）が見るのは
				// `:`で始まり`:id`で終わるキーで、末尾10文字（`:tamper:id`）を除いた
				// キーの値を、検査するファイルのパスとして引く
				const [, snm = '', ext = ''] = this.#REG_NEEDHASH.exec(nm) ?? [];
				const hExts = hFn2Path[snm];
				const pp = dir +'/'+ nm;
				if (hExts?.[ext] === pp) {	// 同名ファイルは採用した方だけ
					try {
						// エンジンは Response.text() の結果をハッシュするので、同じく BOM を除く
						hExts[`:${ext}:tamper:id`] = this.encry.uuidv5(new TextDecoder().decode(readFileSync(realFp(fp))));
						hExts[':'+ ext] = pp;
					}
					// 読めないファイル一つで、path.json 全体の更新を止めない
					catch (e: unknown) {console.error(`fn:Config.ts 改竄検査のハッシュ ${fp} %o`, e)}
				}

				// スプライトシート用json自動生成機能
				// breakline.5x20.png などから breakline.json を（無ければ）生成
				const a = nm.match(this.#REG_SPRSHEETIMG);
				if (! a) return;

				const [, basename='', axLen='', ayLen='', ] = a;
				const fnJs = resolve(wd, basename +'.json');
				if (existsSync(fnJs)) return;

				aDo.push((async ()=> {
					const {width, height} = await imageSizeFromFile(realFp(fp));
					const xLen = uint(axLen);
					const yLen = uint(ayLen);
					const w = width /xLen;
					const h = height /yLen;
					// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
					const ext = a[4]!;

					const oJs = {
						// eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/no-unsafe-assignment
						frames: <any>{},
						meta: {
							app: 'skynovel',
							version: '1.0',
							image: a[0],
							format: 'RGBA8888',
							size: {w: width, h :height},
							scale: 1,
							animationSpeed: 1,	// 0.01~1.00
						},
					};
					// 番号は縦方向（上→下、次の列へ）の順。意図した仕様：同梱の breakline.5x20.png は、
					// 1列が1周分の20コマで、5列に同じ周期が並ぶ。横方向に数えると、同じ明るさが5コマずつ続いて
					// 周期が崩れる。同梱の breakline.json も、この順（21コマ目が x=24, y=0）
					let cnt = 0;
					for (let ix=0; ix<xLen; ++ix) {
						for (let iy=0; iy<yLen; ++iy) {
							oJs.frames[basename + String(++cnt).padStart(4, '0') +'.'+ ext] = {
								frame	: {x: ix *w, y: iy*h, w, h},
								rotated	: false,
								trimmed	: false,
								spriteSourceSize
									: {x: 0, y: 0, w: width, h :height},
								sourceSize	: {w, h},
								pivot		: {x: 0.5, y: 0.5},
							};
						}
					}
					await writeJson(fnJs, oJs);
					window.showInformationMessage(l10n.t('[SKYNovel] Generated {1}.json for a sprite sheet from {0}', nm, basename));

					this.#addPath(hFn2Path, dir, `${basename}.json`, aD);
					if (aD.length > 0) haDiagFn[fp] = aD;
				})());
			}, ()=> { /* empty */ });
		});

		await Promise.allSettled(aDo);

		return hFn2Path;
	}
	#addPath(hFn2Path: T_Fn2Path, dir: string, nm: string, aD: T_H_ADIAG[]) {
		const {name: fn, base, ext} = parse(nm);
		// 検索は小文字の拡張子と照合する。パスのファイル名は変えない
		const ext2 = ext.slice(1).toLowerCase();
		let hExts = hFn2Path[fn];
		// T_Exts は「拡張子: パス」の string 索引型で、':cnt' だけ number を入れて
		// いるため <never> が必要（eslint の no-unnecessary-type-assertion は誤検知）
		// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion
		if (! hExts) hExts = hFn2Path[fn] = {':cnt': <never>0};
		else if (ext2 in hExts) {
			// eslint-disable-next-line @typescript-eslint/no-non-null-assertion
			const {mes, sev} = hDiagL2s.ファイル重複!;
			aD.push({mes: fmtDiagMes(l10n.t(mes), base), sev});
			return;
		}

		// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion
		hExts[':cnt'] = <never>(uint(hExts[':cnt']) +1);
		hExts[ext2] = dir +'/'+ nm;
	}

}
