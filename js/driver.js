// 機械の運転手。手本の車を走らせる。釣り合いを確かめる道具（tools）からも使う
import { CONFIG } from './config.js';
import { buildTrack } from './track.js';
import { createCar, stepCar, makeRule } from './physics.js';

const lerp = (a, b, t) => a + (b - a) * Math.min(1, Math.max(0, t));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const track = buildTrack();

// 走り方: brakeAt 触れる場所 / hard 強さ / easeAt 戻し始め / trail 残す強さ / apex 内側に寄る場所 / push 離す場所
// noise: 人の手のぶれと反応の遅れ / floor: これより遅くなったらブレーキをゆるめる
export function drive(plan, { noise = 0, rand = Math.random, delay = 0, floor = 0, path, record, watch, notes, after, track: road = track, rule = makeRule(road) } = {}) {
  const C = road.corner;
  const c = rule.c, grip = c.grip * rule.hold(C.start + 50, 0, 2.5), car = createCar(road, rule), log = [];
  let wob = 0; const queue = [];
  for (let i = 0; i < 60 * 120 && car.outcome === null; i++) {
    const { s } = car; if (path && i % CONFIG.ghostEvery === 0) record(path, car);
    let input = { touching: s >= plan.brakeAt && s < (plan.letGo ?? plan.push), brake: 0, steer: 0 };
    if (input.touching) {
      input.brake = lerp(plan.hard, plan.trail, (s - plan.easeAt) / Math.max(5, plan.push - 8 - plan.easeAt));
      const look = Math.max(12, car.v * 0.6), ts = s + look;
      const w = road.halfWidth(ts), inside = w - 1.2;
      const n = ts < plan.apex
        ? lerp(-plan.wide * inside, inside, (ts - (C.start - 25)) / (plan.apex - (C.start - 25)))
        : inside;
      const to = road.at(ts, n), dx = to.x - car.x, dy = to.y - car.y;
      const bend = 2 * Math.sin(wrap(Math.atan2(dy, dx) - car.a)) / Math.hypot(dx, dy);
      // 滑らせすぎないところで手を止める
      const most = 1.05 * grip / (car.v * car.v);
      input.steer = Math.min(bend, most) / c.steerCurve;
      if (car.v < floor) input.brake = 0;
      if (noise) {
        wob += (-wob * 3) / 120 + (rand() * 2 - 1) * noise * 0.35;
        input.steer += wob; input.brake += wob * 0.5;
      }
    }
    queue.push(input); if (queue.length > delay * 120 + 1) queue.shift();
    const v = queue[0]; v.touching = input.touching;
    if (watch) watch(notes, car, v);
    stepCar(car, v, road); after?.(car);
    if (i % 4 === 0) log.push({ t: car.t, s: car.s, n: car.n, v: car.v });
  }
  return { car, log, time: car.outcome === 'finish' ? car.finishTime : 99 + (road.finish - car.s) / 1000 };
}

