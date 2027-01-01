// node tools/listing.mjs : Google Play の掲載文（20か国語）を tools/store/*.mjs から組み立て、docs/store/listings/ に書き出す。文字数も確かめる
import fs from 'node:fs';
import { TEXT } from '../js/i18n.js';
import { CONFIG } from '../js/config.js';
export const CODE = { ja: 'ja-JP', en: 'en-US', es: 'es-ES', pt: 'pt-BR', de: 'de-DE', fr: 'fr-FR', it: 'it-IT', ko: 'ko-KR', 'zh-Hant': 'zh-TW', id: 'id', ru: 'ru-RU', vi: 'vi', tr: 'tr-TR', th: 'th', ar: 'ar', hi: 'hi-IN', bn: 'bn-BD', ur: 'ur', sw: 'sw', ta: 'ta-IN' };
if (process.argv[1].endsWith('listing.mjs')) {
  const src = {}, out = {}, bad = [], R = CONFIG.rank;
  for (const f of fs.readdirSync(new URL('store/', import.meta.url)).sort()) Object.assign(src, (await import(`./store/${f}`)).default);
  fs.mkdirSync('docs/store/listings', { recursive: true });
  for (const [k, T] of Object.entries(TEXT)) {
    const c = CODE[k], L = src[c]; if (!L) { bad.push(c + ' がない'); continue; }
    const cjk = ['ja', 'ko', 'zh-Hant'].includes(k), dot = k === 'ja' || k === 'zh-Hant' ? '・' : '• ', sep = k === 'ja' || k === 'zh-Hant' ? '：' : ': ', gap = k === 'zh-Hant' || k === 'ja' ? '' : ' ';
    const head = (i) => `■ ${L.h[i]}`, need = (i) => T.rules[i].replace('{d}', R.near).replace('{s}', R.same).replace('{x}', R.times), list = (a) => a.map((x) => dot + x).join('\n'), line = (a) => a.join(k === 'ja' || k === 'zh-Hant' ? '、' : ['ar', 'ur'].includes(k) ? '، ' : ', ');
    const full = [L.p[0],
      head(0), list(T.steps[0].map(([a, b]) => a + sep + b)), L.p[1], [T.tip, T.off].join(gap),
      head(1), T.stages.map((s, i) => `${i + 1}. ${s}`).join('\n'), L.p[2],
      head(2), `${T.sky}${sep}${line(T.weather)}\n${T.car}${sep}${line(T.cars)}`, T.series.replace('{p}', CONFIG.series.gravel), L.p[3],
      head(3), T.foe, list(T.foes.map((f, i) => f + sep + T.foeTips[i])), T.clearRule.replace('{n}', CONFIG.series.clear), L.p[4],
      head(4), [T.map[0], T.ghost].join(gap), L.p[5],
      head(5), T.ranks.map((r, i) => `${i + 1}. ${r}${sep}${need(i)}`).join('\n'), L.p[6],
      head(6), L.p[7],
      head(7), L.q.map(([a, b]) => `${a}\n${b}`).join('\n\n'), L.e].join('\n\n').replace(/(^■ .*)\n\n/gm, '$1\n');
    out[c] = { title: L.t, short: L.s, full }; fs.writeFileSync(`docs/store/listings/${c}.txt`, `${L.t}\n\n${L.s}\n\n${full}\n`);
    const n = (s) => [...s].length; console.log(c.padEnd(6), n(L.t), n(L.s), n(full));
    if (L.t.length > 30 || L.s.length > 80 || full.length > 4000 || n(full) < 3300) bad.push(`${c} 文字数 ${L.t.length} ${L.s.length} ${full.length}`);
    if (!L.t.startsWith(T.title)) bad.push(c + ' 題名がゲームと違う'); if (L.h.length !== 8 || L.p.length !== 8) bad.push(c + ' 段落の数');
    if (/F1|Formula ?1|No\.? ?1|\p{Extended_Pictographic}|suzuka|鈴鹿|スプーン/iu.test(L.t + L.s + full)) bad.push(c + ' 使えない言葉');
  }
  fs.writeFileSync('docs/store/listings/listings.json', JSON.stringify(out, null, 2) + '\n'); console.log('問題', bad); process.exit(bad.length ? 1 : 0);
}
