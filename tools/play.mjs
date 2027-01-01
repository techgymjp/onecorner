// node tools/play.mjs <保存先> <first|ghost|rain|looks|stages|full|s1〜s6> [URL] : 本物の画面を、指の動きをまねて操作する確認
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const dir = process.argv[2] || '.', scene = process.argv[3] || 'first', port = 8100 + (process.pid % 800);
let server, url = process.argv[4];
if (!url) { server = spawn('python3', ['-m', 'http.server', String(port)], { stdio: 'ignore' }); url = `http://127.0.0.1:${port}/`; await wait(700); }
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 1, locale: 'ja-JP' }), page = await ctx.newPage();
const { drive, search } = await import('./driver.mjs'), { MODELS } = await import('../js/models.js'), { CONFIG: conf } = await import('../js/config.js'), top = scene === 'rain' ? { plan: MODELS['rain-heavy'] } : search({}, undefined, { rounds: 500 });
if (scene === 'ghost') { // 手本の走りを「昨日の自分」として入れておく
  const { record } = await import('../js/ghost.js'); const { CONFIG } = await import('../js/config.js');
  const path = [], r = drive(top.plan, { path, record });
  if (r.car.outcome !== 'finish') throw new Error('手本が完走しない');
  await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [`onecorner.best.v${CONFIG.version}`, JSON.stringify({ time: r.time, path })]);
}
if (scene === 'rain') await page.addInitScript(() => localStorage.setItem('onecorner.rank.v1', JSON.stringify({ rank: 3, run: [] }))); // 手本の車が出る段
const bad = []; page.on('pageerror', (e) => bad.push(e.message)); page.on('console', (m) => m.type() === 'error' && bad.push(m.text())); page.on('requestfailed', (r) => bad.push('読めない ' + r.url()));
await page.goto(url + '?debug'); await page.waitForSelector('#start:enabled'); if (await page.evaluate(() => window.game.view.raining())) bad.push('晴れなのに雨が降っている'); await page.screenshot({ path: `${dir}/1-title.png` });

