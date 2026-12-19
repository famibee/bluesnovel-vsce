# BlueSNovel / SKYNovel拡張機能 TODO

**このファイルの使い方**：下の「残件一覧」だけ見れば、いま何ができるか分かる。
**このファイルは「いま何をすべきか」だけを持つ。** 設計判断の根拠と経緯・調査結果・実測値（測定値・踏んだ罠・やらないと決めた理由）・宿題の詳細は [README.md](README.md) 。
完了分は CHANGELOG.md ・コミットメッセージへ移動。最終的にカラを目指す。

### ⚠️ 数字を書くかどうかの基準

**「状態」を書くと腐る。「出来事」を書けば腐らない。**
言い換えると、**判断の根拠になった数字は残し、現状報告の数字は消す**
（現状報告は次の変更で黙って嘘になる）。

| 書く（出来事・根拠） | 書かない（状態） |
|---|---|
| **期日・相手の都合**（8/23 以降、クールダウン30日） | **自分の成果物の現在値**（vsix が何 KB、いまの版番号） |
| **測定の記録**（2026-07-28 に測ったら 4.6ms）。日付とセットなら事実として固定される | **版ごとのサイズ一覧**。リリースのたびに更新が要る＝負債 |
| **観測した環境**（macOS / VSCode 1.130 で確認）。いつの話か分かる | **依存の版番号**。`package.json` に正があるものの写し |
| **「この版でないと動かない」という制約**（engines を満たさないフォークがある） | **完了の目印としての版番号**。CHANGELOG に正がある。**日付で足りる** |

サイズを知りたければ `bun run release_chk` が出す。

---

## 残件一覧

**決着した項目はこの一覧から行ごと消す。**

### いつでも安全に着手できる

**tmpwiz の walkthrough（v5.0.1 に載せる）：実装済み・未コミット。残りの確認**（詳細は [features.md](features.md)）

