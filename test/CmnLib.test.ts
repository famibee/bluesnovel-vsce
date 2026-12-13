/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2026 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

import {drainSet} from '../src/CmnLib';

import {expect, spyOn, test} from 'bun:test';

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
