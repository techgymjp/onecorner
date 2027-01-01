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

  // ステージ。書いた所だけが、上の track から変わる。どれも架空の形で、実在のコーナーの長さや角度は使わない
  // calm=手本の車が、まねしても失敗しにくい走りをする。数字は最速より何秒遅くてよいか（他のステージは modelGap）
  // foe=敵の車が、手本より何秒遅いか（小さいほど手ごわい）
  // rev=このステージの形を変えたら増やす。古い形での記録と競わなくなる（クリアは残る）
  // kink=手前の逆向きの曲がり / tightLast=奥の方がきつい / down=下りの高さ（重さで前へ引かれる） / maxBend=いっぱいに切った時の曲がり
  stages: [
    { id: 'open', foe: 1.7 },                                                                 // せまく入って、広く出る
    { id: 'hairpin', foe: 2.3, rev: 2, calm: 0.7, approach: 190, entryEase: 14, entryRadius: 27, entryAngle: 104, openEase: 24, exitRadius: 90, exitAngle: 6, exitEase: 20, straight: 600, halfWidthEntry: 9, halfWidthExit: 10.5, maxBend: 1 / 19 },
    { id: 'fast', foe: 1.15, rev: 2, calm: 0.7, entryEase: 34, entryRadius: 115, entryAngle: 46, openEase: 30, exitRadius: 240, exitAngle: 9, exitEase: 30, straight: 600, halfWidthEntry: 10, halfWidthExit: 11.5 },
    { id: 'ess', foe: 1.6, approach: 130, kinkRadius: 105, kinkAngle: 24, kinkEase: 20, entryEase: 20, entryRadius: 58, entryAngle: 66, openEase: 28, exitRadius: 170, exitAngle: 8, exitEase: 20, straight: 600 },
    { id: 'down', foe: 1.05, approach: 165, entryEase: 26, entryRadius: 74, entryAngle: 62, openEase: 30, exitRadius: 190, exitAngle: 9, exitEase: 20, straight: 600, down: 17 },
    { id: 'closing', foe: 1.3, entryEase: 24, entryRadius: 125, entryAngle: 34, openEase: 30, exitRadius: 50, exitAngle: 46, exitEase: 34, straight: 600, tightLast: true },
  ],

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

  // 条件。書いた所だけが、ふつうの状態から変わる
  weather: {
    day: {},
    cold: { entryGrip: 0.9 },                     // 冷えた路面。入口だけ滑り、出口までに温まる
    rain: { lineGrip: 0.71, outerGrip: 0.84 },    // いつもの線は滑る。外側ほどつかめる
    tail: { wind: 9 },                            // 直線で追い風（m/s）。コーナーでは少し浮く
    head: { wind: -9 },                           // 直線で向かい風
    dusk: {},                                     // 夕日で見えにくいだけ。車の動きは同じ
  },
  windGrip: 0.005,        // 追い風1m/sごとに失う、つかむ力の割合（向かい風なら増える）
  cars: {
    normal: {},
    heavy: { brakeMax: 9.6, enginePush: 4.2, enginePower: 318, steerLag: 0.17, swayRate: 1.05, swayLoss: 0.055 },
    light: { brakeMax: 10.8, enginePush: 4.9, enginePower: 346, drag: 0.00036, steerLag: 0.05, swayRate: 2.3, swayLoss: 0.03 },
    loose: { tail: 0.22, tailPower: 0.06, slideLoss: 0.09 }, // 後ろが滑る。ブレーキを残すほど内へ向き、踏むと流れる
  },

  // 1回のゲーム。6つの天気を続けて走る
  series: { gravel: 40, clear: 4, intro: 2400, pause: 5000 }, // 砂利で止まった回の秒数 / クリアに必要な勝ちの数 / 車の紹介（ミリ秒） / 次の走りへ自動で進むまで（ミリ秒）
  redo: { max: 2, after: 2200, wait: 7000 }, // アプリだけ。負けた走りを広告でやり直せる回数（1回のゲームで） / 案内を出すまで / 出してから次へ進むまで（ミリ秒）

  // 敵の車
  foe: {
    again: 0.5,             // 離れてからこの秒数より早く触れた時は、ぶつかった音と振動を出さない
    head: 9,              // スタートで、自分より何m前にいるか
    before: { dive: -2.6, wait: 2.8 }, after: 4, // 入口までの車線と、出口から先の車線（−が右）
    power: [0.7, 0.8, 0.9, 1, 1.15, 1.3], // 1戦目から6戦目までの手ごわさ。0.7なら、手本との差が3割広がる
    near: 12, room: 2.7, dodge: 7, back: 1.2, // よけ始める前後の距離 / 空ける横の間 / よける速さ / 元の車線へ戻る速さ
    long: 5, wide: 1.85, rub: 3, // 触れたとみなす前後と横の間 / こすった時の減速
  },

  // 段の条件
  rank: { near: 0.15, same: 0.05, times: 10, brakeDip: 0.22 }, // 手本との差 / そろえる幅 / 回数 / ブレーキを緩めて踏み直したとみなす量
  modelGap: 0.25,         // 手本は、機械が見つけた最速よりこれだけ遅い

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
