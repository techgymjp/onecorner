import { CONFIG } from './config.js';
import { buildTrack } from './track.js';
import { createCar, stepCar, makeRule } from './physics.js';
import { createScene } from './scene.js';
import { loadArt, loadSky } from './art.js';
import { loadSound } from './sound.js';
import { createInput } from './input.js';
import { loadBest, saveBest, record } from './ghost.js';
import { drive } from './driver.js';
import { MODELS } from './models.js';
import { FOES } from './foes.js';
import { makeFoe, createFoe, stepFoe, duel } from './foe.js';
import { loadRank, saveRank, climb, inARow, makeSeries, totalOf, loadTotal, saveTotal, bestTotal, loadClear, saveClear, isOpen, isClear } from './progress.js';
import { createLog, watch, judge, pushOf } from './review.js';
import { drawMap, drawShape } from './map.js';
import { Ads } from './ads.js';
import { NATIVE, plugin } from './native.js';
import { APP_VERSION } from './build-info.js';
import { TEXT, RTL, pickLanguage, keepLanguage } from './i18n.js';

const URL_GAME = 'https://techgymjp.github.io/onecorner/';
const $ = (id) => document.getElementById(id);
const touch = matchMedia('(pointer: coarse)').matches;
let lang = pickLanguage(), T = TEXT[lang], last = null; // last: 結果 { time, diff, best }

// ---- 条件（天気と車）。1回のゲームの始めに、ランダムで決まる ----
const SKIES = Object.keys(CONFIG.weather), CARS = Object.keys(CONFIG.cars), R = CONFIG.rank;
const STAGES = CONFIG.stages, tracks = STAGES.map(buildTrack); let stage = 0, track = tracks[0], done = loadClear();
let set = { weather: 'day', car: 'normal', foe: 'dive', power: 1 }, rule, model, foeRun, best, standing = loadRank(), series = null;
function prepare() {
  rule = makeRule(track, set.weather, set.car); best = loadBest(rule.key);
  const path = [], r = drive(MODELS[rule.key], { track, rule, path, record }); model = { path, time: Math.round(r.time * 1000) / 1000 }; foeRun = makeFoe(track, rule, FOES[rule.key][set.foe], set.foe, set.power);
}
prepare();

