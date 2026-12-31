// node tools/balance.mjs : 今の数字で「待った走りが、わずかに勝つ」かを測る（並列、30秒前後）
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { CONFIG } from '../js/config.js';
import { engineAccel } from '../js/physics.js';
import { track, drive, search, timeAt, speedAt, rng } from './driver.mjs';

const C = track.corner, k = 3.6, f = (x, d = 2) => (x ?? NaN).toFixed(d);
const mark = C.start + 45, entry = C.start + 20;
const leadOf = (base, r, s) => timeAt(base.log, s) - timeAt(r.log, s);
const pack = ({ plan, time, log }) => ({ plan, time, log });

const jobs = {
  best: ({ seed }) => pack(search({}, undefined, { seed, rounds: 1600 })),
  // 最速の走りより、入口で d 秒以上前に出る走りの中で、いちばん速いもの
  dive: ({ base, d, seed }) => {
    const from = { ...base.plan, push: base.plan.push + 20 };
    for (let i = 0; i < 60 && !(leadOf(base, drive(from), mark) >= d); i++) from.brakeAt += 0.5;
    return pack(search({}, (r) => r.car.outcome === 'finish' && leadOf(base, r, mark) >= d, { seed, from, rounds: 1100 }));
  },
  // 触れる場所だけを変え、離す場所はそのたびに選び直す
  later: ({ base, d }) => {
    let top = null;
    for (let p = -14; p <= 40; p += 1) {
      const plan = { ...base.plan, brakeAt: base.plan.brakeAt + d, push: base.plan.push + p };
      const r = drive(plan); if (r.car.outcome === 'finish' && (!top || r.time < top.time)) top = { ...r, plan };
    }
    return top && pack(top);
  },
  hands: ({ base, seed }) => {
    const rand = rng(seed), times = [];
    for (let i = 0; i < 100; i++) {
      const r = drive({ ...base.plan, brakeAt: base.plan.brakeAt - 8 + (rand() - 0.5) * 16, push: base.plan.push + 8 + (rand() - 0.5) * 20 }, { noise: 0.1, rand, delay: 0.12 });
      times.push(r.time);
    }
    return times;
  },
};

if (!isMainThread) {
  parentPort.on('message', ({ id, job, arg }) => parentPort.postMessage({ id, out: jobs[job](arg) }));
} else {
  const pool = Array.from({ length: Math.max(1, Math.min(6, availableParallelism())) }, () => new Worker(new URL(import.meta.url)));
  const runAll = (list) => new Promise((done) => {
    const out = []; let next = 0, left = list.length;
    for (const w of pool) {
      const feed = () => { if (next < list.length) { const id = next++; w.postMessage({ id, job: list[id][0], arg: list[id][1] }); } };
      w.removeAllListeners('message');
      w.on('message', (m) => { out[m.id] = m.out; if (--left === 0) done(out); else feed(); });
      feed();
    }
  });
  const straight = (v) => { let s = 0, t = 0; const dt = 1e-3; while (s < CONFIG.track.straight) { v += (engineAccel(v) - CONFIG.car.drag * v * v) * dt; s += v * dt; t += dt; } return { t, v }; };
  const A = straight(160 / k), B = straight(150 / k);
  console.log(`限界の速さ: 半径60 ${f(Math.sqrt(CONFIG.car.grip * 60) * k, 1)} / 半径200 ${f(Math.sqrt(CONFIG.car.grip * 200) * k, 1)} km/h`);
  console.log(`直線: 出口160 ${f(A.t)}秒（終わり${f(A.v * k, 0)}km/h） 出口150 ${f(B.t)}秒 → 差 ${f(B.t - A.t, 3)}秒`);

  const best = (await runAll([1, 2, 3, 4].map((seed) => ['best', { seed }]))).sort((a, b) => a.time - b.time)[0];
  const row = (name, r) => {
    if (!r || r.time > 90) return console.log(`${name}: 曲がり切れない`);
    let pass = null; for (let s = C.start; s < track.finish; s += 2) if (leadOf(best, r, s) > 0) pass = s;
    console.log(`${name}: ${f(r.time, 3)}秒 | 入口${f(speedAt(r.log, entry) * k, 0)} 出口${f(speedAt(r.log, C.end) * k, 0)}km/h | 離す${f(r.plan.push - best.plan.push, 0)}m | 最速との差（−が前） 入口${f(-leadOf(best, r, mark))} 出口${f(-leadOf(best, r, C.end))} 直線400m${f(-leadOf(best, r, C.end + 400))} ゴール${f(r.time - best.time)} | 並ばれる所 ${pass === null ? 'なし' : `出口の${f(C.end - pass, 0)}m手前`}`);
  };
  row('最速', best); console.log(JSON.stringify(best.plan), 'コーナー', f(C.start, 0), f(C.tightEnd, 0), f(C.end, 0));
  const D = [0.05, 0.1, 0.15], L = [-12, -6, 2, 4, 6, 8, 12];
  const res = await runAll([
    ...D.flatMap((d) => [1, 2].map((seed) => ['dive', { base: pack(best), d, seed }])),
    ...L.map((d) => ['later', { base: pack(best), d }]),
    ...[1, 2, 3].map((seed) => ['hands', { base: pack(best), seed }]),
  ]);
  D.forEach((d, i) => row(`入口で${d}秒前`, [res[2 * i], res[2 * i + 1]].sort((a, b) => a.time - b.time)[0]));
  L.forEach((d, i) => row(`触れるのを${d}m遅く`, res[2 * D.length + i]));
  console.log('離す場所だけ変える:', [-15, -10, -7, -5, -3, -1, 1, 3, 5, 10, 20].map((d) => { const r = drive({ ...best.plan, push: best.plan.push + d }); return `${d}m ${r.car.outcome === 'finish' ? '+' + f(r.time - best.time) : '砂利'}`; }).join(' / '));
  const all = res.slice(-3).flat(), ok = all.filter((t) => t < 90).sort((a, b) => a - b);
  console.log(`手のぶれを入れた${all.length}回: 完走${ok.length} 中央${f(ok[ok.length >> 1])} 最速${f(ok[0])}`);
  pool.forEach((w) => w.terminate());
}
