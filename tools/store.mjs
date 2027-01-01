// node tools/store.mjs : Google Play に出す画像を20か国語で docs/store/play/<言語>/ に作り直す（約2分）。画面は本物のゲーム
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
import { TEXT } from '../js/i18n.js';
import { CONFIG } from '../js/config.js';
import { MODELS } from '../js/models.js';
import { makeRule } from '../js/physics.js';
import { buildTrack } from '../js/track.js';
import { CODE } from './listing.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const port = 8100 + (process.pid % 800), url = `http://127.0.0.1:${port}/?debug`, server = spawn('python3', ['-m', 'http.server', String(port)], { stdio: 'ignore' }); await wait(700);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const src = {}; for (const f of fs.readdirSync(new URL('store/', import.meta.url))) Object.assign(src, (await import(`./store/${f}`)).default);
const out = (k) => `docs/store/play/${CODE[k]}`;
for (const k in TEXT) fs.mkdirSync(`${out(k)}/screenshots`, { recursive: true });
const phone = async () => { const p = await browser.newPage({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true, locale: 'en-US' }); await p.goto(url); await p.waitForSelector('#start:enabled'); return p; };
const speak = (p, k) => p.evaluate((k) => { const e = document.getElementById('lang'); e.value = k; e.dispatchEvent(new Event('change')); }, k);
// 1つの場面を、言葉だけ替えながら20枚撮る。words: 上に置くひとこと（ゲーム中に文字が出ない場面だけ）
async function shoot(p, name, words) {
  for (const k in TEXT) {
    await speak(p, k); await p.evaluate((w) => { let e = document.getElementById('say'); if (!w) { e?.remove(); return; } if (!e) { e = document.createElement('p'); e.id = 'say'; e.className = 'call'; e.style.cssText = 'position:fixed;inset:0 0 auto;padding:60px 20px 70px;font-size:31px;word-break:keep-all;background:linear-gradient(#10202bb8,#10202b80 60%,transparent)'; document.body.append(e); } e.textContent = w; }, words?.(k));
    await p.screenshot({ path: `${out(k)}/screenshots/${name}.jpg`, type: 'jpeg', quality: 82 });
  }
}
const scene = (p, i, set, mine, foe, across) => p.evaluate(([i, set, mine, foe, across]) => {
  const g = window.game; g.setStage(i); g.choose(set); document.body.dataset.screen = 'run'; const C = g.track.corner, m = g.model.path, at = (k) => { const s = C.enter + (C.end - C.enter) * k; let j = 0; while (m[j + 3] < s) j += 4; return { x: m[j], y: m[j + 1], a: m[j + 2], s: m[j + 3] }; };
  const a = at(mine), b = at(foe), side = 3; b.x -= Math.sin(b.a) * side; b.y += Math.cos(b.a) * side; Object.assign(g.car, a, { v: 42, throttle: 0, brake: 0.5, across }); g.view.reset(); for (let n = 0; n < 12; n++) g.view.draw(a, g.car, { ...b, brake: 0 }, 0.03);
}, [i, set, mine, foe, across]);
await Promise.all([(async () => {
  const p = await phone(); await shoot(p, '1-title');
  await scene(p, 0, { weather: 'day', car: 'normal', foe: 'dive' }, 0.35, 0.44, 9); await p.evaluate(() => { document.getElementById('hint').hidden = false; }); await shoot(p, '2-corner'); await p.evaluate(() => { document.getElementById('hint').hidden = true; });
  await scene(p, 5, { weather: 'rain', car: 'heavy', foe: 'wait' }, 0.3, 0.37, 7); await shoot(p, '4-rain', (k) => src[CODE[k]].h[2]);
  await scene(p, 0, { weather: 'dusk', car: 'light', foe: 'wait' }, 0.55, 0.64, 6); await shoot(p, '5-evening', (k) => src[CODE[k]].h[3]);
  await p.close();
})(), (async () => { // 本当に1回走って、結果を撮る
  const p = await phone(), road = buildTrack(CONFIG.stages[0]), rule = makeRule(road), m = MODELS[rule.key];
  await p.evaluate(() => { window.game.forced = { car: 'normal', order: ['day', 'rain'] }; }); await p.tap('#start'); await p.tap('#stageList button'); await p.waitForFunction(() => window.game.mode === 'run', null, { timeout: 60000 });
  await p.evaluate(([plan, most]) => {
    const g = window.game, c = document.getElementById('stage'), X = innerWidth * 0.6, Y = innerHeight * 0.6, C = g.track.corner; let held = false;
    const send = (t, x, y) => c.dispatchEvent(new PointerEvent(t, { pointerId: 5, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true, isPrimary: true }));
    const go = () => { const k = g.car; if (g.mode !== 'run') return; if (!held && k.phase === 'approach' && k.s >= plan.brakeAt) { held = true; send('pointerdown', X, Y); }
      if (held) { if (k.s >= plan.push) { send('pointerup', X, Y); return; } const f = Math.min(1, Math.max(0, (k.s - plan.easeAt) / (plan.push - 8 - plan.easeAt))), ts = k.s + Math.max(12, k.v * 0.6), w = g.track.halfWidth(ts) - 1.2, e = Math.min(1, Math.max(0, (ts - C.start + 25) / (plan.apex - C.start + 25))), q = g.track.at(ts, -plan.wide * w + (1 + plan.wide) * w * e), dx = q.x - k.x, dy = q.y - k.y; let bend = 2 * Math.sin(Math.atan2(dy, dx) - k.a) / Math.hypot(dx, dy); bend = Math.min(bend, most / (k.v * k.v)); send('pointermove', X - bend / g.rule.c.steerCurve * 110, Y + plan.hard * (1 - f) * 150); } requestAnimationFrame(go); }; requestAnimationFrame(go);
  }, [{ ...m, brakeAt: m.brakeAt - 3, push: (m.letGo ?? m.push) + 3 }, rule.c.grip * rule.hold(road.corner.start + 50, 0, 2.5)]);
  await p.waitForFunction(() => window.game.mode === 'after', null, { timeout: 90000 }); await wait(1500);
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); console.log('走った結果', await p.textContent('#duel'), await p.textContent('#time'));
  await shoot(p, '3-result'); await p.evaluate(() => { const g = window.game; g.choose({ weather: 'day', car: 'normal', foe: 'dive' }); g.still(); g.demo('total'); }); await shoot(p, '6-total');
  await p.evaluate(() => { window.game.open(); window.game.demo('stages'); window.game.open(); }); await shoot(p, '7-stages'); await p.close();
})(), (async () => { // フィーチャーグラフィック
  const p = await browser.newPage({ viewport: { width: 1024, height: 500 }, locale: 'en-US' }); await p.goto(url); await p.waitForSelector('#start:enabled');
  await p.evaluate(() => { window.game.still({ turn: 0.6, back: 7.6, up: 2, fov: 42, tilt: 1.4 }); const s = document.createElement('style'); s.textContent = '#title nav,#lang,#mute{display:none!important}#title.screen{align-items:center;justify-content:flex-start;padding:40px 60px}#title h1{margin:0;font-size:78px!important;line-height:1.25;text-align:center;white-space:normal!important}'; document.head.append(s); });
  for (const k in TEXT) { await speak(p, k); await p.evaluate((t) => { document.querySelector('h1').textContent = t; }, TEXT[k].title); await p.evaluate((w) => { let e = document.getElementById('say'); if (!e) { e = document.createElement('p'); e.id = 'say'; e.className = 'call'; e.style.fontSize = '29px'; document.getElementById('title').append(e); } e.textContent = w; }, TEXT[k].hint); await p.screenshot({ path: `${out(k)}/feature-graphic.png` }); }
  await p.close();
})()]);
await browser.close(); server.kill();
