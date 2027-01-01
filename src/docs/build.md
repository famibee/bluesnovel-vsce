# ビルド・パッケージング設計

拡張機能自身のビルド方式・配布経路・パス表現に関する設計判断と経緯。TODO.md から分離（2026-08-26）。

⚠️ **決着・凍結した判断は対応コードのコメントへ移す**（重複を避けるため）。
ここに残すのは①対応コードが無い判断、②未着手・低優先度の宿題、③今後の
再検討を避けるための実測値・調査記録。

---

## 2. 残りのリスク箇所

- **ファイル暗号化** — [src/Encryptor.ts](../Encryptor.ts) / [src/EncryptorTransform.ts](../EncryptorTransform.ts)。単体では無害だが、リモート取得やシェル実行と合わせるとランサム系ヒューリスティクスに触れうる。README で用途（作品データの保護）は明示済み（v4.31.1）。これ以上の対処は不要と判断
- C（テンプレート取得元 URL の明示）と D（PowerShell のシェル経由実行）は v4.31.1 で対処済み


---

## 3. ビルド周りの宿題

- **`dist/extension.js` が単一バンドル（約1.39MB）になった** — webpack を外した代償でコード分割が無くなった（従来 82KB ＋ 遅延チャンク）。Node での require 実測は約63ms。動的 import 先の「実行」は esbuild でも遅延されるので、増えているのはパース時間だけ

- **ESM ＋ `splitting: true` は「できる」が、今は見送り**（2026/07 調査・実測済み）
	- VSCode は **1.100（2025/04）から ESM 拡張機能を読める**。リリースノートに
	「The NodeJS extension host now supports extensions that use JavaScript-modules
	(ESM). All it needs is the `"type": "module"` entry in your extension's
	`package.json` file.」とある。本拡張の `engines.vscode` はこれより十分新しいので
	条件は満たしている（web worker 拡張ホストは今も非対応）
	- 実測：format esm ＋ splitting でビルドすると
	**eager 86KB ＋ WorkSpaces 1.50MB ＋ ToolBox 5.9KB ＋ TreeDPDoc 2.7KB** に分かれる
	- **効果が薄いので見送り**。WorkSpaces は ActivityBar のコンストラクタが即座に
	動的 import するため、結局すぐ 1.5MB をパースする。縮むのは
	「activate() が返るまで」の計測値だけで、体感には効かない
	- 移行するなら `"type": "module"` が **dist/LangSrv.js（LSP、別プロセスで
	node が直接読む CJS）と `src/batch/*.js`（利用者プロジェクトへ配る）も
	ESM 扱いにしてしまう** ので、拡張子を `.cjs` / `.mjs` に整理するのが先。
	公式の bundling ドキュメントも今なお `format: 'cjs'` しか書いていない


---

## 3.9. Open VSX 公開【見送り決定・2026/07】

**結論：出さない。GitHub Releases のみ。使いたい人は自己責任で DL。**

見送りの決め手は2つ。

1. **`package.json` の `engines`（vscode / node）を満たすフォークがほぼ無い。**
Cursor / Windsurf / Gitpod / Theia は本家より数ヶ月遅れるのが普通で、
そもそもインストールできない。VSCodium は追随するのでほぼ唯一の対象
2. **公開すれば「動くはず」という含意が生まれる。** 検証していない
VSCodium / Theia 等からの不具合報告を引き受けることになり、割に合わない

再申請が通らなかった場合に限り再検討する。以下は調査済みの内容（再開時の資料）。

- **期待していた「自動更新」は本家 VSCode では得られない**（2026/07 調査）
	- vsix で入れた拡張機能は自動更新の対象外（公式ドキュメント）
	- 本家のギャラリーは Marketplace 固定。Open VSX wiki の `product.json`
	`extensionsGallery` 書き換えは**フォーク向け**の案内で、本家への推奨ではない
	- 自動更新が効くのは **VSCodium / Cursor / Windsurf / Gitpod / Theia** など、
	ギャラリーが最初から Open VSX のエディタの利用者だけ
- **再開するとしたら理由はこの2つだけ**（配布の仕組みとしての利得は小さい）
	1. 再申請が通らなかった場合の保険（実在するレジストリの channel）
	2. Publisher Agreement 署名 ＋ namespace verified という信用の担保
- **再開時の前提**
	- Eclipse Foundation の Publisher Agreement 署名（ECA とは別物。
	GitHub 連携は済み → open-vsx.org のプロフィールから）
	- **namespace `famibee` の作成と ownership claim。** claim しないと
	未検証の警告バッジが付く
	- アクセストークンは環境ごとに別発行（発行時の一度しか表示されない）
	- Microsoft の Publisher Agreement 13(d) が他レジストリへの公開を許容（[TODO.md](TODO.md)「VS Marketplace 対応」参照）
