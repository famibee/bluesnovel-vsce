/* ***** BEGIN LICENSE BLOCK *****
	Copyright (c) 2022-2027 Famibee (famibee.blog38.fc2.com)

	This software is released under the MIT License.
	http://opensource.org/licenses/mit-license.php
** ***** END LICENSE BLOCK ***** */

const [, , ...aCmd] = process.argv;
const watch = aCmd.includes('--watch') ?{} :null;

import {type BuildOptions, context} from 'esbuild';

const oBuild: BuildOptions = {
	target		: 'esnext',
	outdir		: 'dist',
	bundle		: true,
	minify		: true,
};

{	// === メイン ===
	const ctx = await context({
		...oBuild,
		entryPoints	: ['./src/extension'],
		external	: ['vscode', 'node-gyp'],
		platform	: 'node',
		sourcemap	: true,
		format		: 'cjs',	// Node.js の仕様
		logLevel	: 'info',	// default log level when using the CLI.
	});
	if (watch) await ctx.watch(); else {
		await ctx.rebuild();
		await ctx.dispose();
	}
}

{	// === AIRNovel 移行の拡大処理（別プロセス。sharp は出力先のもの）===
	const ctx = await context({
		...oBuild,
		entryPoints	: {airnovel_scale: './src/airnovel/scaleMain.ts'},
		platform	: 'node',
		format		: 'cjs',
		external	: ['sharp'],
	});
	if (watch) await ctx.watch(); else {
		await ctx.rebuild();
		await ctx.dispose();
	}
}

{	// === 伏せ字化（別プロセス。sharp は拡張機能の保存領域に入れた物）===
	const ctx = await context({
		...oBuild,
		entryPoints	: {mask: './src/mask/main.ts'},
		platform	: 'node',
		format		: 'cjs',
		external	: ['sharp'],
	});
	if (watch) await ctx.watch(); else {
		await ctx.rebuild();
		await ctx.dispose();
	}
}

{	// === フォント最適化の worker（subset-font = HarfBuzz の WASM）===
	// WASM は同期で動き、拡張機能ホストを固めるので別スレッドにしている（src/batch/subset_font_worker.ts）。
	//
	// subset-font は wasm を `readFile(require.resolve('harfbuzzjs/dist/harfbuzz-subset.wasm'))`
	// で読む。バンドルすると require.resolve が実行時に node_modules を探し、vsix は
	// --no-dependencies で作るので「Cannot find module」で落ちる。そこでこの1行を
	// 「同じフォルダの harfbuzz-subset.wasm を読む」に差し替え、wasm を dist/ へ別ファイルで置く。
	// minify した JS へ base64 で埋め込まないのは、Marketplace の自動スキャン
	// （wasm 入りの拡張機能が疑われやすい）に、素性の分かる .wasm として見せるため。
	const WASM = 'harfbuzz-subset.wasm';
	const HB_READ = "await readFile(require.resolve('harfbuzzjs/dist/harfbuzz-subset.wasm'))";
	const ctx = await context({
		...oBuild,
		entryPoints	: ['./src/batch/subset_font_worker'],
		platform	: 'node',
		format		: 'cjs',
		plugins		: [{name: 'hb-wasm-sidecar', setup(b) {
			b.onLoad({filter: /subset-font[\\/]index\.js$/}, async a=> {
				const src = await Bun.file(a.path).text();
				// subset-font が更新されて該当行が変わったら、黙って壊れず、ここで落とす
				if (! src.includes(HB_READ)) throw new Error(`subset-font の wasm 読み込み行が変わりました。tools/build.ts の HB_READ を直して下さい（${a.path}）`);
				return {
					contents: src.replace(HB_READ, `await readFile(require('node:path').join(__dirname, '${WASM}'))`),
					loader: 'js',
					resolveDir: a.path.replace(/[\\/]index\.js$/, ''),
				};
			});
		}}],
	});
	if (watch) await ctx.watch(); else {
		await ctx.rebuild();
		await ctx.dispose();
	}
	// subset-font が読むのと同じ wasm を、subset-font の位置から探す（hoist の仕方に依らない）。
	// 見つからなければここで落ちる
	await Bun.write(`dist/${WASM}`, Bun.file(Bun.resolveSync(`harfbuzzjs/dist/${WASM}`, `${process.cwd()}/node_modules/subset-font`)));
}

{	// === snsys_pre ===
	const ctx = await context({
		...oBuild,
		entryPoints	: ['./src/snsys_pre', './src/snsys_pre_blues'],
		format		: 'esm',
	});
	if (watch) await ctx.watch(); else {
		await ctx.rebuild();
		await ctx.dispose();
	}
}

