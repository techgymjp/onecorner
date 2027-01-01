// node tools/app-images.mjs : Android アプリのアイコン、起動画面、各言語のアプリ名を作り直す（Playwright が必要）
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { TEXT } from '../js/i18n.js';
const { chromium } = createRequire(import.meta.url)('playwright');
const res = 'android/app/src/main/res', browser = await chromium.launch(), page = await browser.newPage();

// 絵は img/icon.svg と同じ。丸や四角に切り抜かれても欠けないよう、道と草を外側まで描いておく
const road = (w, c) => `<path d="M126 400V112A52 52 0 0 0 74 60H-220" fill="none" stroke="${c}" stroke-width="${w}"/>`;
const ground = `<rect x="-400" y="-400" width="980" height="980" fill="#7da24d"/>${road(62, '#fff4dc')}${road(50, '#5b5f66')}`;
const car = '<g transform="translate(108 80) rotate(-42)"><rect x="-13" y="-24" width="26" height="48" rx="7" fill="#fffaf0"/><rect x="-10" y="-9" width="20" height="22" rx="4" fill="#25404c"/><rect x="-13" y="15" width="26" height="6" fill="#f0562b"/></g>';
const FULL = '0 0 180 180', ADAPT = '-41 -51 270 270'; // ADAPT: 中央の3分の2が、必ず見える所
async function draw(file, w, h, box, body, css = '') {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<style>*{margin:0}body{background:transparent}svg{display:block;width:${w}px;height:${h}px;${css}}</style><svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" preserveAspectRatio="xMidYMid slice">${body}</svg>`);
  await page.screenshot({ path: file, omitBackground: true });
}
fs.mkdirSync('assets', { recursive: true }); fs.mkdirSync('docs/store/play', { recursive: true });
await draw('assets/icon-only.png', 1024, 1024, FULL, ground + car); await draw('assets/icon-background.png', 1024, 1024, ADAPT, ground); await draw('assets/icon-foreground.png', 1024, 1024, ADAPT, car);
await draw('docs/store/play/icon-512.png', 512, 512, FULL, ground + car);
for (const [d, k] of Object.entries({ ldpi: 0.75, mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 })) {
  const dir = `${res}/mipmap-${d}`, a = 48 * k, b = 108 * k;
  await draw(`${dir}/ic_launcher.png`, a, a, FULL, ground + car, 'border-radius:18%'); await draw(`${dir}/ic_launcher_round.png`, a, a, FULL, ground + car, 'border-radius:50%');
  await draw(`${dir}/ic_launcher_background.png`, b, b, ADAPT, ground); await draw(`${dir}/ic_launcher_foreground.png`, b, b, ADAPT, car);
}
// 起動画面。題名の画面と同じ空の色に、アイコンの絵を置く
const splash = (w, h) => { const s = Math.min(w, h) * 0.34; return `<rect width="${w}" height="${h}" fill="#4a6ea3"/><svg x="${(w - s) / 2}" y="${(h - s) / 2}" width="${s}" height="${s}" viewBox="${FULL}"><clipPath id="c"><rect width="180" height="180" rx="36"/></clipPath><g clip-path="url(#c)">${ground}${car}</g></svg>`; };
const size = { ldpi: [240, 320], mdpi: [320, 480], hdpi: [480, 800], xhdpi: [720, 1280], xxhdpi: [960, 1600], xxxhdpi: [1280, 1920] };
await draw('assets/splash.png', 2732, 2732, '0 0 2732 2732', splash(2732, 2732)); fs.copyFileSync('assets/splash.png', 'assets/splash-dark.png');
for (const night of ['', 'night-']) for (const [d, [w, h]] of Object.entries(size)) { await draw(`${res}/drawable-port-${night}${d}/splash.png`, w, h, `0 0 ${w} ${h}`, splash(w, h)); await draw(`${res}/drawable-land-${night}${d}/splash.png`, h, w, `0 0 ${h} ${w}`, splash(h, w)); }
await draw(`${res}/drawable/splash.png`, 320, 480, '0 0 320 480', splash(320, 480)); await draw(`${res}/drawable-night/splash.png`, 320, 480, '0 0 320 480', splash(320, 480));

// ホーム画面に出るアプリ名。既定は英語
const code = { id: 'in', 'zh-Hant': 'zh-rTW' };
const xml = (t, more = '') => `<?xml version='1.0' encoding='utf-8'?>\n<resources>\n    <!-- ホーム画面に出るアプリ名。js/i18n.js の題名と同じ（tools/app-images.mjs が作る） -->\n    <string name="app_name">${t}</string>\n    <string name="title_activity_main">${t}</string>\n${more}</resources>\n`;
for (const [k, t] of Object.entries(TEXT)) { const dir = `${res}/values-${code[k] || k}`; fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(`${dir}/strings.xml`, xml(t.title)); }
const base = `${res}/values/strings.xml`, keep = (fs.readFileSync(base, 'utf8').match(/^.*(?:<!-- AdMob|name="(?:package_name|custom_url_scheme|admob_app_id)").*\n/gm) || []).join('');
fs.writeFileSync(base, xml(TEXT.en.title, keep));
await browser.close();