- **自動化の方針**
	- ⛔ **`bun run release_chk` の末尾に公開を足さない。** `publish` という名前を
	避けたのは誤操作で公開しないためで、それを台無しにする。さらに悪いことに
	「チェックのつもりで走らせたら公開された」が起きうる
	- ⛔ **GitHub Actions は §5「PAT を CI に置かない」と衝突する。**
	採るなら方針変更として意識的に決めること
	- ✅ ローカルの独立スクリプトを推奨：`npx ovsx publish <vsix> -p "$OVSX_TOKEN"`
	（`ovsx` は dependencies に入れず npx 実行。ncu と同じ理由）
	- `ovsx publish` は**既存の vsix をそのまま上げられる**ので再ビルド不要。
	GitHub Releases と Open VSX に**同一バイト・同一 SHA256** の vsix が並ぶ


---

## 3.10. パス表現の整理【Stage 1 決着・実装済み・2026-09-13】

✅ **`FULL_PATH` をブランド型化し、`URI`/`vscode-uri` を境界で使う形に統一した。**
旧4型のうち `FULL_SCH_PATH`（URI文字列）は**拡張機能側では全廃**、
`FULL_PATH` は `string & {readonly __brand: 'FULL_PATH'}` に変更。
手書き変換5本（`fullSchPath2fp` / `fp2fullSchPath` / `uri2path` / `vsc2fp` / `fp2osp`）は
`uri2path` / `vsc2fp` / `fp2osp` を完全削除、`fullSchPath2fp` / `fp2fullSchPath` も
LSP側の書き換え完了に伴い実質不要になった（`CmnShare.ts` に定義だけ残存）。

**核となる設計**（[src/CmnShare.ts](../CmnShare.ts)）：
```ts
export type FULL_PATH = string & {readonly __brand: 'FULL_PATH'};

export const normFp = is_win
	? (fsPath: string): FULL_PATH=> fsPath.replaceAll('\\', '/') as FULL_PATH
	: (fsPath: string): FULL_PATH=> fsPath as FULL_PATH;

export function isUnderPath(fp: FULL_PATH, dir: FULL_PATH): boolean { … }
```
`FULL_PATH` の代表表現は**ドライブ付き・`/` 区切り**（win: `c:/Users/x/ws`）。
入口は必ず `.fsPath`（`.path` ではない。`fsPath` はドライブ文字を小文字に統一するため
大小比較の揺れが出ない）。LSP側は `vscode-uri` の `URI.parse(uri).fsPath` を
同じ `normFp()` に通すことで、拡張機能側と完全に同じ表現になる
（[server/src/LspWs.ts](../../server/src/LspWs.ts) の `uri2fp()`）。

**解消した実害・不具合**：
- ✅ **Windows で D ドライブのプロジェクトが扱えない** → 代表表現がドライブ付きになり解消
- ✅ **フォルダ名に空白があるとサムネイルが作れない**（`%20` 未復元） →
  `uri2path` 廃止・`Uri.fsPath` 直用で解消
- ✅ **§3.6 不具合2（`mLspWs` の delete 漏れでLSPが解放されない）** →
  set/delete 双方を `uri2fp()` に統一し、`destroy()` 呼び出しも追加
- ✅ **新規発見・Windowsで `mLspWs.get()` が常に外れるバグ**
  （`fullSchPath2fp(uriWs.path)` が `uriWs.path` に `file://` が付かないため
  正規表現が一致せずドライブが残る一方、サーバー側キーはドライブなしで生成される
  不一致）→ 拡張・LSP双方を `normFp` ベースに統一して解消
- ✅ **Windowsでホバーが外れるバグ**（`docs.get()` のキーが `fp2fullSchPath` 手書き生成で
  実際のクライアントURI文字列と不一致）→ `vscode-uri` の `URI.file().toString()` に統一
- ✅ **`#sendDiag` がmacではスキームなしでURIを送っていた** → 同上で解消
- ✅ **§3.6 不具合6（区切りを見ない前方一致）** → `longestUnderPath()`
  導入で最長一致化まで込みで決着（2026-09-13。詳細は multiroot.md）
