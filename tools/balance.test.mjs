// npm test : 数字を変えた時に、遊びの土台が崩れていないかを見る
import test from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../js/config.js';
import { engineAccel } from '../js/physics.js';
import { track, drive, search, timeAt } from './driver.mjs';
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
