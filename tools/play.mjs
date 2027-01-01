// node tools/play.mjs <保存先> <first|ghost> [URL] : 本物の画面を、指の動きをまねて操作する確認
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const dir = process.argv[2] || '.', scene = process.argv[3] || 'first', port = 8100 + (process.pid % 800);
let server, url = process.argv[4];
if (!url) { server = spawn('python3', ['-m', 'http.server', String(port)], { stdio: 'ignore' }); url = `http://127.0.0.1:${port}/`; await wait(700); }
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 1, locale: 'ja-JP' }), page = await ctx.newPage();
const { drive, search } = await import('./driver.mjs'), top = search({}, undefined, { rounds: 500 });
if (scene === 'ghost') { // 手本の走りを「昨日の自分」として入れておく
  const { record } = await import('../js/ghost.js'); const { CONFIG } = await import('../js/config.js');
  const path = [], r = drive(top.plan, { path, record });
  if (r.car.outcome !== 'finish') throw new Error('手本が完走しない');
  await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [`onecorner.best.v${CONFIG.version}`, JSON.stringify({ time: r.time, path })]);
}
const bad = []; page.on('pageerror', (e) => bad.push(e.message)); page.on('console', (m) => m.type() === 'error' && bad.push(m.text())); page.on('requestfailed', (r) => bad.push('読めない ' + r.url()));
await page.goto(url + '?debug'); await page.waitForSelector('#start:enabled'); await page.screenshot({ path: `${dir}/1-title.png` });

// 指の代わり。plan の場所で触れ、目標へ向けて動かし、push で離す
const hand = (plan) => page.evaluate((plan) => {
  const g = window.game, c = document.getElementById('stage'), X = innerWidth * 0.6, Y = innerHeight * 0.6, C = g.track.corner; let held = false;
  const send = (type, x, y) => c.dispatchEvent(new PointerEvent(type, { pointerId: 5, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true, isPrimary: true }));
  window.__slow = plan.slow || 1;
  const go = () => {
    const k = g.car; if (g.mode !== 'run') return;
    if (!held && k.phase === 'approach' && k.s >= plan.brakeAt) { held = true; send('pointerdown', X, Y); }
    if (held) {
      if (k.s >= plan.push) { send('pointerup', X, Y); return; }
      const f = Math.min(1, Math.max(0, (k.s - plan.easeAt) / (plan.push - 8 - plan.easeAt))), brake = plan.hard * (1 - f);
      const ts = k.s + Math.max(12, k.v * 0.6), w = g.track.halfWidth(ts) - 1.2, e = Math.min(1, Math.max(0, (ts - C.start + 25) / (plan.apex - C.start + 25)));
      const p = g.track.at(ts, -plan.wide * w + (1 + plan.wide) * w * e), dx = p.x - k.x, dy = p.y - k.y;
      let bend = 2 * Math.sin(Math.atan2(dy, dx) - k.a) / Math.hypot(dx, dy); bend = Math.min(bend, 11.4 / (k.v * k.v));
      send('pointermove', X - bend * 36 * 110, Y + brake * 150);
    }
    requestAnimationFrame(go);
  }; requestAnimationFrame(go);
}, plan);
const until = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 120000, polling: 'raf' });
const shot = async (s, name) => { await until((s) => window.game.car.s >= s || window.game.mode !== 'run', s); await page.screenshot({ path: `${dir}/${name}.png` }); };
const begin = async (sel, p) => { await page.tap(sel); await until(() => window.game.mode === 'run'); if (p) await hand(p); };
const done = async (name, n) => { await until(() => window.game.mode === 'after'); await wait(400); await page.screenshot({ path: `${dir}/${n}.png` }); console.log(name, await page.textContent('#time'), await page.textContent('#note'), '｜', await page.textContent('#word')); };
const plan = { ...top.plan, brakeAt: top.plan.brakeAt - 5, push: top.plan.push + 9 };
if (scene === 'first') {
  await page.screenshot({ path: `${dir}/1-title.png` });
  await begin('#start', plan);
  await shot(35, '2-approach'); await shot(150, '3-entry'); await shot(215, '4-mid'); await shot(300, '5-exit');
  console.log('1画面で描く回数', await page.evaluate(() => { const i = window.game.view.renderer.info.render; return `${i.calls}回 三角形${i.triangles}`; }));
  await done('初めて', '6-result');
} else {
  await begin('#start', { ...plan, brakeAt: top.plan.brakeAt - 1 });
  await shot(160, '7-ghost-entry'); await shot(225, '8-ghost-mid'); await shot(320, '9-ghost-exit'); await shot(600, '10-ghost-straight'); await done('昨日の自分と', '11-result2');
  await begin('#again'); await done('触れない', '12-gravel');
  await page.tap('#share'); await wait(200); await page.screenshot({ path: `${dir}/13-share.png` }); console.log(decodeURIComponent(await page.getAttribute('#shX', 'href')));
}
console.log('問題', bad); await browser.close(); server?.kill();