- ✅ **新規発見・`Debugger.ts` の `#hcurPrj2Dbg` 鍵生成不一致**（set は
  `uri.path`、get（`send2SN`）は `uri.fsPath` で、Windowsでは書式が食い違い
  `send2SN` が常に外れる恐れ。delete は `'/doc/prj/'` サフィックス漏れで
  `end()` を呼んでもエントリが消えず、切断済みインスタンスが残っていた）→
  set/get/delete を `#key(normFp(...))` の一本の経路に統一して解消
  （2026-09-13）。合わせて呼び出し元のない死コード `noticeChgDoc()` を削除

**ブランド型は前倒しで採用**（作者判断・2026-09-13）。当初 Stage 2 として
「急がない」としていたが、生 string が紛れ込んでも型検査に掛からないという
最大リスクをコンパイラに肩代わりさせるため、`FULL_PATH` のみ先に導入した。
`WORKSPACE_PATH` / `PROJECT_PATH` は string のまま（Stage 2 のまま据え置き）。

### 未着手・今後の宿題

- **`ws-file://` 独自スキームの完全廃止**。LSP側は通常の `file:` URI を返すよう
  変更済みだが、拡張側 `WorkSpaces.ts` の `openURL()` の `case 'ws-file'` は
  死コードとして残っている

### Windows実機確認が必要な項目（mac側テストでは検証できない）

C: 以外のドライブは、`subst` の仮想ドライブと VHD（V:）で確認済み（2026-12-07、Win。空白入りパス、`test:int`・`test:ui`、ホバー、デバッガ）。
**未実施**：C: 以外のドライブでの、ビルド・パッケージ化・暗号化・アプリ版（VHD の node_modules は C: への junction だった）。手順は [testing.md](testing.md)。
アプリ版のデバッガの確認記録は [features.md](features.md)。
**注意**：VSCode の設定で `terminal.integrated.defaultProfile.windows` を「Windows PowerShell」にするだけでは、
機種によりタスクは pwsh（7 系）で走る。5.1 にするには `terminal.integrated.profiles.windows` に
`powershell.exe` を定義して指定する（拡張機能は `env.shell` で区切りを判定するので、どちらでも動く）。


## 3.11. `bun build`（Bun.build）で esbuild を置き換える案【見送り決定・2026-12-19】

`tools/build.ts` の製品側 5 構成（メイン・snsys・views の素のスクリプト・設定画面・LSP）を、
同じ設定の `Bun.build` に置き換えて試した（bun 1.5.0）。**ビルドは通り、統合テストも通ったが、見送る。**

**見送る理由：Bun は依存パッケージの `__dirname` / `__filename` を、ビルドした機の絶対パスに置換して埋め込む。**
esbuild は実行時の値のままなので、この問題は出ない。

- `dist/extension.js` に `var __dirname="<開発機のホームの絶対パス>…"`、`dist/LangSrv.js` に `var __filename="…"` が入る。
  公開する vsix に開発機のユーザー名を含むパスが混入する。ビルド出力が絶対パスに依存するので、再現性も落ちる
  （Win 実機では `C:\\Users\\…` が入り、サイズが mac と 5B・8B 違った）。
- **LSP の判定が狂う**。`isCaseSensitive`（vscode-languageserver 側）が `__filename` の大文字版・小文字版の存在で
  ファイルシステムの大文字小文字の区別を判定している。利用者の機では開発機のパスが存在しないので、
  大文字小文字を区別しない macOS でも「区別する」と誤判定する（esbuild なら `dist/LangSrv.js` 自身が存在して正しく判定する）。
- `extension.js` 側にも `join(__dirname, "presets")` が 1 箇所ある（fluent-ffmpeg の presets とみられる）。
  `.preset()` を使うときだけ効く。esbuild でも presets は同梱されないので影響は小さい。
- **統合テストでは検出できない**。テストを走らせる機にはその絶対パスが実在するため、通ってしまう。
  利用者の機でだけ起きる種類の不具合。

**測定の記録**（mac。2026-12-19、esbuild 0.28 と bun 1.5.0）：

| 構成 | esbuild | Bun.build | 出力サイズ（JS） |
|---|---|---|---|
| メイン | 504ms | 63ms | 1,320,222B → 1,331,857B |
| snsys・views 3本 | 17ms・4ms | 4ms・2ms | ほぼ同じ |
| 設定画面（Preact） | 16ms | 7ms | 65,084B → 62,598B（alias の工夫が要る。下記） |
| LSP | 36ms | 16ms | 485,989B → 406,682B（約16%小さい。統合テストは通った） |

速度は 2〜8 倍だが、esbuild も合計 1 秒未満で、得るのは秒単位の短縮だけ。

**移行するなら要る作業**（再検討するときの手がかり）：

