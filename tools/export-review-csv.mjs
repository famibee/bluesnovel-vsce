// 母語話者に確認してもらうための対訳表（CSV）を、言語ごとに docs/translation-review/<言語>.csv へ書き出す。
// 拡張機能の2種類の翻訳を、1つの表にまとめる:
//   (1) package.nls.<言語>.json … コマンド名・設定の説明・ビュー名・ウォークスルーなど（package.json の %キー%）
//   (2) l10n/bundle.l10n.<言語>.json … 実行時のメッセージ・画面（webview）・言語サーバーの診断など（英語の原文がキー）
// 使い方: bun run review:csv（訳を直したら、もう一度実行して表を作り直す。表は手で直さない）
// 列: 種別 / キー / 使われる場面 / 日本語（原文） / English（参考） / 現在の訳 / 修正案（空欄） / コメント（空欄）
// 基準の言語は日本語（作者が最初に書いた言語）。日本語の表は出さない。
// 修正案は、直したい行だけ書いてもらう。{0}・{1}・$ のような、値が入る場所は、消さずにそのまま残す。
import {readFileSync, readdirSync, mkdirSync, writeFileSync, statSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const outDir = join(root, 'docs', 'translation-review');

// 対象の言語。[コード（ファイル名の接尾辞）, 表の見出しに入れる言語名]
const LANGS = [['zh-cn', '简体中文'], ['zh-tw', '繁體中文'], ['es', 'Español'], ['ko', '한국어'], ['fr', 'Français'], ['pt-br', 'Português (Brasil)'], ['hi', 'हिन्दी'], ['ar', 'العربية']];

const readJson = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));

// ---- (1) package.nls ------------------------------------------------------
const NLS_SCENES = {
	cmd: 'コマンド名（コマンドパレット・メニュー・ボタン）',
	walkthrough: 'ウォークスルー「BlueSNovel をはじめる」の文（見出し・説明・ボタン）',
	welcome: 'サイドバーが空のときの案内文（[…](command:…) はボタン）',
	dbg: 'デバッグ設定の項目名（launch.json の説明）',
	view: 'サイドバーのビュー（区画）の見出し',
	config: '設定画面（設定）の項目の説明',
	extension: '拡張機能の説明文（拡張機能の一覧に出る）',
	skynovel: 'コマンド名',
};
const nlsScene = (key) => NLS_SCENES[key.split('.')[0]] || 'package.json の表示文字';
const nlsFile = (code) => `package.nls.${code}.json`;
const nlsEn = readJson('package.nls.json');
const nlsJa = readJson(nlsFile('ja'));

// ---- (2) l10n バンドル ------------------------------------------------------
// キー（英語の原文）が、どのソースで使われているかを拾い、使われる場面の手がかりにする
const walk = (dir, exts, out = []) => {
	for (const n of readdirSync(join(root, dir))) {
		const rel = `${dir}/${n}`;
		if (statSync(join(root, rel)).isDirectory()) {
			if (['node_modules', 'dist', 'lib', 'test', '@types', 'vue', 'store'].includes(n)) continue;
			walk(rel, exts, out);
		}
		else if (exts.some((e) => n.endsWith(e))) out.push(rel);
	}
	return out;
};
const unq = (s) => JSON.parse('"' + s.replace(/"/g, '\\"').replace(/\\'/g, "'") + '"');
const RE_L10N = /(?<![\w.])(?:l10n\.)?tr?\(\s*'((?:[^'\\]|\\.)*)'/g;	// l10n.t('…') / t('…') / tr('…')
const RE_HTM = /\{\{\{?(.+?)\}?\}\}/g;	// {{…}}（webview の html）
const key2files = new Map();
const addUse = (key, file) => {
	const set = key2files.get(key) ?? new Set();
	set.add(file);
	key2files.set(key, set);
};
for (const f of [...walk('src', ['.ts']), ...walk('server/src', ['.ts']), ...walk('views', ['.ts', '.tsx'])]) {
	const s = readFileSync(join(root, f), 'utf8');
	for (const m of s.matchAll(RE_L10N)) addUse(unq(m[1]), f);
}
for (const f of walk('views', ['.htm'])) {
	const s = readFileSync(join(root, f), 'utf8');
	for (const m of s.matchAll(RE_HTM)) addUse(m[1].replaceAll('{', '').replaceAll('}', ''), f);
}
// 動的に引くキー（src/CmnLib.ts の hDiagL2s。Config.ts・Project.ts が l10n.t(mes) で引く）
for (const m of readFileSync(join(root, 'src/CmnLib.ts'), 'utf8').matchAll(/mes\t: '((?:[^'\\]|\\.)*)'/g)) addUse(unq(m[1]), 'src/CmnLib.ts');