// ---- 言葉 ----
const stageName = (i = stage) => `${T.stage} ${i + 1}  ${T.stages[i]}`;
const carName = (c) => T.cars[CARS.indexOf(c)], skyName = (w) => T.weather[SKIES.indexOf(w)], KINDS = ['dive', 'wait'];
const foeTag = (kind) => { const e = document.createElement('span'); e.className = `foe ${kind}`; e.textContent = T.foes[KINDS.indexOf(kind)]; return e; };
const need = (i) => T.rules[i].replace('{d}', R.near).replace('{s}', R.same).replace('{x}', R.times);
const nextText = (r) => `${T.next.replace('{r}', T.ranks[r]).replace('{c}', need(r))}${r === 5 ? ` (${inARow(standing.run)}/${R.times})` : ''}`;
const bold = (text) => { const b = document.createElement('b'); b.textContent = text; return b; };
// いまの段（0/6 の形）と、次の段になる条件
const showRank = () => document.querySelectorAll('.standing').forEach((e) => {
  const r = standing.rank, s = document.createElement('span'); s.textContent = r < 6 ? nextText(r) : ''; e.replaceChildren(bold(`${T.rank} ${r}/6${r ? ` ${T.ranks[r - 1]}` : ''}`), s);
});
const putGap = (e, isBest, diff) => {
  e.className = isBest ? 'best' : ''; e.textContent = isBest ? T.best : '';
  if (!isBest && diff !== null) { const [a, b] = T.diff.split('{d}'), n = bold((diff < 0 ? '−' : '+') + Math.abs(diff).toFixed(3)); e.append(a, n, b); }
};
function showReady() { if (!series) return; $('count').textContent = `${T.stage} ${stage + 1}`; $('stageName').textContent = T.stages[stage]; $('carName').textContent = carName(series.car); $('skyName').textContent = `${series.i + 1}/${series.order.length}  ${skyName(series.order[series.i])}`; $('foeName').replaceChildren(foeTag(series.foes[series.i])); }
function showStages() {
  $('stageList').replaceChildren(...STAGES.map((st, i) => {
    const b = document.createElement('button'), c = document.createElement('canvas'), n = document.createElement('span'), t = document.createElement('small'), open = isOpen(i, done), sum = bestTotal(tracks[i].key); b.disabled = !open;
    b.className = done.includes(st.id) ? 'done' : ''; n.textContent = `${i + 1}. ${T.stages[i]}`; t.textContent = sum ? sum.toFixed(3) : ''; b.append(c, n, t); b.addEventListener('click', () => newGame(i)); return b;
  }));
  if (document.body.dataset.screen === 'stages') [...$('stageList').children].forEach((b, i) => drawShape(b.firstChild, tracks[i], b.disabled ? '#14282f59' : b.className ? '#1c7480' : '#14282f'));
}
const score = () => `${T.win} ${series.wins.filter(Boolean).length}/${series.wins.length}${series.redone ? ` / ${T.redone.replace('{n}', series.redone)}` : ''}`;
function showTotal() {
  if (!series?.sum) return;
  $('totalHead').textContent = `${T.stages[stage]} — ${carName(series.car)}`; $('sum').textContent = series.sum.toFixed(3); putGap($('totalNote'), series.best, series.diff);
  const won = document.createElement('span'); won.textContent = score(); $('cleared').replaceChildren(won, ...(series.cleared ? [bold(T.clear)] : [])); const more = done.includes(STAGES[stage].id) && stage + 1 < STAGES.length; $('forward').hidden = !more; $('again').className = more ? 'sub' : 'main'; const row = $('share').parentNode; row.classList.toggle('three', more); if (more) row.prepend($('again')); else row.before($('again'));
  $('runs').replaceChildren(...series.runs.map((t, i) => { const li = document.createElement('li'), a = document.createElement('span'); a.textContent = skyName(series.order[i]); li.append(a, bold(`${t ? (series.wins[i] ? '✓ ' : '') : '✕ '}${(t || CONFIG.series.gravel).toFixed(3)}`)); li.className = t ? (series.wins[i] ? 'won' : '') : 'off'; li.title = t ? T[series.wins[i] ? 'win' : 'lose'] : T.gravel; return li; }));
}
const showNote = () => {
  if (!last) return;
  const time = $('time'), note = $('note');
  const v = last.verdict; $('word').textContent = v ? T[v.kind].replace('{m}', v.meters) : '\u00a0';
  time.className = last.time ? '' : 'words'; time.textContent = last.time ? last.time.toFixed(3) : T.gravel;
  $('up').replaceChildren(...(last.up ? [bold(`${T.up.replace('{r}', T.ranks[standing.rank - 1])} (${standing.rank}/6)`)] : []));
  if (last.time) putGap(note, last.best, last.diff); else { note.className = ''; note.textContent = ''; }
  const d = $('duel'), b = last.behind; d.className = last.win ? 'win' : ''; d.replaceChildren(T[last.win ? 'win' : 'lose'], ...(b === null ? [] : [bold(`${b < 0 ? '−' : '+'}${Math.abs(b).toFixed(3)}`)]));
  const n = series.i + 1, of = series.order.length, more = n < of, a = document.createElement('span'); a.textContent = more ? `${T.go}  ${n + 1}/${of}  ${skyName(series.order[n])}` : T.total; $('next').replaceChildren(a, ...(more ? [foeTag(series.foes[n])] : []));
};
function speak() {
  T = TEXT[lang]; const html = document.documentElement;
  html.lang = lang; html.dir = RTL.includes(lang) ? 'rtl' : 'ltr'; document.title = T.title;
  document.querySelectorAll('[data-t]').forEach((e) => { e.textContent = T[e.dataset.t]; });
  $('steps').replaceChildren(...T.steps[touch ? 0 : 1].map(([a, b]) => { const li = document.createElement('li'), h = document.createElement('b'); h.textContent = a; li.append(h, b); return li; }));
  $('holdHelp').textContent = T.steps[touch ? 0 : 1][0][0]; $('policy').href = `https://techgym.jp/privacy-policy${lang === 'ja' ? '' : '-en'}/`;
  $('mapHelp').textContent = T.map[touch ? 0 : 1];
  $('ranks').replaceChildren(...T.ranks.map((n, i) => { const li = document.createElement('li'); li.append(bold(`${i + 1}. ${n}`), need(i)); return li; }));
  $('foeList').replaceChildren(...KINDS.map((k, i) => { const li = document.createElement('li'); li.append(foeTag(k), T.foeTips[i]); return li; }));
  $('seriesHelp').textContent = T.series.replace('{p}', CONFIG.series.gravel);
  if (T.titleLines && innerWidth < innerHeight) document.querySelector('h1').textContent = T.titleLines;
  $('clearHelp').textContent = T.clearRule.replace('{n}', CONFIG.series.clear); $('mute').setAttribute('aria-label', T.sound);
  showStages(); showRank(); showReady(); showTotal(); showNote();
}
for (const k in TEXT) $('lang').add(new Option(TEXT[k].name, k, false, k === lang));
$('lang').addEventListener('change', (e) => { lang = e.target.value; keepLanguage(lang); speak(); });
speak();

