// 走りの振り返り。今回の走りのまま「離す場所だけ」を変えて計算し直し、何メートル早かったか、遅かったかを出す。
import { CONFIG } from './config.js';
import { stepCar, engineAccel } from './physics.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const OFF = { touching: false, brake: 0, steer: 0 };

// 触れている間の車の状態を残しておく。stepCar の直前に毎回呼ぶ
export const createLog = () => ({ held: [], tick: 0, last: null });
export function watch(log, car, input) {
  if (car.phase === 'gas' || !(input.touching || car.phase === 'brake')) return;
  if (!input.touching) { log.last = { car: { ...car }, input: log.input }; return; } // 離す瞬間
  log.input = { brake: input.brake, steer: input.steer };
  if (log.tick++ % 3 === 0) log.held.push({ ...car });
}

// 直線に出たあとの残り時間（出た時の速さごと）
let rest = null, restFor = '';
function restTime(v, track, rule) {
  const from = track.corner.end + 130;
  if (restFor !== rule.key) {
    const wind = rule.along(track.at(from).a); restFor = rule.key; rest = [];
    for (let k = 10; k <= 90; k++) { let s = from, u = k, t = 0; while (s < track.finish) { u += (engineAccel(u, rule.c) - rule.c.drag * (u - wind) ** 2) * 0.02; s += u * 0.02; t += 0.02; } rest.push(t - (s - track.finish) / u); }
  }
  const f = clamp(v - 10, 0, 79.99), i = Math.floor(f); return rest[i] + (rest[i + 1] - rest[i]) * (f - i);
}
// この状態で離したら、何秒でゴールするか。砂利で止まるなら Infinity
function letGo(from, track) {
  const car = { ...from }, to = track.corner.end + 130;
  for (let i = 0; i < 2400 && car.s < to; i++) { stepCar(car, OFF, track); if (car.stuck) return Infinity; }
  return car.s < to ? Infinity : car.t + restTime(car.v, track, car.rule);
}
// 早く離した時に「もう少し待っていたら」を作る。内側に寄せたまま、力を抜いて待つ
function waitOn(last, track, until) {
  const car = { ...last.car }, out = [], { c, hold } = last.car.rule, grip = c.grip * hold(track.corner.start + 50, 0, last.car.a), safe = Math.sqrt(grip * track.config.entryRadius), b0 = last.input?.brake ?? 0; let t = 0;
  for (let i = 0; i < 900 && car.s < until && !car.stuck; i++) {
    const ts = car.s + Math.max(12, car.v * 0.6), p = track.at(ts, track.halfWidth(ts) - 1.6), dx = p.x - car.x, dy = p.y - car.y;
    const bend = Math.min(2 * Math.sin(wrap(Math.atan2(dy, dx) - car.a)) / Math.hypot(dx, dy), (1.05 * grip) / (car.v * car.v));
    t += CONFIG.step;
    stepCar(car, { touching: true, steer: bend / c.steerCurve, brake: Math.max(b0 * Math.max(0, 1 - t / 0.3), car.s < track.corner.tightEnd - 20 ? clamp((car.v - safe) / 4, 0, 1) : 0) }, track);
    if (i % 3 === 2) out.push({ ...car });
  }
  return out;
}

// 少しずつ計算し、途中で yield する（画面を止めないため）。最後に { kind, meters, push, target } を返す
export function* judge(log, car, track) {
  const C = track.corner, push = car.pushS;
  if (!log.held.length) return { kind: 'noBrake', push: null, target: null };
  const side = car.n > 0 ? 'inside' : 'fast';
  const before = log.held.filter((c) => c.s > C.start - 20 && !c.stuck);
  const after = push === null || !log.last ? [] : waitOn(log.last, track, Math.max(push, C.tightEnd) + 30);
  const line = [...before, ...(log.last ? [log.last.car] : []), ...after].filter((c) => !c.stuck);
  if (!line.length) return { kind: side, push, target: null };
  const near = (s) => line.reduce((a, c) => (Math.abs(c.s - s) < Math.abs(a.s - s) ? c : a));
  let best = { time: Infinity, s: 0 };
  const seen = new Set(), pass = function* (from, to, step) {
    for (let s = from; s <= to; s += step) { const c = near(s); if (seen.has(c)) continue; seen.add(c); const time = letGo(c, track); if (time < best.time) best = { time, s: c.s }; yield; }
  };
  yield* pass(line[0].s, line[line.length - 1].s, 4);
  if (best.time < Infinity) yield* pass(best.s - 3, best.s + 3, 1);
  if (best.time === Infinity) return { kind: side, push, target: null };
  if (push === null) return { kind: 'late', meters: Math.max(1, Math.round(car.s - best.s)), push: null, target: best.s }; // 離さないまま外へ出た
  const own = letGo(log.last.car, track), gap = Math.round(push - best.s);
  // 0.02秒も変わらないなら、もう直す所はない
  if (Math.abs(gap) < 1 || own - best.time < 0.02) return { kind: 'perfect', meters: 0, push, target: best.s };
  return { kind: gap < 0 ? 'early' : 'late', meters: Math.abs(gap), push, target: best.s };
}
export const judgeNow = (...a) => { const g = judge(...a); for (;;) { const r = g.next(); if (r.done) return r.value; } };

// 記録から、踏み始めた場所を探す（古い記録には入っていないので、いちばん遅い所で代える）
export function pushOf(best, track) {
  if (best.push) return best.push;
  const p = best.path; let low = 9, at = track.corner.tightEnd;
  for (let i = 7; i < p.length; i += 4) { const d = p[i] - p[i - 4]; if (p[i] > track.corner.start && p[i] < track.corner.end && d < low) { low = d; at = p[i]; } }
  return at;
}
