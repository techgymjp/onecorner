// 音。通信はしない。遊び始める前に、使う音をすべて作り終えておく。
const GEARS = [0, 112, 142, 174, 208, 244, 276]; // 時速。ここで1段上がる

// 曲。このゲームのために書いたもの。1分152拍、1周は16小節。歌う層（メロディと和音）と、走る層（太鼓、低い音、ひずんだギター）を別々に作り、場面で混ぜる
const BEAT = 60 / 152, BARS = 16, LOOP = BEAT * 4 * BARS, hz = (m) => 440 * 2 ** ((m - 69) / 12);
const MIN = [0, 3, 7], MAJ = [0, 4, 7], D = [38, MIN], Bb = [34, MAJ], F = [41, MAJ], C = [36, MAJ], G = [43, MIN], A = [33, MAJ];
const CHORDS = [D, Bb, F, C, D, Bb, C, C, G, Bb, D, C, G, Bb, A, A];
const TUNE = [ // [拍, 音の高さ, 長さ]
  [0, 74, 0.7], [0.75, 74, 0.7], [1.5, 76, 0.5], [2, 77, 1.5], [3.5, 76, 0.5], [4, 74, 1.5], [5.5, 72, 0.5], [6, 70, 1], [7, 72, 1],
  [8, 69, 0.7], [8.75, 72, 0.7], [9.5, 77, 0.5], [10, 81, 1.5], [11.5, 79, 0.5], [12, 79, 2.5], [14.5, 76, 0.5], [15, 72, 1],
  [16, 74, 0.7], [16.75, 74, 0.7], [17.5, 76, 0.5], [18, 77, 1.5], [19.5, 79, 0.5], [20, 81, 1.5], [21.5, 77, 0.5], [22, 74, 1], [23, 77, 1],
  [24, 79, 0.7], [24.75, 79, 0.7], [25.5, 81, 0.5], [26, 79, 1], [27, 76, 1], [28, 76, 3],
  [32, 82, 1.5], [33.5, 81, 0.5], [34, 79, 1], [35, 74, 1], [36, 77, 1.5], [37.5, 79, 0.5], [38, 77, 1], [39, 74, 1],
  [40, 81, 1.5], [41.5, 79, 0.5], [42, 77, 1], [43, 76, 1], [44, 79, 2], [46, 76, 1], [47, 72, 1],
  [48, 74, 0.7], [48.75, 79, 0.7], [49.5, 82, 0.5], [50, 86, 2], [52, 84, 0.7], [52.75, 82, 0.7], [53.5, 81, 0.5], [54, 77, 2],
  [56, 76, 0.7], [56.75, 81, 0.7], [57.5, 85, 0.5], [58, 88, 2], [60, 85, 1.5], [61.5, 81, 0.5], [62, 76, 1], [63, 73, 1]];
