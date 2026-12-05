/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2026-2026 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

import {escJsonStr, escRep, isPrjFldName, isRefSpec, isUnderPath, isVerNum, longestUnderPath, normFp, type FULL_PATH} from '../src/CmnShare';

import {expect, it} from 'bun:test';

const fp = (s: string)=> normFp(s);


//MARK: isUnderPath

it('isUnderPath は配下のファイルを true とする', ()=> {
	expect(isUnderPath(fp('/work/doc/prj/script/main.sn'), fp('/work'))).toBe(true);
});

it('isUnderPath は dir 自身（末尾一致）を true とする', ()=> {
	expect(isUnderPath(fp('/work'), fp('/work'))).toBe(true);
});

it('isUnderPath は区切りを見ずに前方一致するだけの別フォルダを false とする（src/docs/multiroot.md 不具合6）', ()=> {
	// '/work2' は '/work' の前方一致だが配下ではない
	expect(isUnderPath(fp('/work2/doc/prj/script/main.sn'), fp('/work'))).toBe(false);
});

it('isUnderPath は無関係なパスを false とする', ()=> {
	expect(isUnderPath(fp('/other/doc/prj/script/main.sn'), fp('/work'))).toBe(false);
});

it('isUnderPath は dir 末尾に "/" があってもなくても同じ結果になる', ()=> {
	expect(isUnderPath(fp('/work/doc'), fp('/work/'))).toBe(true);
	expect(isUnderPath(fp('/work/doc'), fp('/work'))).toBe(true);
});


//MARK: longestUnderPath

it('longestUnderPath は入れ子のワークスペースで最長一致を返す（src/docs/multiroot.md 不具合6）', ()=> {
	// 「/work」と「/work/sub」の両方を開いている状態を再現。
	// 外側（/work）が先に登録されていても、内側（/work/sub）配下のファイルは
	// 内側の結果を返すべき（find() の早い者勝ちだと外側が誤って選ばれていた）
	const entries: [FULL_PATH, string][] = [
		[fp('/work'), '外側'],
		[fp('/work/sub'), '内側'],
	];
	const got = longestUnderPath(fp('/work/sub/doc/prj/script/main.sn'), entries);
	expect(got).toBe('内側');
});

it('longestUnderPath は登録順を逆にしても同じ結果になる', ()=> {
	const entries: [FULL_PATH, string][] = [
		[fp('/work/sub'), '内側'],
		[fp('/work'), '外側'],
	];
	const got = longestUnderPath(fp('/work/sub/doc/prj/script/main.sn'), entries);
	expect(got).toBe('内側');
});

it('longestUnderPath は外側配下・内側配下でないファイルには外側を返す', ()=> {
	const entries: [FULL_PATH, string][] = [
		[fp('/work'), '外側'],
		[fp('/work/sub'), '内側'],
	];
	const got = longestUnderPath(fp('/work/doc/prj/script/main.sn'), entries);
	expect(got).toBe('外側');
});

it('longestUnderPath はどの候補の配下でもなければ undefined を返す', ()=> {
	const entries: [FULL_PATH, string][] = [
		[fp('/work'), '外側'],
	];
	const got = longestUnderPath(fp('/other/doc/prj/script/main.sn'), entries);
	expect(got).toBeUndefined();
});


//MARK: 依存の指定の見分け

it('isRefSpec は参照先の指定を true とする', ()=> {
	for (const v of ['file:../a', 'link:../a', 'workspace:*', '../a', './a', '/abs/a', 'github:u/r', 'u/r', 'git+https://x/y.git']) {
		expect(isRefSpec(v)).toBe(true);
	}
	for (const v of ['1.2.3', '^1.2.3', '~1.2.3', 'latest', '>=1.2', '1.2.3 || ^2.0.0']) {
		expect(isRefSpec(v)).toBe(false);
	}
});

it('isVerNum は版番号一つだけを true とする', ()=> {
	for (const v of ['1.2.3', '0.18.1', '1.0.0-alpha.1', '1.0.0+build.5']) expect(isVerNum(v)).toBe(true);
	for (const v of ['', '1.2', 'latest', '>=1.2.3', '1.2.3 - 2.0.0', '1.2.3 || ^2.0.0', 'file:../a', '../a']) {
		expect(isVerNum(v)).toBe(false);
	}
});


//MARK: 置換への埋め込み

it('escRep は置換文字列の $ を無効にする', ()=> {
	const v = 'a$1$&$$b';
	expect('xKEYy'.replace('KEY', escRep(v))).toBe(`x${v}y`);
});

it('escJsonStr は引用符と円記号を JSON として読める形にする', ()=> {
	const v = 'a"b\\c';
	expect(JSON.parse(`"${escJsonStr(v)}"`)).toBe(v);
});

it('isPrjFldName は半角英数記号のフォルダ名だけを通す', ()=> {
	for (const nm of ['abc', 'my-game_01', 'a.b', 'x$y']) expect(isPrjFldName(nm)).toBe(true);
	for (const nm of ['', 'a/b', 'a\\b', 'a:b', 'a"b', 'a b', 'あ', '.', '..']) expect(isPrjFldName(nm)).toBe(false);
});
