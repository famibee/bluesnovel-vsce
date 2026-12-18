/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2026-2026 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

import {addAboutFiles, chkMainTs, migMainTs, needInstEB, replaceKeepEol, parseJson, strPkgJson, escJsonStr, escRep, pickSnQuote, isPrjFldName, isRefSpec, isUnderPath, isVerNum, longestUnderPath, normFp, type FULL_PATH} from '../src/CmnShare';
import {REG_SN2TEMP, regSnVal} from '../src/types';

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


//MARK: pickSnQuote

it('pickSnQuote は、元の囲み文字が使えるならそれを選ぶ', ()=> {
	expect(pickSnQuote('abc', '"')).toBe('"');
	expect(pickSnQuote('a b', '\'')).toBe('\'');
});

it('pickSnQuote は、値に含まれる囲み文字を避ける', ()=> {
	expect(pickSnQuote('a"b', '"')).toBe('\'');
	expect(pickSnQuote('a"b\'c', '"')).toBe('#');
	expect(pickSnQuote('a"b c', '')).toBe('\'');	// 裸だった行も、空白があれば囲んで書く
});

it('pickSnQuote は、裸で読める値は裸のままにする', ()=> {
	expect(pickSnQuote('true')).toBe('');
	expect(pickSnQuote('12.5')).toBe('');
	expect(pickSnQuote('a"b')).toBe('');	// 途中の引用符は、裸の値として読める
});

it('pickSnQuote は、空白・; ・先頭が囲み文字の値を囲む', ()=> {
	expect(pickSnQuote('a b')).toBe('"');
	expect(pickSnQuote('a;b')).toBe('"');
	expect(pickSnQuote('#fff')).toBe('"');
});

it('pickSnQuote は、使える囲み文字が無いか改行を含むなら null', ()=> {
	expect(pickSnQuote('a "b\'c#d')).toBeNull();
	expect(pickSnQuote('a\nb')).toBeNull();
});

it('pickSnQuote は、空の値は必ず囲む', ()=> {
	expect(pickSnQuote('', '\'')).toBe('\'');
	expect(pickSnQuote('')).toBe('"');
});

it('REG_SN2TEMP は、空の値を囲んだ行を読み戻せる', ()=> {
	const a = [...'&a = ""	;ラベル\n[let name=b text=\'\']	;ラベル2\n'.matchAll(REG_SN2TEMP)]
	.map(([, nm1, nm2, val, sep, lbl])=> [nm1 ?? nm2, val, sep, lbl]);
	expect(a).toEqual([['a', '""', '"', 'ラベル'], ['b', '\'\'', '\'', 'ラベル2']]);
});


it('REG_SN2TEMP は、空の囲みで始まる式を丸ごと値にする', ()=> {
	const [m] = '&a = ""+x	;ラベル'.matchAll(REG_SN2TEMP);
	expect(m?.[3]).toBe('""+x');
});

it('regSnVal は、コメントアウトした行を飛ばし、囲みの中身を返す', ()=> {
	const s = ';&a = 1\n &a = "true"	;ラベル\n';
	expect(regSnVal('a').exec(s)?.[4]).toBe('true');
	expect(s.replace(regSnVal('a'), '$13')).toBe(';&a = 1\n &a = 3	;ラベル\n');
});


it('regSnVal と REG_SN2TEMP は、[let] 形式の同じ値を指す', ()=> {
	const s = '[let name=a.b text=12]	;ラベル\n[let name=c text="x y"]	;ラベル2\n&d = e[0]	;ラベル3\n';
	expect([...s.matchAll(REG_SN2TEMP)].map(m=> m[3])).toEqual(['12', '"x y"', 'e[0]']);
	expect(regSnVal('a.b').exec(s)?.[2]).toBe('12');
	expect(regSnVal('c').exec(s)?.[4]).toBe('x y');
	expect(regSnVal('d').exec(s)?.[2]).toBe('e[0]');
	expect(s.replace(regSnVal('a.b'), '$1"3"').split('\n')[0]).toBe('[let name=a.b text="3"]	;ラベル');
});


it('regSnVal と REG_SN2TEMP は、囲みで始まる式を丸ごと値にする', ()=> {
	const s = '&a = "x y"+z	;ラベル\n[let name=b text="x y"cast=str]	;ラベル2\n&c = a"b	;ラベル3\n';
	expect([...s.matchAll(REG_SN2TEMP)].map(m=> m[3])).toEqual(['"x y"+z', '"x y"', 'a"b']);
	expect(regSnVal('a').exec(s)?.[2]).toBe('"x y"+z');
	expect(regSnVal('b').exec(s)?.[4]).toBe('x y');
});


//MARK: addAboutFiles

const MAIN_REAL = `const icon_path = resolve(__dirname, '../../doc/icon.png');
const css_path = resolve(__dirname, '../../src/main/about-window.css');`;
const pkg = (files: string[])=> JSON.stringify({name: 'a', build: {files}}, null, '\t');
const filesOf = (s: string | undefined)=> (<{build: {files: string[]}}>JSON.parse(s ?? '')).build.files;