// 端末が重くならないよう、2小節ずつに切って作り、つなげる。音の余韻は次の区切りに重なり、最後の余韻は頭に重なる
async function song(fill) {
  const Off = window.OfflineAudioContext || window.webkitOfflineAudioContext, rate = 24000, tail = 2.2, n = Math.round(LOOP * rate), step = BEAT * 8, L = new Float32Array(n), R = new Float32Array(n);
  for (let from = 0; from < LOOP - 0.01; from += step) {
    const o = new Off(2, Math.ceil((step + tail) * rate), rate), out = o.createGain(); out.connect(o.destination);
    const when = (at) => (at >= from - 1e-6 && at < from + step - 1e-6 ? Math.max(0, at - from) : -1); // この区切りで鳴り始める音だけ
    const note = (type, f, time, len, v, { rise = 0.01, pan = 0, cut = 0, bend = 0, hold = 0, to = out } = {}) => {
      const at = when(time % LOOP); if (at < 0) return; const a = o.createOscillator(), g = o.createGain(); a.type = type; a.frequency.setValueAtTime(f, at); if (bend) a.frequency.exponentialRampToValueAtTime(bend, at + len * 0.6);
      g.gain.setValueAtTime(0, 0); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(v, at + rise); if (hold) g.gain.setValueAtTime(v, at + Math.max(rise, len - 0.07)); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
      let end = a; if (cut) { const q = o.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = cut; end = a.connect(q); } end = end.connect(g);
      if (pan && o.createStereoPanner) { const p = o.createStereoPanner(); p.pan.value = pan; end = end.connect(p); } end.connect(to); a.start(at); a.stop(at + len + 0.02);
    };
    fill(note, o, out, when); const b = await o.startRendering(), base = Math.round(from * rate);
    [L, R].forEach((y, ch) => { const x = b.getChannelData(ch); for (let i = 0; i < x.length; i++) y[(base + i) % n] += x[i]; });
  }
  let top = 0; for (const y of [L, R]) for (const v of y) top = Math.max(top, Math.abs(v)); // 大きさをそろえる
  return { rate, sides: [L, R].map((y) => y.map((v) => v * 0.8 / top)) };
}
const liveSong = (note) => { // 歌う層
  for (const [b, m, n] of TUNE) for (const [at, v, pan] of [[b, 1, 0], [b + 0.75, 0.22, -0.6], [b + 1.5, 0.12, 0.6]]) { // 2つ目からは、やまびこ
    for (const d of at === b ? [-0.09, 0.09] : [0]) note('sawtooth', hz(m + d), at * BEAT, n * BEAT, 0.13 * v, { rise: 0.012, hold: 1, pan, cut: 3600 });
    if (at === b) note('square', hz(m - 12), at * BEAT, n * BEAT, 0.05, { rise: 0.012, hold: 1, cut: 1800 });
  }
  CHORDS.forEach(([root, kind], bar) => { for (const [b, n] of [[0, 1.4], [1.5, 1.4], [3, 0.9]]) kind.forEach((k, i) => { let m = root + k; while (m < 57) m += 12; note('sawtooth', hz(m), (bar * 4 + b) * BEAT, n * BEAT, 0.05, { hold: 1, pan: (i - 1) * 0.5, cut: 1900 }); }); });
};
const driveSong = (note, o, out, when) => { // 走る層
  const dirty = (gain, cut, v, pan) => { const a = o.createGain(), w = o.createWaveShaper(), f = o.createBiquadFilter(), g = o.createGain(); a.gain.value = gain; w.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 3)); f.type = 'lowpass'; f.frequency.value = cut; g.gain.value = v; let e = a.connect(w).connect(f).connect(g); if (pan && o.createStereoPanner) { const p = o.createStereoPanner(); p.pan.value = pan; e = e.connect(p); } e.connect(out); return a; };
  const left = dirty(2.2, 3000, 0.13, -0.55), right = dirty(2.2, 2700, 0.13, 0.55), bass = dirty(1.6, 900, 0.26, 0);
  CHORDS.forEach(([root], bar) => {
    const t = bar * 4, big = [0, 3, 6]; // ジャッ、ジャッ、ジャッと強く弾く所。間は短く刻む
    for (let i = 0; i < 8; i++) {
      note('sawtooth', hz(root), (t + i / 2) * BEAT, BEAT * 0.44, i % 2 ? 0.3 : 0.4, { rise: 0.004, hold: 1, to: bass });
      for (const [side, d] of [[left, -0.05], [right, 0.06]]) for (const k of big.includes(i) ? [12, 19, 24] : [12]) note('sawtooth', hz(root + k + d), (t + i / 2) * BEAT, BEAT * (big.includes(i) ? 0.95 : 0.24), big.includes(i) ? 0.2 : 0.3, { rise: 0.004, hold: 1, to: side });
    }
    for (let b = 0; b < 4; b++) note('sine', 190, (t + b) * BEAT, 0.28, 0.62, { rise: 0.002, bend: 48 });
  });
  const hiss = (len, decay) => { const b = o.createBuffer(1, Math.round(len * o.sampleRate), o.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / o.sampleRate * decay); return b; };
  const snap = hiss(0.25, 17), tick = hiss(0.08, 70), crash = hiss(1.8, 2.6);
  const hit = (b, beat, v, cut) => { const at = when(beat * BEAT); if (at < 0) return; const s = o.createBufferSource(), g = o.createGain(), f = o.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = cut; s.buffer = b; g.gain.value = v; s.connect(f).connect(g).connect(out); s.start(at); };
  const snare = (b, v) => { hit(snap, b, 0.34 * v, 900); note('triangle', 230, b * BEAT, 0.14, 0.3 * v, { rise: 0.002, bend: 150 }); };
  for (let bar = 0; bar < BARS; bar++) {
    const t = bar * 4, fill = bar % 8 === 7; snare(t + 1, 1); if (!fill) snare(t + 3, 1); else for (let i = 0; i < 8; i++) snare(t + 2 + i / 4, 0.45 + i * 0.08); // 区切りの連打
    for (let i = 0; i < 8; i++) hit(tick, t + i / 2, i % 2 ? 0.2 : 0.1, 7000); if (bar % 8 === 0) hit(crash, t, 0.2, 4500);
  }
};
// 場面ごとの [歌う層, 走る層, 変わる速さ]。ブレーキの間は曲を止め、タイヤの音だけにする。加速で一気に戻る
const MIX = { title: [0.5, 0.4, 0.3], how: [0.2, 0.15, 0.4], stages: [0.3, 0.42, 0.3], ready: [0.12, 0.6, 0.15], run: [0.08, 0.5, 0.2], brake: [0, 0, 0.05], gas: [0.5, 0.55, 0.25], result: [0.34, 0.3, 0.4], total: [0.5, 0.42, 0.3] };

