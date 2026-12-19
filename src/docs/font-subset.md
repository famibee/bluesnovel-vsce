# フォント最適化（subset-font への置き換え）

旧実装は Python の `pyftsubset`（fonttools）を子プロセスで呼んでいた。2026-12-19 に npm の
`subset-font`（HarfBuzz の WASM）へ置き換え、Python 依存をなくした。検証の記録と、実装の勘所を残す。

## 構成

| ファイル | 役割 |
|---|---|
| [subset_font_worker.ts](../batch/subset_font_worker.ts) | worker スレッド。1フォント1メッセージで変換（subset-font）し、欠落文字を返す |
| [SubsetWorker.ts](../batch/SubsetWorker.ts) | worker を呼ぶ側。vscode に依存しない（`test/SubsetWorker.test.ts` で単体テスト） |
| [cmap_set.ts](../batch/cmap_set.ts) | フォントの cmap から文字の集合を得る（欠落文字の警告用） |
| [WfbOptFont.ts](../batch/WfbOptFont.ts) | 設定画面とのやり取り。worker を使う |
| [tools/build.ts](../../tools/build.ts) | worker をバンドルし、`dist/harfbuzz-subset.wasm` を別ファイルで置く |

## 設計判断

- **別スレッドにする理由**: WASM は同期で動き、メインスレッド（拡張機能ホスト）で動かすと**処理時間まるごと**
  他の拡張機能ごと固まる（13MB のフォントで約6秒。mac・Win で実測）。⚠️ 最初に「停止は 13ms/56ms」と
  誤測定した。`await` の後に `setTimeout` を一度挟まないと、止まっていた間のタイマー発火が記録されない。
  3フォント並列にしても同期処理なので直列と同じ時間。worker は使い終わったら止める（メモリ数百MB）
- **wasm を別ファイルで同梱する理由**: subset-font は `readFile(require.resolve('harfbuzzjs/dist/harfbuzz-subset.wasm'))`
  で wasm を読む。バンドルすると実行時に node_modules を探し、vsix は `--no-dependencies` で作るので落ちる。
  build.ts のプラグインでこの1行を「同じフォルダの wasm を読む」に差し替える（行が変わったらビルドが落ちる）。
  JS へ base64 で埋め込まないのは、Marketplace の自動スキャン（過去のブロック経緯あり。他の
  マーケットでは WASM マルウェアの報告もある）に、素性の分かる `.wasm` として見せるため
- **Marketplace が wasm を禁じる規則は見つからなかった**（公開してみないと分からない）。
  README の「ユーザー環境で実行するもの」に何を同梱し何をするかを明記してある
- **出力は pyftsubset に揃える**: 機能タグはすべて残す（`--layout-features=*` 相当は subset-font の既定）、
  hinting は残す（`noHinting` にすると woff2 が約14%減るが、既定は pyftsubset に合わせた）、
  name は nameID 0〜25 を残す（`preserveNameIds`）。subset-font の既定だと 7〜9・11・14・16・17 が落ちる。
  なお pyftsubset 自体も版で違った（fontTools 4.53 は nameID 0〜6 のみ・BASE を落とし、4.69 は 7〜17 も残し
  BASE も残す）。利用者の環境ごとのばらつきがなくなったのも置き換えの利点
- **欠落文字の警告**: 旧実装は pyftsubset の stderr「Missing glyphs for requested Unicodes」（`--verbose` 時のみ）を
  読んでいた。いまは入力フォントの cmap（format 4/12）と入力文字の差を `cmapSet()` で出す。ログ（`[Open]` ボタン）にも
  同じ書式で書く。異体字セレクタは対象外（呼び出し側 `#REG_VARIATION_SEL`）

## 検証の記録（2026-12-19）

mac（小塚明朝 Pr6N・小塚ゴシック Pro＝CFF、Apple Symbols＝glyf）と Win11（yumin.ttf＝glyf 13MB、
NotoSansJP-VF＝可変、ipamjm.ttf 46.7MB など）で、使用文字 約1030字、`pyftsubset --layout-features=* --flavor=woff2`
と比べた。

- サイズ差 +0.09〜+0.57%（yumin +0.16%）。処理時間は同程度か subset-font が速い（yumin: py 19.5秒 / js 6.2秒）
- 機能タグ（縦書き `vert`・`vrt2`・`vkna` を含む）・テーブル一覧・グリフ数・cmap が一致。可変は fvar/gvar/avar/HVAR/STAT が残る
- 輪郭・幅は共通文字すべてで不一致 0（fontTools / fontkit の両方）。hinting は fpgm・prep・cvt の内容と、
  1014 グリフの命令バイトコードまで一致
- Edge ヘッドレスで、横書き・palt・縦書き・vert の描画が全画素一致（対照のフォント無しは 65,609 画素差）
- 46.7MB のフォントも 1.1秒・RSS 246MB で通る。woff2/otf/ttf 入力は OK、`.ttc` は例外（黙って壊れない）。
  日本語・空白・289文字のパスも OK。他プロセスの排他掴みは `EBUSY`（例外で検出できる）
- 欠落文字の検出は、mac 3種・Win で pyftsubset の欠落集合と完全一致
- 負の対照（別フォントの出力を比べる）で、比較の仕組みが不一致を検出できることも確認

⚠️ Win の検証中、`pip install`（pip.exe）が Avast の CyberCapture に止められ PC が再起動する事故があった。
**利用者の PC でも、旧実装の pip 導入は同じ足止めを受けうる**ので、Python をやめた利点でもある。

## 未確認

- 異体字（葛󠄀・辻󠄁）が入った状態での描画比較
- yumin 以外のフォントの描画比較（Edge）
- `.ttc` は未対応のまま（`#getFontNm2path` が woff2/otf/ttf だけ探す。以前から）
