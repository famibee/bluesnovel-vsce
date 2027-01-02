## v5.2.0

シナリオと画像を、ワンタッチで伏せ字にして元に戻せるようになりました。

**シナリオと画像の伏せ字化**
- feat(settings): 設定画面の「デバッグ」タブに【シナリオと画像を伏せ字にする】スイッチを追加。本文は代わりの文字に、背景はファイル名入りの灰色の板に、立ち絵は灰色のシルエットになります
- タグは変えません。伏せ字の間のタグの追加・変更、行の分割、コメントの追加は、OFF にした後も残ります
- 原本はプロジェクトの `src/mask_vault/` に RC4 で暗号化して置きます（鍵も同じ場所です。秘密を守るためではありません）
- 初回は `sharp` パッケージを、拡張機能の保存領域へダウンロードします
- 最初は、複製したプロジェクトで試してください

**動きが変わる点**
- 伏せ字・画像や音声の最適化・暗号化の切り替えと、パッケージ作成は、どれかが動いている間は他を受け付けません

**開発**
- chore(deps): 依存パッケージを更新
- chore(lint): 整形の警告を解消
- docs(readme): 古い画像とリンクを更新

## v5.1.0

AIRNovel で作ったプロジェクトを、SKYNovel / BlueSNovel へ取り込めるようになりました。

**AIRNovel プロジェクトの取り込み**
- feat(airnovel): コマンド「AIRNovel プロジェクトを取り込む」を追加。コマンドパレットか、開発環境ビューの `...` メニューから実行します
- feat(airnovel): 移行先のエンジン（SKYNovel / BlueSNovel）と画面サイズ（4:3 のまま 1440x1080、または元のサイズ）を選べます
- feat(airnovel): タグや変数の書き方を今の形に直し、手で確かめる箇所をレポート（`airnovel-report.md`）に出します
- 暗号化していない元の素材が必要です。アルバムと章メニューは、まだ移行しません

**修正・改善**
- fix(lsp): `[lay text='it's']` のように引用符が奇数個になるタグが、読めなくなっていたのを修正（v5.0.2 で入った不具合）
- fix(lsp): 引用符内の値が `\` で終わる時や、引用符内に `]` がある時に、タグの区切りがずれるのを修正
- fix(config): `.PNG` のように拡張子が大文字の素材が、見つからなかったのを修正
- fix(l10n): ホバーと補完に日本語のまま出ていた文面を翻訳。補完の説明に `$(book)` が文字のまま出るのを修正
- fix(l10n): 日本語の画面で英語のままだった、ボタンのツールチップとデバッグ設定の説明を翻訳
- fix(setting): 画像の WebP 変換・音声のコーデック変換・フォントサイズ最適化の切り替えを、チェックボックスからスイッチの見た目に戻す
- feat(lsp): 引用符の対応が取れない値や、`]` を忘れて後ろの行のタグまで1つになった書き方を、診断で知らせる
- fix(setting): 発行者名が空白や `.`・`..` の時は、`build/installer.nsh` に仮の値を書く（アンインストール時に、他のフォルダまで消さないように）
- fix(setting): 発行者名に `"` が含まれると、著作権表示の行の書き換えで文字が崩れるのを修正
- docs(graph): `[graph]` タグで `width`・`height` を省略した時の表示サイズの説明を訂正

**開発**
- chore(deps): minimatch ほか依存パッケージを更新
- chore(lint): 何も検出しなくなっていた `eslint-plugin-jest` を削除

## v5.0.2

閉じ忘れたタグがあると、エディタの診断が終わらなくなる不具合を修正。Node.js が無くても、シナリオを書き始め、設定画面と暗号化を使えるようにしました。素材の変換で、ファイルが消えたり、変換されないまま残ったりする不具合も直しています。

**シナリオの診断**
- fix(lsp): 閉じていないタグや引用符の数が合わないタグがあると、解析が終わらず、診断や補完が止まる不具合を修正。「タグが閉じていません。引用符の対応も確認してください」と表示します
- feat(lsp): 引用符の中に改行がある属性値を、エラーにする（省略値を含む）。複数行の値は `[let_ml]` を使ってください

**Node.js が無い場合の表示**
- feat(env): Node.js / npm が無い状態を、エラーでなく注意の表示にした。無効なボタンの理由・手引き・通知に、実行とビルドに必要であることを書いた
- feat(walkthrough): 手順を「テンプレートを選ぶ」「シナリオを書く」「ゲームを実行する準備をする」の順にした
- feat(env): テンプレートのままのプロジェクトの設定画面は、Node.js が無くても自動で開く

**多言語化**
- アラビア語の診断文が、VS Code の画面で語順が崩れて見えるのを修正（`*label` などの埋め込む値を含む）
- 環境の案内の「Download Page」ボタンを多言語化
- アラビア語の画面で、字間が空くフォントと、左右が反転しない画像送りの矢印を修正
- アプリのアイコン作成に失敗した時、理由を設定画面に表示する
- feat(env): Node.js が無くても、設定画面と暗号化の切り替えを使えるようにした。画像の変換は、Node.js が無ければ実行せずに知らせる
- feat(env): Node.js / ffmpeg が無い間に置いた素材や、変えた形式・画質は、使えるようになった時に変換する（起動中に入れた場合は、開発環境の再確認ボタンで反映）
- fix(snd): ffmpeg が無い状態で音声の最適化を ON にすると、元の音声ファイルが削除されることがある不具合を修正。ffmpeg が無ければ、変換を始めずに知らせる
- fix: 素材の最適化で、変換後のファイルや、退避した元の音声ファイルが消えることがある不具合を修正
- fix: 素材の変換中に別の素材を置くと、変換されないまま残る不具合を修正
- fix(pic): 画像の変換に失敗した時は、エラーを知らせて元の画像を戻す（従来は「完了」になり、素材が退避フォルダへ移ったままだった）
- fix(snd): 音声の変換に失敗した時は、エラーを知らせて元のファイルを戻す（従来は退避フォルダへ移ったままで、通知も出ないことがあった）
- fix(crypto): 暗号化の切り替えが途中で失敗した時は、元の状態へ戻す
- fix(crypto): `doc/icon.png` が無いプロジェクトで、暗号化の切り替えが途中で止まり、表示が Off のままになるのを修正
- fix(crypto): 暗号化 ON の間に作ったアプリのアイコンが、配布物に反映されないのを修正
- fix(font): フォント最適化を途中で止めると、0 バイトの `.woff2` が残ることがあるのを修正
- fix(font): Windows で、フォント最適化のエラー文に実際のパス（ユーザー名を含む）が入るのを修正
- fix(font): フォント最適化を途中で止めた時は、元のフォントへ戻してスイッチを OFF にする（ON のままになっていた）
- fix(font): フォント最適化を OFF にする時、消せないファイルが一つあると残りも消さずに止まるのを修正
- fix(env): 音声・画像の変換し直しの途中で VS Code を閉じた時は、次に開いた時にやり直す
- テンプレート選択の画像に「1. 2. 3.」が重なって出るのを修正
- feat(l10n): 日本語のまま出ていた文面を翻訳（画像変換・立ち絵分割・フォント最適化のメッセージ、サーチパスのエラー、ベース更新後の `main.ts` の案内、診断の「値の種類」名）
- fix(lsp): 診断の「値の種類」名が、1 文字欠けて出る場合があった（「サウンドバッフ」など）のを修正
- fix(psd): `doc/prj/face/` が無いプロジェクトで、PSD の変換が途中で止まり、後の PSD も変換されないのを修正
- fix(psd): べた塗りレイヤーなど、空のマスクを持つレイヤーの画像が作られないのを修正。一部のレイヤーに問題があっても、残りは作る
- fix(psd): 立ち絵の変換が失敗・中止した時は、次の機会にやり直す

**開発**
- chore(lint): 指数関数的に遅くなる正規表現の検査（`eslint-plugin-redos`）を追加。`lint:eslint` の解析エラーを解消
- test: 字句解析の単体テストを追加
- chore(deps): minimatch・globals・rimraf・typescript-eslint を更新

## v5.0.1

「BlueSNovel をはじめる」の手順（ウォークスルー）を追加しました。VSCode の画面から vsix をインストールした直後に開き、手動では Welcome ページ（「はじめる」）から開けます。

**多言語化（10 言語：英語・日本語・簡体字・繁体字・スペイン語・韓国語・フランス語・ポルトガル語（ブラジル）・ヒンディー語・アラビア語）**
- feat(l10n): `package.json` の表示文字列（コマンド名・設定の説明・ビューの名前・ウォークスルー）を `package.nls*.json` に移して多言語化
- feat(l10n): 拡張機能本体の表示文字列（通知・進捗・ダイアログ・ツリーの項目名・デバッグ変数名など）を `vscode.l10n` で多言語化。VSCode の表示言語に合わせて切り替わる（言語パックの無い言語は英語）
- feat(l10n): 設定画面・テンプレート選択画面・環境準備の手引き・ファイル一覧（webview）を多言語化。拡張機能側が現在の言語の翻訳を html に埋め、画面側で引く
- feat(l10n): 韓国語・フランス語・ポルトガル語（ブラジル）・ヒンディー語を追加。ヒンディー語は VSCode の公式言語パックが無く、表示には言語パックが要る
- feat(l10n): アラビア語を追加（これも公式の言語パックが無い）。webview は右から左の表示（`<html dir="rtl">`、表の左右揃えは `start`/`end`）に対応
- fix(l10n): ファイル重複・ファイル名の合成文字・文字コード異常の診断が、英語の表示言語でも日本語で出ていたのを直した
- feat(l10n): 言語サーバーの診断メッセージ・ホバー・コードアクション・リンクの説明を多言語化。拡張機能が現在言語の翻訳表を初期化オプションで渡す

**ウォークスルー**
- feat(walkthrough): 3手順の画像を言語別（en/ja/zh-cn/zh-tw/es/ko/fr/pt-br。ヒンディー語・アラビア語は英語版）に用意し、`package.nls*.json` で切り替え
- feat(walkthrough): `contributes.walkthroughs` に「テンプレートを選ぶ」「開発環境を整える」「タグを調べる」の3手順を追加（日本語・英語）。「テンプレートを選ぶ」は既存のテンプレート選択画面を開く。コマンドパレットの「Welcome: Open Walkthrough...」からいつでも開ける

## v5.0.0

**Python が不要になりました。** フォント最適化を、Python の `pyftsubset`（fonttools）から、拡張機能の中で動く処理に作り替えました。Windows でも、`pip install` やインストール確認ダイアログなしで、フォント最適化が使えます。

**フォント最適化**
- feat(font)!: フォント最適化を、拡張機能に同梱した HarfBuzz（WebAssembly）で行うようにした。Python・pip・fonttools・brotli は不要
	- 処理は別スレッド（worker）で行うので、変換中も VSCode は固まりません
	- 出力は従来の `pyftsubset` と同等（縦書きなどの OpenType 機能・hinting・文字の形を保ち、サイズ差は 1% 未満）。mac・Windows、TrueType・CFF・可変フォントで、元のフォントと全文字を比較して確認しました
	- すでに導入済みの fonttools / brotli は、そのまま残ります。不要なら `pip uninstall fonttools brotli` で消せます
- feat(env): アクティビティバー【開発環境】の「fonttools」の行と、PATH への Python の `Scripts` 追加を廃止
- fix(font): フォントに無い文字の警告を、フォントの文字対応表から求めるように変更（従来は `pyftsubset` の出力を読んでいた）。改行・タブなどの制御文字は警告に出さない
- docs(readme): 「この拡張機能がユーザー環境で実行するもの」を更新。同梱する WebAssembly（`dist/harfbuzz-subset.wasm`）と、新たに同梱するライブラリのライセンス表記（`THIRD_PARTY_LICENSES.md`）を追加

**設定画面**
- fix(setting): 画像・音声・フォントの最適化の表の「削減率」が、出力と元の比（0.004 など）で出ていた件を、削減された割合（99.6% など）の表示に修正

**開発**
- chore(lint): lint を `bun lint` に切り替え。ビルドで生成される `test/**/*.mjs` を lint 対象から除外
- test: 設定画面でフォント最適化を ON/OFF する UI テストと、worker・削減率の単体テストを追加
- chore(deps): `subset-font`・`fontverter` を追加

## v4.36.9

Windows・Linux で、濁点・半濁点を分けた名前（NFD）のファイルが読めない件と、暗号化フォルダのずれを修正。

**暗号化**
- fix(crypto): 暗号化の記録（`src/diff.json`）に、濁点付きの名前のファイルが二重に載り、暗号化後のフォルダ（`doc_crypto`）にも同じ素材が二つできる件を修正
	- 以前の版で二重になったものは、VSCode で開き直すと記録だけ一つにまとまります。古い暗号化ファイルが残ることがあるので、気になる場合は `doc_crypto` を消してから開き直してください
- fix(crypto): `doc/prj/` のフォルダごと削除したとき、js・音声など画像以外の暗号化後のファイルが残って同梱される件を修正

**ファイル名**
- fix: Windows・Linux で、濁点・半濁点を分けた名前（NFD）の素材・スクリプトを、走査・暗号化・改竄検査で読めない件を修正（mac では起きません）

**設定画面（テンプレ）**
- feat(setting): `setting.sn` で同じ変数を複数回書いているとき、警告を出す（設定画面で編集しても、最初の行だけが書き換わるため）

**デバッガ**
- fix(debug): 「10.ブラウザ版」で、vite の出力に色コードが混ざる環境だと、ブラウザが開かないまま待ち続ける件を修正
	- 既存のプロジェクトの `.vscode/launch.json` は自動では直りません。`serverReadyAction` の `pattern` を `Local(?:\\x1b\\[[0-9;]*m)*:.*http://localhost:(?:\\x1b\\[[0-9;]*m)*(\\d+)` に書き換えてください

**その他**
- chore(deps): 依存を更新

## v4.36.8

画像最適化を戻すと素材が読めなくなる件、js・css の改竄検査が働いていなかった件、設定画面の「テンプレ」の不具合を修正。

**暗号化**
- fix(crypto): 画像・音声の最適化を元に戻すと、暗号化後のファイルが消え、アプリで「画像／動画ロード失敗です」などのエラーになることがある件を修正
- fix(crypto)!: BlueSNovel の暗号化アプリで、js・css の改竄検査が働いていなかった件を修正
	- 今後は、暗号化後のフォルダ（`doc_crypto`）の js・css を書き換えると起動しません（アプリ版は白い画面になります）
- fix(crypto): フォルダごと `doc/prj/` へ移し入れた素材の一部が、暗号化後のフォルダに作られない件を修正
- fix(crypto): 最適化中に退避元（`src/prj_base/`）の素材を消すと、変換後の暗号化ファイルが残って同梱される件を修正

**設定画面（テンプレ）**
- fix(setting): コメントアウトした行のほうが書き換わる件を修正
- fix(setting): `[let name=… text=…]` 形式の値を変更しても反映されない件を修正
- fix(setting): 値を空にすると、以後は変更できなくなる件を修正
- fix(setting): `const.体験版` を引用符付きで書くと、体験版と判定されない件を修正

**その他**
- chore(deps): 依存を更新（言語サーバーの `vscode-languageserver` 11 ほか）

## v4.36.7

暗号化したアプリが素材を読めなくなる件と、フォント最適化の誤警告、診断が古いまま残る件を修正。

**暗号化**
- fix(crypto): 画像・音声の最適化の切り替えや、音声コーデックの変更をした後、アプリで「画像／動画ロード失敗です」などのエラーになる件を修正
	- 以前の版でこの状態になったプロジェクトは、VSCode で開き直すと直ります
- fix(crypto): フォント最適化の切り替えや、フォント・htm などのファイル削除が、暗号化後のフォルダ（`doc_crypto`）に反映されない件を修正
	- 古いファイルが残っていると、アプリにも同梱されていました。VSCode で開き直すと取り除かれます
- fix(crypto): 画像・音声の最適化を切り替えると、`.svg`・`.flac` などの暗号化後のファイルが無くなる件を修正
- feat(crypto)!: 【デバッグ】タブの「暗号化しないフォルダ」を廃止。エンジンが暗号化していない素材を読めず、機能していませんでした
	- 指定していたプロジェクトは、開くとそのフォルダを暗号化し直します

**フォント最適化**
- fix(font): `[span]` などの `font-family` に複数のフォントを並べた場合、使用文字が二つめ以降のフォントに渡らない件を修正。「含まれない文字」の警告は、並びのどのフォントにも無い文字だけに出ます
- fix(font): 異体字セレクタに対応したフォントでも、「含まれない文字」の警告が出る件を修正
- fix(font): スクリプトから消した文字が、フォントの生成対象に残る件を修正
- fix(font): フォント名の誤りの警告が、直しても消えない・書いてもすぐには出ない件を修正

**言語サーバー（診断・補完）**
- fix(lsp): 閉じているスクリプトを外部で変更した場合や、保存せずに閉じた場合などに、診断や補完が古いままになる件を修正
- fix(lsp): 文字コードなどの警告が、一部のスクリプトで消える件を修正
- fix(lsp): フォルダを削除しても、中のファイルの文字コード警告が残る件を修正
- fix(lsp): `prj.json` を作り直す形で保存した場合に、変更が反映されない件を修正
- perf(lsp): どのスクリプトも使っていない画像・音声の追加や削除では、検証し直さないように

**その他**
- chore(env): 必要な VSCode の版を 1.150 以上に
- chore(deps): 依存を更新

## v4.36.6

ジャンプ先の指定ミスの見落としと、飛び先リンクが一部にしか付かない件を修正。

**言語サーバー（診断・ジャンプ）**
- fix(lsp): `[button]`・`[link]` の `onenter`・`onleave` に、無いラベルを書いても指摘されない件を修正
- fix(lsp): ラベルの先頭の `*` の付け忘れ（実行時にエラーになります）を指摘するように
- fix(lsp): `[event]` の `fn` に、無いスクリプトファイル名を書いても指摘されない件を修正
	- これまで出なかったエラーが表示される場合は、飛び先の指定を確認して下さい
- fix(lsp): 飛び先へのリンクが一部の指定にしか付かない件を修正

**その他**
- chore(deps): 依存を更新

## v4.36.5

アプリ生成のたびに、electron-builder の版の指定が 26.18.0 に戻る件を修正。

**アプリ生成**
- fix(pack): `package.json` で 26.18.0 より新しい electron-builder を指定していても、`^26.18.0` に書き戻される件を修正（npm では、入っている版も下がっていました）。指定が無いか 26.18.0 未満の場合だけ、インストールします
	- すでに書き戻されたプロジェクトは、`package.json` の指定を直して `npm i`（または `bun i`）を実行して下さい

## v4.36.4

パッケージ版の「このアプリについて」でアイコンが出ない件と、改行が CRLF のプロジェクトで自動の書き換えが働かない件を修正。

**アプリ生成**
- fix(build): パッケージ版の「このアプリについて」で、アイコンが出ず、専用のスタイルも当たらない件を修正。プロジェクトを開くと、`package.json` の `build.files` に `doc/icon.png` と `src/main/about-window.css` を追加します（移行済みのプロジェクトも直ります）

**テンプレートの移行**
- fix(init): 改行が CRLF のファイルで、複数行の自動書き換えが働かない件を修正（`main.ts` の移行、エンジン切替など）
- fix(init): `electron-vite` のままのプロジェクトは、開いても `main.ts` を書き換えないように。移行は【ベース更新】の直後に行います
- feat(init): `main.ts` を自動で移行しきれない場合や、以前の版の書き換えで開発起動できなくなっている場合は、警告を表示するように

**設定の保存・更新**
- fix(setting): `package.json` を書き換えても、元の改行コード・インデント・末尾の改行を保つように

**デバッガ・初回ビルド**
- fix(debug): 新テンプレート同梱の `launch.json` の `10.ブラウザ版` が起動できない件を修正（プロジェクトを開くと差し替えます）
- fix(init): 初回の自動ビルドで Electron 本体が入らず、開き直すまでアプリ版が動かない件を修正

## v4.36.3

デバッガ・Windows・言語サーバー（補完やジャンプ）・ファイル監視・設定画面・アプリ生成の不具合を、広く修正。

**デバッガ**
- fix(debug): Windows でブレークポイントに止まらない件を修正
- fix(debug): 二回目以降のアタッチができるように。待ち受けに失敗した時は通知
- fix(debug): 変数ビューと式の評価で、値が届いてから応答するように。ブレークポイント設定や未知の通知で例外にならないように
- fix(debug): 新テンプレート（Vite 版）のアプリ版で、`weburi` が 8080 固定のため接続できない件と、`1.アプリ版` が bun 環境で起動できない件を修正（5173 も許可し、`npm run app` で起動）
- fix(debug): `10.ブラウザ版` が存在しないスクリプトを呼ぶ件と、デバッガの印の無い URL を開いて接続できない件を修正
- feat(debug): 旧テンプレート（エンジン 2.0.x）のプロジェクトでデバッグを始めると、接続できない旨を通知するように

**Windows**
- fix(task): PowerShell で、空白を含むフォルダのタスクが失敗する件を修正。`;` と `&&` の区切りも、使っているシェルに合わせて切り替え
- fix(font): フォント最適化の `pyftsubset` を、シェルを介さずに実行。Python 本体側に fonttools を入れた場合も見つけられるように
- fix(env): pip の参照先を python と揃える
- fix(lsp): 位置情報を URI で返し、Windows でも定義・参照・名前変更が開けるように
- fix(watch): ドットを含むフォルダ名や、Windows のパスでも、ファイル監視が正しく働くように
- fix(init): 初回の「初期化中です」ダイアログが、完了後も残る件を修正（自動ビルドの進捗通知に表示）
- fix(build): 開く OS によって `path.json` や `md.json` のキー順が変わる件を修正（ファイル名順に固定）

**言語サーバー（補完・ジャンプ・診断）**
- fix(lsp): 補完・引数ヘルプ・クイックフィックスの不具合を修正
- fix(lsp): ラベルの削除・追加が、ジャンプ元の診断へ反映されるように。警告の更新漏れも修正
- fix(lsp): 書きかけの `prj.json`・`path.json` で走査が止まらないように。表示内容の無いホバーで空の枠を出さない

**ファイル監視・素材の最適化**
- fix(watch): フォルダの移し入れ・削除を `path.json` に反映。まとめて追加・削除したファイルを全件処理し、一件の失敗で残りを止めない
- fix(batch): 画像・音声の最適化で、再変換・個別画質・サイズ集計が働かない件、進捗表示と失敗通知を修正
- fix(batch): PSD の立ち絵生成の作業場所を OS の一時領域にし、同時実行を避ける
- fix(font): 実行中の失敗を取りこぼさないように

**設定画面・画面まわり**
- fix(setting): `setting.sn` の値に引用符や空白があっても、読み戻したときに値が切れないように。書けない値は通知
- fix(setting): ワークスペース設定が他のプロジェクトと混ざる件、切り替えに失敗しても画面が操作中のままになる件を修正
- feat(views): テンプレ選択で、新テンプレートのタブを先頭にし、「開発中・使用不可」の表示を外した
- fix(views): ダークテーマで、入力欄の仮表示と補助文字が読めない件を修正。設定画面の「デバッグ」タブの `[Open]` が、フォルダが無いと無反応な件を修正
- fix(ui): 壊れたプロジェクトがあっても、他のプロジェクトは開く。環境確認・テンプレ選択のパネル、ドロップした一覧の扱い、フォルダビュー、ツールボックス、リファレンス一覧の不具合を修正

