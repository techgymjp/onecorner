// node tools/app.mjs <保存先> : www/（npm run build:app の中身）を、ニセモノの Capacitor と AdMob で動かし、広告を出す場面、戻るボタン、止めた走りの続きを確かめる
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const dir = process.argv[2] || '.', port = 8100 + (process.pid % 800), url = `http://127.0.0.1:${port}/`, bad = [];
const server = spawn('python3', ['-m', 'http.server', String(port), '-d', 'www'], { stdio: 'ignore' }); await wait(700);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const open = async (opt = {}) => {
  const ctx = await browser.newContext({ ...devices['Pixel 7'], viewport: { width: 360, height: 640 }, deviceScaleFactor: 1, locale: 'ja-JP' }), page = await ctx.newPage();
  page.on('pageerror', (e) => bad.push(e.message)); page.on('console', (m) => m.type() === 'error' && bad.push(m.text())); page.on('requestfailed', (r) => bad.push('読めない ' + r.url()));
  await page.addInitScript((opt) => {
    const on = {}, log = window.log = [], fire = window.fire = (k, v) => (on[k] || []).forEach((f) => f(v)), later = (f, t = 60) => setTimeout(f, t);
    const AdMob = {
      addListener: (k, f) => (on[k] ||= []).push(f), initialize: async () => {}, requestConsentInfo: async () => ({ status: 'OBTAINED', canRequestAds: true, privacyOptionsRequirementStatus: opt.eu ? 'REQUIRED' : 'NOT_REQUIRED' }), showPrivacyOptionsForm: async () => { log.push('同意'); },
      prepareInterstitial: async () => { if (opt.offline) throw new Error('offline'); }, prepareRewardVideoAd: async () => { if (opt.offline) throw new Error('offline'); },
      showInterstitial: async () => { log.push('全画面'); later(() => fire('interstitialAdDismissed')); }, showRewardVideoAd: async () => { log.push('リワード'); fire('onRewardedVideoAdShowed'); later(() => { if (!window.skip) fire('onRewardedVideoAdReward'); fire('onRewardedVideoAdDismissed'); }); },
      showBanner: async () => { document.documentElement.dataset.ad = 'on'; fire('bannerAdSizeChanged', { width: 320, height: 50 }); }, hideBanner: async () => { document.documentElement.dataset.ad = 'off'; }, resumeBanner: async () => { document.documentElement.dataset.ad = 'on'; },
    };
    window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: { AdMob, App: { addListener: (k, f) => (on[k] ||= []).push(f), exitApp: () => log.push('終了') }, Share: { share: async (o) => { window.shared = o; } } } };
    addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = 'html[data-ad=on]::after{content:"広告";position:fixed;z-index:9;bottom:0;left:20px;width:320px;height:50px;background:#ccc;text-align:center}'; document.head.append(s); });
  }, opt);
  await page.goto(url); await page.waitForSelector('#start:enabled'); await wait(150); return page;
};
const on = (p, name, ms = 60000) => p.waitForFunction((n) => document.body.dataset.screen === n, name, { timeout: ms });
const ads = (p) => p.evaluate(() => log.splice(0).join()), strip = (p) => p.evaluate(() => document.documentElement.dataset.ad), back = (p) => p.evaluate(() => fire('backButton'));
const want = (what, got, should) => { if (got !== should) bad.push(`${what}: ${got}（正しくは ${should}）`); };
const finger = (p, type, y = 330) => p.evaluate(([t, y]) => document.getElementById('stage').dispatchEvent(new PointerEvent(t, { pointerId: 5, pointerType: 'touch', clientX: 200, clientY: y, bubbles: true, cancelable: true, isPrimary: true })), [type, y]);
const fits = async (p, name) => { await wait(120); const low = await p.evaluate((n) => { const b = [...document.querySelectorAll(`#${n} button, #${n} .card`)].filter((e) => e.offsetWidth).map((e) => e.getBoundingClientRect().bottom); return Math.max(...b) - (innerHeight - 50); }, name); if (low > 0) bad.push(`${name} 広告とボタンが重なる ${low}`); };

