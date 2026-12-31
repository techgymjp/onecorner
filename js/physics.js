// 車の動き。画面や音のことは知らない。同じ操作なら、必ず同じ結果になる。
import { CONFIG } from './config.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function createCar(track, c = CONFIG.car) {
  const p = track.at(0, 0);
  return {
    phase: 'approach',   // approach（全開で来る）→ brake（触れている）→ gas（離した。戻れない）
    outcome: null,       // finish | gravel
    x: p.x, y: p.y, a: p.a, v: c.startSpeed,
    s: 0, n: 0, t: 0, finishTime: 0, pushS: null,
    brake: 0, steer: 0, throttle: 1,
    sway: 0.2, swayV: 0, slide: 0, along: 0, across: 0, off: 0, stuck: false,
  };
}

export const engineAccel = (v, c = CONFIG.car) => Math.min(c.enginePush, c.enginePower / v);

// input: { touching, brake:0..1, steer:-1..1（＋が左） }
export function stepCar(car, input, track, dt = CONFIG.step, c = CONFIG.car, line = CONFIG.exitLine) {
  if (car.outcome === 'gravel') return car;

  if (car.phase === 'approach' && input.touching) car.phase = 'brake';
  else if (car.phase === 'brake' && !input.touching) { car.phase = 'gas'; car.pushS = car.s; car.throttle = 0; }

  const braking = car.phase === 'brake';
  car.brake = braking ? c.brakeMin + (1 - c.brakeMin) * clamp(input.brake, 0, 1) : 0;
  car.throttle = braking ? 0 : Math.min(1, car.throttle + dt / c.throttleRise);

  // ハンドル → 曲がり（1/半径）
  const road = track.at(car.s);
  const lean = wrap(car.a - road.a);
  let bend;
  if (braking) {
    car.steer += (clamp(input.steer, -1, 1) - car.steer) * Math.min(1, dt / c.steerLag);
    bend = car.steer * c.steerCurve - (c.steerAssist * lean) / car.v;
  } else if (car.phase === 'gas') {
    const look = clamp(car.v * line.lookTime, line.lookMin, line.lookMax);
    const ts = car.s + look;
    const settle = clamp((ts - track.corner.end - 60) / 160, 0, 1);
    const edge = -(track.halfWidth(ts) - line.margin);
    const to = track.at(ts, edge + (line.straightOffset - edge) * settle);
    const dx = to.x - car.x, dy = to.y - car.y;
    bend = 2 * Math.sin(wrap(Math.atan2(dy, dx) - car.a)) / Math.hypot(dx, dy);
    car.steer = bend / c.steerCurve;
  } else {
    bend = 0;
  }

  // 前後の揺れ。ブレーキを急に変えると大きくなる
  const w = 2 * Math.PI * c.swayRate;
  const rest = braking ? -car.brake : 0.3 * car.throttle;
  car.swayV += ((rest - car.sway) * w * w - 2 * c.swayDamp * w * car.swayV) * dt;
  car.sway += car.swayV * dt;
  const grip = c.grip * (1 - Math.min(0.2, c.swayLoss * Math.abs(car.swayV)));

  // つかむ力を、前後と左右で分け合う
  const pull = braking ? -car.brake * c.brakeMax : car.throttle * engineAccel(car.v, c);
  const side = clamp(car.v * car.v * bend, -1.5 * grip, 1.5 * grip);
  const want = Math.hypot(pull, side);
  let share = 1;
  car.slide = 0;
  if (want > grip) {
    car.slide = Math.min(1, want / grip - 1);
    share = grip * (1 - c.slideLoss * Math.min(1, car.slide * 4)) / want;
  }
  car.along = pull * share - c.drag * car.v * car.v - c.scrub * car.slide * Math.min(1, Math.abs(side) / grip);
  car.across = side * share;

  // コースの外
  const half = track.halfWidth(car.s) + track.config.kerb;
  car.off = Math.max(0, Math.abs(car.n) - half);
  if (car.off > track.config.gravelEdge) car.stuck = true;
  if (car.stuck) { car.along = -c.gravelStop; car.across *= 0.2; }
  else if (car.off > 0) car.along -= c.gravelDrag * Math.min(1, 0.35 + car.off / track.config.gravelEdge);

  const v0 = car.v, s0 = car.s;
  car.v = Math.max(car.stuck ? 0 : 3, car.v + car.along * dt);
  const mean = (v0 + car.v) / 2;
  const turn = (car.across / Math.max(8, mean)) * dt;
  car.x += Math.cos(car.a + turn / 2) * mean * dt;
  car.y += Math.sin(car.a + turn / 2) * mean * dt;
  car.a += turn;
  const p = track.locate(car.x, car.y, car.s + mean * dt);
  car.s = p.s; car.n = p.n;

  if (!car.outcome && car.s >= track.finish) {
    car.outcome = 'finish';
    car.finishTime = car.t + dt * (track.finish - s0) / (car.s - s0);
  }
  car.t += dt;
  if (car.stuck && car.v <= 0) car.outcome = 'gravel';
  return car;
}
