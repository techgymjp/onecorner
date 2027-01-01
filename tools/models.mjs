// node tools/models.mjs : ステージと条件ごとに最速の走りを探し、少し遅くした「手本」を js/models.js に書く。走りの数字を変えたら、やり直す
// node tools/models.mjs try : 各ステージの「昼・ふつうの車」だけを調べる（書かない）
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { writeFileSync } from 'node:fs';
import { CONFIG } from '../js/config.js';
import { buildTrack } from '../js/track.js';
import { makeRule } from '../js/physics.js';
import { drive, search, rng, startOf } from './driver.mjs';
const roads = {};
function make([id, w, k]) {
  const track = roads[id] ??= buildTrack(CONFIG.stages.find((s) => s.id === id)), rule = makeRule(track, w, k), go = (plan, o) => drive(plan, { track, rule, ...o }), from = startOf(track);
  // 手前からと、ぎりぎりからの両方で探し始める
  let top = null; for (const [seed, more] of [[1, 0], [2, -18], [3, -10], [4, -26], [5, -6]]) { if (seed > 2 && top) break; const r = search({}, (q) => q.car.outcome !== 'gravel' && !q.car.again && !q.car.strayed, { track, rule, seed, rounds: 1000, from: { ...from, push: from.push + (seed > 2 ? 10 : 0), brakeAt: from.brakeAt + more + ({ rain: -22, cold: -8 }[w] || 0) } }); if (r.car.outcome === 'finish' && (!top || r.time < top.time)) top = r; }
  if (!top) return { key: rule.key, bad: true };
  let plan = top.plan, r = top; for (let d = 0.25; r.time < top.time + CONFIG.modelGap && d < 30; d += 0.25) { const q = { ...top.plan, letGo: top.plan.push + d }, t = go(q); if (t.car.outcome !== 'finish' || t.car.strayed || t.time > top.time + CONFIG.modelGap * 1.4) break; plan = q; r = t; }
  const rand = rng(5); let ok = 0; for (let i = 0; i < 40; i++) if (go({ ...top.plan, brakeAt: top.plan.brakeAt - 8 + (rand() - 0.5) * 12, push: top.plan.push + 8 + (rand() - 0.5) * 16 }, { noise: 0.08, rand, delay: 0.1 }).car.outcome === 'finish') ok++;
  const at = (d) => go({ ...top.plan, letGo: top.plan.push + d }); const slow = Math.min(...top.log.map((l) => l.v)) * 3.6;
  return { key: rule.key, plan, time: r.time, top: top.time, push: top.plan.push, brakeAt: top.plan.brakeAt, human: ok / 40, early: at(-15), late: at(15).time - top.time, slow, tight: track.corner.tightEnd, enter: track.corner.enter };
}
if (!isMainThread) parentPort.on('message', (k) => { const r = make(k); if (r.early) r.early = r.early.car.outcome === 'gravel' ? '砂利' : (r.early.time - r.top).toFixed(2); parentPort.postMessage(r); });
else {
  const some = process.argv[2] === 'try', jobs = CONFIG.stages.flatMap((s) => (some ? [[s.id, 'day', 'normal']] : Object.keys(CONFIG.weather).flatMap((w) => Object.keys(CONFIG.cars).map((c) => [s.id, w, c])))).filter((j) => j[1] !== 'dusk'), todo = [...jobs], got = [];
  await Promise.all(Array.from({ length: 4 }, () => new Promise((end) => { const w = new Worker(new URL(import.meta.url)); const next = () => (todo.length ? w.postMessage(todo.shift()) : (w.terminate(), end())); w.on('message', (r) => { got.push(r); next(); }); w.on('error', (e) => { throw e; }); next(); })));
  const r2 = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v * 1000) / 1000])), lines = [];
  for (const j of jobs) {
    const key = makeRule(buildTrack(CONFIG.stages.find((s) => s.id === j[0])), j[1], j[2]).key, g = got.find((x) => x.key === key); if (g.bad) { console.log(key, '完走できる走りがない'); process.exitCode = 1; continue; }
    console.log(key.padEnd(20), '最速', g.top.toFixed(2), '手本', g.time.toFixed(2), `曲がり口${g.enter.toFixed(0)}`, '触れる', g.brakeAt.toFixed(0), `せまい所の終わり${g.tight.toFixed(0)}`, '離す', g.push.toFixed(0), '最低', g.slow.toFixed(0), 'km/h 手ぶれ完走', g.human, '15m早い', g.early, '15m遅い', g.late.toFixed(2));
    for (const k of j[1] === 'day' ? [key, key.replace('day-', 'dusk-')] : [key]) lines.push(`  '${k}': ${JSON.stringify(r2(g.plan))},`); // 夕方は、見え方だけが違う
  }
  if (!some && !process.exitCode) writeFileSync('js/models.js', `// 手本の走り方。tools/models.mjs が書く。手では直さない\nexport const MODEL_VERSION = ${CONFIG.version};\nexport const MODELS = {\n${lines.join('\n')}\n};\n`);
}