- (1) 実機（mac・Win）で、新規インストールの vsix を入れて**初回だけ自動で開く**こと、既存の利用者の更新では**勝手に開かない**ことを確認する
- (2) 3手順の画面を目で見て確かめる（mac は 2026-12-19 に確認済み。手順1〜3とも実画面の画像 `views/walkthrough/step1〜3.png`）。**画像は日本語 UI の撮影**なので、多言語化（下記）の際は言語ごとに撮り直す。日本語の `package.nls.ja.json` の見え方は、日本語化パックを入れた環境で未確認
- (3) `test:ui` に1ケース足せないか検討（walkthrough 画面は VSCode 内部 DOM 依存）
- (4) **多言語化（en・ja・zh-cn・zh-tw・es）。範囲は「UI＋診断メッセージ」（2026-12-19 決定。タグ辞書 `src/md/*.md` 122 件は対象外）**。段階：
	- ✅ 段階1：`package.json` の表示文字列 → `package.nls*.json`（5言語・43キー）。日本語を除く言語の見え方は実機未確認（各言語の VSCode 言語パックを入れた環境が要る）
	- ✅ 段階2：拡張機能本体（`src/*.ts`）を `l10n.t()` ＋ `l10n/bundle.l10n.{ja,zh-cn,zh-tw,es}.json`（145 キー）へ。**英語がキー**（言語パックの無い言語は英語になる）。ja・zh-cn・zh-tw・es を、各言語パックを入れた mac の VSCode で実機確認済み。道具：`tools/l10n_apply.py`（置換と bundle 追記）・`tools/l10n_chk.py`（キーの不足検査）。**残したもの**：デバッグ構成名（`10.ブラウザ版` 等。launch.json の識別子）、`src/ToolBox.ts`・`src/types.ts` の既定ラベル（webview の中身なので段階3）、`CmnLib.ts` の診断文・`CmnShare.ts`・`ConfigBase.ts` のエラー文（LSP と共有なので段階4）、`console.*`・`trace`・開発者向け CLI（`genUpdUrl.ts`・`md2json.ts`）
	- ⚠️ **test:int / test:ui は英語 UI の VSCode で動く**ので、期待文字列を英語にした（`test/ui/runUI.ts`）。設定画面の期待文字列（`Basic info` など）も英語に直した
	- 💡 **言語パックを入れた直後の初回起動は英語のまま**（VSCode がパックを展開するため。2回目から切り替わる）。実機確認で踏んだ。利用者への案内は不要（VSCode の仕様）
	- ✅ 段階3：webview。仕組み＝拡張機能側 `src/WvL10n.ts` の `l10nHtml()` が、(1) html の `{{English}}`（生 html は `{{{…}}}`）を `l10n.t()` で置換、(2) 現在言語の `l10n.bundle` を `<script type="application/json" id="l10n">` として埋める。webview 側 `views/l10n.ts` の `t()` がそれを引く（**拡張機能本体と同じ bundle・同じ英語キー**）。対象：設定画面（`views/stg/*`）・テンプレート選択（`tmpwiz.htm`）・環境準備の手引き（`envinfo.htm`）・ファイル一覧（`folder.ts`）。bundle は 252 キー。`tools/l10n_chk.py` が `src/`・`views/`・htm の全キーを検査する。zh-tw で設定画面・テンプレート選択を実機確認済み。**対象外（凍結中）**：`ToolBox.ts`（`#aCtgACmd` が空で何も出ない）・`toolbox.htm`・`score.htm`、`types.ts` の `DEF_*4TST`（テスト用データ）。`envinfo` の画像は Node.js インストーラ（英語表示）のスクリーンショット
	- ✅ 段階4：言語サーバー（`server/src/LspWs.ts`・`Grammar.ts`）の診断・hover・コードアクション・throw 文を `server/src/L10n.ts` の `t()` へ。拡張機能が `initializationOptions.l10n` に翻訳表を渡す。ホスト側の `hDiagL2s`（ファイル重複等3件）は `Config.ts`・`Project.ts` で `l10n.t(mes)`。`test:int` 18件通過（英語 UI）。実機の言語切替は zh-tw 相当を単体で確認したのみ（e2e は最小限の方針）。**未対応**：タグ辞書由来の種別名（`スクリプトファイル` 等）は日本語のまま、`ConfigBase.ts`・`CmnShare.ts` のエンジン共有のエラー文、別プロセスで動く `src/batch/` の `cmap_set.ts`・`subset_font_worker.ts`・`cnv_*.ts`・`cut_round.ts`・`BatPsdFace.ts` のメッセージ（`vscode` の l10n が使えない。必要なら翻訳表を渡す仕組みを足す）。`src/batch` の主要6ファイルは翻訳済み（349キー）
	- ✅ 段階5：ウォークスルーの画像を言語別に撮り直し（`views/walkthrough/step{1,2,3}.{en,ja,zh-cn,zh-tw,es}.png`）。`package.json` の `media.image` を `%walkthrough.start.stepN.image%` にして、`package.nls*.json` で言語ごとに差し替える。zh-tw で実機表示を確認済み。画像のタグ一覧（手順3）はタグ辞書由来なので日本語のまま、手順1の「桜の樹の下には」の画像も日本語
	- ✅ 言語の追加（2026-12-19）：ko・fr・pt-br・hi を追加（`package.nls.<言語>.json` 43キー・`l10n/bundle.l10n.<言語>.json` 349キー、AI の下書き）。ko・fr・pt-br は公式の言語パックを入れた VSCode で表示を確認し、ウォークスルー画像も撮った。**hi は公式の言語パックが無く、VSCode が英語表示のままなので訳が出ない**（画像は英語版を流用。コミュニティ製の言語パックはあるが、第三者の拡張機能なので未導入・未確認）
	- 次：アラビア語（ar）。RTL 対応（webview の `dir="rtl"` と CSS の左右、診断文の `$` の位置）が要るので、翻訳とは別の段階で
	- 保留：翻訳の品質確認（機械翻訳が元なので、母語話者のレビュー待ち）。レビュー後は、見直し結果を `l10n/bundle.l10n.*.json`・`package.nls.*.json` に反映する
- (6) `package.json` の version を 5.0.1 に上げる（リリース時）

### 前提が揃うまで着手できない

