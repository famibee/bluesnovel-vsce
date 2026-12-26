import {defineConfig, globalIgnores} from 'eslint/config'
import js from '@eslint/js'
import jest from 'eslint-plugin-jest'
import {configs, parser, plugin} from 'typescript-eslint'
import globals from 'globals'
import plgImport from 'eslint-plugin-import'
import plgRedos from 'eslint-plugin-redos'

// recheck は JS 版で動かす（ダウンロードされる実行ファイルは使わない）
process.env['RECHECK_SYNC_BACKEND'] ??= 'synckit';
process.env['RECHECK_BACKEND'] ??= 'pure';

// glob 確認用
// import {glob} from 'glob'
// const paths = await glob('{server/src,src,test,views}/**/*.ts', {ignore: 'node_modules/**'});
// console.log(`fn:eslint.config.mts len:${paths.length} \n = ${paths.join('\n = ')}`);


export default defineConfig([
// ]);const a = ([	// 一時的 OFF 用
	globalIgnores([
		'eslint.config.mts',	// このファイル自身はチェックせず
		'dist/',			// ビルド生成物
		'views/lib/',		// 外部ライブラリ（bootstrap, fontawesome）
		'views/folder.js',	// ここから3つは build.ts が views/*.ts から生成する
		'views/tmpwiz.js',
		'views/toolbox.js',
		'views/score.js',
		'views/setting.js',	// build.ts が views/stg/setting.tsx から生成する
		'test/int/suite.js',	// ここから3つは build.ts が .ts から生成する
		'test/int/multi.js',
		'test/ui/runUI.mjs',	// 同上（UI テストは node で走らせる）
		'tools/blog/preview.js',	// ブログ記事の下書きを開く時だけ使う素の JS
		'test/prep.mjs',		// 同上（.vscode-test.mjs から読む準備処理）
		'test/icon-check/fa_old.min.js',	// 旧同梱の FontAwesome（照合ページが読む外部物）
	]),
	js.configs.recommended,
	configs.recommendedTypeChecked,
	configs.strictTypeChecked,		// バグも検出できる、より独自のルールを含むスーパーセット
	configs.stylisticTypeChecked, {// バグを大幅に検出したりロジックを変更したりすることなく、一貫したスタイルを適用する追加ルール。
		languageOptions: {
			parser,
			parserOptions: {
				// `.vscode-test.mjs` は tsconfig に入らない（allowJs していない .mjs）。
				// 素の projectService だと「プロジェクトに無い」で**解析されず素通り**するので、
				// 既定プロジェクト送りにして検査対象に含める
				projectService: {allowDefaultProject: ['.vscode-test.mjs']},
				// project: './tsconfig.eslint.json',	// なくてもいい？
				tsconfigRootDir: import.meta.dirname,
			},
			globals: {
				// ...globals.browser,	// Webブラウザ(Client)環境の場合
				...globals.node,	// Node.js(Server)環境の場合
				...jest.environments.globals.globals,
				NodeJS : true,
			},
		},
		// ignores: ['eslint.config.mts'],	// このファイル自身はチェックせず
			// 上の globalIgnores があればいらないみたい
		settings: {
			jest: {version: 'latest'},
		},
		plugins: {
			js,
			jest,
			'@typescript-eslint': plugin,
		},
		extends: [],
	},
	jest.configs['flat/recommended'],
	plgImport.flatConfigs.recommended,
	plgImport.flatConfigs.typescript,
	{
		rules: {
			// 未使用変数チェックの回避 _
			'no-unused-vars': 'off',	// VSC がやるので
			'no-unused-private-class-members': 'off',
			'@typescript-eslint/no-unused-vars': 'off',
			'no-extra-semi': 'warn',	// セミコロン ; の重複
			'quotes': ['warn', 'single'],
			// awaitを忘れないように
			'@typescript-eslint/no-floating-promises': ['error', {
				ignoreIIFE: true,	// IIFEでは怒られないように
			}],
			// async/awaitを使うべきではない書き方を怒ってくれる
			'@typescript-eslint/no-misused-promises': 'error',

			'@typescript-eslint/consistent-type-definitions': ['error', 'type'],
			'@typescript-eslint/consistent-indexed-object-style': ['error', 'index-signature'],
			// 'no-empty-function': 'off',
			// '@typescript-eslint/no-empty-function': 'off',
			'@typescript-eslint/no-confusing-void-expression': 'off',
			// vscode API の Disposable などは class 宣言だが、{dispose} のような
			// 同じ形のオブジェクトを渡すのが通例なので、形の一致で良しとする
			'@typescript-eslint/no-unsafe-class-instance-assignment': 'off',
			// 'no-throw-literal': 'error',
			'no-throw-literal': 'off',	// できれば有効にした方がいい
			'@typescript-eslint/only-throw-error': 'off',
			'@typescript-eslint/consistent-type-assertions': ['error', {
				arrayLiteralTypeAssertions: 'allow',
				assertionStyle: 'angle-bracket',
				objectLiteralTypeAssertions: 'allow',
			}],

			'import/no-unresolved': 'off',

			// ESLintのエラールール。日本語ざっくり解説[可能性があるエラー編] https://qiita.com/M-ISO/items/f9097a75b362206c2a99
			'no-control-regex': 'error',
			'no-extra-parens': 'warn',
			'no-regex-spaces': 'error',

			// ESLintのエラールール。日本語ざっくり解説[ES6編] https://qiita.com/M-ISO/items/f0c2f0e669db32cf4efb
			'object-shorthand': 'error',

			// ESLintのエラールール。日本語ざっくり解説[スタイル編] https://qiita.com/M-ISO/items/113ddd448bdc496af783
			// brace-style
			// no-nested-ternary
			'no-trailing-spaces': 'error',
			'no-unneeded-ternary': 'error',
			// one-var
			'operator-assignment': 'error',
			'semi-spacing': ['error', {before: false, after: true}],
			'space-before-function-paren': ['error', {
				anonymous: 'never',
				named: 'never',
				asyncArrow: 'always'
			}],
			'space-unary-ops': ['error', {
				overrides: {'!': true, '~': true},
			}],
			// spaced-comment

			// ESLintのエラールール。日本語ざっくり解説[ベストプラクティス編] https://qiita.com/M-ISO/items/4cd183e2496c2937a53e
			// curly: ['error', 'multi-or-nest'],
			'eqeqeq': 'error',
			'no-alert': 'error',
			'no-else-return': 'error',
			'no-eval': 'error',
			'no-extend-native': 'error',
			'no-invalid-this': 'error',
			'no-labels': 'error',
			'no-loop-func': 'error',
			'no-multi-str': 'error',
			'no-new-wrappers': 'error',
			'no-param-reassign': 'error',
			'no-process-env': 'error',
			'no-return-assign': 'error',
			'no-script-url': 'error',
			'no-unused-expressions': 'error',
			'no-useless-call': 'error',
			'no-useless-concat': 'error',
		},
	},
	{
		name: 'ほぼすべての ts',
		files: ['{server/src,src,test,views}/**/*.ts'],
	},
	{
		name: '統合テスト（@vscode/test-cli ＋ Mocha）',
		files: ['test/int/suite.ts', 'test/int/multi.ts'],
		rules: {
			// eslint-plugin-jest が Mocha の it() も「テスト」と見なすが、
			// このスイートには**assert しないケースが意図的にある**。
			// 【調査】…系は「VSCode の仕様を記録する」のが目的で、
			// 落とすと VSCode の版が変わるたびにテストが赤くなってしまう
			'jest/expect-expect': 'off',
		},
	},
	{
		name: '設定画面（Preact。ブラウザ環境）',
		files: ['views/stg/*.{ts,tsx}'],
		languageOptions: {
			globals: {...globals.browser},
		},
	},
	{
		name: 'webview のスクリプト（ブラウザ環境）',
		files: ['views/*.ts'],
		languageOptions: {
			globals: {...globals.browser},
		},
		rules: {
			// ループ内で張るイベントハンドラが、外側の可変変数（aTr, lenTr,
			// skipDummyChkEv など）の最新値を意図的に参照するため
			'no-loop-func': 'off',
		},
	},
	{	// tools の素の JS は型を持たず tsconfig にも入らないので、型を使う検査はしない
		files: ['tools/**/*.mjs'],
		...configs.disableTypeChecked,
	},
	{
		name: 'ReDoS（指数関数的に遅くなる正規表現）',
		files: ['{server/src,src,test,views,tools}/**/*.{ts,tsx,mjs}'],
		plugins: {redos: plgRedos},
		rules: {
			// 2乗どまりは許す。リテラルと、文字列定数の new RegExp() だけが対象で、
			//	文字列を組み立てる正規表現（Grammar の字句解析など）は見ない
			// 解析に数秒かかるので、普段の bun run lint では切っている（lint:eslint だけで動く）
			'redos/no-vulnerable': ['error', {permittableComplexities: ['polynomial'], cache: true}],
		},
	},
]);
