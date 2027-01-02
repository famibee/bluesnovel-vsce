// 設定画面のスイッチから、別プロセスで実行する（sharp を NODE_PATH で渡すため）
// node dist/mask.js <on|off> <プロジェクト> <素材フォルダ>

import {maskOff, maskOn, fail} from './Mask';

const [, , cmd, root, prj] = process.argv;
if (root && prj && (cmd === 'on' || cmd === 'off')) {
	(cmd === 'on' ?maskOn :maskOff)(root, prj).catch(fail);
}
else process.exit(2);
