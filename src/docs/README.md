# 開発者向けドキュメント

- **[TODO.md](TODO.md)** … 行動項目だけを持つ TODO。まずここを見る
- **TODO.private.md**（git 管理外） … 非公開にすべき交渉経緯・個人情報を含む記録
- **CLAUDE.private.md**（git 管理外） … 非公開の指示・機器固有の情報
- 以下は設計判断の根拠・実測値・踏んだ罠など、公開してよい知見の置き場
（2026-08-26 に TODO.md から分離）

| ファイル | 内容 |
|---|---|
| [build.md](build.md) | ビルド方式・配布経路・パス表現の設計判断（bun 移行の検討：`bun build` 見送り §3.11・`bun lint` 採用と ESLint 廃止の凍結 §3.12） |
| [features.md](features.md) | 機能の宿題・完了記録 |
| [airnovel-migration.md](airnovel-migration.md) | AIRNovel プロジェクト移行ツールの分析と設計（実装済み） |
| [font-subset.md](font-subset.md) | フォント最適化を pyftsubset から subset-font（WASM・worker）へ置き換えた設計判断と検証の記録 |
| [multiroot.md](multiroot.md) | マルチルート対応の調査 |
| [lsp-design.md](lsp-design.md) | LSP 設計（C/S 役割分担・パフォーマンス測定） |
| [file-watch.md](file-watch.md) | ファイル監視の設計 |
| [testing.md](testing.md) | テスト基盤（統合テスト・UIテスト） |
| [release.md](release.md) | 公開前チェック・リリース手順・移行案内原稿 |

⚠️ **決着・凍結した判断は対応するソースコードのコメントへ移してある**
（重複を避けるため）。ここにあるのは対応コードが無い判断・未着手の宿題・
再検討を避けるための実測値。「§3.6」のような節番号参照が残っている箇所は
分割前の TODO.md 時代のもので、現在どのファイルにあるかは上表で辿ること。
