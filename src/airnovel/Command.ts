/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2026-2027 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

// コマンド「AIRNovel プロジェクトを取り込む」

import type {T_TAGDIC} from './Analyze';
import {chkBun} from '../CmnLib';
import {isPrjFldName} from '../CmnShare';
import {analyze} from './Analyze';
import {convert} from './Convert';
import {toMarkdown} from './report';
import {setTr, tr} from './tr';

import {l10n, ProcessExecution, ProgressLocation, ShellExecution, ShellQuoting, Task, TaskScope, Uri, window, commands, tasks, type Disposable, type ExtensionContext} from 'vscode';
import AdmZip from 'adm-zip';
import {mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {homedir, tmpdir} from 'node:os';
import {join} from 'node:path';


const FN_REPORT = 'airnovel-report.md';
const HEIGHT_HD = 1080;

const pickDir = async (title: string)=> (await window.showOpenDialog({
	title,
	canSelectMany	: false,
	openLabel		: l10n.t('Select folder'),
	canSelectFiles	: false,
	canSelectFolders: true,
}))?.[0]?.fsPath;


const urlTmpZip = (nm: string)=> `https://github.com/famibee/${nm}/archive/main.zip`;

// テンプレートの zip を取ってきて展開する
async function dlTemplate(nm: string, td: string, signal: AbortSignal): Promise<string> {
	const url = urlTmpZip(nm);
	const res = await fetch(url, {signal});
	if (! res.ok) throw new Error(l10n.t('Cannot fetch the template {0} {1}', String(res.status), url));

	const zip = join(td, `${nm}.zip`);
	await writeFile(zip, Buffer.from(await res.arrayBuffer()));
	new AdmZip(zip).extractAllTo(td, true);
	return join(td, `${nm}-main`);
}


let seqTask = 0;

// 注記の名前（`_*` など）が、Markdown の記号として解釈されないようにする
const escMd = (v: string)=> v.replaceAll(/\s*\n\s*/g, ' ').replaceAll(/[\\`*_<]/g, '\\$&');

// 外部コマンドは、目に見える VSCode のタスクで実行する
export async function runTask(name: string, exe: ProcessExecution | ShellExecution, signal: AbortSignal): Promise<void> {
	signal.throwIfAborted();
	// フォルダを開いていなくても動くように Global にする。
	// 同じ名前の別タスクと取り違えないよう、定義に固有の番号を持たせる
	const id = `airnovel-${String(++seqTask)}-${String(Date.now())}`;
	const task = new Task({type: 'BlueSNovel', id}, TaskScope.Global, name, 'BlueSNovel', exe);
	const isMine = (t: Task)=> t.definition.id === id;
	const a: Disposable[] = [];
	// 開始より先に待ち受ける。起動できなかった時はプロセスの終了が来ない
	const end = new Promise<number | undefined>(re=> {
		let code: number | undefined;
		a.push(
			tasks.onDidEndTaskProcess(e=> {
				if (isMine(e.execution.task)) {code = e.exitCode; re(code)}
			}),
			tasks.onDidEndTask(e=> {
				if (isMine(e.execution.task)) setTimeout(()=> re(code), 1000);
			}),
		);
	});
	const stop = ()=> execution?.terminate();
	let execution: Awaited<ReturnType<typeof tasks.executeTask>> | undefined;
	try {
		execution = await tasks.executeTask(task);
		signal.addEventListener('abort', stop);
		// 起動を待つ間の中止は、イベントが来ないのでここで止める
		if (signal.aborted) stop();
		const code = await end;
		signal.throwIfAborted();
		if (code !== 0) throw new Error(`${name}: exit code ${String(code)}`);
	}
	finally {
		signal.removeEventListener('abort', stop);
		for (const d of a) d.dispose();
	}
}


// 画像の拡大は、出力先に sharp を入れて別プロセスで行う
async function enlarge(ctx: ExtensionContext, out: string, td: string, imported: string[], signal: AbortSignal): Promise<string[]> {
	const {ok} = await chkBun();
	// フォルダを開いていない時、VSCode が起動するタスクの cwd はホームだけ。対象は引数で渡す
	const cwd = homedir();
	const pm = ok ?'bun' :'npm';
	// パスの ' & ; $ などがシェルの構文にならないように囲む。
	// Windows は cmd にする（PowerShell や Git Bash では、引用符の中の ' の書き方が変わる）。
	// POSIX の '…' の中には ' を書けないので、いったん閉じてから足す
	const win = process.platform === 'win32';
	//	cmd は引用符の中の %VAR% も展開するので、Windows では環境変数で渡す（展開は1回だけ）
	const dir = {value: win ?'%AIRNOVEL_OUT%' :out.replaceAll("'", "'\\''"), quoting: ShellQuoting.Strong};
	const at = [ok ?'--cwd' :'--prefix', dir];
	const opt = {cwd, ...win ?{executable: 'cmd.exe', shellArgs: ['/d', '/c'], env: {AIRNOVEL_OUT: out}} :{}};
	await runTask(`${pm} i`, new ShellExecution(pm, ['i', ...at], opt), signal);
	await runTask(`${pm} add sharp`, new ShellExecution(pm, [...ok ?['add', '-d'] :['i', '-D'], 'sharp', ...at], opt), signal);

	const fnNotes = join(td, 'notes.json');
	const fnImported = join(td, 'imported.json');
	await writeFile(fnImported, JSON.stringify(imported));
	await runTask('AIRNovel: resize images', new ProcessExecution(ok ?'bun' :'node', [ctx.asAbsolutePath('dist/airnovel_scale.js'), out, String(HEIGHT_HD), fnNotes, fnImported], {cwd, env: {NODE_PATH: join(out, 'node_modules')}}), signal);
	return (<string[]>JSON.parse(await readFile(fnNotes, 'utf8'))).map(v=> {
		const [en = '', ...a] = <string[]>JSON.parse(v);
		return tr(en, ...a);
	});
}


export async function importAirNovel(ctx: ExtensionContext) {
	setTr((en, ...a)=> l10n.t(en, ...a));

	const src = await pickDir(l10n.t('Choose the AIRNovel project folder (with config.anprj)'));
	if (! src) return;
	if (! existsSync(join(src, 'config.anprj'))) {
		void window.showErrorMessage(tr('config.anprj not found: {0}', src));
		return;
	}

	const engine = await window.showQuickPick([
		{label: 'SKYNovel', tmpl: 'tmp_esm_uc'},
		{label: 'BlueSNovel', tmpl: 'tmp_blues'},
	], {title: l10n.t('Engine of the new project')});
	if (! engine) return;

	const size = await window.showQuickPick([
		{label: '1440x1080 (4:3)', hd: true},
		{label: l10n.t('Original size'), hd: false},
	], {title: l10n.t('Screen size')});
	if (! size) return;

	const parent = await pickDir(l10n.t('Choose where to put the project folder'));
	if (! parent) return;
	const name = await window.showInputBox({
		title		: l10n.t('Project folder name (letters, digits, _ or -)'),
		validateInput: v=> {
			if (! isPrjFldName(v) || ! /^[\w-]+$/.test(v)) return l10n.t('Project folder name (letters, digits, _ or -)');
			return existsSync(join(parent, v)) ?l10n.t('The folder {0} already exists', v) :undefined;
		},
	});
	if (! name) return;

	const out = join(parent, name);
	const ac = new AbortController;
	// 中止や失敗で消すのは、このコマンドが作った出力先だけ
	let owned = false;
	let warning = '';
	const discard = async ()=> {
		// 中止した外部コマンドは、タスクの終了が通知された後も数秒は出力先を掴んでいる（Windows）。
		// 待ち時間は retryDelay × 1〜maxRetries の合計で、約 16 秒
		if (owned) await rm(out, {recursive: true, force: true, maxRetries: 12, retryDelay: 200});
	};
	try {
		await window.withProgress({
			location	: ProgressLocation.Notification,
			title		: l10n.t('Importing an AIRNovel project'),
			cancellable	: true,
		}, async (prg, tkn)=> {
			tkn.onCancellationRequested(()=> ac.abort());
			// 同期処理の間に押された中止を受け取ってから確かめる
			const step = async (message: string)=> {
				prg.report({message});
				await new Promise(re=> setTimeout(re, 100));
				ac.signal.throwIfAborted();
			};

			const tagDic = <T_TAGDIC>JSON.parse(await readFile(ctx.asAbsolutePath('dist/md.json'), 'utf8'));
			const report = toMarkdown(analyze(src, tagDic));

			const td = await mkdtemp(join(tmpdir(), 'airnovel-'));
			let notes: string[];
			try {
				await step(l10n.t('Downloading {0}', urlTmpZip(engine.tmpl)));
				const tmpl = await dlTemplate(engine.tmpl, td, ac.signal);
				await step(l10n.t('Converting'));
				const cnv = (hd: boolean)=> convert({src, tmpl, out, saveNs: name, builtin: new Set(Object.keys(tagDic)), nsh: ctx.asAbsolutePath('res/installer.nsh'), ...hd ?{height: HEIGHT_HD} :{}});
				// ダウンロード中に同じ名前ができていたら、ここで失敗して何も消さない
				await mkdir(out);
				owned = true;
				const r = cnv(size.hd);
				notes = r.notes;
				warning = r.warning;

				if (r.scalable) {
					await step(l10n.t('Enlarging images'));
					try {notes.push(...await enlarge(ctx, out, td, r.imported, ac.signal))}
					catch (e) {
						ac.signal.throwIfAborted();
						// 途中まで拡大された状態を残さず、原寸で作り直す
						await discard();
						const mes = l10n.t('Could not enlarge the images, so the project was made at the original size. {0}', String(e));
						notes = [...cnv(false).notes, mes];
						void window.showWarningMessage(mes);
					}
				}
			}
			finally {await rm(td, {recursive: true, force: true})}
			await step('');

			await writeFile(join(out, FN_REPORT), `${report}\n## ${l10n.t('Notes from the conversion')}\n\n${notes.map(v=> `- ${escMd(v)}\n`).join('')}`);
		});
	}
	catch (e) {
		// 消せなくても、中止やエラーの知らせは出す
		try {await discard()}
		catch {void window.showWarningMessage(l10n.t('Could not delete the folder {0}', out))}
		if (ac.signal.aborted) void window.showInformationMessage(l10n.t('Cancelled'));
		else void window.showErrorMessage(l10n.t('Error: {0}', String(e)));
		return;
	}

	// 仮の値のまま公開しないように、完了の知らせとは別に出す
	void window.showWarningMessage(warning);
	await commands.executeCommand('markdown.showPreview', Uri.file(join(out, FN_REPORT)));
	const open = l10n.t('Open folder');
	if (await window.showInformationMessage(l10n.t('The import is complete. Check the report.'), open) === open) {
		await commands.executeCommand('vscode.openFolder', Uri.file(out), true);
	}
}
