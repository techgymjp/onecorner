// 調整する数字は、すべてこのファイルに置く。
// 長さ=m、時間=秒、速さ=m/s、加速度=m/s²、角度=度（kmh() は時速→秒速）
const kmh = (v) => v / 3.6;

export const CONFIG = {
  // 走りに関わる数字を変えたら 1 増やす。古い条件で出した「昨日の自分」は使われなくなる。
  version: 1,

  track: {
    approach: 145,        // スタートからコーナー入口まで
    entryEase: 24,        // 直線 → 半径60 のつなぎ
    entryRadius: 60,
    entryAngle: 70,
    openEase: 30,         // 半径60 → 半径200 のつなぎ（ここで出口が開く）
    exitRadius: 200,
    exitAngle: 11,
    exitEase: 20,         // 半径200 → 直線 のつなぎ
    straight: 800,        // 出口からゴールまで
    runoff: 900,          // ゴール後に流す道
    halfWidthEntry: 6,    // 道幅の半分。入口はせまい
    halfWidthExit: 7.5,   // 出口は広い
    kerb: 1.0,            // 縁石の幅
    gravelEdge: 2.2,      // 縁石の外、まだ戻れる砂利の幅。これを越えると止まる
  },

  car: {
    startSpeed: kmh(172),
    grip: 10.85,          // タイヤのつかむ力の上限。半径60で約92km/h、200で約168km/h
    slideLoss: 0.03,      // 上限を超えて滑った時に失う割合
    scrub: 0.6,           // 曲がり切れず前が逃げている時の減速
    brakeMin: 0.04,       // 触れただけのブレーキ（1が最大）
    brakeMax: 10.6,
    enginePush: 4.6,      // 低い速さでの加速
    enginePower: 340,     // 高い速さでの加速（÷速さ）
    drag: 0.00032,        // 空気の抵抗（×速さ²）
    throttleRise: 0.22,   // 離してから全開になるまで
    steerCurve: 1 / 36,   // 左右いっぱいの時の曲がり（1/半径）
    steerLag: 0.09,
    steerAssist: 0.35,    // 道の向きへ、車の向きをそっとそろえる強さ。0で補助なし
    swayRate: 1.5,        // 前後の揺れ（回/秒）
    swayDamp: 0.42,
    swayLoss: 0.035,      // 揺れている間に失う、つかむ力
    gravelDrag: 7,        // 砂利に少し出た時
    gravelStop: 21,       // 砂利に深く入った時
  },

  // 離したあと、出口の外側へ車を運ぶ自動のハンドル
  exitLine: {
    lookTime: 0.95, lookMin: 24, lookMax: 70,
    margin: 1.5,          // 出口で、外側の端から空ける距離
    straightOffset: -2.2, // 直線で走る位置（−が右）
  },

  touch: {
    brakeRange: 150,      // 下へこれだけ引くと最大ブレーキ（画面上のpx）
    steerRange: 110,      // 横へこれだけ動かすと、いっぱいに曲がる
    minRange: 56,         // 画面の端で触れた時も、これだけの動きは残す
  },

  step: 1 / 120,
  ghostEvery: 4,          // 何計算ごとに「昨日の自分」を記録するか
};
