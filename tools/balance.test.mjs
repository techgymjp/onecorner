// npm test : 数字を変えた時に、遊びの土台が崩れていないかを見る
import test from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../js/config.js';
import { engineAccel } from '../js/physics.js';
import { buildTrack } from '../js/track.js';
import { track, drive, search, timeAt } from './driver.mjs';
import { makeRule, createCar, stepCar } from '../js/physics.js';
import { MODELS, MODEL_VERSION } from '../js/models.js';
import { climb, inARow, makeSeries, totalOf, isClear, isOpen } from '../js/progress.js';
import { FOES } from '../js/foes.js';
import { makeFoe, createFoe, stepFoe, duel } from '../js/foe.js';
import { createLog, watch, judgeNow } from '../js/review.js';
const C = track.corner, best = [1, 2, 3].map((seed) => search({}, undefined, { seed, rounds: 1200 })).sort((a, b) => a.time - b.time)[0];

test('限界の速さが目安どおり（約92 / 約167km/h）', () => {
  assert.ok(Math.abs(Math.sqrt(CONFIG.car.grip * 60) * 3.6 - 92) < 1.5); assert.ok(Math.abs(Math.sqrt(CONFIG.car.grip * 200) * 3.6 - 167) < 2);
});
test('出口の時速10kmの差が、直線で約0.3秒', () => {
  const run = (v) => { let s = 0, t = 0; while (s < CONFIG.track.straight) { v += (engineAccel(v) - CONFIG.car.drag * v * v) / 1000; s += v / 1000; t += 0.001; } return t; };
  assert.ok(Math.abs(run(150 / 3.6) - run(160 / 3.6) - 0.3) < 0.05);
});
test('入口で0.1秒前に出ても、ゴールでは負ける', () => {
  const lead = (r, s) => timeAt(best.log, s) - timeAt(r.log, s), from = { ...best.plan, push: best.plan.push + 20 };
  while (lead(drive(from), C.start + 45) < 0.1) from.brakeAt += 0.5;
  const r = search({}, (q) => q.car.outcome === 'finish' && lead(q, C.start + 45) >= 0.1, { from, rounds: 1000 });
  assert.equal(r.car.outcome, 'finish'); assert.ok(r.time > best.time + 0.03, `${r.time - best.time}`); assert.ok(r.time < best.time + 0.5);
});
test('早すぎれば砂利、遅すぎれば直線で伸びない', () => {
  assert.equal(drive({ ...best.plan, push: best.plan.push - 20 }).car.outcome, 'gravel');
  assert.ok(drive({ ...best.plan, push: best.plan.push + 10 }).time > best.time + 0.2);
});
test('触れなければ砂利で止まる。同じ操作は同じ結果', () => {
  assert.equal(drive({ ...best.plan, brakeAt: 1e9 }).car.outcome, 'gravel');
  assert.equal(drive(best.plan).time, drive(best.plan).time);
});

// 一言
const say = (plan) => { const notes = createLog(), r = drive(plan, { watch, notes }); return { r, v: judgeNow(notes, r.car, track) }; };
test('一言: 早い、遅い、ぴったり、踏まなかったを見分ける', () => {
  assert.equal(say({ ...best.plan, letGo: best.plan.push - 6 }).v.kind, 'early'); assert.equal(say({ ...best.plan, letGo: best.plan.push + 10 }).v.kind, 'late');
  assert.equal(say(best.plan).v.kind, 'perfect'); assert.equal(say({ ...best.plan, brakeAt: 1e9 }).v.kind, 'noBrake');
});
test('一言どおりに離す場所を直すと、必ず速くなる', () => {
  for (const b of [0, -4, -8]) for (const d of [-9, -5, 4, 9, 18]) {
    const plan = { ...best.plan, brakeAt: best.plan.brakeAt + b, letGo: best.plan.push + d }, { r, v } = say(plan); if (!v.meters) continue;
    assert.ok(drive({ ...plan, letGo: v.target }).time < r.time, `${b} ${d} ${JSON.stringify(v)}`);
  }
});

