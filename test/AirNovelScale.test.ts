/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2026-2027 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

// AIRNovel 移行の拡大テスト

import {scale, scaleSheet, scaleSn, scaleSub, scaleTitle} from '../src/airnovel/Scale';

import {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';

import {describe, expect, it} from 'bun:test';
import sharp from 'sharp';


const R = 1.40625;

describe('scaleSn', ()=> {
	it('tags', ()=> {
		expect(scaleSn('[add_face name=a dx=64 dy=0]\n[tsy x=-200 time=1400]64', R))
		.toBe('[add_face name=a dx=90 dy=0]\n[tsy x=-281 time=1400]64');
		expect(scaleSn('[tcy t="11"]', R)).toBe('[tcy t="11"]');
	});
	it('tsy_path', ()=> {
		expect(scaleSn("[tsy path='(500,300,0.5)(,100)']", 2)).toBe("[tsy path='(1000,600,0.5)(,200)']");
		expect(scaleSn("[tsy path='{x:500,y:30,alpha:0.5}']", 2)).toBe("[tsy path='{x:1000,y:60,alpha:0.5}']");
	});
	it('one_digit_offsets', ()=> {
		expect(scaleSn('[add_face name=a dx=&275-6 dy=&116+40]', R)).toBe('[add_face name=a dx=&387-8 dy=&163+56]');
		expect(scaleSn('[lay left=&const.sn.lay.1.fore.width/2*-1]', R)).toBe('[lay left=&const.sn.lay.1.fore.width/2*-1]');
		expect(scaleSn('[lay left=&(f.i-1)*200]', 2)).toBe('[lay left=&(f.i-1)*400]');
	});
	it('one_digit_values', ()=> {
		expect(scaleSn('&pos.y = 8\n[let name=pos.x text=8]', R)).toBe('&pos.y = 11\n[let name=pos.x text=11]');
		expect(scaleSn("[tsy_frame id=a path='(500,300)']", 2)).toBe("[tsy_frame id=a path='(1000,600)']");
	});
	it('compare_and_path_expression', ()=> {
		expect(scaleSn('&pos.x = f.a == 1 ? 100 : 200', 2)).toBe('&pos.x = f.a == 1 ? 200 : 400');
		const s = '[tsy path="&\'(\'+pos.l2l+\')\'"]';
		expect(scaleSn(s, 2)).toBe(s);
	});
	it('not_sizes_in_expression', ()=> {
		expect(scaleSn('[lay left=&200+f.n%10+1]', 2)).toBe('[lay left=&400+f.n%10+1]');
		expect(scaleSn('&pos.x = f.a == 10 ? 100 : 200', 2)).toBe('&pos.x = f.a == 10 ? 200 : 400');
		expect(scaleSn('&pos.y = f.h >= 50 ? 100+40 : 275-6', 2)).toBe('&pos.y = f.h >= 50 ? 200+80 : 550-12');
	});
	it('divisors', ()=> {
		expect(scaleSn('[lay left=&const.sn.config.window.width/10 top=&const.sn.config.window.height*16/20]', 2))
		.toBe('[lay left=&const.sn.config.window.width/10 top=&const.sn.config.window.height*16/20]');
		expect(scaleSn('[lay left=&f.n*100]', 2)).toBe('[lay left=&f.n*200]');
	});
	it('spaces_around_equal', ()=> {
		expect(scaleSn('[let name = pos.x text=200]', R)).toBe('[let name = pos.x text=281]');
	});
	it('box_line_length', ()=> {
		expect(scaleSn('&air_n = 13\n&air_h = 26 + pb + air_n*font_size', 2, undefined, true)).toBe('&air_n = 13\n&air_h = 52 + pb + air_n*font_size');
	});
	it('box_one_digit_padding', ()=> {
		expect(scaleSn('&air_pr = 5 - const.sn.config.window.width + l + air_w\n&air_h = 8 + 8 + air_n*font_size', 2, undefined, true))
		.toBe('&air_pr = 10 - const.sn.config.window.width + l + air_w\n&air_h = 16 + 16 + air_n*font_size');
	});
	it('box_menu_top', ()=> {
		expect(scaleSn('[let name=air_t text=%b_top|400]', R, undefined, true)).toBe('[let name=air_t text=%b_top|563]');
	});
	it('defaults_and_quake', ()=> {
		expect(scaleSn('[lay left=%left|300][quake hmax=10 vmax=10 time=100]', R))
		.toBe('[lay left=%left|422][quake hmax=14 vmax=14 time=100]');
	});
	it('positions', ()=> {
		expect(scaleSn('[grp left0=100 top0=50 pos1=300][img pos=c][img pos=300]', 2))
		.toBe('[grp left0=200 top0=100 pos1=600][img pos=c][img pos=600]');
	});
	it('ch_style_ratio', ()=> {
		expect(scaleSn("[ch_in_style name=a x='=0.3' y=10]", 2)).toBe("[ch_in_style name=a x='=0.3' y=20]");
	});
	it('css_px', ()=> {
		expect(scaleSn("[span style='font-size: 48px;']", 1.40625)).toBe("[span style='font-size: 68px;']");
	});
	it('text_t', ()=> {
		expect(scaleSn('[ruby2 t="12" r=a][ch t=34][ lay t=16]', 2)).toBe('[ruby2 t="12" r=a][ch t=34][ lay t=32]');
	});
	it('sheet', ()=> {
		expect(scaleSheet('{"frames":{"a":{"frame":{"x":0,"y":10,"w":10,"h":10},"pivot":{"x":0.5,"y":0.5}}}}', 2))
		.toBe('{"frames":{"a":{"frame":{"x":0,"y":20,"w":20,"h":20},"pivot":{"x":0.5,"y":0.5}}}}');
	});
	it('expressions', ()=> {
		expect(scaleSn('[lay l=&const.sn.config.window.width-292-40 x=&(const.sn.lay.1.fore.width)/2]', R))
		.toBe('[lay l=&const.sn.config.window.width-411-56 x=&(const.sn.lay.1.fore.width)/2]');
		expect(scaleSn('[let name="pos.a" text="&(const.sn.config.window.width - 280) /2"]', R))
		.toBe('[let name="pos.a" text="&(const.sn.config.window.width - 394) /2"]');
	});
});


describe('scaleTemplate', ()=> {
	it('sub', ()=> {
		const a: [string, string][] = [
			['&pos.vleft_disp_x = 40 + 280', '&pos.vleft_disp_x = 56 + 394'],
			['\t[let name=l text=%l|40]', '\t[let name=l text=%l|56]'],
			['\t[let name=sysmenu_left text=200]', '\t[let name=sysmenu_left text=281]'],
			['\t[txt_lay_v_left * l=%l|366]', '\t[txt_lay_v_left * l=%l|515]'],
			['[button layer=mes_sysmenu text=a]', '[button layer=mes_sysmenu width=141 height=42 text=a]'],
			['\t[let name=w text=%w|292]', '\t[let name=w text=%w|411]'],
			['\t&pl = 26', '\t&pl = 37'],
			['[button left=&sysmenu_left+100 top=&t+380 time=500]', '[button left=&sysmenu_left+141 top=&t+534 time=500]'],
			['\t[txt_lay_v_center * l=%l|294 w=436 max_row=11 pr=26', '\t[txt_lay_v_center * l=%l|413 w=613 max_row=11 pr=37'],
			['\t[txt_lay_fullscreen * t=&1.28*440-36 h=&1.28*120+36]', '\t[txt_lay_fullscreen * t=&1.8*440-51 h=&1.8*120+51]'],
			['\t[let name=t text=%t_time|300]', '\t[let name=t text=%t_time|300]'],
		];
		for (const [from, to] of a) expect(scaleSub(from, R)).toBe(to);
	});
	it('title', ()=> {
		expect(scaleTitle('\t[button text=a left=250 top=652 width=90 height=30 rotation=0]', R))
		.toBe('\t[button text=a left=352 top=917 width=127 height=42 rotation=0]');
	});
});


// 800x600 の作品を 1440x1080 にする：素材は 1.8 倍、テンプレートの部品は 768 基準の倍率
describe('scale', ()=> {
	it('sheet_keeps_other_frame_and_cell_size', ()=> {
		const anim = '{"frames":{},"animations":{"frame":["frame01.png"]}}';
		expect(scaleSheet(anim, 2)).toBe(anim);
		// 幅 33 の 5 コマは 46 ずつになる。全体の倍率 230/165 で直すと、右端は 230
		expect(scaleSheet('{"frames":{"a":{"frame":{"x":132,"y":0,"w":33,"h":33}}}}', 230 /165))
		.toBe('{"frames":{"a":{"frame":{"x":184,"y":0,"w":46,"h":46}}}}');
	});
	it('sprite_image', async ()=> {
		const out = mkdtempSync(join(tmpdir(), 'airscale-'));
		const prj = join(out, 'doc/prj');
		try {
			mkdirSync(join(prj, 'image'), {recursive: true});
			writeFileSync(join(prj, 'prj.json'), '{"window":{"width":1024,"height":768}}');
			const fn = join(prj, 'image/breakline.5x20.png');
			await sharp({create: {width: 120, height: 480, channels: 4, background: '#000'}}).png().toFile(fn);
			await scale(out, 1080, ['image/breakline.5x20.png']);
			const {width, height} = await sharp(readFileSync(fn)).metadata();
			expect([width, height]).toEqual([170, 680]);
		}
		finally {rmSync(out, {recursive: true, force: true})}
	});
	it('two_ratios', async ()=> {
		const out = mkdtempSync(join(tmpdir(), 'airscale-'));
		const prj = join(out, 'doc/prj');
		const put = (fn: string, txt: string)=> {
			mkdirSync(dirname(join(prj, fn)), {recursive: true});
			writeFileSync(join(prj, fn), txt);
		};
		const get = (fn: string)=> readFileSync(join(prj, fn), 'utf8');
		try {
			put('prj.json', '{"window":{"width":800,"height":600}}');
			put('script/chapter1.sn', '[lay left=200]');
			put('theme/setting.sn', '&font_size = 24');
			put('theme/title.sn', '[button text=a left=250 top=484]');
			put('frames/_config.sn', '[add_frame id=config src=_config]');
			const {notes} = await scale(out, 1080, ['script/chapter1.sn']);
			expect(notes).toEqual([]);
			expect(get('prj.json')).toContain('1440');
			expect(get('script/chapter1.sn')).toBe('[lay left=360]');
			expect(get('theme/setting.sn')).toBe('&font_size = 34');
			expect(get('theme/title.sn')).toBe('[button text=a left=352 top=917]');
			expect(get('frames/_config.sn')).toContain('width=1024 height=768 scale_x=1.40625');
		}
		finally {rmSync(out, {recursive: true, force: true})}
	});
});