**生成・書き出し・更新**
- fix(template): 作品情報などに `$` や引用符があっても、生成ファイルが壊れないように
- fix(pack): ふりーむ形式の出力で、素材の不足や書き込み失敗を通知。アップデートファイル作成で、古いファイルの削除を待つように
- fix(config): `path.json` が無い・壊れている時も作り直せるように
- fix(genUpdUrl): 末尾が `/` でない URL はエラーにする
- fix(crypto): 暗号化の完了を待ってから記録し、変換中の失敗を拾う

**その他**
- chore(package): 効果の無い設定 `SKYNovelLangSrv.maxNumberOfProblems` を削除
- chore(env): 必要な Node.js の版を `engines.node` から読むように
- chore(deps): 依存ライブラリを更新

**環境確認・タスク・更新・アプリ生成**
- fix(env): Node.js が版不足、または npm が無い時は、ボタンを灰色にして理由を hint で表示するように（以前は押しても何も起きず）。必要な版が「24.019.0」と表示される件も修正
- fix(env): 開発環境の更新ボタンでプロジェクトのボタンが消えないように。タスクの終了と重なって消えたままになる件と、起動中に押すと再確認されない件も修正
- fix(env): 最新版を取得できない時に「更新があります」と通知する件と、複数プロジェクトで後ろの更新確認が漏れる件、版を固定指定したプロジェクトで毎回通知される件を修正。通知にフォルダ名を表示
- fix(env): 起動直後の環境確認と重なって、初回の自動ビルドが実行されないことがある件を修正
- fix(task): 複数プロジェクトを開くと、別のプロジェクトのタスク完了で進捗やボタンが戻る件を修正。タスクの起動失敗や、体験版の生成でボタンの状態が乱れる件も修正
- fix(update): テンプレートの取得に失敗・取り消しすると、進捗表示が終わらない件を修正
- fix(update): ベース更新で `../` のエンジン参照が上書きされる件と、版番号でない指定で毎回更新通知が出る件を修正
- fix(pack): アプリ生成時の electron-builder の 26.0.15 固定を解除し、26.18.0 以上の 26 系を使うように
- fix(pack): Electron 44 以降のプロジェクトでは、生成できない「Windows exe ia32」ボタンを灰色にして理由を表示するように
- chore(env): 必要な Node.js の版を `package.json` の `engines.node`（24.19 以上）に一本化
- chore(deps): 依存ライブラリを更新

## v4.36.2

フォントサイズ最適化の不具合と、設定パネルのハイコントラストテーマの表示を修正。

- fix(font): フォントサイズ最適化で、`[tcy t=]` など属性で指定した表示文字列（`[ch]` `[rec_ch]` `[tcy]` `[ruby2]` `[graph r=]` `[button]` `[link hint=]`）が必要文字から漏れる件を修正
- fix(font): `&def_fonts` の二つめ以降のフォントで「含まれない文字」の警告が出る件を修正。別のデフォルトフォントで表示できる本文の文字は警告しないように
- fix(font): 警告やエラーが出たフォントで、`subset_font.json` の `inp` やメッセージに生パスが残る件を修正
- fix(font): 警告のみ（出力は成功）のフォントで、サイズが更新されず旧フォントファイルも残る件を修正
- fix(setting): 設定パネルのハイコントラストテーマで、非選択タブの文字が読めない（ライト）、ボタンの枠や選択状態が見えない（ダーク）件を修正
- chore(deps): 依存ライブラリを更新（vscode-languageclient 12 ほか）

## v4.36.1

- feat(mac-pack): macOS universal dmg ビルドボタンを追加

electron-builderの--universalフラグでarm64/x64を一本化したdmgを
生成できるようにし、生成メニューの並びをuniversal→arm64→x64に変更

## v4.36.0

- feat(switch-engine): 本家⇔分家ワンタッチ切替ボタンを実装
- chore(legacy-patch): パッチ生成ツール（patch_app・patch_gen_gui）を削除
- feat(setting): 設定パネルをVueからPreactへ完全移行

## v4.35.7

CodeQL（Code scanning）API のページネーションを見落としており、1件取りこぼしていた本物のXSS脆弱性を修正。

- fix(wpfolder): **ファイル一覧パネル（`WPFolder.ts`、「SKYNovel GUIで開く」）でファイル名・パスをエスケープせずwebviewへ渡していたXSSを修正**
	- プロジェクト内のファイル名・パスはそのまま `title`/`href`/`src` 属性やリンクテキストに埋め込まれており、悪意のあるファイル名を含むファイルを紛れ込ませると任意のHTMLが注入できた
	- `escHtml()` でエスケープするよう修正

## v4.35.6

CodeQL再スキャンで30件→5件まで減少したことを確認。残り1件への対応。

- fix(download): **`DownloadUrlCheck.ts` のHTTPS判定を `URL.protocol` 判定に変更**。文字列の `startsWith('https://')` では CodeQL のデータフロー解析が「以降 url は https 確定」と追跡できていなかった

## v4.35.5

CodeQL（Code scanning）対応の続き。残っていた診断メッセージの不完全な置換と、インストーラーダウンロードのHTTP許可を修正。

- fix(lspws): **診断メッセージテンプレートの `$` 置換を `fmtDiagMes()` に統一**（`server/src/LspWs.ts`・`src/Config.ts`）
	- `String.replace('$', v)` を1回だけ呼ぶ実装は、テンプレートに `$` が複数あると2個目以降が置換されずに残る。`属性値異常`・`キーワード不明` は `.replace().replace()` と2回つないで実質カバーしていたが、呼び出し回数とテンプレート内の `$` の数が一致しているかはコードの目視でしか保証できなかった
	- `#prepareSnippet()`（プロジェクト内のファイル名・識別子からスニペット候補を作る処理）のスニペット構文エスケープに `\` を追加。値に `\` を含むものがあると構文が壊れる不具合があった
	- コンストラクタ内の初期化処理（ハードコードされた初期値のみを扱い、利用者の入力は通らない）は意図的に変更していない
- fix(download): **`DownloadUrlCheck.ts` で `http://` を拒否、`https://` のみ許可**。配布パッチアプリのインストーラー直リンク検証が平文経路も許していた

## v4.35.4

CodeQL（Code scanning）導入に伴う対応。未使用のスコアエディタ（`CteScore`/`SKYNovel.score`）を凍結し、拡張機能自身のリリーススクリプトのXSS類似指摘を修正。

- chore: **未使用の `CteScore`（スコアエディタ、`SKYNovel.score`）を凍結**
	- `src/WorkSpaces.ts` から配線（`CteScore.init(ctx)`）を外し、`package.json` の `customEditors` 定義も削除
	- `src/CteScore.ts` → `src/CteScore.ts.frozen`、`views/score.ts` → `views/score.ts.frozen` に拡張子変更（型検査・lint・CodeQL の対象外に）。`.vscodeignore` でvsixからも除外
	- 機能自体は使われておらず実害はなかったが、CodeQLが `js/xss` 等を検出したため、作り込みを再開するまで切り離した
- fix(cmnlib): **`escHtml()` を追加**（HTMLエスケープの共通関数）
- fix(release): `tools/release_gh.ts` の CodeQL 指摘（不完全なサニタイズ）に対応

## v4.35.3

リリーススクリプト（`tools/release_gh.ts`）の信頼性向上。実運用でテストする中で見つかった不具合をまとめて修正。

- fix(release): 複数 remote（`origin`/`sync`）環境で `gh` がデフォルトリポジトリを特定できない不具合を修正（`--repo` を明示）
- fix(release): リリースノート本文が `-` 始まりの箇条書きだと `gh` のフラグパーサーに誤認識されて消える不具合を修正（`--notes-file` 経由に変更）
- fix(release): CHANGELOG 本文抽出の正規表現が、見出し直後の空行で非貪欲マッチが止まり本文が空になる不具合を修正
- fix(release): 「奇数マイナー＝先行版」の自動判定が実運用（v4.33系・v4.35系とも正式版扱い）と合っていなかったため廃止。先行版にしたいときは明示指定する方式に変更
- fix(release): 既にリリース済みのタグへ実行した場合、生の Node.js スタックトレースではなく分かりやすいエラーメッセージで止まるよう変更
- feat(release): `--latest` を明示付与し、作成後に実際の isLatest 判定を検証・自己修復する（タグの削除・再作成を挟むと GitHub 側の自動判定がずれることがあるため）

## v4.35.2

- feat(activitybar): 拡張機能本体のツリー項目にGitHubリポジトリへの常時リンクボタンを追加
- feat(release): リリーススクリプトを整理し、GitHub Release作成まで自動化

## v4.35.1

Marketplace が利用できない間の配布導線を強化。

- feat(activitybar): **【開発環境】ツリーの先頭に拡張機能本体の更新確認を追加**
	- 起動時に GitHub Releases の最新版と比較し、「最新」か「新版あり」かを表示
	- 新版があるときは「vsixをダウンロード」ボタン（インライン）が出て、クリックでブラウザのダウンロードが開く（取得・インストールは自動で行わない）
	- 起動時の更新通知も、ボタンを「リリースページを開く」から「vsixをダウンロード」＋「リリースノートを見る」に変更し、vsix 本体への直接リンクを案内するようにした
- docs(readme): **Marketplace が利用できない場合の GitHub Releases からの vsix インストール手順を追記**

## v4.35.0

LSP（言語サーバー）のパフォーマンス改善。プロジェクト内の素材（画像・音声・HTML・
スクリプトファイル）を追加・削除したときの反応を高速化した。

- perf(lsp): **path.json（素材台帳）が変わったときの再検証を、影響するファイルだけに絞り込み**
	- 今まではプロジェクト内で素材が1つ変わるだけで**全スクリプトを検証し直していた**。
	その素材名を参照しているファイルだけを再検証するようにした
	- 実測（25ファイルの作業領域、画像の追加・削除で計測）：**約96〜100ms → 約25ms**
- fix(lsp): **「未使用マクロ」警告が、編集を重ねると内部で重複して溜まる不具合を修正**
	（上記の絞り込み作業中に発覚。エディタでの手入力編集でも発生していた、
	既存の不具合）

## v4.33.2
- VSCode 拡張機能「BlueSNovel / SKYNovel」再公開（2026/10/15）

## v4.33.2（alpha）

Marketplace 4通目の返信（2026-08-26）を受けた是正版。metadata（description・keywords・
icon）と README（overview 本体）を BlueSNovel 色に統一した。

- fix(meta): **`description` を BlueSNovel / SKYNovel 両対応の文言に**
- fix(meta): **`keywords` に `bluesnovel` を追加**
- fix(meta): **`icon` を `res/img/icon_bluesnovel.png` に変更**（画像自体は同じ紙飛行機アイコン、ファイル名のみ変更）
- fix(doc): **README.md（＝Marketplace の overview 本体）の拡張機能自身を指す箇所を BlueSNovel 化**
	- H1タイトル・冒頭説明・「SKYNovel activity bar」・リファレンス検索パレットのコマンド例・
	ブレークポイント/変数ビューの「実行処理の主語」4箇所
	- ⚠️ エンジン名としての言及（診断メッセージの仕様、`github.com/famibee/SKYNovel` 等の実リンク）は維持
- chore: 依存パッケージを更新（Vue 3.5.41、Electron 44、esbuild 0.28.2、Vite 8.2.2 ほか）
- chore: Node バージョンチェックの閾値を更新

## v4.33.1（alpha）

v4.33.0 の直後に出す差し替え版。**中身は同じ alpha** で、
配る vsix をさらに軽くし、移行案内への導線を足した。

- feat: **旧版が入っているときの警告に「移行手順を見る」を追加**
	- 押すと GitHub Releases を開く。**リリースノートが移行手順そのもの**なので、
	専用の案内ページは作らない
	- この警告を見た人が、まさに手順を知りたい相手だった
- perf: **vsix を 4095KB → 2958KB に（-1.1MB）**
	- テンプレート選択画面のプレビュー画像9枚を 1207px → **1000px** に
	（計 2801KB → 1598KB）。表示はパネル幅いっぱいなので、
	**見た目に遜色がないことを確認した上で**縮小した
	- 画像は再圧縮では縮まない（内容の複雑さ由来）ため、縮小以外の手が無かった
- chore(doc): 確認作業のあとの掃除手順を TODO に記録
	- 画面確認で VSCode を起動すると1回 15〜30MB の使い捨てデータが残る
	（実際に7組で 122MB 溜めた）
	- ⚠️ `rm` にグロブを渡さない。zsh は**一致しないグロブでその行ごと中断**するので、
	前半だけ消えて後半が残る

---

## v4.33.0（alpha）

> **版番号について**：Marketplace は `major.minor.patch` のみで、
> `5.0.0-alpha.1` のような semver の pre-release タグは**使えません**。
> 公式の慣習に倣い **奇数マイナー＝先行版／偶数マイナー＝正式版** とします。
> - **v4.33.0** … alpha / beta。**GitHub では pre-release フラグを立てる**
>   （`/releases/latest` が pre-release を除外するので、
>   既存 v4.31.2 利用者に更新通知は飛びません）
> - **v5.0.0** … 正式版。**移行案内はここで出す**

- ⚠️ **BREAKING: 拡張機能の名前と ID が変わりました**
	- `famibee2.skynovel2` → **`famibee2.bluesnovel`**、表示名は **BlueSNovel / SKYNovel**
	- Marketplace から削除された拡張機能の ID は**復活しない**と Microsoft から
	回答があったため（旧ページ・インストール数・レビューは戻らない）。
	中身は同じ拡張機能で、両エンジン対応も変わらない
	- **旧版をアンインストールしてから新版を入れてください。** 両方インストール
	できてしまい、同じコマンド ID・ビュー ID を登録するので衝突します
- **エディタ内の表示を BlueSNovel に統一**（14 箇所）
	- アクティビティバーのツールチップ／設定の見出し／デバッガ名／
	`.ssn` エディタ名／コマンドの見出し。「スコア Editer」の綴りも Editor に修正
	- 表示名（Marketplace 上）だけは **BlueSNovel / SKYNovel** のまま。
	SKYNovel で検索した人に届く必要があるため
	- エンジンを指していた名前は中立化：「Update SKYNovel」→
	**「Update engine and template」**、「SKYNovel GUIで開く」→**「GUIで開く」**
	- ⚠️ **識別子は変えていません。** コマンド ID `skynovel.*`・言語 ID `skynovel`・
	文法スコープ `source.skynovel`・デバッガ型・`SKYNovel.score` はそのまま。
	変えると**キーバインド・設定・`launch.json`・ファイル関連付けが壊れる**ため
- feat: **旧版が入ったままなら起動時に知らせる**
	- 案内文は読まれないので、`extensions.getExtension('famibee2.skynovel2')` で
	検出して警告し、拡張機能ビューを開くところまで案内する
	- ⚠️ **アンインストールはしない。** 拡張機能の導入・削除を自動で行わないのが方針

- feat(lsp): **抜けていたタグ2件をリファレンス・補完・ホバーに追加**（114 → 116）
	- `stopfadese`（音声フェードの停止）と `set_cancel_skip`（廃止済み）。
	`src/md/` に元ファイルが無く、**両エンジンとも出ていなかった**
	- 🐛 副次的な修正：LSP のタグ表は md.json から作られるため、
	**この2つを使う既存シナリオに「未定義マクロ」の誤診断が出ていた**
	- `set_cancel_skip` は概要文を `【廃止】…` にし、**リファレンス検索パレットには
	出さない**（`SET_HAISHI_TAG`）。調べに行く先が無いため。ホバーと補完には残す
	- ℹ️ `grplay` / `txtlay` は**タグではなくドキュメントのアンカー ID** だった（`[lay]` の節）

- perf(lsp): **画像・音声を足したときの再解析を 125.9ms → 96.1ms に短縮（-24%）**
	- path.json だけが変わったときは、**スクリプト本文（約177KB）を送らない**
	新しい経路 `upd_path` を使う。LSP は保持済みのパース結果を再利用する
	- 送信物 177KB → 3.3KB。C 側の読み取り 9.8ms と LSP のパース 4.3ms も消える
	- ⚠️ 300ms のまとめの中に**本文の変化が1件でも混ざったら**従来の全走査に落とす。
	混ざったときに軽い方を選ぶと、LSP が知らない本文で検証してしまう

- fix(lsp): **削除したスクリプトのパース結果が残り続けていた**
	- 全走査は本文の保持だけ作り直し、**パース結果（`#hScript`）は作り直していなかった**
	- 本文とパース結果を1つの Map（`#hPp2Scr`）に統合し、必ず対で作り直すようにした
	- ⚠️ `TextDocuments`（開いているファイルの最新テキスト）では代用できない。
	パースした時点のスナップショットとずれ、**診断が別の場所を指す**

- fix: **更新通知の版比較が、数字以外を含むタグで壊れていた**
	（`v5.0.0-rc1` のような綴りだと NaN になり、**全利用者に「新版あり」と誤通知**していた）
- feat(dev): **所要時間の計測をテストから読めるように**（`traceMs` / `analyze_inf.msScan`）
	- 「どこが遅いか」を推定でなく実測で判断するため。LSP に fs は足していない
	- これにより (a) treeProc の並列化 (b) `#scanEnd` の条件化 (c) 表示用の遅延生成 が
	いずれも**効果が小さいと分かり、着手を見送れた**
	- 起動時間も実測：**操作可能まで 100.8ms**／LSP 準備まで 814.3ms

- perf: **vsix を 4983KB → 4383KB に（-600KB、225ファイル）**
	- **FontAwesome 1.17MB の同梱をやめ**、使う42種の字形だけ SVG で持つ（パス計 約18KB）。
	字形は同梱していた版と**同一（Free 5.15.4）**なので見た目は変わらない
	- 説明ページの画像 1 枚が 1978px・693KB と突出していたので、
	同じページの他の画像に合わせて 1000px・327KB に
- fix: **音声最適化タブの「∨」が表示されていなかった**
	- 設定画面は FontAwesome を読み込んでいないのに `<i class="fas …">` を使っていた
	- ⚠️ 出るようにしたら**位置がずれていた**（枠の上端にはみ出す）。重ねる方式の
	`top: 30%` は**ツールボックス（ラベル無し）に合わせた値**で、ラベルのある
	設定画面では合わない。描画されていなかったので誰も気づけなかった
	- ⇒ **Bootstrap 標準と同じ「select の背景画像」方式**に変更。
	`background-position: center` で**縦中央が自動**になり、版面に依存しない

- test: **マルチルート（プロジェクト2つ）の統合テストを追加**
	- `@vscode/test-cli` の設定を2つに分け、`.code-workspace` を開く構成を足した
	- **§3.8 (A) の「static が後勝ち」を実際に再現できることを確認**（修正は再申請後）
- chore(dev): 統合テストを **`@vscode/test-cli`（公式推奨）へ移行**。自作の起動役を削除
- chore(dev): **テスト実行中にフォーカスを奪われない**（macOS。起動直後に窓を隠す）
- chore(dev): **`bun run lint` を新設**し、`vscode:prepublish` に組み込み
	- 🐛 ESLint はエディタで開いたファイルしか見ない。CLI が無かったため
	**閉じたファイルの lint エラーに気づけなかった**
- chore(dev): ルート直下を整理（`build.ts` / `release_chk.ts` を `tools/` へ）
- fix(dev): `bun run release` が**本当の失敗理由を隠していた**
	（パッケージ失敗後も続行し、SHA256 の段で別のエラーになっていた）

---

## v4.31.2
- perf(lsp): **path.json が変わらない変更では LSP の全再パースをしないように**
	- `updPathJson()` は path.json を書き直すので、**書く前と後で内容が同じなら
	`#sendNeedGo()` を呼ばない**ようにした。LSP が全走査を要るのは
	「ファイル名キーワードが変わったから」なので、同一内容なら全再パースは無駄
	- スクリプトの追加削除は WfbOptFont が別途 `sendNeedGo()` を直接呼ぶので、
	ここを抑えても取りこぼさない
	- 読めない場合は「変わった」扱いにして従来どおり走らせる（安全側）
	- 統合テストで実証：**追加してすぐ削除**すると `watch.cre` 1 / `watch.del` 1 /
	`path.json.同一` 1 / **全走査 0**。従来はここで全再パースが走っていた
- feat(test): **VSCode の画面を外から操作する UI テスト基盤**を追加（`bun run test:ui`）
	- `playwright-core` の `_electron` で実際の VSCode を起動して操作する。
	**1パッケージ 13MB・ブラウザのダウンロードなし**（Electron 自体が被検体なので
	Chromium/Firefox/WebKit は不要。`playwright` を入れると数百MB落とす）
	- ⚠️ **bun では動かない。** Playwright の Electron 起動が 45秒でタイムアウトする
	（node なら約2.8秒）。そのため esbuild で `.mjs` に出して **node で走らせる**。
	このリポジトリで唯一 bun を使わない経路
	- 検証できたこと：**コマンドパレットの見出しがエンジンで切り替わる**
	（SKYNovel プロジェクト → `SKYNovel:` / BlueSNovel プロジェクト → `BlueSNovel:`）、
	アクティビティバー【開発環境】に環境の行が並び「-- 確認中…」が残っていないこと
	- 失敗時は画面を PNG で保存する
	- ⚠️ セレクタは VSCode の内部 DOM に依存するので、VSCode の更新で壊れうる。
	専用ヘルパーを持つ vscode-extension-tester なら少ないが、独自 VSCode ＋
	chromedriver を落とす。まず Playwright で始め、保守が重くなったら移す方針
	- タイトルは `package.nls` で多言語化されており、新規 user-data-dir では
	**英語で起動する**。見出し（category）は多言語化されないのでそこで判定している
- feat(test): **実際の VSCode を起動する統合テスト基盤**を追加（`bun run test:int`）
	- `@vscode/test-electron` は元から devDependencies にあったが未使用だった。
	テストは**拡張機能ホストの内側**で走り、`vscode` API がそのまま使える
	- **ローカルの VSCode を使う**（`vscodeExecutablePath`）。指定しないと
	VSCode 本体（約150MB）を毎回ダウンロードしようとする
	- test/int/mkFixture.ts: 一時フォルダに SKYNovel プロジェクトを作る。
	**無害であること（ターミナルでビルドが走らないこと）が最重要**で、
	`node_modules/`・`<FLD_SRC>/plugin/`・`src/batch/` の3つが必要
	（欠けると `#build()` が【自動ビルド】タスクを起動して `npm i` が走る、
	または `writeJson` が ENOENT）。利用者の実プロジェクトには触らない
	- src/Trace.ts: 軽量トレース。**計数は常に行い**（統合テストから assert する）、
	ログ出力は設定 `skynovel.trace` が true のときだけ。
	一時的な `console.error` を毎回書き足すのをやめるため
	- `activate()` が `{getTraceCnt, clearTrace}` を返すように（テストの観測口）
	- ⚠️ macOS には xvfb が無いので**ウィンドウが出る**（ヘッドレス不可）