- `__dirname` / `__filename` の置換を止める方法を探す（`define` で潰せるか、プラグインで差し替えるか）。**これが解決しない限り移行しない。**
- 設定画面は `alias`（`react` → `preact/compat`）に当たる指定が `Bun.build` に無い。`onResolve` のプラグインで解決する（試作では成功）。
- `outExtension`（`.mjs`）は `naming` で置き換える。`bundle: false` の batch 構成の扱いを決める。
- `context().watch()` に当たる機能が無い。`bun --watch` でスクリプトごと再実行する形になる。
- 試作は Win 実機でも 5 構成とも成功した（alias プラグインの `Bun.resolveSync` も動く）。

## 3.12. `bun lint` の採用と、`eslint.config.mts` 廃止の凍結【2026-12-19・凍結 2026-12-24】

bun v1.5 の組み込みリンター `bun lint` を、既存の `eslint.config.mts` をそのまま読ませる形で採用した。
**`lint` スクリプトは `bun lint --no-script --type-aware …`、従来の ESLint は `lint:eslint` に残してある。**
（package.json に `lint` スクリプトがあると `bun lint` はそれを実行してしまうので `--no-script` が要る）

**測定の記録**（2026-12-19、bun 1.5.0。対象は `src server/src test views tools .vscode-test.mjs`）：

| | ESLint | `bun lint` |
|---|---|---|
| 現状のコード | 指摘なし | 指摘なし（75 ファイル） |
| 所要時間 | mac 約15秒・Win 約11秒 | mac 約0.7秒・Win 約0.55秒 |

- 違反を仕込んだ一時ファイルで検出力を比べた。ESLint 9 件（エラー8・警告1）のうち、bun lint は 8 件を
  **同じルール名・同じ行桁**で出した。出ないのは整形系の `quotes` だけ。mac・Win で結果は同じ（CRLF・パス区切りの差なし）。
- `--doctor`：ネイティブ 182 ルール・JavaScript 実行 19（`eslint-plugin-jest`）・動かない 7（整形系）。
  設定ファイルが import する `@eslint/js` `eslint` `eslint-plugin-import` `globals` `typescript-eslint` `typescript` は
  「まだ要る」と出る。**この形では依存は減らない**（速度だけが得）。
- Win では `.vscode-test/` に mac 版 VSCode が同期されている。引数なしの `bun lint` / `--doctor` はそこの
  `eslint.config.mjs` まで拾って約1060ファイルを数えるので、**対象のパスを必ず明示する**。

**設定を捨てて `bunfig.toml` の `[lint]` へ移す案（依存を外せる）**：
`bun lint --print-config` で ESLint の解決済みルール 224 件を取り出し、機械変換して試作した（コピー上）。
動くが、次の点で見送り、**凍結**した（2026-12-24。bun の安定版の最新は試作時と同じ 1.5.0 だった）。

- 整形系 7 ルール（`quotes` ほか）と `@typescript-eslint/no-unsafe-class-instance-assignment`（元は off）が使えず、設定に書くとエラーになる
- VSCode の ESLint 拡張は `eslint.config.mts` を読む。捨てるとエディタの指摘が消える（`bun lint` に言語サーバーが無い）
- ファイル別の例外（`views/*.ts` の `no-loop-func` off）が移っていない
- bun 側だけ `import/no-named-as-default(-member)` が 5 件、未使用 `eslint-disable`（`no-irregular-whitespace`）が 2 件の警告になる

**`eslint-plugin-jest` は外した**（2026-12-24）。`test/*.test.ts` は `bun:test` から `it` を import するので何も検出せず、
効いていたのは Mocha の `test/int/*` だけだった（そこの `it.only` は指摘されなくなった）。

なお型検査（`bun check`）は採用済みで、約0.2秒。TypeScript 7.1 相当で検査するため、package.json の
`typescript`（6.0.3 に固定）とは別物。ビルドの置き換え案は §3.11。

**typescript-eslint 8.79.0 で `bun lint` 側だけ 3 ルールを切った**（2027-01-01、bun 1.5.0。`lint:eslint` では有効）。
`no-unnecessary-type-annotations` は `services.getTypeFromTypeNode` が無くてクラッシュし、
`no-unsafe-never`・`restrict-comparison-operands` は型情報が足りず実行されないため終了コード 2 になる。
この 3 ルールを補うため、`release_chk` で `lint:eslint` も実行する。
bun を更新したら `--rule … off` を外して試し直し、通れば `release_chk` の ESLint の節は削除してよい。

### 本家（skynovel_esm）・分家（bluesnovel）への展開【2026-12-19】

