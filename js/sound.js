// 音。通信はしない。遊び始める前に、使う音をすべて作り終えておく。
const GEARS = [0, 112, 142, 174, 208, 244, 276]; // 時速。ここで1段上がる

// 曲。このゲームのために書いたもの。1周は8小節。静かな層（和音と、はじく音）と、走る層（低い音の刻みと太鼓）を別々に作り、場面で混ぜる
const BEAT = 60 / 88, LOOP = BEAT * 32, hz = (m) => 440 * 2 ** ((m - 69) / 12);
const CHORDS = [[50, 57, 62, 65], [50, 57, 62, 64], [46, 53, 58, 62], [46, 53, 57, 62], [43, 50, 58, 62], [43, 50, 57, 58], [45, 52, 57, 62], [45, 52, 55, 61]];
const TUNE = [[0, 74], [1.5, 75], [2, 74], [3, 69], [6, 70], [7, 69], [8, 74], [9.5, 77], [10, 74], [12, 70], [14.5, 69], [16, 67], [17, 70], [18, 74], [19.5, 75], [20, 74], [23, 70], [24, 69], [25.5, 70], [26, 69], [28, 76], [29, 74], [30, 73]]; // [拍, 音の高さ]
async function song(fill) {
  const Off = window.OfflineAudioContext || window.webkitOfflineAudioContext, rate = 24000, tail = 3, o = new Off(2, Math.ceil((LOOP + tail) * rate), rate), out = o.createGain(); out.connect(o.destination);
  const note = (type, f, at, len, v, { rise = 0.01, pan = 0, cut = 0, bend = 0 } = {}) => {
    const a = o.createOscillator(), g = o.createGain(); a.type = type; a.frequency.value = f; if (bend) a.frequency.exponentialRampToValueAtTime(bend, at + len * 0.6), a.frequency.setValueAtTime(f, at);
    g.gain.setValueAtTime(0, 0); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(v, at + rise); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    let end = a; if (cut) { const q = o.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = cut; end = a.connect(q); } end = end.connect(g);
    if (pan && o.createStereoPanner) { const p = o.createStereoPanner(); p.pan.value = pan; end = end.connect(p); } end.connect(out); a.start(at); a.stop(at + len + 0.02);
  };
  fill(note, o, out); const b = await o.startRendering(), n = Math.round(LOOP * rate), r = o.createBuffer(2, n, rate); // 余韻を、次の周の頭に重ねる
  for (const ch of [0, 1]) { const x = b.getChannelData(ch), y = r.getChannelData(ch); y.set(x.subarray(0, n)); for (let i = n; i < x.length; i++) y[i - n] += x[i]; }
  let top = 0; for (const ch of [0, 1]) for (const v of r.getChannelData(ch)) top = Math.max(top, Math.abs(v)); for (const ch of [0, 1]) { const y = r.getChannelData(ch); for (let i = 0; i < n; i++) y[i] *= 0.8 / top; } // 大きさをそろえる
  return r;
}
const calmSong = (note) => {
  CHORDS.forEach((c, bar) => c.forEach((m, i) => { const at = bar * 4 * BEAT; for (const d of [-0.06, 0.06]) note('triangle', hz(m + d), at, BEAT * 5.4, 0.035, { rise: BEAT * 1.3, pan: (i - 1.5) * 0.3 + d * 3, cut: 900 }); }));
  for (const [b, m] of TUNE) for (const [k, v, len] of [[1, 0.11, 2.2], [2, 0.045, 1.1], [3, 0.022, 0.5], [5, 0.01, 0.2]]) { note('sine', hz(m) * k, b * BEAT, len, v, { rise: 0.004, pan: 0.15 }); note('sine', hz(m) * k, (b + 0.75) * BEAT, len * 0.8, v * 0.22, { rise: 0.004, pan: -0.5 }); }
};
const driveSong = (note, o, out) => {
  CHORDS.forEach((c, bar) => {
    for (let i = 0; i < 8; i++) note('sawtooth', hz(c[0] - 12), (bar * 4 + i / 2) * BEAT, BEAT * 0.42, i % 4 ? 0.1 : 0.16, { cut: 320 });
    for (let i = 0; i < 16; i++) note('triangle', hz(c[[0, 2, 1, 3, 2, 1, 3, 2][i % 8]] + 12), (bar * 4 + i / 4) * BEAT, 0.16, 0.028, { pan: i % 2 ? 0.45 : -0.45, cut: 2200 });
    for (const [b, v] of bar % 4 === 3 ? [[0, 0.5], [1.5, 0.3], [2.5, 0.36], [3, 0.3], [3.5, 0.42]] : [[0, 0.5], [2.5, 0.34]]) note('sine', 125, (bar * 4 + b) * BEAT, 0.5, v, { rise: 0.003, bend: 46 });
  });
  const n = o.createBuffer(1, 2400, o.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / 260);
  for (let i = 0; i < 64; i++) { const s = o.createBufferSource(), g = o.createGain(), f = o.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 6000; s.buffer = n; g.gain.value = i % 4 === 2 ? 0.1 : 0.035; s.connect(f).connect(g).connect(out); s.start(i * BEAT / 2); }
};
// 場面ごとの [静かな層, 走る層, 変わる速さ]。ブレーキの間は曲を止め、タイヤの音だけにする
const MIX = { title: [0.6, 0, 0.8], how: [0.35, 0, 0.5], stages: [0.55, 0.25, 0.6], ready: [0.3, 0.8, 0.25], run: [0.12, 0.6, 0.3], brake: [0, 0, 0.05], gas: [0.14, 0.7, 1.2], result: [0.45, 0.25, 0.6], total: [0.6, 0.1, 0.8] };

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
  const songs = []; for (const f of [calmSong, driveSong]) { try { songs.push(await song(f)); } catch { /* 曲が作れない端末では、走る音だけにする */ } await rest(); }
  const squeal = make(1, (d) => { let p = 0, w = 0; for (let i = 0; i < d.length; i++) { w += (Math.random() * 2 - 1 - w) * 0.004; p += (840 + w * 900) / rate; d[i] = Math.sin(p * 6.283) + 0.5 * Math.sin(p * 12.566 + 1) + (Math.random() - 0.5) * 0.5; } });

  const out = ctx.createGain(); out.gain.value = 0;
  const press = ctx.createDynamicsCompressor(); const main = ctx.createGain(); out.connect(press).connect(main).connect(ctx.destination);
  const layers = songs.map((b) => { const a = ctx.createBufferSource(), g = ctx.createGain(); a.buffer = b; a.loop = true; g.gain.value = 0; a.connect(g).connect(main); a.start(0.05); return g.gain; });
  let now = ''; const mix = (name) => { if (name === now || !MIX[name]) return; now = name; layers.forEach((g, i) => g.setTargetAtTime(MIX[name][i], ctx.currentTime, MIX[name][2])); };
  const loop = (buffer, freq) => {
    const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = buffer; src.loop = true; g.gain.value = 0;
    if (freq) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq; src.connect(f).connect(g); } else src.connect(g);
    g.connect(out); src.start(); return { g: g.gain, r: src.playbackRate };
  };
  const L = { low: loop(low, 2400), high: loop(high), tyre: loop(rough, 2600), sq: loop(squeal), shower: loop(rough, 5200), wind: loop(wind), stone: loop(rough, 900) };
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
const silent = { ready: true, async wake() {}, scene() {}, mute() {}, rest() {}, setWeather() {}, play() {}, hush() {}, update() {} };
