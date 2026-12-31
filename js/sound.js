// 音。通信はしない。遊び始める前に、使う音をすべて作り終えておく。
const GEARS = [0, 112, 142, 174, 208, 244, 276]; // 時速。ここで1段上がる

export async function loadSound() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return silent;
  let ctx; try { ctx = new Ctx({ latencyHint: 'interactive' }); } catch { return silent; }
  const rate = ctx.sampleRate, rest = () => new Promise((r) => setTimeout(r));

  const make = (sec, fn) => {
    const b = ctx.createBuffer(1, Math.round(sec * rate), rate), d = b.getChannelData(0); fn(d);
    let top = 0; for (const v of d) top = Math.max(top, Math.abs(v)); for (let i = 0; i < d.length; i++) d[i] *= 0.9 / top; return b;
  };
  // エンジン: 基本50Hz、1秒でつながる
  const engine = (weights) => make(1, (d) => {
    const n = d.length, wave = new Float32Array(2048);
    weights.forEach(([h, a]) => { const ph = h * h * 1.7; for (let i = 0; i < 2048; i++) wave[i] += a * Math.sin((i / 2048) * Math.PI * 2 * h + ph); });
    for (let i = 0; i < n; i++) { const p = ((i * 25) / n) % 1; d[i] = Math.tanh(wave[(p * 2048) | 0] * 1.4) * (1 + 0.1 * Math.sin((i / n) * Math.PI * 2 * 12.0)); }
  });
  const low = engine([[1, 0.35], [2, 1], [3, 0.4], [4, 0.75], [6, 0.45], [8, 0.2]]); await rest();
  const high = engine([[2, 0.5], [4, 0.8], [6, 0.8], [8, 0.6], [10, 0.45], [12, 0.4], [16, 0.25], [20, 0.18]]); await rest();
  const noise = (tone) => make(2, (d) => {
    let a = 0, n = d.length; for (let i = 0; i < n; i++) { a += (Math.random() * 2 - 1 - a) * tone; d[i] = a; }
    const f = Math.round(n * 0.1); for (let i = 0; i < f; i++) d[i] = d[i] * (i / f) + d[n - f + i] * (1 - i / f); // つなぎ目をならす
  });
  const rough = noise(0.35); await rest();
  const wind = noise(0.05); await rest();
  const squeal = make(1, (d) => { let p = 0, w = 0; for (let i = 0; i < d.length; i++) { w += (Math.random() * 2 - 1 - w) * 0.004; p += (840 + w * 900) / rate; d[i] = Math.sin(p * 6.283) + 0.5 * Math.sin(p * 12.566 + 1) + (Math.random() - 0.5) * 0.5; } });

  const out = ctx.createGain(); out.gain.value = 0;
  const press = ctx.createDynamicsCompressor(); out.connect(press).connect(ctx.destination);
  const loop = (buffer, freq) => {
    const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = buffer; src.loop = true; g.gain.value = 0;
    if (freq) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq; src.connect(f).connect(g); } else src.connect(g);
    g.connect(out); src.start(); return { g: g.gain, r: src.playbackRate };
  };
  const L = { low: loop(low, 1800), high: loop(high), tyre: loop(rough, 2600), sq: loop(squeal), wind: loop(wind), stone: loop(rough, 900) };
  const to = (p, v, t) => p.setTargetAtTime(v, ctx.currentTime, t);
  let gear = 0, roar = 0, shift = 0, before = '';

  return {
    ready: true,
    async wake() { if (ctx.state !== 'running') await Promise.race([ctx.resume().catch(() => {}), new Promise((r) => setTimeout(r, 350))]); },
    play() { gear = 1; roar = 0; shift = 0; before = ''; to(out.gain, 0.8, 0.05); },
    hush(t = 0.4) { to(out.gain, 0, t); },
    update(car, dt) {
      const kmh = car.v * 3.6, gas = car.phase === 'gas', brake = car.phase === 'brake';
      if (gas && before !== 'gas') { roar = 1; gear = 0; while (gear < GEARS.length - 1 && kmh > GEARS[gear + 1]) gear++; }
      before = car.phase;
      roar = Math.max(0, roar - dt * 1.4); shift = Math.max(0, shift - dt);
      if (!brake && gear < GEARS.length - 1 && kmh > GEARS[gear + 1]) { gear++; shift = 0.09; }
      // 段が上がるたびに、音の高さも少しずつ上がる
      const from = GEARS[gear], up = GEARS[gear + 1] || 310, f = Math.min(1, Math.max(0, (kmh - from) / (up - from)));
      const pitch = 2.5 * 2 ** ((gear * 1.7) / 12) * (gear ? 0.8 + 0.36 * f : 0.62 + 0.54 * f);
      const on = brake || car.stuck ? 0 : car.phase === 'gas' ? car.throttle : 0.7;
      const cut = shift > 0 ? 0.35 : 1, quick = brake ? 0.018 : 0.02;
      to(L.low.r, pitch, 0.02); to(L.high.r, pitch, 0.02);
      to(L.low.g, on * cut * (0.4 + 0.25 * roar), quick); to(L.high.g, on * cut * (0.2 + 0.3 * roar + 0.12 * f), quick);
      const side = Math.min(1, Math.abs(car.across) / 10), roll = Math.min(1, car.v / 40);
      to(L.tyre.g, (brake ? 0.22 + 0.3 * Math.max(car.brake, side) : 0.03) * roll, 0.04); to(L.tyre.r, 0.7 + car.v / 70, 0.05);
      to(L.sq.g, car.off > 0 ? 0 : Math.min(0.2, Math.max(0, car.slide - 0.02) * 0.8 + (brake ? 0.05 * Math.max(0, car.brake * side) : 0)) * (gas ? 0.5 : 1), 0.05); to(L.sq.r, 0.8 + 0.25 * side, 0.08);
      to(L.wind.g, brake ? 0 : 0.34 * Math.min(1, Math.max(0, (kmh - 110) / 180)) ** 1.5, 0.1); to(L.wind.r, 0.8 + kmh / 260, 0.1);
      to(L.stone.g, car.off > 0 && car.v > 0.5 ? 0.8 : 0, 0.03);
    },
  };
}
const silent = { ready: true, async wake() {}, play() {}, hush() {}, update() {} };
