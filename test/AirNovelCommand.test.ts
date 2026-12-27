/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2026-2027 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

// 取り込みコマンドのテスト。vscode は、タスクと入力画面だけの代用品

/* eslint-disable @typescript-eslint/require-await, @typescript-eslint/no-empty-function -- vscode の非同期 API の代用品 */
import type {ExtensionContext} from 'vscode';

import AdmZip from 'adm-zip';
import {existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';

import {afterAll, beforeAll, beforeEach, describe, expect, it, mock, spyOn} from 'bun:test';


type T_TASK = {name: string; definition: {[k: string]: unknown}; execution: {process?: string; args?: string[]}};
type T_END = (e: {execution: {task: T_TASK}; exitCode?: number})=> void;

const aEnd = new Set<T_END>;
const fire = (task: T_TASK, exitCode: number)=> {for (const f of aEnd) f({execution: {task}, exitCode})};
const aRun: T_TASK[] = [];
const aTerminated: string[] = [];
let onExecute = (task: T_TASK)=> {setTimeout(()=> fire(task, 0), 1)};
let aDir: string[] = [];
let aPick: number[] = [];
let prjName = '';

class Exe {
	constructor(readonly process: string, readonly args: string[], readonly options?: unknown) {}
}
class Task {
	constructor(readonly definition: {[k: string]: unknown}, _scope: unknown, readonly name: string, _source: string, readonly execution: Exe) {}
}

void mock.module('vscode', ()=> ({
	l10n	: {t: (en: string, ...a: unknown[])=> en.replaceAll(/\{(\d)\}/g, (_, i: string)=> String(a[Number(i)]))},
	Uri		: {file: (p: string)=> p},
	ProgressLocation	: {Notification: 1},
	TaskScope			: {Global: 1},
	ProcessExecution	: Exe,
	ShellExecution		: Exe,
	ShellQuoting		: {Strong: 2},
	Task,
	window	: {
		showOpenDialog	: async ()=> [{fsPath: aDir.shift()}],
		showQuickPick	: async (a: unknown[])=> a[aPick.shift() ?? 0],
		showInputBox	: async ()=> prjName,
		showErrorMessage: async ()=> undefined,
		showWarningMessage		: async ()=> undefined,
		showInformationMessage	: async ()=> undefined,
		withProgress	: (_o: unknown, f: (prg: unknown, tkn: unknown)=> Promise<void>)=> f({report: ()=> {}}, {onCancellationRequested: ()=> {}}),
	},
	commands: {executeCommand: async ()=> {}},
	tasks	: {
		executeTask	: async (task: T_TASK)=> {
			aRun.push(task);
			onExecute(task);
			return {task, terminate: ()=> {aTerminated.push(task.name)}};
		},
		onDidEndTaskProcess	: (f: T_END)=> {aEnd.add(f); return {dispose: ()=> aEnd.delete(f)}},
		onDidEndTask		: ()=> ({dispose: ()=> {}}),
	},
}));

const CmnLib = await import('../src/CmnLib');
const {importAirNovel, runTask} = await import('../src/airnovel/Command');

let dir = '';
const put = (fn: string, txt: string)=> {
	const p = join(dir, fn);
	mkdirSync(dirname(p), {recursive: true});
	writeFileSync(p, txt);
};
const orgFetch = globalThis.fetch;
beforeAll(()=> {
	dir = mkdtempSync(join(tmpdir(), 'aircmd-'));
	put('src/config.anprj', '<config><search><path dir="scenario"/></search><window width="800" height="600"/></config>');
	put('src/scenario/ss_010.an', 'あ\n');
	put('ext/dist/md.json', '{}');

	const zip = new AdmZip;
	const add = (fn: string, txt: string)=> zip.addFile(`tmp_esm_uc-main/${fn}`, Buffer.from(txt));
	add('package.json', '{"name":"tmp"}');
	add('doc/prj/prj.json', '{"book":{},"init":{}}');
	add('doc/prj/script/main.sn', '\t[call fn=sub]\n');
	add('doc/prj/theme/title.sn', '\t[bgm fn=free]\n');
	const buf = zip.toBuffer();
	globalThis.fetch = <typeof fetch><unknown>(async ()=> new Response(new Uint8Array(buf)));
});
afterAll(()=> {
	globalThis.fetch = orgFetch;
	rmSync(dir, {recursive: true, force: true});
});
beforeEach(()=> {
	aRun.length = 0;
	aTerminated.length = 0;
	onExecute = task=> {setTimeout(()=> fire(task, 0), 1)};
});

const ctx = ()=> <ExtensionContext><unknown>{asAbsolutePath: (p: string)=> join(dir, 'ext', p)};
async function run(name: string, bun: boolean) {
	const spy = spyOn(CmnLib, 'chkBun').mockResolvedValue({ok: bun, ver: ''});
	aDir = [join(dir, 'src'), dir];
	aPick = [0, 0];	// SKYNovel、1440x1080
	prjName = name;
	try {await importAirNovel(ctx())}
	finally {spy.mockRestore()}
}

describe('importAirNovel', ()=> {
	it('fallback_to_original_size_keeps_the_note', async ()=> {
		onExecute = task=> {setTimeout(()=> fire(task, 1), 1)};
		await run('p_fail', true);
		const report = readFileSync(join(dir, 'p_fail/airnovel-report.md'), 'utf8');
		expect(report).toContain('Could not enlarge the images');
		expect(report).toContain('made for 1024x768');
	});
	it('resize_runs_with_bun_without_node', async ()=> {
		onExecute = task=> {setTimeout(()=> {
			if (task.name.startsWith('AIRNovel')) writeFileSync(String(task.execution.args?.[3]), '[]');
			fire(task, 0);
		}, 1)};
		await run('p_bun', true);
		expect(aRun.at(-1)?.execution.process).toBe('bun');
		// 出力先は引用して渡す
		const out = join(dir, 'p_bun');
		const win = process.platform === 'win32';
		expect(aRun[0]?.execution.args?.at(-1)).toEqual(<never>{value: win ?'%AIRNOVEL_OUT%' :out, quoting: 2});
		if (win) expect((<{options: {env: {AIRNOVEL_OUT: string}}}><unknown>aRun[0]?.execution).options.env.AIRNOVEL_OUT).toBe(out);
		expect(existsSync(join(dir, 'p_bun/airnovel-report.md'))).toBeTrue();
	});
});

describe('runTask', ()=> {
	const exe = <Parameters<typeof runTask>[1]><unknown>new Exe('x', []);
	it('ignores_other_task_with_the_same_name', async ()=> {
		onExecute = task=> {
			setTimeout(()=> fire({...task, definition: {type: 'other'}}, 1), 1);
			setTimeout(()=> fire(task, 0), 5);
		};
		await runTask('npm i', exe, new AbortController().signal);
	});
	it('cancel_while_starting', async ()=> {
		const ac = new AbortController;
		onExecute = task=> {
			ac.abort();
			setTimeout(()=> fire(task, 1), 1);
		};
		await expect(runTask('npm i', exe, ac.signal)).rejects.toThrow();
		expect(aTerminated).toEqual(['npm i']);
	});
});
