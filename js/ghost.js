// 昨日の自分。いちばん良い走りを、この端末の中だけに残す
import { CONFIG } from './config.js';
const KEY = (k) => `onecorner.best.v${CONFIG.version}${k === 'day-normal' ? '' : `.${k}`}`; // 条件ごとに分ける
const HZ = CONFIG.step * CONFIG.ghostEvery;

export function loadBest(key) {
  try { const b = JSON.parse(localStorage.getItem(KEY(key))); return b && b.time > 0 && Array.isArray(b.path) && b.path.length > 9 ? b : null; } catch { return null; }
}
export function saveBest(key, b) { try { localStorage.setItem(KEY(key), JSON.stringify(b)); } catch { /* 残せない端末でも遊べる */ } }

const r3 = (v) => Math.round(v * 1000) / 1000;
export const record = (path, car) => { path.push(r3(car.x), r3(car.y), Math.round(car.a * 1e4) / 1e4, r3(car.s)); };

export function ghostAt(best, t) {
  const last = best.path.length / 4 - 1, f = t / HZ, i = Math.min(last - 1, Math.floor(f)), k = f - i, p = best.path, a = i * 4, b = a + 4;
  const mix = (j) => p[a + j] + (p[b + j] - p[a + j]) * k; // 記録の終わりより先は、そのまま走り続ける
  return { x: mix(0), y: mix(1), a: mix(2), s: mix(3) };
}
