# sn_extension

ノベルゲームエンジン SKYNovel / BlueSNovel の VSCode 拡張機能。
本体（`src/`）と言語サーバー（`server/src/`）の2プロセス構成。

## 機械可読なデータ（grep する前にここを読む）

### タグ辞書 … `dist/md.json`

SKYNovel の全タグの仕様。**タグの引数・既定値・値域を調べるときは、
ソースを grep せずこれを読む**。

```json
"frame": {
  "sum": "フレームに設定  \nフレームそのものの属性を設定する",
  "param": [{"name":"id", "required":"y", "def":"", "rangetype":"フレーム名", "comment":"…"}],
  "snippet": [...], "detail": "…"
}
```

型は `src/md2json.ts` の `MD_STRUCT` / `MD_PARAM_DETAILS`。

- **編集するのは `src/md/*.md`**（こちらが原本）
- `bun run md2json` で `dist/md.json` と `server/src/md.json` の2箇所へ出力される
- 中間ファイル `src/md.json` は存在しない（意図的。md2json.ts の冒頭コメント参照）

### 素材台帳 … 各ゲームプロジェクトの `doc/prj/path.json`

そのプロジェクトで**実在する素材名**の一覧。`.sn` を書くとき、画像・音声の名前が
実在するかはここで確かめる。このリポジトリではなく、ゲームプロジェクト側にある。

```json
"black": {":cnt": 1, "png": "bg/black.png"}
```

拡張機能が生成・更新する（`src/Project.ts` の `updPathJson()`）。


## 共有ソース（本家・分家・拡張機能）

本家 `skynovel_esm`・分家 `bluesnovel`・拡張機能 `sn_extension` は、同じ由来の ts を持つ。

| 本家 | 分家 | 拡張機能 |
|---|---|---|
| `src/sn/Grammar.ts` | `src/sn/Grammar.ts` | `server/src/Grammar.ts` |
| `src/sn/AnalyzeTagArg.ts` | `src/sn/AnalyzeTagArg.ts` | `src/AnalyzeTagArg.ts` |
| `src/sn/ConfigBase.ts` | `src/sn/ConfigBase.ts` | `src/ConfigBase.ts` |
| `src/sn/PropParser.ts`（文字列の正規表現） | `src/ts/ExprEval.ts` | 無し |

- 共通部分の不具合を直すときは、他の2つに同じ不具合が無いか確かめる。直す場合は同じ内容にそろえる。
- 他のプロジェクトを別のセッションが作業中なら、直接書き換えず `SendMessage` で協調する。
- 意図した違い: 拡張機能の `Grammar.resolveScript()` は例外を投げず、呼び出し側で診断を出す（解析全体を止めないため）。`ConfigBase.searchPath()` のエラー文は英語キーで、`setTr()` で差し替えて訳す（拡張機能だけ）。

## mac↔Windows の2環境（Syncthing）

共通の決まりは skill: `win-mac-env`。このリポジトリの分だけ：

- 既定ブランチは `master`
- 【Win】で確かめるもの：パス・URI・exe 起動など実機依存の動作、`test:int` / `test:ui`

## 公開しない情報

このリポジトリは Public。非公開の指示・機器固有の情報・経緯は、git 管理外の
`src/docs/CLAUDE.private.md`（下で読み込む）と `src/docs/TODO.private.md`。

@src/docs/CLAUDE.private.md


## 規約

- コミットメッセージの書式はグローバルの規約どおり。`scope` は触った領域（`lsp`/`release`/`readme`/`repository` 等）。
- ⚠️ **release-please・semantic-release の類は未導入。** CHANGELOG.md は
  [release.md](src/docs/release.md) の手順通り**手動で先に書く**運用で、
  コミットメッセージから自動生成されるわけではない。それでも書式を揃えるのは
  単純に可読性のため（隣接プロジェクト `bluesnovel` は release-please を使っており
  そちらは本当にコミットメッセージからリリースノートを自動生成するが、
  別リポジトリの話で本リポジトリには適用されない）

## コマンド

| | |
|---|---|
| `bun run build` | md.json 生成 → esbuild |
| `bun run chk:types` | 型検査のみ（`bun check -p tsconfig.chk.json`） |
| `bun run lint` | リンター（`bun lint`。約1秒）。従来の ESLint は `lint:eslint`。経緯は [build.md](src/docs/build.md) §3.12 |
| `bun run test:int` | 統合テスト。VSCode を起動して `vscode` API を叩く |
| `bun run test:ui` | UI テスト。Playwright で画面を操作する |
| `bun run release_chk` | 公開前チェック。vsix を作り SHA256 まで出す（**公開はしない**） |

`test:ui` が `bun` ではなく `node test/ui/runUI.mjs` なのは、Playwright を bun で
動かすとタイムアウトするため。

多言語化の訳（`package.nls.*.json`・`l10n/bundle.l10n.*.json`）を直したら、`bun run review:csv` で `docs/translation-review/` の表を作り直す。

作業完了と報告する前に、TS を変更したら `bun run chk:types`、`server/` を変更したら
`bun run test:int` も通す。