// ---- 準備。景色も音も、ここで作り終えてから始める ----
const canvas = $('stage');
let view, sound, art; const skies = {};
try {
  const many = Promise.all(SKIES.map(async (w) => { skies[w] = await loadSky(w); }));
  const [pics, made] = await Promise.all([loadArt((f) => $('start').style.setProperty('--done', `${Math.round(f * 100)}%`)), loadSound(), many]);
  art = pics; sound = made; build();
  for (const w of [...SKIES].reverse()) view.setWeather(w, skies[w]); // 映り込みを先に作っておく。最後は昼
  view.setCar(set.car); view.setFoe(set.foe); view.warmUp();
} catch (e) {
  console.error(e); $('fail').hidden = false; $('fail').textContent = T.fail; throw e;
}
// ステージの景色を作る。前の景色は、新しい方ができてから片づける
function build() { const old = view; view = createScene(canvas, track, touch, art, old); old?.dispose(); }
function setStage(i) { if (i === stage) return; stage = i; track = tracks[i]; build(); view.setWeather(set.weather, skies[set.weather]); view.warmUp(); }
const input = createInput(canvas, () => halt());
let forced = null; // 確認用。車と順番を決めておく
let car, foe, prev, path, tick, mode = 'title', clock = 0, stock = 0, frames = [], endAt = 0, raf = 0, log, turn = 0;

const CALM = ['title', 'how', 'pause', 'result', 'total']; // 広告の帯を出してよい画面。走っている間は出さない
const screen = (name) => { document.body.dataset.screen = name; sound?.scene(name === 'hold' ? 'run' : name); Ads.banner(CALM.includes(name)); };
// アプリでは、始める時、タイトルへ戻る時、止めた走りを続ける時に、全画面の広告をはさむ。6戦の途中には出さない
let busy = false;
async function withAd(go) { if (busy) return; busy = true; clearTimeout(timer); try { await Ads.interstitial(); } finally { busy = false; } go(); }
const pose = () => ({ x: car.x, y: car.y, a: car.a });

const nth = (i) => ({ weather: series.order[i], car: series.car, foe: series.foes[i], power: CONFIG.foe.power[i] });
function choose(to) { set = { foe: 'dive', power: 1, ...to }; prepare(); view.setWeather(to.weather, skies[to.weather]); view.setCar(to.car); view.setFoe(to.foe); sound.setWeather(to.weather); rival = best; }

