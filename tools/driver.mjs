// 走りを探す道具
import { track, drive } from '../js/driver.js';
export { track, drive };
export const timeAt = (log, s) => {
  const i = log.findIndex((p) => p.s >= s); if (i < 1) return NaN;
  const a = log[i - 1], b = log[i]; return a.t + (b.t - a.t) * (s - a.s) / (b.s - a.s);
};
export const speedAt = (log, s) => log.find((p) => p.s >= s)?.v ?? NaN;

export function rng(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; }; }

export const startOf = ({ corner: C }) => ({ brakeAt: C.enter - 84, hard: 0.85, easeAt: C.start - 25, trail: 0, apex: C.tightEnd - 45, push: C.tightEnd + 4, wide: 0.7 });
export const START = startOf(track);
const SPAN = { brakeAt: 25, hard: 0.25, easeAt: 25, trail: 0.15, apex: 25, push: 25, wide: 0.5 };
// ok(result): 条件を満たす走りだけを比べる
export function search(fixed = {}, ok = () => true, { seed = 7, rounds = 2600, track: road = track, from = startOf(road), rule } = {}) {
  const rand = rng(seed); let best = { ...from, ...fixed }, r = drive(best, { rule, track: road }), score = ok(r) ? r.time : 999;
  for (let i = 0; i < rounds; i++) {
    const k = 0.012 + (1 - i / rounds) ** 2, plan = { ...best };
    for (const key in SPAN) if (!(key in fixed) && rand() < 0.5) plan[key] += (rand() * 2 - 1) * SPAN[key] * k;
    plan.hard = Math.min(1, Math.max(0.05, plan.hard)); plan.trail = Math.min(1, Math.max(0, plan.trail)); plan.wide = Math.min(1, Math.max(-1, plan.wide));
    const q = drive(plan, { rule, track: road }); if (!ok(q)) continue;
    if (q.time < score) { score = q.time; best = plan; r = q; }
  }
  return { plan: best, time: score, ...r };
}
