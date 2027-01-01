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
  if (!t.post.includes('{t}') || !t.diff.includes('{d}') || t.steps.flat().length !== 6 || !t.early.includes('{m}') || !t.late.includes('{m}') || t.map.length !== 2 || !t.next.includes('{r}') || !t.next.includes('{c}') || !t.series.includes('{p}') || !t.up.includes('{r}') || t.weather.length !== 6 || t.cars.length !== 4 || t.foes.length !== 2 || t.foeTips.length !== 2 || t.stages.length !== 6 || !t.clearRule.includes('{n}') || t.ranks.length !== 6 || t.rules.length !== 6 || !t.rules[3].includes('{d}') || !/\{x\}.*\{s\}|\{s\}.*\{x\}/.test(t.rules[5])) bad.push(k + ' 差し込みが足りない');
}
const phone = await browser.newPage({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });
await phone.goto(url + '?debug'); await phone.waitForSelector('#start:enabled');
for (const k of Object.keys(TEXT)) {
  await phone.evaluate(() => { document.body.dataset.screen = 'title'; }); await phone.selectOption('#lang', k);
  for (const s of ['title', 'how', 'stages', 'ready', 'result', 'total', 'pause']) {
    await phone.evaluate((s) => window.game.demo(s), s);
    const over = await phone.evaluate(() => [...document.querySelectorAll('.screen *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.left < -0.5 || r.right > innerWidth + 0.5 || (e.tagName !== 'SELECT' && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline')); }).map((e) => e.id || e.tagName));
    if (over.length) bad.push(`${k} ${s} はみ出し ${over}`);
    if (s === 'title') { const hit = await phone.evaluate(() => document.querySelector('h1').getBoundingClientRect().bottom > document.querySelector('#start').getBoundingClientRect().top); if (hit) bad.push(k + ' 題名とボタンが重なる'); }
    if (s === 'how' && /mouse|マウス|ratón|滑鼠|Maus/.test(await phone.textContent('#how'))) bad.push(k + ' スマホにPCの操作が出ている');
    if (s === 'result' && await phone.evaluate(() => document.querySelector('#map').clientHeight < 150)) bad.push(k + ' 図が小さすぎる');
    if (s === 'result' || s === 'total' || s === 'stages') { const low = await phone.evaluate((s) => document.querySelector(s === 'total' ? '#toStages' : `#${s} .toTitle`).getBoundingClientRect().bottom > innerHeight, s); if (low) bad.push(k + ' 結果がはみ出す'); }
    if (s !== 'title' || ['ja', 'en', 'de', 'ta', 'ur', 'ar'].includes(k)) await phone.screenshot({ path: `${dir}/${100 * ['title', 'how', 'stages', 'ready', 'result', 'total', 'pause'].indexOf(s) + Object.keys(TEXT).indexOf(k)}-${k}-${s}.png` });
    if (s === 'result' || s === 'total') { // アプリで、広告の帯とやり直しのボタンが出た時
      const tight = await phone.evaluate((s) => { const r = document.documentElement.style, b = document.querySelector('#redo'); r.setProperty('--banner', '50px'); b.hidden = false; b.parentNode.classList.add('offer'); const q = (x) => document.querySelector(x).getBoundingClientRect(), out = [q(s === 'total' ? '#toStages' : '#result .toTitle').bottom > innerHeight - 50, s === 'result' && q('#map').height < 90, s === 'result' && b.scrollWidth > b.clientWidth, s === 'total' && document.querySelector('.card').clientHeight < 150]; return out.some(Boolean) ? out.join() : ''; }, s);
      if (tight) bad.push(`${k} ${s} 広告の帯が出ると入らない ${tight}`); if (s === 'result' && ['ja', 'ta', 'de', 'ru'].includes(k)) await phone.screenshot({ path: `${dir}/950-${k}-banner.png` });
      await phone.evaluate(() => { document.documentElement.style.removeProperty('--banner'); const b = document.querySelector('#redo'); b.hidden = true; b.parentNode.classList.remove('offer'); });
    }
    if (s === 'total' && await phone.evaluate(() => { const e = document.querySelector('#runs li:last-child b').getBoundingClientRect(), c = document.querySelector('.card').getBoundingClientRect(); return e.bottom > c.bottom; })) bad.push(k + ' 6つの記録が見えない');
  }
}
const pc = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'ja-JP' });
await pc.goto(url); await pc.waitForSelector('#start:enabled'); await pc.screenshot({ path: `${dir}/900-pc.png` });
// 小さい画面と横向きで、大事な所が隠れていないか。初めての1戦の案内も
for (const [w, h] of [[320, 568], [360, 640], [844, 390]]) for (const k of ['ja', 'en', 'ru', 'ta', 'ar']) {
  const p = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true }); await p.goto(url + '?debug'); await p.waitForSelector('#start:enabled'); await p.selectOption('#lang', k);
  const low = (x) => p.evaluate((x) => { const b = [...document.querySelectorAll(x)].pop().getBoundingClientRect(); return Math.round(b.bottom - innerHeight); }, x);
  for (const s of ['how', 'total', 'ready']) { await p.evaluate((s) => { window.game.demo(s); document.getElementById('hint').hidden = s !== 'ready'; }, s); if (['ja', 'ta'].includes(k)) await p.screenshot({ path: `${dir}/960-${w}-${k}-${s}.png` }); if (s === 'how' && await low('#steps li') > 0) bad.push(`${w} ${k} 操作の3つが隠れる ${await low('#steps li')}`); if (s === 'total' && await p.evaluate(() => { const c = document.querySelector('#total .card'); return c.scrollHeight > c.clientHeight + 1; })) bad.push(`${w} ${k} 段の説明が隠れる ${await p.evaluate(() => { const c = document.querySelector('#total .card'); return c.scrollHeight - c.clientHeight; })}`); }
  await p.close();
}
const wide = await browser.newPage({ viewport: { width: 740, height: 360 }, hasTouch: true, isMobile: true, locale: 'ja-JP' }); await wide.goto(url + '?debug'); await wide.waitForSelector('#start:enabled'); await wide.screenshot({ path: `${dir}/902-landscape.png` });
for (const s of ['result', 'total']) { await wide.evaluate((s) => window.game.demo(s), s); await wide.screenshot({ path: `${dir}/${s === 'total' ? 904 : 903}-landscape-${s}.png` }); if (await wide.evaluate((s) => [...document.querySelectorAll(`#${s} *`)].some((e) => { const r = e.getBoundingClientRect(); return r.width && (r.bottom > innerHeight + 1 || r.top < -1); }), s)) bad.push('横画面 はみ出し ' + s); }
await pc.click('#openHow'); await pc.screenshot({ path: `${dir}/901-pc-how.png` }); if (!/マウス/.test(await pc.textContent('#how'))) bad.push('PCの操作がない');
if (process.argv.includes('--ogp')) {
  const og = await browser.newPage({ viewport: { width: 1200, height: 630 }, locale: 'ja-JP' });
  await og.goto(url + '?debug'); await og.waitForSelector('#start:enabled');
  await og.evaluate(() => { window.game.still({ turn: 0.6, back: 7.6, up: 2, fov: 46, tilt: 1.6 }); document.querySelectorAll('nav,#lang,#mute').forEach((e) => e.remove());
    const h = document.querySelector('h1'), t = document.querySelector('#title'); t.style.cssText = 'align-items:flex-start;padding:34px 60px'; h.style.cssText = 'margin:0;font-size:136px;text-align:left;line-height:1.1';
    const p = document.createElement('p'); p.textContent = 'One Corner'; p.style.cssText = 'margin:4px 0 auto 8px;font:700 40px/1.2 system-ui;color:#fff;text-shadow:0 2px 14px #0b1c3880'; t.append(p); });
  await og.screenshot({ path: 'img/ogp.png' });
  const ic = await browser.newPage({ viewport: { width: 180, height: 180 } });
  await ic.goto(url + 'img/icon.svg'); await ic.screenshot({ path: 'img/icon-180.png' });
}
console.log('言語', Object.keys(TEXT).length, '問題', bad); await browser.close(); server.kill(); process.exit(bad.length ? 1 : 0);
