// 伏せ字化のコマンドライン版。原本は書き換えず、伏せ字コピーを別フォルダに作る。使い方は README.md

import {resolve} from 'node:path';
import {mask, fail, restore} from '../../src/mask/Mask';

export {mask, restore};

if (import.meta.main) {
	const [cmd, ...rest] = process.argv.slice(2);
	const aCopy = rest.find(s=> s.startsWith('--copy='))?.slice(7).toLowerCase().split(',') ?? [];
	const [d1, d2, d3] = rest.filter(s=> ! s.startsWith('--')).map(s=> resolve(s));
	try {
		if (! d1 || ! d2 || ! d3 || (cmd !== 'mask' && cmd !== 'restore')) {
			console.log('bun mask.ts mask <原本> <伏せ字コピー先> <保管先> [--copy=json,js]\nbun mask.ts restore <伏せ字コピー> <保管先> <復元先>');
			process.exit(2);
		}
		if (cmd === 'mask') await mask(d1, d2, d3, aCopy);
		else if (! await restore(d1, d2, d3)) process.exit(1);
	}
	catch (e) {fail(e)}
}
