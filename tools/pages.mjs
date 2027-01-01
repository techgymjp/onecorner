// node tools/pages.mjs <保存先> : 20か国語の表示がはみ出さないかを見る。--ogp で紹介画像とアイコンも作り直す
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
import { TEXT } from '../js/i18n.js';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = process.argv[2] || '.', port = 8100 + (process.pid % 800), url = `http://127.0.0.1:${port}/`;
const server = spawn('python3', ['-m', 'http.server', String(port)], { stdio: 'ignore' }); await wait(700);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const base = Object.keys(TEXT.en).sort().join(), bad = [];
for (const [k, t] of Object.entries(TEXT)) {
  if (Object.keys(t).filter((x) => x !== 'titleLines').sort().join() !== base) bad.push(k + ' 項目が足りない');
  if (!t.post.includes('{t}') || !t.diff.includes('{d}') || t.steps.flat().length !== 6 || !t.early.includes('{m}') || !t.late.includes('{m}') || t.map.length !== 2 || !t.next.includes('{r}') || !t.up.includes('{r}') || t.weather.length !== 6 || t.cars.length !== 4 || t.ranks.length !== 6 || t.rules.length !== 6 || !t.rules[3].includes('{d}') || !/\{x\}.*\{s\}|\{s\}.*\{x\}/.test(t.rules[5])) bad.push(k + ' 差し込みが足りない');
}
const phone = await browser.newPage({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });
await phone.goto(url); await phone.waitForSelector('#start:enabled');
for (const k of Object.keys(TEXT)) {
  await phone.evaluate(() => { document.body.dataset.screen = 'title'; }); await phone.selectOption('#lang', k);
  for (const s of ['title', 'how', 'set', 'result']) {
    await phone.evaluate((s) => { document.body.dataset.screen = s; }, s);
    if (s === 'result') await phone.evaluate((w) => { document.querySelector('#time').textContent = '23.456'; document.querySelector('#word').textContent = w; }, [TEXT[k].early, TEXT[k].late, TEXT[k].inside, TEXT[k].noBrake, TEXT[k].fast].sort((a, b) => b.length - a.length)[0].replace('{m}', 88));
    if (s === 'result') await phone.evaluate((w) => { document.querySelector('#rank').textContent = w; }, `${TEXT[k].next.replace('{r}', TEXT[k].ranks[5])} — ${TEXT[k].rules[5]} (10/10)`);
    const over = await phone.evaluate(() => [...document.querySelectorAll('.screen *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.left < -0.5 || r.right > innerWidth + 0.5 || (e.tagName !== 'SELECT' && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline')); }).map((e) => e.id || e.tagName));
    if (over.length) bad.push(`${k} ${s} はみ出し ${over}`);
    if (s === 'title') { const hit = await phone.evaluate(() => document.querySelector('h1').getBoundingClientRect().bottom > document.querySelector('#start').getBoundingClientRect().top); if (hit) bad.push(k + ' 題名とボタンが重なる'); }
    if (s === 'how' && /mouse|マウス|ratón|滑鼠|Maus/.test(await phone.textContent('#how'))) bad.push(k + ' スマホにPCの操作が出ている');
    if (s === 'result' && await phone.evaluate(() => document.querySelector('#map').clientHeight < 150)) bad.push(k + ' 図が小さすぎる');
    if (s === 'result') { const low = await phone.evaluate(() => document.querySelector('#toTitle').getBoundingClientRect().bottom > innerHeight); if (low) bad.push(k + ' 結果がはみ出す'); }
    if (s === 'how' || s === 'set' || (s === 'title' && ['ja', 'en', 'de', 'ta', 'ur', 'ar'].includes(k))) await phone.screenshot({ path: `${dir}/${s === 'how' ? 100 + Object.keys(TEXT).indexOf(k) : s === 'set' ? 300 + Object.keys(TEXT).indexOf(k) : Object.keys(TEXT).indexOf(k)}-${k}-${s}.png` });
  }
}
const pc = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'ja-JP' });
await pc.goto(url); await pc.waitForSelector('#start:enabled'); await pc.screenshot({ path: `${dir}/200-pc.png` });
const wide = await browser.newPage({ viewport: { width: 740, height: 360 }, hasTouch: true, isMobile: true, locale: 'ja-JP' }); await wide.goto(url); await wide.waitForSelector('#start:enabled'); await wide.screenshot({ path: `${dir}/202-landscape.png` });
await pc.click('#openHow'); await pc.screenshot({ path: `${dir}/201-pc-how.png` }); if (!/マウス/.test(await pc.textContent('#how'))) bad.push('PCの操作がない');
if (process.argv.includes('--ogp')) {
  const og = await browser.newPage({ viewport: { width: 1200, height: 630 }, locale: 'ja-JP' });
  await og.goto(url + '?debug'); await og.waitForSelector('#start:enabled');
  await og.evaluate(() => { window.game.still({ turn: 0.6, back: 7.6, up: 2, fov: 46, tilt: 1.6 }); document.querySelectorAll('nav,#lang').forEach((e) => e.remove());
    const h = document.querySelector('h1'), t = document.querySelector('#title'); t.style.cssText = 'align-items:flex-start;padding:34px 60px'; h.style.cssText = 'margin:0;font-size:136px;text-align:left;line-height:1.1';
    const p = document.createElement('p'); p.textContent = 'One Corner'; p.style.cssText = 'margin:4px 0 auto 8px;font:700 40px/1.2 system-ui;color:#fff;text-shadow:0 2px 14px #0b1c3880'; t.append(p); });
  await og.screenshot({ path: 'img/ogp.png' });
  const ic = await browser.newPage({ viewport: { width: 180, height: 180 } });
  await ic.goto(url + 'img/icon.svg'); await ic.screenshot({ path: 'img/icon-180.png' });
}
console.log('言語', Object.keys(TEXT).length, '問題', bad); await browser.close(); server.kill(); process.exit(bad.length ? 1 : 0);
