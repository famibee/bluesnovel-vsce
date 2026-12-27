/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2026-2027 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

// AIRNovel 移行のうち、素材の名前・拡大・作品独自の定義の移植。入力は自作の小さなもの

import {carryTxtLay, convert, walkCode} from '../src/airnovel/Convert';
import {scaleSn} from '../src/airnovel/Scale';
import {fxLayers, rewrite} from '../src/airnovel/Rewrite';

import {existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';

import {afterAll, beforeAll, describe, expect, it} from 'bun:test';


describe('scale_numbers', ()=> {
	const r = 1080 /768;
	const s = (v: string, note?: (e: string)=> void)=> scaleSn(v, r, note);

	it('keeps_small_decimals', ()=> {
		for (const v of ['&pos.zoom = 0.5', '[let name=pos.alpha text=0.5]', '&pos.r = 1.5']) expect(s(v)).toBe(v);
		expect(s('&pos.x = 100.5')).toBe('&pos.x = 141');
	});
	it('clamp_comparison', ()=> {
		expect(s('[lay left=&f.x<200?200:f.x]')).toBe('[lay left=&f.x<281?281:f.x]');
		expect(s('[lay left=&200>f.x?200:f.x]')).toBe('[lay left=&281>f.x?281:f.x]');
	});
	it('other_comparison_is_noted', ()=> {
		const a: string[] = [];
		expect(s('[lay left=&f.i<10?300:400]', e=> {a.push(e)})).toBe('[lay left=&f.i<10?422:563]');
		expect(a).toHaveLength(1);
	});
});

describe('rewrite_port', ()=> {
	const asName = (v: string)=> new Map([['moon.PNG', 'moon.png'], ['day/sky', 'sky']]).get(v);

	it('asset_names', ()=> {
		expect(rewrite('[grp bg=day/sky][bgm fn=moon.PNG][let name=a text=moon.PNG]', {asName}).txt)
		.toBe('[grp bg=sky][bgm fn=moon.png][let name=a text=moon.png]');
		// 式と、ファイル名でない値はそのまま
		const v = '[grp bg=&day/sky][link url=moon.PNG][ch text=day/sky]';
		expect(rewrite(v, {asName}).txt).toBe(v);
	});
	it('particle_effect', ()=> {
		const v = '[add_tsyfx name="雪" class="snow" left=1 width=2][del_tsyfx name="雪"]';
		expect(rewrite(v).txt).toBe('[add_fx layer=base fx=snow name="雪"][clear_fx layer=base name="雪"]');
		expect(rewrite(v, {isSkyNovel: true}).txt).toBe(v);
		expect(rewrite('[del_tsyfx name=%n|a cond=f.x]').txt).toBe('[clear_fx layer=base name=%n|a cond=f.x]');
		expect(rewrite('[add_tsyfx class=rain cond=f.x]').txt).toBe('[add_fx layer=base fx=rain cond=f.x]');
		expect(rewrite('[add_tsyfx name=a class=star]').txt).toBe('[add_tsyfx name=a class=star]');
		// 同じマクロで絵を置くレイヤに掛ける
		const fxOf = new Map<string, string>();
		fxLayers('[macro name=a]\n[lay layer=base2 fn=%fn]\n[add_tsyfx name="雪" class="snow"]\n[endmacro]\n', fxOf);
		expect(rewrite(v, {fxOf}).txt).toBe('[add_fx layer=base2 fx=snow name="雪"][clear_fx layer=base2 name="雪"]');
	});
});

describe('carryTxtLay', ()=> {
	const src = `[macro name="txt_lay_自作"]
	[let name="l" text=%l|722]
	[let name="fcol" text=%fcol|0x000000]
	[lay * layer=%layer|"mes" b_alpha=0 b_left=&l b_top=0 layout=#&'lineHeight="36" paddingLeft="$pl" blockProgression="rl" fontSize="24" color="$fcol"'#]
	[sysmenu_draw *]
[endmacro]
[macro name=txt_lay_v_left]
[endmacro]
[macro name=other]
[endmacro]
`;

	it('only_own_macros', ()=> {
		const {names, txt} = carryTxtLay(walkCode(src), new Set(['txt_lay_v_left']));
		expect(names).toEqual(['txt_lay_自作']);
		expect(txt).not.toContain('layout=');
		expect(txt).toContain("text=%fcol|'#000000'");
		expect(txt).toContain('[sysmenu_draw_v *]');
		expect(txt).toContain('&air_w = const.sn.config.window.width');
		expect(txt).toContain('left=&l top=0');
		expect(txt).toContain('writing-mode: vertical-rl');
		expect(txt).toContain('&air_pl = pl - l');
		expect(txt).toContain('padding-left: #{air_pl}px');
		expect(txt).toContain('line-height: 1.5');
		expect(txt).not.toContain('other');
	});
});

describe('carryTxtLay_size', ()=> {
	const cnv = (lay: string)=> carryTxtLay(walkCode(`[macro name=txt_lay_a]\n${lay}\n[endmacro]\n`), new Set).txt;

	it('argument_and_picture', ()=> {
		expect(cnv('[lay b_width=%b_width|722 layout=#&\'color="0"\'#]')).toContain('[let name=air_w text=%b_width|722]');
		const pic = cnv('[lay b_pic=frame layout=#&\'color="0"\'#]');
		expect(pic).not.toContain('air_');
		expect(pic).not.toContain('width:');
		expect(cnv('[lay b_pic=frame]\n[lay layout=#&\'color="0"\'#]')).not.toContain('air_');
		expect(cnv('[lay b_width=%b_width layout=#&\'color="0"\'#]')).toContain('text=%b_width|&const.sn.config.window.width]');
	});
	it('horizontal', ()=> {
		const v = cnv('[lay b_left=1 b_height=200 layout=#&\'color="0"\'#]\n[sysmenu_draw *]');
		expect(v).toContain('writing-mode: horizontal-tb');
		expect(v).toContain('[sysmenu_draw_h * h=&air_h]');
		expect(cnv('[lay b_top=400 layout=#&\'color="0"\'#]\n[sysmenu_draw *]')).toContain('[sysmenu_draw_h * t=400 h=&const.sn.config.window.height-400]');
		expect(cnv('[lay b_left=100 b_width=800]')).toContain('left=100 style="&\'width: #{air_w}px;\'"');
	});
	it('separate_size_and_layout', ()=> {
		const v = cnv('[lay b_width=400 b_height=200]\n[lay layout=#&\'color="0"\'#]');
		expect(v).toContain('&air_w = 400');
		expect(v).not.toContain('const.sn.config.window');
	});
	it('size_of_another_layer', ()=> {
		const v = cnv('[lay layer=name b_width=300 b_height=40]\n[lay layer=mes layout=#&\'color="0"\'#]');
		expect(v).toContain('&air_w = const.sn.config.window.width');
	});
	it('max_col_is_the_line_length', ()=> {
		const v = cnv('[lay max_col=13 layout=#&\'blockProgression="rl" paddingTop="$pt" paddingBottom="$pb"\'#]');
		expect(v).toContain('&air_n = 13');
		expect(v).toContain('&air_h = pt + pb + air_n*font_size');
		expect(v).toContain('height: #{air_h}px');
		expect(v).toContain('width: #{air_w}px');
		const h = cnv('[lay layer=mes max_col=%max_col|20]\n[lay layer=mes layout=#&\'color="0"\'#]');
		expect(h).toContain('[let name=air_n text=%max_col|20]');
		expect(h).toContain('&air_w = air_n*font_size');
		expect(h).toContain('padding-left: 0px; padding-right: 0px');
	});
	it('frame_without_position', ()=> {
		expect(cnv('[lay layer=mes layout=#&\'color="0"\'#]')).toContain(' left=0 top=0 style=');
		expect(cnv('[lay b_left=1]\n[lay layout=#&\'color="0"\'#]')).not.toContain('left=0');
	});
	it('padding_is_relative_to_the_moved_frame', ()=> {
		const v = cnv('[lay b_left=&l b_width=&w b_top=0 layout=#&\'blockProgression="rl" paddingLeft="$pl" paddingRight="$pr" paddingTop="30"\'#]');
		expect(v).toContain('&air_pl = pl - l');
		expect(v).toContain('&air_pr = pr - const.sn.config.window.width + l + air_w');
		expect(v).toContain('padding-left: #{air_pl}px; padding-right: #{air_pr}px; padding-top: 30px');
	});
	it('variables_are_assigned_before_use', ()=> {
		const v = cnv('[lay b_left=100 max_col=20 layout=#&\'color="0" paddingLeft="130" paddingRight="30"\'#]');
		expect(v.indexOf('&air_pl = 130 - 100')).toBeLessThan(v.indexOf('&air_w = air_pl + 30 + air_n*font_size'));
	});
	it('position_in_another_lay', ()=> {
		const v = cnv('[lay b_left=100 b_width=%w|400]\n[lay layout=#&\'color="0" paddingLeft="130" paddingRight="30"\'#]');
		expect(v).toContain('[let name=air_w text=%w|400]\n&air_pl = 130 - 100\n&air_pr = 30 - const.sn.config.window.width + 100 + air_w\n');
	});
	it('derived_frame_keeps_position_and_size', ()=> {
		const v = cnv('[txt_lay_b]\n[lay layer=mes layout=#&\'color="0"\'#]');
		expect(v).not.toContain('left=0');
		expect(v).not.toContain('air_');
	});
	it('layer_omitted_is_mes', ()=> {
		expect(cnv('[lay b_pic=frame]\n[lay layer=%layer|"mes" layout=#&\'color="0"\'#]')).not.toContain('air_');
	});
	it('menu_top_variable', ()=> {
		expect(cnv('[lay b_top=&t layout=#&\'color="0"\'#]\n[sysmenu_draw *]')).toContain('[sysmenu_draw_h * t=&t h=&const.sn.config.window.height-t]');
		const v = cnv('[lay b_top=%b_top|400 layout=#&\'color="0"\'#]\n[sysmenu_draw *]');
		expect(v).toContain('[let name=air_t text=%b_top|400]');
		expect(v).toContain('[sysmenu_draw_h * t=&air_t h=&const.sn.config.window.height-air_t]');
	});
});

describe('convert_port', ()=> {
	let dir = '';
	let notes: string[] = [];
	const put = (fn: string, txt: string)=> {
		const p = join(dir, fn);
		mkdirSync(dirname(p), {recursive: true});
		writeFileSync(p, txt);
	};
	const out = (fn: string)=> readFileSync(join(dir, 'out', fn), 'utf8');

	beforeAll(()=> {
		dir = mkdtempSync(join(tmpdir(), 'airnovel-port-'));
		put('src/config.anprj', '<config><search><path dir="bgimage"/><path dir="scenario"/></search></config>');
		put('src/bgimage/night/Deep/moon.PNG', 'x');
		put('src/bgimage/link.png', 'XSym\n0009\n0\n/no/where\n');
		put('src/font/linked.ttf', 'XSym\n0009\n0\n/no/where\n');
		put('src/scenario/main.an', '[add_lay layer=base class=grp]\n[char2macro char=@ name=l]\n[char2macro char=~ name=mine]\n[char2macro char=$ name=nothing]\n[call fn=mac]\n[char2macro char=^ name=far]\n[jump fn=ss_010]\n');
		put('src/scenario/far.an', '[macro name=far]\n[endmacro]\n');
		put('src/scenario/sub.an', '[macro name=m1]\n[add_lay layer="%l|mes" class=grp]\n[add_lay layer=fuki class=%class]\n[add_lay layer=own class=grp left=&my.x]\n[add_lay layer=own2 class=grp left=&立ち位置]\n[add_lay layer=sys class=grp left=&const.an.xmlConfig.window.width/2]\n[endmacro]\n[macro name="txt_lay_own"]\n[lay layer=mes layout=#&\'color="0x000000"\'#]\n[endmacro]\n');
		put('src/scenario/mac.an', '[macro nowarn_unused=true\n\tname=mine]\n[endmacro]\n');
		put('src/scenario/ss_010.an', '[grp bg=night/Deep/moon]\n[mine]\n');
		put('tmpl/package.json', '{"dependencies":{"@famibee/skynovel_esm":"1"},"build":{}}');
		put('tmpl/doc/prj/prj.json', '{"book":{},"init":{}}');
		put('tmpl/doc/prj/theme/title.sn', '[jump fn=ss_000]\n[bgm fn=a]\n');
		put('tmpl/doc/prj/theme/setting.sn', "[add_lay layer=base class=grp]\n&dsp_lays_grp = 'base'\n");
		put('tmpl/doc/prj/script/main.sn', '\t[call fn=sub]\n[macro name=lr]\n\t[l]\n[endmacro]\n[char2macro char=@ name=lr]\n');
		notes = convert({src: join(dir, 'src'), tmpl: join(dir, 'tmpl'), out: join(dir, 'out'), saveNs: 'a', builtin: new Set(['l', 'jump', 'grp', 'add_lay', 'add_fx'])}).notes;
	});
	afterAll(()=> rmSync(dir, {recursive: true, force: true}));

	it('mac_link_copied_to_windows_is_not_imported', ()=> {
		expect(existsSync(join(dir, 'out/doc/prj/bg/link.png'))).toBe(false);
		expect(notes.some(v=> v.includes('bgimage/link.png'))).toBe(true);
		expect(existsSync(join(dir, 'out/doc/prj/script/linked.ttf'))).toBe(false);
		expect(notes.some(v=> v.includes('font/linked.ttf'))).toBe(true);
	});
	it('lowercases_extension_and_folder_reference', ()=> {
		expect(existsSync(join(dir, 'out/doc/prj/bg/moon.png'))).toBe(true);
		expect(out('doc/prj/path.json')).toContain('"png":"bg/moon.png"');
		expect(out('doc/prj/script/ss_010.sn')).toContain('[grp bg=moon]');
	});
	it('character_macros', ()=> {
		const main = out('doc/prj/script/main.sn');
		expect(main).toContain('[char2macro char=@ name=l]\n[char2macro char=~ name=mine]');
		expect(main).not.toContain('name=lr]\n[char2macro char=@');
		expect(main).not.toContain('nothing');
		expect(notes.some(v=> v.includes('name=nothing'))).toBe(true);
		// 起動で読まれないマクロは移さない
		expect(main).not.toContain('name=far');
		expect(notes.some(v=> v.includes('name=far'))).toBe(true);
	});
	it('own_text_frame', ()=> {
		expect(out('doc/prj/script/airnovel_txtlay.sn')).toContain('[macro name=txt_lay_own');
		expect(out('doc/prj/script/main.sn')).toContain('[call fn=airnovel_txtlay]');
	});
	it('macro_name_on_later_line', ()=> {
		expect(notes.some(v=> v.includes('[mine]'))).toBe(false);
	});
	it('variable_layers_are_not_carried', ()=> {
		const set = out('doc/prj/theme/setting.sn');
		expect(set).not.toContain('%');
	});
	it('layer_with_own_variable_is_reported', ()=> {
		const set = out('doc/prj/theme/setting.sn');
		expect(set).not.toContain('layer=own');
		expect(notes.some(v=> v.includes('left=&立ち位置'))).toBe(true);
		expect(set).toContain('layer=sys');
		expect(notes.some(v=> v.includes('left=&my.x'))).toBe(true);
	});
	it('sound_attribute_of_button', ()=> {
		expect(rewrite('[button enterse=se/pi]', {asName: v=> v === 'se/pi' ?'pi' :undefined}).txt).toBe('[button enterse=pi]');
	});
});
