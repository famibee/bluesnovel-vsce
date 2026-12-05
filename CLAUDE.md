# sn_extension

ノベルゲームエンジン SKYNovel / BlueSNovel の VSCode 拡張機能。
本体（`src/`）と言語サーバー（`server/src/`）の2プロセス構成。

## TODO・開発者ドキュメントの置き場

- **[src/docs/TODO.md](src/docs/TODO.md)** … 行動項目だけを持つ TODO。今後の予定・優先度を相談するときはまずここを見る
- **src/docs/** … 設計判断の経緯・調査結果・実測値・宿題の詳細（[索引](src/docs/README.md)）
- **src/docs/TODO.private.md**（git 管理外） … 非公開にすべき交渉経緯・個人情報を含む記録
- **src/docs/CLAUDE.private.md**（git 管理外） … 非公開の指示・機器固有の情報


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


## mac↔Windows の2環境（Syncthing）

開発機の mac と Windows 実機で、別々の Claude セッションが使う。作業ツリーは
Syncthing で同期し、`.git` は各側で別に持つ。**共通の決まりと手順はグローバルの
CLAUDE.md と skill（`win-ping`・`win-task-dispatch` など）。** ここはこのリポジトリの分だけ。

- 【Win】で確かめるもの：パス・URI・exe 起動など実機依存の動作、`test:int` / `test:ui`
- 既定ブランチは `master`
- 依存は各側で `bun install`（`bun.lock` は同期しない）。`dist/` は同期されるので、
  両側で同時にビルドしない

## 公開しない情報

このリポジトリは Public。非公開の指示・機器固有の情報は、git 管理外の
`src/docs/CLAUDE.private.md`（下で読み込む）、経緯の記録は `src/docs/TODO.private.md`。

@src/docs/CLAUDE.private.md


## 規約

- コミットメッセージは **`type(scope): 日本語の説明`**（Conventional Commits 風）。
  `type` は `feat`/`fix`/`perf`/`docs`/`chore`/`refactor`/`test` 等、`scope` は
  触った領域（`lsp`/`release`/`readme`/`repository` 等）。例：
  `fix(repository): Marketplace指摘を受けGitHubリポジトリ名をbluesnovel-vsceに変更`
  - ⚠️ **release-please・semantic-release の類は未導入。** CHANGELOG.md は
  [release.md](src/docs/release.md) の手順通り**手動で先に書く**運用で、
  コミットメッセージから自動生成されるわけではない。それでも揃えるのは
  単純に可読性のため（隣接プロジェクト `bluesnovel` は release-please を使っており
  そちらは本当にコミットメッセージからリリースノートを自動生成するが、
  別リポジトリの話で本リポジトリには適用されない）
  - git add / git commit はユーザーが行う。作業完了時は最後にコミットメッセージ案を提示するだけ

## コマンド

| | |
|---|---|
| `bun run build` | md.json 生成 → esbuild |
| `bun run chk:types` | 型検査のみ（`bun check -p tsconfig.chk.json`） |
| `bun run test:int` | 統合テスト。VSCode を起動して `vscode` API を叩く |
| `bun run test:ui` | UI テスト。Playwright で画面を操作する |
| `bun run release_chk` | 公開前チェック。vsix を作り SHA256 まで出す（**公開はしない**） |

`test:ui` が `bun` ではなく `node test/ui/runUI.mjs` なのは、Playwright を bun で
動かすとタイムアウトするため。

作業完了と報告する前に、TS を変更したら `bun run chk:types`、`server/` を変更したら
`bun run test:int` も通す。
