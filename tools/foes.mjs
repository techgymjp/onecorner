// node tools/foes.mjs : 敵の車の走り方を探し、js/foes.js に書く。手本（tools/models.mjs）を作り直したら、これもやり直す
// dive: 遅くまで踏まずに前へ出るが、出口で遅れる / wait: 早めに落として、出口が速い。どちらもゴールの時間は「手本＋ステージの foe 秒」にそろえる
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { writeFileSync } from 'node:fs';
import { CONFIG } from '../js/config.js';
import { buildTrack } from '../js/track.js';
import { makeRule } from '../js/physics.js';
import { MODELS } from '../js/models.js';
import { drive, rng, timeAt, speedAt } from './driver.mjs';
const roads = {};
function make([id, w, k]) {
  const track = roads[id] ??= buildTrack(CONFIG.stages.find((s) => s.id === id)), rule = makeRule(track, w, k), C = track.corner, m = { ...MODELS[rule.key], letGo: undefined }, go = (p) => drive(p, { track, rule }), base = drive(MODELS[rule.key], { track, rule }), goal = base.time + track.config.foe, out = { key: rule.key };
  for (const kind of ['dive', 'wait']) {
    const dive = kind === 'dive', lead = (r) => timeAt(base.log, C.start + 15) - timeAt(r.log, C.start + 15), exit = (r) => speedAt(r.log, C.end) * 3.6;
    // 時間をそろえ、性格がはっきり出るものを選ぶ（dive は入口で前、wait は入口で後ろ・出口で速い）
    const value = (r) => (r.car.outcome !== 'finish' || r.car.strayed || r.car.again ? 1e9 : Math.abs(r.time - goal) * 8 + (dive ? 30 * Math.max(0, 0.16 - lead(r)) + 0.3 * Math.max(0, exit(r) - exit(base) + 9) : 30 * Math.max(0, lead(r) + 0.2) + 0.3 * Math.max(0, exit(base) - 5 - exit(r))));
    let best = m, r = go(m), score = value(r);
    for (const seed of [11, 12, 13]) {
      if (score < 1.2) break; const rand = rng(seed); let b = m, s = 1e10, sr = null;
      for (let i = 0; i < 260; i++) {
        const z = i < 90 ? 1 : 0.35, q = (a) => (rand() * 2 - 1) * a * z, o = i < 30 ? { ...m, brakeAt: m.brakeAt + (dive ? 9 : -14), hard: m.hard * (dive ? 1.15 : 0.9) } : b, p = { ...o, brakeAt: o.brakeAt + q(14), hard: Math.min(1, Math.max(0.2, o.hard + q(0.25))), easeAt: o.easeAt + q(25), trail: Math.min(0.6, Math.max(0, o.trail + q(0.12))), apex: o.apex + q(30), push: o.push + q(18), wide: Math.min(1, Math.max(-0.2, o.wide + q(0.4))) };
        const t = go(p), v = value(t); if (v < s) { s = v; b = p; sr = t; }
      }
      if (s < score) { score = s; best = b; r = sr; }
    }
    out[kind] = { plan: best, off: r.time - goal, lead: timeAt(base.log, C.start + 15) - timeAt(r.log, C.start + 15), exit: (speedAt(r.log, C.end) - speedAt(base.log, C.end)) * 3.6 };
  }
  return out;
}
if (!isMainThread) parentPort.on('message', (k) => parentPort.postMessage(make(k)));
else {
  const jobs = CONFIG.stages.flatMap((s) => Object.keys(CONFIG.weather).flatMap((w) => Object.keys(CONFIG.cars).map((c) => [s.id, w, c]))).filter((j) => j[1] !== 'dusk'), todo = [...jobs], got = {};
  await Promise.all(Array.from({ length: 4 }, () => new Promise((end) => { const w = new Worker(new URL(import.meta.url)); const next = () => (todo.length ? w.postMessage(todo.shift()) : (w.terminate(), end())); w.on('message', (r) => { got[r.key] = r; next(); }); w.on('error', (e) => { throw e; }); next(); })));
  const r2 = (o) => Object.fromEntries(Object.entries(o).filter((e) => e[1] !== undefined).map(([k, v]) => [k, Math.round(v * 1000) / 1000])), lines = [];
  for (const k in got) { const g = got[k]; if (k.endsWith('normal') || Math.abs(g.dive.off) > 0.15 || Math.abs(g.wait.off) > 0.15 || g.dive.lead < g.wait.lead + 0.15) console.log(k.padEnd(20), ...['dive', 'wait'].flatMap((n) => [n, '時間のずれ', g[n].off.toFixed(2), '入口で前', g[n].lead.toFixed(2), '出口', g[n].exit.toFixed(0) + 'km/h ']));
    for (const key of k.includes('day-') ? [k, k.replace('day-', 'dusk-')] : [k]) lines.push(`  '${key}': { dive: ${JSON.stringify(r2(g.dive.plan))}, wait: ${JSON.stringify(r2(g.wait.plan))} },`); }
  writeFileSync('js/foes.js', `// 敵の車の走り方。tools/foes.mjs が書く。手では直さない\nexport const FOES = {\n${lines.join('\n')}\n};\n`);
}
