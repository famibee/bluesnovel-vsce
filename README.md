# BlueSNovel / SKYNovel Extension for VSCode
[![GitHub Release](https://img.shields.io/github/v/release/famibee/bluesnovel-vsce?style=for-the-badge&color=blue)](https://github.com/famibee/bluesnovel-vsce/releases)
[![MIT](https://img.shields.io/badge/MIT-green?style=for-the-badge)](LICENSE)
![VSCode](https://img.shields.io/badge/VSCode-0078D4?style=for-the-badge&logo=visual%20studio%20code&logoColor=white)
![macOS](https://img.shields.io/badge/mac%20os-000000?style=for-the-badge&logo=apple&logoColor=white)
![Windows](https://img.shields.io/badge/Windows-0078D6?style=for-the-badge&logo=windows&logoColor=white)
![GitHub package.json version](https://img.shields.io/github/package-json/v/famibee/bluesnovel-vsce?color=brightgreen)
![GitHub last commit](https://img.shields.io/github/last-commit/famibee/bluesnovel-vsce)

<img src="res/img/icon.png" width="100" loading="lazy">

A VSCode extension for developing visual novel games with the **BlueSNovel** / **SKYNovel** game engines — syntax highlight, diagnostics, coding assistance, and a step debugger for `.sn` / `.ssn` scripts.

BlueSNovel / SKYNovel（ノベルゲームエンジン）向けの VSCode 拡張機能です。`.sn` / `.ssn` スクリプトのシンタックスハイライト・診断・コーディング補助・ステップデバッガーを提供します。

[CHANGELOG.md](CHANGELOG.md)

---
## Install / インストール

**Marketplace is currently unavailable.** Download the latest `.vsix` from [GitHub Releases](https://github.com/famibee/bluesnovel-vsce/releases), then in VSCode: Extensions view → `...` menu → **Install from VSIX...** → select the downloaded file.

⚠️ Extensions installed this way are **not auto-updated** by VSCode. This extension checks GitHub Releases on startup and, when a new version is available, shows a notification with a **"Download vsix"** button (opens the file in your browser — it never downloads or installs anything by itself). Click through the notification, or revisit the Releases page yourself from time to time.

**Marketplace は現在利用できません。** [GitHub Releases](https://github.com/famibee/bluesnovel-vsce/releases) から最新の `.vsix` をダウンロードし、VSCode の拡張機能ビュー → `...` メニュー → **「VSIX からのインストール...」** でそのファイルを選んでください。

⚠️ この方法で入れた拡張機能は、VSCode による**自動更新の対象外**になります。この拡張機能は起動時に GitHub Releases を確認し、新版があれば**「vsixをダウンロード」ボタン付きの通知**を出します（ブラウザでダウンロードが開くだけで、**取得もインストールも自動では行いません**）。通知をクリックするか、ご自身でときどき Releases ページを見に行ってください。

**Node.js is needed only to run and build your game.** Without it you can already create a project from a template, write scenarios with diagnostics and completion, and use the project settings and encryption.

**Node.js が必要なのは、ゲームの実行とビルドだけです。** 無くても、テンプレートからのプロジェクト作成、診断や補完を使ったシナリオ書き、設定画面、暗号化は使えます。

---
## What this extension runs on your machine / この拡張機能がユーザー環境で実行するもの

This extension drives your project's toolchain. Everything below runs as a **visible VSCode task or terminal**, and nothing is installed silently.

- **Node.js package manager** — `npm i` / `npm update` / `npm run ...` / `npx npm-check-updates` / `npx electron-builder` on **your project folder**, from the buttons in the BlueSNovel activity bar. If `bun` is available, `bun` / `bunx` is used instead
- **Font optimization (opt-in, runs inside the extension)** — when you turn **font optimization** on in the project settings, the fonts your game uses are reduced to the characters it needs (WOFF2). This runs inside the extension in a worker thread, with HarfBuzz compiled to WebAssembly (`dist/harfbuzz-subset.wasm`, shipped as a separate file in this extension). Nothing is installed and no external command is run; Python is not needed
- **Template download** — the project template is fetched from `https://github.com/famibee/...` as a zip and unpacked into the folder you choose (the URL is shown while downloading)
- **Importing an AIRNovel project** — the command **Import an AIRNovel project** reads your AIRNovel project folder (unencrypted sources; it does not decrypt anything), downloads the template as above and writes a new project into a new folder. If you choose 1440x1080, it then runs `npm i`, `npm i -D sharp` (or `bun`) and a script shipped with this extension (`dist/airnovel_scale.js`, to resize the images) in the new folder, as VSCode tasks
- **Masking your scripts and images (opt-in)** — the switch on the **Debug** tab of the project settings runs a script shipped with this extension (`dist/mask.js`) as a VSCode task. On first use it downloads the `sharp` package with `bun add` (or `npm i`) into the extension's storage folder, also as a visible task. Your project's `package.json` is not changed
- **Encryption of your own game data (opt-in)** — when you turn on encryption in the project settings, your scripts and assets are encrypted into `doc_crypto/` so that they are not trivially extractable from a released game. Your originals under `doc/` are left as they are, and the switch is reversible. Nothing outside your project folder is ever touched

この拡張機能は、あなたのプロジェクトのツールチェインを操作します。以下はすべて**目に見える VSCode タスク／ターミナル**で実行され、黙ってインストールされるものはありません。

- **Node.js のパッケージマネージャ** — アクティビティバーのボタンから、**あなたのプロジェクトフォルダ**に対して `npm i` / `npm update` / `npm run ...` / `npx npm-check-updates` / `npx electron-builder` を実行します。`bun` が使える環境では `bun` / `bunx` を使います
- **フォント最適化（任意・拡張機能内で実行）** — プロジェクト設定で**フォント最適化**を有効にすると、ゲームで使う文字だけを残したフォント（WOFF2）に作り替えます。拡張機能の中のワーカースレッドで、HarfBuzz を WebAssembly にしたもの（`dist/harfbuzz-subset.wasm`。拡張機能に別ファイルで同梱）を使って実行します。何かをインストールすることも、外部コマンドを実行することもありません。Python は不要です
- **テンプレートのダウンロード** — プロジェクトテンプレートを `https://github.com/famibee/...` から zip で取得し、選んだフォルダに展開します（取得元 URL はダウンロード中の進捗表示に出ます）
- **AIRNovel プロジェクトの取り込み** — コマンド **「AIRNovel プロジェクトを取り込む」** は、あなたの AIRNovel プロジェクトフォルダ（暗号化していない元の素材。復号はしません）を読み、上記のとおりテンプレートを取得して、新しいフォルダにプロジェクトを作ります。1440x1080 を選んだ場合は、そのフォルダで `npm i`・`npm i -D sharp`（または `bun`）と、この拡張機能に同梱のスクリプト（`dist/airnovel_scale.js`。画像の拡大）を VSCode のタスクとして実行します
- **シナリオと画像の伏せ字化（任意）** — プロジェクト設定の **Debug** タブのスイッチで、この拡張機能に同梱のスクリプト（`dist/mask.js`）を VSCode のタスクとして実行します。初回は `sharp` パッケージを、拡張機能の保存領域へ `bun add`（無ければ `npm i`）で取得します。これも目に見えるタスクです。プロジェクトの `package.json` は変えません
- **作品データの暗号化（任意）** — プロジェクト設定で暗号化を有効にすると、スクリプトや素材を `doc_crypto/` へ暗号化して出力します。公開した作品から素材を容易に取り出せないようにするための機能です。`doc/` 下の原本はそのまま残り、設定を戻せば元に戻せます。プロジェクトフォルダの外には一切触れません

### What this extension never does / この拡張機能がしないこと

- **No telemetry.** Nothing about you or your project is collected or sent anywhere
- **No credential access.** It never reads `~/.npmrc`, `.netrc`, SSH keys, cloud credentials, or enumerates environment variables
- **No hidden execution.** It never downloads or runs an executable outside the visible tasks above. In particular it never downloads or installs a `.vsix` by itself — update checks only show a notification
- **No obfuscation.** The published bundle is minified but not obfuscated, and the source is on GitHub

Network access is limited to `github.com` (project template zip and version check), plus the npm registry **through the tasks above**, which run in your own project folder.

Development follows these documents: [Marketplace Publisher Agreement](https://cdn.vsassets.io/v/M261_20250904.11/_content/Visual-Studio-Marketplace-Publisher-Agreement.pdf) / [Marketplace Terms of Use](https://cdn.vsassets.io/v/M264_20251020.18/_content/Microsoft-Visual-Studio-Marketplace-Terms-of-Use.pdf) / [Security and trust in Visual Studio Marketplace](https://developer.microsoft.com/blog/security-and-trust-in-visual-studio-marketplace/). Every release is checked before publishing (bundled files, dependency contamination, and known supply-chain indicators).

- **テレメトリ（利用状況の収集）はありません。** あなたや作品についての情報を集めたり送信したりしません
- **資格情報を読みません。** `~/.npmrc`・`.netrc`・SSH 鍵・クラウドの資格情報を読んだり、環境変数を列挙したりしません
- **隠れた実行はありません。** 上に挙げた「目に見えるタスク」以外で実行ファイルを取得・実行しません。とくに **`.vsix` を自動でダウンロード・インストールすることはありません**（更新確認は通知のみ）
- **難読化していません。** 配布物は minify していますが難読化はしておらず、ソースは GitHub にあります

ネットワークアクセスは `github.com`（プロジェクトテンプレートの zip、バージョン確認）と、上記タスク経由での npm レジストリに限られます。後者はあなたのプロジェクトフォルダに対する操作です。

開発は次の文書に沿って行っています：[Publisher Agreement](https://cdn.vsassets.io/v/M261_20250904.11/_content/Visual-Studio-Marketplace-Publisher-Agreement.pdf) / [Terms of Use](https://cdn.vsassets.io/v/M264_20251020.18/_content/Microsoft-Visual-Studio-Marketplace-Terms-of-Use.pdf) / [Security and trust in Visual Studio Marketplace](https://developer.microsoft.com/blog/security-and-trust-in-visual-studio-marketplace/)。リリースのたびに、同梱物・依存の混入・既知のサプライチェーン攻撃指標を機械的に検査しています。

---
## Import an AIRNovel project / AIRNovel プロジェクトの取り込み

Run **Import an AIRNovel project** from the Command Palette (or the `...` menu of the Development Environment view). Choose the AIRNovel project folder, the engine (SKYNovel or BlueSNovel), the screen size (1440x1080, keeping 4:3, or the original size) and where to create the new project. A report (`airnovel-report.md`) lists what was converted and what to check by hand. The album and chapter menu are not migrated yet.

コマンドパレット（または「開発環境」ビューの `...` メニュー）から **「AIRNovel プロジェクトを取り込む」** を実行します。AIRNovel のプロジェクトフォルダ、エンジン（SKYNovel / BlueSNovel）、画面サイズ（4:3 のまま 1440x1080、または元のサイズ）、作成先を選びます。何を変換し、何を手で確かめるかは、レポート（`airnovel-report.md`）に出ます。アルバムと章メニューは、まだ移行しません。

---
## Masking scripts and images / シナリオと画像の伏せ字化

The **Mask scripts and images** switch (Debug tab of the project settings) replaces the text of your scripts with placeholder characters, backgrounds with a gray plate showing the file name, and standing pictures with gray silhouettes. Use it when you want to show a project to someone, or to an AI tool, without showing the story or the art. Tags are not changed, and edits to tags are kept when you switch it off.

- The originals are stored RC4-encrypted in `src/mask_vault/`, **together with the key**. This keeps them out of sight; it does not keep them secret
- The originals can still be read from Git history, build outputs and VSCode's local history
- Japanese text inside tags (`text=` attributes and so on), labels and file names is not masked
- **Try it on a copy of your project first**

設定画面の「デバッグ」タブの【シナリオと画像を伏せ字にする】は、シナリオの本文を代わりの文字に、背景をファイル名入りの灰色の板に、立ち絵を灰色のシルエットに置き換えます。物語や絵を見せずに、作品を人や AI ツールに見てもらいたい時に使います。タグは変えず、伏せ字の間に直したタグは、OFF にした後も残ります。

- 原本は `src/mask_vault/` に RC4 で暗号化して置きます。**鍵も同じ場所です**。目に入らないようにするためのもので、秘密は守れません
- Git の履歴、ビルド出力、VSCode のローカル履歴からは、原本を読めます
- タグの中の日本語（`text=` 属性など）、ラベル、ファイル名は、伏せ字になりません
- **最初は、複製したプロジェクトで試してください**

詳しくは / Details: [tools/mask/README.md](https://github.com/famibee/bluesnovel-vsce/blob/master/tools/mask/README.md)

---
## After installing this extension ... / この拡張機能をインストールしたら……。
 Next, let's download and unzip the sample project, and open the folder with VSCode!

　次はサンプルプロジェクトをダウンロード・解凍し、VSCodeで【フォルダを開く】してみましょう！
- [BlueSNovel sample project「桜の樹の下には」](https://github.com/famibee/tmp_blues)
- [SKYNovel sample project「桜の樹の下には」](https://github.com/famibee/tmp_esm_uc)

# List of Functions / 機能一覧
- [Import an AIRNovel project / AIRNovel プロジェクトの取り込み](#import-an-airnovel-project--airnovel-プロジェクトの取り込み)
- [Masking scripts and images / シナリオと画像の伏せ字化](#masking-scripts-and-images--シナリオと画像の伏せ字化)
- [Activity Bar / アクティビティバー](#activity-bar--アクティビティバー)
- [Startup timing / 起動タイミング](#startup-timing--起動タイミング)

- [Syntax Highlight / シンタックスハイライト](#syntax-Highlight--シンタックスハイライト)
- [Diagnostic function](#diagnostic-function) / [診断機能](#診断機能)
- [Coding assistance](#coding-assistance) / [コーディング補助](#コーディング補助)
- [Outline view and symbol search](#outline-view-and-symbol-search) / [アウトライン表示とシンボル検索](#アウトライン表示とシンボル検索)
- [Reference search palette / リファレンス検索パレット](#Reference-search-palette--リファレンス検索パレット)
- [Overview of Macros, Declaration of Types of Arguments](#overview-of-macros-declaration-of-types-of-arguments) / [マクロの概要説明と引数の型宣言](#マクロの概要説明と引数の型宣言)

- [Debugger](#Debugger) / [デバッガー](#デバッガー)
- [shortcut key / ショートカットキー](#shortcut-key--ショートカットキー)

- [Font size optimization / フォントサイズ最適化](#font-size-optimization--フォントサイズ最適化)
- [Automatic icon creation / アイコン自動作成](#automatic-icon-creation--アイコン自動作成)


---
## Activity Bar / アクティビティバー
- Add Activity Bar to provide various information and useful functions.
	- Activity Barを追加し、各種情報や便利機能を提供します。

	> ![](src/img/activity_bar.png)

---
- Check for library and template updates
	- Pop-up announcement at the bottom right (if there is an update).
	- Various version display, automatic update with one [Base update] button.
	- Various functions such as "Run: browser version" can be performed with a single button.
- ライブラリやテンプレートの更新チェック
	- （更新があれば）右下にポップアップ告知
	- 各種バージョン表示、【ベース更新】ボタン一つで自動更新
	- 「起動：ブラウザ版」など、各種機能もボタン一つで

> ![](src/img/updchk0.jpg)


---
## Startup timing / 起動タイミング
- Documents in the language skynovel are now displayed.
	- 言語 skynovel のドキュメントが表示された
- doc/prj/prj.json exists in the opened folder.
	- 開いたフォルダに doc/prj/prj.json が存在する
- The development environment view is displayed.
	- 開発環境ビューが表示された


---
## Syntax Highlight / シンタックスハイライト
- Easy color coding of .sn script files.
	- .sn スクリプトファイルを見やすく色分け

> ![](src/img/syntax_highlight.png)


---
## Diagnostic function
> ![](src/img/diag.png)

- error indication
	- Predefined tag and same name macro definition
	- Duplicate macro definitions in the same script/different scripts
	- Duplicate label names in the same script
	- When files with the same file name exist in separate folders
		- From the unique specifications of the novel game engine "Kirikiri". Specifications for searching files without specifying a storage folder
	- If the attribute type is as follows, an error is displayed if it does not exist in the project (however, variable values and string processing cannot be checked)
		- layer name
		- character layer name
		- image layer name
		- script file name
		- image file name
		- audio file name
		- HTML file name
		- difference name
		- frame name
		- character appearance production name
		- Text erase effect name
		- label name (for scripts)
	> ![](src/img/diag_keyword.png)
	- When the attribute type is [CSS style] and the file with the same name as the font name specified in [font-family] does not exist in the project
	- If the attribute type is one that does not exist in SKYNovel
		- event name
		- easing name
		- blend mode name
	- If the attribute value is duplicated in the next tag (duplicate declaration)
		- [macro name] ... macro definition (existing)
		- [add_face name] ... difference name
		- [add_lay layer] ... layer definition
		- [add_frame id] ... frame definition
		- [ch_in_style name] ... character appearance definition
		- [ch_out_style name] ... character erasure effect definition
		- [char2macro name] ... single character macro definition
	- warning display
		- When using an undefined macro
		- When the line break tag exceeds 64 lines (because there is a risk of forgetting to close the tag)
	- Information display
		- If there are unused macros
			- [macro] Suppress warnings by adding nowarn_unused=true when defining (macro that does not have to be used)
- Inlay tips
	- Enumerates script names to be called when a wildcard is specified for fn in [call]
	> ![](src/img/inlay_call_wc.png)


> Undefined macro and unused macro errors are often misspelled, and the error disappears on the spot when corrected.
	> ![](src/img/unused_macro0.png)
	> ![](src/img/unused_macro1.png)


## 診断機能
> ![](src/img/diag.png)

- エラー表示
	- 定義済みのタグと同名マクロ定義
	- 同一スクリプト・別スクリプトでのマクロ定義重複
	- 同一スクリプト内でのラベル名重複
	- 別々のフォルダに同じファイル名のファイルが存在する場合
		- ノベルゲームエンジン「吉里吉里」特有の仕様より。格納フォルダを指定しなくてよいファイル検索を行うための仕様
	- 属性の型が次の場合、プロジェクトに存在しない場合にエラー表示（ただし変数値や文字列加工はチェック不能）
		- レイヤ名
		- 文字レイヤ名
		- 画像レイヤ名
		- スクリプトファイル名
		- 画像ファイル名
		- 音声ファイル名
		- HTMLファイル名
		- 差分名称
		- フレーム名
		- 文字出現演出名
		- 文字消去演出名
		- ラベル名（スクリプトに対して）
	> ![](src/img/diag_keyword.png)
	- 属性の型が【CSS style】の場合、【font-family】に指定されたフォント名と同名ファイルがプロジェクトに存在しない場合
	- 属性の型が次の場合、SKYNovelに存在しないものの場合
		- イベント名
		- イージング名
		- ブレンドモード名
	- 次のタグにおいて、属性値が重複していた場合（重複宣言）
		- [macro name]			... マクロ定義（既存）
		- [add_face name]		... 差分名称
		- [add_lay layer]		... レイヤ定義
		- [add_frame id]		... フレーム定義
		- [ch_in_style name]	... 文字出現演出定義
		- [ch_out_style name]	... 文字消去演出定義
		- [char2macro name]		... 一文字マクロ定義
- 警告表示
	- 未定義マクロを使用時
	- 改行タグが 64 行を超えた場合（タグ閉じ忘れの恐れが多いので）
- 情報表示
	- 未使用のマクロがある場合
		- [macro]定義時に nowarn_unused=true を追加すると、警告を抑制する（使われなくても構わないマクロ）
- インレイヒント
	- [call]で fnにワイルドカード指定した場合、コール対象のスクリプト名を列挙
	> ![](src/img/inlay_call_wc.png)


> 未定義マクロや未使用マクロエラーはスペルミスの場合が多く、修正すればその場でエラーが消滅します。
	> ![](src/img/unused_macro0.png)
	> ![](src/img/unused_macro1.png)


---
## Coding assistance
- Hover
	- Definition information display (tags, macros)
		> ![](src/img/hover_tag.png)
		> ![](src/img/hover_macro.png)
	- Display thumbnail image and vertical/horizontal size when attribute type is [image file name]
		> ![](src/img/hover_pic.png)
		- "View Files" link. Open image in VSCode
		- Show in Sidebar link. Display and select images in VSCode explorer
		- Open Folder link. Open a folder containing image files in your OS
- Auto completion
	- Tag name (Start by typing "[".)
	> ![](src/img/auto_comp_tag.png)
		- Some tags also show usage examples.
		> ![](src/img/auto_comp_tag_detail0.png)
		> ![](src/img/auto_comp_tag_detail1.png)
	- Attribute (With attribute description)
		- Enter " " in [] to start the program.
		> ![](src/img/auto_comp_attr.png)
	- Attribute value (With attribute description)
		- Type "=" immediately after the attribute name in [] to start.
		> ![](src/img/auto_comp_val.png)
- Snippet completion
- Jump to definition / Show definition here (Tag, Macro, Plugin definition tag)
	- (Use F12 key to go back and forth between macro definition and macro usage)
	> ![](src/img/rmenu_peek.png)
	> ![](src/img/rmenu_def.png)
- Jump to reference / Show reference here (Tag, Macro, Plugin definition tag)
	> ![](src/img/rmenu_ref.png)
- Rename symbol (Macro name, Plugin definition tag)
	- (also activated by the F2 key)
	> ![](src/img/rename_plugin_tag.png)

## コーディング補助
- ホバー
	- 定義情報表示（タグ、マクロ）
		> ![](src/img/hover_tag.png)
		> ![](src/img/hover_macro.png)
	- 属性の型が【画像ファイル名】の場合にサムネイル画像・縦横サイズを表示
		> ![](src/img/hover_pic.png)
		- [ファイルを見る]リンク。画像を VSCode で開く
		- [サイドバーに表示]リンク。画像を VSCode のエクスプローラーで表示・選択
		- [フォルダを開く]リンク。画像ファイルを含むフォルダを OS で開く
- コード補完
	- タグ名（「[」入力で起動）
	> ![](src/img/auto_comp_tag.png)
		- 一部のタグには使用例なども示しています
		> ![](src/img/auto_comp_tag_detail0.png)
		> ![](src/img/auto_comp_tag_detail1.png)
	- 属性名（属性の説明つき）
		- []内で「 」（半角スペース）入力すると起動
		> ![](src/img/auto_comp_attr.png)
	- 属性値名（属性の説明つき）
		- []内で属性名直後に「=」入力すると起動
		> ![](src/img/auto_comp_val.png)
- タグ入力時にスニペット挿入
- 「定義へ移動」「定義をここに表示」
	- （F12キーでマクロ定義とマクロ使用箇所を行ったり来たりできます）
	> ![](src/img/rmenu_peek.png)
	> ![](src/img/rmenu_def.png)
- 「参照へ移動」「参照をここに表示」
	> ![](src/img/rmenu_ref.png)
- 「シンボルの名前変更」
	- （F2キーでも起動）
	> ![](src/img/rename_plugin_tag.png)


---
## Outline view and symbol search
### outline display
[View] - [Open View...] to display a list of symbols contained in the currently displayed file.
- Symbols are "labels, macro definitions, text, and partial tags (those involved in conditional branching and processing flow changes).
	- [jump]
	- [call]
	- [event]
	- [button]
	- [link]
	- [s]
	- [if]
	- [elsif]
	- [else]

 Select a symbol from the list and press the Enter key to go to that symbol.

 For example, the template would look something like this

- main .sn is prefixed by [event] system and [button] in the title.
	> ![](src/img/docsbl_0main.png)

- sub .sn has a lot of macro definitions
	> ![](src/img/docsbl_1sub.png)

- The text is text-centric
	> ![](src/img/docsbl_2ss000.png)

- Although it is not included in the template, even if [if]-type tags and text are complexly intertwined
	> ![](src/img/docsbl_3ifs.png)


### Symbol Search
 Press the following keys to see a list of symbols in the file you are viewing.

|mac	|windows	|
--|--
|command + shift + o	|Ctrl + Shift + o	|
|Or command + p followed by @	|Or Ctrl + p followed by @	|

 If you continue typing ":", it will be sorted by category, such as label or macro definition.
 You can also select a symbol and press Enter to go to that symbol.
	> ![](src/img/docsbl_4search.png)


## アウトライン表示とシンボル検索
### アウトライン表示
【表示】-【ビューを開く...】から【アウトライン】を選ぶと、表示中のファイルに含まれるシンボル一覧が表示されます。
- シンボルとは「ラベル、マクロ定義、テキスト、一部タグ（条件分岐と処理の流れ変更に関わるもの）」のことです。
	- [jump]
	- [call]
	- [event]
	- [button]
	- [link]
	- [s]
	- [if]
	- [elsif]
	- [else]

　一覧からシンボルを選択し、Enterキーを押すとそのシンボルに移動します。

　例えばテンプレートでは以下のような表示になります。

- main .sn は最初の方に[event]系、タイトルの[button]がならぶ
	> ![](src/img/docsbl_0main.png)

- sub .sn はマクロ定義がずらり
	> ![](src/img/docsbl_1sub.png)

- 本文だとテキスト中心
	> ![](src/img/docsbl_2ss000.png)

- テンプレートには含まれませんが、[if]系タグとテキストが複雑に絡み合っていてもこのとおり
	> ![](src/img/docsbl_3ifs.png)


### シンボル検索サポート
　以下のキーを押すと、表示しているファイル内のシンボルの一覧が表示されます。

|mac	|windows	|
--|--
|command + shift + o	|Ctrl + Shift + o	|
|もしくは command + p のち @	|もしくは Ctrl + p のち @	|

　続けて「:」をタイプすると、ラベルやマクロ定義等のカテゴリごとにソートされます。
　こちらもシンボルを選択し、Enterキーを押すとそのシンボルに移動します。
	> ![](src/img/docsbl_4search.png)


---
## Reference search palette / リファレンス検索パレット
	Open the API reference with the following steps
		コマンドパレットからリファレンスを参照できる
	The Reference search pallet to open API references
		次の手順でAPIリファレンスを開けます。

[![Reference search](https://blog-imgs-123.fc2.com/f/a/m/famibee/190204ref_search.gif)](https://www.youtube.com/watch?v=uIkWnAGBkGM "Reference search")

1. press Ctrl+Shift+P to open the command palette.
	1. Ctrl+Shift+Pを押してコマンドパレットを開きます。

> ![](src/img/ref_search0.jpg)

2. Execute the command "SKYNovel: Open reference search palette" (shown as "BlueSNovel: ..." in BlueSNovel projects).
	2. 「SKYNovel: Open reference search palette」というコマンドを実行します（BlueSNovel プロジェクトでは「BlueSNovel: ...」と表示されます）。

> ![](src/img/ref_search1.jpg)

3. type the tag name you want to open the reference and press Enter to open the web manual.
	3. リファレンスを開きたいタグ名を入力し、EnterでWebのマニュアルを開きます。

> ![](src/img/ref_search2.jpg)


---
## Overview of Macros, Declaration of Types of Arguments
- In the [macro] definition, you can describe the outline of the macro, the explanation of the arguments, and the detailed explanation.

	With such a definition,
	> ![](src/img/def_macro.png)

	Coding assistance such as hints can be received by hover etc.
	> ![](src/img/hover_macro.png)

- Available Coding Assistance (Excerpt)
	- Reference Search Palette ([Command Palette]-[Open Reference Search Palette])
	- Outline (displayed in [Outline View](https://dev.classmethod.jp/articles/vscode-new-side-panel/))
	- Mouse hover (hover mouse cursor over tag/macro name)
		- Too many attribute values ​​are inconvenient, so omit more than a certain number
	- Code completion function (input candidates displayed when entering [, = or single-byte spaces in scripts)
	- Argument description (hover displayed when [ or = or half-width space is entered in the script)

- format
	- sum attribute for macro summary description, detail attribute for macro detailed description
		- These can contain [\n] characters
			- In situations where only one line can be displayed, [\n] display up to the front
			- In hover tips that can display multiple lines, line breaks are displayed.

	- Others are descriptions of each attribute value. It is characterized by starting with [%]. Break down and explain the elements
		> Example) %no_voice_stop?='Boolean|false|true does not fade out the voice (sound effect of buffer name "voice") after page break'
	- [%]
		- Only in the [macro] tag, an attribute starting with "%" indicates a description of the attribute with the same name as the argument when using that macro
		- As you can see, it follows the variable name when defining the macro. (same as mp:~)
	- [no_voice_stop]
		- attribute name
			- [Digression] Since SKYNovel 1.36.0, kanji and hiragana can be used for attribute names
	- 【?】
		- ellipsis
		- Writing ? indicates that it is an [optional attribute].
		- Mandatory attributes without ?.
			- [Digression] Same meaning as "?", which means an optional property in TypeScript
	- [=]
	- [Boolean|false| If true~]
		- Attribute values ​​are other items. Values ​​are multiple items separated by |
		- [Boolean]
			+ 1 item: Range/Type
			+ An example is a "Boolean" that has a value of only true or false.
			+ [String] [Number] etc. Looking at the tag reference is helpful.
		- [false]
			+ Two items: Default value
			+ This item itself may be omitted, but use [||] notation
		- [If true]
			+ Three items: Overview


## マクロの概要説明と引数の型宣言
- [macro]定義で、マクロの概要や引数の説明や詳細説明を記述できる

	このような定義をすると、
	> ![](src/img/def_macro.png)

	ホバーなどでヒントなどのコーディング補助が受けられる
	> ![](src/img/hover_macro.png)

- 受けられるコーディング補助（抜粋）
	- リファレンス検索パレット（【コマンドパレット】-【リファレンス検索パレットを開く】）
	- アウトライン（[アウトラインビュー](https://dev.classmethod.jp/articles/vscode-new-side-panel/)に表示）
	- マウスホバー（タグ・マクロ名あたりにマウスカーソルを重ねる）
		- 属性値が多すぎると逆に不便なため、一定数以上は省略する
	- コード補完機能（スクリプト中で [ や = や半角空白入力時に表示される入力候補）
	- 引数の説明（スクリプト中で [ や = や半角空白入力時に表示されるホバー）

- 書式
	- マクロ概要説明の sum 属性、マクロ詳細説明の detail 属性
		- これらは【\n】文字を入れる事ができる
			- 一行しか表示できない状況では【\n】手前までの表示
			- 複数行表示可能なホバーチップスなどでは、改行して表示する

	- その他は属性値それぞれの解説。【%】で始まるのが特徴。要素を分解して解説する
		> 例）%no_voice_stop?='Boolean|false|trueなら改ページ後、音声（バッファ名「音声」の効果音）をフェードアウトしない'
	- 【%】
		- [macro]タグでのみ、「%」で始まる属性は、そのマクロ使用時引数の同名属性解説を示す
		- その見た目通り、マクロ定義時の変数名に沿っている。（mp:〜 と同様）
	- 【no_voice_stop】
		- 属性名
			- 【余談】SKYNovel 1.36.0 以降は漢字や平仮名なども属性名に使用できる
	- 【?】
		- 省略記号
		- ? を書くと【省略可能な属性】であると示す。
		- ? を書かないと必須属性。
			- 【余談】TypeScriptの省略可能なプロパティを意味する「?」と同様の意味合い
	- 【=】
	- 【Boolean|false|trueなら〜】
		- 属性値はその他の項目。値は | で区切られた複数の項目になっている
		- 【Boolean】
			+ 一項目：値域・型
			+ 例は true か false のみの値を持つ「Boolean」が指定されている。
			+ 他に【String】【Number】など。タグリファレンスを眺めると参考になる。
		- 【false】
			+ 二項目：省略時の値
			+ この項目そのものも省略してもよいが、【||】表記にする
		- 【trueなら〜】
			+ 三項目：概要


---
## Debugger
- You can debug like a high-level programming language with VSCode, including step-in breakpoints.
	- (If you've never used a debugger in VSCode, the following documentation may be a bit helpful)
		[Debugging in Visual Studio Code](https://code.visualstudio.com/docs/editor/debugging#_debug-actions)
	- Currently, only unpackaged and debug-launched apps can be debugged.


- [Debugger Function Overview](#Debugger-Function-Overview)
	- [Automatically launch and connect the app and browser versions](#Automatically-launch-and-connect-the-app-and-browser-versions)
	- [About the Debug Button Bar](#About-the-Debug-Button-Bar)
	- [breakpoint stop](#breakpoint-stop)
		- [(A) line breakpoint](#a-line-breakpoint)
		- [(B) conditional breakpoint](#b-conditional-breakpoint)
		- [(C) hit-count breakpoint](#c-hit-count-breakpoint)
		- [(D) data breakpoint](#d-data-breakpoint)
		- [(E) function breakpoint](#e-function-breakpoint)
	- [Variable View](#Variable-View)
	- [Watching View](#Watching-View)
	- [call stack view](#call-stack-view)
	- [Debugging Console REPL](#Debugging-Console-REPL)
- [Hovering over a variable while stopped displays the value](#Hovering-over-a-variable-while-stopped-displays-the-value)
- [The ability to move back the breakpoint on a blank or comment-only line at the start of a debug](#The-ability-to-move-back-the-breakpoint-on-a-blank-or-comment-only-line-at-the-start-of-a-debug)


---
## デバッガー
- ステップイン・ブレークポイントなど、VSCode で高級プログラム言語のようなデバッグが可能です。
	- （VSCode でのデバッガーを使用したことがない方は、以下のドキュメントが少し参考になるかも）
		[Visual Studio Codeでデバッグする](https://webdesign.vdlz.xyz/Editor/VSCode/Doc/Editor/Doc005_Debugging.html)（内容はやや古いが邦訳）
	- 現在デバッグできるのは、非パッケージ化・デバッグ起動アプリのみです。
	- 旧テンプレート（webpack 版、エンジン `@famibee/skynovel` 2.0.x）のプロジェクトでは、デバッガに接続できません。新しいテンプレート（Vite 版）が必要です。

- [デバッガー機能概要](#デバッガー機能概要)
	- [アプリ・ブラウザ版の起動と接続を自動で](#アプリブラウザ版の起動と接続を自動で)
	- [デバッグボタンバーについて](#デバッグボタンバーについて)
	- [ブレークポイント停止](#ブレークポイント停止)（通ったら、タグや&変数操作処理前にブレーク）
		- [(A) 行ブレークポイント](#a-行ブレークポイント)
		- [(B) 条件式ブレークポイント](#b-条件式ブレークポイント)（条件式が真なら、（略）処理前にブレーク）
		- [(C) ヒットカウントブレークポイント](#c-ヒットカウントブレークポイント)（ｎ回以上通ったら、（略）処理前にブレーク）
		- [(D) データブレークポイント](#d-データブレークポイント)（変数値が変化したときにブレーク）
		- [(E) 関数ブレークポイント](#e-関数ブレークポイント)（指定したタグやマクロが呼ばれる直前にブレーク）
	- [変数ビュー](#変数ビュー)（スクリプト実行位置の変数値を表示）
	- [ウォッチ式ビュー](#ウォッチ式ビュー)
	- [コールスタックビュー](#コールスタックビュー)
	- [デバッグコンソールREPL](#デバッグコンソールREPL)（Read-Eval-Print Loop）、ブレーク時に式を手入力して値を調べられる
- [停止中、変数にホバーすると値を表示](#停止中変数にホバーすると値を表示)
- [デバッグ開始時、空白やコメントのみの行に指定されたブレークポイントを後ろにずらす機能](#デバッグ開始時空白やコメントのみの行に指定されたブレークポイントを後ろにずらす機能)


---
## Debugger Function Overview

### Automatically launch and connect the app and browser versions

1. Click the pause symbol (vertical bar in a triangle) that appears when you place the mouse cursor over [Launch: App Version].

	> ![](src/img/dbg_actber_run1a.png)

	(If you are using the browser version, click the pause symbol on the [Launch: Browser Version].

	> ![](src/img/dbg_actber_run1b.png)

2. the application version starts and stops at the beginning of the script (main.sn, the first digit of the first line).

	A band cursor, pentagon stop mark, and debug button bar appear on the stop line.
The call stack view will also show [main.sn 1:1]

	> ![](src/img/dbg_actber_run2.png)

### About the Debug Button Bar
	You can run through the tags and & assignment grammars one step at a time, or you can skip to a break point (see below).
	You can even skip to the breakpoint (see below).

> ![](src/img/dbg_actber_run3.png)

	1. Continue (F5 key)/Pause (F6 key)
		Continue ... Skip to breakpoint (waiting for events such as ka[l][p][s])
		Pause ... Pause (usually when waiting for an event)
	2. Step over (F10 key)
		If you're a macro, don't go inside, skip to the outside.
	3. Step-in (F11 key)
		If it's a macro, go inside. Otherwise, step over.
	4. Step out (Shift + F11)
		Skip from inside the macro until you get out. Otherwise, step over.
	5. restart button (Shift + Ctrl + F5 keys)
		Resume from the beginning of the game engine.
	6. stop (Shift + F5 key)
		Stop the debugger and the app, or quit debugging (stop each of the two)

### breakpoint stop
	Stops the break before processing tag and & variable operations. There are five types as follows.

### (A) line breakpoint
	If you click on the left side of the line number, the mark with a red circle will appear.
	The execution process of the game engine stops when it passes through there.

	It also appears in the breakpoint view.
	Breakpoints can be deleted, but you can also uncheck the checkbox to temporarily disable the breakpoint.

> ![](src/img/dbg_bp0.png)

### (B) conditional breakpoint
	If the conditional expression is true, then (abbreviated) break before processing

1. right-click on the breakpoint and select

	> ![](src/img/dbg_bp1.png)

2. Selecting 【Expressions】 from 【Editing】 allows you to enter a conditional expression.

	When passing through, it only breaks if the conditional expression is true.

	> ![](src/img/dbg_bp2.png)

### (C) hit-count breakpoint
	If it passes more than n times, it breaks before processing.

1. if you select [Hit Count] from [Edit]

	> ![](src/img/dbg_bp10.png)

2. You can enter the hit count of "How many times do you want to break here?".

	> ![](src/img/dbg_bp11.png)

### (D) data breakpoint
	Break when the value of the variable is changed

	When you right-click on a variable in the Variable View and click on "Suspend when the value is changed," you can change the value of the variable by clicking on "Stop". Change Breakpoints] is added.
	(In the case of tmp variable, it is not displayed in the variable view because the variable does not exist unless something is assigned. (e.g. "I'll be back")

> ![](src/img/dbg_bp_valchg0.png)

### (E) function breakpoint
	Break just before the specified tag or macro is called

1. If you press the "+" button in the breakpoint view and enter a tag or macro name, you will be able to see the following information

	> ![](src/img/dbg_bp_fnc0.png)

2. Break at all points just before it is called.

	> ![](src/img/dbg_bp_fnc1.png)

### Variable View
	Display variable values of the script execution position

1. You can check the contents of the variable.

	> ![](src/img/dbg_varview0.png)

2. It is possible to change the value of a variable by inputting it manually while the program is stopped.
	- However, a variable name that begins with "const.〜" cannot be changed.
	- In addition, some variables whose variable names begin with "sn.˜" can be changed by the game engine. If you change it, it will be fixed at the input value.

		> ![](src/img/dbg_varview1.png)
		> ![](src/img/dbg_varview2.png)

### Watching View
	If you register a variable or an expression, it will be displayed.
	If you register a variable or expression that you want to see how it changes, it will be highlighted whenever it changes.
	You can also register variables that do not (yet) exist. It will be displayed as 【null】.

> ![](src/img/dbg_watch0.png)

### call stack view
	Displays the break, step, etc. stop position.
	If it is in a macro, it shows the call hierarchy.

> ![](src/img/dbg_callstackview0.png)

### Debugging Console REPL
	Read-Eval-Print Loop, which allows you to look up the value by manually entering an expression on a break.

> ![](src/img/dbg_repl0.png)

## Hovering over a variable while stopped displays the value
	Normal hovering in tag and macro definition display is temporarily disabled

> ![](src/img/dbg_hovervar0.png)

## The ability to move back the breakpoint on a blank or comment-only line at the start of a debug

> ![](src/img/dbg_bp_move0.png)



## デバッガー機能概要
### アプリ・ブラウザ版の起動と接続を自動で

1. 【起動：アプリ版】にマウスカーソルをのせると出てくる、一時停止マーク（三角に縦棒）をクリック

	> ![](src/img/dbg_actber_run1a.png)

	（ブラウザ版なら【起動：ブラウザ版】の一時停止マークをクリック）

	> ![](src/img/dbg_actber_run1b.png)

2. アプリ版が起動し、スクリプト冒頭（main.sn、1行目の1桁目）で停止します。

	停止行に帯カーソルと五角形の停止マーク、デバッグボタンバーが現われ、
	コールスタックビューにも【main.sn 1:1】と表示されます。

	> ![](src/img/dbg_actber_run2.png)

### デバッグボタンバーについて
	タグや&代入文法を１ステップとして、一つずつ実行したり出来ます。
	ブレークポイント（後述）までスキップすることもできます。

> ![](src/img/dbg_actber_run3.png)

	1. 続行（F5 キー） / 一時停止（F6 キー）
		続行 ... ブレークポイント（か[l][p][s]などイベント待ち）までスキップ
		一時停止 ... 一時停止する（ふつうイベント待ちで押せるようになる）
	2. ステップオーバー（F10 キー）
		マクロなら中へ入らず、外に出たところまでスキップ
	3. ステップイン（F11 キー）
		マクロなら中へ入る。それ以外はステップオーバー
	4. ステップアウト（Shift + F11 キー）
		マクロ内から外に出るまで飛ばす。それ以外はステップオーバー
	5. 再起動ボタン（Shift + Ctrl + F5 キー）
		ゲームエンジン冒頭から再開する
	6. 停止（Shift + F5 キー）
		デバッガーやアプリを停止、デバッグ終了（２つそれぞれを停止して下さい）

### ブレークポイント停止
	タグや&変数操作処理前にブレーク停止する機能。次の五種類があります。

### (A) 行ブレークポイント
	行番号の左をクリックすると赤丸マークの目印が付きます。
	ゲームエンジンの実行処理がそこを通ると停止します。

	ブレークポイントビューにも表示されます。
	ブレークポイントは削除もできますが、チェックボックスを外すと一時的にブレークしないようにできます。

> ![](src/img/dbg_bp0.png)

### (B) 条件式ブレークポイント
	条件式が真なら、（略）処理前にブレーク

1. ブレークポイントを右クリックし、

	> ![](src/img/dbg_bp1.png)

2. 【編集】から【式】を選択すると、条件式を入力できます。

	ここを通る際、条件式が真である場合のみブレークします。

	> ![](src/img/dbg_bp2.png)

### (C) ヒットカウントブレークポイント
	ｎ回以上通ったら、（略）処理前にブレーク

1. 【編集】から【ヒットカウント】を選択すると、

	> ![](src/img/dbg_bp10.png)

2. 「ここを何回目に通ったときにブレークするか」のヒットカウント回数を入力できます。

	> ![](src/img/dbg_bp11.png)

### (D) データブレークポイント
	変数値が変化したときにブレーク

	変数ビューの変数を右クリックし、【値が変更されたときに中断】をクリックすると、【変数値変更ブレークポイント】が追加されます。
	（tmp変数の場合はなにか代入しないと変数が存在しないため、変数ビューに表示されません）

> ![](src/img/dbg_bp_valchg0.png)

### (E) 関数ブレークポイント
	指定したタグやマクロが呼ばれる直前にブレーク

1. ブレークポイントビューで「＋」ボタンを押し、タグやマクロ名を入力すると、

	> ![](src/img/dbg_bp_fnc0.png)

2. それが呼び出される直前、すべての箇所でブレークします。

	> ![](src/img/dbg_bp_fnc1.png)

### 変数ビュー
	スクリプト実行位置の変数値を表示

1. 変数の内容を確認できます。

	> ![](src/img/dbg_varview0.png)

2. 【値の設定】停止中、手入力で変数値変更が可能です。
	- ただし変数名が「const.〜」で始まる変数は変更不可です。
	- また変数名が「sn.〜」で始まる変数はゲームエンジンが変化させるものがあり、それを変更すると入力値で固定されてしまいます。

		> ![](src/img/dbg_varview1.png)
		> ![](src/img/dbg_varview2.png)

### ウォッチ式ビュー
	変数や式を登録しておくと、表示されます。
	様子を見たい変数や式を登録しておくと、変化するたびに強調表示されます。
	（まだ）存在しない変数も登録しておけます。（【null】と表示されます）

> ![](src/img/dbg_watch0.png)

### コールスタックビュー
	ブレークやステップなどの停止位置を表示します。
	マクロ内なら呼び出し階層を表示します。

> ![](src/img/dbg_callstackview0.png)

### デバッグコンソールREPL
	（Read-Eval-Print Loop）、ブレーク時に式を手入力して値を調べられる

> ![](src/img/dbg_repl0.png)

### 停止中、変数にホバーすると値を表示
	タグやマクロ定義表示の通常ホバーは一時無効になる

> ![](src/img/dbg_hovervar0.png)

### デバッグ開始時、空白やコメントのみの行に指定されたブレークポイントを後ろにずらす機能

> ![](src/img/dbg_bp_move0.png)


---
## shortcut key / ショートカットキー
- normal condition / 通常状態

	| Key	| Func	| 機能	|
	| - | - | - |
	| F2	| rename the macro	| マクロ名変更	|
	| F5	| Activate debug function	| デバッグ機能起動	|
	| F9	| Switching Breakpoints	| ブレークポイントの切り替え	|
	| F12	| 定義へ移動、定義をここに表示	| Go to definitions, and view definitions here	|

- Debugger running / デバッガー実行中

	| Key	| Func	| 機能	|
	| - | - | - |
	| F5	| Continue	| 続行	|
	| F6	| Pause	| 一時停止 |
	| F10	| Step over	| ステップオーバー |
	| F11	| Step-in	| ステップイン |
	| Shift + F11	| Step out	| ステップアウト |
	| Shift + Ctrl + F5	| restart button	| 再起動ボタン |
	| Shift + F5	| stop	| 停止 |


---
## Font size optimization / フォントサイズ最適化
### (font size) Minimize the necessary / （フォントサイズを）必要最小限にする
- [設定]画面-[パッケージ]の【必要最小限にする】
	- 有効にすると、最低限の文字グリフを含んだフォントファイルを生成・差し替える
	- 無効にすると、フルサイズのフォントファイルをコピーする
	- フォント情報、一覧や削減サイズなどを表示

> ![](src/img/doc_fontopt10.png)

### Automatic copying of font files / フォントファイルを自動コピー
- フォントは以下の場所からサーチしてプロジェクト（doc/prj/script/ 下）にコピーする
	- プロジェクト内（src/font/ 下）に開発者が自発的に置いたファイル
	- OS（ユーザー別）へのインストール済みフォント
	- OS（ユーザー共通）へのインストール済みフォント
	- どこにも無い場合は、VSCode の【問題】パネルにエラー表示

> ![](src/img/doc_fontopt20.png)

### Specify and use fonts in your project / プロジェクトでフォントを指定し、使用する
- プロジェクトでフォント名を指定する。以下のパターンがある
	- [設定]画面：[テンプレ]-[デフォルトフォント] でデフォルトとなるフォント名
		- 実体は doc/prj/*/setting.sn の変数 def_fonts
		- カンマ区切りで複数指定できる（このへんは CSS 同様）

> ![](src/img/doc_fontopt30.png)

		- 存在しないフォント名の場合は、【問題】パネルにエラー表示（設定画面には表示されません）

> ![](src/img/doc_fontopt32.png)

		- スクリプト：[span] タグの style属性で font-family 指定したフォント名
			- 例）[span style='font-family: KFhimajihoso; color: skyblue;']
		- スクリプト：[span] タグの style属性で font-family を指定しないと、デフォルトフォントを指定したものとする（簡単にデフォルトフォントに戻す手段）
			- 例）[span]

> ![](src/img/doc_fontopt36.png)

		- 本文でフォントが適用され表示されます。
			- 以下の例では【下に──は（赤領域の文字）】が「ＫＦひま字細」フォント、
			- それ以外の文字は「IPAex明朝」フォントとなる

> ![](src/img/doc_fontopt39.png)


---
## Automatic icon creation / アイコン自動作成
- Just prepare "build/icon.png" and it will automatically generate ".ico" file for Windows and ".icns" file for macOS.
	- 「build/icon.png」を準備するだけで、Windows 用の「.ico」ファイル、macOS 用の「.icns」ファイルを自動生成します。
> ![](src/img/gene_icon.png)


---
- Automatically Update prj/path.json
- ファイル増減を監視して prj/path.json に自動更新


---
- Automatically Create SpriteSheet's json from images
	+ ex) breakline.5x20.png -> breakline.json
	+ It is meaningless and OK. Because it is internal processing.
- スプライトシート用json自動生成機能
	+ ex) breakline.5x20.png というファイル名の画像から breakline.json を作成
	+ 意味不明でOK、内部的な処理なので

[![Reference search](https://blog-imgs-123.fc2.com/f/a/m/famibee/190204automatically.gif)](https://www.youtube.com/watch?v=tfrkImoufU4 "Reference search")

　スプライトシートは、生成された json を指定することで画像/動画と同じように使用できます。
![auto_json.png](src/img/auto_json.png)


---
- Automatically Update core/plugin.js
	+ It is meaningless and OK. Because it is internal processing.
- プラグインフォルダ増減でビルドフレームワークに反映する機能
	+ 意味不明でOK、内部的な処理なので


---
## License ... [MIT](LICENSE)
- Font Awesome -- [Font Awesome Free License](https://fontawesome.com/license/free) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.ja))
- Other libraries -- About [MIT](https://opensource.org/licenses/mit-license.php).
- Font optimization (bundled libraries: subset-font, fontverter -- BSD-3-Clause; harfbuzzjs, wawoff2, pako, etc. -- MIT / Zlib) -- [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md)

---
## Famibee is ?
- [WebSite : 電子演劇部](https://famibee.blog.fc2.com/)
- [Github](https://github.com/famibee/bluesnovel-vsce)
- npm: [@famibee/bluesnovel](https://www.npmjs.com/package/@famibee/bluesnovel) / [@famibee/skynovel_esm](https://www.npmjs.com/package/@famibee/skynovel_esm)
- Twitter ([famibee](https://twitter.com/famibee))
