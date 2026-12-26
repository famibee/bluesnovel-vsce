# 機能の宿題・完了記録

利用者向け機能の宿題と、実装済み機能の判断根拠・目視確認記録。TODO.md から分離（2026-08-26）。

⚠️ **決着・凍結した判断は対応コードのコメントへ移す**（重複を避けるため）。
ここに残すのは①対応コードが無い判断、②未着手・低優先度の宿題、③今後の
再検討を避けるための実測値・調査記録。

---

## 3.5. 機能の宿題

- ~~**拡張機能自身の更新を通知する**~~ → **実装済み（CHANGELOG v4.31.2）**
	- ⚠️ ただし **v4.31.2 以降を入れた人にしか効かない。**
	v4.30.4 で止まっている利用者には届かない（下記）

- **v4.30.4 で止まっている利用者に告知する手段【調査済み・使わない結論】**
	- v4.30.4 が外部から取るのは**自分の4リポジトリの版番号だけ**
	（`skynovel_esm` / `SKYNovel` の package.json `version`、
	`tmp_esm_uc` / `tmp_cjs_uc` の CHANGELOG.md 先頭の `## v(.+)`）。
	自由書式のメッセージを受ける経路は無い（他の fetch は利用者操作時の main.zip のみ）
	- 版番号にメッセージを混ぜれば画面には出るが、**❌ やらない**：
	その文字列がテンプレ版番号として比較に使われ、全利用者に恒久的に偽の
	「テンプレ更新あり」通知が出る。しかもその通知は【ベース更新】を押させ、
	main.zip で**利用者の作品プロジェクトを書き換える**。告知のために実害のある
	操作を誘発することになる。版比較そのものも壊れる
	- **全員に届きうる経路は Marketplace の復活だけ。ただし確実ではない**（下記）
	- 当面の実害のない手段：ブログ、GitHub の README、
	**テンプレリポジトリの README / doc**（ベース更新を押した人には main.zip 経由で届く）

- **❌ `famibee2.skynovel2` の ID は復活しない【MS 回答で確定】**
	- MS サポート回答（詳細は `TODO.private.md` 参照、2026-07-24 受信）に
	**「extensions are not reinstated after removal」**と明記されている。
	item ID・インストール数・レビュー・URL は戻らず、
	**再公開は新しい extension name になる**
	- ⇒ **旧版（v4.30.4）利用者に自動更新で届く道は無い。** 恒久的に取り残される。
	接点はブログ / GitHub / テンプレリポジトリ経由の告知だけ
	- ⇒ 自己更新通知（上記）の重要度が上がる。今の旧版利用者は救えないが、
	**新 ID で入れ直してもらった後**は同じ事故を防げる
	- ⚠️ **旧版と新版は別の拡張機能として共存できてしまう。**
	同じコマンド ID・ビュー ID を登録するので、両方入っている利用者では衝突する。
	移行案内には **「旧版をアンインストールしてから新版を入れる」を必ず明記**
		- ✅ **検出は実装済み**（`ActivityBar.#chkOldExt()`）。
		`extensions.getExtension('famibee2.skynovel2')` が取れたら警告し、
		拡張機能ビューを開くところまで。**アンインストールはしない**（[build.md](build.md) の方針）。
		案内文は読まれないので、コードでも気づけるようにした
	- ✅ **publisher `famibee2` の復帰は道が残っている**（`TODO.private.md` 旧§666 原文で確認）。
	「a mandatory cooldown period of 30 days is required **before any
	reinstatement**, **and extensions are not reinstated after removal**」と
	2節が書き分けられており、**復帰不可なのは拡張機能だけ**。
	新規アカウントも新規 publisher も要らない（ToU 4(x) との衝突も起きない）
	- ✅ **新しい extension name を決定・適用済み（2026-07-28）**
		- `name`: `skynovel2` → **`bluesnovel`**。新 ID は **`famibee2.bluesnovel`**
		- `displayName`: `SKYNovel` → **`BlueSNovel / SKYNovel`**。
		両エンジンを見る拡張機能なので両方を名乗る（SKYNovel 利用者の検索に当てるため）。
		Marketplace では全部が拡張機能なので名前に "Extension" は入れない
		- エンジン（npm `@famibee/bluesnovel`）とは配布経路が別なので衝突しない
		- **URL・インストール数・レビューは 0 から**
		- 変更箇所は 2 つだけ：`package.json` の name/displayName と
		`test/int/suite.ts` の `EXT_ID`。vsix 名は `bluesnovel-X.Y.Z.vsix` になる
		- エディタ内の表示は `BlueSNovel` に寄せ、エンジンを指していた文言は中立化した
		（「Update engine and template」「GUIで開く」）。**識別子は変えない**
		（`skynovel.*` コマンドID・言語ID `skynovel`・文法スコープ `source.skynovel`・
		デバッガ型・`SKYNovel.score`）。変えると利用者のキーバインド・設定・
		`launch.json`・ファイル関連付けが壊れる
		- ⚠️ 表示名をエンジン（SKYNovel/BlueSNovel）で切り替えることはできない。
		`viewsContainers.title` などは静的な文字列で、VSCode 起動時に1つに決まる。
		コマンドパレットの見出しを切り替えられたのはコマンドを2つ登録できたから
		（`skynovel.openReferencePallet` と `bluesnovel.openReferencePallet`）