// 条件と手本
const roads = CONFIG.stages.map(buildTrack), every = roads.flatMap((r) => Object.keys(CONFIG.weather).flatMap((w) => Object.keys(CONFIG.cars).map((c) => [r, w, c])));
test('手本は、どのステージと天気と車でも砂利に出ず、ブレーキ1回で完走する', () => {
  assert.equal(MODEL_VERSION, CONFIG.version); assert.equal(Object.keys(MODELS).length, every.length);
  for (const [road, w, c] of every) { const rule = makeRule(road, w, c), r = drive(MODELS[rule.key], { track: road, rule }); assert.equal(r.car.outcome, 'finish', rule.key); assert.ok(!r.car.again && !r.car.strayed, rule.key); }
});
test('条件で、走りが変わる', () => {
  const t = (w, c) => drive(MODELS[`${w}-${c}`], { rule: makeRule(track, w, c) }).time;
  assert.ok(t('rain', 'normal') > t('day', 'normal') + 0.5); assert.ok(t('cold', 'normal') > t('day', 'normal')); assert.ok(t('tail', 'normal') < t('day', 'normal')); assert.ok(t('head', 'normal') > t('day', 'normal'));
  const r = drive(MODELS['day-normal'], { rule: makeRule(track, 'rain') }); assert.ok(r.time > t('rain', 'normal'), '晴れの走りのままでは、雨で勝てない');
});
test('ブレーキの踏み直しを見分ける', () => {
  const go = (pump) => { const r = makeRule(track), car = createCar(track, r); for (let i = 0; i < 400; i++) stepCar(car, { touching: true, brake: pump && i > 120 && i < 170 ? 0.1 : 0.7, steer: 0 }, track); return car.again; };
  assert.equal(go(false), false); assert.equal(go(true), true);
});

// 段
test('段: 条件を順に満たすと上がり、砂利では上がらない', () => {
  const none = { rank: 0, run: [] }, M = 22;
  assert.equal(climb(none, { time: 0 }, M).rank, 0); assert.equal(climb(none, { time: 25, again: true }, M).rank, 1); assert.equal(climb(none, { time: 25, strayed: true }, M).rank, 2);
  assert.equal(climb(none, { time: 25 }, M).rank, 3); assert.equal(climb(none, { time: 22.15 }, M).rank, 4); assert.equal(climb(none, { time: 21.9 }, M).rank, 5);
});
test('段: 神は、続けて10回そろえた時だけ。1回でも外すと数え直し', () => {
  let r = { rank: 5, run: [] }; for (let i = 0; i < 9; i++) r = climb(r, { time: 22 + (i % 2) * 0.05 }, 22); assert.equal(r.rank, 5);
  assert.equal(climb(r, { time: 22.02 }, 22).rank, 6); assert.equal(climb(r, { time: 0 }, 22).run.length, 0);
  assert.equal(climb(r, { time: 22.1 }, 22).rank, 5); assert.equal(inARow([22, 22.01, 22.1, 22.12]), 2);
});
test('段: 天気が替わっても、手本との差がそろっていれば数える', () => {
  let r = { rank: 5, run: [] }; for (let i = 0; i < 10; i++) { const m = 22 + (i % 6) * 0.4; r = climb(r, { time: m + 0.1 }, m); } assert.equal(r.rank, 6);
});
test('1回のゲーム: 6つの天気を1度ずつ。車と順番は毎回変わる', () => {
  const cars = new Set(), orders = new Set();
  for (let i = 0; i < 200; i++) { const s = makeSeries(); assert.deepEqual([...s.order].sort(), Object.keys(CONFIG.weather).sort()); cars.add(s.car); orders.add(s.order.join()); }
  assert.equal(cars.size, 4); assert.ok(orders.size > 50); assert.equal(totalOf([22.1, 0, 23.2]), 85.3);
});

// ステージ
for (const road of roads.slice(1)) test(`ステージ ${road.id}: 触れなければ砂利。早すぎても砂利。一言どおりに直すと速くなる`, () => {
  const rule = makeRule(road), m = MODELS[rule.key], go = (p, o) => drive(p, { track: road, rule, ...o }), base = { ...m, letGo: undefined };
  assert.equal(go({ ...m, brakeAt: 1e9 }).car.outcome, 'gravel'); const soon = go({ ...base, letGo: m.push - 20 }); assert.ok(soon.car.outcome === 'gravel' || (soon.car.strayed && soon.time > go(m).time)); assert.equal(go({ ...base, letGo: m.push - 30 }).car.outcome, 'gravel'); // 20m早いと砂利か、はみ出して遅い。30m早いと砂利
  let told = 0; for (const d of [-8, -4, 8, 14, 22]) { const notes = createLog(), p = { ...base, letGo: m.push + d }, r = go(p, { watch, notes }), v = judgeNow(notes, r.car, road); if (!v.meters) continue; told++; assert.ok(go({ ...p, letGo: v.target }).time < r.time, `${d} ${JSON.stringify(v)}`); }
  assert.ok(told >= 3, `一言 ${told}回`);
});
test('ステージ: 道が自分と重ならない', () => {
  for (const r of roads) for (let a = 0; a < r.finish; a += 8) for (let b = a + 90; b < r.finish; b += 8) { const p = r.at(a), q = r.at(b); assert.ok(Math.hypot(p.x - q.x, p.y - q.y) > 30, `${r.id} ${a} ${b}`); }
});
test('ステージ: 1つ前をクリアすると開く。6戦のうち4勝でクリア', () => {
  assert.ok(isOpen(0, [])); assert.ok(!isOpen(1, [])); assert.ok(isOpen(1, ['open'])); assert.ok(!isOpen(2, ['open']));
  assert.ok(isClear([true, false, true, true, false, true])); assert.ok(!isClear([true, false, true, false, false, true])); assert.ok(!isClear([]));
});

