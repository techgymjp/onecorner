# コーナーの神 / One Corner

曲がるのは、たった1つのコーナー。架空のコースを指1本で走る、縦画面の3Dゲームです。

遊ぶ: https://techgymjp.github.io/onecorner/

## いま入っているもの（段階4まで）

コーナー1つ、直線1本、昨日の自分。走った線の図と旗、一言（離した場所が何メートルずれていたか）。1回のゲームで、6つの天気を続けて走って合計を出す（車と順番はランダム）。6つの段と手本の車。昨日の自分は天気と車の組み合わせごと、合計の記録は車ごと。20か国語、結果のシェア。

## 数字を変える

コースと車の数字は、すべて `js/config.js` にあります。走りに関わる数字を変えたら `version` を1つ増やしてください（古い条件の記録と競わないため）。そのあと `node tools/models.mjs` で、手本の走り（`js/models.js`）を作り直します。

| 命令 | 内容 |
|---|---|
| `npm start` | 手元で動かす（http://localhost:8080） |
| `npm test` | 遊びの土台が崩れていないかを見る |
| `node tools/models.mjs` | 24通りの条件で最速の走りを探し、手本を作り直す（約20秒） |
| `npm run balance` | 突っ込んだ走りと待った走りの差を、細かく測る |
| `node tools/play.mjs <保存先> first` / `ghost` / `rain` / `looks` / `full` | 画面を自動で操作して撮る（Playwright が必要） |
| `node tools/pages.mjs <保存先> --ogp` | 20か国語の表示を確かめ、紹介画像を作り直す |
| `python3 tools/assets.py <作業フォルダ>` | 写真素材を取り寄せて作り直す（numpy と Pillow が必要） |

組み立て作業は不要で、`main` に置いたものがそのまま GitHub Pages で動きます。

外部の部品: three.js（MIT）、Shippori Mincho B1、Barlow Condensed（OFL）。空・路面・砂利・芝・木の写真は Poly Haven と ambientCG（CC0、`img/tex/CREDITS.txt`）。車は独自の形です。