- ~~**リファレンス検索パレットのリンク先を、プロジェクト種別で切り替える**~~
	→ **実装済み（CHANGELOG v4.31.2）**。判定は `isBluesPrj()`
	（[src/CmnLib.ts](../CmnLib.ts)）＝ `<src|core>/web.ts` の SysWeb の import 先。
	**判定は本体側だけで行い、結果を `ready` で LSP へ渡す**（LSP に I/O を入れない）

- ~~**設定画面の Vue はオーバースペックか**~~ → **調査済み・2026-07-28時点ではVue のままでよいと判断**
	（⚠️ この判断は 2026-11-11〜 の Preact 載せ替えで覆った。以下は当時の根拠の記録として残す）
	- ⚠️ BlueSNovel エンジンへ渡すデバッグ用コンポーネント（文字レイヤ・画像レイヤとして使う構想）は
	React コンポーネントである必要がある。hooks だけで書けば同じソースを React 向けにも
	ビルドできるが、`onChange` の意味が Preact と React で違う点に注意
	- ❌ **`contributes.configuration`（VSCode 標準の設定画面）は選択肢に入らない。**
	この画面が編集しているのは VSCode の設定ではなく、**ゲームプロジェクトの
	`prj.json` と `package.json`**（[src/PrjSetting.ts](../PrjSetting.ts) の
	`#PATH_PRJ_JSON` / `#PATH_PKG_JSON`）。標準設定画面では扱えない
	- ❌ **公式の代替部品はもう無い。** `@vscode/webview-ui-toolkit` は
	**2025-01-06 にアーカイブ済み**（FAST Foundation 廃止に伴い、書き直しの
	リソースが確保されなかった）。残っているのはコミュニティの Lit 製など
	- ✅ **自動 UI テストは十分に効く**（`bun run test:ui` で **12/12**）。
	タブ7つの存在と切り替え、**スライダーの値変更（90→45）**、
	必須項目の検証メッセージまで確認できる。
	⇒「テストできないから作り直す」という理由づけは**成り立たない**
	- 💡 **重いのは Vue ではない。** 内訳は
	FontAwesome 1.17MB ／ Bootstrap CSS 236KB ／ Vue+Pinia+8コンポーネント 276KB。
	⇒ 重い分は下記「同梱物の軽量化」で削除済み（2026-07-28）
	- 方針は従来どおり：.ssn 制作時に Vue あるいは React へ寄せる。**今すぐ改修しない**