it('addAboutFiles は無い2行を足し、タブと末尾改行を保つ', ()=> {
	const ret = addAboutFiles(pkg(['out/**/*']) +'\n', MAIN_REAL);
	expect(ret).toBe(pkg(['out/**/*', 'doc/icon.png', 'src/main/about-window.css']) +'\n');
});

it('addAboutFiles は改行コード CRLF を保つ', ()=> {
	const ret = addAboutFiles(pkg(['out/**/*']).replaceAll('\n', '\r\n'), MAIN_REAL);
	expect(ret).toBe(pkg(['out/**/*', 'doc/icon.png', 'src/main/about-window.css']).replaceAll('\n', '\r\n'));
});

it('addAboutFiles は二重に足さない', ()=> {
	const ret = addAboutFiles(pkg(['doc/icon.png']), MAIN_REAL);
	expect(filesOf(ret)).toEqual(['doc/icon.png', 'src/main/about-window.css']);
	expect(addAboutFiles(ret ?? '', MAIN_REAL)).toBeUndefined();
});

it('addAboutFiles は main.ts が参照するファイルだけを足す', ()=> {
	const ret = addAboutFiles(pkg(['out/**/*']), 'resolve(__dirname, "../../doc/icon.png")');
	expect(filesOf(ret)).toEqual(['out/**/*', 'doc/icon.png']);
});

it('addAboutFiles は移行前の ?url&asset の import なら変えない', ()=> {
	const main = `import icon_path from '../../doc/icon.png?url&asset';
import css_path from '../../src/main/about-window.css?url&asset';`;
	expect(addAboutFiles(pkg(['out/**/*']), main)).toBeUndefined();
});

it('addAboutFiles は build.files が無ければ変えない', ()=> {
	expect(addAboutFiles('{}', MAIN_REAL)).toBeUndefined();
	expect(addAboutFiles('{"build": {}}', MAIN_REAL)).toBeUndefined();
});

it('addAboutFiles は含める指定の文字列が無ければ変えない（全ファイル対象のままにする）', ()=> {
	expect(addAboutFiles(pkg([]), MAIN_REAL)).toBeUndefined();
	expect(addAboutFiles(pkg(['!**/*.map']), MAIN_REAL)).toBeUndefined();
	expect(addAboutFiles('{"build": {"files": [{"from": "out"}]}}', MAIN_REAL)).toBeUndefined();
});

it('addAboutFiles は BOM 付きの package.json も扱う', ()=> {
	const ret = addAboutFiles('\uFEFF'+ pkg(['out/**/*']), MAIN_REAL);
	expect(filesOf(ret)).toEqual(['out/**/*', 'doc/icon.png', 'src/main/about-window.css']);
});


//MARK: replaceKeepEol

it('replaceKeepEol は CRLF でも \\n で書いた複数行の正規表現が一致し、CRLF を保つ', ()=> {
	expect(replaceKeepEol('a\r\nb\r\nc\r\n', [[/a\nb/, 'x\ny']])).toBe('x\r\ny\r\nc\r\n');
});

it('replaceKeepEol は [^\\n]+ で行末の CR を巻き込まない', ()=> {
	expect(replaceKeepEol('v:1\r\nz', [[/(v:)[^\n]+/, '$12']])).toBe('v:2\r\nz');
});

it('replaceKeepEol は LF のテキストをそのまま置換する', ()=> {
	expect(replaceKeepEol('a\nb', [[/a\nb/, 'c\nd']])).toBe('c\nd');
});

it('replaceKeepEol は一致が無ければ改行の混在も含めて元のまま', ()=> {
	expect(replaceKeepEol('a\r\nb\n', [[/z/, 'y']])).toBe('a\r\nb\n');
});


//MARK: migMainTs

const OLD_HEAD = `import {resolve} from 'node:path';
import {electronApp, optimizer, is, platform} from '@electron-toolkit/utils';
const {default: openAboutWindow} = require('about-window');`;
const OLD_ASSET = `// @ts-ignore
import icon_path from '../../doc/icon.png?url&asset';
\t// VSCode エラーが出るが、パッケージ版でも正しくアイコンが表示される
// @ts-ignore
import css_path from '../../src/main/about-window.css?url&asset';
\t// VSCode エラーが出るが、パッケージ版でも正しくcssが適用される`;
const OLD_ENV = 'process.env[\'ELECTRON_RENDERER_URL\']';
const OLD_MAIN = [OLD_HEAD, OLD_ASSET, OLD_ENV].join('\n');

