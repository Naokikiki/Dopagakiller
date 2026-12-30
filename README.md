# ⚡ ドパガキラー (DopaGakiller)

**👉 すぐ導入したい方はこちら（iPhone / iPad / Android / PC 導入ガイド＆ワンタップ取得）：**  
- **日本語 / 自動判定**：https://naokikiki.github.io/Dopagakiller/  
- **English Setup Guide**：https://naokikiki.github.io/Dopagakiller/?lang=en  
- **🤖 Android APK 直接ダウンロード（英語＆日本語対応）**：https://github.com/Naokikiki/Dopagakiller/releases/latest/download/dopagakiller-android.apk

**「自分がドパガキを卒業するため」に自作した、完全無料・オープンソース・外部通信ゼロのショート動画ブロックツール。**

Instagram Reels・YouTube Shorts・TikTok おすすめ・X・Facebook の無限スクロールを遮断しつつ、**友人の投稿・ストーリー・フォロー中の動画・DM・検索** はそのまま使えます。

> 「ショート動画依存を治すだけの機能に月額課金させるのはモラル的におかしい」という思いから公開しました。コードは 1 ファイル（[`dopagakiller.user.js`](./dopagakiller.user.js)）にまとめてあるため、**AI に渡して自分好みに自由に改造できます。**

---

## 主な特徴

| プラットフォーム | デフォルト（バランス）での挙動 |
|---|---|
| **Instagram** | **上部のストーリー欄は残したまま**、`Follow` / `フォローする` ボタン付きのフォロー外投稿・広告・Threads・おすすめリール棚・「すべてチェックしました」以降のおすすめ投稿を自動除去。Reels タブ非表示＋DM 単発リールの次スワイプをロック。 |
| **YouTube** | Shorts タブ・棚・検索フィルタを非表示。`/shorts/` を開くと通常プレイヤー（`/watch?v=`）へ自動変換（連続スワイプ不可）。チャンネルの Shorts タブは通常動画一覧へ移動。自動再生を自動で OFF。再生履歴は保持。 |
| **TikTok** | トップを開くと自動で**自分のプロフィール**へ移動（初回は画面から `@ID` を 1 回入力するだけ）。プロフィール → フォロー中一覧 → 相手の動画一覧から選んで視聴でき、連続スワイプだけロック。 |
| **X (Twitter)** | ホーム表示時に自動で「フォロー中」タブへ切替＋縦動画フルスクリーンの連続スクロールをロック。 |
| **Facebook** | Reels / Watch フィード遮断＋単発動画のスワイプロック。 |

### ドパガキラー独自の意識ブレーキ機能
- **3 段階ワンタッププリセット**：`バランス` / `ストイック` / `ゆるめ` をブラウザ内の `⚡` ボタンから即切替
- **「取り戻した時間」カウンター**：今日のブロック回数と取り戻した推定時間を表示
- **優しい滞在リマインダー**：10 / 15 / 30 分ごとにそっと通知し、ダラダラ視聴から意識を戻す
- **完全ローカル・外部通信ゼロ**：`fetch` / `XMLHttpRequest` / トラッキング一切なし（全コード監査可能）

---

## 📱 iPhone 導入手順（無料・Mac 不要・約 3 分）

> **なぜ iPhone はブラウザ（Safari）版なの？**  
> iOS の仕様上、他社製アプリ（公式 Instagram / YouTube / TikTok）の中身を外部から書き換えることはできません。そのため iPhone では**ショートカットで Safari に飛ばし、開いた瞬間にショート動画だけ消す**仕組みにしています。  
> すでに「ドパガキ防止のためにあえてブラウザ版で SNS を開いている」方なら、普段の使い方のままショート動画だけを完全に封印できます。

### 1. 無料オープンソース拡張「Userscripts」を入れる
1. App Store で **Userscripts**（開発元：Justin Wasack・無料）をインストール
2. 一度アプリを開き、**Set Userscripts Directory** で保存フォルダ（例：`On My iPhone/Userscripts`）を指定
3. Safari で Userscripts を有効にし、**すべてのWebサイト（All Websites）を許可（Allow）** する（どちらのやり方でも OK）：
   - **方法 A（Safari から 2 タップ・いちばん簡単）**：Safari で `youtube.com` を開く → アドレスバー左のメニュー（iPad はパズルマーク `🧩`）→ オレンジ丸が付いた **Userscripts** をタップ → **Always Allow…（常に許可…）** → **Always Allow on Every Website（すべてのWebサイトで常に許可）**
   - **方法 B（設定アプリから開く場合）**：iPhone の **設定 (Settings)** を開く → **いちばん下までスクロールして `アプリ (Apps)`** → `S` の **`Safari`** → 下にスクロールして **`機能拡張 (Extensions)`** → **`Userscripts`** → ① **`Allow Extension (機能拡張を許可)`** を **ON（緑）** にする → ② すぐ下の **PERMISSIONS（権限）欄にある `All Websites`（または `Other Websites` / `すべてのWebサイト`）をタップ** → 次の画面で **`Allow`（許可）** にチェックを入れる