export const testSongs = () => Promise.all([song(liveSong), song(driveSong)]); // 確認用
export async function loadSound() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return silent;
  let ctx; try { ctx = new Ctx({ latencyHint: 'interactive' }); } catch { return silent; }
  const rate = ctx.sampleRate, rest = () => new Promise((r) => setTimeout(r));

  const make = (sec, fn) => {
    const b = ctx.createBuffer(1, Math.round(sec * rate), rate), d = b.getChannelData(0); fn(d);
    let top = 0; for (const v of d) top = Math.max(top, Math.abs(v)); for (let i = 0; i < d.length; i++) d[i] *= 0.9 / top; return b;
  };
  // エンジン: 6気筒を毎分6000回転で回した1秒。爆発を1回ずつ、排気管の響きと一緒に並べる
  const engine = (tones, hiss, sharp) => make(1, (d) => {
    const n = d.length, cyl = [1, 0.82, 0.95, 0.78, 1.04, 0.88]; let r = 0;
    const len = Math.round(rate * 0.022), hit = tones.map(([f, a, decay]) => { const w = new Float32Array(len); for (let i = 0; i < len; i++) w[i] = a * Math.sin((i / rate) * Math.PI * 2 * f) * Math.exp(-i / rate * decay); return w; });
    for (let k = 0; k < 300; k++) {
      const at = Math.round(((k + (Math.random() - 0.5) * 0.035) / 300) * n), amp = cyl[k % 6] * (0.93 + Math.random() * 0.14); r = 0;
      for (let i = 0; i < len; i++) {
        const t = i / rate; r += (Math.random() * 2 - 1 - r) * 0.5; let v = r * hiss * Math.exp(-t * 420); for (const w of hit) v += w[i];
        d[(at + i + n) % n] += amp * v * Math.min(1, t * 6000);
      }
    }
    for (let i = 0; i < n; i++) d[i] = Math.tanh(d[i] * sharp);
  });
  const low = engine([[150, 1, 130], [310, 0.9, 170], [620, 0.5, 260]], 0.35, 0.9); await rest();
  const high = engine([[600, 0.7, 260], [1250, 0.8, 340], [2300, 0.6, 460], [3700, 0.35, 600]], 0.9, 1.5); await rest();
  const pop = make(0.35, (d) => { let a = 0; for (let i = 0; i < d.length; i++) { const t = i / rate; a += (Math.random() * 2 - 1 - a) * 0.3; d[i] = a * Math.exp(-t * 26) + 0.5 * Math.sin(t * 6.283 * 95) * Math.exp(-t * 22); } });
  const noise = (tone) => make(2, (d) => {
    let a = 0, n = d.length; for (let i = 0; i < n; i++) { a += (Math.random() * 2 - 1 - a) * tone; d[i] = a; }
    const f = Math.round(n * 0.1); for (let i = 0; i < f; i++) d[i] = d[i] * (i / f) + d[n - f + i] * (1 - i / f); // つなぎ目をならす
  });
  const rough = noise(0.35); await rest();
  const wind = noise(0.05); await rest();
  const songs = []; for (const f of [liveSong, driveSong]) { try { songs.push(await song(f)); } catch { /* 曲が作れない端末では、走る音だけにする */ } await rest(); }
  const squeal = make(1, (d) => { let p = 0, w = 0; for (let i = 0; i < d.length; i++) { w += (Math.random() * 2 - 1 - w) * 0.004; p += (840 + w * 900) / rate; d[i] = Math.sin(p * 6.283) + 0.5 * Math.sin(p * 12.566 + 1) + (Math.random() - 0.5) * 0.5; } });

  const out = ctx.createGain(); out.gain.value = 0;
  const press = ctx.createDynamicsCompressor(); const main = ctx.createGain(); out.connect(press).connect(main).connect(ctx.destination);
  const layers = songs.map((b) => { const a = ctx.createBufferSource(), g = ctx.createGain(), q = ctx.createBuffer(2, b.sides[0].length, b.rate); b.sides.forEach((y, i) => q.getChannelData(i).set(y)); a.buffer = q; a.loop = true; g.gain.value = 0; a.connect(g).connect(main); a.start(0.05); return g.gain; });
  let now = ''; const mix = (name) => { if (name === now || !MIX[name]) return; now = name; layers.forEach((g, i) => g.setTargetAtTime(MIX[name][i], ctx.currentTime, MIX[name][2])); };
  const loop = (buffer, freq) => {
    const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = buffer; src.loop = true; g.gain.value = 0;
    if (freq) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq; src.connect(f).connect(g); } else src.connect(g);
    g.connect(out); src.start(); return { g: g.gain, r: src.playbackRate };
  };
  const L = { low: loop(low, 2400), high: loop(high), tyre: loop(rough, 2600), sq: loop(squeal), shower: loop(rough, 5200), wind: loop(wind), stone: loop(rough, 900), foe: loop(low, 1700) };
  const to = (p, v, t) => p.setTargetAtTime(v, ctx.currentTime, t);
  const crack = (v) => { const a = ctx.createBufferSource(), g = ctx.createGain(); a.buffer = pop; a.playbackRate.value = 0.85 + Math.random() * 0.4; g.gain.value = v; a.connect(g).connect(out); a.start(); }; // 変速や踏み込みの破裂音
  let gear = 0, roar = 0, shift = 0, before = '', storm = 0, wet = 0;

  return {
    ready: true,
    async wake() { if (ctx.state !== 'running') await Promise.race([ctx.resume().catch(() => {}), new Promise((r) => setTimeout(r, 350))]); },
    scene: mix,
    mute(off) { main.gain.setTargetAtTime(off ? 0 : 1, ctx.currentTime, 0.03); },
    rest(away) { if (away) ctx.suspend?.().catch(() => {}); else if (now) ctx.resume?.().catch(() => {}); }, // 画面を離れたら止める
    setWeather(w) { storm = { tail: 0.16, head: 0.22 }[w] || 0; wet = w === 'rain' ? 1 : 0; },
    // 敵の車の音。近いほど大きい。自分がブレーキを踏んでいる間は鳴らさない
    foe(f, car) { const near = f ? 1 / (1 + (Math.hypot(f.x - car.x, f.y - car.y) / 9) ** 2) : 0; to(L.foe.g, f && car.phase !== 'brake' && f.brake < 0.5 ? 0.42 * near : 0, 0.05); if (f) to(L.foe.r, 0.75 + f.v / 95 * (1 + Math.max(-0.08, Math.min(0.08, (car.v - f.v) * Math.sign(f.s - car.s) * 0.006))), 0.05); },
    bump() { const a = ctx.createBufferSource(), g = ctx.createGain(); a.buffer = pop; a.playbackRate.value = 0.5; g.gain.value = 0.8; a.connect(g).connect(out); a.start(); }, // 車どうしが触れた
    play() { gear = 1; roar = 0; shift = 0; before = ''; to(out.gain, 0.8, 0.05); },
    hush(t = 0.4) { to(out.gain, 0, t); },
    update(car, dt) {
      if (now === 'run' || now === 'brake' || now === 'gas') mix(car.phase === 'approach' ? 'run' : car.stuck ? 'brake' : car.phase);
      const kmh = car.v * 3.6, gas = car.phase === 'gas', brake = car.phase === 'brake';
      if (gas && before !== 'gas') { roar = 1; crack(0.5); gear = 0; while (gear < GEARS.length - 1 && kmh > GEARS[gear + 1]) gear++; }
      before = car.phase;
      roar = Math.max(0, roar - dt * 1.4); shift = Math.max(0, shift - dt);
      if (!brake && gear < GEARS.length - 1 && kmh > GEARS[gear + 1]) { gear++; shift = 0.075; crack(0.32); }
      // 回転数。段が変わると落ちて、また伸びる。段ごとに少しずつ高くなる
      const from = GEARS[gear], up = GEARS[gear + 1] || 312, f = Math.min(1, Math.max(0, (kmh - from) / (up - from)));
      const pitch = 1.32 * 2 ** ((gear * 0.75) / 12) * (gear ? 0.78 + 0.3 * f : 0.6 + 0.48 * f) * (shift > 0 ? 0.93 : 1);
      const on = brake || car.stuck ? 0 : car.phase === 'gas' ? car.throttle : 0.7;
      const cut = shift > 0 ? 0.35 : 1, quick = brake ? 0.018 : 0.02;
      to(L.low.r, pitch, 0.02); to(L.high.r, pitch, 0.02);
      to(L.low.g, on * cut * (0.5 + 0.2 * roar), quick); to(L.high.g, on * cut * (0.26 + 0.22 * roar + 0.16 * f), quick);
      const side = Math.min(1, Math.abs(car.across) / 10), roll = Math.min(1, car.v / 40);
      to(L.tyre.g, (brake ? 0.22 + 0.3 * Math.max(car.brake, side) : 0.03) * roll, 0.04); to(L.tyre.r, 0.7 + car.v / 70, 0.05);
      to(L.sq.g, car.off > 0 ? 0 : Math.min(0.2, Math.max(0, car.slide - 0.02) * 0.8 + (brake ? 0.05 * Math.max(0, car.brake * side) : 0)) * (gas ? 0.5 : 1), 0.05); to(L.sq.r, 0.8 + 0.25 * side, 0.08);
      to(L.shower.g, wet * (0.1 + 0.12 * roll), 0.1); to(L.wind.g, brake ? storm * 0.5 : storm + 0.34 * Math.min(1, Math.max(0, (kmh - 110) / 180)) ** 1.5, 0.1); to(L.wind.r, 0.8 + kmh / 260, 0.1);
      to(L.stone.g, car.off > 0 && car.v > 0.5 ? 0.8 : 0, 0.03);
    },
  };
}
const silent = { ready: true, async wake() {}, scene() {}, mute() {}, rest() {}, setWeather() {}, play() {}, hush() {}, update() {}, foe() {}, bump() {} };