- ✅ **同梱物の軽量化【完了・2026-07-28〜29】vsix を約4割減らした**

	削ったのは**次の3つだけ**（現在のサイズは `bun run release_chk` が出す）：

	- **FontAwesome 1.17MB を削除**し、使う字形だけ SVG で持つ（[src/faIcon.ts](../faIcon.ts)、パス計約18KB）。
	`views/lib/fontawesome/` と `views/lib/webfonts/` ごと削除
	- **`views/envinfo/node_win9.jpg` を 1978px → 1000px**（693→327KB）。
	同じページの兄弟画像の最大が 1008px なので、それに揃えただけ
	- **`views/tmpwiz/*.jpg` 9枚を 1207px → 1000px**（2801→1598KB）。
	表示は `col-12`＝パネル幅いっぱいなので Retina では理屈の上で甘くなるが、
	**実機で並べて見て遜色ないことを確認**してから縮小した（作者判断）
	- 🐛 **見つけた不具合**：`views/vue/StgSndOpt.vue` のシェブロンは、
	`setting.html` が FontAwesome を読んでいないため**ずっと描画されていなかった**。
	SVG 化で出るようになった

	⚠️ **tmpwiz の画面そのものは外に出せない**（画像のリモート化案は見送り）。
	`enableScripts: true` の webview がプロジェクト名を `postMessage` で受けて
	検証・作成まで走らせる。画像だけ外に出す案も、**オフラインで選べる価値**と
	`img-src https:` を再申請前に増やす説明コストが見合わなかった。

	**⚠️ 見立てを2つ外していたので記録する：**
	1. **「使うのは14アイコン」は誤り。実際は42種。** `.htm` しか grep しておらず、
	`src/CteScore.ts` / `src/ToolBox.ts` が
	`<i class="fas ${icon}">` と**動的に組み立てている分**を見落としていた。
	⇒ 静的置換では足りず、TS 側にマップ（`faSvg()`）が要った
	2. **「画像 3.9MB が無駄」は誤り。** `views/tmpwiz/*.jpg` は
	**再圧縮してもほぼ縮まない**（434→424KB／品質80）。既に適正で、
	サイズは内容の複雑さ由来。**縮めるなら再圧縮ではなく寸法**（上記の 1000px 化）
	- 💡 字形は **fontawesome.com / jsDelivr から同梱と同じ 5.15.4 を取得**したので
	見た目は変わらない。縮小化された束から索引位置で solid/regular を推測する
	必要は無かった（作者の指摘で判明）

- ✅ **旧版同居の警告に「移行手順を見る」を追加【完了・2026-07-28】**
	- `env.openExternal(URL_EXT_RELEASES)` で GitHub Releases を開く
	（[src/ActivityBar.ts](../ActivityBar.ts) の `#chkOldExt()`）
	- ⚠️ **更新手順の専用ページは作らない。** 更新通知の「リリースページを開く」が
	既に同じ URL を開いており、**リリースノートが手順書そのもの**になっている。
	ページを増やすと二重管理になる
	- 導線を足した理由：**この警告を見た人が、まさに手順を知りたい相手**だった。
	それまでは「拡張機能ビューを開く」しか無く、アンインストールの先が示せていなかった

- **凍結**：Node.js なしでゲームを実行する案はやらない（2026-12-22 決定）。拡張機能だけで
	できるのは「書き始める」まで。起動時の環境確認は何も止めないので、ビルドボタンまで遅らせない

- **tmpwiz の walkthrough（v5.0.1）の自動表示**：起動時に WebView を自前で開く案は採らず、
	VSCode の `contributes.walkthroughs` に載せた。実機で確認した挙動（2026-12-20、Win=VSCode 1.151.1・mac）
	- 画面からの「Install from VSIX」の直後に自動で前面に開く。タブを閉じて開き直した2回目は開かず、
	Welcome の一覧に [New] が出るだけ。CLI（`code --install-extension`）では開かず [New] だけ（Win）
	- **旧版（v4.36.9）への vsix 上書きでも開く**（Win。「更新では開かない」という当初の想定は VSIX の上書きでは
	成り立たない）。vsix で上の版へ上書きしても開かない（2026-12-22、mac で 5.0.1 → 5.0.2 相当）
	- ⚠️ タブを閉じずに終了すると、VSCode が前回のタブを復元するので、2回目も前面に出て見える

