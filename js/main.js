import { CONFIG } from './config.js';
import { buildTrack } from './track.js';
import { createCar, stepCar } from './physics.js';
import { createScene } from './scene.js';
import { loadArt } from './art.js';
import { loadSound } from './sound.js';
import { createInput } from './input.js';
import { loadBest, saveBest, record, ghostAt } from './ghost.js';
import { createLog, watch, judge, pushOf } from './review.js';
import { drawMap } from './map.js';
import { TEXT, RTL, pickLanguage, keepLanguage } from './i18n.js';

const URL_GAME = 'https://techgymjp.github.io/onecorner/';
const $ = (id) => document.getElementById(id);
const touch = matchMedia('(pointer: coarse)').matches;
let lang = pickLanguage(), T = TEXT[lang], last = null; // last: 結果 { time, diff, best }

// ---- 言葉 ----
const showNote = () => {
  if (!last) return;
  const time = $('time'), note = $('note');
  const v = last.verdict; $('word').textContent = v ? T[v.kind].replace('{m}', v.meters) : '\u00a0';
  time.className = last.time ? '' : 'words'; time.textContent = last.time ? last.time.toFixed(3) : T.gravel;
  note.className = last.best ? 'best' : ''; note.textContent = '';
  if (last.best) note.textContent = T.best;
  else if (last.time) { const [a, b] = T.diff.split('{d}'), n = document.createElement('b'); n.textContent = (last.diff < 0 ? '−' : '+') + Math.abs(last.diff).toFixed(3); note.append(a, n, b); }
};
function speak() {
  T = TEXT[lang]; const html = document.documentElement;
  html.lang = lang; html.dir = RTL.includes(lang) ? 'rtl' : 'ltr'; document.title = T.title;
  document.querySelectorAll('[data-t]').forEach((e) => { e.textContent = T[e.dataset.t]; });
  $('steps').replaceChildren(...T.steps[touch ? 0 : 1].map(([a, b]) => { const li = document.createElement('li'), h = document.createElement('b'); h.textContent = a; li.append(h, b); return li; }));
  $('mapHelp').textContent = T.map[touch ? 0 : 1];
  if (T.titleLines && innerWidth < innerHeight) document.querySelector('h1').textContent = T.titleLines;
  showNote();
}
for (const k in TEXT) $('lang').add(new Option(TEXT[k].name, k, false, k === lang));
$('lang').addEventListener('change', (e) => { lang = e.target.value; keepLanguage(lang); speak(); });
speak();

// ---- 準備。景色も音も、ここで作り終えてから始める ----
const track = buildTrack(), canvas = $('stage');
let view, sound;
try {
  const [art, made] = await Promise.all([loadArt((f) => $('start').style.setProperty('--done', `${Math.round(f * 100)}%`)), loadSound()]);
  view = createScene(canvas, track, touch, art); sound = made;
  view.warmUp();
} catch (e) {
  console.error(e); $('fail').hidden = false; $('fail').textContent = T.fail; throw e;
}
const input = createInput(canvas);
let best = loadBest(), car, prev, path, tick, mode = 'title', clock = 0, stock = 0, frames = [], endAt = 0, raf = 0, log, turn = 0;

const screen = (name) => { document.body.dataset.screen = name; };
const pose = () => ({ x: car.x, y: car.y, a: car.a });

// 題名の後ろに置く、止まった1枚
function still(wide = innerWidth < innerHeight ? { turn: 0.42, back: 12.5, up: 4.2, fov: 60, tilt: -0.6 } : { turn: 0.6, back: 9, up: 2.4, fov: 46, tilt: 1.5 }) {
  car = createCar(track); const p = track.at(track.corner.start + 18, -1.5);
  Object.assign(car, { x: p.x, y: p.y, a: p.a + 0.06, s: track.corner.start + 18, across: 8, v: 30, throttle: 0 });
  const g = track.at(track.corner.start + 27, 0.6); view.reset(); view.draw(pose(), car, { ...g, a: g.a + 0.05, s: track.corner.start + 27 }, 0, wide);
}
function toTitle() { mode = 'title'; cancelAnimationFrame(raf); raf = 0; input.end(); sound?.hush(0.1); screen('title'); still(); }

let starting = false;
async function run() {
  if (!sound || starting) return;
  starting = true; await sound.wake(); starting = false;
  // 前の走りがもたついていたら、画面を軽くする
  if (frames.length > 90) { const f = [...frames].sort((a, b) => a - b); if (f[f.length >> 1] > 19.5) view.lighten(); }
  frames = [];
  car = createCar(track); prev = pose(); path = []; tick = 0; stock = 0; last = null; mode = 'run'; log = createLog(); turn++;
  view.reset(); input.begin(); sound.play(); screen('run');
  clock = performance.now(); if (!raf) raf = requestAnimationFrame(frame);
}

