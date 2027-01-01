// node tools/store.mjs : Google Play に出す画像（スクリーンショット1080×1920を日英5枚ずつ、フィーチャーグラフィック）を docs/store/ に作り直す
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
const { chromium } = createRequire(import.meta.url)('playwright');
const port = 8100 + (process.pid % 800), url = `http://127.0.0.1:${port}/?debug`, server = spawn('python3', ['-m', 'http.server', String(port)], { stdio: 'ignore' }); await wait(700);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
fs.mkdirSync('docs/store', { recursive: true });
const ready = async (page) => { await page.goto(url); await page.waitForSelector('#start:enabled'); };
// 手本の線の上に自分と敵を置いて、1枚だけ描く
const scene = (page, i, set, mine, foe, across = 0) => page.evaluate(([i, set, mine, foe, across]) => {
  const g = window.game; g.setStage(i); g.choose(set); document.body.dataset.screen = 'run'; const C = g.track.corner, m = g.model.path, at = (k) => { const s = k < 0 ? C.enter + k : C.enter + (C.end - C.enter) * k; let j = 0; while (m[j + 3] < s) j += 4; return { x: m[j], y: m[j + 1], a: m[j + 2], s: m[j + 3] }; };
  const a = at(mine), b = at(foe), side = 3; b.x -= Math.sin(b.a) * side; b.y += Math.cos(b.a) * side; Object.assign(g.car, a, { v: 42, throttle: mine > 0.6 ? 1 : 0, brake: mine > 0.6 ? 0 : 0.5, across }); g.view.reset(); for (let n = 0; n < 12; n++) g.view.draw(a, g.car, { ...b, brake: 0 }, 0.03);
}, [i, set, mine, foe, across]);
await Promise.all([['ja', 'ja-JP'], ['en', 'en-US']].map(async ([k, locale]) => {
  const page = await browser.newPage({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true, locale }), shot = (n, name) => page.screenshot({ path: `docs/store/${k}-${n}-${name}.png` });
  await ready(page); await shot(1, 'title');
  await scene(page, 0, { weather: 'day', car: 'normal', foe: 'dive' }, 0.35, 0.44, 9); await shot(2, 'corner');
  await scene(page, 5, { weather: 'rain', car: 'heavy', foe: 'wait' }, 0.3, 0.37, 7); await shot(3, 'rain');
  await scene(page, 0, { weather: 'dusk', car: 'light', foe: 'wait' }, 0.55, 0.64, 6); await shot(4, 'evening');
  await page.evaluate(() => { const g = window.game; g.setStage(0); g.choose({ weather: 'day', car: 'normal', foe: 'dive' }); g.still(); g.open(); document.body.dataset.screen = 'stages'; dispatchEvent(new Event('resize')); }); await wait(200); await shot(5, 'stages'); await page.close();
}));
for (const [k, locale, sub] of [['ja', 'ja-JP', '曲がるのは、たった1つのコーナー'], ['en', 'en-US', 'Brake late, or wait?']]) {
  const page = await browser.newPage({ viewport: { width: 1024, height: 500 }, locale }); await ready(page);
  await page.evaluate((sub) => { window.game.still({ turn: 0.6, back: 7.6, up: 2, fov: 42, tilt: 1.4 }); document.querySelectorAll('nav,#lang,#mute').forEach((e) => e.remove()); const t = document.querySelector('#title'), h = document.querySelector('h1'), p = document.createElement('p'); h.textContent = h.textContent.replace('\n', ''); t.style.cssText = 'align-items:flex-start;justify-content:flex-start;padding:44px 52px'; h.style.cssText = 'margin:0;font-size:92px;line-height:1.1;text-align:left'; p.textContent = sub; p.style.cssText = 'margin:10px 0 0 4px;font:700 30px/1.3 system-ui;color:#fff;text-shadow:0 2px 14px #0b1c3880'; t.append(p); }, sub);
  await page.screenshot({ path: `docs/store/feature-graphic${k === 'ja' ? '' : '-en'}.png` }); await page.close();
}
await browser.close(); server.kill();