- **多言語化（v5.0.1）**：10言語（en・ja・zh-cn・zh-tw・es・ko・fr・pt-br・hi・ar）。範囲は「UI＋診断メッセージ」で、
	タグ辞書 `src/md/*.md` は対象外。仕組みは `src/WvL10n.ts`・`views/l10n.ts`・`server/src/L10n.ts`・`tools/l10n_*.py`
	- 訳は AI の下書き。直したら `bun run review:csv`
	- **凍結**：母語話者レビュー（2026-12-22 決定。issue/PR が来たら直す）
	- 訳さないのは、凍結した `ToolBox.ts`・`toolbox.htm`・`score.htm` と、ブラウザ確認用の見本データ
	（`types.ts` の `DEF_*4TST` など）
	- ウォークスルーの画像に日本語が写る所がある（手順3 はタグ辞書の説明、手順1 は一部の言語でサンプルゲームの本文）。
	どちらも実際の画面のとおり。`envinfo` の画像は英語表示の Node.js インストーラ
	- 💡 言語パックを入れた直後の初回起動は英語のまま（VSCode の仕様。案内は不要）
	- 実機の見え方は 10 言語とも目視で確認（e2e は最小限の方針）。hi・ar は 2026-12-22 に mac で、問題パネル・
	サイドバー・設定画面（最初のタブ）・環境の案内・テンプレート選択・ファイル一覧を 1 画面サイズで見た。
	ar の診断文の語順は、問題パネルに出した主な 13 件で確認

