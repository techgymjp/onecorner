// 段と、6つの天気を続けて走る1回のゲーム。いちばん速い1回ではなく、同じ走りを続けられる人がいちばん上に立つ
import { CONFIG } from './config.js';
const R = CONFIG.rank, SKIES = Object.keys(CONFIG.weather), CARS = Object.keys(CONFIG.cars), V = CONFIG.version, KEY = `onecorner.rank.v${V}`, TOTAL = (car) => `onecorner.total.v${V}.${car}`;
const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 残せない端末でも遊べる */ } };

// 車を1台と、天気の順番を決める
export function makeSeries(rand = Math.random) {
  const order = [...SKIES]; for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  return { car: CARS[Math.floor(rand() * CARS.length)], order, i: 0, runs: [] };
}
// 砂利で止まった回は、決まった秒数にする
export const totalOf = (runs) => Math.round(runs.reduce((a, t) => a + (t || CONFIG.series.gravel), 0) * 1000) / 1000;
export const loadTotal = (car) => { const t = read(TOTAL(car)); return t > 0 ? t : null; };
export const saveTotal = (car, t) => keep(TOTAL(car), t);

const good = (r) => r && r.rank >= 0 && r.rank <= 6 && Array.isArray(r.run);
export function loadRank() {
  const r = read(KEY); if (good(r)) return r;
  // 前は条件ごとに数えていた。いちばん高い段を引き継ぐ
  const old = SKIES.flatMap((w) => CARS.map((c) => read(`${KEY}.${w}-${c}`))).filter(good).map((o) => o.rank); return { rank: Math.max(0, ...old), run: [] };
}
export const saveRank = (r) => keep(KEY, { rank: r.rank, run: r.run });

// そろっている回数。新しい方から数えて、全部が幅の中に入る所まで
export function inARow(run) { let lo = Infinity, hi = -Infinity, n = 0; for (let i = run.length - 1; i >= 0; i--) { lo = Math.min(lo, run[i]); hi = Math.max(hi, run[i]); if (hi - lo > R.same + 1e-9) break; n++; } return n; }

// result: { time（砂利なら0）, again 踏み直した, strayed 踏んだあと砂利へ出た }
export function climb(was, result, model) {
  const done = result.time > 0, gap = result.time - model;
  // run は手本との差。天気と車が替わっても比べられる。手本の近くで走れた回だけを「そろえた回」に数える。砂利で止まったら数え直し
  const run = done && gap <= R.near ? [...was.run, Math.round(gap * 1000) / 1000].slice(-R.times) : [];
  const pass = [done, done && !result.again, done && !result.strayed, done && gap <= R.near, done && gap < 0, inARow(run) >= R.times];
  let rank = was.rank; while (rank < 6 && pass[rank]) rank++;
  return { rank, run, up: rank > was.rank };
}