// 題名の後ろに置く、止まった1枚
function still(wide = innerWidth < innerHeight ? { turn: 0.42, back: 12.5, up: 4.2, fov: 60, tilt: -0.6 } : { turn: 0.6, back: 9, up: 2.4, fov: 46, tilt: 1.5 }) {
  car = createCar(track, rule); const p = track.at(track.corner.start + 18, -1.5);
  Object.assign(car, { x: p.x, y: p.y, a: p.a + 0.06, s: track.corner.start + 18, across: 8, v: 30, throttle: 0 });
  const g = track.at(track.corner.start + 27, 0.6); view.reset(); view.draw(pose(), car, { ...g, a: g.a + 0.05, brake: 1 }, 0, wide);
}
function toTitle() { clearTimeout(timer); halted = null; $('hint').hidden = true; series = null; mode = 'title'; cancelAnimationFrame(raf); raf = 0; input.end(); sound?.hush(0.1); screen('title'); still(); }

// 何もしなくても次へ進む。触れれば、すぐ進む
let timer = 0;
function soon(ms, go) { clearTimeout(timer); timer = setTimeout(go, ms); }
let starting = false;
function newGame(i = stage) { if (sound && !starting) withAd(() => begin(i)); }
async function begin(i) {
  starting = true; await sound.wake(); cancelAnimationFrame(raf); raf = 0; sound.hush(0.05);
  series = forced ? { i: 0, runs: [], wins: [], foes: forced.order.map((_, i) => KINDS[i % 2]), ...forced } : makeSeries();
  const same = i === stage; stage = i; showReady(); mode = 'ready'; screen('ready');
  if (!same) { stage = -1; await new Promise((r) => setTimeout(r, 40)); setStage(i); } // 名前を出してから、景色を作る
  starting = false; choose(nth(0)); still(); endAt = performance.now(); soon(CONFIG.series.intro, run);
}
function goOn() {
  if (mode !== 'after' || redoing || busy) return;
  clearTimeout(timer);
  if (++series.i < series.order.length) { choose(nth(series.i)); run(); return; }
  const sum = totalOf(series.runs), was = loadTotal(track.key, series.car); Object.assign(series, { sum, best: series.runs.some(Boolean) && (!was || sum < was), diff: was ? sum - was : null }); if (series.best) saveTotal(track.key, series.car, sum);
  series.cleared = isClear(series.wins); if (series.cleared && !done.includes(STAGES[stage].id)) { done = [...done, STAGES[stage].id]; saveClear(done); }
  mode = 'total'; cancelAnimationFrame(raf); raf = 0; showTotal(); showRank(); screen('total');
}
function run() {
  clearTimeout(timer);
  // 前の走りがもたついていたら、画面を軽くする
  if (frames.length > 90) { const f = [...frames].sort((a, b) => a - b); if (f[f.length >> 1] > 19.5) view.lighten(); }
  frames = [];
  $('hint').hidden = taught; car = createCar(track, rule); foe = createFoe(foeRun, track); prev = pose(); path = []; tick = 0; stock = 0; last = null; mode = 'run'; log = createLog(); turn++;
  view.reset(); input.begin(); sound.play(); screen('run');
  clock = performance.now(); if (!raf) raf = requestAnimationFrame(frame);
}

// ---- 走りを止める。戻るボタン、別のアプリへの切り替え、指が途切れた時 ----
let halted = null; // 止めた時の場面
function halt() {
  if (mode !== 'run' && mode !== 'hold' && mode !== 'after') return;
  clearTimeout(timer); halted = mode === 'after' ? 'after' : 'run'; mode = 'pause'; cancelAnimationFrame(raf); raf = 0; input.end(); sound.hush(0.03); $('next').getAnimations().forEach((a) => a.cancel()); $('hint').hidden = true; screen('pause');
}
function roll() { mode = 'run'; $('hint').hidden = taught || car.phase === 'gas'; prev = pose(); sound.play(); screen('run'); clock = performance.now(); if (!raf) raf = requestAnimationFrame(frame); }
function goBack() {
  if (mode !== 'pause') return;
  if (halted === 'after') { mode = 'after'; endAt = performance.now(); screen('result'); chart(); if (last && !last.verdict) review(turn, { ...car }); count(); return; }
  input.begin(); stock = 0;
  // ブレーキの途中で止めた時は、指が触れるまで動かさない（動かすと、離したことになってしまう）
  if (car.phase === 'brake') { mode = 'hold'; screen('hold'); return; }
  mode = 'hold'; screen('run'); soon(600, roll);
}
canvas.addEventListener('pointerdown', () => { if (mode === 'hold' && car.phase === 'brake' && input.state.touching) roll(); });