- fix(test): 統合テストの VSCode ユーザーデータが vsix に同梱されていた
	- リポジトリ内に `--user-data-dir` を置いていたため、**140 ファイルが混入**して
	同梱数が 229 → 369 になっていた。一時フォルダへ移し、`.vscodeignore` と
	`release_chk.ts` の除外リストにも `.vscode-test*` を追加
	（この検査が拾えていなかったので、同種の再発は今後落ちる）
- fix: `dist/md.json` が無いと**拡張機能が丸ごと起動しなくなる**のを修正
	- v4.31.1 でタグ辞書を実行時読み込みにした際の作り込み。読み込みが
	WorkSpaces の**コンストラクタ内**なので、投げると
	`new WorkSpaces()` が失敗し、ActivityBar 側の catch に落ちて
	ツリーもコマンドも登録されない状態になっていた
	- 読めない場合はリファレンス検索だけ空にして、他は動くように
	（パスと対処を添えて console へ）
	- vsix に同梱されていることは `bun run release` の(4)が検査しているので、
	これが起きるのは開発中に `dist/md.json` を作り忘れた場合
- feat: リファレンス検索パレットのリンク先を、プロジェクトのエンジンで切り替えるように
	- BlueSNovel のプロジェクトを開いていても SKYNovel 側のドキュメントへ飛んでいた。
	`https://famibee.github.io/bluesnovel/tag.html#<タグ名>` へ振り分ける
	- src/CmnLib.ts: `isBluesPrj()` を追加。**`<FLD_SRC>/web.ts` の SysWeb の
	import 先**で見分ける（`@famibee/skynovel_esm/web` か
	`@famibee/bluesnovel/web` か）。ここは「利用者は触らない」運用のファイルなので
	判定に使える。依存が `file:../bluesnovel` のようなローカル参照でも import 先の
	文字列は変わらないので、パスに `bluesnovel` を含むかだけを見る
	- 読めない・見つからない場合は SKYNovel 扱い（従来の挙動）。
	旧テンプレ（`core`）に web.ts が無い場合もこれで従来どおり
	- src/WorkSpaces.ts: md.json から取り出した [タグ名, 概要] を保持し、
	`mkTagPickItems(is_blues)` でリンク先だけ差し替えて項目を作る形に。
	プロジェクトを開いていない時は従来どおり SKYNovel
	- src/Project.ts: `analyze_inf` で自プロジェクトの種別を見て項目を組む
	- 実在の tmp_esm_uc / tmp_blues と、相対参照・引用符違い・改行入り・
	SysWeb 無しの各パターンで判定を検証済み
	- **コマンドパレットの見出しも「BlueSNovel: 」に切り替わるように。**
	`category` は package.json の静的な値なので実行時に変えられないため、
	同じ処理のコマンド `bluesnovel.openReferencePallet` を追加し、
	`contributes.menus.commandPalette` の `when` 句とコンテキストキー
	`skynovel.isBlues` で出し分ける。キーは**開いているファイルが属する
	プロジェクト**で決める（`onDidChangeActiveTextEditor` で追従。
	特定できなければ SKYNovel 扱い）
	- **載せるタグは変えない**（リンク先だけ切り替える）。リファレンスは
	「調べられること」が役目なので、相手側エンジンで未実装・未整備のタグも隠さない。
	実装状況は各サイトの記載（BlueSNovel 側は 🟢🟡🔴）に従う
	- **ホバー・補完・引数説明のリンク先も切り替わるように（LSP 側）**
	- server/src/LspWs.ts: ワークスペースごとに `isBluesPrj()` で判定し、
	BlueSNovel なら**タグ辞書ごと差し替えた複製**を使う（`md2blues()`）。
	描画箇所ごとに置換すると漏れるため。SKYNovel は module スコープの
	辞書をそのまま使うので費用ゼロ
	- 置換は `famibee.github.io/SKYNovel/` → `famibee.github.io/bluesnovel/`。
	**末尾の `/` が要点**で、`SKYNovel_gallery/` は「_」で続くため掛からない
	（BlueSNovel 版のギャラリーが無いのでそのままにしておく）。
	createjs / MDN 等の外部リンクも無変更
	- 補完候補（`#aCITag`）は `static` で全ワークスペース共有なので、
	BlueSNovel のときだけ**元を書き換えず複製して**差し替える
	- 直書き URL を定数 `URL_SKY_DOC` 経由に統一。置換が探す文字列と
	生成する文字列がずれて黙って効かなくなるのを防ぐ
	- 実測：SKYNovel 辞書 117 → BlueSNovel 辞書で `/SKYNovel/` 0 件・
	`/bluesnovel/` 117 件、ギャラリー 38 件と外部リンクは不変、タグ数 114 も不変
	- `isBluesPrj()` は**ワークスペースパスだけで判定する形に変更**
	（`src/` → `core/` の順に web.ts を探す）
	- **判定は拡張機能側だけで行い、結果を `ready` メッセージで LSP へ渡す。**
	LSP 側で判定すると `existsSync`/`readFileSync` を持ち込むことになり、
	**ブラウザ版（web worker 拡張ホストは fs / path / process が使えず、
	ファイルは `workspace.fs` 経由のみ）への移植を塞ぐ**。この LSP は
	解析専用で I/O を持たない方針（`server/src/*.ts` に fs 呼び出しは0件）
	- 参考：BlueSNovel の tag.html（タグ見出し 117 件）と md.json（114 件）の差は
	**SKYNovel のみ `endlet_ml` / BlueSNovel のみ `grplay` `set_cancel_skip`
	`stopfadese` `txtlay`** の計5件。`endlet_ml` は BlueSNovel にも存在し、
	`let_ml` の節で説明されている（独自の見出しを持たないだけ）。
	後者4件は `src/md/` に元ファイルが無く、元からパレットに出ていない
- refactor(lsp): 初期化の往復を減らし、走査要求をまとめるように
	- `#scanSrc()` として走査元の作成を共通化
	- ⚠️ **「初期化の3往復を1回に」は撤回した。** `ready` に走査元を同梱して
	`go` を挟まない実装にしたところ、**ホバーが出なくなった**（コード補完と
	未定義マクロ診断は利く）。原因未特定。省けるのは IPC 1往復（約1ms）だけなので、
	原因が分かるまで従来の `ready` → `go` → `go.res` 経路を維持する
	- **`go` から `InfFont` を外した。** 拡張機能は `go` と `analyze_inf` の両方で
	`#optFont.updDiag()` を呼んでいたが、`go` 側は初回が初期値（空）、
	以降は前回の `analyze_inf` で処理済みの値の重複だった。
	副産物として `WfbOptFont` が持つ `#InfFont`（フォント最適化が使う）が
	**常に最新の走査結果になった**（従来は走査前の古い値で上書きされていた）
	- **`need_go` を 300ms でまとめるように**（src/Project.ts `#sendNeedGo()`）
	- 統合テストで実測（3ケース）：
		- 画像3枚を同時 → `need_go.req` 1 / `send` 1 / 全走査 1。
		これは `lasyPathJson()` の 500ms デバウンスが効いている分
		- **画像＋音声を同時 → `req` 2 / `send` 1 / 全走査 1。**
		`#tiLasyPathJson` は監視インスタンスのフィールドなので
		WfbOptPic と WfbOptSnd で別々に 500ms が走り、`updPathJson()` が
		**2回**呼ばれる。**それを 300ms がまとめている**
		- 対照（1枚ずつ 2.5s 間隔）→ `req` 2 / `send` 2 / 全走査 2。
		「監視が動いていないから 1 回」ではないことの裏取り
	- ⚠️ **まとめる場所は拡張機能側にした。** LSP 側で「応答待ちなら送らない」と
	状態を持つ実装も書いたが、`go.res` が返らなかったときに
	**再走査が二度と起きなくなる**失敗の仕方になるため撤去した
	（実際 `#chkChrCd` は try/catch が無く、走査中に消えたファイルで例外が出る）
- fix: 走査中に読めないファイルが1つあると、走査全体が中断していた
	- src/Project.ts `#scanSrc()`: ファイル単位で try/catch。従来は
	`readFileSync` の例外が `treeProc` を貫通して `go.res` 自体が送られず、
	次の契機まで LSP の解析結果が更新されなかった
- refactor: LSP が `CmnLib.ts` を import しないように（`src/CmnShare.ts` を新設）
	- LSP は解析専用で I/O を持たない方針だが、`CmnLib.ts` 経由で
	**fs-extra 一式（graceful-fs / jsonfile 込み）がモジュールグラフに入っていた**。
	境界が甘いと I/O が紛れ込む（実際にこの版で web.ts を読む判定処理が
	LSP に入りかけ、`ready` で渡す形に差し戻した）
	- src/CmnShare.ts: 本体と LSP が共有する**入出力を持たない**部分を集約
	（パス型と変換、`int`/`uint`、`is_win`/`is_mac`、`REQ_ID`、`REG_SCRIPT`、`getFn`）。
	`fs` / `fs-extra` / `node:path` / `child_process` / `vscode` の import 禁止を明記
	- `CmnLib.ts` は `export *` で再 export するので、**本体側の import は従来どおり**
	- `src/types.ts` と `src/ConfigBase.ts`（LSP バンドルに入る）も CmnShare 参照に変更
	- `getFn()` は `basename`/`extname` を使わない実装に。node の win32 版と
	同じ結果になることを16パターンで確認済み。**副産物として、mac 上で
	`C:\...\main.sn` のような区切りを渡した場合も正しく名前を取れるようになった**
	（従来は posix 判定でパス全体が返っていた）
	- 結果：LSP バンドルの入力が **114 → 78 ファイル**、`require("node:path")` と
	`require("node:child_process")` が消えた（残る `fs`/`path`/`child_process` は
	`vscode-languageserver/node` 由来で、ブラウザ版では `/browser` に差し替える前提のもの）
	- ⚠️ **出力バイト数は 462,516 のまま変わらない。** esbuild が tree-shaking で
	fs-extra を既に 0 バイトにしていたため。**「約40KB の死荷重」という当初の見積りは
	誤り**（metafile の入力一覧から読み取ったもので、出力を見ていなかった）。
	この変更の価値は容量ではなく境界の明示
- chore(build): md.json の生成タイミングを整理
	- **`bun run build` / `watch` が md2json を走らせていなかった。** そのため
	`src/md/*.md` を編集しても開発ビルドに反映されず、手で `bun md2json` を
	思い出す必要があった（v4.31.1 で dist/md.json を実行時読み込みにしたので、
	古さがそのままパレットに出る状態だった）
	- `build` の先頭に `md2json` を追加。`watch` は
	`bun src/md2json.ts --watch` で **`src/md/` を監視して再生成**するように
	（拡張機能は dist/md.json を実行時に読むので、リロードだけで反映される）
	- **中間ファイル `src/md.json` を廃止。** どのコードも読まないのに git 追跡
	ファイルが増えるだけだった（同じ 147KB が3本＝1変更で 441KB の差分）。
	`dist/md.json` と `server/src/md.json` へ直接出力する（`outputFileSync` なので
	`rimraf dist` 後でもフォルダを作る）
	- **`server/src/LspWs.ts` の型 import を生成物からソースへ。**
	`'../../dist/md2json'`（.d.ts）を見ていたため「md2json → chk:types」という
	暗黙の順序制約があった。`'../../src/md2json'` に変更し、
	**`build:types` スクリプトと `src/tsconfig.types.json` を削除**
	（`import type` のままにすること。値 import すると生成スクリプトが走る）
- fix: リファレンス検索パレットで、ファイルを開いていなくてもプロジェクトが
1つだけならそのエンジンの一覧を出すように（従来は SKYNovel 固定だった）
- feat: 拡張機能自身の新版を通知するように（**通知のみ。取得もインストールもしない**）
	- 背景：本家 VSCode は vsix で入れた拡張機能を自動更新しない
	（公式ドキュメント「When you install an extension via VSIX, auto update for
	that extension is disabled by default.」）。Marketplace 配布が止まっている間、
	利用者には新版が出たことを知る手段が無かった
	- src/ActivityBar.ts: `#chkLastExtVer()` を追加。GitHub Releases の latest から
	`tag_name` を取り、`ctx.extension.packageJSON.version` と比べて新しければ通知
	- **master の package.json ではなく Releases を見る。** リリース手順では版を
	上げてコミットした後に Releases を作るので、master を見ると「まだ
	ダウンロードできない版」を告知してしまう
	- ボタンは【リリースページを開く】（ブラウザで開くだけ）と【今後知らせない】。
	**`.vsix` の取得・インストールは行わない**（README・TODO §5 の方針）
	- **ボタンを押さずに閉じた場合は記録せず、次回も知らせる。** 見逃した人に
	二度と届かなくなるのを避けた（これが唯一の告知手段なので）。
	うるさい場合は【今後知らせない】で止められる
	- 版比較は手作り（compare-versions は Windows10 で不具合が出たため）。
	`4.9.0` < `4.10.0` のように文字列比較では誤る例も含めて検証済み
	- 設定 `skynovel.chkExtUpdate`（既定 true）で無効化できる
	- 通知はボタンを押すまで解決しないので、起動の待ち合わせ
	（`Promise.allSettled`）には入れない
	- API のレート制限（未認証は60回/時）等で失敗したときは黙って諦める

## v4.31.1
- perf(startup): アクティビティバーとコマンドが**環境確認の完了を待たずに使える**ように
	- これまでは `#chkEnv`（`pip list` / `node -v` / `npm -v` / `bun -v`）が
	すべて終わってから `registerTreeDataProvider` と `registerCommand` をしていた。
	そのため起動直後の数百ms〜数秒、SKYNovel のパネルが空のままで、
	【テンプレウィザード】などのコマンドも「見つかりません」になっていた
	（この mac での実測は `pip list` 0.33s、`npm -v` 0.20s。
	Windows はプロセス生成が重く、さらに待たされる）
	- src/ActivityBar.ts: ツリーとコマンドの登録を `WorkSpaces` 生成直後に前倒し。
	各項目の表示は `#chkEnv` が項目ごとに `onDidChangeTreeData` を fire して
	埋めていくので、登録を待たせる必要がなかった
	- 環境確認は LSP 起動（`#workSps.start()`）と**並行**に実行するよう変更
	- 確認が終わるまでは `-- 確認中…` と表示。再確認（refresh ボタン）では
	前回の error / warn アイコンが残らないよう、項目本来のアイコンに戻す
	（そのため `T_ENV` にアイコン名を持たせた）
	- `#chkEnv(finish)` のコールバック引数をやめて `Promise<boolean>` を返す形に。
	`Promise.allSettled` は reject しないので `finish(false)` は死んだ経路だった
- perf(startup): `bun -v` を起動のたびに2回実行していたのをやめた
	- src/CmnLib.ts: 結果を共有する `chkBun()` を追加（`again` で再確認）。
	`ActivityBar #chkEnv` と `WorkSpaces.start()` が同じ Promise を待つ。
	`start()` は `#refresh()` の前にこれを await するので、直列に1回分縮む
- perf(startup): `md.json`（約150KB）をバンドルから外し、実行時に読むように
	- src/WorkSpaces.ts: `import hMd from './md.json'` をやめ、LSP 用に元から
	同梱していた `dist/md.json` を `readJsonSync` で読む（型は `MD_STRUCT` を流用）
	- `dist/extension.js` が **1,603,531 → 1,387,650 バイト**に。
	同じ内容を vsix に二重に入れていたのも解消
	- ただし esbuild は大きな JSON を `JSON.parse()` に変換していて元から速く、
	require の実測は 66ms → 63ms と**わずか**。効いたのは同梱サイズの方
- fix(win): 【出力フォルダを開く】ボタンが Windows で
【Failed to open：指定されたファイルが見つかりません。(0x2)】になる／無反応になる件
	- 原因は `vsc2fp()` が Windows で先頭のドライブ名を落としていること。
	Node.js の fs はカレントドライブで解決するので動くが、OS（エクスプローラー）に
	そのまま渡すとパスが存在しない扱いになる
	- src/CmnLib.ts: OS へ渡す直前にドライブ名を補完する `fp2osp()` を追加
	- src/Project.ts: `env.openExternal(Uri.file(フォルダ))` をやめ、生成物を
	選択状態で開く `revealFileInOS` に変更（インストーラー生成・ふりーむ！形式・
	svg 検出時の3箇所）。開けない場合はパスを添えてエラー表示する
	- src/WorkSpaces.ts: ドキュメントの ws-folder リンクにも `fp2osp()` を適用
- fix: fonttools / brotli を導入してもフォルダを開き直すと「未導入」に戻る件
	- src/ActivityBar.ts: `pip list` は「Brotli」と大文字始まりで出力するため、
	検出の正規表現に i フラグを追加
- fix: フォント最適化で、デフォルトフォントを特定できない時に名前なし
（`.woff2`）の変換に失敗した上、既存フォントファイルを削除してしまう件
	- src/batch/WfbOptFont.ts: LSP の走査結果が未着でデフォルトフォント名が
	空の場合、doc/prj/ * /setting.sn の `&def_fonts` から直接読むように
	- src/batch/WfbOptFont.ts: それでも特定できない場合は、旧フォントを
	削除する前にモーダルで通知して中断する
	- src/batch/WfbOptFont.ts: 旧フォントの削除を、変換内容が確定した後に移動。
	fonttools 導入の同意を断った場合もフォントは消えない
	- src/batch/WfbOptFont.ts: 入力ファイル不明時のメッセージにフォント名を入れ、
	「入力ファイルが〜」と「出力ファイルが〜」が二重に出ないように
	- src/batch/WfbOptFont.ts: pyftsubset の出力エラーが二重に出ていたのを修正
- fix(win): フォント最適化が Windows で失敗する件
	- pyftsubset の `--layout-features='*'` を `"*"` に。cmd.exe は単引用符を
	外さないため、`'*'` という文字列がそのまま渡ってエラーになっていた
	- pyftsubset へ渡すパスに `fp2osp()` を適用（ドライブ名の補完）
	- src/ActivityBar.ts: `pip install --user` のスクリプトが入る
	`%APPDATA%\Python\PythonXX\Scripts` は PATH に無いことが多く、
	environmentVariableCollection での PATH 追加は VSCode のターミナルにしか
	効かない（拡張機能の exec() には効かない）ため、場所が分かっている場合は
	pyftsubset をフルパスで実行するように
	- コマンドが見つからない場合（exit 127 / 9009）はその旨をメッセージに追記
- fix: フォント最適化で `&def_fonts` の一つめしか最適化されていなかった件
	- 二つめ以降は実行時のフォールバック（一つめに無い字を二つめで表示する）として
	使われるので、本文と同じ文字でまとめてサブセット化するように
	- LSP のスクリプト走査結果が持つのは一つめだけなので、setting.sn の
	`&def_fonts` から全部の名前を読むように（src/batch/WfbOptFont.ts
	`#getDefFontNms()`）
	- `serif` などフォントファイルが無い総称名は対象外。全部が見つからない場合は
	その旨をモーダルで通知して中断する
- fix: フォント最適化の切り替えでフォントファイルを失う件
	- 旧フォントファイルの削除を、**変換に成功したフォントだけ・変換の後**に変更。
	変換に失敗しても、変換対象でないフォント（`&def_fonts` の二つめ以降など、
	実行時のフォールバック用）でも、ファイルが消えないように
	- 副作用として、使わなくなったフォントファイルは自動では消えなくなる
	- src/PrjSetting.ts: 中断・失敗時は設定スイッチを元に戻す
- fix(marketplace): テンプレート取得の進捗表示に取得元 URL を出すように
	- src/ActivityBar.ts: 作成・更新の両方。「リモートコードのダウンロード」が
	何をしているのか分かるようにする
- fix(marketplace): PowerShell の実行ポリシー確認をシェル経由でなくすように
	- src/Project.ts: `execSync('PowerShell Get-ExecutionPolicy')` を
	`execFileSync('powershell', ['-NoProfile', '-Command', 'Get-ExecutionPolicy'])` に
- chore(eslint): src/ の指摘25件を解消（src/ は0件に）
	- 不要な型注入・不要なデフォルト値・使わない初期値の削除が大半
	- ただし `Config.ts` の `<never>`（string 索引型に number を入れている箇所）と
	`WorkSpaces.ts` の `sendRequest`（引数が any なので型注入だけが型チェック）は
	no-unnecessary-type-assertion の誤検知なので、理由コメント付きで disable
	- src/Debugger.ts: `RawData`（Buffer | ArrayBuffer | Buffer[]）の文字列化を明示
	（no-base-to-string）
	- eslint.config.mts: ビルド生成物 `dist/` と外部ライブラリ `views/lib/` を
	チェック対象外に
- chore(build): リリースビルドを webpack から esbuild に一本化（**14.0s → 5.8s**）
	- 開発用ビルドは元から esbuild で、同じバンドルを毎回デバッグ実行していたので、
	リリースも同じ経路にした（dev と release の差が無くなる）
	- 型検査は webpack の ts-loader が担っていたので、`chk:types`
	（`tsc -p tsconfig.chk.json --noEmit`、src + server 対象）を
	`vscode:prepublish` に明示的に入れた。型エラーで vsce が止まることを確認済み
	- webpack / webpack-cli / ts-loader を devDependencies から削除、
	src/webpack.config.js を削除
	- **トレードオフ**：webpack のコード分割が無くなり、`dist/extension.js` は
	単一 1.6MB（従来は 82KB ＋ 遅延チャンク 1.3MB）。Node で require した実測は
	約67ms。動的 import 先の実行は esbuild でも遅延されるので、増えるのは
	パース時間のみ
	- tsconfig.json: `skipLibCheck` を追加（依存パッケージの .d.ts に、こちらでは
	直せないエラーがあるため。TODO にあった node_modules 内9件もこれで消えた）
	- release_chk.ts: webpack キャッシュ削除が不要になり、チャンクサイズの
	しきい値を 2MB に（単一バンドル 1.6MB ＋ 重い依存の混入を検出できる値）
- chore(build): スクリプト名 `publish` を `release` に変更
	- `bun publish` は bun 組み込みの「npm レジストリへ公開」なので、打ち間違いが怖い
- docs(README): 「この拡張機能がしないこと」を追記
	- テレメトリなし・資格情報を読まない・隠れた実行なし・難読化なし、および
	ネットワークアクセス先の限定を明記。Publisher Agreement / Terms of Use /
	Security and trust のリンクも併記
- chore(build): 公開前チェックを自動化（`bun run release` = release_chk.ts）
	- (1) ソース走査：exec/spawn 系でパッケージマネージャを叩く箇所が許可リスト
	（`H_ALLOW_EXEC`、理由付き）に無ければ落とす
	- (2) dependencies 検査：バンドルに混ぜてはいけない依存（npm-check-updates）
	- (3) ビルド＆パッケージ：`vsce package`（vscode:prepublish 経由で型検査も通る）
	- (4) vsix 同梱物：秘密・設定・ビルド生成物が入っていないか、必要なものが
	揃っているか。依存パッケージ内の同種ファイルは対象外（向こうの都合で増減する）
	- (5) dist 検査：2MB を超えるチャンク、`.npmrc` を読むコードの混入
	- (6) vsix の SHA256 を出力（リリースノート用）
	- 公開（vsce publish）はしない。PAT を CI に置かない方針は維持
	- わざと違反を入れて (1)(2) が検出することを確認済み
	- .vscodeignore: (4)の指摘に従い `.gitignore` / `**/bun.lock` /
	`**/*.tsbuildinfo` / `**/eslint.config.*` を除外（同梱する
	server/node_modules/ 内のゴミ7件が消え、243 → 236 ファイルに）
	- (5)に既知のサプライチェーン攻撃指標6種の走査を追加（`webhook.site` 等の
	中継サービス、`eval(atob(`、難読化ツールの `_0x****(`、資格情報ファイル、
	`process.env` の総なめ、既知ワームのツール名）。従来 vsix に対して
	手作業で走査していたものを取り込んだ。既知の悪性パターンを検出し、
	紛らわしい正常コードを誤検知しないことを確認済み
