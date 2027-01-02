import {describe, expect, it} from 'bun:test';
import {chkQuote} from '../server/src/chkQuote';

describe('chkQuote', ()=> {
	it('unclosed', ()=> {
		expect(chkQuote(" fn='ch1 label=*a")).toBe('quote');
		expect(chkQuote(" a='x [l")).toBe('quote');
		expect(chkQuote(" text='it's'")).toBe('quote');
		expect(chkQuote(" layer=mes text=it's")).toBe('quote');
		expect(chkQuote(' url=a.html#top')).toBe('quote');
		expect(chkQuote(" layer=mes text=it's ; don't")).toBe('quote');
		expect(chkQuote(" text=it's]\nHe said don't")).toBe('quote');
		expect(chkQuote(" fn=a text=x|'abc")).toBe('quote');
		expect(chkQuote(" color=#f00 text='abc b_color=#000")).toBe('quote');
		expect(chkQuote(" t='it's'][b t='it's'")).toBe('quote');
		expect(chkQuote(" text='it's']\n[l]\n[lay text='it's'")).toBe('quote');
	});
	it('unclosed_sharp', ()=> {
		expect(chkQuote(' b_color=#000000')).toBe('quote');
		expect(chkQuote(' a=#000|#fff')).toBe('quote');
		expect(chkQuote(' b_color=#000000 ; memo #1')).toBe('quote');
	});
	it('comment', ()=> {
		expect(chkQuote('\n a= ; memo\n \'it"s\'\n ;"""""\n')).toBeUndefined();
		expect(chkQuote(' text= ; memo\n \'x;y\'')).toBeUndefined();
	});
	it('not_closed', ()=> {
		expect(chkQuote(' layer=0\n[l')).toBe('close');
		expect(chkQuote(' layer=0\nabc[l')).toBe('close');
	});
	it('closed_or_no_quote', ()=> {
		for (const v of [
			' exp="a=\'"', " text=#it's#", ' text=#a;b#', " a='x'b=\"it's\"", " a='x'* b=\"it's\"", " sum='a\n[x] b'", " d='前に'tmp:x.'を付ける'", " a='x' b=\"y\" c=#z#",
			"\n a='x'\n ; b='\n", ' a=1|2', " a='x'|'y'", ' text=a ; x="\n label=*a', " a='; x=' b=1",
		]) expect(chkQuote(v)).toBeUndefined();
	});
});