両エンジンも同じ構成（Vite 8 のライブラリビルド＋`tsc -p tsconfig.dts.json` で `.d.ts`、テストは `bun test`）。
`chk:types`（`bun check --incremental false`）と `lint`（`bun lint --no-script --type-aware --allow-unsupported`）を追加し、
従来の ESLint は `lint:eslint` に残した。

- **型検査**：`bun check` は tsc と同じ結果（本家 97 ファイル・分家 140 ファイル＋ e2e 121 ファイルでエラーなし）で、約0.2秒（tsc は約1〜1.4秒）。
  **`--incremental false` が要る**。tsconfig が `incremental: true` なので、付けないと `dist/tsconfig.bun-check.tsbuildinfo` ができる
  （`dist/` は npm に載る）。`@typescript/native` は `.d.ts` の出力（tsc）で使うので残る。
- **lint**：ESLint（本家19秒・分家27秒）が約1.2秒。本家は ESLint 10 件のうち 9 件を出す（`no-unsafe-class-instance-assignment` は
  型情報が要る JavaScript 実行のルールで動かず、`--allow-unsupported` が無いとエラー終了になる）。分家は ESLint の
  `prefer-optional-chain`（`TxtLayer.tsx:537`）の 1 件を出さない（0 件）。本家には既存の指摘が 9 件（`bun lint`）＋ 1 件（ESLint）あったが、
  型を明示する小さな修正で全部解消した（lint スクリプトが無く、これまで走らせていなかったもの）。
- **本家は `@types/jest` を `@types/bun` に替えた**（2026-12-19）。本家のテストは jest のグローバル（`it` `expect`）を
  import なしで使っていたので、そのままでは型エラーになる。**各テストの先頭に `import {…} from 'bun:test'` を足せば動く**
  （分家はもともとその形）。副作用として次の 3 点が出た。
  - `process.env` のスプレッドが、`@types/bun` の `ProcessEnv`（`NODE_ENV` と `TZ` を宣言）との間で「弱い型」の検査に当たる
    （`src/appMain_cmn.ts` の `env: {...process.env}` に型アサーションを足して回避）。
  - **`eslint-plugin-jest` が何も検出しなくなる**。`bun:test` から import した `it` / `expect` はプラグインが jest のものと
    見なさず、`it.only` や `expect` の無いテストを置いても元の設定で 1 件も出なかった。**本家は設定ごと外した**
    （`bun lint --doctor` も「削除可能」と示した）。テストの `eslint-disable jest/…` 4 行は不要になって消した。
    分家も同じ状況（`bun:test` を import する 64 ファイル）なので、同じく設定ごと外した（2026-12-19）。
    あわせて、`@types/bun` の更新で `.rejects` の戻り値が Promise になったため、6 ファイルの
    `eslint-disable @typescript-eslint/await-thenable`（「bun の型では await が要らない」旨のコメント付き）は不要になって消し、
    ESLint 8.76 が新たに出す `prefer-optional-chain`（`TxtLayer.tsx`）は `wait?.nm === nm` に直した。
  - 型の面では、ESLint の `no-unsafe-class-instance-assignment`・`no-useless-default-assignment` が拾う既存の指摘
    （`Main.errScript` の型・`TxtLayer` の背景スプライト・`smoke.e2e.ts` の `__sn`）を、型を明示して解消した。
- **`@happy-dom/global-registrator` は `bunfig.toml` の `[test] environment = "happy-dom"` に置き換えた**（本家 837 件が通る）。
  `happy-dom` 自体を devDependencies に入れる必要があるので、入れ替えるだけで依存は減らない。7 つのテストの
  登録 2 行（と、その行を指していた `eslint-disable` コメント）が消えた。
- **`Bun.build` の `__dirname` 埋め込み（§3.11）は、両エンジンには当たらない**。ブラウザ用（`--splitting`）とアプリ用（node 向け）を
  `--minify` で出して調べたが、絶対パスも `__dirname` / `__filename` の宣言も 0 件。ただし出力はチャンク分割の形が Vite と違い、
  npm 公開物の構成が変わるので、置き換えは見送り。

---

## 5. やってはいけないこと

**拡張機能内に VSIX の自動ダウンロード＆インストール機能を作らない。** これは「リモートコードのダウンロードと実行」そのもので、MS のブログで名指しされている監視対象。自動更新が失われるのは痛いが、これを作ると再申請を自分で潰す。

更新チェックは**通知だけ**に留め、ダウンロードはユーザーの手でブラウザ経由にする。既に [src/ActivityBar.ts](../ActivityBar.ts)で GitHub の CHANGELOG を fetch してバージョン比較しているので、その延長で通知は作れる。