await Promise.all([(async () => { // ふつうに遊ぶ
  const p = await open({ eu: true });
  want('確認用の仕組みがアプリに残っている', await p.evaluate(() => typeof window.game), 'undefined');
  want('タイトルの帯', await strip(p), 'on'); await fits(p, 'title'); await p.screenshot({ path: `${dir}/app-1-title.png` });
  await p.tap('#openHow'); await on(p, 'how'); want('広告の設定', await p.isVisible('#adSet'), true); await p.evaluate(() => { document.getElementById('how').scrollTop = 1e5; }); await wait(200); await p.screenshot({ path: `${dir}/app-2-how.png` });
  await p.tap('#adSet'); want('同意の画面', await ads(p), '同意'); await back(p); await on(p, 'title'); want('遊び方から戻る', await ads(p), '全画面');
  await p.tap('#start'); await on(p, 'stages'); await wait(100); want('ステージ選びの帯', await strip(p), 'off'); await back(p); await on(p, 'title'); want('ステージ選びから戻る', await ads(p), '');
  await p.tap('#start'); await on(p, 'stages'); await p.tap('#stageList button'); await on(p, 'ready'); want('始める', await ads(p), '全画面'); await p.screenshot({ path: `${dir}/app-3-ready.png` });
  await on(p, 'run'); await wait(100); want('走行中の帯', await strip(p), 'off');
  // ブレーキの途中で、別のアプリへ切り替える
  await finger(p, 'pointerdown'); await wait(200); await p.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await on(p, 'pause', 3000); want('ポーズの広告', await ads(p), ''); await p.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); }); await wait(300); want('ポーズの帯', await strip(p), 'on'); await p.screenshot({ path: `${dir}/app-4-pause.png` });
  await p.tap('#resume'); await on(p, 'hold'); want('続ける', await ads(p), '全画面'); await wait(700); want('触れるまで動かない', await p.evaluate(() => document.body.dataset.screen), 'hold'); await p.screenshot({ path: `${dir}/app-5-hold.png` });
  await finger(p, 'pointerdown'); await on(p, 'run', 2000); await wait(300); await finger(p, 'pointercancel'); await on(p, 'pause', 2000); // 端末が指を取り上げた時
  await back(p); await on(p, 'hold'); await finger(p, 'pointerdown', 330); await on(p, 'run'); await finger(p, 'pointermove', 560); await ads(p);
  await wait(2500); await finger(p, 'pointerup'); await on(p, 'result'); // 強く踏んで離しただけ。曲がらないので砂利で止まる
  want('1戦目の終わり', await ads(p), ''); want('やり直しの案内は、少し待つ', await p.isVisible('#redo'), false); await wait(2600); want('やり直しの案内', await p.isVisible('#redo'), true); await fits(p, 'result'); await p.screenshot({ path: `${dir}/app-6-redo.png` });
  const sky = await p.textContent('#next'); await p.tap('#redo'); await on(p, 'run'); want('やり直し', await ads(p), 'リワード');
  await on(p, 'result'); want('やり直しても同じ回', await p.textContent('#next'), sky); await back(p); await on(p, 'pause', 2000); await back(p); await on(p, 'result', 5000); await ads(p);
  await wait(2600); await p.evaluate(() => { window.skip = true; }); await p.tap('#redo'); await on(p, 'run'); want('途中で閉じた広告', await ads(p), 'リワード');
  for (let i = 1; i < 6; i++) { await on(p, 'result'); want(`${i + 1}戦目の広告`, await ads(p), ''); await wait(450); await p.tap('#time'); if (i < 5) await on(p, 'run'); }
  await on(p, 'total'); await fits(p, 'total'); want('やり直しの回数', /やり直し 1回/.test(await p.textContent('#cleared')), true); await p.screenshot({ path: `${dir}/app-7-total.png` });
  await p.tap('#share'); const s = await p.evaluate(() => window.shared); want('シェア', s.url === 'https://techgymjp.github.io/onecorner/' && /#techgym/.test(s.text) && /やり直し 1回/.test(s.text), true); console.log(JSON.stringify(s));
  await p.tap('#again'); await on(p, 'ready'); want('もう一度', await ads(p), '全画面'); await back(p); await on(p, 'title'); want('タイトルへ', await ads(p), '全画面'); await wait(3000); want('タイトルのまま', await p.evaluate(() => document.body.dataset.screen), 'title');
  await back(p); want('タイトルで戻る', await ads(p), '終了');
})(), (async () => { // 電波がない所
  const p = await open({ offline: true }), t = Date.now(); await p.tap('#start'); await on(p, 'stages'); await p.tap('#stageList button'); await on(p, 'ready', 2000); console.log('電波なしで始まるまで', Date.now() - t, 'ms');
  await on(p, 'result'); await wait(2600); want('電波なしのやり直し', await p.isVisible('#redo'), false); want('電波なしの広告', await ads(p), ''); await on(p, 'run', 6000);
})()]).catch((e) => bad.push(String(e)));
console.log('アプリ', '問題', bad); await browser.close(); server.kill(); process.exit(bad.length ? 1 : 0);
