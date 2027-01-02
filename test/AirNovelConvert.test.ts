/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2026-2027 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

// AIRNovel 移行の変換テスト。入力もテンプレートも自作の小さなもの

import {buttonCond, carryBox, carryColors, carryGrp, convert, posVars, retarget, startupCalls, walkCode} from '../src/airnovel/Convert';
import {isUnsafeDirName} from '../src/unsafeDirName';
import {scaleSheet, scaleSn} from '../src/airnovel/Scale';
import {rewrite} from '../src/airnovel/Rewrite';
import {sources} from '../src/airnovel/Analyze';

import {existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';

import {afterAll, beforeAll, describe, expect, it} from 'bun:test';


describe('rewrite', ()=> {
	const r = (s: string)=> rewrite(s).txt;

	it('space_after_bracket', ()=> {
		expect(r('[ lay left=10]')).toBe('[ lay left=10]');
		expect(r('[\nlay left=10]')).toBe('[\nlay left=10]');
		expect(retarget('[ jump fn=a]', new Map([['a', 'air_a']]))).toBe('[ jump fn=air_a]');
	});
	it('text_values_keep_an', ()=> {
		for (const s of ['[link url="http://an.example.jp/"]', '[ch text="an.x"]', "&u = 'http://an.example.jp/'"]) expect(r(s)).toBe(s);
		expect(r('[let name=a text=&an.x]')).toBe('[let name=a text=&sn.x]');
	});
	it('layout_quotes', ()=> {
		expect(r('[span layout="color=\'0xff0000\'"]')).toBe('[span style=\'color: #ff0000;\']');
		const x = rewrite('[span layout="bold"]');
		expect(x.txt).toBe('[span layout="bold"]');
		expect(x.notes).toHaveLength(1);
	});
	it('retarget_return_and_comment', ()=> {
		expect(retarget('[return fn=ss]', new Map([['ss', 'air_ss']]))).toBe('[return fn=air_ss]');
		expect(retarget('[call fn=c* ; defs\n]', new Map, new Set(['c0']), undefined, [['c1', 'c1'], ['c2', 'c2']]))
		.toBe('[call fn=c1 ][call fn=c2 ]');
	});
	it('retarget_quotes', ()=> {
		expect(retarget('[jump fn="a b"]', new Map([['a b', 'air_a b']]))).toBe("[jump fn='air_a b']");
	});
	it('fcol_and_clear_asfilter', ()=> {
		expect(r('[mc fcol=0x4444cc][mc fcol=%c|0x111111]')).toBe("[mc fcol='#4444cc'][mc fcol=%c|'#111111']");
		expect(r('[clear_asfilter layer=base]')).toBe('[clear_filter layer=base]');
	});
	it('drops_face_calls', ()=> {
		const a: string[] = [];
		expect(retarget('[call fn="face甲"]\n[call fn=face甲 label=*x]\n[call fn=other cond=x]\n[call fn=face甲 cond=y]', new Map, new Set(['face甲']), m=> {a.push(m)}))
		.toBe('\n[call fn=face甲 label=*x]\n[call fn=other cond=x]\n');
		expect(a).toHaveLength(1);
	});
	it('drops_face_wildcard_calls', ()=> {
		const s = new Set(['face1']);
		expect(retarget('[call fn=face*]', new Map, s)).toBe('');
		// 改名した章も、テンプレートの定義と重なって改名した定義も呼ばない
		expect(retarget("[call fn='face*']", new Map, s, undefined, [['face2', 'air_face2']])).toBe('');
		expect(retarget('[call fn=fa*]', new Map, s, undefined, [['fade', 'fade']])).toBe('[call fn=fade]');
	});
	it('startup_calls', ()=> {
		const aDef: [string, string][] = [['chara', 'air_chara'], ['face甲', 'face甲'], ['_def', '_def'], ['ext_fg', 'air_ext_fg'], ['ja', 'ja']];
		expect(startupCalls(['[call fn=chara]\n; [call fn=x]\n[call fn=face甲][call fn=_def]', '[call fn=cha*]', '[if exp=a][call fn=ja][endif][macro name=m][call fn=ja][endmacro][call fn=ext_*]'], aDef)).toEqual(['[call fn=air_chara]']);
	});
	it('startup_calls_cond', ()=> {
		const aDef: [string, string][] = [['chara', 'chara']];
		expect(startupCalls(['[call fn=chara cond=a]', '[call fn=chara]'], aDef)).toEqual(['[call fn=chara]']);
		expect(startupCalls(['[call fn=chara cond=a]', '[call fn=chara cond=b]'], aDef)).toEqual(['[call fn=chara]']);
	});
	it('collided_definitions_are_not_called', ()=> {
		const aDef: [string, string][] = [['setting', 'air_setting']];
		expect(startupCalls(['[call fn=setting]'], aDef)).toEqual([]);
		expect(retarget('[call fn=setting]', new Map(aDef), new Set, undefined, aDef)).toBe('');
		expect(posVars('&pos.x&')).toEqual([]);
	});
	it('startup_calls_more', ()=> {
		const aDef: [string, string][] = [['chara', 'chara']];
		const a: string[] = [];
		expect(startupCalls(['[jump label=*s]\n*s\n[call fn=chara]'], aDef)).toEqual(['[call fn=chara]']);
		expect(startupCalls(['[if exp=a][call fn=chara][endif]', '[call fn=chara]'], aDef, m=> {a.push(m)})).toEqual(['[call fn=chara]']);
		expect(a).toHaveLength(0);
		expect(startupCalls(['[call fn=chara]'], aDef, m=> {a.push(m)}, [], ()=> 'grp')).toEqual([]);
		expect(a).toHaveLength(1);
		expect(retarget('[call fn=cha*]', new Map([['chara', 'air_chara']]), new Set, undefined, [['chara', 'air_chara']])).toBe('[call fn=air_chara]');
		expect(posVars('[return]\n*a\n&pos.x = 0')).toEqual([]);
	});
	it('startup_calls_label_and_variable', ()=> {
		const a: string[] = [];
		expect(startupCalls(['[call fn=chara label=*init][call fn=&lang]'], [['chara', 'chara']], m=> {a.push(m)})).toEqual([]);
		expect(a).toHaveLength(2);
	});
	it('startup_calls_skips_subroutine_by_jump', ()=> {
		expect(startupCalls(['[jump label=*start]\n*sub\n[call fn=b]\n[return]\n*start\n[call fn=a]'], [['a', 'a'], ['b', 'b']])).toEqual(['[call fn=a]']);
	});
	it('startup_calls_condition_note', ()=> {
		const a: string[] = [];
		expect(startupCalls(['[call fn=chara]', '[call fn=chara cond=a]'], [['chara', 'chara']], m=> {a.push(m)})).toEqual(['[call fn=chara]']);
		expect(a).toHaveLength(0);
	});
	it('walk_code_inlines_sub', ()=> {
		const code = walkCode('[call fn=sub]\n&pos.c = 400', '&pos.c = 512\n[return]');
		expect(posVars(code).map(v=> v.trim())).toEqual(['&pos.c = 512', '&pos.c = 400']);
	});
	it('walk_code_unreached_jump', ()=> {
		expect(posVars('[return]\n*s\n[jump label=*t]\n*t\n&pos.c = 999')).toEqual([]);
		expect(startupCalls(['[macro name=r][call fn=%f][endmacro]'], [], ()=> {throw new Error('note')})).toEqual([]);
	});
	it('startup_calls_chapter_label_and_pos_order', ()=> {
		const a: string[] = [];
		expect(startupCalls(['[call fn=lib label=*init]'], [], m=> {a.push(m)}, ['lib'])).toEqual([]);
		expect(a).toHaveLength(1);
		expect(posVars('[let text=1 name=pos.x]')).toEqual(['[let text=1 name=pos.x]']);
	});
	it('startup_calls_label_line_and_default', ()=> {
		expect(posVars('[jump label=*s]\n*s|x\n&pos.x = 1')).toHaveLength(1);
		expect(startupCalls(['[call fn=chara|x]'], [['chara', 'chara']])).toEqual(['[call fn=chara|chara]']);
	});
	it('drops_face_calls_in_if', ()=> {
		const a: string[] = [];
		expect(retarget('[if exp=a][call fn=face_b][endif]', new Map, new Set(['face_b']), m=> {a.push(m)})).toBe('[if exp=a][endif]');
		expect(a).toHaveLength(1);
	});
	it('startup_calls_subroutine', ()=> {
		const a: string[] = [];
		expect(startupCalls(['[jump fn=a cond=x][call fn=a]\n[return]\n*ja\n[call fn=b]\n[return]'], [['a', 'a'], ['b', 'b']], m=> {a.push(m)})).toEqual(['[call fn=a]']);
		expect(a).toHaveLength(1);
	});
	it('pos_vars', ()=> {
		const a: string[] = [];
		expect(posVars('[let name=pos.x text=1][call fn=a]\n[macro name=p][let name=pos.y text=%y][endmacro]\n[if exp=a][let name=pos.z text=1][endif]', m=> {a.push(m)}))
		.toEqual(['[let name=pos.x text=1]']);
		expect(a).toHaveLength(1);
	});
	it('nameless_tag', ()=> {
		for (const t of ['[ ]', '[\n]', '[]']) {
			expect(r(t)).toBe(t);
			expect(rewrite(t).notes).toHaveLength(1);
			expect(retarget(t, new Map)).toBe(t);
		}
	});
	it('integer_division', ()=> {
		expect(r('[lay left=&a.w¥2]')).toBe('[lay left="&a.w ¥2"]');
		expect(r('&x = a¥2')).toBe('&x = a ¥2');
		expect(r('[ch text="1¥2"]')).toBe('[ch text="1¥2"]');
	});
	it('keeps_text_and_comments', ()=> {
		const s = '本文《ほんぶん》。@\n; const.an.x [grp nofo_txt=true]\n*label\n';
		expect(r(s)).toBe(s);
	});
	it('crlf', ()=> {expect(r('\uFEFFあ\r\n[l]\r\n')).toBe('あ\n[l]\n')});
	it('variables', ()=> {
		expect(r('&a = const.an.xmlConfig.window.width\n[if exp="const.an.isDebugger && an.skip.enabled"]'))
		.toBe('&a = const.sn.config.window.width\n[if exp="const.sn.isDebugger && sn.skip.enabled"]');
	});
	it('span_layout', ()=> {
		expect(r('[span layout=\'color="0x4444cc"\']あ[span]')).toBe('[span style=\'color: #4444cc;\']あ[span]');
	});
	it('grp', ()=> {
		expect(r('[grp bg=a nofo_txt=true sysmenu_draw=true nofi_txt=true]'))
		.toBe('[grp bg=a fo_txt=false  fi_txt=false]');
	});
	it('link', ()=> {
		expect(r('[link href="http://x/?a=1 b" f_color="0xdc143c"]'))
		.toBe('[link url="http://x/?a=1 b" style=\'color: #dc143c;\']');
	});
	it('wait_tsy_and_asfilter', ()=> {
		expect(r('[wait_tsy layer=0 arrive=true]')).toBe('[wait_tsy layer=0 ]');
		expect(r('[add_asfilter layer=base filter=blur f_blur_x=8]'))
		.toBe('[add_filter layer=base filter=blur blur_x=8]');
	});
	it('ease', ()=> {
		expect(r('[tsy ease=Sine.easeInOut x=1]')).toBe('[tsy ease=Sinusoidal.InOut x=1]');
		expect(r('[tsy ease="Bounce.easeIn"]')).toBe('[tsy ease=Bounce.In]');
	});
	it('stage_size', ()=> {
		expect(r('[lay left=&const.flash.display.Stage.stageWidth-1]')).toBe('[lay left=&const.sn.config.window.width-1]');
	});
	it('variable_attributes', ()=> {
		for (const s of ['[span layout=%layout]', '[lay layer=mes layout=&tmp.l]', '[lay layout=%l|\'color="0x1"\']', '[link f_color=%c]']) {
			const x = rewrite(s);
			expect(x.txt).toBe(s);
			expect(x.notes).toHaveLength(1);
		}
	});
	it('default_values', ()=> {
		expect(r('[link href=%href|a]')).toBe('[link url=%href|a]');
		expect(r('[tsy ease=%ease|Sine.easeInOut]')).toBe('[tsy ease=%ease|Sinusoidal.InOut]');
	});
	it('retarget', ()=> {
		const h = new Map([['title', 'air_title']]);
		expect(retarget('[jump label=*x fn=main]', h)).toBe('[jump  fn=title]');
		expect(retarget('[jump cond=a fn="main" label=*x]', h)).toBe('[jump cond=a fn=title]');
		expect(retarget('[call fn=title][bg fn=title]', h)).toBe('[call fn=air_title][bg fn=title]');
	});
	it('blendmode', ()=> {
		const s = '[fg blendmode=darken]';
		expect(r(s)).toBe(s);
		expect(rewrite(s, {isSkyNovel: true}).txt).toBe('[fg blendmode=multiply]');
	});
	it('notes', ()=> {
		expect(rewrite('あ\n[if exp="const.flash.x"]').notes.map(n=> n.ln)).toEqual([2]);
	});
});


describe('rewrite_graph', ()=> {
	const sizeOf = (pic: string)=> pic === 'a' ?{width: 30, height: 20} :undefined;
	const r = (s: string)=> rewrite(s, {sizeOf});
	it('adds_the_image_size', ()=> {
		expect(r('[graph pic=a]').txt).toBe('[graph width=30 height=20 pic=a]');
		expect(r('[graph pic=a ; memo\n]').txt).toBe('[graph width=30 height=20 pic=a ; memo\n]');
		expect(r('[graph pic="a" r=x]').txt).toBe('[graph width=30 height=20 pic="a" r=x]');
		expect(r('[graph pic=a width=60]').txt).toBe('[graph height=40 pic=a width=60]');
		expect(r('[graph pic=a height=10]').txt).toBe('[graph width=15 pic=a height=10]');
		expect(r('[graph pic=a width=1 height=2]').txt).toBe('[graph pic=a width=1 height=2]');
		expect(r('[graph pic=a ;width=9\n]').txt).toBe('[graph width=30 height=20 pic=a ;width=9\n]');
		expect(rewrite("[link f_color=0xff0000 style='font-size: 30px' label=*a]").txt).toBe("[link style='color: #ff0000; font-size: 30px;'  label=*a]");
		expect(rewrite('[link style="font-family: \'M\';" f_color=0xff0000]').txt).toBe('[link style="font-family: \'M\'; color: #ff0000;" ]');
		expect(rewrite("[span style=mp:st|'color: red;']").txt).toBe("[span style=mp:st|'color: red;']");
		expect(r('[graph pic=a r="*"]').txt).toBe('[graph width=30 height=20 pic=a r="*"]');
		expect(rewrite('[se fn=an.ogg][jump label=*an.end][let name=an.x text=1]').txt).toBe('[se fn=an.ogg][jump label=*an.end][let name=sn.x text=1]');
		for (const s of ['[graph *]', '[graph * pic=a]', '[graph pic=a width=50%]']) {
			expect(r(s).txt).toBe(s);
			expect(r(s).notes).toHaveLength(1);
		}
	});
	it('warns_when_the_size_is_unknown', ()=> {
		for (const s of ['[graph pic=none]', '[graph pic=&v]']) {
			const x = r(s);
			expect(x.txt).toBe(s);
			expect(x.notes).toHaveLength(1);
		}
	});
});

describe('face_scripts', ()=> {
	it('keeps_the_name_of_definitions_and_renames_chapters', ()=> {
		const d = mkdtempSync(join(tmpdir(), 'airface-'));
		const put = (fn: string, txt: string)=> {
			mkdirSync(dirname(join(d, fn)), {recursive: true});
			writeFileSync(join(d, fn), txt);
		};
		try {
			put('src/config.anprj', '<config><search><path dir="scenario"/></search></config>');
			put('src/scenario/face.an', '[add_face name=a]\n[return]\n');
			put('src/scenario/face_to_face.an', 'あ\n');
			put('tmpl/package.json', '{}');
			put('tmpl/doc/prj/prj.json', '{"book":{},"init":{}}');
			put('tmpl/doc/prj/script/main.sn', '\t[call fn=sub]\n');
			put('tmpl/doc/prj/theme/title.sn', '\t[bgm fn=free]\n');
			convert({src: join(d, 'src'), tmpl: join(d, 'tmpl'), out: join(d, 'out'), saveNs: 'a'});
			const has = (fn: string)=> existsSync(join(d, 'out/doc/prj/script', fn));
			expect([has('face.sn'), has('air_face_to_face.sn')]).toEqual([true, true]);
		}
		finally {rmSync(d, {recursive: true, force: true})}
	});
});

describe('search_path', ()=> {
	it('accepts_other_spellings_inside_the_project', ()=> {
		const d = mkdtempSync(join(tmpdir(), 'airpath-'));
		try {
			mkdirSync(join(d, 'scenario'));
			writeFileSync(join(d, 'scenario/ss_010.an'), 'a');
			for (const dir of ['./scenario', 'scenario/', join(d, 'scenario')]) {
				writeFileSync(join(d, 'config.anprj'), `<config><search><path dir="${dir}"/></search></config>`);
				expect([...sources(d, 'Work/before_anc').files.keys()]).toEqual(['scenario/ss_010.an']);
			}
		}
		finally {rmSync(d, {recursive: true, force: true})}
	});
	it('reads_a_folder_whose_name_is_spelled_differently', ()=> {
		const d = mkdtempSync(join(tmpdir(), 'airnfd-'));
		try {
			mkdirSync(join(d, '背景ガ'.normalize('NFD')));
			writeFileSync(join(d, '背景ガ'.normalize('NFD'), 'a.jpg'), 'a');
			writeFileSync(join(d, 'config.anprj'), `<config><search><path dir="${'背景ガ'.normalize('NFC')}"/></search></config>`);
			expect([...sources(d, 'Work/before_anc').files.keys()]).toEqual(['背景ガ/a.jpg'.normalize('NFC')]);
			mkdirSync(join(d, 'scenario'));
			writeFileSync(join(d, 'scenario/ss_010.an'), 'a');
			writeFileSync(join(d, 'config.anprj'), '<config><search><path dir="Scenario"/></search></config>');
			expect([...sources(d, 'Work/before_anc').files.keys()]).toEqual(['scenario/ss_010.an']);
		}
		finally {rmSync(d, {recursive: true, force: true})}
	});

	it('follows_symlinks', ()=> {
		const d = mkdtempSync(join(tmpdir(), 'airlink-'));
		try {
			mkdirSync(join(d, 'prj/bg'), {recursive: true});
			mkdirSync(join(d, 'share'));
			writeFileSync(join(d, 'share/a.jpg'), 'a');
			try {
				symlinkSync(join(d, 'share'), join(d, 'prj/bg/share'));
				symlinkSync(join(d, 'prj/bg'), join(d, 'prj/bg/loop'));
				symlinkSync(join(d, 'none'), join(d, 'prj/bg/b.jpg'));
				symlinkSync(d, join(d, 'prj/bg/up'));
			}
			catch {return}	// Windows は権限が無いと作れない
			writeFileSync(join(d, 'prj/config.anprj'), '<config><search><path dir="bg"/></search></config>');
			const {files, broken} = sources(join(d, 'prj'), 'Work/before_anc');
			expect([...files.keys()]).toEqual(['bg/share/a.jpg']);
			expect(broken.toSorted()).toEqual(['bg/b.jpg', 'bg/up']);
			// 起点そのものが上を指すリンクでも、たどらない
			symlinkSync(d, join(d, 'prj/up'));
			writeFileSync(join(d, 'prj/config.anprj'), '<config><search><path dir="up"/></search></config>');
			expect([...sources(join(d, 'prj'), 'Work/before_anc').files.keys()]).toEqual([]);
		}
		finally {rmSync(d, {recursive: true, force: true})}
	});

	it('notes_files_read_through_an_outside_link', ()=> {
		const d = mkdtempSync(join(tmpdir(), 'airout-'));
		try {
			for (const v of ['src/bgimage', 'share', 'tmpl/doc/prj/script', 'tmpl/doc/prj/theme']) mkdirSync(join(d, v), {recursive: true});
			writeFileSync(join(d, 'share/a.jpg'), 'a');
			try {symlinkSync(join(d, 'share'), join(d, 'src/bgimage/share'))}
			catch {return}	// Windows は権限が無いと作れない
			writeFileSync(join(d, 'src/config.anprj'), '<config><search><path dir="bgimage"/></search></config>');
			writeFileSync(join(d, 'tmpl/package.json'), '{}');
			writeFileSync(join(d, 'tmpl/doc/prj/prj.json'), '{"book":{},"init":{}}');
			writeFileSync(join(d, 'tmpl/doc/prj/theme/title.sn'), '');
			writeFileSync(join(d, 'tmpl/doc/prj/script/main.sn'), '');
			const {notes} = convert({src: join(d, 'src'), tmpl: join(d, 'tmpl'), out: join(d, 'out'), saveNs: 'a'});
			// ファイルではなく、リンクのフォルダを1つ出す
			expect(notes.find(v=> v.includes('outside the project folder'))).toEndWith(': bgimage/share');
		}
		finally {rmSync(d, {recursive: true, force: true})}
	});

	it('rejects_a_path_outside_the_project', ()=> {
		const d = mkdtempSync(join(tmpdir(), 'airpath-'));
		try {
			writeFileSync(join(d, 'config.anprj'), '<config><search><path dir="../.."/></search></config>');
			expect(()=> sources(d, 'Work/before_anc')).toThrow('outside the project folder');
		}
		finally {rmSync(d, {recursive: true, force: true})}
	});
});

describe('review_fixes', ()=> {
	it('keeps_char_positions_and_sheet_bounds', ()=> {
		const s = '[let_substr name=a text=&s pos=10 len=2][let_char_at name=b text=&s pos=3]';
		expect(scaleSn(s, 1.40625)).toBe(s);
		const {frames} = <{frames: {frame: {x: number; w: number}}[]}>JSON.parse(scaleSheet('{"frames":[{"frame":{"x":100,"y":0,"w":100,"h":100}}]}', 1.40625));
		const f = frames[0]?.frame;
		expect((f?.x ?? 0) +(f?.w ?? 0)).toBe(Math.round(200 *1.40625));
	});
	it('publisher_dir_name', ()=> {
		for (const v of [' ', '.', '..', '\u3000', 'a/..', '\\x', '']) expect(isUnsafeDirName(v)).toBeTrue();
		for (const v of ['Famibee', 'a.b', '.hidden', 'AC/DC']) expect(isUnsafeDirName(v)).toBeFalse();
	});
	it('reads_the_button_condition_in_any_order', ()=> {
		expect(buttonCond('[button cond="sys:a" text=x label=*thank]', '*thank')).toBe('cond="sys:a"');
		expect(buttonCond('[button label="*thank" cond=sys:a]', '*thank')).toBe('cond=sys:a');
		expect(buttonCond(';[button label=*thank cond=a]', '*thank')).toBeUndefined();
		expect(buttonCond('[button label=*thank cond=%c|true]', '*thank')).toBe('cond=true');
		expect(buttonCond('[button label=*thank cond=%c|sf:x!=1]', '*thank')).toBe('cond=sf:x!=1');
		expect(buttonCond('[button text=a label=*thank\r\n cond=sys:x]\r\n', '*thank')).toBe('cond=sys:x');
		expect(buttonCond(`[button ${"a='x' ".repeat(40)}\n`, '*thank')).toBeUndefined();	// 固まらない
		expect(buttonCond('[button color=#ff0000 label=*thank cond=a]', '*thank')).toBe('cond=a');
		expect(buttonCond('[lay b_color=#000] ;[button color=#fff label=*thank cond=a]', '*thank')).toBeUndefined();
	});
});

describe('carryBox', ()=> {
	it('fill_instead_of_picture', ()=> {
		const org = '[macro name="txt_lay_a"]\n;\t[lay b_pic=x]\n\t[lay * b_color=%b_color|0xffffff]\n[endmacro]\n[macro name="txt_lay_b"]\n\t[txt_lay_a *]\n[endmacro]\n';
		const tmpl = '[macro name=txt_lay_a x]\n\tb_pic=%b_pic|wafuu1\t; c\n[endmacro]\n[macro name=txt_lay_b x]\n\t[txt_lay_a *\n\tb_pic=wafuu1w\n]\n[endmacro]\n';
		expect(carryBox(tmpl, org)).toBe("[macro name=txt_lay_a x]\n\tb_color=%b_color|'#ffffff'\n[endmacro]\n[macro name=txt_lay_b x]\n\t[txt_lay_a *\n]\n[endmacro]\n");
	});
});

describe('carryGrp', ()=> {
	it('clears_extra_layers', ()=> {
		const org = '[macro name="grp"]\n\t[img layer=0 fn=a]\n\t[img layer=fuki]\n[endmacro]\n';
		const tmpl = '[macro name=grp nowarn_unused=true]\n\t[trans * layer=&dsp_lays_grp time=1]\n[endmacro]\n';
		expect(carryGrp(tmpl, org)).toBe('[macro name=grp nowarn_unused=true]\n\t[img layer=fuki]\n\t[trans * layer=&dsp_lays_grp time=1]\n[endmacro]\n');
	});
});

describe('carryColors', ()=> {
	it('same_macro_only', ()=> {
		const org = '[macro name=a]\n\t[let name="fcol" text=%fcol|0x000000]\n;\t[lay b_color=%b_color|0x111111]\n[endmacro]\n';
		const tmpl = "[macro name=a]\n\t[let name=fcol text=%fcol|'white']\n\t[lay b_color=%b_color|'#ffffff']\n[endmacro]\n[macro name=b]\n\t[let name=fcol text=%fcol|'white']\n[endmacro]\n";
		expect(carryColors(tmpl, org)).toBe(tmpl.replace("%fcol|'white'", "%fcol|'#000000'"));
	});
});


describe('convert', ()=> {
	let dir = '';
	let result: ReturnType<typeof convert>;
	let linked = false;
	const put = (fn: string, txt: string)=> {
		const p = join(dir, fn);
		mkdirSync(dirname(p), {recursive: true});
		writeFileSync(p, txt);
	};
	const get = (fn: string)=> readFileSync(join(dir, 'out', fn), 'utf8');
	const has = (fn: string)=> existsSync(join(dir, 'out', fn));

	beforeAll(()=> {
		dir = mkdtempSync(join(tmpdir(), 'airnovel-'));
		put('src/config.anprj', `<config><search>
			<path dir="bgimage"/><path dir="scenario"/><path dir="fgimage"/><path dir="menu"/><path dir="system"/><path dir="bgm"/>
		</search><window width="1024" height="768"/><anbook title="題 &amp; &#x41;" creator="作者" version="1.07"/></config>`);
		put('src/scenario/main.an', '[add_lay layer=base class=grp]\n[add_lay layer=fuki\n\tclass=grp]\n[add_lay layer=0 class=grp]\n[add_lay layer=mes class=txt]\n[let name="bgm_fn" text="曲 1"]\n[jump fn="ss_010"]\n');
		put('src/scenario/sub.an', '\uFEFF&pos.first = 3\n[let name="pos.l3l" text=1]\n[let name="other" text=2]\n[char2macro char=# name=lost_mc]\n[macro name=ol]\n[add_lay layer=%layer class=grp]\n[endmacro]\n[call fn=ex*]\n');
		put('tmpl/doc/prj/theme/ext_fg2.sn', '[add_lay layer=0 class=grp cond=!const.sn.lay.0]\n');
		put('src/scenario/font_use.an', ";#USE-FONT\tipam\n[lay style='font-family: ipam;']ipam\n[add_tsyfx name=a]\n");
		put('tmpl/doc/prj/script/ipamjm.ttf', 'f');
		put('src/scenario/ss_010.an', '[lost_mc]あ\\\n[call fn=ext cond=false]\n[jump fn="main" label=*title]\n');
		put('src/fgimage/face.an', '[return]\n');
		put('src/bgimage/face庭.an', '[return]\n');
		put('src/system/ext.an', '[macro name=lost_mc]\n[endmacro]\n');
		put('src/bgimage/roll.apng', 'x');
		put('src/font/my.ttf', 'f');
		put('src/fgimage/blink.swf', 'x');
		put('src/fgimage/目_通常.png', 'eye');
		put('src/fgimage/目_瞬き通常_b.swf', 'x');
		put('src/fgimage/口_通常.png', 'm');
		put('src/fgimage/口_瞬き通常.swf', 'x');
		put('src/fgimage/faceX.an', '[add_face name=口_通常 dx=3 dy=4]\n');
		// Windows は権限が無いと symlink を作れない。その時はリンク切れの確認だけ飛ばす
		try {
			symlinkSync(join(dir, 'nowhere.ttf'), join(dir, 'src/font/gone.ttf'));
			linked = true;
		}
		catch (e) {if ((<NodeJS.ErrnoException>e).code !== 'EPERM') throw e}
		put('tmpl/doc/prj/theme/setting.sn', "[add_lay layer=base class=grp]\n[add_lay layer=0 class=grp]\n[add_lay layer=mes class=txt]\n&dsp_lays_grp = 'base,0'\n");
		put('src/scenario/title.an', 'い\n');
		put('src/scenario/sub2/extra.an', 'う\n');
		put('src/scenario/sub3/extra.an', '[jump fn=extra]\n');
		put('src/fgimage/run.5x1.json', '{}');
		put('src/menu/note.txt', 'x');
		put('src/fgimage/立ち.png', 'x');
		put('src/fgimage/sub/下の.png', 'x');
		put('src/fgimage/a/Run2.png', 'org');
		put('src/fgimage/b/run2.swf', 'x');
		put('src/menu/タイトル.jpg', 'x');
		put('src/menu/Mnu_btn.png', 'x');
		put('src/system/bell05.mp3', 'new');
		put('src/bgm/曲 1.mp3', 'x');
		put('src/bgimage/title.jpg', 'bgimage');

		put('tmpl/package.json', JSON.stringify({name: 'tmp', build: {}}));
		put('tmpl/CLAUDE.md', 'x');
		put('tmpl/src/docs/x.private.md', 'x');
		put('tmpl/doc/prj/prj.json', JSON.stringify({book: {}, init: {}}));
		put('tmpl/build/include/readme.txt', '\uFEFF【タイトル】見本\r\n\r\n## クレジット（素材等）\r\n-----\r\n# 原作\r\n見本の人\r\n\r\n\r\n-----\r\n《バージョンアップ履歴》\r\n\t2023/1/1\t公開\r\n');
		// installer.nsh はテンプレートに無く、拡張機能のものを写す
		put('res_installer.nsh', '!define PUBLISHER "出版者"\r\n');
		put('tmpl/doc/prj/bg/sample.jpg', 'x');
		put('tmpl/doc/prj/bg/black.png', 'k');
		put('tmpl/doc/prj/bg/white.png', 'w');
		put('src/bgimage/white.jpg', 'x');
		put('tmpl/doc/prj/sound/bell05.mp3', 'old');
		put('tmpl/doc/prj/rule/r_uzumaki.png', 'x');
		put('tmpl/doc/prj/script/ss_000.sn', 'x');
		put('tmpl/doc/prj/theme/trial.sn', '[bgm fn=free61 time=2000]\n[grp bg=yun_1317]\n「桜の樹の下には」\n');
		put('tmpl/doc/prj/script/main.sn', '\t[call fn=sub]\n[macro name=lr nowarn_unused=true]\n\t[l]\n[endmacro]\n');
		put('tmpl/doc/prj/theme/title.sn', '\t[button text=&btn.Start top=360 label=*start]\n\t[button text=&btn.Album top=360 label=*album]\n\t[bgm fn=free time=200]\n\t[jump fn=ss_000]\n');

		result = convert({src: join(dir, 'src'), tmpl: join(dir, 'tmpl'), out: join(dir, 'out'), saveNs: 'sn_test', height: 1080, nsh: join(dir, 'res_installer.nsh')});
	});
	afterAll(()=> rmSync(dir, {recursive: true, force: true}));

	it('ipam_to_ipamjm', ()=> {
		expect(get('doc/prj/script/font_use.sn')).toBe(";#USE-FONT\tipamjm\n[lay style='font-family: ipamjm;']ipam\n[add_tsyfx name=a]\n");
		expect(get('doc/prj/script/airnovel_stub.sn')).toContain("[macro name=add_tsyfx nowarn_unused=true]\n\t[trace text='⚠️ Warning: undefined macro add_tsyfx was called; write it in script/airnovel_stub.sn']");
	});
	it('notes_dropped_definitions_and_skipped_refs', ()=> {
		expect(result.notes.some(v=> v.startsWith('These definitions in main.an and sub.an') && v.includes('[char2macro char=# name=lost_mc]'))).toBeTrue();
		expect(result.notes).toContain('script/ss_010.sn refers to system/ext.an, which was not imported; add it by hand');
		expect(result.notes).toContain('main.an / sub.an refers to system/ext.an, which was not imported; add it by hand');
		expect(get('doc/prj/theme/setting.sn')).not.toContain('%layer');
	});
	it('template', ()=> {
		expect(has('CLAUDE.md')).toBeFalse();
		expect(has('src/docs')).toBeFalse();
		expect(has('doc/prj/bg/sample.jpg')).toBeFalse();
		expect(has('doc/prj/script/ss_000.sn')).toBeFalse();
		expect(has('doc/prj/rule/r_uzumaki.png')).toBeTrue();
	});
	it('template_bg', ()=> {
		expect(get('doc/prj/bg/black.png')).toBe('k');
		// 元に同じ名前があれば、見本は残さない
		expect(has('doc/prj/bg/white.png')).toBeFalse();
		expect(has('doc/prj/bg/white.jpg')).toBeTrue();
		// 題名の絵がある時は代わりを作らない
		expect(has('doc/prj/bg/title.png')).toBeFalse();
	});
	it('same_name_scripts', ()=> {
		expect(get('doc/prj/script/air_extra.sn')).toBe('[jump fn=extra]\n');
		expect(result.notes.some(v=> v.includes('both named extra'))).toBeTrue();
	});
	it('no_title_picture', ()=> {
		rmSync(join(dir, 'src/menu/タイトル.jpg'));
		rmSync(join(dir, 'src/bgimage/title.jpg'));
		convert({src: join(dir, 'src'), tmpl: join(dir, 'tmpl'), out: join(dir, 'out2'), saveNs: 'sn_test'});
		expect(readFileSync(join(dir, 'out2/doc/prj/bg/title.png'), 'utf8')).toBe('k');
	});
	it('title_picture_english_name', ()=> {
		rmSync(join(dir, 'src/menu/タイトル.jpg'), {force: true});
		rmSync(join(dir, 'src/bgimage/title.jpg'), {force: true});
		writeFileSync(join(dir, 'src/menu/title.jpg'), 'e');
		const r = convert({src: join(dir, 'src'), tmpl: join(dir, 'tmpl'), out: join(dir, 'out_title'), saveNs: 'sn_test'});
		expect(readFileSync(join(dir, 'out_title/doc/prj/bg/title.jpg'), 'utf8')).toBe('e');
		expect(r.notes.some(v=> v.startsWith('No title screen picture'))).toBeFalse();
	});
	it('warns_when_not_found', ()=> {
		rmSync(join(dir, 'src/menu/タイトル.jpg'), {force: true});
		rmSync(join(dir, 'src/bgimage/title.jpg'), {force: true});
		rmSync(join(dir, 'src/menu/title.jpg'), {force: true});
		rmSync(join(dir, 'src/scenario/main.an'), {force: true});
		rmSync(join(dir, 'src/scenario/sub.an'), {force: true});
		const r = convert({src: join(dir, 'src'), tmpl: join(dir, 'tmpl'), out: join(dir, 'out_warn'), saveNs: 'sn_test'});
		for (const head of ['No title screen picture', 'scenario/main.an was not found', 'scenario/sub.an was not found']) {
			expect(r.notes.some(v=> v.startsWith(head))).toBeTrue();
		}
	});
	it('assets', ()=> {
		expect(has('doc/prj/fgimage/立ち.png')).toBeTrue();
		expect(has('doc/prj/fgimage/下の.png')).toBeTrue();
		expect(get('doc/prj/fgimage/Run2.png')).toBe('org');
		expect(has('doc/prj/bg/title.jpg')).toBeTrue();
		expect(has('doc/prj/music/曲 1.mp3')).toBeTrue();
		expect(get('doc/prj/bg/title.jpg')).toBe('bgimage');
		expect(result.notes.some(v=> v.startsWith('menu/タイトル.jpg was not imported'))).toBeTrue();
		expect(get('doc/prj/script/airnovel_pos.sn')).toContain('&pos.first = 3');
		expect(get('doc/prj/sound/bell05.mp3')).toBe('new');
		expect(has('doc/prj/menu')).toBeFalse();
		expect(has('doc/prj/fgimage/run.5x1.json')).toBeTrue();
		expect(result.notes.some(v=> v.includes('Files not imported') && v.includes('menu ('))).toBeTrue();
		expect(result.imported).toContain('fgimage/立ち.png');
		expect(result.scalable).toBeTrue();
	});
	it('scripts', ()=> {
		expect(get('doc/prj/script/ss_010.sn')).toBe('[lost_mc]あ\\\n[call fn=ext cond=false]\n[jump fn=title]\n');
		expect(get('doc/prj/face/face.sn')).toBe('[return]\n');
		expect(get('doc/prj/script/main.sn')).toContain('[l]\n\t[r]');
		expect(get('doc/prj/script/main.sn')).toContain('\t[call fn=airnovel_pos]\n');
		expect(get('doc/prj/script/airnovel_pos.sn')).toContain('pos.l3l');
		expect(get('doc/prj/script/airnovel_pos.sn')).not.toContain('other');
		const title = get('doc/prj/theme/title.sn');
		expect(title).toContain('[jump fn=ss_010]');
		expect(title).toContain("[bgm fn='曲 1' time=200]");
		expect(title).not.toContain('Album');
	});
	it('layers_fonts_routes', ()=> {
		expect(get('doc/prj/theme/setting.sn')).toBe("[add_lay layer=base class=grp]\t; airnovel\n[add_lay layer=fuki class=grp]\t; airnovel\n[add_lay layer=0 class=grp]\t; airnovel\n[add_lay layer=mes class=txt]\t; airnovel\n&dsp_lays_grp = 'base,fuki,0'\n");
		expect(get('doc/prj/script/my.ttf')).toBe('f');
		expect(has('doc/prj/fgimage/blink.png')).toBeTrue();
		expect(get('doc/prj/fgimage/目_瞬き通常_b.png')).toBe('eye');
		expect(get('doc/prj/face/faceX.sn')).toBe('[add_face name=口_通常 dx=3 dy=4][add_face fn=口_通常 name=口_瞬き通常 dx=3 dy=4]\n');
		expect(has('doc/prj/fgimage/口_瞬き通常.png')).toBeFalse();
		if (linked) expect(result.notes.some(v=> v.includes('font/gone.ttf'))).toBeTrue();
		const n = result.notes.find(v=> v.startsWith('No route'));
		expect(n).toContain('extra');
		expect(n).not.toContain('ss_010');
	});
	it('lost_things', ()=> {
		expect(has('doc/prj/face/face庭.sn')).toBeTrue();
		expect(result.notes.some(v=> v.includes('[lost_mc]') && v.includes('script/ss_010.sn:1'))).toBeTrue();
		expect(get('doc/prj/script/airnovel_stub.sn')).toContain("[macro name=lost_mc nowarn_unused=true]\n\t[trace text='⚠️ Warning: undefined macro lost_mc was called; write it in script/airnovel_stub.sn']\n[endmacro]");
		expect(get('doc/prj/script/main.sn')).toContain('[call fn=airnovel_stub]');
		expect(result.notes.some(v=> v.includes('bgimage/roll.apng'))).toBeTrue();
	});
	it('script_names', ()=> {
		expect(get('doc/prj/script/air_title.sn')).toBe('い\n');
		expect(get('doc/prj/script/extra.sn')).toBe('う\n');
		expect(result.imported).toContain('script/air_title.sn');
	});
	it('trial', ()=> {
		expect(get('doc/prj/theme/trial.sn')).toBe('[bgm fn=\'曲 1\' time=2000]\n[grp bg=title]\n「題 & A」\n');
	});
	it('settings', ()=> {
		const prj = <{save_ns: string; book: {title: string; version: string}}>JSON.parse(get('doc/prj/prj.json'));
		expect([prj.save_ns, prj.book.title, prj.book.version]).toEqual(['sn_test', '題 & A', '1.7.0']);
		// 元に無い項目は、テンプレートの値を残さない
		expect((<{publisher: string}><unknown>prj.book).publisher).toBe('⚠️未設定⚠️');
		const readme = get('build/include/readme.txt');
		expect(readme).toStartWith('\uFEFF【タイトル】題 & A\r\n');
		expect(readme).not.toContain('見本');
		expect(readme).not.toContain('2023/1/1');
		expect(readme.replaceAll('\r\n', '')).not.toContain('\n');
		expect(get('build/installer.nsh')).toBe('!define PUBLISHER "⚠️未設定⚠️"\r\n');
		expect((<{description: string}>JSON.parse(get('package.json'))).description).toBe('⚠️未設定⚠️');
		const path = <{[nm: string]: {[ext: string]: string}}>JSON.parse(get('doc/prj/path.json'));
		expect(path.ss_010?.sn).toBe('script/ss_010.sn');
	});
	it('no_chapter', ()=> {
		for (const f of ['ss_010.an', 'font_use.an', 'title.an', 'sub2/extra.an', 'sub3/extra.an']) rmSync(join(dir, 'src/scenario', f));
		const r = convert({src: join(dir, 'src'), tmpl: join(dir, 'tmpl'), out: join(dir, 'out3'), saveNs: 'sn_test'});
		expect(r.notes.some(v=> v.includes('No chapter script'))).toBeTrue();
	});
	it('refuses_non_empty', ()=> {
		expect(()=> convert({src: join(dir, 'src'), tmpl: join(dir, 'tmpl'), out: join(dir, 'out'), saveNs: 'a'}))
		.toThrow('not empty');
	});
});
