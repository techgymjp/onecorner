# Google Play ストア掲載情報（下書き）

Play Console の「ストアの掲載情報」に貼り付ける。既定の言語を日本語にし、「翻訳を管理」から英語（en-US）を足す。画像は `node tools/store.mjs` で作り直せる。

| 用途 | ファイル | サイズ |
| --- | --- | --- |
| アプリのアイコン | `icon-512.png` | 512 × 512 |
| フィーチャーグラフィック | `feature-graphic.png`（英語は `feature-graphic-en.png`） | 1024 × 500 |
| スクリーンショット（日本語） | `ja-1-title.png` 〜 `ja-5-stages.png` | 1080 × 1920 |
| スクリーンショット（英語） | `en-1-title.png` 〜 `en-5-stages.png` | 1080 × 1920 |

## 日本語

**アプリ名**（30 文字以内）

```
コーナーの神
```

**簡単な説明**（80 文字以内）

```
曲がるのは、たった1つのコーナー。突っ込むか、待つか。指1本で遊ぶ3Dレースゲーム。
```

**詳しい説明**

```
曲がるのは、たった1つのコーナー。

触れるとブレーキ。左右に動かすと曲がる。離すとアクセル全開。
離せるのは1回だけ。いつ離すかで、すべてが決まります。

早く離すと、外へふくらんで砂利へ。遅いと、直線で伸びない。
突っ込んで前に出るか、待って出口で抜くか。1回のレースは30秒ほどです。

■ 6つのコーナー
ひらくコーナー、ヘアピン、高速コーナー、S字、下りコーナー、奥でせまくなるコーナー。コースはすべて架空です。

■ 6つの天気を続けて走る
昼、冷えた朝、雨、追い風、向かい風、夕方。車と順番は毎回変わります。

■ 敵の車は1台
入口で突っ込む敵と、出口で速い敵。6戦のうち4勝すると、次のステージが開きます。

■ 走りが目に見える
走った線を上から見た図で確かめられます。離した場所が何メートルずれていたかも分かります。昨日の自分との差も出ます。

■ そのほか
・指1本、縦画面で遊べる
・走っている間は広告を出さない
・電波がなくても遊べる（広告とシェアは通信が必要）
・20か国語に対応
・合計タイムを友だちにシェア
```

## English

**App name** (max 30 characters)

```
One Corner
```

**Short description** (max 80 characters)

```
One corner. One finger. Brake late or wait, then beat your rival to the line.
```

**Full description**

```
There is only one corner to take.

Touch to brake. Slide to steer. Let go for full throttle.
You can let go only once, and that moment decides everything.

Let go too early and you run wide into the gravel. Too late and you are slow on the straight. Dive in ahead, or wait and pass on the way out? One race takes about 30 seconds.

SIX CORNERS
An opening corner, a hairpin, a fast corner, an S-bend, a downhill corner and a tightening corner. Every track is fictional.

SIX KINDS OF WEATHER IN A ROW
Midday, cold morning, rain, tailwind, headwind and evening. The car and the order change every time.

ONE RIVAL CAR
Some rivals brake late into the corner, others come out fast. Win 4 of the 6 races to open the next stage.

SEE YOUR LINE
A map shows the line you drove and how many meters off your release point was. You also race against your own best run.

MORE
- One finger, portrait screen
- No ads while you are driving
- Playable offline (ads and sharing need a connection)
- 20 languages
- Share your total time with friends
```

## アプリのコンテンツ（申告）

- プライバシーポリシー: https://techgym.jp/privacy-policy/
- アクセス権: 制限なし ／ 広告: 含む ／ ターゲット: 13 歳以上
- 広告 ID: 使用する（広告またはマーケティング、アナリティクス）
- データセーフティ: アプリ自体は個人情報を集めない。AdMob が広告 ID とアプリの操作を、広告とアナリティクスのために収集、共有する。通信は暗号化
