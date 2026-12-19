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

**tmpwiz の walkthrough・多言語化（v5.0.1）：リリース後の確認**（詳細は [features.md](features.md)）

- (1) ウォークスルーの自動表示（2026-12-20、Win=VSCode 1.151.1・mac で実機確認済み）：画面からの「Install from VSIX」の直後に自動で前面に開く／タブを閉じて開き直した2回目は開かず、Welcome の一覧に [New] が出るだけ／CLI（`code --install-extension`）では開かず [New] だけ（Win）。**旧版（v4.36.9）への vsix 上書きでも開く**（Win。「更新では開かない」という当初の想定は VSIX の上書きでは成り立たない。Marketplace 経由の更新は、Marketplace が使えず未検証）。⚠️ 閉じずに終了すると、VSCode が前回のタブを復元するので、2回目も前面に出て見える。**残り**：次の版（5.0.2 以降）の vsix 上書きで開かないこと（版が出たときに確認）
- (4) **多言語化（10言語。en・ja・zh-cn・zh-tw・es・ko・fr・pt-br・hi・ar。範囲は「UI＋診断メッセージ」。タグ辞書 `src/md/*.md` は対象外）の残り**。実装済みの仕組みは `src/WvL10n.ts`・`views/l10n.ts`・`server/src/L10n.ts`・`tools/l10n_*.py`
	- ⚠️ **test:int / test:ui は英語 UI の VSCode で動く**ので、期待文字列は英語（`test/ui/runUI.ts`）
	- 💡 言語パックを入れた直後の初回起動は英語のまま（VSCode の仕様。案内は不要）
	- **hi・ar は保留**（2026-12-20 決定）：公式の言語パックが無く（`--locale` を渡しても英語に落ちる）、訳は第三者製のパックを入れた環境でしか出ない。導入にはユーザーの許可が要る。画像は英語版を流用
	- **ar の RTL**：`<html dir="rtl">`・`text-align: start/end`・比較スライダーとレンジのバッジの `direction: ltr` まで実装。2026-12-20 にテンプレート選択と環境準備を単体描画して崩れが無いことを目視確認。**未確認**：設定画面・ファイル一覧、カルーセルの前へ/次へ矢印（bootstrap が物理座標）、診断文の `$` の位置。`UI_LOCALE=ar node test/ui/runUI.mjs`（`[locale]` ケース）はパックのある環境で `dir` を確かめる
	- **未翻訳（v5.0.1 では日本語のまま残す。2026-12-20 決定）**：別プロセスのスクリプト（`cmap_set.ts` 2・`subset_font_worker.ts` 2・`cnv_mat_pic.ts`/`cnv_psd_face.ts`/`cut_round.ts` の「終了しました」・`cut_round.ts` 3・`BatPsdFace.ts` 2。文面は計10種）。`vscode` の l10n が使えず、起動時に翻訳表を渡す仕組みが要るため。素材の誤り（`cut_round`・`BatPsdFace`）とフォント最適化の失敗時にしか出ない。先に直すなら `cut_round`・`BatPsdFace` の2つ。ほかに、タグ辞書由来の種別名（`スクリプトファイル` 等）、`ConfigBase.ts` の直接 throw（7件。LSP 経由の同文は翻訳済み）、`CmnShare.ts` の `chkMainTs` の2件。対象外（凍結）：`ToolBox.ts`・`toolbox.htm`・`score.htm`・`types.ts` の `DEF_*4TST`
	- **画像**：ウォークスルーの手順3（タグ一覧）と手順1（「桜の樹の下には」）は日本語のまま。`envinfo` の画像は英語表示の Node.js インストーラ
	- **翻訳の品質**：AI の下書き。母語話者レビューは、公開して issue/PR で修正を受ける方針。直したら `bun run review:csv`
	- 実機の見え方は ja・zh-cn・zh-tw・es・ko・fr・pt-br で確認済み（e2e は最小限の方針）。ar は未確認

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
