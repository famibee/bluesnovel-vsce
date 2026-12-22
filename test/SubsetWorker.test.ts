import {describe, expect, test, afterAll, mock} from 'bun:test';
import {existsSync, mkdtempSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

// SubsetWorker が使う vscode は l10n だけ。拡張機能ホストの外には無いので差し替える
void mock.module('vscode', ()=> ({l10n: {t: (s: string)=> s}}));
const {SubsetWorker, maskPaths} = await import('../src/batch/SubsetWorker');

// フォント最適化 worker の呼び出し側のテスト。dist/subset_font_worker.js が要る（bun run build 後）。
// 実フォントは環境依存なので、無ければ変換の成功系は飛ばす（エラー系・キャンセル系は動く）
const FP_WORKER = join(import.meta.dir, '../dist/subset_font_worker.js');
const FP_FONT = [
	'/Library/Fonts/KozGoPro-Regular.otf',
	'C:/Windows/Fonts/yumin.ttf',
	'C:/Windows/Fonts/YuGothR.ttc',
].find(fp=> existsSync(fp) && ! fp.endsWith('.ttc')) ?? '';
const dir = mkdtempSync(join(tmpdir(), 'subset_'));
afterAll(()=> rmSync(dir, {recursive: true, force: true}));

describe('maskPaths', ()=> {
	const aMat = [
		{mask_path: '::PATH_PRJ_FONTS::', fp: 'c:/Users/a (b)/ws/src/font'},
		{mask_path: '::PATH_WS::', fp: 'c:/Users/a (b)/ws'},
	];
	test('Windows の例外メッセージ（\\ 区切り・ドライブ文字の大小違い）も伏せる', ()=> {
		expect(maskPaths("EPERM: open 'C:\\Users\\a (b)\\ws\\doc\\x.woff2'", aMat, true))
		.toBe("EPERM: open '::PATH_WS::\\doc\\x.woff2'");
	});
	test('先に並べた、より深いパスを優先する', ()=> {
		expect(maskPaths('c:/Users/a (b)/ws/src/font/a.ttf', aMat, false)).toBe('::PATH_PRJ_FONTS::/a.ttf');
	});
});

describe.skipIf(! existsSync(FP_WORKER))('SubsetWorker', ()=> {
	test('存在しない入力は err に入り、reject しない', async ()=> {
		const sw = new SubsetWorker(FP_WORKER);
		try {
			const r = await sw.run({inp: join(dir, 'none.otf'), out: join(dir, 'o.woff2'), txt: 'あ'});
			expect(r.err).toContain('ENOENT');
		}
		finally {sw.term()}
	});

	test('フォントでないファイルは err に入る', async ()=> {
		const fp = join(dir, 'bad.otf');
		writeFileSync(fp, 'not a font');
		const sw = new SubsetWorker(FP_WORKER);
		try {
			const r = await sw.run({inp: fp, out: join(dir, 'o2.woff2'), txt: 'あ'});
			expect(r.err).not.toBe('');
		}
		finally {sw.term()}
	});

	test.skipIf(! FP_FONT)('変換でき、フォントに無い文字を返す（絵文字・異体字セレクタ）', async ()=> {
		const out = join(dir, 'ok.woff2');
		const sw = new SubsetWorker(FP_WORKER);
		try {
			const r = await sw.run({inp: FP_FONT, out, txt: 'あいう\n😀\u{E0100}'});
			expect(r.err).toBe('');
			expect(statSync(out).size).toBeGreaterThan(1000);
			expect(r.aMiss).toContain(0x1F600);
			expect(r.aMiss).toContain(0xE0100);
			expect(r.aMiss).not.toContain(0x3042);	// あ
			expect(r.aMiss).not.toContain(0x0A);	// 改行は文字として数えない
		}
		finally {sw.term()}
	}, 60_000);

	test.skipIf(! FP_FONT)('処理中のキャンセルで reject し、その後 run() すれば作り直される', async ()=> {
		const sw = new SubsetWorker(FP_WORKER);
		try {
			const aListener: (()=> void)[] = [];
			const token = {isCancellationRequested: false, onCancellationRequested: (fn: ()=> void)=> {
				aListener.push(fn);
				return {dispose: ()=> {aListener.splice(aListener.indexOf(fn), 1)}};
			}};
			const p = sw.run({inp: FP_FONT, out: join(dir, 'c.woff2'), txt: 'あいう'}, token);
			setTimeout(()=> {for (const fn of [...aListener]) fn()}, 50);
			await expect(p).rejects.toThrow('Operation cancelled');
			expect(aListener.length).toBe(0);	// 監視は解かれている

			const r = await sw.run({inp: FP_FONT, out: join(dir, 'c2.woff2'), txt: 'あ'});
			expect(r.err).toBe('');
		}
		finally {sw.term()}
	}, 60_000);

	test('始める前にキャンセル済みなら、worker を起こさず reject する', async ()=> {
		const sw = new SubsetWorker(FP_WORKER);
		const token = {isCancellationRequested: true, onCancellationRequested: ()=> ({dispose: ()=> { /* empty */ }})};
		await expect(sw.run({inp: join(dir, 'none.otf'), out: join(dir, 'o4.woff2'), txt: 'あ'}, token)).rejects.toThrow('Operation cancelled');
	});

	test('終わった処理の監視は解かれる', async ()=> {
		const sw = new SubsetWorker(FP_WORKER);
		let n = 0;
		const token = {isCancellationRequested: false, onCancellationRequested: ()=> {++n; return {dispose: ()=> {--n}}}};
		try {
			await sw.run({inp: join(dir, 'none.otf'), out: join(dir, 'o5.woff2'), txt: 'あ'}, token);
			expect(n).toBe(0);
		}
		finally {sw.term()}
	});

	test('term() で待ち中の処理が失敗する', async ()=> {
		const sw = new SubsetWorker(FP_WORKER);
		const p = sw.run({inp: join(dir, 'none.otf'), out: join(dir, 'o3.woff2'), txt: 'あ'});
		sw.term();
		await expect(p).rejects.toThrow();
	});
});
