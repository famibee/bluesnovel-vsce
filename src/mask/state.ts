// 伏せ字化の状態と保管場所。本体（extension.js）からも読むので、重い物は import しない

import {existsSync} from 'node:fs';
import {join} from 'node:path';

// プロジェクト内の保管フォルダ。data/on があれば ON
export const dirVault = (root: string)=> join(root, 'src', 'mask_vault');
export const isMask = (root: string)=> existsSync(join(dirVault(root), 'data', 'on'));
