/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2026-2027 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

// AIRNovel プロジェクト解析のテスト。入力は自作の小さなプロジェクト

import {analyze, scanScript, type T_TAGDIC, sources} from '../src/airnovel/Analyze';
import {toMarkdown} from '../src/airnovel/report';

import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';

import {afterAll, beforeAll, describe, expect, it} from 'bun:test';


const TAG_DIC: T_TAGDIC = {
	macro	: {param: [{name: 'name'}]},
	endmacro: {},
	span	: {param: [{name: 'style'}]},
	l		: {},
	wait	: {param: [{name: 'time'}]},
};

let root = '';
const put = (fn: string, txt: string)=> {
	const p = join(root, fn);
	mkdirSync(dirname(p), {recursive: true});
	writeFileSync(p, txt);
};

beforeAll(()=> {
	root = mkdtempSync(join(tmpdir(), 'airnovel-'));
	put('config.anprj', `<config>
	<search><path dir="scenario"/><path dir="fgimage"/></search>
	<window width="1024" height="768"/>
	<anbook title="テスト" version="1.0"/>
</config>`);
	put('scenario/sub.an', '[macro name="grp"]\n[wait time=1]\n[endmacro]\n');
	// 直下は暗号化版、中身は暗号化前フォルダにある
	put('scenario/ss_000.an_', 'x');
	put('Work/before_anc/scenario/ss_000.an', [
		'; [コメント]',
		'[span layout=\'color="0x4444cc"\']あ[span]',
		'[grp nofo_txt=true]',
		'[謎タグ]',
		'[wait tim=1]',
		'&x = const.an.y',
		'[l',
	].join('\n'));
	// NFD の名前は NFC にそろえて対応を取る
	put('fgimage/が.png_'.normalize('NFD'), 'x');
	put('Work/before_anc/fgimage/が.png', 'x');
	put('fgimage/無い.png_', 'x');
});
afterAll(()=> rmSync(root, {recursive: true, force: true}));


describe('scanScript', ()=> {
	it('nameless_tag', ()=> {
		expect(scanScript('[ ]a[\n]').aTag.map(t=> t.name)).toEqual(['', '']);
	});
	it('line_number_after_multiline_tag', ()=> {
		const {aTag} = scanScript('あ\n[lay a=1\nb=2]\n\n[l]');
		expect(aTag.map(t=> [t.name, t.ln])).toEqual([['lay', 2], ['l', 5]]);
	});
});

describe('scanScript_leading_space', ()=> {
	it('splits_name_and_args', ()=> {
		const [t] = scanScript('[ if exp=a]').aTag;
		expect([t?.name, t?.args.trim()]).toEqual(['if', 'exp=a']);
	});
});

describe('analyze', ()=> {
	it('files', ()=> {
		const {files, window, book} = analyze(root, TAG_DIC);
		expect(files.encrypted).toBe(3);
		expect(files.missing).toEqual(['fgimage/無い.png']);
		expect(window).toEqual({width: 1024, height: 768});
		expect(book.title).toBe('テスト');
	});

	it('tags', ()=> {
		const {tags, scripts} = analyze(root, TAG_DIC);
		expect(scripts).toEqual({body: 1, own: 0, tmpl: 1});
		const type = Object.fromEntries(tags.map(t=> [t.name, t.type]));
		expect(type.grp).toBe('macro');
		expect(type.span).toBe('std');
		expect(type['謎タグ']).toBe('unknown');
	});

	it('issues', ()=> {
		const {issues} = analyze(root, TAG_DIC);
		expect(issues.map(i=> `${String(i.ln)} ${i.rule}`).sort()).toEqual([
			'2 [span layout=] → style=',
			'3 [grp nofo_txt=] → fo_txt=false',
			'5 [wait] attribute tim is not in the dictionary',
			'6 const.an.* → const.sn.*',
			'7 Unclosed tag',
		]);
	});

	it('report_has_no_script_text', ()=> {
		const md = toMarkdown(analyze(root, TAG_DIC));
		expect(md).toContain('scenario/ss_000.an:4');
		expect(md).not.toContain('0x4444cc');
	});

	it('plain_next_to_encrypted', ()=> {
		const d = mkdtempSync(join(tmpdir(), 'airsrc-'));
		try {
			mkdirSync(join(d, 'bg'));
			writeFileSync(join(d, 'config.anprj'), '<config><search><path dir="bg"/></search></config>');
			writeFileSync(join(d, 'bg/a.png'), 'p');
			writeFileSync(join(d, 'bg/a.png_'), 'e');
			const {files, missing} = sources(d);
			expect(missing).toEqual([]);
			expect(files.get('bg/a.png')).toBe(join(d, 'bg/a.png'));
		}
		finally {rmSync(d, {recursive: true, force: true})}
	});
	it('not_project', ()=> {
		expect(()=> analyze(join(root, 'scenario'), TAG_DIC)).toThrow('config.anprj');
	});
});