// ---- 負けた走りのやり直し。アプリだけ。広告を最後まで見た時だけ、同じ天気と同じ敵でもう一度 ----
let redoing = false;
const canRedo = () => Ads.canReward && !last.win && (series.redone || 0) < CONFIG.redo.max;
// 結果の画面で、次へ進むまでの時間を数える
function count() {
  const offer = canRedo(), ms = offer ? CONFIG.redo.after + CONFIG.redo.wait : CONFIG.series.pause, b = $('redo');
  b.hidden = !offer; b.parentNode.classList.toggle('offer', offer); b.disabled = false; b.classList.toggle('wait', offer); if (offer) setTimeout(() => b.classList.remove('wait'), CONFIG.redo.after); // 負けた様子を見届けてから出す
  const bar = $('next'); bar.getAnimations().forEach((a) => a.cancel()); bar.animate([{ backgroundSize: '0% 100%' }, { backgroundSize: '100% 100%' }], { duration: ms, fill: 'forwards' }); soon(ms, goOn);
}
async function redo() {
  if (mode !== 'after' || redoing) return;
  redoing = true; clearTimeout(timer); $('next').getAnimations().forEach((a) => a.cancel()); $('redo').disabled = true;
  const got = await Ads.rewarded(); redoing = false;
  if (mode !== 'after') return;
  if (got !== 'rewarded') { goOn(); return; } // 途中で閉じた時、出せなかった時は、そのまま次へ
  series.runs.pop(); series.wins.pop(); series.redone = (series.redone || 0) + 1; choose(nth(series.i)); run();
}

// 初めての1戦だけ、走っている画面に操作を出す
let taught = standing.rank > 0; try { taught ||= !!localStorage.getItem('onecorner.taught'); } catch { /* 残せない端末でも遊べる */ }
function finish() {
  $('hint').hidden = taught = true; try { localStorage.setItem('onecorner.taught', '1'); } catch { /* 残せない端末でも遊べる */ }
  mode = 'after'; input.end(); endAt = performance.now();
  if (car.outcome === 'finish') {
    const time = Math.round(car.finishTime * 1000) / 1000, isBest = !best || time < best.time;
    last = { time, diff: best ? time - best.time : 0, best: isBest };
    if (isBest) { rival = best; best = { time, path, push: car.pushS }; saveBest(rule.key, best); }
  } else last = { time: 0 };
  last.behind = duel(foe, last.time); last.win = last.behind !== null && last.behind < 0;
  standing = climb(standing, { time: last.time, again: car.again, strayed: car.strayed }, model.time); saveRank(standing); last.up = standing.up; series.runs.push(last.time); series.wins.push(last.win);
  sound.hush(0.5); showNote(); screen('result'); chart(); review(turn, { ...car });
  count();
}
const chart = () => { const v = last?.verdict; drawMap($('map'), track, { mine: path, past: rival?.path, guide: guided ? model.path : null, push: car.pushS, pastPush: rival && pushOf(rival, track), target: v?.target }); };
// 一言を決める計算。少しずつ進めて、画面を止めない
async function review(mine, end) {
  const work = judge(log, end, track);
  for (let r, t = performance.now(); ;) {
    r = work.next(); if (r.done) { if (mine === turn && mode === 'after') { last.verdict = r.value; showNote(); chart(); } return; }
    if (performance.now() - t > 5) { await new Promise((f) => setTimeout(f)); if (mine !== turn) return; t = performance.now(); }
  }
}
let rival = best, guided = false; // guided: 図に手本の線を出すか。rival: 図でくらべる、走る前の自分の記録

