# コーナーの神 / One Corner

曲がるのは、たった1つのコーナー。架空のコースを指1本で走る、縦画面の3Dゲームです。

遊ぶ: https://techgymjp.github.io/onecorner/

## いま入っているもの

6つのステージ（ひらく、ヘアピン、高速、S字、下り、奥でせまくなる）。どれもコーナー1つと直線1本で、形は架空。昨日の自分。走った線の図と旗、一言（離した場所が何メートルずれていたか）。1つのステージで、6つの天気を続けて走って合計を出す（車と順番はランダム）。敵の車が1台いて、6戦のうち4勝すると次が開く（突っ込む敵と待つ敵が3戦ずつ。1戦目から6戦目へ少しずつ手ごわくなる）。6つの段と手本。記録はステージ、天気、車の組み合わせごと。曲は `js/sound.js` の中で作る（外の曲は使っていない）。20か国語、結果のシェア。

## 数字を変える

コースと車の数字は、すべて `js/config.js` にあります。走りに関わる数字を変えたら `version` を1つ増やしてください（古い条件の記録と競わないため）。そのあと `node tools/models.mjs` で手本の走り（`js/models.js`）を、続けて `node tools/foes.mjs` で敵の走り（`js/foes.js`）を作り直します。敵の強さは、各ステージの `foe`（手本より何秒遅いか）と `foe.power` で変えます。

| 命令 | 内容 |
|---|---|
| `npm start` | 手元で動かす（http://localhost:8080） |
| `npm test` | 遊びの土台が崩れていないかを見る |
| `node tools/models.mjs` | 144通りの条件で最速の走りを探し、手本を作り直す（約90秒。`hairpin fast` のように書くと、そのステージだけ直す。`try` を付けると6ステージを調べるだけ） |
| `node tools/foes.mjs` | 敵の走りを作り直す（約80秒） |
| `npm run balance` | 突っ込んだ走りと待った走りの差を、細かく測る |
| `node tools/play.mjs <保存先> first` / `ghost` / `rain` / `looks` / `stages` / `full` | 画面を自動で操作して撮る（Playwright が必要） |
| `node tools/pages.mjs <保存先> --ogp` | 20か国語の表示を確かめ、紹介画像を作り直す |
| `npm run build:app` → `node tools/app.mjs <保存先>` | アプリの中身を、ニセモノの広告と戻るボタンで動かして確かめる（約2分） |
| `node tools/app-images.mjs` | アプリのアイコン、起動画面、各言語のアプリ名を作り直す |
| `node tools/listing.mjs` | ストアの文言（20か国語）を `tools/store/` から `docs/store/listings/` に作り直す。文字数も確かめる |
| `node tools/store.mjs` | Google Play に出す画像（20か国語）を `docs/store/play/` に作り直す |
| `python3 tools/assets.py <作業フォルダ>` | 写真素材を取り寄せて作り直す（numpy と Pillow が必要） |

組み立て作業は不要で、`main` に置いたものがそのまま GitHub Pages で動きます。

## Android アプリ

[Capacitor](https://capacitorjs.com/) でゲームのファイルをアプリに入れている。電波がなくても遊べる。構成は techgymjp/jet-fighter の `docs/ANDROID_PORTING.md` と同じ。

- パッケージ名: `jp.techgym.onecorner`
- 縦画面で固定、全画面、画面を消さない
- 戻るボタン: 走っている時と結果では一時停止、遊び方ではタイトルへ、タイトルと合計ではアプリを終える
- 別のアプリに切り替えると、その場で止まる。ブレーキの途中なら、続ける時に指が触れるまで動かない（Web 版も同じ）
- シェアは Android の共有メニュー
- プライバシーポリシー、広告の設定、ビルド番号は「遊び方」のいちばん下
- 広告（`js/ads.js`）。走っている間は出さない
  - 帯: タイトル、遊び方、一時停止、結果、合計の下
  - 全画面: ゲームを始める時、タイトルへ戻る時、一時停止から続ける時に毎回。6戦の途中には出さない
  - リワード: 負けた走りを、同じ天気と同じ敵でやり直す。1回のゲームで2回まで（`config.js` の `redo`）。使った回数は合計とシェアに出る

ビルドは GitHub Actions（`.github/workflows/android.yml`）。

1. `main` に置くと、確認用の APK（テスト広告）が Release `android-latest` に載る
   - リリース画面: https://github.com/techgymjp/onecorner/releases/tag/android-latest （QR コード: `docs/apk-qr.png`）
   - APK: https://github.com/techgymjp/onecorner/releases/latest/download/one-corner.apk
2. Secrets に署名の鍵（`ANDROID_KEYSTORE_BASE64` / `ANDROID_KEYSTORE_PASSWORD` / `ANDROID_KEY_ALIAS` / `ANDROID_KEY_PASSWORD`）があれば、Google Play 用の AAB も作る（Artifact の `one-corner-release-aab`）

AdMob の ID: アプリ ID は `android/app/src/main/res/values/strings.xml` の `admob_app_id`、広告ユニット ID は `js/ads.js` の `UNITS.production`（空の種類は本番では出ない）。

## ライセンス

ゲームの中身の著作権はテックジム株式会社にある。許可なく複製、改変、再配布、公開、販売はできない。受講生の学習目的は除く。くわしくは `LICENSE`。

外部の部品: three.js（MIT）、Shippori Mincho B1、Barlow Condensed（OFL）。空・路面・砂利・芝・木の写真は Poly Haven と ambientCG（CC0、`img/tex/CREDITS.txt`）。車は独自の形です。
