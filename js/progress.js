// 段。いちばん速い1回ではなく、同じ走りを続けられる人がいちばん上に立つ。条件（天気と車）ごとに数える
import { CONFIG } from './config.js';
const R = CONFIG.rank, KEY = (k) => `onecorner.rank.v${CONFIG.version}.${k}`;

export function loadRank(key) { try { const r = JSON.parse(localStorage.getItem(KEY(key))); if (r && r.rank >= 0 && r.rank <= 6 && Array.isArray(r.run)) return r; } catch { /* なし */ } return { rank: 0, run: [] }; }
export function saveRank(key, r) { try { localStorage.setItem(KEY(key), JSON.stringify(r)); } catch { /* 残せない端末でも遊べる */ } }

// そろっている回数。新しい方から数えて、全部が幅の中に入る所まで
export function inARow(run) { let lo = Infinity, hi = -Infinity, n = 0; for (let i = run.length - 1; i >= 0; i--) { lo = Math.min(lo, run[i]); hi = Math.max(hi, run[i]); if (hi - lo > R.same + 1e-9) break; n++; } return n; }

// result: { time（砂利なら0）, again 踏み直した, strayed 踏んだあと砂利へ出た }
export function climb(was, result, model) {
  const done = result.time > 0, gap = result.time - model;
  // 手本の近くで走れた回だけを「そろえた回」に数える。砂利で止まったら数え直し
  const run = done && gap <= R.near ? [...was.run, result.time].slice(-R.times) : [];
  const pass = [done, done && !result.again, done && !result.strayed, done && gap <= R.near, done && gap < 0, inARow(run) >= R.times];
  let rank = was.rank; while (rank < 6 && pass[rank]) rank++;
  return { rank, run, up: rank > was.rank };
}
