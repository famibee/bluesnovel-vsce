import {describe, expect, test} from 'bun:test';
import {fmtReduce} from '../views/stg/parts';

// 設定画面の「削減率」。a=出力サイズ、b=元サイズ
describe('fmtReduce', ()=> {
	test('小さくなれば正の割合', ()=> {
		expect(fmtReduce(28844, 3463532)).toBe('99.2%');
		expect(fmtReduce(50, 100)).toBe('50.0%');
	});
	test('変わらなければ 0.0%', ()=> {expect(fmtReduce(100, 100)).toBe('0.0%')});
	test('大きくなれば負', ()=> {expect(fmtReduce(150, 100)).toBe('-50.0%')});
	test('丸めて 0 になるなら、符号を付けない（-0.0% にしない）', ()=> {
		expect(fmtReduce(10004, 10000)).toBe('0.0%');
		expect(fmtReduce(9996, 10000)).toBe('0.0%');
	});
	test('元が 0 や不正なら「-」', ()=> {
		expect(fmtReduce(10, 0)).toBe('-');
		expect(fmtReduce(0, 0)).toBe('-');
		expect(fmtReduce(10, Number.NaN)).toBe('-');
	});
});
