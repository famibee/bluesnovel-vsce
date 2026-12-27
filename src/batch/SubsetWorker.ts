/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2026-2027 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

// フォント最適化の worker（subset_font_worker.ts）を呼ぶ側。vscode に依存しない
// （bun test で単体テストするため）。
//
// subset-font（WASM）は同期で動き、メインスレッドで動かすと拡張機能ホストが固まるので、
// worker スレッドで 1フォント1メッセージずつ処理させる（同期処理なので並列にはならない）。
// 一度に数百MBのメモリを使うので、使い終わったら term() で止める。止めた後に run() すれば
// 作り直す。

import {Worker} from 'node:worker_threads';
import {writeFile} from 'node:fs/promises';
import {l10n} from 'vscode';
import type {T_SUBSET_REQ, T_SUBSET_RES} from './subset_font_worker';

export type T_CANCEL_TOKEN = {
	readonly isCancellationRequested: boolean;
	onCancellationRequested(listener: ()=> void): {dispose(): void};
};

/**
 * 文中の実パスを伏せ字にする。ログや subset_font.json は、ゲーム側でコミットされ得る。
 * Windows の例外メッセージは `\` 区切りで、ドライブ文字の大小も揃わない
 */
export function maskPaths(mes: string, aMat: {mask_path: string, fp: string}[], ignoreCase: boolean): string {
	return aMat.reduce((m, {mask_path, fp})=> m.replaceAll(
		new RegExp(fp.replaceAll(/[.*+?^${}()|[\]\\]/g, '\\$&').replaceAll('/', '[\\\\/]'), ignoreCase ?'gi' :'g'),
		()=> mask_path,
	), mes);
}

export class SubsetWorker {
	#worker		: Worker | null	= null;
	#seq		= 0;
	readonly	#hRes	= new Map<number, {re: (r: T_SUBSET_RES)=> void, rj: (e: Error)=> void}>();

	/** @param fpWorker dist/subset_font_worker.js のフルパス */
	constructor(readonly fpWorker: string) {}

	/**
	 * 1フォントを変換する。失敗は T_SUBSET_RES.err に入る。
	 * worker の異常終了・キャンセルは reject。token は vscode の CancellationToken と同じ形
	 * （vscode に依存しないよう構造だけ受ける）。登録したキャンセルの監視は、終わったら解く
	 */
	async run(rq: Omit<T_SUBSET_REQ, 'id'>, token?: T_CANCEL_TOKEN): Promise<T_SUBSET_RES> {
		if (token?.isCancellationRequested) throw new Error(l10n.t('Operation cancelled'));

		let sub: {dispose(): void} | undefined;
		let res: T_SUBSET_RES;
		try {
			res = await new Promise<T_SUBSET_RES>((re, rj)=> {
				const id = ++this.#seq;
				this.#hRes.set(id, {re, rj});
				sub = token?.onCancellationRequested(()=> {
					// 処理中のものも止める（worker ごと止めるので他の待ちも失敗する）
					if (! this.#hRes.has(id)) return;

					this.#hRes.delete(id);
					this.term();
					rj(new Error(l10n.t('Operation cancelled')));
				});
				this.#get().postMessage({id, ...rq});
			});
		}
		finally {sub?.dispose()}

		const {data, ...r} = res;
		if (data) try {await writeFile(rq.out, data)}
		catch (e) {r.err = e instanceof Error ?e.message :String(e)}
		return r;
	}

	/** worker を止める。待っている処理があれば失敗させる */
	term() {
		const w = this.#worker;
		this.#worker = null;
		if (! w) return;

		void w.terminate();
		this.#failAll(new Error(l10n.t('The font conversion was aborted')));
	}

	#get(): Worker {
		if (this.#worker) return this.#worker;

		const w = this.#worker = new Worker(this.fpWorker);
		w.on('message', (r: T_SUBSET_RES)=> {
			this.#hRes.get(r.id)?.re(r);
			this.#hRes.delete(r.id);
		});
		const fail = (e: Error)=> {	// 異常終了。古い worker の通知は無視する
			if (this.#worker !== w) return;

			this.#worker = null;
			this.#failAll(e);
		};
		w.on('error', fail);
		w.on('exit', code=> fail(new Error(l10n.t('The font conversion process exited (code {0})', String(code)))));
		return w;
	}
	#failAll(e: Error) {
		for (const {rj} of this.#hRes.values()) rj(e);
		this.#hRes.clear();
	}
}
