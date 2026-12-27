/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2026-2027 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

import {drainSet, findFp, realFp, walkRealFp} from '../src/CmnLib';

import {afterAll, expect, spyOn, test} from 'bun:test';
import {mkdirSync, readdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';

const DIR = mkdtempSync(tmpdir() +'/sn_cmnlib_').replaceAll('\\', '/');	// Windows の tmpdir() は '\\' 区切り
mkdirSync(DIR +'/bg');
writeFileSync(DIR +'/bg/a.png', '');
writeFileSync(DIR +'/bg/が.sn'.normalize('NFD'), '');
afterAll(()=> rmSync(DIR, {recursive: true, force: true}));

test('findFp は、各階層の大文字小文字まで一致するものだけを返す', ()=> {
	expect(findFp(DIR +'/', 'bg/a.png')).toBe(DIR +'/bg/a.png');
	expect(findFp(DIR, 'bg')).toBe(DIR +'/bg');
	expect(findFp(DIR, 'bg/A.png')).toBeUndefined();
	expect(findFp(DIR, 'BG/a.png')).toBeUndefined();
	expect(findFp(DIR, 'bg/none.png')).toBeUndefined();
	expect(findFp(DIR, 'bg/a.png/x')).toBeUndefined();
});

test('findFp は、NFC の名前から NFD の実名を返す', ()=> {
	expect(findFp(DIR, 'bg/が.sn'.normalize('NFC'))).toBe(DIR +'/bg/が.sn'.normalize('NFD'));
});

test('drainSet は、1件が失敗しても残りを処理して空にする', ()=> {
	const err = spyOn(console, 'error').mockImplementation(()=> { /* 出力を抑える */ });
	const s = new Set(['a', 'b', 'c']);
	const done: string[] = [];
	drainSet(s, v=> {
		if (v === 'b') throw new Error('読めない');
		done.push(v);
	});
	expect(done).toEqual(['a', 'c']);
	expect(s.size).toBe(0);
	expect(err).toHaveBeenCalledTimes(1);
	err.mockRestore();
});

test('walkRealFp は NFC のパスから、NFD 名の実体のパスを返す（Windows / Linux で開けない対策）', ()=> {
	const nfd = DIR +'/bg/が.sn'.normalize('NFD');
	const nfc = DIR +'/bg/が.sn'.normalize('NFC');
	expect(walkRealFp(nfc)?.normalize('NFD')).toBe(nfd);
	expect(readdirSync(DIR +'/bg')).toContain('が.sn'.normalize('NFD'));
	expect(walkRealFp(DIR +'/bg/ない.sn')).toBeUndefined();
	expect(realFp(DIR +'/bg/a.png')).toBe(DIR +'/bg/a.png');
	expect(realFp(DIR +'/bg/ない.sn')).toBe(DIR +'/bg/ない.sn');
});

test('walkRealFp は、区切りに \\ が混ざったパスでも実名を探せる', ()=> {
	const nfc = (DIR +'/bg/が.sn').normalize('NFC').replaceAll('/', '\\');
	// '\\' は POSIX ではファイル名の文字なので、先頭が '/' のときだけ試す（Windows では C:\ で始まる）
	if (! /^[A-Za-z]:/.test(nfc)) return;
	expect(walkRealFp(nfc)?.normalize('NFD')).toBe((DIR +'/bg/が.sn').normalize('NFD'));
});
