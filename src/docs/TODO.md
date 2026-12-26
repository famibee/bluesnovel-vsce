# BlueSNovel / SKYNovel拡張機能 TODO

## 残件一覧

質問・要望・不具合を受けたら、まずここに書く。

### AIRNovel の取り込み

- 残件（分析と設計は [airnovel-migration.md](airnovel-migration.md)）
	- v5.1.0 の push と公開は 2027-01-01 以降
	- Win 実機で未確認: ファイルの symlink（権限なし）
	- 分家の `[lay scale_x=-1]` の反転位置は bluesnovel で修正済み（2026-12-26。未コミット・未リリース）。分家テンプレートの取り込み結果に効くのは、それを含む版から
	- 本家テンプレートは `[add_tsyfx]` が空の定義なので雪が降らない（警告が出る）
	- 出力プロジェクトの残件は `TODO.private.md`

### 未決定（やるかどうか）

- LSP 部分に MCP サーバー機能を追加したい (2026-12-08)
	いずれは AI に接続し、マクロ定義位置などが分かるようにしたい。MCP サーバーを拡張機能そのものに埋め込むより、
	拡張機能と MCP をメッセージでつなぐ（IPC / stdio / WebSocket）構成のほうが保守しやすい。

## VS Marketplace 対応

サポートの返信が無く、GitHub Releases 頒布で運用中。返信があれば再開する。
経緯の詳細は `TODO.private.md`（git 管理外）。このリポジトリは Public なので、ここには書かない。

- **再開後に確認**：Marketplace 経由の更新で、ウォークスルーが自動で開くか（[features.md](features.md)）