- chore: webview の素のスクリプトを TS 化（score.js 以外）
	- views/folder.ts, tmpwiz.ts, toolbox.ts を新規（旧 .js は削除）。build.ts が
	esbuild で **同名の views/*.js に出力**する。html は `./folder.js` と相対参照して
	いて views/ 自体が webview の localResourceRoots なので、出力先を変えなければ
	html も拡張機能側も無改造で済む
	- bundle + iife 形式。グローバルスコープを汚さない（ファイル間で `const vscode` が
	衝突する）ことと、`src/types.ts` と型を共有できることが理由
	- tmpwiz.ts は送受信メッセージを `T_TMPWIZ`（src/types.ts）ベースで型付け。
	folder.ts / toolbox.ts も送受信の型を明示
	- 型検査で見つかった不具合（下記 fix 参照）を解消
	- tsconfig.json: `allowJs` を追加（残る views/score.js のため）
	- .gitignore: 生成物 `/views/{folder,tmpwiz,toolbox}.js` を無視
	- eslint.config.mts: 生成物3つを検査対象外に、`views/*.ts` にブラウザ環境の
	グローバルを設定、`views/*.js` の設定は score.js 専用に
	- release_chk.ts: 生成物3つを vsix の必須ファイルに追加（ビルド忘れの検出）
	- views/score.ts も TS 化（型エラー83件を解消）。凍結中の機能だが、挙動を変えない
	方針で型を付けた。src/CteScore.ts の `T_V2EScore` を export して送信メッセージの
	型を共有し、受信メッセージ（10種）も型を定義
	- **views/*.js の手書きソースは無くなった**（tsconfig の `allowJs` も削除）
- fix(views/score.ts): 型検査で見つかった箇所の修正
	- `delete td.rowSpan` は継承アクセサへの delete で元から no-op だったのでコメント化
	- `separation()` が使っていない `hCmbCol` を作っていたのをやめ、`combining()` と
	共通の `getCmbCol()` に
	- `getElementById()` / `children[i]` / `parentElement` の null 未チェック、
	`dataTransfer` の null 未チェックをガード
	- `dataset.row` への数値代入を `String()` に（暗黙の型変換をやめた）
	- src/CteScore.ts の型と食い違っていた2点をコメントで明示（checkbox の val が
	boolean、tool_put に id を足して送っている）
- fix(views/*.js): 落ちうる箇所の修正（型検査で発見）
	- folder.js: isTrusted が false のとき `vscode` が null で落ちる（`?.` に）。
	メッセージ文が `(tmpwiz.js)` のままだったのも修正
	- tmpwiz.js: 同じく `vscode.postMessage` 3箇所が null で落ちる
	- tmpwiz.js: `getElementById(o.id)` が見つからない時に落ちる
- chore(build): リリースビルドでの二重ビルドを解消
	- `vscode:prepublish` では esbuild が作った `dist/extension.js`（1.6MB）を
	直後に webpack が上書きしていた。build.ts を `--production` 時は
	`./src/extension` を作らないように（開発時のデバッグ実行は従来どおり
	esbuild の出力を使う）
	- 副産物として、webpack が失敗したときに「型検査を通っていない esbuild の
	extension.js」が dist に残る状態も無くなった
- chore(eslint): server/ の指摘664件を解消（server/ は0件に）
	- 原因は型の問題ではなく**モジュール解決の失敗**。`vscode-languageserver` は
	`main`/`types` を持たず `exports` マップのみで公開しているため、
	server/tsconfig.json の `moduleResolution: node`（node10）では解決できず、
	import した値が全て error 型になって no-unsafe-* が629件連鎖していた
	- server/tsconfig.json: `moduleResolution` を `bundler` に（TS7 で廃止予定の
	node10 だった件も解消）、`lib` に `DOM` を追加（src/ConfigBase.ts の型が
	HTMLImageElement 等を参照しているため）
	- server/src/LspWs.ts: `#hCmd2ReqProc` を `cmd` ごとに専用ペイロード型を
	受け取るマップ型に（`T_H_CMD2PROC`）。型注入は振り分けの一箇所のみに集約
	- server/src/LspWs.ts: 診断メッセージの重複判定で、LSP 3.18 の
	`message: string | MarkupContent` を正しく文字列化するように
	- これにより `tsc -p server --noEmit` も0件に（従来は解決失敗で検査が
	骨抜きになっていた）
- **fix(views/score.js): テキストエリアのイベントが一切登録されていなかった件**
	- `for (const ta of ...) ta=> {...}` と、呼ばれない矢印関数を作って捨てていた。
	そのため mdb.Input の初期化・高さ自動調整・input 通知が動いていなかった
- chore: server/src をルートと同じ厳しさ（strict + noUncheckedIndexedAccess）で
検査するようにし、型エラー99件を解消
	- server/tsconfig.json: 独自設定をやめて `../tsconfig.json` を extends。
	webpack の ts-loader は server/src もルート設定で検査するため、設定が違うと
	「片方では必要・片方では不要」な記述になってしまう
	- src/webpack.config.js: 報告を src/ に絞る `reportFiles` の回避策を削除
	- server/src/LspWs.ts: 診断メッセージ表を `H_DIAG_MES`（module スコープ・
	`satisfies`）に切り出し、キーを型 `T_DIAG_KEY` として使えるように。
	index signature をやめたことで28件が解消し、`#chkDupDiag()` のキー指定も
	型で守られるようになった
	- 連想配列への push/add は `(this.#x[k] ??= [])` 形に統一。存在しないキーでの
	実行時エラーの可能性も同時に消えた
	- 配列の分割代入・`match()` 結果・`split()` 結果の undefined を明示的に処理
- chore(eslint): views/ の指摘20件を解消（プロジェクト全体で0件に）
	- tsconfig.json: `types` に `vscode-webview` を追加（`acquireVsCodeApi()` の型。
	`types` を明示していると @types/* の自動取り込みが止まるため）
	- views/store/stVSCode.ts: `cmd2Ex` の引数を `unknown` から `T_V2E` に。
	呼び出し側の型注入が不要になり、かつ型チェックが効くように
	- eslint.config.mts: tsconfig 外の `views/*.js`（素の webview スクリプト）を
	「型情報なし・ブラウザ環境」として検査する設定を追加（従来はパースエラーで
	検査されていなかった）
	- views/*.js: 引数への再代入・case 内の宣言・不要なエスケープなどを修正。
	ループ内ハンドラが外側の可変変数を意図的に参照する `no-loop-func` と、
	素の連想配列に対する `no-dynamic-delete` は views/*.js のみ無効化
	- tsconfig.json: `eslint.config.mts` を include に追加（`import.meta.dirname` が
	未定義扱いになるため。bun-types が ImportMeta.dirname を宣言している）
- docs: README の「拡張機能がユーザー環境で実行するもの」に暗号化機能の用途を追記
## v4.31.0
- fix(marketplace): 無断の `pip install` を廃止し、同意を得てから導入するように
	- src/ActivityBar.ts: `#chkEnv()` は**検出のみ**に変更。fonttools / brotli が
	無い場合はアクティビティバーに「未導入」と表示するだけで、インストールしない
	- src/ActivityBar.ts: `prepPyFontTools()` を追加。フォント最適化を有効にする
	時だけ、実行するコマンドを明示したモーダルで同意を取ってから
	`pip install fonttools brotli` を実行する。【手動で入れる】も選べる
	- src/PrjSetting.ts: フォント最適化 ON の時に上記を経由。断られた場合は
	false を返して設定スイッチを元に戻す（OFF は従来どおり常に可能）
	- src/batch/WfbOptFont.ts: 設定が ON のまま fonttools が無い状態でも
	pyftsubset が不明なエラーを出さないよう、実処理の直前でも同じ確認を通す
	- Windows での PATH 追加（environmentVariableCollection）は fonttools が
	揃っている場合のみ。同意ダイアログと README にも明記
	- 従来はプロジェクトを開いた時点（activate 時）に確認なしで実行していた
- feat: bun がある環境では、生成するタスクを bun / bunx で実行するように
	- src/CmnLib.ts: `cnvPM()` を追加。`npm i` → `bun i`、`npm i -D` → `bun add -d`、
	`npm update|run` → `bun update|run`、`npx` → `bunx` に置換
	- src/WorkSpaces.ts: タスク生成前（`#refresh()` 直前）に `bun -v` で検出
	- src/Project.ts, src/PrjCmn.ts: ShellExecution へ渡す直前に `cnvPM()` を通す
	- src/ActivityBar.ts: アクティビティバー【開発環境】に bun の項目を追加
- docs: 拡張機能がユーザー環境で実行するものを README 冒頭と package.json の
description に明記（npm/bun タスク、pip、テンプレートのダウンロード）
## v4.30.5
- fix(marketplace): npm-check-updates を拡張機能本体のバンドルから外し、npx 実行に変更
	- src/ActivityBar.ts: 動的 import と ncu プロパティを削除
	- src/Project.ts: 「ベース更新」のタスク内で
	`npx --yes npm-check-updates@22 -u --target minor` を実行するように
	(cmd.exe で `^` がエスケープ文字になるため `^22` ではなく `@22` 指定)
	- package.json: dependencies から削除。update スクリプトの `ncu -g` も
	`npx --yes npm-check-updates -g` に
	- build.ts, src/import-meta-url-shim.js: ncu(ESM専用)のための
	import.meta.url シムが不要になったので削除
	- 目的: `~/.npmrc` 読み取り・`process.env` 走査・外部レジストリ通信を含む
	2.5MB の minify 済みチャンクが vsix に同梱されていたため
- fix(build): typescript を 7.0 系から 6.0 系に戻す
	- @typescript/typescript6 と webpack の `compiler: '@typescript/old'` 指定を廃止
	- typescript-eslint が TS7 非対応で eslint が起動しなかった件も解消
- fix(build): webpack の ts-loader が拡張機能と無関係なファイルまで型検査していた件
	- onlyCompileBundledFiles / reportFiles で src/ のみを対象に
	- server/src(緩い server/tsconfig.json で開発)・views/(vite でビルド)の
	エラー105件で production ビルドが停止していた
	(webpack のキャッシュがあるとエラーが出ず、cold ビルドでのみ再現)
- fix(build): vscode:prepublish の先頭で dist を消すように
	- 古いチャンクが残り続け、不要な 2.5MB が vsix に同梱されていた
- chore: .vscodeignore の追加除外
	- bun.lock / dist/*.tsbuildinfo / TODO.md
	- .claude/(settings.local.json が同梱されていた) / eslint.config.mts / tsconfig.eslint.json
## v4.30.4
- fix(debug): DEP0169警告解消のためDebuggerのsocket.ioをwsに置き換え
	- Debugger.ts: socket.io(サーバ)を ws の WebSocketServer に置き換え
	(src/Debugger.ts:18,76) 単一ソケットでの (type, o) メッセージングのみ
	使用しており、room/namespace/ack等の高度機能は未使用のため代替可能と判断
	- package.json: socket.io を削除し ws, @types/ws を追加
	- 静的解析・--trace-deprecationによる動的確認の両方で
	url.parse() 呼び出しが解消されたことを確認
- docs: タグリファレンス・コードヒントの変更
	- [stopfadese] 音声フェードの停止 を廃止、不要に
	- [playbgm] 手直し
## v4.30.3
- fix: 体験版はビルド時 update 下に更新用ファイルを生成しないように
	- 体験版かどうかは setting.sn での変数 const.体験版 の設定による
## v4.30.2
- fix: ベース更新・暗号化処理でエラーが発生した場合、モーダルダイアログで通知するように
## v4.30.1
- fix: インストーラービルドで _index.json などを生成しなくなっていた件
- fix: @typescript-eslint/restrict-template-expressions 無効化を使わないように
- fix(server/src/LspWs.ts): 型宣言修正
- fix(src/CteScore.ts): 型宣言修正
## v4.30.0
- feat(src/batch/WfbSettingSn.ts): 「体験版か」チェックを入れた状態で、【このアプリについて】画面などで【タイトル + ' 体験版'】表示になるように
## v4.29.0
- feat(src/batch/WfbSettingSn.ts): 【設定画面】-【テンプレ】で「体験版か」チェックを入れた状態では、アプリインストーラー生成時のファイル名末尾に「_ex」を付けるように
## v4.28.0
- feat: テンプレバージョンを cjs と esm の別々に表示・管理するように
- fix(src/img/activity_bar.png): README.md の表示イメージを最新に
## v4.27.5
- fix: CHANGELOG.md を読み込んでのテンプレバージョン判定で、/\n## v(.+)\s/ にて判定するように
	- src/ActivityBar.ts
	- src/PrjSetting.ts
- doc: タグ情報修正
	- src/md/playbgm.md
	- src/md/playse.md
## v4.27.4
- fix: PSD ファイル処理でのエラー時、エラーメッセージが表示されない件
## v4.27.3
- fix: 暗号化時に doc_crypto/app/icon.png の準備をしていなかったのを修正
## v4.27.2
- fix: テンプレ package.json に publisher 項目追加対応
## v4.27.1
- fix: 【cjsテンプレ】暗号化時に doc_crypto/app.js, app/index.htm の準備をしていなかったのを修正
## v4.27.0
- feat: エンジンバージョンを cjs と esm の別々に表示・管理するように
- fix(src/ActivityBar.ts): Node.js v24 アクティブ LTS 開始 につき、環境チェック値も更新【v24.11.0 以上必須】
## v4.26.4
- fix: diff.json をソートするように
## v4.26.3
- fix: win/mac 版パッケージビルド時に electron-builder@26.0.15 をインストールするように
	- electron-builder が beta版を正規ルートでリリースしてパッケージビルドできなくなるため、その対応
- fix: その他関連手直し
## v4.26.2
- fix: マクロ・プラグイン定義ジャンプリンクが表示されなくなっていた件
## v4.26.1
- fix: ESLint 設定手直し
	- @eslint/js: configs.recommended
	- typescript-eslint: configs.strictTypeChecked
	- typescript-eslint: configs.stylisticTypeChecked
	- jest.configs['flat/recommended']
	- plgImport.flatConfigs.recommended
	- plgImport.flatConfigs.typescript
- fix: 使い回す定数オブジェクトはファクトリメソッドで
	- なんらかの理由で定数が変更されたりディープコピーに弱かったりするため
## v4.26.0
- feat: バッチ処理方針変更。なるべく本体側で行い、最小限の実処理のみ委託するように
	- やりとりの数が増えるとオーバーヘッドになるので、ログファイルに依頼の配列を内蔵（order 渡し -> log 返し）
	- sharp は macOS/win・CPU arch など環境ごとのインストールが必要で、どうしてもバッチ処理として外部に出さざるを得ない
	- feat: 音声最適化は本体側でできるようなので、非バッチ・内蔵化
	- feat: フォント最適化は Python コールだけなので、非バッチ・内蔵化
- fix: 主要機能の全体的な動作再確認
- fix: async / await 関連の不具合修正
- fix: 開いてないドキュメントでの NFD 文字警告の行列位置がダミー値だった件
- fix: 画像ファイル名にマウスホバーしたさい、画像が表示されない件
- fix: 画像・音声最適化で大量のファイルを処理するさい、数個処理漏れがある件
	- p-queue 不使用と async / await 関連の不具合修正による
	- 画像最適化で 331 個近いファイルで発生
	- 音声最適化で 90 個近いファイルで発生
- fix: ライブラリ更新
	- 廃止・不使用に
		- await-notify
		- p-queue
	- 内蔵に
		- fluent-ffmpeg
		- psd.js
	- ライブラリ変更
		- string-replace-async -> str-async-replace
			- メンテが四年前 -> 二年前、多機能につき
- fix: ESLint 導入、一部指摘無効化しつつも全ソースクリンナップ完了
	- @eslint/js: configs.recommended
	- typescript-eslint: configs.strictTypeChecked
	- typescript-eslint: configs.stylisticTypeChecked
- refactor: 大リファクタリング大会
## v4.25.3
- fix(src/WatchFile2Batch.ts): ファイルを一気に追加・変更・削除すると、一回ずつ処理が走るのをひとまとめに
- fix: ファイル追加・削除でファイル不存在エラーが消える・出現するように
- fix(src/WatchFile2Batch.ts): path.json 更新処理を手直し
- fix(src/WfbOptSnd.ts): 画像最適化・音声最適化処理のログの扱い処理が実行されていなかった件
- refactor: リファクタリング
## v4.25.2
- fix: 暗号化フォルダ移動、念のため暗号化 OFF -> ON に
	- 旧テンプレ：doc/crypto_prj        -> doc_crypto/prj
	- 新テンプレ：doc_crypto/crypto_prj -> doc_crypto/prj
- refactor: Project <-> LSP での type や値は LSP 側 server/src/LspWs.ts に置く方針で
## v4.25.1
- fix(server/src/LspWs.ts): スクリプト変更でファイル存在チェックなどが反応しない件
- fix(src/WatchFile2Batch.ts): 起動時、PSD ファイル処理必要性チェックの sn 新旧比較で、非暗号化状態でのミスを修正
- fix(src/ActivityBar.ts): 初期化プロセス手直し
## v4.25.0
- feat(src/WatchFile2Batch.ts): 起動時、PSD ファイル処理必要性チェックの sn 新旧比較を暗号化状態対応に
- feat(src/WatchFile2Batch.ts): ファイル更新・変更時、最適化処理など生成物を削除しているが、その暗号化ファイルも削除するように
- fix: イベント発生とその処理、非同期処理の見直し
	- fix(src/WatchFile2Batch.ts): バッチ実行中のファイル変更検知抑制で、排他的フラグ（WatchFile2Batch.#watchFile）立てを exeTask() ではなく #addSeq() 単位で行うように
	- fix(src/WatchFile2Batch.ts): ファイル置き換えのときに onDidDelete -> onDidCreate と二つイベントが発生するが、それより後に処理を開始したいので遅延するように
	- fix: 暗号化 ON＋画像最適化 ON で、以下を動作確認や修正
		- ✅ prj/bg に jpg ドラッグで最適化・暗号化も
		- ✅ src/prj_base/bg に jpg ドラッグで最適化・暗号化も
		- ✅ 音声最適化でも同様に
	- fix: 立ち絵素材生成機能で PSD 更新で処理をしていなかった件
		- ✅ 立ち絵素材生成
		- ✅ 画像最適化
		- ✅ 暗号化
		- ✅ 素材最適化＋暗号化
- fix(src/ActivityBar.ts): Node.js v22 アクティブ LTS 開始 につき、環境チェック値も更新【v22.20.0 以上必須】
- perf(src/ActivityBar.ts): 初期化プロセス並列化・遅延モジュールロード推進
- fix(server/src/LspWs.ts): LSP 側の診断情報処理でエラーになっていた件
- fix(views/lib): bootstrap-5.3.8 に更新
- refactor: リファクタリング
## v4.24.3
- fix: 暗号化 ON状態で、最適化すると暗号化出力が消える件
	- 暗号化 ON
		- ❌ 音声最適化 ->ON
			- 暗号化ファイルが消えてしまう
		- ❌ 音声最適化 ->OFF
			- 削除する
			- ❌（src/prj_base から復帰した）非最適化ファイルから暗号化ファイルを生成すべき
	- 暗号化 OFF
		- ✅ 音声最適化 ->ON
		- ✅ 音声最適化 ->OFF
- fix: 暗号化 ON状態で、ファイル上書き更新すると二回に一回ぐらいの頻度で暗号化ファイルが消える
- fix: 暗号化 ON＋画像非最適化状態
	- ファイル個別更新 -> 暗号化は出来てる
- fix(src/md/wait_tsy.md): [wait_tsy] の chk_exist_tw 属性廃止の対応
- refactor: 巨大クラス(src/Project.ts)をリファクタリング
## v4.24.2
- fix(src/Project.ts): 開いた sn で文字コードが utf8・utf16 が区別なく UNICODE になる件
- fix(server/src/LspWs.ts): 文字コードエラー -> エラー で両方のエラー表示が残る件
- fix(server/src/LspWs.ts): utf8 にしてエラーにすると、以前のエラーが復活する件
## v4.24.1
- fix: 画像最適化処理・音声最適化処理の非同期処理を修正
## v4.24.0
- feat(src/Project.ts): sn・json の文字コードが ASCII と UTF8 以外の場合はエラーに
	- VS Codeでエンコーディングを変更、自動判別するには：Visual Studio Code TIPS - ＠IT https://atmarkit.itmedia.co.jp/ait/articles/1806/01/news051.html
- fix(src/WfbSettingSn.ts): （シンプルテンプレなど）setting.sn が存在しないプロジェクトで内部的にエラーが発生していた件
	- v4.23.1 デグレード
## v4.23.2
- fix: パッケージ中にエラー発生時にサイドメニューのボタンが押せない状態から抜けられなくなる件
- fix(src/PrjTreeItem.ts): 新テンプレにおけるアプリビルドの npm scripts 名変更（app_prd -> app_bld）
## v4.23.1
- fix(src/batch/cnv_mat_pic.ts): トップレベル await に警告が出るので即時実行関数式に
- fix(src/batch/cnv_mat_snd.ts): トップレベル await に警告が出るので即時実行関数式に
- fix(src/Config.ts): path.json のファイル名重複カウント数が 1 多かったのを修正
- refactor: 巨大クラス(src/Project.ts)をリファクタリング
	- 新クラス作成、ファイル更新検知ハッシュ src/HDiff.ts
	- #exeTask()、#updPathJson() -> src/WatchFile2Batch.ts へ移動
- refactor: 巨大クラス(src/PrjSetting.ts)をリファクタリング
	- 立ち絵素材生成機能（-> src/WfbOptPic.ts）へ移動
- test（test/Encryptor.test.ts）: テスト失敗を修正
## v4.23.0
- feat(src/WatchFile2Batch.ts): フォルダごと追加・削除した際にもファイル追加・削除時に発動する機能を実行するように
- feat(src/WatchFile2Batch.ts): ファイル名変更イベントを処理するように。ファイル削除・追加時の処理を行う
- feat(src/batch/cnv_psd_face.ts): 立ち絵素材生成機能でレイヤがキャンバス外にはみ出す場合にエラーメッセージを出すように
- feat(src/Config.ts): ファイル名は濁点(゛)・半濁点(゜)など合成文字を避けるよう警告
- feat(src/Project.ts): src/diff.json に追加し削除したファイル名が残るので拡張機能起動時に削除するように
- fix(src/WatchFile2Batch.ts): src（か core）/resource フォルダへの psd 追加時に、画像最適化OFFでも処理が走る件
- fix(src/WatchFile2Batch.ts): ファイル追加・更新・削除イベントからの処理が動かない件（前回のデグレード）
- fix(src/Project.ts): 新テンプレで暗号化ができなかった件
- refactor: フォントサイズ最適化処理クラス化など、リファクタリング
- refactor: LSP まわりをリファクタリング
- refactor: 巨大クラス(src/Project.ts, src/PrjSetting.ts)をリファクタリング
	- 新クラス作成
		- src/WatchFile2Batch.ts
		- src/WfbOptFont.ts
		- src/WfbOptPic.ts
		- src/WfbOptSnd.ts
		- src/WfbSettingSn.ts
		- src/WPFolder.ts
## v4.22.0
- feat: 素材自動変換をリファクタリング、クラス化して抽出
	- src/WatchFile2Batch.ts
	- src/WfbOptPic.ts
	- src/WfbOptSnd.ts
- fix: 設定画面の手直し、ビルド環境修正
- fix: 非同期処理見直し、手直し
- feat: ファイル構成変更に伴う自動ファイル移動処理追加
- fix: ファイル構成変更
	- バッチファイルとそのログを移動（/build/ -> /src（か core）/batch/）
	- 画像・音声最適化処理の元ファイル退避先フォルダを移動（/doc/prj_base/ -> /src（か core）/prj_base/）
- fix: src（か core）/resource フォルダがなければ生成
- fix: 分かりにくいので ensureDir ではなくエイリアスの mkdirs を使うように
- fix: キーワードを変数化・共通化
- fix: 全バッチファイルの非同期処理見直し、手直し
	- p-queue バージョンは最新で問題ない事を確認
- fix: バッチファイルのログファイルソートを修正
	- fix: 表示部でのソートは行わないように
		- views/vue/StgPicOpt.vue
		- views/vue/StgSndOpt.vue
- fix(server/src/LspWs.ts): スニペット追加忘れ修正（longpress・swiperight・swipeleft・swipeup・swipedown）
## v4.21.3
- fix(src/Project.ts): 新テンプレでの暗号化処理を修正
- fix(src/PrjSetting.ts): 設定画面による prj.json 変更で、save_ns がテンプレのままなら debuger_token を空白とする（使用者のみセットさせる）
- fix(src/PrjSetting.ts): save_ns が以下のどれかの場合は「テンプレのまま変更されていない」と判定するように
	- tmp_esm_uc
	- tmp_cjs_sample
	- tmp_cjs_hatsune
	- tmp_cjs_uc
	- sn_sample
	- hatsune
	- uc
- fix(src/PrjSetting.ts): 設定画面による package.json 変更で、artifactName に `\${name}-\${version}-\${arch}.\${ext}` を設定するように。`\${name}`を置換せず。
## v4.21.2
- fix(src/PrjSetting.ts): build.productName が NFC正規化文字を含むと macOS アプリが起動せずクラッシュする件
	- electron-builder 不具合と思われるが、その対策で build.productName を NFD正規化文字列とするように
- fix(src/Project.ts): electron-builder が win で実行できない不具合修正
	- 【./node_modules/.bin/electron-builder】指定で実行できないため、パス通し設定を settings.json に追記するように
## v4.21.1
- fix(src/PrjTreeItem.ts): 暗号化処理をEMSテンプレ対応に
- doc: [page to] で oldest, newest, load ボタンやショートカット追加
- doc: [page] 記述更新
	- ページ遷移状態 -> ページ移動状態に表現変更
- doc: [stop_quake] に canskip 属性があるのは無意味なので削除
- fix: m4a（その他拡張子も）を追加しても path.json が更新されない件
## v4.21.0
-feat(src/batch/cnv_psd_face.ts): v4.18.0 からの立ち絵素材生成機能をEMSテンプレ対応に
-feat: バッチ処理のエラー・処理の流れを修正
## v4.20.5
- fix(src/Project.ts): 画像・音声ファイルの追加削除でありません系エラーが変化しない件
## v4.20.4
- fix(src/Project.ts): プラグインフォルダが無い場合に自動ビルドが走らない件
- fix(src/Project.ts): 暗号化処理初期化で型エラー発生していたのを修正
- fix(src/Project.ts): ミス修正
- fix(src/Project.ts): core/plugin フォルダが無い場合は作るように
	- core/webpack.config.js, core/web4webpack.js などの都合
- fix(package.json): フォルダが開かれていない場合に表示する【テンプレートから始める】がボタンではなくリンクになっていた件
## v4.20.3
- fix(src/PrjSetting.ts, server/src/LspWs.ts): フォント変更の有無チェックでスクリプトを直接さわらないとエラーが消えない件
- fix(ActivityBar.ts): NodeJS LTS 更新につき、v22.17.0 LTS 推奨に更新
- fix(ActivityBar.ts, views/tmpwiz.htm):tmp_esm_uc に合わせて旧テンプレを新レポジトリに移行
	- 「master/main」問題もあるので新規で
- fix(src/Project.ts): package.json に【"postinstall": "npm run webpack:dev"】をなければ追加するよう
	- npm-scripts の rebuild タスクから同処理を削除、置換済みかどうかの判断基準に
- fix(src/Project.ts): 旧ビルドによる中間ファイル（.vendors-node_modules_*.js）を削除
## v4.20.2
- fix: image-size の仕様変更対応（string-replace-async 使用）
- fix: ライブラリ更新
	- Electron 37.0.0 (Stable)
	- vite v7.0.0
## v4.20.1
- fix: バッチファイルを esm化（移行忘れ残３つ）
- fix: ライブラリ更新（p-queue 6.6.2 -> 8.0.1(esm) に）
## v4.20.0
- feat: 2025 新テンプレ：パス変更対応
	- doc/app/icon.png -> doc/icon.png
	- doc/app.js -> src/main/main.ts
- feat: 2025 新テンプレ：ボタンＵＩ対応
	- デバッグセッション開始は未サポート
- docs: コードブロックライセンス年更新
## v4.19.0
- feat(Project.ts): プラグインインデックスを js => json 形式に更新
- feat(Project.ts): 2025 新テンプレ：パス変更対応（core → src）
- feat(Project.ts): プラグインを ts で書いた場合にも対応するように
- fix: startsWith、endsWith を積極使用
- chore: パッケージマネージャー・tsx・vitest/jest を bun 担当に
- fix: バッチファイルを esm化
	- esm テンプレでないとパフォーマンス警告が出るが動作する
## v4.18.5
- test: jest を vitest に移行
## v4.18.4
- fix(tsconfig.json): 設定再検討、それにともなう記述修正
## v4.18.3
- fix: esbuild-jest を tsx に切り替え
- fix(ActivityBar.ts): NodeJS LTS 更新につき、v22.10.0 LTS 推奨に更新
## v4.18.2
- fix(立ち絵素材生成機能): psd ファイルが複数あると「PSDファイル変換」通知が複数現われ二つ目以降が残ったままになる件
## v4.18.1
- fix(立ち絵素材生成機能): スクリプトで不要な【&const.ae.立ち絵.〜】記述を削除
## v4.18.0
- feat: core/resource/ に psd ファイルを置くと、doc/prj/face/ 下に立ち絵表示が可能となる素材を生成する機能
	- レイヤごとに 透過png として出力
	- ただし一番下のレイヤまたはフォルダ内レイヤは psd キャンバスサイズの 透過png として出力
	- 必要な [add_face] を羅列した sn スクリプト
- test: esbuild-jest がメンテされてないので ts-jest に切り替え
- fix: ターミナル系処理のポイント文字をカラフルに
- fix: リファクタリング
## v4.17.1
- fix: 仮に NFC 変換しても変化がない NFD 文字は警告しないように
- fix: 開いてないテキストでエラー位置は仮のままだが、開いたら再走査するように
## v4.17.0
- feat: 文字の Unicode正規化形式が NFD の場合に警告するように
- feat: NFD 警告のマウスオーバーで NFC に変換するコードアクション追加
	- クリックするだけで修正する機能
- fix(prj.json): debug 部の dumpHtm 記述抜けを追加
## v4.16.11
- docs: [page]（ページ移動）key属性追加
- docs: 表記ゆれ統一「何もしない」→「なにもしない」
## v4.16.10
- docs: [page]（ページ移動）to属性候補に exit、load 追加
- docs: 組み込み変数 const.sn.screenResolutionX、Y 追加
- docs: 組み込み変数 const.sn.isPaging 追加
- docs: 組み込み変数 save:const.sn.styPaging 追加
- docs: 組み込み変数 sys:const.sn.aPageLog 追加
## v4.16.9
- fix(イベント): [event] key 属性での修飾子キー（AltやShift）でMetaも指定できるように
	- Macは ⌘ Command キー、 Windowsは Windows キー ⊞。
- fix: doc/app.js 自動書き換えでアプリウインドウサイズ width, height を置換しないように。初期値項目廃止につき
## v4.16.8
- fix(設定画面ーアプリ): バージョン項目をセマンティック バージョニング 2.0.0 でチェックするように
	- electron-builder で Invalid version エラーになるため
## v4.16.7
- fix: グレースケールの綴りミス修正（greyscale -> grayscale）
## v4.16.6
- docs(タグ説明[tsy]): filter などフィルター関連属性追加
- docs(タグ説明[tsy]): name 属性説明抜けにつき追加
- docs(タグ説明[wait_tsy]): chk_exist_tw 属性追加
## v4.16.5
- feat: キーワード「フィルター名」追加
- docs(タグ説明): [add_filter][clear_filter][enable_filter]追加
- docs(タグ説明): [lay] に filter・enable_filter 属性追加
- docs(タグ説明): [clear_lay] の filter 属性を clear_filter に変名
	- docs(タグ説明): [lay] に clear_filter 属性追加
	- docs(タグ説明): [er] に clear_filter 属性追加
## v4.16.4
- fix(設定画面): アプリタブで入力すると、基本情報タブで入力した値が古いモノになってしまう件
	- 原理的に逆もあり
	- （内部原因メモ）vue内部に二重化していた。vue扱う値のみを PrjSetting.ts に返すように
- refactor(src/PrjSetting.ts): リファクタリング
## v4.16.2
- fix(テンプレから新プロジェクト作成): 動作してなかったので修正
- fix(テンプレからプロジェクト更新): 動作してなかったので修正
## v4.16.1
- fix(組み込み変数): const.sn.fn2ext.json 追加
## v4.16.0
- feat: [macro]の引数説明記述で、値域・型について機能追加
	- （注釈）%layer?='レイヤ名|mes|処理対象の文字レイヤ' なら「レイヤ名」部分の件です
	- feat: 全角セミコロン「；」後は無視する。コメントを書ける
	- feat: 「一文字」追加。記述時チェックを行い、文字数が１でなければエラー通知
	- feat: 「整数」「実数」、後述の列挙型など追加（詳細は後述）。マクロ使用時チェックを行い、違反ならエラー通知
	- feat: 引数型の表記ゆれ統一と新規追加
		- 画像ファイル名、レイヤ名などのキーワード
			+ 存在しない場合にエラー通知
		- 一文字
			+ 文字数が１かどうかチェック
		- 整数
			- 【旧表記】Integer -> 整数
				+ 正負ありの整数
		- 実数
			- 【旧表記】Number -> 実数
				+ 正負ありの実数。整数も含む
			- 【旧表記】Number -> 0.0〜
				+ 非負実数
			- 【旧表記】正負の実数値 -> 実数
			- 【旧表記】横座標 -> 実数；横座標
				+ 「実数」が型表記、「；」以降はタグ入力者向け説明
		- 0.0〜1.0；透過度
			- -360.0〜360.0；角度
				+ 数値の範囲指定。下限上限を実数扱いチェック
		- 1〜
			+ 正の整数、上限なし。数値の範囲指定は上限を省略すると上限なしに
		- 0〜
			- 【旧表記】Integer -> 0〜
			- 【旧表記】ミリ秒数 -> 0〜；ミリ秒
				+ 非負整数、上限なし
		- fore、back
			- 【旧表記】Boolean -> true、false
			- num、int、uint、bool、str
				+ 列挙型
		- 色指定。0x000000など
			+ という「〜」「、」を含まない説明文字列を書くと、チェックなし
			- 【旧表記】String -> 文字列
				+ または具体的な内容説明に
		- [tsy]系の属性 -> 相対値か絶対値
			+ 説明文字列、チェックなし
	- feat: 値域・型の後ろに【（カンマ区切りで複数可）】を付加すると複数指定可能な引数となり、カンマ区切りで記述時チェックでエラーにならなくなる
		- すでに「レイヤ名（カンマ区切りで複数可）」はあった
		- （半角カンマ区切りで複数可能）->（カンマ区切りで複数可）
		- aaa、bbb（カンマ区切りで複数可）
			+ 列挙型で複数指定可能な場合
	- feat: （カンマ区切りで複数可）でエラーが出た際、どの項目でエラーになったか分かりやすいよう個別にエラー波線を引くように
- fix: [macro]の引数説明記述で、値域・型の表記ゆれ統一と新規追加
- refactor: タグ・マクロ引数チェックまわりのリファクタリング
- refactor: src/md2json.ts と入力の *.md で２セクション目をタブ区切りではなくバッククオート「`」区切りに変更、タブでは間違えやすいので
- テンプレ、拡張機能も随時、引数説明記述を拡張機能v4.16.0準拠に
## v4.15.0
- feat(src/Encryptor.ts ほか): brix/crypto-js 使用廃止、Web Crypto API へ移行
	- 暗号利用モードを CBC から GCM、SHA-512 へ変更、より強固に
	- RIPEMD-160 の使用廃止、SHA-512 ハッシュや UUID v5（SHA-1を使用）に
	- BREAKING CHANGE: 暗号化データに互換性なし、再生成必須
- feat(IPluginInitArg): setDec(), setEnc() I/Fを async化
	- crc32 は使用継続、ライブラリページのベストプラクティスに従い記述変更
	- async setDec()は string 専用とする
	- async setDecAB()追加、ArrayBuffer 専用とする
- fix: 暗号化ファイルサイズをやや削減（以下はテストデータでの一例）
	- main.sn ... 3031 to 3047(1.00527879)
	- wood04.mp3 ... 3995 to 4017(1.00550688), until to 7132(1.78523154)
	- prj.json ... 650 to 888(1.36615385)
	- free0509.mp3 ... 1796953 to 1796975(1.00001224), until to 1804937(1.00444308)
	- _yesno.png ... 18722 to 18744(1.00117509), until to 26706(1.42645017)
	- title.jpg ... 406121 to 406143(1.00005417), until to 414105(1.01965917)
	- nc10889.mp4 ... 369411 to 369433(1.00005955), until to 377395(1.02161278)
- fix(src/Encryptor.ts ほか): 初期化・enc()・enc()などを非同期・ArrayBuffer入出力I/Fに
- fix(test/Encryptor.test.ts): 暗号処理のテスト不合格状態を解消
- fix(ActivityBar.ts): NodeJS LTS 更新につき、v20.11.0 LTS 推奨に更新
- fix(envinfo.htm): NodeJS DLリンクが切れてたのでサイトトップに修正
- fix(tsconfig.json): suppressImplicitAnyIndexErrors・newLine 削除（TypeScript 5.5 以降は完全に削除されるので）
- fix(brix/crypto-js, node-fetch): 不要になったライブラリ削除、お世話になりました
- fix(src/Project.ts): removeSync、ensureDirSync、outputJsonSync、outputFileSync など Sync系をなるべく await に統一
- fix: ライブラリ更新
- fix: @vue/eslint-config-typescript 削除、@typescript-eslint/eslint-plugin か @typescript-eslint/parser インストールで干渉するので
- docs: コードブロックライセンス年更新
## v4.14.6
- fix: Uint8Array.slice 使用箇所を subarray に
- docs: 組み込み変数：IFスタックの深さを返す const.sn.aIfStk.length 追加
- docs: 組み込み変数 const.sn.last_page_plain_text 追加
## v4.14.5
- docs: タグリファレンス・コードヒントの変更（[page]にstyle追加、等）
## v4.14.4
- docs: タグリファレンス・コードヒントの変更
	- [ws]にクリックキャンセルで再生停止しない機能 stop=false （デフォルト=true）追加
	- BREAKING CHANGE: [wt][l][p][s]に global 属性（デフォルト=true）追加
	- BREAKING CHANGE: [wait_tsy][wv][ws][wl][wf][wb] の global 属性デフォルト血を true に
	- canskipとglobalを同時にtrue指定できない制限を撤廃
	- [wait]の global 属性を廃止、イベント発生待ちを行わない仕様で無意味につき
	- [set_cancel_skip] スキップ中断予約 を廃止、不要に
- fix: ライブラリ更新、リビルド
## v4.14.3
- fix: [l][p]の新属性 x,y,width,height をコードヒントに追加
## v4.14.2
- fix: フォント最適化機能などバッチ処理系でエラー【Error: Cannot find module 'fs-extra'】になる件
	- 今までできてたプロジェクトでもダメになった？　ので、明確に devDependencies ライブラリに追加
- fix: [event]スニペットなどでkey属性の候補が正しく表示されない件
- fix: タグリファレンスの変更を拡張機能 md に反映
	- [button][link]に url 属性を追記、[event]には既にあったが更新
	- [quake][tsy][tsy_frame]の repeat属性で、0だけでなく負の値を指定した場合は無限ループとするように
	- [quake]に属性 delay、repeat、yoyo の追記
	- [link]の style_disable, r_style_disable 属性デフォルト値を【color: gray;】に
## v4.14.1
- fix: 暗号化と画像・音声最適化での連携処理の全面再チェック・修正
	- fix: 暗号化状態でスクリプトファイルを追加時、path.jsonは更新するがその暗号化をしない件
	- fix: 暗号化状態＆画像・音声最適化状態でそれらのファイルを更新時、その暗号化をしない件

	- fix: 暗号化状態で画像・音声最適化状態を切り替えると、切り替え前のファイルが暗号化フォルダに残る件
	- fix: 画像・音声素材やその最適化ファイル削除時、暗号化フォルダから削除していなかった件

	- fix: 画像変換画質変更による最変換時、一部ファイルが削除される件
		- ファイル変更監視の適切な一時停止がなされてなかった
	- fix: 音声変換エンコード変更による最変換時、一部ファイルが削除される件
		- ファイル変更監視の適切な一時停止がなされてなかった
	- fix: 暗号化状態で音声変換エンコード変更による最変換時、前エンコードの暗号化ファイルが残る件

	- fix: 画像・音声最適化状態切り替え時に path.json を再作成していなかった件
	- fix: 音声エンコーダー切り替え時に path.json を再作成していなかった件

	- fix: 画像・音声最適化状態を する にした際、diff.json にキーに余分な「base/」がついたものが追加される件
	- fix: jpg ファイル差異を検知しない場合があったため、ハッシュ精製バイト数を 1024→1024 *20 に拡大
	- fix: 単体音声ファイル最適化時、build/cnv_mat_snd.json がそのファイルひとつになってしまう件

	- fix: 画像・音声最適化バッチ、リファクタリング
	- fix: ファイル監視まわりの非同期・動機を厳格化・再検討
## v4.14.0
- feat: 【設定】【フォント情報】のフォント最適化処理で、フォントファイルに含まれない文字があった場合に警告表示するように
- feat: 【設定】【フォント情報】のフォント最適化処理のログファイルを確認できるように
## v4.13.1
- fix: 変数代入文字列をフォント生成対象とする機能、&代入で変数名文字列を対象としていたミス修正
- fix: 変数代入文字列をフォント生成対象とする機能、text属性が & 始まりの場合は変数名なので処理しないように
- fix: [lay]も[span]と同様に、font-family 確認でフォント切り替えするように
- fix: 半角空白を含むファイル名のフォント最適化に失敗していた件
- fix: core/font/font.json の環境値を塗りつぶすように
## v4.13.0
- feat: 派生スクリプト xx@@@yy.sn（@が３つ＋接尾辞形式）を開いた際、基底スクリプト xx.sn からの継承内容をインレイ表示するように
- 既知の問題
	- 起動直後にインレイ表示されない件。少しスクロールなどで表示更新をうながせば表示されるが……。
## v4.12.1
- feat: 変数代入文字列をフォント生成対象とする／しない切り替える機能
	- AIRNovelの【;#VAL2FONT】にあたる機能
	- [macro]の nowarn_unused 属性のように、[let]文の「SKYNovelゲーム中では無視される属性」として表現し、拡張機能が使う
	- 属性 val2font …… これ以降（〜スクリプト終端）での変数代入文字列をフォント生成対象とする／しない切り替え
	- 属性 val2fontNm …… これ以降フォント生成対象とする際のフォント名
- fix: イベント名に「sn:chgDarkMode」「sn:chgNavLang」追加
- fix: 組み込み変数「const.sn.navigator.language」「const.sn.sound.【buf】.playing」追加
## v4.12.0
- feat: [設定]画面-[パッケージ]-[アプリアイコン]画像から自動作成、角丸もサポート
## v4.11.0
- feat: 画像最適化：素材ファイルの複数個ドロップにも対応
- feat: 音声最適化：素材ファイルの複数個ドロップにも対応
- fix: バッチ処理の起動高速化
## v4.10.7
- fix: フォルダごと追加・削除に対応、ファイルを含んでいる場合にも対応
	- fix: フォルダごと削除時、フォルダ内ファイルごとの削除イベントが発生しない件
- fix: フォルダごと削除時、暗号化フォルダ・prj_base に残る件
- fix: [... fn= label=] 系ホバーで同じ内容の【リンクを開く】が重複する場合がある件
- fix: 開発環境表示で npm バージョンの末尾に改行コードが入っていた件
- fix: 初期化処理が二度走る件
- fix: 内部エラー修正
## v4.10.6
- chore: build.ts での esbuild v0.17.0 対応
- fix: package.json：不要になった activationEvents を削除
- fix: ライブラリ更新
## v4.10.5
- docs: コードブロックライセンス年更新
- fix: テンプレ初回オープン時、更新確認処理をしないように
	- 【更新があります。【ベース更新】ボタンを押してください】を表示しない
- fix: ライブラリ更新
## v4.10.4
- fix: テンプレ初回オープン時、自動ビルド後に文法チェックを改めて行うように
## v4.10.3
- fix: 設定：【テンプレ】でチェックボックスを変更しても戻されてしまう件
- fix: [link]に enabled, style_disable, r_style_disable 属性追加
## v4.10.2
- fix: 設定：【基本情報】で【作品タイトル】などを変更しても package.json の build が更新されない件
	- 以下の三項目（v3.21.0 でのデグレード）
		- appId
		- productName
		- artifactName
## v4.10.1
- fix: script/setting.sn の変更が暗号化されない件
## v4.10.0
- feat: script/setting.sn の変更が（設定画面を開き直さなくても）GUI変更に追従するように
- fix: script/setting.sn の音量がGUIで変更できない件
## v4.9.8
- fix: 音声最適化：並列処理の同時実行数を最大10とするように（by p-queue@6.6.2）
	- 無制限の並列処理をすると、数百〜千個でフリーズするので
- fix: 画像最適化：並列処理の同時実行数を最大50とするように（by p-queue@6.6.2）
## v4.9.7
- fix: 画像最適化：breakpage.json などの置換に失敗する場合があった件
- fix: 画像最適化：置換する必要のない htm ファイル置換での無用な警告を抑制
## v4.9.6
- fix: コード補完機能：キーワード探知でなくなったキーワードが削除されなかった件
## v4.9.5
- fix: コード補完機能：「=」起動で正しい属性判定をしない場合があった件
	- AnalyzeTagArg.ts parseinDetail() の修正
- fix: コード補完機能：属性値が %始まりのマクロ引数の場合はキーワード候補に含まないように
- fix: コード補完機能：「サウンドバッファ」関連のコード補完を作り忘れていたのを修正
	- 対象タグ
		- [button]
		- [fadeoutse]
		- [fadese]
		- [link]
		- [playse]
		- [stopfadese]
		- [stopse]
		- [volume]
		- [wf]
		- [ws]
		- [xchgbuf]
## v4.9.4
- info: 拡張機能公開先を新アカウントに
	- https://marketplace.visualstudio.com/items?itemName=famibee2.skynovel2
	- Visual Studio Marketplace Publisher 旧アカウントにログインできないため
- fix: 【return undefined】をなるべく【return null】に
	- 【参考】JavaScript の undefined と null を完全に理解する http://nmi.jp/2022-10-17-Understanding-Undefined-And-Null
- fix: ライブラリ更新
## v4.9.3
- fix: ホバー：マクロ定義の sumに \n（改行）が入ってないと、【定義位置〜】リンクが表示されない件
## v4.9.2
- fix: ホバー：タブなどにホバーすると【undefined】表示されるのを抑制
- fix: フォルダビュー：表示まわりやや手直し
## v4.9.1
- fix: フォルダビュー：デザイン更新
	- 表示列数変更ボタンをアイコンに
	- 表示列数初期値を 3 に
## v4.9.0
- feat: 画像サムネイル・音声・動画の一覧が見えるフォルダビューを追加
	- 以下の手段で開ける
		- フォルダをエディタに Shift + ドロップ
		- フォルダを右クリック→【SKYNovel GUIで開く】をクリック
- feat: フォルダビュー：画像サムネイル（やリンク）をエディタにドロップすると、素材ファイルドロップと同処理をするように
- feat: フォルダビュー：「1 列」「2 列」「3 列」ボタンでサムネイルを横に並べる数とサイズを変更できる
- feat: フォルダビュー：フォルダ内素材増減で表示も更新する
- fix: エクスプローラービューのコンテキストメニュー項目【SKYNovel GUIで編集する】を【〜GUIで開く】と変更
	- fix: doc/prj/prj.json で上記コンテキストメニューを選択しても設定画面が開かなかった件修正
- perf: FileSystemWatcher 削減
- chore: Bootstrap v5.2.2 に更新
- Win 動作確認済み
## v4.8.0
- feat: [macro]に snippet_ext 属性追加、スニペット候補に追加できる
	- 指定できる値は以下の通り（属性のコード補完で選択できる）
		- SP_GSM
		- SOUND
		- FONT
		- SCRIPT
	- 別々のマクロで追加された場合、降順ソートでタグより先に選択肢表示する（例：fg2,fg,lay）
		- 解析でマクロ定義に出会うタイミングに関係なく一定の選択肢表示をさせるため
		- あと fg2を先、fgを後にしたいという要請からも
## v4.7.0
- feat: 画像ドロップ時のスニペットに属性 layer を追加
- feat: ドロップ時のスニペットにキーワード【 {{画像レイヤ名}} など】を使えるように
- fix: ファイルドロップでフォルダを絞りきれない場合、スクリプトと同じフォルダにコピーするように
- fix: 画像などをドロップした直後にホバーすると、undefinedという文字だけ出る場合があった件
## v4.6.2
- fix: 拡張機能の起動中に【テンプレートから始める】ボタンを押すと内部エラーになっていた件
- docs: README.md 更新、ファイルドロップ機能以前まで
## v4.6.1
- fix: ドロップしてもファイルが存在しないエラーになっていた件
## v4.6.0
- feat: スクリプトエディタにファイルドロップ（Shift押下）をサポート
	- （プロジェクト外からのドラッグなら）ファイルをプロジェクトにコピー
		- VSCodeのエクスプローラービューからのドラッグなら、もちろんコピーは発生しない
		- ファイルの種類によりコピー先フォルダを推測
			- 画像・動画 ... bg, image
			- 音声 ... music, sound
			- フォント ... script
			- スクリプト ... script
		- 絞りきれない場合はユーザーにダイアログで選ばせる
		- webブラウザ画像やURLリンクの場合はダウンロード
		- UNDO しても追加したファイルはそのままとする（UNDO → REDO も処理なし）
	- スクリプトエディタにタグやマクロスニペットを挿入
		- 複数ファイルドロップでは最初の一つが対象
		- タグやマクロの属性値にドロップした場合は、値部を書き換える
		- ファイルの種類によりタグやマクロを推測
			- 画像・動画 ... [lay fn=...]
			- 音声 ... [playbgm fn=...], [playse fn=...]
			- フォント ... [span style='font-family: ...;']
			- スクリプト ... [jump fn=...], [call fn=...]
- Win 動作確認祭り
- fix: テンプレ生成からの自動ビルドが動作しなかった件
- fix: 設定画面：画像・音声変換ON/OFF でファイル移動しない件
- fix: 設定画面：画像・音声変換OFF でファイル復帰移動しない件
- fix: 設定画面：音声変換OFF で m4a ファイルが残る件
- fix: 設定画面：画像最適化：WebP変換処理時、アニメpng のjson 置換正規表現を更新・外部テスト追加
- fix: WebP 変換 ON 状態で、変換後 WebP ファイル削除時、退避ファイルも削除するように
- fix: 暗号化 ON 状態で、元ファイル削除時に暗号化ファイルを消せずどんどん増えていた件
- fix: 暗号化で一部失敗して起動できなかった件
- fix: ホバー：画像表示に失敗していた件（前回のデグレード）
- fix: ホバー：タグ説明だけ字が大きくなる件
	-（markdown が --- の前に空行がないとフォントサイズが大きくなってしまう挙動）
- refactor: 一部定数を大文字化
- fix: Node.js v18 アクティブ LTS 開始 につき、環境設定文面も更新【18.11.0 以上必須】
	- https://nodejs.org/dist/latest-v18.x/
- Win のみ
	- macOS版と同等の文法チェック、ホバーなど
	- 初回暗号化で doc\prj\path.json が生成されない件
	- （prj.json, path.json以外の）暗号化ファイルのファイル名が暗号化されていない
	- etc...
- fix: リファクタリングなどメンテ祭り
## v4.5.2
- fix: リビルドなどが終了しない（前回のデグレード）
- refactor: SKYNovelとコード共通化、ConfigBase 基底の Config クラスに prj・path.json 処理外部化
## v4.5.1
- fix: ラベル重複エラーでそれぞれへのリンクが張られていない件
## v4.5.0
- feat: ホバー：[ファイルを見る]リンクを追加。画像を VSCode のタブで開く
- feat: ホバー：[サイドバーに表示]リンクを追加。画像を VSCode のエクスプローラーで開く
- feat: ホバー：[フォルダを開く]リンクを追加。画像ファイルを含むフォルダを OS で開く
- feat: ホバー：タグやマクロの長すぎる引数説明を省略表示するように（属性表示最大数：5）
- feat: ホバー：タグやマクロ名へのホバー時には全体的な概要、要素時は要素特化の内容を表示するように
- fix: サムネイルサイズを最大 120px → 200pxに
- refactor: .charAt(0) を .at(0) に
- refactor: LSPホバー、処理の流れを変更
	- クライアントが検知（LSPでは検知しないように）
	- イベント通知 (Cri -> Srv)
	- サーバーは文字列加工だけ行い返信 (Cri <- Srv)
	- クライアントが文字列をもらって、ホバー表示
## v4.4.0
- feat: 次の属性を重複チェックするように
	- [macro name]			... マクロ定義（既存）
	- [add_face name]		... 差分名称
	- [add_lay layer]		... レイヤ定義
	- [add_frame id]		... フレーム定義
	- [ch_in_style name]	... 文字出現演出定義
	- [ch_out_style name]	... 文字消去演出定義
	- [char2macro name]		... 一文字マクロ定義
	- ただし[add_lay]で cond=!const.sn.lay.（このレイヤ名） がある場合（ext_fg2.sn）、タグが実行されない場合があり得るので処理なしとする
- feat: [trans]の layer属性（レイヤ名）はカンマ区切りを許す仕様に対応、個別に存在チェック
- feat: [lay]の face属性（差分名称）はカンマ区切りを許す仕様に対応、個別に存在チェック
- feat: [add_face]のname、fnが指定されない場合は【画像ファイル名】と兼用なので妥当性チェックするように
- fix: ホバー：スクリプトを開くリンクの文言のミス修正
- fix: 使用しているのに【未使用のマクロ】エラーになる件
- fix: 差分名称データベースの修正
- refactor: キーワード重複チェック系の処理を統一化
- docs: [trans]の layer属性の型を【レイヤ名（カンマ区切りで複数可）】に変更
- fix: リファクタリングなどメンテ
## v4.3.0
- feat: ホバー：属性の型が【画像ファイル名】の場合にサムネイル画像・縦横サイズを表示するように
- feat: ホバー：マクロもスクリプトを開く表示し、ジャンプリンクを張るように
	- 引数説明でfnの型を「スクリプトファイル名」としているもののみ
	- 属性labelの指定があればラベルジャンプリンク
- feat: 診断機能：属性の型が次の場合、プロジェクトに存在しない場合にエラー表示
	- （ただし変数値や文字列加工はチェック不能）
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
- feat: 診断機能：属性の型が【CSS style】の場合、【font-family】に指定されたフォント名と同名ファイルがプロジェクトに存在しない場合にエラー表示
- feat: 診断機能：属性の型が次の場合、SKYNovelに存在しない場合にエラー表示
	- イベント名
	- イージング名
	- ブレンドモード名
- feat: 診断機能：テンプレ向けに、変数 def_fontsの値に存在しないフォント名指定時にエラー表示
- fix: タグ解析で負荷100%になる場合があった件（正規表現でカタストロフバックトラック）
- feat: [char2macro]も【定義へ移動】【参照へ移動】【定義をここに表示】【参照をここに表示】【シンボルの名前変更】の対象に
- fix: ホバー：タグやマクロ全体を当たり判定とするように
- fix: ホバー：スクリプトを開くジャンプリンクを、タグやマクロ名ではなく fn・label 属性上に張るように
- fix: path.prj生成、大量変名などに備え遅延するように
- fix: マクロ名変更で定義記述が壊れる件
- fix: [char2macro]で別名定義したマクロ名変更をすると、[char2macro]定義のタグ名を破壊する件
- fix: リファクタリングなどメンテ
## v4.2.8
- fix: 【改行タグが32行を超えています】情報を64行（適当な数字）まで拡大
## v4.2.7
- fix: [link]の説明で途中から色が変になる件
- docs: [tsy][tsy_frame]に path 属性について追記
## v4.2.6
- fix: 複数行タグで説明が出ない場合があった件
- fix: コード補完機能：【const.sn.config.〜】系の prj.json 内の変数をいくつか追加
- docs: [macro]自身の説明追加
- docs: [rec_ch]で[r]改行、style・r_style属性の説明追加
## v4.2.5
- fix: コード補完機能（“=”起動）で省略可能引数にデフォルト値が空だった場合にエラーになる件
- 既知の問題
	- D&Dファイル置換で path.json からファイルが消えることがある？
## v4.2.4
- fix: コード補完機能（“[”起動）で[jump][call][link][return]タグを入力すると、長大な文字列が入力されることがある件
	- どこかのスクリプトにセーブラベル名【*001|セーブラベル名】が存在する場合に発生する
	- 内部でスニペット生成時、選択肢構文【${1|one,two,three|}】内部で「|」をエスケープ忘れ
## v4.2.3
- fix: 引数の説明：属性を【''】で囲むさい、型情報とデフォルト値は個別に判断して囲うように
## v4.2.2
- fix: タグ解析で負荷100%になる場合があった件（正規表現でカタストロフバックトラック）
- fix: 引数の説明：必須属性の場合は省略時の値を表示しないように
- fix: 引数の説明：【]】や半角空白があるとカラーリングが狂うので、その時だけ【''】で囲むように
- fix: 引数の説明：%文字は削除
- fix: エラーハンドリングを強化
- fix: スクリプト削除時にエラーや警告が消えない件
## v4.2.1
- fix: 内部エラー回避（Rangeの値がマイナスにならないよう丸める）
- fix: 【改行タグが10行を超えています】情報を32行（適当な数字）まで拡大
## v4.2.0
- feat: [call]で fnにワイルドカード指定した場合、インレイヒントでコールされるスクリプト名を列挙するように
## v4.1.0
- feat: [macro]に概要説明の sum、詳細説明の detail 属性追加
	- マクロの概要や引数の説明や詳細説明を以下に表示する
		- リファレンス検索パレット（【コマンドパレット】-【リファレンス検索パレットを開く】）
		- アウトライン（[アウトラインビュー](https://dev.classmethod.jp/articles/vscode-new-side-panel/)に表示）
		- マウスホバー（タグ・マクロ名あたりにマウスカーソルを重ねる）
		- コード補完機能（スクリプト中で [ や = や半角空白入力時に表示される入力候補）
		- 引数の説明（スクリプト中で [ や = や半角空白入力時に表示されるホバー）
	- 属性 sum と detail は、【\n】文字を入れると、
		- 一行しか表示できない状況では【\n】手前までの表示
		- 複数行表示可能なホバーチップスなどでは、改行して表示する
- feat: [macro]に引数説明の %〜（〜は任意のマクロ引数名）属性追加
	- 書き方があるので、要素を分解して解説する。
		- 例）%no_voice_stop?='Boolean|false|trueなら改ページ後、音声（バッファ名「音声」の効果音）をフェードアウトしない'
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
- feat: コード補完機能でマクロやプラグインも表示するように
- refactor: 定数を上部に＆近い定義をひとまとめに
- refactor: #searchPath 使用時、第二引数用の内部定数を enum に
- fix: v4.0.0 で削除してた機能を復活
	- リファレンス検索パレット
	- デバッグ中のみ有効なホバー
- fix: 複数行タグで内部エラーが発生していた件
- 既知の問題
	- マクロやプラグインのスニペットは未実装。優先順位低い
	- プラグインの概要表示も未実装
## v4.0.1
- fix: 存在しないラベルエラー発生時、エラーメッセージを出しつつ、スクリプトリンクも表示するように。（修正しやすい）
## v4.0.0
- perf: 文法エラー・警告をLSP (Language Server Protocol) に移行
- feat: [event]や[jump]系タグで【〜.sn を開く】というスクリプトを開けるリンクを追加
- feat: マクロ定義【[macro name=...]】からも「参照へ移動、参照をここに表示」できるように
- feat: プラグイン使用箇所から「定義へ移動、定義をここに表示」「参照へ移動、参照をここに表示」できるように
- feat: 別フォルダでのファイル重複エラーをモーダルダイアログではなく【問題】タブに表示するように
- fix: 設定画面のエスケープ文字設定で、二度目以降の変更が文法解釈に反映されない件
- refactor: 分割代入を積極利用、配列には名前付け
- ~~既知の問題~~
	- [jump]系タグでlabelに対応していない
		- まだ LSP が対応してないかも
		- onDocumentLinkResolve()もうんともすんとも云わない
## v3.29.2
- docs: [ch]でのみ、背景styleなどを一塊とする件を明記
## v3.29.1
- fix: タグ説明を更新、@famibee/skynovel 1.35.0 対応
	- [lay][span][ch][tcy][graph][ruby2]に属性 r_style 追加
	- [link]に属性 r_style, r_style_hover, r_style_clicked 追加
	- [ruby2]に属性 style 追加
	- [graph]から属性 ch_in_style、ch_out_style の記述を削除
- fix: [return]のタグ説明を更新（fn・label属性追加）
- fix: [playse][playbgm]のタグ説明を更新（pan属性追加、speed属性更新）
- fix: LSP (Language Server Protocol) 移行（実験）中
## v3.29.0
- feat: フォントサイズ最適化：fonttoolsに移行、subset-font不採用に
- feat: 自動環境設定【pip install --user fonttools brotli】機構追加
	- Win 動作確認済
- fix: フォントサイズ最適化：エラーメッセージが表示されなくなっていたのを修正
- fix: ensureLink を copy に変更（Win上フォントファイルで権限を持ったまま削除できなくなるため）
## v3.28.1
- feat: 文字抽出ファイル /core/font/font.json 生成時に文字重複しない最小限とするように
- fix: 旧フォントファイルはすべて一度削除する際、woff のみ削除忘れがあった件
- fix: フォントサイズ最適化：解除時は font.json を生成・更新しないように
## v3.28.0
- feat: woff2 変換に失敗しても woff、ttf なら成功する場合があるので、リトライするように
- feat: フォントサイズ最適化：subset-font の返すエラーメッセージを表示するように
## v3.27.3
- feat: フォントサイズ最適化：変換失敗時はエラー表示するように
- fix: フォントサイズ最適化：エラーで動作しなくなっていた件
- fix: 出力コンソールの【エラー: タスク タイプ '...' は登録されていません。】を出さないように
- fix: .vueファイル内でキャスト表現がエラーになるようになった件に対処
- ~~既知の問題~~
	- ~~フォントサイズ最適化：そもそもなぜ失敗しているのか~~
## v3.27.2
- fix: fn・label文法チェックで内部エラーになり起動失敗していた件
## v3.27.1
- fix: ラベル不存在エラー、修正時に別のスクリプトからの参照だとエラー解消しない件
## v3.27.0
- feat: jump/call系で、fn属性が存在しないスクリプトのエラーを報告するように
	- fn=ext_* 対応、これは「なくていい」ので「チェックをスルー」
- feat: jump/call系で、label属性が存在しないラベルのエラーを報告するように
- fix: なにかファイルを更新すると、無関係の未定義マクロ警告が消える件
- fix: マクロ定義重複の表示を一部修正（【sn横断】→なし）
## v3.26.5
- fix: 文法など警告処理、保存時の chg イベントでは行わないように。変更中イベントで処理
- fix: マクロ定義重複の表示を一部修正（【全スクリプトの確認が必要】→【sn横断】）
- fix: タグ記述異常など、発生して解消した警告が消えない件
- fix: 複数ファイル同時変更時（置換/Undo/Redoなど）は全ファイルを再走査するように
- fix: Undo/Redo によりマクロ定義が増減する場合、他ファイルでの使用箇所警告が変化しない件
- ~~既知の問題~~
	- ~~setting.sn で 11行目に改行を入れただけで【未定義マクロ[xxx]を使用、あるいはスペルミスです】が消える~~
	- ~~ラベルは？~~
## v3.26.4
- fix: マクロ定義重複で、ダイアログを出さないように
- fix: マクロ定義重複で、その他の定義位置を関連情報として出すように
- fix: 未使用マクロ判定ミス修正
- fix: StgApp.vue：型指定ミス修正、不要変換削除
- docs: [tcy]にも wait・style・ch_in_style・ch_out_style属性追加
- fix: tsconfig.json の target を ES2022に
- fix: リファクタリング
- ~~既知の問題~~
	- ~~fix: 未定義マクロ使用中、別ファイルにマクロ定義しても警告が消えない件~~
		- ~~消えるが UNDO で復帰しない~~
	- ~~保存時の chg イベントは無視していいかも。変更中にもイベントが来る~~
## v3.26.3
- fix: [button][link] の hint関連の属性変更に対応
## v3.26.2
- fix: VSCode更新により WebView上でプロジェクト内画像が見えなくなっていた件
- fix: core/diff.json 生成でデータが異常な場合がある件
- fix: src/Project.ts 初期化プロセス修正
## v3.26.1
- fix: 設定[パッケージ]「丸く切り抜く」チェックボタンなどが効いてない件
- fix: 【ベース更新】機能で dependencies['@famibee/skynovel'] が 'file:../' で始まる場合にノータッチとするように
## v3.26.0
- feat: 設定[音声最適化]タブを新設、音声コーデック変換・レポート表示機能
	- opus (.m4a) Opus
	- aac  (.aac) Advanced Audio Coding
	- ogg  (.ogg) Vorbis
	- ふりーむ！　でも許可されている拡張子、音声は「ogg/aac/m4a/mp3」のみ
	- ブラウザサポート状況、現状では
		- opusは Safariのみ「macOS 10.13.x High Sierra/iOS 11 or later.」
			- https://caniuse.com/opus
		- aac はフルサポート
			- https://caniuse.com/aac
		- ogg は Safariのみ「macOS 11.3 or later.」
			- https://caniuse.com/?search=ogg
		- avifは Safari だけがまったくサポートしない
			- https://caniuse.com/avif
- feat: 音声コーデック変換有効時にコーデック変更で自動実行
- fix: 設定[画像最適化]タブを新設、WebP 変換関係を移動
	- fix: 退避素材フォルダを削除しないように
	- fix: 基本の変換画質変更後、ビューを非表示にして再表示すると 95 に戻ってしまう件
- fix: 大量ファイル処理時の path.json 暗号化エラーを回避（遅延更新）
- fix: (build.ts)前回のような更新ミス対策
- fix: (src/webpack.config.js) を commonjs に修正
- fix: リファクタリング
## v3.25.2
- fix: 更新ミス
## v3.25.1
- 設定[基本情報]
	- fix: 連絡先URLをメールアドレスでも入力エラーとしないように
	- fix: 出版者URLの表示がずれていたのを修正
- fix: vite ビルド設定に optimizeDeps 追記
- fix: ボタン無効時の色を修正
## v3.25.0
- feat: WebP 変換・レポート表示で、ファイル個別に画質変更できるように
- fix: WebP 変換OFF中はレポート表示を非表示に
## v3.24.0
- feat: WebP 変換・レポート表示で、変換前後の画像をスライダーで比較検討できるように
- fix: WebP 変換・レポート表示は折りたたみではなく変換ON中は一定の高さで表示するように
- feat: WebP 変換ON中、画質変更で自動再変換するように
	- 既存の拡張機能により WebP 変換ONだった場合、必ず一度OFFにすること
- fix: ＜img loading="lazy"＞を積極利用
- fix: css手直し
- fix: Vue開発時とVSCode実行時の初期値を区別
## v3.23.2
- fix: WebP 変換ON中、退避ファイル追加・変更時も WebP 変換・生成するように
- fix: WebP 変換ON中、退避ファイル削除時、変換後 WebP ファイルも削除するように
- fix: WebP 変換OFF時、対応する素材ファイルが無い場合、WebP を削除しないように
- fix: ファイルウオッチ機構手直し
## v3.23.1
- fix: 初回に設定[パッケージ] 画面が表示されない件
## v3.23.0
- feat: 設定[パッケージ] 素材ファイル最適化を追加、jpgやpngを WebP 変換
	- webpは現状、すべての最新ブラウザ（＆Electronアプリ）で使用できる
		- 参考：次世代画像形式のWebP、そしてAVIFへ。変わり続ける技術に対応するweb制作の黄金解 - ICS MEDIA https://ics.media/entry/201001/
			> 2020年9月にiOS 14がWebPをサポートしたことで、この競争は実質的にWebPの勝利という形で決着しました。
			> WebPはJPEG/GIF/PNG(APNG)をカバーする魅力的なフォーマット
			> さらに次世代のフォーマット、AVIFも
	- webp・webm はふりーむ！　でも許可されている拡張子
	- prj/ 下の元素材ファイルは prj_base/ 下へ退避される
		- 退避フォルダ下は直接さわらせない方針
	- ファイルごとの変換後ファイルサイズ・削減率などをレポート表示
	- 素材ファイル最適化ON状態では
		- prj/ 下にjpg・pngファイルを追加・更新時、退避フォルダ下に上書きコピー＆webp化
		- webpファイルを削除時、退避していたjpg・pngファイルも削除
		- 退避ファイルは更新・削除してもなにもしない
			-退避フォルダは触らないこと。開発時は必ず prj/ 下を触るイメージ
- fix: ＜table＞のcssをvscodeナイズ
- fix: v3.21.0 からスクリプトスキャンに伴う機能が動作していなかった件
- fix: フォント機能が一部動作していなかった件
- fix: 監視しないシステムファイルの正規表現をテスト・修正
- fix: gやyフラグを使わない正規表現のlastIndex=0リセット記述を削除
## v3.22.0
- feat: [設定]画面-[パッケージ]に jpg/png 画像からアイコンを自動生成する処理
	- サイズチェック (1024x1024以上)
	- 丸く切り抜くかどうかを指定できる
## v3.21.0
- feat: 設定画面を Vue3 駆動に
	- feat: setting.sn が見つからない・複数ある場合・ファイル変化時、[テンプレ]更新
	- fix: 拡張機能本体と設定画面表示部間の型情報をより厳密に
	- fix: 表示とファイル更新処理の流れを整理
	- fix: 基本情報などが表示されない不具合
	- fix: [デバッグ]、暗号化しないフォルダ、フォルダ変化に表示対応
	- fix: フォルダ構成変更、views新設
- ~~既知の問題~~
	- ~~[テンプレ]、def_fontsの値に存在しないフォント名指定時のエラー処理、凍結~~
	- いずれインストール済みフォント名から選択できるGUIに
- fix: 初期化シーケンス手直し、非同期活用
- fix: doc/app.js の発表年（pkg.appCopyright直後）が更新されていなかった件
- fix: リファクタリング
## v3.20.2
- fix: [設定]画面が非表示→表示のリライト時、元々表示していたタブを選択するように
- feat: VSCode エクスプローラーで .sn ファイルをアイコン表示するように
- feat: 拡張機能初期化中は Language status で busy 表示するように（正常完了なら消える）
## v3.20.1
- fix: フォントサイズ最適化機能：エラーになる場合に対応
- fix: フォントサイズ最適化機能：細かく表示更新
## v3.20.0
- feat: フォントサイズ最適化機能追加
	- [設定]画面-[パッケージ]の【必要最小限にする】
		- 有効にすると、最低限の文字グリフを含んだフォントファイルを生成・差し替える
		- 無効にすると、フルサイズのフォントファイルをコピーする
		- フォント情報、一覧や削減サイズなどを表示
	- フォントは以下の場所からサーチしてプロジェクト（doc/prj/script/ 下）にコピーする
		- プロジェクト内（core/font/ 下）に開発者が自発的に置いたファイル
		- OS（ユーザー別）へのインストール済みフォント
		- OS（ユーザー共通）へのインストール済みフォント
		- どちらにも存在しない場合はエラー表示
			- 設定画面でもエラー表示
	- プロジェクトでフォント名を指定する。以下のパターンがある
		- [設定]画面：[テンプレ]-[デフォルトフォント] でデフォルトとなるフォント名
			- 実体は doc/prj/script/setting.sn の変数 def_fonts
			- カンマ区切りで複数指定できる（このへんは CSS 同様）
		- スクリプト：[span] タグの style属性で font-family 指定したフォント名
			- 例）[span style='font-family: KFhimajihoso; color: skyblue;']
		- スクリプト：[span] タグの style属性で font-family を指定しないと、デフォルトフォントを指定したものとする（簡単にデフォルトフォントに戻す手段）
			- 例）[span]
- chore: 一般的なライブラリを参考に、ビルド設定やフォルダ構造などを変更
	- srcフォルダをルートへ移動、coreフォルダを廃止
	- 生成物を新規 distフォルダへ
	- 生成物に不要な画像ファイルなどを srcフォルダへ
- fix: コードヒント内のリンクの htm -> html 変更忘れ
- docs: README.md：フォントサイズ最適化機能追加
## v3.19.5
- chore: 開発中ビルドツールを esbuild に（リリース版は webpack + esbuild-loader）
- docs: [lay]に kinsoku_sol、kinsoku_eol、kinsoku_dns 属性記述を追加
- fix: npm i -D npm-check-updates@12.3.0 以上への更新でビルドエラーになっていた件
## v3.19.4
- fix: 暗号化処理：package.json 内 build/files/"doc/prj/" の置換に失敗してた件
- fix: 暗号化処理：core/lib/snsys_pre.js コピーに失敗してた件
- docs: タグリファレンスなどの URL を.htm から .html に変更
## v3.19.3
- chore: ビルドツールを戻す（js 単品類は esbuild で）
## v3.19.2
- chore: ビルドツールを esbuild に（開発中は webpack + esbuild-loader）
## v3.19.1
- chore: テストツールを esbuild-jest（と vscode Jest 拡張機能）に変更
## v3.19.0
- feat: 設定画面にパッケージタブ追加
	- readme.txt を開くボタン
	- アプリアイコンの確認
	- 画像選択すると【（アプリアイコンpng）画像を差し替え】できる
- fix: 初回時に readme.txt を自動で開かないように
## v3.18.2
- fix: フォルダを開いた直後の文法チェックでエスケープシーケンス指定が効かない件
## v3.18.1
- fix: [char2macro]でもマクロを使用したと扱うように
- fix: フォルダを開いた直後に文法チェックが動いていない件
- fix: 【セーブデータ保存先を開くボタン】などの文言修正
## v3.18.0
- feat: 設定に【セーブデータ保存先を開くボタン】などを追加
## v3.17.4
- fix: 「このアプリについて」用のアイコンを更新するように
- fix: アイコン生成はアプリ版実行かパッケージの時のみとするように
- fix: プラグイン更新（追加・削除・使用箇所追加・変更・削除）しても警告に反映されない件
	- テンプレ初回オープン時に「未定義マクロ[notice]を使用、あるいはスペルミスです」が（実際はそうでないのに）発生するのを修正
## v3.17.3
- fix: Node.jsダウンロード説明ボタンが表示されなくなっていたのを修正
## v3.17.2
- fix: 暗号化切り替え時に doc/prj/prj.json 更新＆ビルドされてなかった件
- fix: ライブラリ更新
## v3.17.1
- fix: ライブラリ更新
## v3.17.0
- feat: パッケージ生成時に、新[update_check]用 _index.json などを生成するように
	- すべて build/package/update フォルダに生成する
		- version・App ID変更時はフォルダごと削除し再作成する
	- _index.json は OS 違いや CPU アーキテクチャ違いでも一つのファイルに追記し、集約する
	- ファイル名を暗号化したアプリファイル（OS + Arch + 乱数名）を生成する
	- 一通り生成したら、update フォルダごとWebサーバーにアップすれば[update_check]が使えるようになる
- fix: テンプレートから始める：doc/prj/prj.json の debuger_token をクリア
## v3.16.13
- fix: package.json：アプリ生成物のファイル名（build.artifactName）を「プロジェクト名-${version}-${arch}.${ext}」に変更
	- [update_check]の扱いやすさの観点から ymlに合わせる
- fix: テンプレートから始める：package.json の name, appBundleId, build.appId を更新していなかった件
- docs: [event]にcall属性記述が抜けていたのを修正
- docs: [tsy]にrender属性記述を追加
## v3.16.12
- fix: 起動系ボタンの停止時にボタン押下可否状態が正しく戻らない件
- fix: ライブラリ更新（res/webview/lib/bootstrap.min.css, *.js も v5.1.1→v5.1.3）
- docs: [clear_lay]解説更新
## v3.16.11
- add: 【コードヒント】[button][link]に hintの幅を指定できる hint_width 属性追加
- fix: ライブラリ更新
## v3.16.10
- fix: ライブラリ更新（node-fetch不具合【Cannot find module 'node:http'】につきバージョン下げ対応）
	- "node-fetch": "^2.6.2",
	- "@types/node-fetch": "^2.5.12",
	- Cannot find module 'node:http` on AWS Lambda v14 · Issue #1367 · node-fetch/node-fetch https://github.com/node-fetch/node-fetch/issues/1367
## v3.16.9
- fix: ライブラリ更新
## v3.16.8
- fix: ライブラリ更新
## v3.16.7
- fix: パッケージコマンド系の生成ファイル名を package.json に追い出し
- fix: PowerShell の実行ポリシー警告文言を修正
- fix: コード補完機能：タグリファレンスが二重に出る
- fix: コード補完機能：タグリファレンス[page][return]修正
## v3.16.6
- chg: シンタックスハイライト：変数名のスコープと「@str」変換記述を色づけ
## v3.16.5
- chg: シンタックスハイライト：手直し
## v3.16.4
- chg: シンタックスハイライト：変数操作の型指定の「=」も「str」なども個別の色指定するように
## v3.16.3
- fix: シンタックスハイライト：変数操作の末尾が「]」だと色がつかない件
- chg: シンタックスハイライト：変数操作・変数表示の & を function color に
## v3.16.2
- upd: 起動中でも設定画面表示ボタンを押せるように
- add: タグ[page]追加
## v3.16.1
- fix: # のプライベートクラスフィールドを積極使用
## v3.16.0
- add: 設定画面/テンプレ：setting.sn の変数設定をGUI編集できる機能
- add: 設定画面/テンプレ：変数代入コメントに jsonでGUI編集情報を指定できるように
- add: 設定画面/テンプレ：変数代入コメント冒頭に【(HIDE GUI)】でGUI表示しないように
- upd: 設定画面/テンプレ：メッセージ背景不透明度はレンジコントロール（値表示のバッジ付き）に
- chg: 設定画面：タブを【基本情報/アプリ/テンプレ/デバッグ】に
- fix: 設定画面：制約検証 API で入力値検証を行うように
## v3.15.4
- fix: ベース更新：キャンセルが利かなかったのを修正
- fix: 【起動時自動ビルド】は凍結（プラグイン関係の整備をした際に検討）
- fix: プラグインフォルダ変更監視を廃止
- fix: リファクタリング
## v3.15.3
- fix: ベース更新：dependencies、devDependencies で古い新しいを振り子する件
## v3.15.2
- fix: 【設定】【SKYNovel開発環境　準備の手引き】も純粋bootstrap・VSCodeカラー対応
## v3.15.1
- fix: ベース更新：基本テンプレは package.json から調べるように
	- プラグインはまた別個
- fix: 起動停止ボタンがひとつ下にずれていたのを修正
- fix: .vscodeignore 修正、不要ファイルを拡張機能に含まないように（13.4 => 8.7MB）
- fix: テンプレートから始める：mdbではなく純粋bootstrap最新を使用・VSCodeカラー対応
## v3.15.0
- add: テンプレの一部ファイル更新と、全ライブラリを更新する【ベース更新】に一本化
- del: 【SKYNovel更新】と【全ライブラリ更新】は上記に統合・吸収
- upd: デバッグ：レイヤ構造ビューを SKYNovelビューに移動
- fix: リファクタリング
## v3.14.8
- デバッグ：アプリ版冒頭で止まって無反応になる件
## v3.14.7
- fix: デバッグ停止ボタンで終了しない件
- fix: 機能ボタンで、まず実行中デバッグセッションをすべて終わらせるように
- ~~既知の問題~~
	- fix v3.14.8・~~デバッグ：アプリ版冒頭で止まって無反応になる~~
## v3.14.6
- fix: 【テンプレートからプロジェクト作成】エラー時にダイアログを表示するように
- fix: 起動の停止時はダイアログを表示しないように
## v3.14.5
- fix: 復号化プラグインjsが空になっていたのを修正
- fix: pass.json をルートに生成するように
- fix: 暗号化の際に "webpack:dev" するように。（暗号化ON後アプリ起動で不具合）
## v3.14.4
- fix: アプリ終了ボタンは提供中止中（→既知の問題）
	- 既知の問題
		- アプリ終了ボタンでウインドウが真っ白で残り、VSCode再起動が必要になる件
## v3.14.3
- upd: テンプレ 21/9/15 版対応（core/app4webpack.js 置換）
## v3.14.2
- fix: Windows10 で 拡張機能が動かない不具合（compare-versions不具合）
## v3.14.1
- fix: tsconfig.json 更新　target, lib を es2021 に
	- replaceAll()の使用
- fix: Node.js は 16.9.0 以上必須とし、未満はエラーとする表示を開発環境ビューなどに
- upd: テンプレ 21/9/14 版対応（core/app4webpack.js 置換）
## v3.14.0
- feat: BREAKING CHANGE: 復号化処理、SKYNovel 側でオブジェクト生成するように
- fix: BREAKING CHANGE: プラグインインタフェイス変更
	- fix: プラグイン init()は Promise式に
	- fix: 暗号化関係の async setPre を setDec に
- add: 起動系のボタン、実行中は停止ボタンを表示するように
- fix: 暗号化切り替え、有効化の時にプログレス出ない件
- fix: 起動時ビルド中はコマンドボタンを押せないように
- fix: コマンド実行中は他のコマンドボタンを押せないように
- fix: スクリプト変更時、暗号化ファイルが更新されない件
- fix: リファクタリング
## v3.13.4 beta
- test: 暗号化テスト wood04_mp3_stream_transform クリア
- upd: 暗号化ファイルサイズ削減（wood04.mp3 3995、.bin 16004 -> 7132）
## v3.13.3
- upd: プロジェクトのコマンド実行中、アイコンを回転させボタンを非表示に
- test: 暗号化テスト追加
## v3.13.2
- add: プロジェクトのコマンド実行中、進捗インジケータを出すように
- test: 暗号化テスト追加
## v3.13.1
- fix: テンプレ解凍後に package-lock.json 削除
## v3.13.0
- add: テンプレートのウイザード追加、DLから解凍・フォルダを開くまでをワンタッチに
- upd: フォルダを開いてない際でも、環境チェックをするように
- upd: フォルダを開いてない際はワークスペースビューに【テンプレートから始める】ボタンを表示するように
- fix: フォルダを開いてない際にネットのSKYNovelVerを取得しなかった件
## v3.12.12
- fix: 起動タイミングを以下の場合に変更
	- 言語 skynovel のドキュメントが表示された
	- 開いたフォルダに doc/prj/prj.json が存在する
	- 開発環境ビューが表示された
- fix: 自動 npm i が走らなくなっていた件を修正
## v3.12.11
- fix: ncu・npm updateの代わりに、npm-check-updates を拡張機能内に組み込み
	- sudo npm un -g npm-check-updates 状態でもちゃんと動作
- fix: ライブラリ更新（ts-node を 10.2.0以上に更新）
## v3.12.10
- fix: 環境チェック修正
- fix: 開発環境　準備の手引きをブラッシュアップ
	- もっと高度に。不必要な文面は消したり。もっと具体的に、ヴィジュアルに指示を。
	- windows-build-toolsはNode.jsインストーラーと連携するようになった件も反映
- fix: npm環境整備前に【npm i〜】なにがしを動作させないように（無意味なエラー）
- fix: npm環境整備前に設定画面を表示しないように（情報抑制でわかりやすく）
- fix: npm環境整備前にはプロジェクトの各種ボタンを表示しないように
- fix: 全ライブラリ更新でインストールされてないかもしれない ncu を使っていた件
	- 以前の【npm update】を使用するように
## v3.12.9
- fix: 暗号化処理をリファクタリング
- fix: 暗号化ファイルを削除した場合に暗号化ファイル再生成
- fix: overrideキーワード追加
## v3.12.8
- fix: ライブラリ更新、コンパイルエラー修正
## v3.12.7
- fix: ライブラリ更新
## v3.12.6
- fix: ファイル変更監視は .gitファイルの更新を無視するように
- upd: Nodeパッケージを最新【v14.17.0】に更新
## v3.12.5
- fix: ライブラリ更新
## v3.12.4
- fix: 内部共通コードを SKYNovel v1.16.6 相当に
## v3.12.3
- fix: diff破損対策
## v3.12.2
- fix: ブレークポイントが効かなくなっていた件
	- info: （データブレークポイントのみ、フォルダ開き時にVSCode GUIからsetDataBreakpointsRequest()と覚しきメソッドへブレークポイント情報再送が行われない挙動）
- fix: ゲーム再起動時にブレークポイントが効かない件
## v3.12.1
- fix: 設定画面で Boolean値が変更できない場合がある件（デグレード）
## v3.12.0
- feat: デバッグ：[macro stepin=false]指定でステップインしないように（停止もさせない）
- feat: デバッグ：組み込みマクロ変数の表示を追加
## v3.11.2
- fix: ライブラリ更新
## v3.11.1
- fix: setting.sn 変更GUI：[let]対応。よってcondも使える
- fix: setting.sn 変更GUI：行頭以外でも &変数設定文法をサポートするように
## v3.11.0
- feat: setting.sn に書いた変数設定文を変更できるGUIを提供
- fix: 拡張機能に余分なファイルを含んでサイズが不必要に大きかった件（6.3MB→4.5MB）
- fix: v0.15.1 で廃止した debug.slideBaseSpan を debug.debugLog に切り替える処理を削除
## v3.10.4
- fix: アクティビティバーのアイコンが見えなくなっていた件を修正
- fix: ライブラリ更新
## v3.10.3
- fix: オープン時にプラグインビルドが二回走る件
## v3.10.2
- fix: テンプレ初回オープン時に「未定義マクロ[notice]を使用、あるいはスペルミスです」が（実際はそうでないのに）多発するのを修正
- fix: ライブラリ更新
## v3.10.1
- fix: path.jsonが少し大きくなる件
## v3.10.0
- feat: デバッグ：プロジェクトに無いファイルをドロップされた際、プロジェクトへ自動コピーするように
- feat: デバッグ：プロジェクトにあるファイルをドロップされた際、内容が違う場合のみ上書きコピーするように
## v3.9.0
- feat: デバッグ：画像レイヤ・文字ボタン・画像ボタンのキャストに画像ファイルをdropすると差し替えるように
## v3.8.5
- fix: 起動後のサーバーSKYNovelバージョン表示が更新されない件
## v3.8.4
- fix: デバッグ：デザインメッセージ _replaceToken をやや変更（over SKYNovel 1.10.0）
- fix: デバッグ：書き換え処理を修正（終端の`]`にくっついた属性値だと`]`を消してしまう件）
## v3.8.3
- fix: 全ライブラリ更新などを npm-check-updates v11 向けに更新
- fix: デバッグ：デザインメッセージ _replaceToken が同じIDで重複するのを修正
- fix: デバッグ：デザインメッセージ _replaceToken に情報増加
## v3.8.2
- fix: シーケンス図やステートマシン図をPlantUML化
## v3.8.1
- fix: ライブラリ更新（webpack 5.20.2, webpack-cli 4.5.0 ほか）
## v3.8.0
- feat: デバッグビューにレイヤ構造ビューを追加
- feat: デバッグ：ボタン長押しでスクリプトの該当箇所を開く
- fix: アクティブバー（開発環境）にアイコン追加
## v3.7.2
- fix: 青四角の位置・サイズを変更した際、トークンが長くなる場合に止まる件
## v3.7.1
- fix: Undoや手入力でも青四角を戻す・動かすように
## v3.7.0
- feat: デバッグ実行時、一時停止した際にボタン位置・サイズをdrag&dropで変更できる機能
- feat: .vscode/launch.jsonに stopOnEntry（最初の行で停止するか選べる）機能追加
- fix: デバッガ・アプリ間プロトコル改善
- fix: 設定画面の変更が反映されない・内部エラー修正
## v3.6.0
- feat: Web版でもデバッグできるように
## v3.5.6
- fix: res/launch.json など更新、デバッガtypeをattachに修正
- fix: 入力補完キーワード「組み込み変数」が一部未定義だったのを追加
- upd: アクティビティバー：設定をやっぱり非フォルダ化、「設定」に
## v3.5.5
- upd: デバッグ構成（.vscode/launch.json ファイル）そのものを丸ごと配布し自動配置するように
- upd: 設定・基本情報（旧：プロジェクト設定）画面をタブ化し情報絞り込みと分類
- upd: アクティビティバー：並び替え、設定をフォルダにし後に増やせるように
## v3.5.4
- upd: アクティビティバー：生成系のボタンをフォルダにまとめた
- fix: プロジェクト設定の内部エラーを解消
## v3.5.3
- fix: [dump_script][event][set_focus]コード補完機能にneed_err属性についての記述追加
- fix: 内部修正・開発中
	- リファクタリング
	- 項目にselect・range type追加
	- mes_c2pレイヤ削除
	- colを辞書駆動に
	- 画像ファイル名辞書にpath.json、prj.jsonが含まれていた件
## v3.5.2
- fix: .snファイル変更監視の不具合修正
## v3.5.1
- fix: 内部修正・開発中機能が有効だったので無効化
## v3.5.0
- fix: スクリプト変更時に未使用のマクロ報告が更新されるように
- upd: 未使用のマクロ警告抑制機能【[macro name=... nowarn_unused=true]】を追加
- del: 未使用のマクロ警告抑制機能【;#NO_WARM_UNUSED_MACRO】を廃止
- fix: 内部修正・開発中（リファクタリング）
- fix: 内部修正・開発中（[macro]引数としてssn表示情報を指定できるように）
- upd: Nodeパッケージを最新【v14.15.4】に更新
## v3.4.4
- fix: スクリプト変更時のエラー報告処理が途中で止まる場合があった件(2)
- fix: 内部修正・開発中（ssnデザイン変更）
- fix: Licenseブロック年表記更新
- fix: ライブラリ更新
- upd: Nodeパッケージを最新【v14.15.3】に更新
## v3.4.3
- fix: スクリプト変更時のエラー報告処理が途中で止まる場合があった件
- fix: 未使用マクロチェック機能不具合修正
- fix: 未使用のマクロ警告抑制（#NO_WARM_UNUSED_MACRO）機能不具合修正
## v3.4.2
- fix: WindowsでのPowerShell判定をやや修正
- fix: VSCode API の new Task()の非推奨形式を使わないように
- upd: 内部修正・開発中
- fix: ライブラリ更新（MDB5 3.0.0ほか）
## v3.4.1
- fix: エディタで開いたファイルは更新監視をしないように。文字変更イベントで処理するので
- upd: 内部修正・開発中
- fix: スクリプト拡張子に「ssn」追加
- fix: ライブラリ更新
## v3.4.0
- add: Intel Mac用（x64）と M1 Mac用（arm64・Apple Silicon）の2バージョンを別ボタンに
## v3.3.16
- upd: フォルダ追加・削除・名前変更時、プロジェクト設定画面が追従するように
- bug: フォルダがなくなった際に prj.json に暗号化設定が残り、プロジェクト設定のバリデーションが正しく動作しない件
- upd: Nodeパッケージを最新【v14.15.0】に更新
## v3.3.15
- bug: 画面サイズなどを設定画面で変更できない不具合
## v3.3.14
- chg: テンプレのデフォルト著作者・出版者を夕街ではなくふぁみべぇにした対応
- bug: URL系テキストボックスで変更しても赤線のままだった件
- fix: ライブラリ更新
## v3.3.13
- upd：Nodeパッケージを最新【v14.14.0】に更新（最新は 15.0.1 だがさすがに安定待ち）
- fix: ライブラリ更新
- fix: tsconfig.json の lib(targetはまだ) を es2020 に更新
## v3.3.12
- upd：プロジェクト設定画面のURL開くボタンをテキストボックスにくっつけるデザインに
- fix: ライブラリ更新
## v3.3.11
- upd：プロジェクト設定画面を【Bootstrap 5 & Material Design 2.0】に変更
- upd：Nodeパッケージを最新【v14.12.0（Current）】に更新
- upd：テンプレのまま未変更の設定はダイアログではなくプロジェクト設定画面に示すように
## v3.3.10
- fix: ライブラリ更新
## v3.3.9
- upd: 属性候補選択時にコメントを表示するように
- upd: [set_focus]内部辞書更新
## v3.3.8
- upd: [link]内部辞書更新
## v3.3.7
- upd: フォーカス移動[set_focus]タグ作成、内部辞書更新
- fix: 新しい演算子（&&=、||=、??=）を積極使用（TypeScript 4.0.2）
## v3.3.6
- feat: [button][link]にマウスカーソルを載せるとツールチップス表示する hint属性追加
- breaking change: [button]style属性をCSS形式ではなくJSONに。タグリファレンスにもPIXI TextStyleと明記
- feat: [wait][wv][wait_tsy][wf][wb][ws][wl]にグローバルイベント待ちを有効/無効にする global属性（デフォルト=false）追加
- fix: ライブラリ更新
## v3.3.5
- upd：Nodeパッケージを最新【v14.8.0（Current）】に更新
- fix: ライブラリ更新
## v3.3.4
- fix: ライブラリ更新
## v3.3.3
- fix: ライブラリ更新
## v3.3.2
- fix: ライブラリ更新
## v3.3.1
- feat: [frame]にイベントを無視させるdisabled属性追加
- info：スクリプト復号化処理に Promise.resolve をかました
## v3.3.0
- add：ふりーむ！形式 zip生成機能
	- エントリをindex.htmlに変名
	- zip圧縮（ルートにindex.html、その他フォルダ・ファイル群）
	- ふりーむ！では svg ファイル使用禁止のため、エラーにして変換サイトなど案内
	- 動作確認は、zip 解凍して html ファイルを拡張機能「Live Server」で開くとよい。
		Live Server - Visual Studio Marketplace https://marketplace.visualstudio.com/items?itemName=ritwickdey.LiveServer
## v3.2.2
- add：暗号化ファイル名もハッシュ化・匿名化
- bug：暗号化切り替え時の不具合修正
## v3.2.1
- add：Windowsパッケージ（nsis インストーラーexe）生成を x64 と ia32 個別のボタンに
- add：Linuxパッケージ（AMD64 ＆ Intel64 のAppImage）生成ボタンを追加
## v3.2.0
- add：各種開発ツール押下時に build/icon.png から windows/macOS 用アイコンを生成するように（タイムスタンプにより更新検知・再生成）
- add：Windowsでの PowerShell スクリプト実行ポリシーについて警告と変更案内を表示
- add：Windowsインストールで readme.txt もプログラムメニューへ追加するように
- add：build/installer.nsh がなければ追加、プロジェクト設定で著作者変更時、追従書き換え
- chg：【生成】はnpm経由ではなくターミナル・コマンドプロンプト経由にしてエラーが分かりやすく
## v3.1.1
- chg：開発中機能を非表示に
## v3.1.0
- chg：開発ツールビュー、並びや表記など変更・整理
- add：build/include/readme.txt がなければ追加＆エディタで開いて入力を促すように
- add：プロジェクト設定でタイトルなど変更時、readme.txtを追従書き換え
- add：パッケージビルドでreadme.txtを同梱するように
- bug：SKYNovel更新でライブラリ名が古かった件
- bug：プロジェクト設定などの複数ファイルの非同期更新でコリジョンしていた件
- info：core/src/TreeDPDoc.ts リファクタリング
## v3.0.4
- bug：復号化処理にリソースリーク
## v3.0.3
- bug：暗号化時に不具合、新テンプレ「doc」フォルダ構成変更（prj→doc/prj）対応
## v3.0.2
- chg：SKYNovel v1.1.0、テンプレv2.0.1 対応
- chg：デバッガー起動ではアプリ版セーブデータパス（userdata:）を変更
- bug：非パッケージアプリ版のセーブデータパスが、別アプリと被っていた件
	- （語句説明）
		- パッケージ済 ... 「exe生成」「app生成」で生成された *.app や *.dmg
		- 非パッケージ ... VSCode上からの起動（アプリ版を起動、デバッガー起動）
	- 旧
		- ok：パッケージ済
			（Win）C:\Users\【ユーザー名】\AppData\Roaming\【アプリ名】\storage\
			（Mac）/Users/【ユーザー名】/Library/Application Support/【アプリ名】/storage/
		- bug：非パッケージ
			（Win）C:\Users\【ユーザー名】\AppData\Roaming\Electron\
				→bug：「Electron」というアプリ名になってしまい別アプリと被っていた
			（Mac）/Users/【ユーザー名】/Library/Application Support/Electron/storage/
				→bug：「Electron」というアプリ名になってしまい別アプリと被っていた
	- 変更点（Win・Mac）
		- eq：パッケージ済
			変更なし、前述のまま
		- chg：非パッケージ（アプリ版を起動）
			アプリと同じパスに変更し、別アプリと被らないように（テンプレ変更にて対応）
		- new：非パッケージ（デバッガー起動）
			｛プロジェクトルート｝/.vscode/storage/
	- 新
		- パッケージ済・非パッケージ（アプリ版を起動）
			（Win）C:\Users\【ユーザー名】\AppData\Roaming\【アプリ名】\storage\
			（Mac）/Users/【ユーザー名】/Library/Application Support/【アプリ名】/storage/
		- 非パッケージ（デバッガー起動）
			｛プロジェクトルート｝/.vscode/storage/
## v3.0.1
- bug：ローカルのSKYNovelバージョン取得できない件
## v3.0.0
- new：デバッガー機能（非パッケージ・デバッグ起動アプリのみ）
	- info：SKYNovel v0.22.0以上
	- attach・launch 起動対応
	- 一時停止（たいていイベント待ちなのであまり使わないかも）
	- ステップイン（マクロなら中へ入る）
	- ステップオーバー（マクロなら中へ入らず、外に出たところまで飛ばす）
	- ステップアウト（マクロ内から外に出るまで飛ばす）
	- 再起動ボタン（ゲームエンジン冒頭から再開）
	- ブレークポイント停止（通ったら、タグや&変数操作処理前にブレーク）
		- 行ブレークポイント（行番号の左をクリックで赤丸マーク、そこで停止）
		- 条件式ブレークポイント（条件式が真なら、（略）処理前にブレーク）
		- ヒットカウントブレークポイント（ｎ回以上通ったら、（略）処理前にブレーク）
		- データブレークポイント（変数値が変化したときにブレーク）
		- 関数ブレークポイント（指定したタグやマクロが呼ばれる直前にブレーク）
	- 変数ビュー（スクリプト実行位置の変数値を表示）
		- 【値の設定】停止中、手入力で変数値変更
	- ウォッチ式ビュー
	- コールスタックビュー
	- デバッグコンソールREPL（Read-Eval-Print Loop）、ブレーク時に式を手入力して値を調べられる
- new：デバッグ構成「SKYNovel Debug」作成機能（launch.json、compoundsは手入力）
- new：停止中、変数にホバーすると値を表示（タグやマクロ定義表示の通常ホバーは一時無効になる）
- new：デバッグ開始時、空白やコメントのみの行に指定されたブレークポイントを後ろにずらす機能
## v2.2.4
- upd：ライブラリ更新
## v2.2.3
- upd：Nodeパッケージを最新【v14.4.0（Current）】に更新
- info：===・!===演算子を積極使用、ライブラリ参照記述を修正
- upd：ライブラリ更新
- info：その他開発中機能
## v2.2.2
- add：[playse][playbgm]に属性start_ms（開始位置）、end_ms（終了位置）、ret_ms（ループ戻り位置）追加
## v2.2.1
- upd：webpackによりモジュールバンドル
- add：【デバッグ機能実行時】にも拡張機能起動するように
- upd：ライブラリ更新
## v2.2.0
- breaking change：新テンプレ「doc」フォルダ構成変更（prj→doc/prj）対応（後方互換性なし）
- upd：Nodeパッケージを最新Active LTSに更新（v12.16.3）
## v2.1.1
- add：アウトライン表示タグに[jump][call][event][button][link]追加
- bug：後で開いたスクリプトでアウトライン表示されない件
- bug：フォルダを開いたときにアウトラインが未表示（あるいは畳んでいる）の場合、
## v2.1.0
- add：アウトライン表示とシンボル検索サポート（ラベル、マクロ定義、テキスト、一部タグ）
	- 一部タグは[s][if][elsif][else]（条件分岐と処理の流れ変更に関わるので）
- bug：警告・エラー表示位置でタブを考慮していなかった件
- bug：Undoによる更新イベントが発生していなかった件
## v2.0.2
- bug：キーワード削除に対応
- bug：ファイル削除に伴うキーワード削除に対応
## v2.0.1
- bug：引数が無いタグのスニペットで半角空白がある件
- bug：&文法代入で変数名の後ろに半角空白を含んでしまう件
## v2.0.0
- new：「[」入力で起動する「タグ選択」「簡易タグリファレンス」機能（全108タグ）
	- 候補が多い場合はタイプで絞り込みできる
	- 上下キーで選択・Enterキーで確定しスニペットを自動入力
	- スニペットは[lay]のみ文字レイヤ版・画像レイヤ版もある
- new：[]内で「 」（半角スペース）入力すると起動するコード補完「属性選択」「属性の説明」機能
	- 候補が多い場合はタイプで絞り込みできる
	- 上下キーで選択・Enterキーで確定・タブキーで次の属性へ移動
	- 属性の説明表示、カーソル移動でカーソル位置にある属性を説明でも下線強調
- new：[]内で属性名直後に「=」入力すると起動するコード補完「属性値選択」機能
	- boolean（true、false）、page（fore、back）値なら二択で示す
	- 属性layerは[add_lay]されたレイヤ名を選択できる
		- 文字レイヤ専用タグでは文字レイヤ名のみ
		- 画像レイヤ専用タグでは画像レイヤ名のみ
	- 素材を指定するfnでは、画像ファイル名、あるいは音声ファイル名を
	- スニペットでジャンプ先指定は、fn（スクリプト名）とlabel（ラベル）をセットで選択できる
		- （そのスクリプトのラベル一覧、他のスクリプト名、他のスクリプト＋ラベル一覧）
	- 変数名指定では[let]系で代入された代入変数名と、組み込み変数を
	- サウンド系タグではfnで音声ファイル名、bufでサウンドバッファを
	- [event]などのkey属性ではイベント名を
	- その他、属性値入力で適切なキーワードを選択入力できる
- add：入力済みタグ内で「 」（半角スペース）入力すると、コード補完など再表示
- upd：タグにホバー（マウスカーソルを載せる）したとき、より詳細な説明を表示するように
- add：同一スクリプトのラベル重複チェック（もちろん無名ラベルは除外）
- chg：[add_face]説明変更：【差分画像の追加】→【差分名称の定義】、【差分画像】→【差分名称】
- upd：es2019に更新、xregexpが不要に
- info：属性値選択では以下のキーワードが選択できる
	- 代入変数名（組み込み変数名、どこかで[let]系タグや&文法の代入を受けた変数名一覧）
	- レイヤ名（文字レイヤ名＋画像レイヤ名）
		- 文字レイヤ名（どこかで[add_lay class=grp]されたlayer一覧）
		- 画像レイヤ名（どこかで[add_lay class=txt]されたlayer一覧）
	- マクロ名（どこかで[macro]定義されたname一覧）
	- スクリプトファイル名（*.snファイル名すべて）
	- 画像ファイル名（\.(png|jpg|jpeg|json|svg|webp|mp4|webm)$ファイル名すべて）
	- 音声ファイル名（\.(mp3|m4a|ogg|aac|flac|wav)$ファイル名すべて）
	- HTMLファイル名（\.(htm|html)$ファイル名すべて）
	- 差分名称（どこかで[add_face]差分定義されたname一覧）
	- フレーム名（どこかで[add_frame]されたid一覧）
	- サウンドバッファ（どこかで[playse]されたbuf一覧）
	- 文字出現演出名（どこかで[ch_in_style]されたname一覧）
	- 文字消去演出名（どこかで[ch_out_style]されたname一覧）
	- イベント名（Click、RightClickなど）
	- ブレンドモード名（normal、addなど）
	- ease【CSS系】animation-timing-function（ease、ease-inなど）
	- ease【Tween系】イージング名（Back.In、Back.InOutなど）
## v1.12.1
- upd：プラグイン定義更新時にもリビルドするように
- bug：プラグイン定義タグ名変更後、UNDOするとエラー報告が消えない件
## v1.12.0
- add：「参照へ移動」「参照をここに表示」追加
- add：未使用タグ報告を抑制する【;#NO_WARM_UNUSED_MACRO】追加
- add：プラグイン定義も詳細にサポート
- upd：定義ファイルパス表示を短く
- bug：「識別子の上にマウスカーソルを載せたとき」「定義へ移動」「定義をここに表示」「参照へ移動」「参照をここに表示」「シンボルの名前変更」が日本語名で反応しなかったのを修正
- bug：「定義へ移動」「定義をここに表示」「シンボルの名前変更」の複数行タグ対応
## v1.11.3
- upd：シンタックスハイライト修正
## v1.11.2
- add：リファレンス[export]（プレイデータをエクスポート）追加
- add：リファレンス[import]（プレイデータをインポート）追加
- bug：無名ラベル【label=**before】のシンタックスハイライト修正
## v1.11.1
- add：強制的にリビルドするリビルドボタン追加
## v1.11.0
- add：診断機能【問題タブ】未定義マクロを使用時に警告
- add：診断機能【問題タブ】未使用のマクロ定義を報告
- add：診断機能【問題タブ】定義済みのタグと同名マクロ定義にエラー表示
- add：診断機能【問題タブ】改行タグが10行を超えたら警告
- bug：スクリプト全走査機能が停止していた件
## v1.10.7
- bug：prj.jsonが存在しない場合などの動作修正2
## v1.10.6
- upd：シンタックスハイライト修正。異常文字を赤字警告。残件として軽微な既知の問題2＋1件
- info：シンタックスハイライト、残件として軽微な既知の問題2＋1件
	- =後に改行すると、「値がない赤字警告」にできない
	- =後に改行すると、値と判定されず属性名扱いになる
	- [let_ml]のみ複数行タグ時シンタックスハイライトが乱れる
		- が、属性nameだけなので普通複数行にしないため、実用上問題なし
- upd：クイックピックの簡易タグ説明を最新版に
- bug：prj.jsonが存在しない場合などの動作修正
## v1.10.5
- bug：シンタックスハイライト修正、より厳密に
- add：エスケープシーケンス指定が文法解析に反映されるように（シンタックスハイライトではない）
## v1.10.4
- bug：【breakline.5x20.png】系のファイル暗号化不具合
- upd：Nodeパッケージを最新Active LTSに更新（v12.16.2）
- add：SKYNovel更新ボタン押下時にもサーバーの最新Verを取得するように
- info：クラス名変更（TreeDPDev → TreeDPWorkSpaces）
## v1.10.3
- add：開始時、対応する暗号化ファイルが無い場合、再生成するように
- bug：軽微不具合修正
## v1.10.2
- add：js,cssのみ改竄チェック用ハッシュを生成するように
## v1.10.1
- bug：動画暗号化機能修正
## v1.10.0
- add：HTML暗号化機能
- add：暗号化HTML内で暗号化画像を使用できる機能
- upd：プロジェクト設定「init.escape」「log.max_len」設定項目追加
- chg：変数・関数名修正（crypt→crypto）
## v1.9.2
- del：プロジェクト設定「slideBaseSpan」廃止
- chg：プロジェクト設定「devtool」を開発者ツールの許可（不許可時は終了）、に機能変更
- chg：内部処理ログ表示・プロジェクト設定「devtool」を「debugLog」に変名
## v1.9.1
- add：暗号化処理で、ハッシュ辞書作って更新チェックし、同じなら更新しないように
## v1.9.0
- add：動画暗号化機能（ (mp4|webm|ogv)→ bin）
- bug：暗号化有効時に、.binになるファイルを削除しても暗号化先フォルダから削除されない件
## v1.8.1
- add：音声暗号化機能
- bug：【暗号化しないフォルダ指定】されても snファイルは強制的に暗号化するように
## v1.8.0
- add：画像暗号化機能
- add：暗号化しないフォルダ指定機能
## v1.7.5
- chg：画像暗号化作成中
## v1.7.4
- bug：複数フォルダオープン（＝ワークスペース状態）時のエラー修正
## v1.7.3
- bug：SKYNovel更新表示の不具合
## v1.7.2
- bug：暗号化する/しない情報の表示位置の不具合
- add：【プロジェクト設定】追加
## v1.7.1
- upd：ライブラリ更新
- bug：ネット上のSKYNovelバージョン表示されない件
## v1.7.0
- add：「全ライブラリ更新」追加
- upd：ライブラリ更新
- upd：Nodeパッケージを最新Active LTSに更新（v10.15.3 → v12.14.0）
	https://nodejs.org/ja/about/releases/
## v1.6.6
- upd：ライブラリ更新
- bug：path.json 作成ファイル名がNFC正規化されていない件
## v1.6.5
- upd：ライブラリ更新
## v1.6.4
- bug：ビルド失敗？　につき更新
## v1.6.3
- bug：GUI入力で半角空白を織り交ぜた入力をすると設定ファイルが壊れる件
## v1.6.2
- chg：テンプレを「フォルダを開く」した初回時メッセージをモーダルに
- bug：テンプレを「フォルダを開く」した初回時、ビルドしていなかった件
## v1.6.1
- add：アプリ用データ暗号化キー生成
- bug：saltが生成されてなかった件
## v1.6.0
- add：スクリプト・sys:など変数データを暗号化・復号化する機能
- bug：テンプレ初回初期化時に無意味なダイアログが出る件
## v1.5.5
- bug：*.snなど 変更時に暗号化OFFでも暗号化版を生成してしまう件
## v1.5.4
- bug：prj.json 変更時に暗号化OFFでも暗号化版を生成してしまう件
## v1.5.3
- chg：prj/path.json のファイル重複数項目を数値型に
## v1.5.2
- bug：チェックボックスの変更がきかない不具合
## v1.5.1
- add：app.jsもGUIで更新
- chg：設定ファイルの都合で「"」を「%22」に変換
## v1.5.0
- add：マクロ名を使用箇所や定義箇所から変更、全ファイル自動更新
## v1.4.3
- bug：複数ファイルでのマクロ定義重複チェック処理修正
## v1.4.2
- chg：マクロ定義重複をクイックピックでなくエラー表示するように
## v1.4.1
- add：ファイル重複警告で、クイックピックをクリックで削除できるように
## v1.4.0
- add：プロジェクト内ファイル重複チェック・モーダルで警告
- add：プロジェクト内マクロ定義重複チェック・モーダルで警告
## v1.3.6
- bug：プロジェクト設定GUI、変更したのに別のタブにフォーカスして戻ると、表示値が変更前に戻っている件（実際のファイルは戻らない）
## v1.3.5
- bug：powershell 区切り判定修正など
## v1.3.4
- add：暗号化 prj・path・アニメjson_ 対応
- add：prj.json_も変更追従
## v1.3.3
- add：GUIでタイトル変更時に、アクティビティバーのタイトルも変更
- add：path.json変更に暗号化版を追従
- add：ファイル追加・変更・削除でその暗号化版も追従するように
## v1.3.2
- bug：暗号化プロジェクトでのpath.jsonの指定修正
## v1.3.1
- add：prj/prj.json に存在しない設定はデフォルト値を採用するように
## v1.3.0
- add：prj/prj.json と package.json の GUI編集機能追加
- add：テンプレのままの設定を警告し変更を促す画面を表示する機能
## v1.2.2
- bug：リファレンス検索パレットが動かなくなっていたのを修正
- bug：その他修正・作り込み
## v1.2.1
- bug：core/pluginフォルダがない場合にエラー
- chg：内部ファイル整理
## v1.2.0
- add：使用箇所からマクロ定義を閲覧・定義へ移動できるように（F12キーや右クリックからの「定義へ移動」「定義をここに表示」）
- add：使用箇所からタグリファレンスページを開けるように（「定義へ移動」）
- add：上記定義はスクリプトの追加・削除・変更を検知・対応する
## v1.1.5
- upd：ライブラリ更新
## v1.1.4
- bug：SKYNovel更新でマイナーバージョン更新しなかった件
- bug：更新してもリビルドしていなかった件
- upd：全てのタスクを個別に実行できるように
## v1.1.3
- bug：Windowsでprj\path.json の内容が絶対パスになる件
## v1.1.2
- bug：Linuxでテスト
## v1.1.1
- bug：Macで「npm i」などが効かない件
- add：ワークスペースで複数フォルダ開いていた際の対応
## v1.1.0
- add：開発ツールビューを追加、フォルダ別に機能を提供
- add：ワンタッチで「ブラウザ版を起動」などができるように
- add：ワンタッチ系ボタン時に必要な「npm i」を自動で行なうように
- chg：拡張機能内のローカル画像を使用
- chg：Node.js存在チェック合格で、DLボタンを非表示に
## v1.0.0
- Activity Barを追加し、各種情報や便利機能を提供するように
- Node.js と npmのインストール状況をチェックし状況を表示
- 環境エラー時に「SKYNovel開発環境　準備の手引き」を開くように
- Node.js ダウンロードボタン
- フォルダを開くで prj/prj.json があっても拡張機能が起動するように
- ドキュメント・連絡先を開くボタン
- テンプレＤＬボタン
## v0.4.2
- ライブラリ更新2019/05/03
## v0.4.0
- ライブラリ更新チェック追加（プロジェクトのpackage.jsonに【npm: upd】タスク追加すること）
## v0.3.2
- プラグインによる追加タグの削除
## v0.3.1
- タグリファレンスへのリンクを変更
## v0.3.0
- タグと機能概略の絞り込み検索と、タグリファレンスWebページを開く機能
	+ （Ctrl+Shift+Pを押してコマンドパレットを開き、【SKYNovel: リファレンス検索プロンプトを開く】を選択して起動）
## v0.2.1
- snスクリプトを開いたときにアクティベートするように（常にロードするのは行儀悪い）
## v0.2.0
- プラグインフォルダ増減でビルドフレームワークに反映する機能
## v0.1.2
- 複数フォルダに同名ファイルがある重複エラーをメッセージ表示するように
- スプライトシート用json自動生成機能
## v0.1.1
- フォルダ監視パス修正、拡張機能をロードしただけで実行するように
## v0.1.0
- 開いたフォルダに prj.json がある場合、指定フォルダのファイル増減を監視し、path.json を自動更新する
## v0.0.3
- fn属性やlabel属性の値に下線を引くように
## v0.0.2
- アイコン追加
- シンタックスハイライト修正：&記法
## v0.0.1
- Initial release
- シンタックスハイライト
