// 設定画面の「伏せ字化」スイッチ

import type {PrjCmn} from '../PrjCmn';
import {runTask} from '../airnovel/Command';
import {chkBun, normFp} from '../CmnLib';
import {isMask} from './state';

import {l10n, ProcessExecution, ProgressLocation, ShellExecution, ShellQuoting, window, workspace} from 'vscode';
import {existsSync} from 'node:fs';
import {mkdir, writeFile} from 'node:fs/promises';
import {homedir} from 'node:os';
import {join} from 'node:path';


// sharp はネイティブなので vsix に入れられない。拡張機能の保存領域に一度だけ入れる
// （利用者のプロジェクトの package.json は変えない）
async function addSharp(dir: string, ok: boolean) {
	if (existsSync(join(dir, 'node_modules/sharp/package.json'))) return;

	await mkdir(dir, {recursive: true});
	await writeFile(join(dir, 'package.json'), '{"private": true}');
	// 引用符の扱いは airnovel/Command.ts の enlarge() と同じ
	const win = process.platform === 'win32';
	const value = win ?'%MASK_DIR%' :dir.replaceAll("'", "'\\''");
	const opt = {cwd: homedir(), ...win ?{executable: 'cmd.exe', shellArgs: ['/d', '/c'], env: {MASK_DIR: dir}} :{}};
	await runTask('mask: add sharp', new ShellExecution(ok ?'bun' :'npm', [ok ?'add' :'i', 'sharp', ok ?'--cwd' :'--prefix', {value, quoting: ShellQuoting.Strong}], opt), new AbortController().signal);
}


export async function switchMask(pc: PrjCmn, on: boolean) {
	// ON の状態で ON、OFF の状態で OFF はしない
	const chk = ()=> {
		if (on !== isMask(pc.PATH_WS)) return true;
		void window.showWarningMessage(on ?l10n.t('It is already masked') :l10n.t('It is not masked'));
		return false;
	};
	if (! chk()) return;

	const yes = l10n.t('Yes');
	const mes = on
		? l10n.t('Mask the scripts and images? The files are overwritten until you switch it off. The originals can still be read from Git history and diffs, and from build outputs. The sharp package is downloaded on first use.')
		: l10n.t('Restore the original scripts and images? The sharp package is downloaded if it is not there yet.');
	if (await window.showInformationMessage(mes, {modal: true}, yes) !== yes) return;

	await saveAll(pc);

	const {ok} = await chkBun();
	const storage = pc.ctx.globalStorageUri.fsPath;
	const dirTool = join(storage, 'mask_tool');
	await addSharp(dirTool, ok);	// 戻す時も、webp の作り直しに使う
	if (! chk()) return;	// 確認を待つ間に、別のウィンドウが切り替えていないか
	await saveAll(pc);	// sharp の取得を待つ間の編集も、先に保存する
	// 監視の自動変換と重ならないように、同じ順番待ちで動かす
	await window.withProgress({location: ProgressLocation.Notification, title: l10n.t('Switching text masking. Do not edit files until it finishes.')}, ()=>
		pc.inSeq(()=> runTask('mask', new ProcessExecution(ok ?'bun' :'node', [pc.ctx.asAbsolutePath('dist/mask.js'), on ?'on' :'off', pc.PATH_WS, pc.PATH_PRJ], {cwd: homedir(), env: {NODE_PATH: join(dirTool, 'node_modules')}}), new AbortController().signal), 'MASK'));
	// 実行中に編集されたバッファを保存すると、切り替えた後の内容が古い物で上書きされる
	// 書き換えるのは素材だけなので、他のファイルの編集は捨てさせない
	if (dirty(pc.PATH_PRJ, `${pc.PATH_WS}/src/prj_base`, `${pc.PATH_WS}/core/prj_base`)) await window.showWarningMessage(l10n.t('Files were edited while switching. Do not save them; revert them instead, or the switched text is overwritten.'), {modal: true});
}


// 指定のフォルダに未保存の文書があるか。Windows は区切りとドライブ文字の大小が揃わない
const dirty = (...aDir: string[])=> {
	const a = aDir.map(d=> `${normFp(d).toLowerCase().replace(/\/$/, '')}/`);
	return workspace.textDocuments.some(d=> d.isDirty && a.some(r=> normFp(d.uri.fsPath).toLowerCase().startsWith(r)));
};
async function saveAll(pc: PrjCmn) {
	await workspace.saveAll(false);
	if (dirty(pc.PATH_WS)) throw new Error(l10n.t('Save all files first'));
}