// 敵の車
test('敵: 全条件で砂利に出ずに走る。突っ込む敵は入口で前、待つ敵は出口が速い', () => {
  assert.equal(Object.keys(FOES).length, every.length);
  for (const [road, w, c] of every) {
    if (w === 'dusk') continue; const rule = makeRule(road, w, c), [a, b] = ['dive', 'wait'].map((k) => drive(FOES[rule.key][k], { track: road, rule })), goal = drive(MODELS[rule.key], { track: road, rule }).time + road.config.foe, D = road.corner;
    for (const r of [a, b]) { assert.equal(r.car.outcome, 'finish', rule.key); assert.ok(!r.car.strayed, rule.key); assert.ok(Math.abs(r.time - goal) < 0.25, `${rule.key} ${r.time - goal}`); }
    assert.ok(timeAt(a.log, D.start + 15) < timeAt(b.log, D.start + 15), rule.key + ' 入口'); assert.ok(a.log.find((l) => l.s >= D.end).v < b.log.find((l) => l.s >= D.end).v, rule.key + ' 出口');
  }
});
// 人の手のぶれを入れて、敵と走る
function races(road, kind, power) {
  let seed = 5; const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; }, sum = { n: 0, win: 0, alone: 0, done: 0, cost: [] };
  for (const w of ['day', 'rain']) for (const c of Object.keys(CONFIG.cars)) {
    const rule = makeRule(road, w, c), m = MODELS[rule.key], d = makeFoe(road, rule, FOES[rule.key][kind], kind, power), floor = Math.min(...drive(m, { track: road, rule }).log.map((l) => l.v)) * 0.96;
    for (let i = 0; i < 6; i++) {
      const keep = seed, plan = { ...m, letGo: undefined, brakeAt: m.brakeAt - 8 + (rand() - 0.5) * 16, push: m.push + 8 + (rand() - 0.5) * 20 }, from = seed, o = { track: road, rule, noise: 0.08, rand, delay: 0.1, floor }, a = drive(plan, o); seed = from;
      const foe = createFoe(d, road), b = drive(plan, { ...o, after: (car) => stepFoe(foe, car, road) }), ok = b.car.outcome === 'finish'; sum.n++; sum.alone += a.car.outcome === 'finish'; sum.done += ok; if (ok && duel(foe, b.time) < 0) sum.win++; if (ok && a.car.outcome === 'finish') sum.cost.push(b.time - a.time); assert.ok(keep !== seed);
    }
  }
  return sum;
}
for (const road of roads) test(`敵: ${road.id} で、1戦目は勝ちやすく6戦目は手ごわい。敵のせいで砂利に落ちない`, () => {
  for (const kind of ['dive', 'wait']) {
    const P = CONFIG.foe.power, easy = races(road, kind, P[0]), hard = races(road, kind, P[5]), cost = [...easy.cost, ...hard.cost].sort((a, b) => a - b);
    assert.ok(easy.win / easy.n > 0.5, `${kind} 1戦目 ${easy.win}/${easy.n}`); assert.ok(hard.win < easy.win && hard.win > 0, `${kind} 6戦目 ${hard.win}/${hard.n}`);
    assert.ok(easy.done >= easy.alone - 4, `${kind} 完走 ${easy.done} ${easy.alone}`); assert.ok(cost[cost.length >> 1] < 0.12, `${kind} 遅れ ${cost[cost.length >> 1]}`);
  }
});
test('敵: 並んで何度も触れても、ぶつかった音は続けて鳴らない', () => {
  const road = roads[2], rule = makeRule(road, 'head', 'normal'), foe = createFoe(makeFoe(road, rule, FOES[rule.key].wait, 'wait', 1), road), rings = []; let raw = 0, was = false;
  drive(MODELS[rule.key], { track: road, rule, after: (car) => { const lean = foe.t % 0.1 < 0.05 ? 1.5 : 3; car.n = foe.n + lean; car.s = foe.s; const on = lean < CONFIG.foe.wide; raw += on && !was; was = on; if (stepFoe(foe, car, road)) rings.push(foe.t); } });
  assert.ok(raw > 20, `触れた回数 ${raw}`); for (let i = 1; i < rings.length; i++) assert.ok(rings[i] - rings[i - 1] > 0.5); assert.ok(rings.length >= 1 && rings.length < 4, `鳴った回数 ${rings.length}`);
});