function frame(now) {
  raf = 0;
  const gap = now - clock; clock = now;
  if (mode === 'title' || mode === 'total' || mode === 'pause' || mode === 'hold') return;
  if (mode === 'run' && gap < 250) frames.push(gap);
  const dt = Math.min(0.1, gap / 1000); stock += dt;
  while (stock >= CONFIG.step) {
    stock -= CONFIG.step; prev = pose();
    if (mode === 'run') {
      if (tick % CONFIG.ghostEvery === 0) record(path, car);
      if (tick === 0) { rival = best; guided = standing.rank >= 3 || !best; }
      watch(log, car, input.state); stepCar(car, input.state, track); tick++; if (stepFoe(foe, car, track)) { sound.bump(); navigator.vibrate?.(30); }
      if (car.phase === 'gas' && !car.told) { car.told = true; $('hint').hidden = true; navigator.vibrate?.(18); }
      if (car.outcome) finish();
    } else if (mode === 'after') stepFoe(foe, car, track); // 敵は、そのまま走り去る
    if (mode === 'after' && car.outcome === 'finish' && car.v > 4) { // ゴールの後は、流して止まる
      car.v = Math.max(3, car.v - 13 * CONFIG.step); car.throttle = 0; car.across = 0;
      car.x += Math.cos(car.a) * car.v * CONFIG.step; car.y += Math.sin(car.a) * car.v * CONFIG.step; car.s += car.v * CONFIG.step; car.t += CONFIG.step;
    }
  }
  const k = stock / CONFIG.step, mix = (a, b) => a + (b - a) * k;
  const back = foe.v * CONFIG.step * (1 - k);
  view.draw({ x: mix(prev.x, car.x), y: mix(prev.y, car.y), a: mix(prev.a, car.a) }, car, { x: foe.x - Math.cos(foe.a) * back, y: foe.y - Math.sin(foe.a) * back, a: foe.a, brake: foe.brake }, dt);
  sound.update(car, dt); sound.foe(foe, car);
  // 止まったら描くのをやめて、電池を休ませる
  if (mode === 'after' && now - endAt > 6500) return;
  raf = requestAnimationFrame(frame);
}

// ---- 画面のボタン ----
const toStages = () => { mode = 'title'; series = null; screen('stages'); showStages(); $('stages').scrollTop = 0; };
$('start').addEventListener('click', () => { sound.wake(); toStages(); });
$('toStages').addEventListener('click', toStages);
$('again').addEventListener('click', () => newGame()); $('forward').addEventListener('click', () => newGame(stage + 1));
// 音を出す、消す。選んだ方を覚えておく
let loud = true; try { loud = localStorage.getItem('onecorner.sound') !== 'off'; } catch { /* 初めて */ }
const showLoud = () => { $('mute').setAttribute('aria-pressed', loud); sound.mute(!loud); }; showLoud();
$('mute').addEventListener('click', (e) => { e.stopPropagation(); loud = !loud; try { localStorage.setItem('onecorner.sound', loud ? 'on' : 'off'); } catch { /* 残せない端末でも遊べる */ } showLoud(); });
addEventListener('pointerdown', () => sound.wake(), { once: true }); // 触れるまでは、ブラウザーの決まりで音を出せない
$('ready').addEventListener('click', () => { if (mode === 'ready' && !busy && performance.now() - endAt > 350) run(); });
$('openHow').addEventListener('click', () => { screen('how'); $('how').scrollTop = 0; });
$('closeHow').addEventListener('click', () => withAd(() => screen('title')));
$('resume').addEventListener('click', () => withAd(goBack));
$('redo').addEventListener('click', (e) => { e.stopPropagation(); redo(); });
document.querySelectorAll('.toTitle').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); if (redoing) return; clearTimeout(timer); if (mode === 'title') toTitle(); else withAd(toTitle); }));
$('result').addEventListener('click', () => { if (performance.now() - endAt > 350) goOn(); });