- ~~**BlueSNovel のみのタグ4件をパレットに出す**~~ → **完了（2026-07-28）。ただし前提が2つ誤っていた**
	- ❌ **4件ではなく2件だった。** `grplay` / `txtlay` は**タグではない**。
	`bluesnovel/docs/tag.html` の `<h2 id="grplay">[lay]レイヤ設定(画像レイヤ)</h2>`
	`<h2 id="txtlay">[lay]レイヤ設定(文字レイヤ)</h2>` ＝ **`[lay]` の説明セクションの
	アンカー ID**。タグ本体の `lay.md` は既にあるので、対応不要
	- ❌ **BlueSNovel のみでもなかった。** `set_cancel_skip` / `stopfadese` は
	**SKYNovel の docs にも載っている**（`SKYNovel/docs/tag.html`）。
	単に `src/md/` に元ファイルが無かっただけで、**両エンジンで出ていなかった**
	- ✅ `src/md/stopfadese.md` と `src/md/set_cancel_skip.md` を追加。
	**114 → 116 タグ**。引数なしのタグは `***` を書かない慣例に従った
	（`stop_allse.md` / `waitclick.md` と同じ）
	- `set_cancel_skip` は両エンジンとも**廃止済みで何もしない**
	（SKYNovel も 2023/05/27 に中身を空に）。概要文を `【廃止】スキップ中断予約` にして、
	補完・ホバー・引数説明のどこでも廃止と分かるようにした
	- ✅ **廃止タグはリファレンス検索パレットから外す**（`SET_HAISHI_TAG`、
	[src/WorkSpaces.ts](../WorkSpaces.ts)）。調べに行く意味が無いため。
	エンジン差で隠さない方針とは別扱い（あちらは「実装されているかは各サイトを見る」話）
	- 🐛 **md を消してはいけない理由が判明。** LSP のタグ表 `LspWs.#hTag` は
	**md.json から作られる**（[server/src/LspWs.ts:688](../../server/src/LspWs.ts#L688)）。
	md に無い名前はタグと認識されず**マクロ扱い**になり
	（[LspWs.ts:2102](../../server/src/LspWs.ts#L2102)）、
	「未定義マクロ[$]を使用、あるいはスペルミスです」の診断が出る
	（[LspWs.ts:1722](../../server/src/LspWs.ts#L1722)）。
	⇒ **この2件の md を足すまで、既存シナリオに誤診断が出ていた**（今回の副産物）
	- 逆方向（相手側に無いタグを隠す）は**やらない方針**。リファレンスは
	「調べられること」が役目なので隠さない。実装状況は各サイトの記載に従う

- ~~**ホバー・補完の説明文に埋まっている SKYNovel URL**~~
	→ **実装済み（CHANGELOG v4.31.2）**。ワークスペースごとにタグ辞書を差し替える

- ~~**ギャラリーのリンクは SKYNovel 固定のまま【BlueSNovel 版が無い】**~~
	→ **無用化（2026-09-12）。ギャラリーが BlueSNovel でも動くようになったため、
	エンジン別にリンクを切り替える必要自体が無くなった**
	- `famibee.github.io/SKYNovel_gallery/` への 38 箇所、
	[src/TreeDPDoc.ts:25](../TreeDPDoc.ts#L25) の【ドキュメント・連絡先】ツリーとも
	SKYNovel 固定のまま据え置いてよい

- ~~**`upd_url.json` 生成 CLI/コマンド（`update_check` URL上書き機構）**~~
	→ **実装済み（2026-09-12）。[src/genUpdUrl.ts](../genUpdUrl.ts)**（`bun src/genUpdUrl.ts <pass.jsonのパス> <URL> [出力先]`）
	- ⚠️ **拡張機能には組み込んでいない**（`package.json` の `contributes` に触れない
	独立スタンドアロンスクリプト）。新機能の追加ではなく既存ロジック（`Encryptor`）の
	CLI化なので、Marketplace 再申請の審査対象に含まれず、返信待ち中でも着手できた
	- 背景：`update_check` タグに渡すパッチサーバーURLが恒久的に死んだ場合、
	配布済みアプリ側には変更手段が一切無い（sn_kowloonで実際に発生：
	レンタルサーバー解約でドメイン失効し、既定のパッチサーバーURLが永久に無効化）
	- **engine側（skynovel_esm）は実装済み**：起動後 `update_check` 実行時に
	`userData` 直下の `upd_url.json` の有無を確認し、あれば `dec('json', tx)` で
	復号してそのURLを優先使用、無ければ従来通りスクリプト内蔵の既定URLへ
	フォールバック（`src/sn/SysApp.ts` の `#resolveUpdUrl()`）
	- CLI はプロジェクトごとの `pass.json` の鍵で `Encryptor.enc()` した結果を
	`upd_url.json`（拡張子は `.sn`/`.json`/`.html` でないと `dec()` が
	復号処理をスキップするため必須）として出力する
	- 配布は作者のブログ等、既存の告知手段を想定
	（署名検証等の改竄対策は不要と判断——任意ファイル設置が可能な状況は
	既により重大な侵害のため）
	- 💡 **CLI実装前の暫定テスト方法（確認済み・2026-09-12）**：
	暗号化プラグイン（`snsys_pre`相当）を積んでいない状態（`hPlg`に
	キー無し。`arg.crypto`自体は無関係——プラグインの有無だけで決まる）
	では `dec()` は `SysBase.ts` の既定実装のまま素通しなので、平文JSON
	`{"url":"https://example.com/patch/"}` をそのまま `upd_url.json` として
	`userData` 直下に手で置くだけで `#resolveUpdUrl()` は動く。不正なJSON
	や存在しない場合は catch されデフォルトURLへフォールバックするだけ
	なので、壊しても起動は落ちない。CLI実装後の動作確認にもそのまま使える
	- 📖 **ファイル形式・配置場所は暗号化前提でも公開して構わない**という
	判断（作者確認済み）。安全性は鍵（`pass.json`）の非公開性に依存し、
	フォーマット（`userData/upd_url.json`、JSON構造、対象拡張子）自体を
	隠す必要は無いため。README等での仕様公開はこの前提で進めてよい

### ❄️ 凍結した企画（受付箱から・2026-08-26）

- **Figmaでデザイン【凍結・Figma 習得コストが高いため】**
	- Figma でデザインし、その公開 URL から Figma Import(json) → 中間形式
	（Game UI Schema v1）→ ゲームのデザインに取り込む、というデザイン機能
	- Figma MCP はその設定自体が手間で、AI を使わない利用者もいるので不採用
	- **bluesnovel 専用機能。** React ベースのアプリとしてノベルゲームエンジン
	（文字画像レイヤ・音・イベント・文法解析）と組み合わせるイメージ。
	SKYNovel(AIRNovel) 側にタグでこれを実現する機能は提供しない
	- 試作は tmp_blues テンプレ同様のデザインを Figma で製作し（エンジン開発者
	レベルの話なので Figma MCP を使用予定）、Figma での変更が URL 経由で
	手元のプロジェクトに反映されるのがゴール
	- 着手するならこの Figma 製作が最初（開発者自身の Figma 習得も兼ねる）。
	**その習得コストが見合わないと判断し、着手は凍結**

### SKYNovel⇔BlueSNovel 切替ボタン

- ⚠️ **切替ボタンが扱うのはビルド構成だけ。** スクリプトのタグや
	プラグインが BlueSNovel で動くかは別問題

### デバッガの実機確認の記録と罠（2026-12-06〜18）

- **確認済み**（Win 実機。mac は 12-18 の再測定のみ）：Web 版・アプリ版（vite 経由の dev）とも、修正入りのエンジンで、
  冒頭停止・ステップ・続行・再アタッチ（アプリ版は 3 回）。パッケージ版は対象外（README に明記）。
  - アプリ版の `weburi`・`1.アプリ版`：新テンプレ、`weburi` 8080 のままの `launch.json` でも接続、「appデバッグ」、Web 版の従来動作も確認。
    **`1.アプリ版` だけ先に始めて後からアタッチすると、アプリは未接続のまま走り続ける**（後追い接続はしない。仕様）。
    bun が無い環境でも `npm run app` で起動する。
  - `10.ブラウザ版`（vite を直に起動し dip 付きで開く）：「webデバッグ」で冒頭停止・ステップ・続行（3 回中 3 回）。
- **`serverReadyAction` の pattern は、vite の出力の ANSI 色コードに弱かった**。色コードが混ざると pattern が当たらず、
  ブラウザが開かないまま待ち続ける（`FORCE_COLOR=1` で実測。`FORCE_COLOR=0` でも色が出る）。pattern は色コードに強くした
  （既定構成・`res/launch.json`・旧い雛形からの差し替え分。テンプレ側 tmp_esm_uc・tmp_blues の `launch.json` も同様）。
  **利用者の既存プロジェクトの `launch.json` の旧 pattern は自動では直らない**。mac の VSCode 1.151 で、色コード入りの出力では
  旧 pattern はブラウザを開かず新 pattern は開くことを確認（vite の代わりの模擬サーバー。ゲームのデバッガ接続は対象外）。
- **`10.ブラウザ版` の初回起動で、1 回だけ 90 秒待ってもブラウザが開かなかった**（2026-12-06、Win 実機。vite の依存の
  最適化が同時に走る状況。原因は未特定）。`node_modules/.vite` を消した 3 回と、2026-12-18 の再測定（mac 3 回・Win 7 回）では
  再現せず。色コードが原因かは不明。再発したら TODO に載せる。
- **旧テンプレ（tmp_cjs_uc、エンジン `@famibee/skynovel` 2.0.x）のデバッガは、ユーザー判断で対象外**（2026-12-06）。Win 実機で接続できない
  ことを確認（Web 版は dip 付きで `ext_fg2.sn:40` のマクロ重複エラー、アプリ版は接続が来ない）。デバッグ開始時に警告を出し、
  README に書いた（`DebugAdapter.ts`）。
- **エンジン側の例外 `{E} (fn:title line:44) [return]例外 スタックが空です`（切断の直後）は、エンジン（skynovel_esm）で修正済み**。
  先に「まだ出る」と見えたのは、Electron が vite の依存（`?v=ハッシュ`）を古いキャッシュから返していたためと見られる（断定不可）。
  「停止」ボタン・ウィンドウを閉じる操作では、アプリごと終了するため例外は観測できない。
  **エンジンを直したのに挙動が変わらないときは、vite の依存ハッシュ（lock の内容から決まる）を変えてキャッシュを避ける**。
- **UI テストの Finder D&D 3 件が 2026-12-05 の mac で失敗した件**は、Finder のウィンドウが System Events から取れなかったため
  （`window 1 of process "Finder"`、-1719）。毎回 `activate` し直す作りで、原因は環境の状態と見られる。
  12-06 に mac・Windows とも `test:ui` 全件成功（30/30）。再発したら [file-watch.md](file-watch.md) の `-1719` の記録も参照。