function finish() {
  mode = 'after'; input.end(); endAt = performance.now();
  if (car.outcome === 'finish') {
    const time = Math.round(car.finishTime * 1000) / 1000, isBest = !best || time < best.time;
    last = { time, diff: best ? time - best.time : 0, best: isBest };
    if (isBest) { rival = best; best = { time, path, push: car.pushS }; saveBest(best); }
  } else last = { time: 0 };
  sound.hush(0.5); showNote(); screen('result'); chart(); review(turn, { ...car });
}
const chart = () => { const v = last?.verdict; drawMap($('map'), track, { mine: path, past: rival?.path, push: car.pushS, pastPush: rival && pushOf(rival, track), target: v?.target }); };
// 一言を決める計算。少しずつ進めて、画面を止めない
async function review(mine, end) {
  const work = judge(log, end, track);
  for (let r, t = performance.now(); ;) {
    r = work.next(); if (r.done) { if (mine === turn && mode === 'after') { last.verdict = r.value; showNote(); chart(); } return; }
    if (performance.now() - t > 5) { await new Promise((f) => setTimeout(f)); if (mine !== turn) return; t = performance.now(); }
  }
}
let rival = best; // いっしょに走っている相手（記録を更新しても、その走りの間は替えない）

function frame(now) {
  raf = 0;
  const gap = now - clock; clock = now;
  if (mode === 'title') return;
  if (mode === 'run' && gap < 250) frames.push(gap);
  const dt = Math.min(0.1, gap / 1000); stock += dt;
  while (stock >= CONFIG.step) {
    stock -= CONFIG.step; prev = pose();
    if (mode === 'run') {
      if (tick % CONFIG.ghostEvery === 0) record(path, car);
      if (tick === 0) rival = best;
      watch(log, car, input.state); stepCar(car, input.state, track); tick++;
      if (car.phase === 'gas' && !car.told) { car.told = true; navigator.vibrate?.(18); }
      if (car.outcome) finish();
    } else if (car.outcome === 'finish' && car.v > 4) { // ゴールの後は、流して止まる
      car.v = Math.max(3, car.v - 13 * CONFIG.step); car.throttle = 0; car.across = 0;
      car.x += Math.cos(car.a) * car.v * CONFIG.step; car.y += Math.sin(car.a) * car.v * CONFIG.step; car.s += car.v * CONFIG.step; car.t += CONFIG.step;
    }
  }
  const k = stock / CONFIG.step, mix = (a, b) => a + (b - a) * k;
  view.draw({ x: mix(prev.x, car.x), y: mix(prev.y, car.y), a: mix(prev.a, car.a) }, car, rival && ghostAt(rival, Math.max(0, car.t - CONFIG.step * (1 - k))), dt);
  sound.update(car, dt);
  // 止まったら描くのをやめて、電池を休ませる
  if (mode === 'after' && now - endAt > 6500) return;
  raf = requestAnimationFrame(frame);
}

// ---- 画面のボタン ----
$('start').addEventListener('click', run);
$('openHow').addEventListener('click', () => { screen('how'); $('how').scrollTop = 0; });
$('closeHow').addEventListener('click', () => screen('title'));
$('toTitle').addEventListener('click', (e) => { e.stopPropagation(); toTitle(); });
$('result').addEventListener('click', () => { if (performance.now() - endAt > 350) run(); });

const words = () => `${last?.time ? T.post.replace('{t}', last.time.toFixed(3)) : T.postOff}\n#techgym`;
$('share').addEventListener('click', async (e) => {
  e.stopPropagation(); const text = words();
  if (touch && navigator.share) { try { await navigator.share({ text, url: URL_GAME }); return; } catch (err) { if (err.name === 'AbortError') return; } }
  const t = encodeURIComponent(text), u = encodeURIComponent(URL_GAME);
  $('shX').href = `https://x.com/intent/post?text=${t}&url=${u}`;
  $('shLine').href = `https://line.me/R/share?text=${encodeURIComponent(`${text}\n${URL_GAME}`)}`;
  $('shFb').href = `https://www.facebook.com/sharer/sharer.php?u=${u}`;
  $('shCopy').textContent = T.copy; $('shareBox').showModal();
});
$('shCopy').addEventListener('click', async () => { try { await navigator.clipboard.writeText(`${words()}\n${URL_GAME}`); $('shCopy').textContent = T.copied; } catch { /* 許可がない時は何もしない */ } });
$('shClose').addEventListener('click', () => $('shareBox').close());
$('shareBox').addEventListener('click', (e) => { if (e.target === $('shareBox')) $('shareBox').close(); });

addEventListener('resize', () => { view.resize(); speak(); if (mode === 'title') still(); if (mode === 'after') chart(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (mode === 'run') toTitle(); else sound?.hush(0.05); } });
document.addEventListener('gesturestart', (e) => e.preventDefault());

still();
$('start').disabled = false;
if (new URLSearchParams(location.search).has('debug')) window.game = { get car() { return car; }, get best() { return best; }, get mode() { return mode; }, still, track, view, sound };