| # | 内容 | 何を待っているか | 節 |
|---|---|---|---|
| 13 | **保留**：統合テスト「追加してすぐ消す」は、同一判定の回数を 1 以上に緩めた。再び不安定になったら、通知の届き方を直接見る形へ変える | **再び不安定になるまで**（緩めたので、いまは安定している） | - |
| 14 | **保留**：`eslint.config.mts` を捨てて bunfig.toml の `[lint]` へ移行し、eslint 系の依存を外す（2026-12-19 に試作して、動くが下が足りず保留。`lint` は `bun lint` 化済みで、ESLint は `lint:eslint` に残してある） | bun lint 側の未実装・差分の解消。(1) VS Code の ESLint 拡張は `eslint.config.mts` を読むので、捨てるとエディタの指摘が消える（bun lint に言語サーバーが無い）。(2) 整形系 7 ルール（`quotes` `no-extra-semi` `no-extra-parens` `no-trailing-spaces` `semi-spacing` `space-before-function-paren` `space-unary-ops`）が動かない。`bun fmt` で代替する場合は整形差分の確認が要る。(3) `@typescript-eslint/no-unsafe-class-instance-assignment` が未対応（元は off）。(4) ファイル別の例外（`test/int/*` の `jest/expect-expect` off、`views/*.ts` の `no-loop-func` off）が bunfig に未移植。(5) bun 側のみ `import/no-named-as-default(-member)` が 5 件、未使用 `eslint-disable`（`no-irregular-whitespace`）が 2 件の警告になる（ESLint は出さない） | [build.md](build.md) §3.12 |
| 15 | `10.ブラウザ版` の初回起動（vite の依存の最適化が同時に走る状況）で、**1 回だけ 90 秒待ってもブラウザが開かなかった**件（2026-12-06、Win 実機。原因は未特定） | **再発待ち**。`node_modules/.vite` を消した 3 回と、2026-12-18 の再測定（mac 3 回・Win 7 回）は再現せず。色コードが原因かは不明 | [features.md](features.md)（デバッガの節） |

### ❓ 判断待ち（こちらから確認したいこと）

いまは無い。

⚠️ **判断を仰いだことは、その場で言うだけでなく必ずここへ書く。**
`.claude/settings.json` の件は口頭で指摘しただけで一覧に入れず、
**そのままコミットされた**（2026-07-28。その後 `.gitignore` の `.claude/` で
追跡外に戻した）。会話の流れに出しただけでは残らない。

---

## 0. 受付箱

質問・要望・不具合を受けたらまずここに書き、処理したら下の該当節へ移す。**常にカラを目指す。**

- 段階的開発環境準備 (2026-08-26)
	現状、ゲームエンジン使用者にはnodejs(win環境ではPython)＆拡張機能インストールをまとめてやらせているが、アプリビルドの瞬間までnodejsがいらないので、ビルドボタンを押すまで遅延できないかというアイディア。つまり初見の試用時に【拡張機能インストールだけでいい】という導入の簡単さを提供したい
	Python 依存は解消した（フォント最適化を subset-font へ置き換え。経緯は [font-subset.md](font-subset.md)）。
	残るのは、拡張機能インストールだけで試用できるよう、nodejs の確認をビルドボタンまで遅延できるかの検討。
	- 置き換えの実機確認（mac・Win）：設定画面でフォント最適化を ON/OFF し、worker 経由で woff2 が出る・欠落文字の警告・キャンセルが効くこと
- LSP 部分に MCP サーバー機能を追加したい (2026-12-08)
	いずれは AI に接続し、マクロ定義位置などが分かるようにしたい。MCP サーバーを拡張機能そのものに埋め込むより、
	拡張機能と MCP をメッセージでつなぐ（IPC / stdio / WebSocket）構成のほうが保守しやすい。
- 【ARINovel プロジェクトを BlueSNovel に移行するツール】とか？ (2026-12-08)

---

## VS Marketplace 対応

サポートの返信が無く、GitHub Releases 頒布で運用中。返信があれば再開する。
経緯の詳細は `TODO.private.md`（git 管理外）。このリポジトリは Public なので、ここには書かない。