// 指の代わり。plan の場所で触れ、目標へ向けて動かし、push で離す
const hand = (plan) => page.evaluate((plan) => {
  const g = window.game, c = document.getElementById('stage'), X = innerWidth * 0.6, Y = innerHeight * 0.6, C = g.track.corner; let held = false;
  const send = (type, x, y) => c.dispatchEvent(new PointerEvent(type, { pointerId: 5, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true, isPrimary: true }));
  const go = () => {
    const k = g.car; if (g.mode !== 'run') return;
    if (!held && k.phase === 'approach' && k.s >= plan.brakeAt) { held = true; send('pointerdown', X, Y); }
    if (held) {
      if (k.s >= plan.push) { send('pointerup', X, Y); return; }
      const f = Math.min(1, Math.max(0, (k.s - plan.easeAt) / (plan.push - 8 - plan.easeAt))), brake = plan.hard * (1 - f);
      const ts = k.s + Math.max(12, k.v * 0.6), w = g.track.halfWidth(ts) - 1.2, e = Math.min(1, Math.max(0, (ts - C.start + 25) / (plan.apex - C.start + 25)));
      const p = g.track.at(ts, -plan.wide * w + (1 + plan.wide) * w * e), dx = p.x - k.x, dy = p.y - k.y;
      let bend = 2 * Math.sin(Math.atan2(dy, dx) - k.a) / Math.hypot(dx, dy); bend = Math.min(bend, plan.most / (k.v * k.v));
      send('pointermove', X - bend / g.rule.c.steerCurve * 110, Y + brake * 150);
    }
    requestAnimationFrame(go);
  }; requestAnimationFrame(go);
}, plan);
const until = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 120000, polling: 'raf' });
const shot = async (s, name) => { await until((s) => window.game.car.s >= s || window.game.mode !== 'run', s); await page.screenshot({ path: `${dir}/${name}.png` }); };
const force = (car, order) => page.evaluate((f) => { window.game.forced = f; }, { car, order });
const choose = async (n = 1) => { await page.tap('#start'); await page.tap(`#stageList button:nth-child(${n})`); await until(() => window.game.mode === 'ready' && window.game.car); await wait(150); };
const begin = async (sel, p) => { await (sel === '#start' ? choose() : page.tap(sel)); await until(() => window.game.mode === 'run'); if (p) await hand(p); };
const done = async (name, n) => { await until(() => window.game.mode === 'after'); await wait(400); await page.screenshot({ path: `${dir}/${n}.png` }); console.log(name, await page.textContent('#duel'), '／', await page.textContent('#time'), await page.textContent('#note'), '｜', await page.textContent('#word')); };
const plan = { most: scene === 'rain' ? 8.6 : 11.4, ...top.plan, brakeAt: top.plan.brakeAt - 5, push: top.plan.push + 9 };
if (scene === 'looks') { // 天気と車ごとの見え方。入口と出口を1枚ずつ
  let n = 20; for (const [w, c] of [['day', 'loose'], ['cold', 'normal'], ['rain', 'heavy'], ['tail', 'light'], ['head', 'light'], ['dusk', 'normal']]) {
    for (const s of [110, 320]) {
      await page.evaluate(async ([w, c, s]) => {
        const g = window.game; g.choose({ weather: w, car: c, foe: s < 250 ? 'dive' : 'wait' }); document.body.dataset.screen = 'run';
        const m = g.model.path, at = (s) => { let i = 0; while (m[i + 3] < s) i += 4; return { x: m[i], y: m[i + 1], a: m[i + 2], s: m[i + 3] }; }, me = at(s);
        Object.assign(g.car, me, { v: 45, throttle: s > 250 ? 1 : 0, brake: 0, across: 0 }); g.view.reset(); for (let i = 0; i < 8; i++) g.view.draw(me, g.car, { ...at(s + 9), brake: s < 250 ? 1 : 0 }, 0.03);
      }, [w, c, s]);
      await page.screenshot({ path: `${dir}/${n++}-${w}-${c}-${s}.png` });
    }
  }
} else if (scene === 'stages') { // 一覧と、ステージごとの曲がり口・途中・出口
  await page.evaluate(() => window.game.open()); await page.tap('#start'); await wait(150); await page.screenshot({ path: `${dir}/60-stages.png` });
  let n = 61; for (let i = 1; i < conf.stages.length; i++) for (const k of [-40, 0.45, 1]) {
    const ms = await page.evaluate(([i, k]) => {
      const g = window.game, t0 = performance.now(); g.setStage(i); const t1 = performance.now(); g.choose({ weather: ['day', 'day', 'tail', 'dusk', 'day', 'rain'][i], car: ['normal', 'heavy', 'light', 'normal', 'loose', 'normal'][i] }); document.body.dataset.screen = 'run';
      const C = g.track.corner, s0 = k < 0 ? C.enter + k : C.enter + (C.end - C.enter) * k, m = g.model.path, at = (s) => { let i = 0; while (m[i + 3] < s) i += 4; return { x: m[i], y: m[i + 1], a: m[i + 2], s: m[i + 3] }; }, me = at(s0);
      Object.assign(g.car, me, { v: 30, throttle: k === 1 ? 1 : 0, brake: 0, across: 0 }); g.view.reset(); for (let i = 0; i < 8; i++) g.view.draw(me, g.car, at(s0 + 12), 0.03); return Math.round(t1 - t0);
    }, [i, k]);
    await page.screenshot({ path: `${dir}/${n++}-${conf.stages[i].id}.png` }); if (k < 0) console.log(conf.stages[i].id, '景色を作る時間', ms, 'ms');
  }
} else if (/^s\d$/.test(scene)) { // そのステージを、昼・ふつうの車で1回だけ走る
  const n = +scene[1], { makeRule } = await import('../js/physics.js'), { buildTrack } = await import('../js/track.js'), road = buildTrack(conf.stages[n - 1]), rule = makeRule(road), m = MODELS[rule.key];
  await page.evaluate(() => window.game.open()); await force('normal', ['day']); await choose(n); await page.screenshot({ path: `${dir}/${n}0-ready.png` }); await until(() => window.game.mode === 'run');
  await hand({ ...m, brakeAt: m.brakeAt - 12, push: m.push + 8, most: rule.c.grip * rule.hold(road.corner.start + 50, 0, 2.5) }); await done(`ステージ${n}`, `${n}1-result`); await page.tap('#next'); await until(() => window.game.mode === 'total'); await page.screenshot({ path: `${dir}/${n}2-total.png` });
} else if (scene === 'full') { // ランダムのまま、6つの天気を最後まで続けて走る。触れずに進むかも見る
  await choose(); await wait(200); await page.screenshot({ path: `${dir}/50-ready.png` }); const now = await page.evaluate(() => window.game.series); console.log('車', now.car, '順番', now.order.join());
  for (let i = 0; i < now.order.length; i++) {
    await until((i) => window.game.mode === 'run' && window.game.series.i === i, i); const k = `${now.order[i]}-${now.car}`, { makeRule } = await import('../js/physics.js'), { track } = await import('./driver.mjs'), r = makeRule(track, ...k.split('-'));
    const p = MODELS[k]; await hand({ ...p, push: (p.letGo ?? p.push) + 3, most: r.c.grip * r.hold(track.corner.start + 50, 0, 2.5) }); await until(() => window.game.mode === 'after'); console.log(k, await page.textContent('#duel'), await page.textContent('#time'), await page.textContent('#next'));
  }
  await until(() => window.game.mode === 'total'); await page.screenshot({ path: `${dir}/51-total.png` }); console.log('合計', await page.textContent('#cleared'), await page.textContent('#sum'), await page.textContent('#runs'));
} else if (scene === 'rain') {
  await force('heavy', ['rain']); await choose(); await wait(200); await page.screenshot({ path: `${dir}/41-ready.png` }); await until(() => window.game.mode === 'run'); await hand({ ...plan, push: top.plan.push + 2 });
  await shot(160, '42-entry'); await shot(330, '43-exit'); await done('雨と重い車', '44-result'); console.log('段', JSON.stringify(await page.evaluate(() => window.game.rank)), '手本', await page.evaluate(() => window.game.model.time));
} else if (scene === 'first') {
  await force('normal', ['day']); await begin('#start', plan);
  await shot(35, '2-approach'); await shot(150, '3-entry'); await shot(215, '4-mid'); await shot(300, '5-exit');
  console.log('1画面で描く回数', await page.evaluate(() => { const i = window.game.view.renderer.info.render; return `${i.calls}回 三角形${i.triangles}`; }));
  await done('初めて', '6-result');
} else {
  await force('normal', ['day', 'day']); await begin('#start', { ...plan, brakeAt: top.plan.brakeAt - 1 });
  await shot(160, '7-ghost-entry'); await shot(225, '8-ghost-mid'); await shot(320, '9-ghost-exit'); await shot(600, '10-ghost-straight'); await done('昨日の自分と', '11-result2');
  await begin('#next'); await done('触れない', '12-gravel'); await page.tap('#next'); await until(() => window.game.mode === 'total'); await page.screenshot({ path: `${dir}/14-total.png` });
  await page.tap('#share'); await wait(200); await page.screenshot({ path: `${dir}/13-share.png` }); console.log(decodeURIComponent(await page.getAttribute('#shX', 'href')));
}
console.log('問題', bad); await browser.close(); server?.kill();