const words = () => {
  const ok = series.runs.filter(Boolean).length, extra = [stageName(), score(), carName(series.car), standing.rank && `${T.rank}: ${T.ranks[standing.rank - 1]}`].filter(Boolean).join(' / ');
  return `${ok ? T.post.replace('{t}', series.sum.toFixed(3)) : T.postOff}\n${extra}\n#techgym`;
};
$('share').addEventListener('click', async (e) => {
  e.stopPropagation(); const text = words();
  if (NATIVE) { try { await plugin('Share').share({ title: T.title, text, url: URL_GAME }); } catch { /* やめた時 */ } return; }
  if (touch && navigator.share) { try { await navigator.share({ text, url: URL_GAME }); return; } catch (err) { if (err.name === 'AbortError') return; } } // @web-only
  const t = encodeURIComponent(text), u = encodeURIComponent(URL_GAME); // @web-only
  $('shX').href = `https://x.com/intent/post?text=${t}&url=${u}`; // @web-only
  $('shLine').href = `https://line.me/R/share?text=${encodeURIComponent(`${text}\n${URL_GAME}`)}`; // @web-only
  $('shFb').href = `https://www.facebook.com/sharer/sharer.php?u=${u}`; // @web-only
  $('shCopy').textContent = T.copy; $('shareBox').showModal(); // @web-only
});
$('shCopy').addEventListener('click', async () => { try { await navigator.clipboard.writeText(`${words()}\n${URL_GAME}`); $('shCopy').textContent = T.copied; } catch { /* 許可がない時は何もしない */ } }); // @web-only
$('shClose').addEventListener('click', () => $('shareBox').close()); // @web-only
$('shareBox').addEventListener('click', (e) => { if (e.target === $('shareBox')) $('shareBox').close(); }); // @web-only

addEventListener('resize', () => { view.resize(); speak(); if (mode === 'title' || mode === 'ready') still(); if (mode === 'after') chart(); if (document.body.dataset.screen === 'stages') showStages(); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (mode === 'run' || mode === 'hold') halt(); // 走っている途中なら、そこで止めておく
    else { clearTimeout(timer); if (!busy && !redoing) { $('next').getAnimations().forEach((a) => a.cancel()); sound?.hush(0.05); } }
    sound?.rest(true);
  } else { if (!Ads.showing) sound?.rest(false); if (mode === 'ready' && !starting) soon(CONFIG.series.intro, run); }
});
Ads.onAway((on) => sound?.rest(on)); // 広告の間は、音を止める
// アプリの戻るボタン。走っている時は止める。タイトルと最後の結果では、アプリを終える
plugin('App')?.addListener('backButton', () => {
  const at = document.body.dataset.screen; if (busy || redoing || Ads.showing) return;
  if (at === 'title' || at === 'total') plugin('App').exitApp(); else if (at === 'how') $('closeHow').click(); else if (at === 'pause') $('resume').click(); else if (at === 'stages') toTitle(); else if (at === 'ready') { if (!starting) withAd(toTitle); } else halt();
});
if (NATIVE) { $('about').hidden = false; $('build').textContent = APP_VERSION; $('adSet').addEventListener('click', () => Ads.openPrivacy()); Ads.ready.then(() => { $('adSet').hidden = !Ads.privacy; Ads.banner(CALM.includes(document.body.dataset.screen)); }); }
document.addEventListener('gesturestart', (e) => e.preventDefault());

still(); sound.scene('title');
$('start').disabled = false;
if (new URLSearchParams(location.search).has('debug')) window.game = { get car() { return car; }, get best() { return best; }, get mode() { return mode; }, get rule() { return rule; }, get model() { return model; }, get foe() { return foe; }, get rank() { return standing; }, get series() { return series; }, set forced(v) { forced = v; }, choose, goOn, demo(name) { series = { car: 'loose', order: SKIES, foes: SKIES.map((_, i) => KINDS[i % 2]), i: 1, runs: [23.456, 0, 24.567, 22.345, 23.789, 22.987], wins: [true, false, true, false, true, true], sum: 157.144, cleared: true, best: false, diff: 1.234 }; standing = { rank: 5, run: [] }; last = { time: 23.456, diff: 0.321, win: true, behind: -0.214, up: true, verdict: { kind: 'late', meters: 88 } }; done = ['open', 'hairpin']; screen(name); speak(); }, still, get track() { return track; }, get view() { return view; }, sound, tracks, setStage, open() { done = STAGES.map((s) => s.id); showStages(); } }; // @web-only