{	// === webview の素のスクリプト ===
	// views/*.ts を同名の views/*.js に出力する。html は
	// 【<script defer src="./folder.js">】と相対参照していて、views/ 自体が
	// webview の localResourceRoots なので、出力先を変えると html も直す必要がある。
	// bundle+iife にしているのは、グローバルスコープを汚さないため（ファイル間で
	// const vscode が衝突する）と、型定義を src/types.ts と共有するため
	const ctx = await context({
		...oBuild,
		entryPoints	: [
			'./views/folder.ts',
			'./views/tmpwiz.ts',
			'./views/toolbox.ts',
			// './views/score.ts' は CteScore（SKYNovel.score）凍結中のため対になるこちらも除外（2026-10-22）
		],
		outdir		: 'views',
		platform	: 'browser',
		format		: 'iife',
		sourcemap	: false,	// webview で配信するので付けない
	});
	if (watch) await ctx.watch(); else {
		await ctx.rebuild();
		await ctx.dispose();
	}
}

{	// === 設定画面（Preact）===
	// views/stg/setting.tsx → views/setting.js・views/setting.css。
	// 上の素のスクリプトと分けているのは、JSX の設定が要るのと、エントリを
	// 混ぜると出力先が views/stg/setting.js にずれるため
	const ctx = await context({
		...oBuild,
		entryPoints	: {setting: './views/stg/setting.tsx'},
		outdir		: 'views',
		platform	: 'browser',
		format		: 'iife',
		sourcemap	: false,	// webview で配信するので付けない
		jsx			: 'automatic',
		jsxImportSource	: 'preact',
		alias		: {react: 'preact/compat'},	// zustand が react を import する
	});
	if (watch) await ctx.watch(); else {
		await ctx.rebuild();
		await ctx.dispose();
	}
}

{	// === batch ===
	const ctx = await context({
		...oBuild,
		entryPoints	: [
			'./src/batch/cnv_mat_pic',
			'./src/batch/cnv_psd_face',
			'./src/batch/cut_round',
		],
		bundle		: false,
			// bundle: true、platform: 'node'でぜんぶバンドルできないか試したが、
			// 実行時に Error: Dynamic require of "os" is not supported
			// 【import _os from 'node:os';】をするもたぶん TreeShaking で脱落
		format		: 'esm',
	});
	if (watch) await ctx.watch(); else {
		await ctx.rebuild();
		await ctx.dispose();
	}
}

{	// === @vscode/test-cli の設定（.vscode-test.mjs）から呼ぶ準備処理 ===
	// 設定ファイルは素の JS なので、TS 側の処理をここから .mjs で提供する
	const ctx = await context({
		...oBuild,
		entryPoints	: ['./test/prep'],
		outdir		: 'test',
		outExtension: {'.js': '.mjs'},
		platform	: 'node',
		format		: 'esm',
		minify		: false,
	});
	if (watch) await ctx.watch(); else {
		await ctx.rebuild();
		await ctx.dispose();
	}
}

{	// === 統合テスト本体（VSCode の拡張機能ホスト内で走る） ===
	// @vscode/test-cli が Mocha で読み込むので cjs で出す。
	// vscode は実行時に注入されるので external
	const ctx = await context({
		...oBuild,
		entryPoints	: ['./test/int/suite', './test/int/multi'],
		outdir		: 'test/int',
		external	: ['vscode'],
		platform	: 'node',
		format		: 'cjs',
		minify		: false,	// 失敗時に読むので
	});
	if (watch) await ctx.watch(); else {
		await ctx.rebuild();
		await ctx.dispose();
	}
}

{	// === UI テスト（Playwright で VSCode を外から操作する） ===
	// ⚠️ **bun では動かない**（Playwright の Electron 起動が 45秒でタイムアウトする。
	// node なら約2.8秒で起動する）。そのため esbuild で .mjs に出して node で走らせる。
	// import.meta.dirname を使うので format は esm
	const ctx = await context({
		...oBuild,
		entryPoints	: ['./test/ui/runUI'],
		outdir		: 'test/ui',
		outExtension: {'.js': '.mjs'},
		// @nut-tree-fork/nut-js は内部でネイティブバインディングを動的 require
		// する（mac限定のFinderドラッグPoCで導入）。esbuildでバンドルすると
		// 「Dynamic require of "fs" is not supported」で実行時に落ちるため external に
		external	: ['playwright-core', '@nut-tree-fork/nut-js'],
		platform	: 'node',
		format		: 'esm',
		minify		: false,	// 失敗時に読むので
	});
	if (watch) await ctx.watch(); else {
		await ctx.rebuild();
		await ctx.dispose();
	}
}

{	// === lsp-skynovel-server ===
	const ctx = await context({
		...oBuild,
		entryPoints	: ['./server/src/LangSrv'],
		platform	: 'node',
		format		: 'cjs',	// Node.js の仕様
	});
	if (watch) await ctx.watch(); else {
		await ctx.rebuild();
		await ctx.dispose();
	}
}
