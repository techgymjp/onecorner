// 敵の車。同じ車、同じ動き方で先に走らせた記録をなぞる。近づくと横へよけ、触れると押し合う。画面や音のことは知らない
import { CONFIG } from './config.js';
import { record, ghostAt } from './ghost.js';
import { drive } from './driver.js';
const F = CONFIG.foe, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

// 敵の走りの記録を作る。power: 1がふつう。大きいほど手ごわい（曲がり口から先の時間を少し縮める）
export function makeFoe(track, rule, plan, kind, power = 1) {
  const path = [], r = drive(plan, { track, rule, path, record }); let from = 0; while (path[from + 3] < plan.brakeAt && from + 7 < path.length) from += 4;
  const turn = (from / 4) * CONFIG.step * CONFIG.ghostEvery, head = F.head / rule.c.startSpeed, rate = 1 + ((power - 1) * track.config.foe) / (r.time - turn);
  return { kind, path, brakeAt: plan.brakeAt, turn, head, rate, time: turn - head + (r.time - turn) / rate };
}
const place = (d, t) => { t += d.head; return ghostAt(d, t < d.turn ? t : d.turn + (t - d.turn) * d.rate); };

export function createFoe(d, track) { const f = { d, kind: d.kind, t: 0, lag: 0, side: 0, x: 0, y: 0, a: 0, s: 0, n: 0, v: 0, brake: 0, touch: -9, hits: 0 }; move(f, track, 0); return f; }
// 記録の位置に、車線のずれを足す。入口までは、突っ込む敵は外側、待つ敵は内側。出口の先は左の車線
function move(f, track, dt) {
  const p = place(f.d, f.t - f.lag), q = track.locate(p.x, p.y, p.s), C = track.corner, lane = F.before[f.kind] * (1 - ease((q.s - f.d.brakeAt) / 60)) + F.after * ease((q.s - C.end + 10) / 90);
  const w = track.halfWidth(q.s) - 1.1, n = clamp(q.n + lane + f.side, -w, w), at = track.at(q.s, n), v = dt ? (q.s - f.s) / dt : 0;
  if (dt) { const a = (v - f.v) / dt; f.brake += ((a < -2.5 ? 1 : 0) - f.brake) * Math.min(1, dt * 20); f.v += (v - f.v) * Math.min(1, dt * 25); }
  f.side = clamp(f.side, -w - q.n - lane, w - q.n - lane); f.lean = n - q.n; Object.assign(f, { x: at.x, y: at.y, a: p.a, s: q.s, n });
}
export function stepFoe(f, car, track, dt = CONFIG.step) {
  f.t += dt; const was = f.lean; move(f, track, dt); if (f.t > dt * 2) f.a += clamp((f.lean - was) / dt / Math.max(12, f.v), -0.12, 0.12); // 横へ動く分だけ、向きも変える
  if (car.outcome) return false;
  const ds = f.s - car.s, dn = f.n - car.n, w = track.halfWidth(f.s) - 1.1;
  // 近くにいたら、横へよけて道を空ける。待つ敵は入口で内側、途中は外側、ふくらむ出口では内側。並んでいる間は、その側のまま
  const C = track.corner, gap = F.near + Math.max(0, car.v - f.v) * 0.8, free = (way) => Math.abs(car.n + way * F.room) <= w + 0.6;
  const out = car.s > C.tightEnd - 12; let way = out || (f.kind === 'wait' && car.s < C.start + 15) ? 1 : -1; if (Math.abs(ds) < F.long + 1 && Math.abs(dn) > 1) way = Math.sign(dn); if (!out && !free(way) && free(-way)) way = -way;
  if (out && ds < 0 && ds > -F.long - 3 && Math.abs(dn) < F.room - 0.4) f.lag += dt * clamp((f.v - car.v + 1) / Math.max(12, f.v), 0, 0.3); // ふくらむ出口では、横が空くまで後ろで待つ
  if (Math.abs(ds) < gap && dn * way < F.room) {
    f.side += clamp(car.n + way * F.room - f.n, -F.dodge * dt, F.dodge * dt);
  } else if (Math.abs(ds) > gap) f.side -= clamp(f.side, -F.back * dt, F.back * dt);
  if (out && Math.abs(ds) <= F.long && Math.abs(dn) < F.room - 0.5 && !free(way)) f.lag += dt * 0.22; // 並んだまま道がなくなったら、敵が引く
  // 触れた。どちらが触れても、横へ離れる
  const over = F.wide - Math.abs(dn), hit = Math.abs(ds) < F.long && over > 0, fresh = hit && f.t - f.touch > F.again; if (hit) f.touch = f.t; // 並んでこすれている間は、1回と数える
  if (hit) {
    const way = Math.sign(dn) || 1; f.side += way * dt * 3;
    if (ds < -F.long * 0.6) f.lag += dt * 0.5; // 敵が後ろから触れた時は、敵だけが遅れる
    else if (ds > F.long * 0.6) car.v += (Math.min(car.v, Math.max(3, f.v - 0.3)) - car.v) * Math.min(1, dt * 5); // 自分が後ろから触れた時は、前の車の速さへ近づく
    else {
      const push = Math.min(over, dt * 2.2), edge = track.halfWidth(car.s) - 1, n = clamp(car.n - way * push, Math.min(-edge, car.n), Math.max(edge, car.n)), a = track.at(car.s).a;
      car.x -= Math.sin(a) * (n - car.n); car.y += Math.cos(a) * (n - car.n); car.n = n; car.v = Math.max(3, car.v - F.rub * dt); f.lag += dt * 0.06;
    }
    if (fresh) f.hits++;
  }
  return fresh;
}
// 敵との差（秒）。マイナスなら自分が先にゴールした。砂利で止まった回は null
export const duel = (f, time) => (time ? Math.round((time - (f.d.time + f.lag)) * 1000) / 1000 : null);