it('migMainTs は定型部分を書き換え、二度目は変えない', ()=> {
	const ret = migMainTs(OLD_MAIN);
	expect(ret).toContain('const __dirname = ');
	expect(ret).toContain('resolve(__dirname, \'../../doc/icon.png\')');
	expect(ret).toContain('process.env[\'VITE_DEV_SERVER_URL\']');
	expect(ret).not.toContain('.png?url');
	expect(migMainTs(ret)).toBe(ret);
});

it('migMainTs は CRLF でも書き換え、CRLF を保つ', ()=> {
	expect(migMainTs(OLD_MAIN.replaceAll('\n', '\r\n'))).toBe(migMainTs(OLD_MAIN).replaceAll('\n', '\r\n'));
});

it('migMainTs は __dirname を定義できなければ、アイコンの import を残す', ()=> {
	const ret = migMainTs(['import {x} from \'y\';', OLD_ASSET].join('\n'));
	expect(ret).toContain('?url&asset');
});


//MARK: strPkgJson・改行の混在

it('strPkgJson は元の改行コードと末尾改行を保つ', ()=> {
	expect(strPkgJson({a: 1}, '{}')).toBe('{\n\t"a": 1\n}');
	expect(strPkgJson({a: 1}, '{\r\n}\r\n')).toBe('{\r\n\t"a": 1\r\n}\r\n');
});

it('replaceKeepEol は改行が混在する場合、多い方に揃える', ()=> {
	expect(replaceKeepEol('a\nb\nc\r\n', [[/a/, 'x']])).toBe('x\nb\nc\n');
	expect(replaceKeepEol('a\r\nb\r\nc\n', [[/a/, 'x']])).toBe('x\r\nb\r\nc\r\n');
});

it('migMainTs は __dirname の定義が後ろにあれば、アイコンの import を残す', ()=> {
	const ret = migMainTs([OLD_ASSET, 'const __dirname = 1;'].join('\n'));
	expect(ret).toContain('.png?url');
});


//MARK: chkMainTs

it('chkMainTs は移行できた main.ts と、手付かずの electron-vite の main.ts では何も言わない', ()=> {
	expect(chkMainTs(migMainTs(OLD_MAIN), true)).toBe('');
	expect(chkMainTs(OLD_MAIN, false)).toBe('');
});

it('chkMainTs は書き換えが残った main.ts を知らせる', ()=> {
	expect(chkMainTs(OLD_ASSET, true)).not.toBe('');
	expect(chkMainTs('const {default: a} = require("about-window");', true)).not.toBe('');
});

it('chkMainTs は electron-vite なのに移行済みの main.ts を知らせる', ()=> {
	expect(chkMainTs(migMainTs(OLD_MAIN), false)).toContain('ベース更新');
});

it('strPkgJson は元のインデントを保つ', ()=> {
	expect(strPkgJson({a: 1}, '{\n  "a": 0\n}')).toBe('{\n  "a": 1\n}');
});

it('parseJson は BOM を除き、失敗にはファイル名を付ける', ()=> {
	expect(parseJson('\uFEFF{"a": 1}', 'x.json')).toEqual({a: 1});
	expect(()=> parseJson('{,}', 'x.json')).toThrow('x.json');
});

it('chkMainTs は定義の無い __dirname と、行の途中の require() も知らせる', ()=> {
	expect(chkMainTs('w.load(join(__dirname, \'a\'));', true)).not.toBe('');
	expect(chkMainTs('click: ()=> require(\'about-window\'),', true)).not.toBe('');
	expect(chkMainTs('// __dirname と require() の説明', true)).toBe('');
});

it('chkMainTs はコメント内を見ず、文字列内の // の後ろは見る', ()=> {
	expect(chkMainTs('/* require("a") */\nfoo(); // __dirname は使わない', true)).toBe('');
	expect(chkMainTs('w.load("app://a", require("b"));', true)).not.toBe('');
	expect(chkMainTs('const p = require.resolve("a");', true)).not.toBe('');
});


//MARK: needInstEB
const pkgEB = (v: string)=> JSON.stringify({devDependencies: {'electron-builder': v}});

it('needInstEB は 26.18.0 未満の指定なら true', ()=> {
	for (const v of ['26.0.15', '^26.0.15', '~26.17.0', '^25.1.8', '^26', '26']) {
		expect(needInstEB(pkgEB(v))).toBe(true);
	}
});

it('needInstEB は 26.18.0 以上の指定なら false', ()=> {
	for (const v of ['^26.18.0', '^26.18.1', '26.18.1', '~26.19.0', '>=26.18.0', '^27.0.0-alpha.17']) {
		expect(needInstEB(pkgEB(v))).toBe(false);
	}
});

it('needInstEB は指定が無い・読み取れない場合は true', ()=> {
	for (const s of ['{}', '{"devDependencies":{}}', pkgEB('latest'), pkgEB('*'), '{']) {
		expect(needInstEB(s)).toBe(true);
	}
});

it('needInstEB は BOM 付きの package.json も読む', ()=> {
	expect(needInstEB('\uFEFF'+ pkgEB('^26.18.1'))).toBe(false);
});
