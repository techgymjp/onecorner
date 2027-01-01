// node tools/models.mjs : 条件ごとに最速の走りを探し、少し遅くした「手本」を js/models.js に書く。走りの数字を変えたら、やり直す
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { writeFileSync } from 'node:fs';
import { CONFIG } from '../js/config.js';
import { makeRule } from '../js/physics.js';
import { track, drive, search, rng } from './driver.mjs';
function make(key) {
  const [w, k] = key.split('-'), rule = makeRule(track, w, k), slow = { rain: -22, cold: -8 }[w] || 0;
  let top = null; for (const seed of [1, 2]) { const r = search({}, undefined, { rule, seed, rounds: 1000, from: { brakeAt: track.corner.start - 84 + slow, hard: 0.85, easeAt: track.corner.start - 25, trail: 0, apex: track.corner.tightEnd - 45, push: track.corner.tightEnd + 4, wide: 0.7 } }); if (!top || r.time < top.time) top = r; }
  let plan = top.plan, r = top; for (let d = 0.25; r.time < top.time + CONFIG.modelGap && d < 20; d += 0.25) { plan = { ...top.plan, letGo: top.plan.push + d }; r = drive(plan, { rule }); }
  const rand = rng(5); let ok = 0; for (let i = 0; i < 40; i++) if (drive({ ...top.plan, brakeAt: top.plan.brakeAt - 8 + (rand() - 0.5) * 12, push: top.plan.push + 8 + (rand() - 0.5) * 16 }, { rule, noise: 0.08, rand, delay: 0.1 }).car.outcome === 'finish') ok++;
  const early = drive({ ...top.plan, letGo: top.plan.push - 9 }, { rule });
  return { key, plan, time: r.time, top: top.time, push: top.plan.push, brakeAt: top.plan.brakeAt, human: ok / 40, early: early.car.outcome, v: r.log[Math.floor(r.log.length * 0.3)].v };
}
if (!isMainThread) parentPort.on('message', (k) => parentPort.postMessage(make(k)));
else {
  const keys = Object.keys(CONFIG.weather).flatMap((w) => Object.keys(CONFIG.cars).map((c) => `${w}-${c}`)), todo = [...keys], got = {};
  await Promise.all(Array.from({ length: 4 }, () => new Promise((end) => { const w = new Worker(new URL(import.meta.url)); const next = () => (todo.length ? w.postMessage(todo.shift()) : (w.terminate(), end())); w.on('message', (r) => { got[r.key] = r; next(); }); w.on('error', (e) => { throw e; }); next(); })));
  const r2 = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v * 1000) / 1000]));
  for (const k of keys) { const g = got[k]; console.log(k.padEnd(13), '最速', g.top.toFixed(3), '手本', g.time.toFixed(3), '触れる', g.brakeAt.toFixed(0), '離す', g.push.toFixed(0), '手ぶれ完走', g.human, '9m早いと', g.early); }
  writeFileSync('js/models.js', `// 手本の走り方。tools/models.mjs が書く。手では直さない\nexport const MODEL_VERSION = ${CONFIG.version};\nexport const MODELS = {\n${keys.map((k) => `  '${k}': ${JSON.stringify(r2(got[k].plan))},`).join('\n')}\n};\n`);
}
