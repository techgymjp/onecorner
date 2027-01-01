// 数字の釣り合いを確かめるための、機械の運転手
import { CONFIG } from '../js/config.js';
import { buildTrack } from '../js/track.js';
import { createCar, stepCar } from '../js/physics.js';

const lerp = (a, b, t) => a + (b - a) * Math.min(1, Math.max(0, t));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const track = buildTrack();
const C = track.corner;

// 走り方: brakeAt 触れる場所 / hard 強さ / easeAt 戻し始め / trail 残す強さ / apex 内側に寄る場所 / push 離す場所
// noise: 人の手のぶれと反応の遅れ
export function drive(plan, { noise = 0, rand = Math.random, delay = 0, path, record, watch, notes } = {}) {
  const car = createCar(track), log = [];
  let wob = 0; const queue = [];
  for (let i = 0; i < 60 * 120 && car.outcome === null; i++) {
    const { s } = car; if (path && i % CONFIG.ghostEvery === 0) record(path, car);
    let input = { touching: s >= plan.brakeAt && s < (plan.letGo ?? plan.push), brake: 0, steer: 0 };
    if (input.touching) {
      input.brake = lerp(plan.hard, plan.trail, (s - plan.easeAt) / Math.max(5, plan.push - 8 - plan.easeAt));
      const look = Math.max(12, car.v * 0.6), ts = s + look;
      const w = track.halfWidth(ts), inside = w - 1.2;
      const n = ts < plan.apex
        ? lerp(-plan.wide * inside, inside, (ts - (C.start - 25)) / (plan.apex - (C.start - 25)))
        : inside;
      const to = track.at(ts, n), dx = to.x - car.x, dy = to.y - car.y;
      const bend = 2 * Math.sin(wrap(Math.atan2(dy, dx) - car.a)) / Math.hypot(dx, dy);
      // 滑らせすぎないところで手を止める
      const most = 1.05 * CONFIG.car.grip / (car.v * car.v);
      input.steer = Math.min(bend, most) / CONFIG.car.steerCurve;
      if (noise) {
        wob += (-wob * 3) / 120 + (rand() * 2 - 1) * noise * 0.35;
        input.steer += wob; input.brake += wob * 0.5;
      }
    }
    queue.push(input); if (queue.length > delay * 120 + 1) queue.shift();
    const v = queue[0]; v.touching = input.touching;
    if (watch) watch(notes, car, v);
    stepCar(car, v, track);
    if (i % 4 === 0) log.push({ t: car.t, s: car.s, n: car.n, v: car.v });
  }
  return { car, log, time: car.outcome === 'finish' ? car.finishTime : 99 + (track.finish - car.s) / 1000 };
}

export const timeAt = (log, s) => {
  const i = log.findIndex((p) => p.s >= s); if (i < 1) return NaN;
  const a = log[i - 1], b = log[i]; return a.t + (b.t - a.t) * (s - a.s) / (b.s - a.s);
};
export const speedAt = (log, s) => log.find((p) => p.s >= s)?.v ?? NaN;

export function rng(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; }; }

export const START = { brakeAt: C.start - 84, hard: 0.85, easeAt: C.start - 25, trail: 0, apex: C.tightEnd - 45, push: C.tightEnd + 4, wide: 0.7 };
const SPAN = { brakeAt: 25, hard: 0.25, easeAt: 25, trail: 0.15, apex: 25, push: 25, wide: 0.5 };
// ok(result): 条件を満たす走りだけを比べる
export function search(fixed = {}, ok = () => true, { seed = 7, rounds = 2600, from = START } = {}) {
  const rand = rng(seed); let best = { ...from, ...fixed }, r = drive(best), score = ok(r) ? r.time : 999;
  for (let i = 0; i < rounds; i++) {
    const k = 0.012 + (1 - i / rounds) ** 2, plan = { ...best };
    for (const key in SPAN) if (!(key in fixed) && rand() < 0.5) plan[key] += (rand() * 2 - 1) * SPAN[key] * k;
    plan.hard = Math.min(1, Math.max(0.05, plan.hard)); plan.trail = Math.min(1, Math.max(0, plan.trail)); plan.wide = Math.min(1, Math.max(-1, plan.wide));
    const q = drive(plan); if (!ok(q)) continue;
    if (q.time < score) { score = q.time; best = plan; r = q; }
  }
  return { plan: best, time: score, ...r };
}
