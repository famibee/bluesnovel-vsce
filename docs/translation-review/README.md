# 訳の確認用の対訳表 / Translation review sheets

BlueSNovel 拡張機能の画面・メッセージの訳（**AI の下書き。母語話者の確認はまだ受けていません**）を、母語の方に確認してもらうための表です。誤りや不自然な表現に気づいたら、**修正案を issue か Pull Request で教えてください**。
These sheets list the extension's translations. **They are AI drafts and have not yet been reviewed by native speakers.** If you notice a mistake or an unnatural phrase, please send a correction by issue or pull request.

- 言語ごとに 1 ファイル: `zh-cn.csv`（简体中文）・`zh-tw.csv`（繁體中文）・`es.csv`（Español）・`ko.csv`（한국어）・`fr.csv`（Français）・`pt-br.csv`（Português (Brasil)）・`hi.csv`（हिन्दी）・`ar.csv`（العربية）。基準の言語は日本語（作者が最初に書いた言語）なので、日本語の表はありません。
  One file per language: `zh-cn.csv`, `zh-tw.csv`, `es.csv`, `ko.csv`, `fr.csv`, `pt-br.csv`, `hi.csv`, `ar.csv`. The base language is Japanese (the author's original), so there is no Japanese sheet.
- 列は 種別・キー・使われる場面・日本語（原文）・English（参考）・現在の訳・修正案・コメント。
  Columns: type, key, where it is used, Japanese (original), English (reference), current translation, suggested fix, comment.
- 直したい行の「修正案」だけを書いてください。`{0}`・`{1}` のような波括弧や、`$` のような記号は、値が入る場所なので、消さずにそのまま残してください。`[Open]` などボタンの名前や、`[…](command:…)` のような記法も、そのままにしてください。
  Fill in "suggested fix" only for rows you want to change. Keep placeholders such as `{0}`, `{1}` and `$` as they are: values are inserted there. Also keep button names such as `[Open]` and notations such as `[…](command:…)`.
- `ar.csv` の診断などの訳は、前後に目に見えない制御文字（U+2067 と U+2069）が入っています。英字が混じっても語順が崩れないようにするためなので、消さないでください。
  In `ar.csv`, diagnostics and some other messages are wrapped in invisible control characters (U+2067 and U+2069) so that embedded Latin text does not break the word order. Please keep them.
- 「種別」は 2 種類です。`package.nls` はコマンド名・設定の説明・ビュー名・ウォークスルーなど。`l10n` は実行時のメッセージ・画面・入力中のシナリオに出る診断です（キーは英語の原文）。
  There are two types. `package.nls`: command names, setting descriptions, view names, walkthrough. `l10n`: runtime messages, screens, and diagnostics shown while writing scenarios (the key is the English source text).
- 「訳なし。英語を表示」の行は、その言語の訳がまだ無く、英語で表示されます。訳があれば、修正案の欄に書いてください。
  Rows marked "no translation" are shown in English for now; please add a translation if you can.
- タグの説明（タグ辞書）は日本語のままで、この表の対象外です。
  The tag reference (tag dictionary) is Japanese only and is not covered by these sheets.
- 反映の仕方（メンテナー向け）: `package.nls` は `package.nls.<言語>.json`、`l10n` は `l10n/bundle.l10n.<言語>.json` に直します。そのあと `bun run review:csv` で表を作り直します（**表は手で直さないでください**）。
  For maintainers: fix `package.nls.<lang>.json` and `l10n/bundle.l10n.<lang>.json`, then regenerate the sheets with `bun run review:csv`. **Do not edit the sheets by hand.**