const FILE_SCENES = [
	[/^server\/src\//, '入力中のシナリオ（.sn）に出る診断（波線）・ホバー・補完・リンクの説明'],
	[/^views\/stg\//, '設定画面（プロジェクト設定。タブ・ラベル・入力欄・検証メッセージ）'],
	[/^views\/tmpwiz/, 'テンプレート選択画面（「テンプレートから始める」）'],
	[/^views\/envinfo/, '開発環境の準備の手引き'],
	[/^views\/folder/, 'ファイル一覧（フォルダビュー）'],
	[/^src\/batch\//, '画像・音声・フォントの最適化、setting.sn の更新などの進捗・失敗通知'],
	[/^src\/Debug/, 'デバッガ（デバッグ中の変数名・メッセージ）'],
	[/^src\/(ActivityBar|PrjTreeItem|TreeDPDoc|WPFolder)/, 'サイドバーのツリー（項目名・説明）'],
	[/^src\/(Config|CmnLib)/, 'プロジェクトの診断（ファイル名・文字コードの警告）'],
	[/^src\//, '通知・進捗・ダイアログなどの実行時メッセージ'],
	[/^views\//, '画面（webview）の文字'],
];
const l10nScene = (key) => {
	const files = [...(key2files.get(key) ?? [])];
	const f = files[0];
	if (! f) return '（現在のソースでは使われていない可能性あり）';
	const scene = FILE_SCENES.find(([re]) => re.test(f))?.[1] ?? '実行時メッセージ';
	return `${scene}（${files.join(', ')}）`;
};
const l10nJa = readJson('l10n/bundle.l10n.ja.json');
// 動的に引くキー（src/airnovel/Analyze.ts の規則の一覧。tr(rule) で引く）
for (const m of readFileSync(join(root, 'src/airnovel/Analyze.ts'), 'utf8').matchAll(/'((?:[^'\\\n]|\\.)*)'/g)) if (Object.hasOwn(l10nJa, m[1])) addUse(m[1], 'src/airnovel/Analyze.ts');

// ---- 書き出し -------------------------------------------------------------
const esc = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
const head = (name) => ['種別', 'キー', '使われる場面', '日本語（原文）', 'English（参考）', `現在の訳（${name}。AI の下書きで、母語話者の確認はまだ）`, '修正案（直す行だけ）', 'コメント'];

mkdirSync(outDir, {recursive: true});
const counts = [];
for (const [code, name] of LANGS) {
	const nls = readJson(nlsFile(code));
	const l10n = readJson(`l10n/bundle.l10n.${code}.json`);
	const rows = [];
	for (const key of Object.keys(nlsEn).filter((k) => ! k.endsWith('.image'))) rows.push(['package.nls', key, nlsScene(key), nlsJa[key], nlsEn[key], nls[key] ?? '（訳なし。英語を表示）', '', '']);
	for (const key of Object.keys(l10nJa)) rows.push(['l10n', key, l10nScene(key), l10nJa[key], key, l10n[key] ?? '（訳なし。英語を表示）', '', '']);
	const csv = '\uFEFF' + [head(name), ...rows].map((r) => r.map(esc).join(',')).join('\r\n') + '\r\n';
	writeFileSync(join(outDir, `${code}.csv`), csv);
	counts.push(`${code}: ${rows.length} 行`);
}
console.log(`${LANGS.length} 言語の対訳表を ${outDir} に書いた（package.nls ${Object.keys(nlsEn).filter((k) => ! k.endsWith('.image')).length} 件、l10n ${Object.keys(l10nJa).length} 件。${counts.join(' / ')}）`);