### 2. 1 タップでインストール
1. Safari で [https://naokikiki.github.io/Dopagakiller/](https://naokikiki.github.io/Dopagakiller/) を開き、**「⚡ iPhone/PC 1タップ導入 (.user.js)」** をタップ
2. アドレスバー左の拡張メニュー → **Userscripts** → **Userscript Detected: Tap to Install** → **Install** をタップ

> ※ 手動で貼り付ける場合は、導入ページの **「📋 全文コピー（Safari に貼る用）」** から Userscripts → `+` → New Javascript にペーストして保存できます。

### 3. 【おすすめ】タブが増えないショートカット設定（方法 A）
アプリを開いたとき・ホーム画面のアイコンを押したときに、**毎回新しいタブが増殖しない**ようにする Shortcuts 設定です（Instagram の例）：

1. **`Find Tabs`**（Safari）→ `Add Filter` で **`URL` `contains` `instagram.com`**
2. **`If`** **`Tabs`** **`has any value`**
   - **`Get Item from List`** → **`First Item`** from **`Tabs`**
   - **`Switch Tab`**（または **`Open Tab`**）→ **`Item from List`**
3. **`Otherwise`**
   - **`Text`** → `x-safari-https://www.instagram.com/`
   - **`Open URLs`** → **`Open Text`**
4. **`End If`**

**各サービス用 URL：**
- Instagram：`x-safari-https://www.instagram.com/`（※ ストーリーを表示するため通常ホームを使用。フォロー外投稿は自動で除去されます）
- YouTube：`x-safari-https://m.youtube.com/`（iPad は `x-safari-https://www.youtube.com/` でも可）
- TikTok：`x-safari-https://www.tiktok.com/@あなたのユーザー名`  
  （※ TikTok でフォロー中一覧や動画が開きにくい場合は、Safari アドレスバー左メニュー → **Website Settings → Request Desktop Website** を ON にしてログインしてください）

### 4. 📲 iPad で使うときの 3 つの注意点
1. **許可ボタンは「🧩 パズルマーク」から**：`Manage Extensions` で ON にしたあと、アドレスバー横の **🧩 → Userscripts** を開いて **Always Allow on Every Website** を許可し、リロード（`↻`）してください（右下に `00:00 ⚡` が出れば成功）。
2. **iCloud Drive 経由の ☁️ に注意**：Files アプリで `dopagakiller.user.js` に雲アイコン（☁️）が付いていると読めません。タップして本体にダウンロード（長押し → **Keep Downloaded**）するか、`On My iPad/Userscripts` に保存して **Userscripts アプリ → Set Userscripts Directory** で指定してください。
3. **「Automation is turned off」と出て公式アプリが開いてしまう場合**：iPadOS 27 では iPhone から同期された Automation が安全のため**初期 OFF** で届きます。iPad の **Shortcuts** で対象ショートカットを **Edit** → 上部の **When App is Opened** カード右端の **`⟩`** → **Automation** を **ON（緑）**、**Confirm Before Run**・**Notify** を **OFF** にしてください（または公式アプリを削除して Safari のみ使用）。

---

## 🤖 Android（公式アプリ内ブロック版）＆ PC での使い方（完全無料）

### Android：公式 YouTube / Instagram / TikTok / Facebook アプリ内ブロック（`android/`）
Android は OS のユーザー補助機能（`AccessibilityService`）が使えるため、**普段の公式アプリのまま**、Shorts・Reels・Explore・TikTok おすすめを開いた瞬間だけ自動で閉じる専用ネイティブアプリを同梱しています（**英語・日本語両対応**）。

- **1 タップでダウンロード**：[dopagakiller-android.apk（最新リリース）](https://github.com/Naokikiki/Dopagakiller/releases/latest/download/dopagakiller-android.apk) / [GitHub Releases 一覧](https://github.com/Naokikiki/Dopagakiller/releases)
- **完全オフライン保証**：`AndroidManifest.xml` に `INTERNET` 権限を一切宣言していません（外部送信ゼロ）。
- **検索・DM・プロフィールはそのまま使える**：Instagram の検索入力中や DM、TikTok のプロフィール／フォロー中タブは妨害しません（TikTok はおすすめを開くと自動で「プロフィール」タブへ移動）。
- **Android 13 以降の「制限付き設定」対策もアプリ内に内蔵**：Play ストア外 APK でユーザー補助が押せない場合は、アプリ内の **「2. アプリ情報を開く」→ 右上 ⋮ →「制限付き設定を許可 (Allow restricted settings)」** で 10 秒で解除できます。
- **0円 自動ビルド＆リリース**：[`.github/workflows/build-and-test.yml`](./.github/workflows/build-and-test.yml) がテスト通過後に `dopagakiller-android.apk` を自動でビルドし、GitHub Releases に公開します（Play ストア登録料・クローズドテスト不要）。
- **ブラウザ版も併用可能**：Firefox for Android + Violentmonkey / Tampermonkey で `dopagakiller.user.js` を使うこともできます。

### PC（Chrome / Edge / Firefox / Safari）
- Tampermonkey / Violentmonkey / Userscripts に `dopagakiller.user.js` をそのまま導入できます。

---

## 🛟 うまく動かないとき（トラブルシューティング）

| 症状 | 原因と解決法 |
|---|---|
| Safari で普通に Shorts / Reels が見える（右下に `00:00 ⚡` が出ない） | **Settings → 一番下の Apps → Safari → Extensions → Userscripts** で **Allow Extension = ON** とすぐ下の **PERMISSIONS 欄 `All Websites`（または `Other Websites`）→ Allow** を確認（または Safari で `youtube.com` を開きメニュー/🧩 → Userscripts → **Always Allow on Every Website**）。その後 **ドパガキラー = ON** を確認して `↻` リロード。 |
| ファイルを保存したのに Userscripts の一覧に出ない | 末尾が `.user.js.txt` になっていないか、iCloud Drive の ☁️（未ダウンロード）でないか、**Userscripts アプリ → Set Userscripts Directory** のフォルダが一致しているか確認。 |
| iPhone / iPad で公式アプリが開いてしまう | 公式アプリをホーム画面から外す／削除するか、各端末ごとに **Shortcuts → Automation → App (Is Opened / Run Immediately)** を設定（iPad で `Automation is turned off` の場合は Edit → When App is Opened `⟩` → Automation = ON）。 |
| TikTok のフォロー中一覧・相手の動画が開けない | Safari で TikTok を開いた状態で **Website Settings → Request Desktop Website** を ON にしてログイン。 |
| Android で「制限付き設定」が出て ON にできない | アプリ内の **2. アプリ情報を開く → 右上 ⋮ → 制限付き設定を許可** を押してからユーザー補助を ON。 |

---

## ✨ AI で自分好みにカスタマイズするプロンプト例

`dopagakiller.user.js` を丸ごと ChatGPT / Gemini / Claude などに貼って、以下のように頼むだけで自分仕様に改造できます：

- **Instagram のストーリーも消したい**
  > 「このユーザースクリプトに、Instagram ホーム上部のストーリー欄も非表示にする設定（デフォルト ON）を追加して」
- **YouTube の検索結果だけにしてホーム画面を真っ白にしたい**
  > 「YouTube のホーム画面（`/`）でおすすめ動画一覧を隠し、検索バーと登録チャンネルだけ残すオプションを追加して」
- **滞在リマインダーの間隔を 5 分に変えたい**
  > 「`nudgeMinutes` の選択肢に `5分ごと` を追加して、デフォルトを 5 分にして」
- **特定の推しのチャンネルだけ例外にしたい**
  > 「YouTube でチャンネル名が `@example` のページだけは Shorts ブロックを無効にして」

---

## 📣 発信・告知キット

ショート動画台本（ブラウザ派への共感フック＆iOS/Android の仕組み解説入り）や X / Note 投稿テンプレは [`PROMO_KIT.md`](./PROMO_KIT.md) にまとめています。

---

## テスト実行（開発者向け）

外部依存ゼロで Userscript と Android 判定エンジンの両方をテストできます：

```bash
# 1. Userscript 構文チェック＆全テスト
node --check dopagakiller.user.js && node tests/test_dopagakiller.mjs

# 2. Android 判定エンジン（純粋 Java）ユニットテスト
mkdir -p /tmp/dgk-test && \
javac -d /tmp/dgk-test \
  android/app/src/main/java/com/dopagakiller/app/BlockRuleEngine.java \
  android/app/src/test/java/com/dopagakiller/app/BlockRuleEngineTest.java && \
java -cp /tmp/dgk-test com.dopagakiller.app.BlockRuleEngineTest
```

## ライセンス

[MIT License](./LICENSE) — 改変・再配布・フォーク自由です。
