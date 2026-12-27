/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2026-2027 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

/**
 * 言語サーバーの字句解析のテスト。閉じていないタグのまわりは、
 * 本家 SKYNovel の test/Grammar.test.ts と同じ入力を使う。
 * 本家は例外を投げるが、こちらは解析を続けるため '[' だけのトークンになる
 */

import {Grammar} from '../server/src/Grammar';

import {beforeEach, expect, it} from 'bun:test';

let grm: Grammar;
beforeEach(()=> {grm = new Grammar});
const tkn = (s: string)=> grm.resolveScript(s).aToken;

it('unclosed_tag', ()=> {
	expect(tkn('あ\n[lay layer=mes style=\'a: "b", c;\n\t[grp bg=white time=0]\n本文[l]\n'))
	.toContain('[');
});
it('unclosed_tag_long_no_hang', ()=> {
	// 指数関数的バックトラックが戻ると、ここでタイムアウトする
	const sScr = '[lay '+ 'a'.repeat(10_000) +'\n'+ '本文;コメント\n'.repeat(100);
	expect(tkn(sScr)[0]).toBe('[');
});
it('tag_closed_in_comment', ()=> {
	expect(tkn('[lay a=1 ; c]\nあ')).toEqual(['[lay a=1 ; c]', '\n', 'あ']);
});
it('tag_multiline_comment_with_bracket', ()=> {
	expect(tkn('[lay ; c]\nb=1]')).toEqual(['[lay ; c]\nb=1]']);
});
it('unclosed_tag_esc', ()=> {
	grm.setEscape('\\');
	expect(tkn('[lay a="\\"'+ '\\"'.repeat(1000) +' b\n')[0]).toBe('[');
});
it('closed_tag_with_escaped_quote', ()=> {
	grm.setEscape('\\');
	expect(tkn('[lay over_ins_tag="\\"[x]\\"" a=1]本文[l]'))
	.toEqual(['[lay over_ins_tag="\\"[x]\\"" a=1]', '本文', '[l]']);
});
it('tag_closed_in_comment_with_escaped_quote', ()=> {
	grm.setEscape('\\');
	expect(tkn('[lay a="\\"x" ;c]')).toEqual(['[lay a="\\"x" ;c]']);
});
it('tag_value_ends_with_escape_char', ()=> {
	grm.setEscape('\\');
	expect(tkn("[lay a='\\']\n'b'").slice(0, 2)).toEqual(["[lay a='\\']", '\n']);
});
it('tag_multiline_stray_quotes', ()=> {
	// 配布テンプレートの [macro] は、行をまたいで引用符が対になる書き方を含む
	const s = "[macro a='指'定'\n\tb='x'\n\tc='ヤ'2'\n]";
	expect(tkn(s)).toEqual([s]);
	grm.setEscape('\\');
	expect(tkn(s)).toEqual([s]);
});
it('tag_value_with_escaped_newline', ()=> {
	grm.setEscape('\\');
	const s = "[a t='x\\\ny']";
	expect(tkn(s)).toEqual([s]);
});
it('tag_with_an_odd_number_of_quotes', ()=> {
	for (const s of ["[lay text='it's']", '[a b=#x c=#y d=#z]', "[lay text='it's'\n b=1]"]) expect(tkn(s)).toEqual([s]);
});
it('tag_value_ends_with_escape_char_then_quote', ()=> {
	grm.setEscape('\\');
	expect(tkn('[let name=p text=\'a\\\'] it\'s[l]')).toEqual(['[let name=p text=\'a\\\']', ' it\'s', '[l]']);
});
it.each(['', '\\'])('tag_bracket_in_quote_with_odd_apostrophe（escape=%s）', ce=> {
	if (ce) grm.setEscape(ce);
	for (const s of [
		'[button text=\'[x]\' label=*a hint=\'it\'s\']',
		'[log text=\'A[0] it\'s\']',
		'[lay\n exp=\'a[0]\'\n hint=\'it\'s\']',
		'[lay a=it\'s]',
	]) expect(tkn(s)).toEqual([s]);
	expect(tkn('[lay a=it\'s] he said \'x\'')).toEqual(['[lay a=it\'s]', ' he said \'x\'']);
});
