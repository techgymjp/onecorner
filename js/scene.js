// 見た目。実在のコースの景色、縁石の色、看板は使わない。
// 本物らしさは写真素材と焼き込みの光で出し、計算の重い影や鏡は使わない（スマホで軽く動かすため）。
import * as THREE from '../vendor/three.module.min.js';
import { buildCar, paintMaterial, ghostMaterial, LOOKS } from './car.js';

const smooth = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// 天気ごとの見え方。az=太陽の方角（−0.58 は車の右後ろ、3.5 は出口の正面）, el=高さ, shade=影の濃さ
const LOOK = {
  day: { haze: '#b9c3cf', near: 220, far: 1900, tint: '#ffffff', sun: '#fff1dc', power: 3.1, fill: 0.7, az: -0.58, el: 0.8, shade: 1, wet: 0, tone: '#aeb8c4' },
  cold: { haze: '#c6c6ca', near: 40, far: 620, tint: '#c3cad6', sun: '#f4eee8', power: 1.5, fill: 1.3, az: -0.58, el: 0.6, shade: 0.35, wet: 0.16, tone: '#c9ccd2' },
  rain: { haze: '#8b9097', near: 30, far: 620, tint: '#8a9199', sun: '#dfe6ee', power: 0.9, fill: 1.25, az: -0.58, el: 0.9, shade: 0.3, wet: 1, tone: '#98a1ab' },
  wind: { haze: '#9aa1a9', near: 160, far: 1700, tint: '#dfe2e4', sun: '#fff3e2', power: 2.3, fill: 0.9, az: -0.58, el: 0.8, shade: 0.7, wet: 0, tone: '#99a3ae' },
  dusk: { haze: '#d9b48c', near: 90, far: 1300, tint: '#d99f78', sun: '#ffb46a', power: 2.8, fill: 0.55, az: 3.5, el: 0.12, shade: 0.75, wet: 0.1, tone: '#f2bd85', glare: 1 },
};
const KERB = ['#1c7480', '#e9e2d0'], HAZE = LOOK.day.haze;
let seed = 11;
const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

function canvasMap(w, h, paint, { repeat = true, aniso = 1 } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t;
}

export function createScene(canvas, track, light, art, old) { // old: 前のステージの景色。描く道具だけを引き継ぐ
  const hill = track.hill; seed = 11;
  const renderer = old?.renderer || new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; // 車だけに効く
  const scene = new THREE.Scene(), C = track.corner, last = track.total - 2;
  scene.background = new THREE.Color(HAZE); scene.fog = new THREE.Fog(HAZE, 220, 1900);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.5, 2600);
  const aniso = Math.min(light ? 4 : 8, renderer.capabilities.getMaxAnisotropy());
  for (const k of ['road', 'gravel', 'grass']) art[k].anisotropy = aniso;

  // 車を照らす光。空の写真を映り込みにも使う
  const pm = new THREE.PMREMGenerator(renderer), mirrors = (art.mirrors ??= {}), sun = new THREE.DirectionalLight(), fill = new THREE.HemisphereLight('#cfe0f5', '#6d6a58', 1); scene.add(sun, fill);
  // 天気で変わる値。すべての景色の材料が、同じものを見る
  const now = { wet: { value: 0 }, tone: { value: new THREE.Color() }, time: { value: 0 } }, tinted = []; let SUN = LOOK.day.az, look = LOOK.day, windy = 0;

  const mesh = (geo, mat, order = 0) => { const m = new THREE.Mesh(geo, mat); m.matrixAutoUpdate = false; m.frustumCulled = false; m.renderOrder = order; scene.add(m); return m; };
  const flat = (o, layer = 0) => { const m = new THREE.MeshBasicMaterial({ toneMapped: false, side: THREE.DoubleSide, ...(layer ? { polygonOffset: true, polygonOffsetFactor: -layer, polygonOffsetUnits: -layer * 3 } : {}), ...o }); tinted.push([m, m.color.clone()]); return m; };
  // 地面。同じ写真を大きさを変えて重ね、くり返しの模様を消す
  function ground(o, layer, { avg, far, mix = 0.45, sheen = 0, extra = '' }) {
    const m = flat(o, layer);
    m.onBeforeCompile = (s) => {
      s.uniforms.wet = now.wet; s.uniforms.tone = now.tone;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform float wet; uniform vec3 tone;').replace('#include <map_fragment>', `
        vec3 near = texture2D(map, vMapUv).rgb, wide = texture2D(map, vMapUv.yx * ${far.toFixed(3)} + .37).rgb;
        float patchy = dot(textureLod(map, vW.xz * .0041 + .2, 4.).rgb + textureLod(map, vW.zx * .0117, 4.).rgb, vec3(.1667));
        const float base = ${avg.toFixed(4)};
        vec3 g = mix(near, wide, ${mix.toFixed(2)}) * (1. + clamp((patchy - base) / base * 1.6, -.22, .22));
        ${extra}
        diffuseColor.rgb *= g;
        ${sheen ? `vec3 ray = normalize(vW - cameraPosition); 
        float outerDry = smoothstep(.4, 3.6, -vMapUv.x * 3.4), soak = wet * (1. - .55 * outerDry), pool = smoothstep(.35, .75, patchy / base - .45);
        diffuseColor.rgb *= 1. - .5 * soak; float lay = pow(1. - abs(ray.y), 9.);
        diffuseColor.rgb = mix(diffuseColor.rgb, tone, min(.92, ${sheen.toFixed(2)} * lay + soak * (.1 + .25 * pool) * pow(1. - abs(ray.y), 3.) + soak * .3 * lay));` : ''}`);
    };
    m.customProgramCacheKey = () => [far, mix, sheen, extra].join(); return m;
  }
  const fine = (s) => (s > C.enter - 30 && s < C.end + 30 ? 2.5 : 8);
  // 道に沿った帯
  function ribbon(from, to, nAt, lift, uv, fade) {
    const P = [], U = [], K = [], I = []; let rows = 0; const cols = nAt(from).length;
    for (let s = from; ; s = Math.min(to, s + fine(s))) {
      nAt(s).forEach((n, j) => { const p = track.at(s, n); P.push(p.x, hill(p.x) + lift, -p.y); const q = uv(s, n, j, p); U.push(q[0], q[1]); if (fade) K.push(1, 1, 1, fade(s, j)); });
      rows++; if (s >= to) break;
    }
    for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) { const a = r * cols + c, b = a + cols; I.push(a, a + 1, b, a + 1, b + 1, b); }
    return shape(P, U, I, K, 4);
  }
  function shape(P, U, I, K, kn = 3) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); if (U) g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    if (K && K.length) g.setAttribute('color', new THREE.Float32BufferAttribute(K, kn)); if (I) g.setIndex(I); return g;
  }
  // 道に沿って立つ壁（柵、林など）
  function wall(from, to, step, n, y0, y1, len, mat, order) {
    const P = [], U = [], I = []; let i = 0;
    for (let s = from; s <= to; s += step, i++) { const p = track.at(s, n(s)), y = hill(p.x); P.push(p.x, y + y0, -p.y, p.x, y + y1, -p.y); U.push(s / len, 0, s / len, 1); if (i) I.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2); }
    return mesh(shape(P, U, I), mat, order);
  }

  // ---- 地面 ----
  {
    const P = [], U = [], I = []; let i = 0;
    for (let x = 900; x > -2300; x -= x > 60 || x < -1200 ? 80 : x < -300 ? 20 : 5, i++) {
      for (const y of [-1700, 1500]) { P.push(x, hill(x) - 0.06, -y); U.push(x / 3.2, y / 3.2); }
      if (i) I.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
    }
    // 刈り跡の縞をうっすら入れる
    mesh(shape(P, U, I), ground({ map: art.grass }, 0, { avg: 0.078, far: 0.13, mix: 0.4, extra: 'g *= 1.12 + .07 * smoothstep(-.25, .25, sin(vW.x * .42 + vW.z * .2)); ' }));
  }
  const outer = (s) => 9 + 66 * smooth((s - (C.enter - 75)) / 70) * (1 - smooth((s - C.end - 70) / 130));
  mesh(ribbon(0, last, (s) => { const o = outer(s), w = track.halfWidth(s); return [-w - o - 2.5, -w - o, -w - o * 0.6, -w - o * 0.3, -w + 0.3, w - 0.3, w + 7.5, w + 9]; }, 0, (s, n, j, p) => [p.x / 3, p.y / 3], (s, j) => (j === 0 || j === 7 ? 0 : 1)),
    ground({ map: art.gravel, vertexColors: true, transparent: true }, 1, { avg: 0.335, far: 0.17, mix: 0.35, extra: 'g *= .8;' }), -3);
  mesh(ribbon(0, last, (s) => { const w = track.halfWidth(s); return [-w, 0, w]; }, 0.03, (s, n) => [n / 3.4, s / 3.4]), ground({ map: art.road }, 2, { avg: 0.105, far: 0.21, mix: 0.4, sheen: 0.55 }));

  // 走り込まれて黒くなった所と、ブレーキの跡
  const lineAt = (s) => {
    const w = track.halfWidth(s), o = -(w - 1.7), i = w - 1.6;
    const turn = Math.min(55, C.tightEnd - 15 - C.start); if (s < C.start + turn) return lerp(o, i, smooth((s - C.start + 35) / (35 + turn)));
    if (s < C.tightEnd - 15) return i;
    return s < C.end + 25 ? lerp(i, o, smooth((s - C.tightEnd + 15) / (C.end - C.tightEnd + 40))) : lerp(o, -2.2, smooth((s - C.end - 25) / 190));
  };
  const rubber = canvasMap(128, 512, (c, w, h) => {
    for (let i = 0; i < 620; i++) { const x = w / 2 + (rand() + rand() + rand() - 1.5) * w * 0.62, y = rand() * h, l = 60 + rand() * 200, a = 0.03 + rand() * 0.05; c.fillStyle = `rgba(14,14,16,${a * Math.max(0, 1 - Math.abs(x - w / 2) / (w * 0.48))})`; for (const o of [0, -h]) c.fillRect(x, y + o, 2 + rand() * 6, l); }
  }, { aniso });
  mesh(ribbon(0, last, (s) => [lineAt(s) - 2.1, lineAt(s) + 2.1], 0.035, (s, n, j) => [j, s / 26]), flat({ map: rubber, transparent: true, depthWrite: false }, 3), -2);
  const skid = { P: [], U: [], K: [], I: [] };
  for (let i = 0; i < 9; i++) {
    const from = C.enter - 96 + rand() * 55, len = 28 + rand() * 45, n = -1.2 - rand() * 2.6, x = rand() * 1.4;
    for (const side of [-0.77, 0.77]) { const g = ribbon(from, from + len, (s) => [n + side + (s - from) * 0.012 * x - 0.14, n + side + (s - from) * 0.012 * x + 0.14], 0.04, (s, q, j) => [j, s / 9], (s) => 0.3 * smooth((s - from) / 10) * (1 - smooth((s - from - len + 12) / 12))), b = skid.P.length / 3; skid.P.push(...g.attributes.position.array); skid.U.push(...g.attributes.uv.array); skid.K.push(...g.attributes.color.array); for (const v of g.index.array) skid.I.push(v + b); }
  }
  mesh(shape(skid.P, skid.U, skid.I, skid.K, 4), flat({ color: '#0c0c0e', vertexColors: true, transparent: true, depthWrite: false }, 4), -1);
  // 白線と縁石。汚れをつける
  const grit = canvasMap(256, 256, (c, w, h) => {
    c.fillStyle = '#f2f0ea'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 1600; i++) { c.fillStyle = `rgba(40,38,36,${rand() * 0.16})`; c.fillRect(rand() * w, rand() * h, 1 + rand() * 3, 2 + rand() * 12); }
    for (let i = 0; i < 26; i++) { c.fillStyle = `rgba(20,20,22,${0.05 + rand() * 0.12})`; c.fillRect(rand() * w, 0, 3 + rand() * 12, h); }
  }, { aniso });
  for (const side of [-1, 1]) {
    mesh(ribbon(0, last, (s) => { const w = track.halfWidth(s) * side; return [w - 0.16 * side, w]; }, 0.045, (s, n) => [n / 2, s / 6]), flat({ map: grit, color: '#dcdad2' }, 4));
    const P = [], K = [], U = [], cols = KERB.map((c) => new THREE.Color(c));
    for (let s = C.enter - 30, i = 0; s < C.end + 60; s += 2, i++) {
      const c = cols[i % 2], q = (ss, out, y) => { const p = track.at(ss, side * (track.halfWidth(ss) + out)); P.push(p.x, hill(p.x) + y, -p.y); U.push(out * 0.7, ss / 5); K.push(c.r, c.g, c.b); };
      for (const [a, b, ya, yb] of [[0, 0.75, 0.05, 0.1], [0.75, 1, 0.1, 0.04]]) { q(s, a, ya); q(s, b, yb); q(s + 2, a, ya); q(s, b, yb); q(s + 2, b, yb); q(s + 2, a, ya); }
    }
    mesh(shape(P, U, null, K), flat({ map: grit, vertexColors: true }, 4));
  }
  {
    const w = track.halfWidth(track.finish), P = [], K = [], U = [];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 22; c++) {
      const v = (r + c) % 2 ? 0.03 : 0.8, q = (ds, k) => { const p = track.at(track.finish + ds * 0.7, -w + (2 * w * k) / 22); P.push(p.x, hill(p.x) + 0.05, -p.y); U.push(k / 3, ds / 3); K.push(v, v, v); };
      q(r, c); q(r, c + 1); q(r + 1, c); q(r, c + 1); q(r + 1, c + 1); q(r + 1, c);
    }
    mesh(shape(P, U, null, K), flat({ map: grit, vertexColors: true }, 5));
  }

  // ---- 柵、タイヤの壁、観客席 ----
  const rail = canvasMap(256, 128, (c, w, h) => {
    c.fillStyle = '#4c4f50'; for (const x of [20, 148]) c.fillRect(x, 0, 12, h);
    const g = c.createLinearGradient(0, 18, 0, 74); [['#8d9498', 0], ['#d3d8da', 0.16], ['#8b9296', 0.36], ['#5e6569', 0.5], ['#c9ced1', 0.64], ['#8d9498', 0.84], ['#4f5558', 1]].forEach(([k, t]) => g.addColorStop(t, k)); c.fillStyle = g; c.fillRect(0, 18, w, 56);
    for (let i = 0; i < 90; i++) { c.fillStyle = `rgba(60,50,40,${rand() * 0.12})`; c.fillRect(rand() * w, 18 + rand() * 50, 2 + rand() * 20, 2); } c.fillStyle = '#54595b'; c.fillRect(128, 18, 1, 56);
  }, { aniso });
  const wire = canvasMap(128, 128, (c, w, h) => { c.strokeStyle = 'rgba(190,196,200,.55)'; c.lineWidth = 1.6; for (let i = -8; i < 16; i++) { c.beginPath(); c.moveTo(i * 16, 0); c.lineTo(i * 16 + h, h); c.moveTo(i * 16, h); c.lineTo(i * 16 + h, 0); c.stroke(); } });
  // 旗。風の向きと強さが分かる
  const cloth = { dir: { value: new THREE.Vector2(1, 0) }, strong: { value: 0.3 } };
  const right = (s) => -(track.halfWidth(s) + Math.max(17, outer(s) + 6)), left = (s) => track.halfWidth(s) + 15;
  const railMat = flat({ map: rail, alphaTest: 0.5 }), wireMat = flat({ map: wire, transparent: true, depthWrite: false }), end = last - 60;
  wall(0, C.start - 70, 8, left, 0, 1.05, 4, railMat); wall(C.end + 30, end, 8, left, 0, 1.05, 4, railMat); wall(0, end, 6, right, 0, 1.05, 4, railMat);
  wall(0, end, 6, (s) => right(s) - 1.2, 0.8, 3.6, 1.4, wireMat, 1);
  const tyres = canvasMap(256, 128, (c, w, h) => {
    c.fillStyle = '#0c0d0e'; c.fillRect(0, 0, w, h);
    for (let x = 0; x < 4; x++) for (let y = 0; y < 5; y++) { const g = c.createLinearGradient(x * 64, 0, x * 64 + 64, 0); g.addColorStop(0, '#0b0b0c'); g.addColorStop(0.4, '#3b3d40'); g.addColorStop(1, '#0b0b0c'); c.fillStyle = g; c.beginPath(); c.roundRect ? c.roundRect(x * 64 + 1, y * 25.6 + 1, 62, 23, 9) : c.rect(x * 64 + 1, y * 25.6 + 1, 62, 23); c.fill(); }
    c.fillStyle = '#d9d3c2'; c.fillRect(0, 44, w, 34); c.fillStyle = '#1c7480'; c.fillRect(0, 44, w / 2, 34); c.fillStyle = 'rgba(0,0,0,.2)'; for (let i = 0; i < 60; i++) c.fillRect(rand() * w, 44 + rand() * 32, 1 + rand() * 9, 2);
  }, { aniso });
  wall(C.enter - 20, C.end + 60, 5, (s) => right(s) + 1.1, 0, 1.25, 2.6, flat({ map: tyres }));

  const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
  function join(list) {
    const P = [], K = [], c = new THREE.Color(), n = new THREE.Vector3();
    for (const [geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0] of list) {
      const g = geo.toNonIndexed().applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1))); P.push(...g.attributes.position.array);
      for (let i = 0; i < g.attributes.position.count; i++) { n.fromBufferAttribute(g.attributes.normal, i); const k = 0.62 + 0.3 * Math.max(0, n.y) + 0.12 * n.z + 0.1 * n.x; c.set(color).multiplyScalar(k); K.push(c.r, c.g, c.b); }
    }
    return shape(P, null, null, K);
  }
  const solid = flat({ vertexColors: true });
  // 道の上に、道の向きに合わせて置く（x が右、−z が前）
  const put = (o, s) => { const p = track.at(s); o.position.set(p.x, hill(p.x), -p.y); o.rotation.y = p.a - Math.PI / 2; o.updateMatrix(); return o; };
  const crowd = canvasMap(1024, 256, (c, w, h) => {
    c.fillStyle = '#6f7276'; c.fillRect(0, 0, w, h);
    for (let r = 0; r < 14; r++) {
      const y = r * (h / 14); c.fillStyle = '#3f4246'; c.fillRect(0, y + 14, w, 4);
      for (let x = 3; x < w; x += 7.2) if (rand() < 0.83) { const px = x + rand() * 2; c.fillStyle = ['#e8e4da', '#c44a2a', '#1f4f7a', '#2b2e33', '#d8b04a', '#8fa9bb', '#ffffff', '#54606a', '#a83232', '#3d6b4f'][(rand() * 10) | 0]; c.fillRect(px, y + 6, 6, 9); c.fillStyle = ['#c99a78', '#e0b795', '#8a5d43', '#2a211d'][(rand() * 4) | 0]; c.fillRect(px + 1.3, y + 1.5, 3.4, 4.6); }
    }
  }, { aniso, repeat: false });
  function stand(s, n, len) {
    const g = new THREE.Group(), d = 11, seat = new THREE.Mesh(new THREE.PlaneGeometry(len, 13).rotateX(-Math.PI / 2 + 0.5).rotateY(-Math.PI / 2), flat({ map: crowd })); seat.position.set(-n + d / 2, 5.2, 0);
    const parts = [[box(0.3, 1.9, len), '#c9c6bd', -n - 0.4, 0.95 + 0.4, 0], [box(0.4, 12.5, len), '#8d9094', -n + d + 0.6, 6.2, 0], [box(d + 5, 0.35, len + 2), '#d7d9da', -n + 4.2, 12.6, 0, 0, 0, 0.07], [box(0.15, 1, len + 2), '#1c7480', -n - 3.7, 12, 0]];
    for (let z = -len / 2; z <= len / 2; z += len / 6) parts.push([box(0.3, 12, 0.3), '#6f7478', -n + d - 1, 6, z]);
    g.add(seat, new THREE.Mesh(join(parts), solid)); scene.add(put(g, s)); g.updateMatrixWorld(true); g.traverse((o) => { o.matrixAutoUpdate = false; });
  }
  stand(C.start + 52, -98, 64); stand(C.end + 250, -36, 76); stand(track.finish - 60, -36, 90);
  // ゴールの門。鉄骨
  {
    const w = track.halfWidth(track.finish) + 4, L = [], steel = '#33373b';
    for (const x of [-w, w]) for (const z of [-0.5, 0.5]) L.push([box(0.14, 7.6, 0.14), steel, x, 3.8, z]);
    for (const y of [6.6, 7.6]) for (const z of [-0.5, 0.5]) L.push([box(2 * w, 0.12, 0.12), steel, 0, y, z]);
    for (let x = -w, i = 0; x < w; x += 1.1, i++) L.push([box(0.07, 1.4, 0.07), steel, x + 0.55, 7.1, 0.5, 0, 0, i % 2 ? 0.8 : -0.8]);
    for (let i = 0; i < 20; i++) for (let j = 0; j < 2; j++) L.push([box(0.6, 0.5, 0.05), (i + j) % 2 ? '#101113' : '#f3f1ea', -5.7 + i * 0.6, 6.85 + j * 0.5, 0.6]);
    scene.add(put(new THREE.Mesh(join(L), solid), track.finish));
  }
  // ブレーキの目印（数字は曲がり口までの距離）
  for (const d of [100, 50]) {
    const o = put(new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1), flat({ map: canvasMap(192, 128, (c, w, h) => { c.fillStyle = '#f4f2ea'; c.fillRect(0, 0, w, h); c.strokeStyle = '#17191b'; c.lineWidth = 6; c.strokeRect(5, 5, w - 10, h - 10); c.fillStyle = '#17191b'; c.font = '900 84px Arial,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(d, w / 2, h / 2 + 5); }, { aniso }) })), C.enter - d);
    o.translateX(track.halfWidth(0) + 2.6); o.translateY(1.35); scene.add(o);
    const leg = put(new THREE.Mesh(join([[box(0.07, 1.2, 0.07), '#4b4f52', -0.5, 0.6, -0.06], [box(0.07, 1.2, 0.07), '#4b4f52', 0.5, 0.6, -0.06]]), solid), C.enter - d); leg.translateX(track.halfWidth(0) + 2.6); scene.add(leg);
  }

  // ---- 林と木 ----
  let treeMat, treeShade, castTrees, glare;
  art.forest.anisotropy = aniso;
  const woods = (k) => flat({ map: art.forest, alphaTest: 0.3, alphaToCoverage: true, color: new THREE.Color(k * 1.25, k * 1.3, k * 1.15) });
  wall(0, end, 10, (s) => right(s) - 46, -0.5, 13.5, 88, woods(1.35)); wall(C.end + 90, end, 10, (s) => left(s) + 34, -0.5, 12.5, 82, woods(1.35));
  wall(-0, end, 14, (s) => right(s) - 120, 0, 24, 150, woods(1.1));
  wall(C.end + 330, end, 14, (s) => left(s) + 110, 0, 23, 150, woods(1.1)); wall(0, C.enter - 100, 8, (s) => left(s) + 24, -0.5, 12, 80, woods(1.3));
  {
    // 近い木は1本ずつ、いつもカメラの方を向く板
    const clear = (p, s) => { for (let q = 0; q < end; q += 12) if (Math.abs(q - s) > 40) { const r = track.at(q); if (Math.hypot(r.x - p.x, r.y - p.y) < 24) return false; } return true; }; // 折り返した道の上に木を置かない
    const spots = [], add = (s, n, kind, tall) => { const p = track.at(s, n); if (!clear(p, s)) return; spots.push([p.x, hill(p.x) - 0.15, -p.y, tall, kind, rand() < 0.5 ? 1 : -1, 0.85 + rand() * 0.3]); };
    const kinds = ['jacaranda_tree', 'island_tree_02', 'tree_small_02', 'searsia_burchellii', 'fir_tree_01', 'pine_tree_01'];
    const any = (s, n) => { const k = [0, 0, 2, 2, 4, 5, 3, 1][(rand() * 8) | 0]; add(s, n, k, [9, 7, 9, 3.6, 13, 13][k] * (0.8 + rand() * 0.45)); };
    const seats = [[C.start + 52, 42], [C.end + 250, 50], [track.finish - 60, 56]], free = (s) => seats.every(([q, r]) => Math.abs(s - q) > r);
    for (let s = 0; s < end; s += light ? 13 : 9) { if (free(s)) any(s + rand() * 8, right(s) - 8 - rand() * 24); if (s < C.enter - 90 || s > C.end + 70) any(s + rand() * 8, left(s) + 7 + rand() * 20); }
    for (let i = 0; i < 16; i++) { const p = track.at(C.start + 45, Math.max(track.tightRadius, 45)), a = rand() * 6.28, r = rand() * 26; const x = p.x - 14 + Math.cos(a) * r, y = p.y - 8 + Math.sin(a) * r; if (clear({ x, y }, -99)) spots.push([x, hill(x) - 0.1, -y, 3 + rand() * 3, rand() < 0.6 ? 3 : 1, 1, 1]); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = spots.length;
    const A = [], B = [], D = []; for (const [x, y, z, h, k, f, l] of spots) { const r = art.info.trees[kinds[k]]; A.push(x, y, z, h); B.push(...r); D.push(f * h * (r[2] * 2) / r[3], f, l * (k > 3 ? 1.5 : 1.12)); }
    g.setAttribute('spot', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); g.setAttribute('rect', new THREE.InstancedBufferAttribute(new Float32Array(B), 4)); g.setAttribute('look', new THREE.InstancedBufferAttribute(new Float32Array(D), 3));
    treeMat = mesh(g, new THREE.ShaderMaterial({
      side: THREE.DoubleSide, fog: true, toneMapped: false, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: null }, tint: { value: new THREE.Color(1, 1, 1) } }]),
      vertexShader: `attribute vec4 spot, rect; attribute vec3 look; varying vec2 vU; varying float vL;
        #include <fog_pars_vertex>
        void main(){ vec3 away = spot.xyz - cameraPosition; vec2 r = normalize(vec2(-away.z, away.x)); vec3 p = spot.xyz + vec3(r.x, 0., r.y) * position.x * abs(look.x) + vec3(0., position.y * spot.w, 0.);
        vU = rect.xy + vec2(look.y > 0. ? position.x + .5 : .5 - position.x, position.y) * rect.zw; vL = look.z * mix(.75, 1.05, position.y); vec4 mvPosition = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
        }`,
      fragmentShader: `uniform sampler2D map; uniform vec3 tint; varying vec2 vU; varying float vL;
        #include <common>
        #include <fog_pars_fragment>
        void main(){ vec4 c = texture2D(map, vU); if (c.a < .32) discard; gl_FragColor = vec4(c.rgb * vL * tint, 1.);
        #include <colorspace_fragment>
        #include <fog_fragment>
        }`,
    })).material; treeMat.uniforms.map.value = art.trees;
    // 木の影
    const blob = canvasMap(64, 64, (c) => { for (let i = 0; i < 60; i++) { const x = 32 + (rand() - 0.5) * 36, y = 32 + (rand() - 0.5) * 36, r = 5 + rand() * 8, q = c.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(8,14,6,.2)'); q.addColorStop(1, 'rgba(8,14,6,0)'); c.fillStyle = q; c.fillRect(0, 0, 64, 64); } }, { repeat: false });
    treeShade = flat({ map: blob, transparent: true, depthWrite: false }, 2); const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), treeShade, spots.length), o = new THREE.Object3D();
    castTrees = () => { const long = Math.min(2.6, 0.62 / Math.tan(look.el) + 0.15); spots.forEach(([x, , z, h, k], i) => { const l = h * long; o.position.set(x - Math.cos(SUN) * l * 0.55, hill(x - Math.cos(SUN) * l * 0.55) + 0.05, z + Math.sin(SUN) * l * 0.55); o.rotation.y = SUN; o.scale.set(l * 1.5, 1, h * (k > 3 ? 0.5 : 0.95)); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.instanceMatrix.needsUpdate = true; };
    m.frustumCulled = false; m.renderOrder = -4; scene.add(m);
  }

  // ---- 空と遠い山（カメラと一緒に動く） ----
  const far = new THREE.Group(), peaks = []; let skyMat, skyBall; scene.add(far);
  {
    const sky = new THREE.Mesh(new THREE.SphereGeometry(2300, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2), skyMat = new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false }));
    skyBall = sky; sky.position.y = -25; sky.renderOrder = -20; far.add(sky);
    [['#93a5b8', 2150, 175, 1.7, 0.5], ['#74899a', 1950, 105, 4.1, 0.75], ['#5d7568', 1750, 60, 2.3, 1]].forEach(([color, r, tall, ph], k) => {
      const P = [], I = [], K = [], n = 220, a = new THREE.Color(color), b = new THREE.Color(HAZE);
      for (let i = 0; i <= n; i++) {
        const t = (i / n) * Math.PI * 2, h = tall * (0.45 + 0.28 * Math.sin(t * 3 + ph) + 0.16 * Math.sin(t * 7 + ph * 2) + 0.08 * Math.sin(t * 17 + ph) + 0.035 * Math.sin(t * 41) + 0.02 * Math.sin(t * 90 + ph));
        P.push(Math.cos(t) * r, -40, Math.sin(t) * r, Math.cos(t) * r, Math.max(6, h), Math.sin(t) * r); K.push(b.r, b.g, b.b, a.r, a.g, a.b); if (i) I.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
      }
      const q = new THREE.Mesh(shape(P, null, I, K), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false, depthWrite: false, toneMapped: false })); q.renderOrder = -19 + k; far.add(q); peaks.push([q, a]);
    });
    // 夕日のまぶしさ
    glare = new THREE.Mesh(new THREE.PlaneGeometry(2600, 2600), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, depthTest: false, fog: false, toneMapped: false, blending: THREE.AdditiveBlending, map: canvasMap(256, 256, (c) => { const g = c.createRadialGradient(128, 128, 0, 128, 128, 128); [[0, 'rgba(255,244,214,1)'], [0.045, 'rgba(255,232,180,.95)'], [0.1, 'rgba(255,186,110,.5)'], [0.35, 'rgba(255,150,80,.18)'], [1, 'rgba(255,130,60,0)']].forEach(([t, k]) => g.addColorStop(t, k)); c.fillStyle = g; c.fillRect(0, 0, 256, 256); }, { repeat: false }) })); glare.renderOrder = 9; far.add(glare);
  }

  // ---- 車 ----
  const model = buildCar(light), paint = paintMaterial(), lampMat = new THREE.MeshBasicMaterial({ color: '#3a0805', toneMapped: false });
  const me = new THREE.Group(), tilt = new THREE.Group(), wheels = [];
  tilt.add(new THREE.Mesh(model.body, paint), new THREE.Mesh(model.lamp, lampMat));
  for (const w of model.spots) { const hub = new THREE.Group(), turn = new THREE.Mesh(w.geo, paint); hub.position.set(w.x, model.radius, w.z); if (w.flip) hub.rotation.y = Math.PI; hub.add(turn); me.add(hub); wheels.push({ hub, turn, flip: w.flip, front: w.z < 0 }); }
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 6.6).rotateX(-Math.PI / 2), flat({ transparent: true, depthWrite: false, map: canvasMap(128, 256, (c, w, h) => {
    const X = (x) => w / 2 + (x / 3.2) * w, Z = (z) => h / 2 + (z / 6.6) * h; if ('filter' in c) c.filter = 'blur(4px)'; c.fillStyle = 'rgba(4,6,10,.8)';
    for (const [x, z, a, b] of [[0, -2.5, 1.9, 0.5], [0, -1.4, 0.45, 2], [0, 0.6, 1.5, 1.9], [0, 1.7, 1, 0.9], [0, 2.25, 1, 0.5], [-0.8, -1.72, 0.36, 0.8], [0.8, -1.72, 0.36, 0.8], [-0.77, 1.66, 0.45, 0.8], [0.77, 1.66, 0.45, 0.8]]) c.fillRect(X(x - a / 2), Z(z - b / 2), (a / 3.2) * w, (b / 6.6) * h);
  }, { repeat: false }) }, 6)); shade.renderOrder = 0; me.add(tilt, shade); scene.add(me);
  const ghost = new THREE.Group(), veil = ghostMaterial(), deep = new THREE.MeshBasicMaterial({ colorWrite: false });
  for (const [mat, order] of [[deep, 1], [veil, 2]]) { const m = new THREE.Mesh(model.whole, mat); m.renderOrder = order; ghost.add(m); } // 先に奥行きだけ描き、中が透けないようにする
  const model2 = new THREE.Group(), gold = ghostMaterial('#e0a020', '#fff3c4'); for (const [mat, order] of [[deep, 1], [gold, 2]]) { const m = new THREE.Mesh(model.whole, mat); m.renderOrder = order; model2.add(m); } // 手本の車
  scene.add(ghost, model2); for (const o of [me, ghost, model2]) o.rotation.order = 'YXZ';

  // 砂ぼこりとタイヤの煙。広がりながら消える
  const N = light ? 44 : 70, dust = { p: new Float32Array(N * 3), c: new Float32Array(N * 4), z: new Float32Array(N), v: new Float32Array(N * 3), life: new Float32Array(N), next: 0, due: 0 };
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dust.p, 3)); dg.setAttribute('color', new THREE.BufferAttribute(dust.c, 4)); dg.setAttribute('size', new THREE.BufferAttribute(dust.z, 1));
  const puff = new THREE.Points(dg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { k: { value: 1 } },
    vertexShader: 'attribute vec4 color; attribute float size; uniform float k; varying vec4 c; void main(){ c = color; vec4 p = modelViewMatrix * vec4(position,1.); gl_Position = projectionMatrix * p; gl_PointSize = min(420., size * k / -p.z); }',
    fragmentShader: 'varying vec4 c; void main(){ vec2 q = gl_PointCoord - .5; float r = length(q) * 2.; float a = smoothstep(1., .1, r) * (.8 + .2 * sin(q.x * 17. + c.a * 9.) * sin(q.y * 15.)); gl_FragColor = vec4(c.rgb, c.a * a); }' }));
  puff.frustumCulled = false; puff.renderOrder = 3; scene.add(puff);

  // 雨粒。カメラのまわりだけに降らせる
  const drops = light ? 340 : 700, rain = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { time: now.time, eye: { value: new THREE.Vector3() }, run: { value: new THREE.Vector3() } },
    vertexShader: 'attribute float end; uniform float time; uniform vec3 eye, run; varying float a; void main(){ vec3 size = vec3(26., 15., 26.); vec3 p = position * size; p.y -= time * 19.; p = mod(p - eye, size) - size * .5 + eye; p += (vec3(0., 19., 0.) + run) * end * .022; a = .34 * (1. - end); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }',
    fragmentShader: 'varying float a; void main(){ gl_FragColor = vec4(.86, .9, .95, a + .05); }' }));
  { const P = [], E = []; for (let i = 0; i < drops; i++) { const q = [rand(), rand(), rand()]; P.push(...q, ...q); E.push(0, 1); } rain.geometry.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); rain.geometry.setAttribute('end', new THREE.Float32BufferAttribute(E, 1)); rain.frustumCulled = false; rain.renderOrder = 4; scene.add(rain); }
  // 旗の柱と布
  {
    const poles = [], root = [], U = [], K = [], I = [], spots = [[C.enter - 110, 13], [C.enter - 60, 13], [C.end + 60, 13], [C.end + 110, 13], [C.end + 160, 13], [C.end + 420, 13], [C.end + 470, 13], [track.finish - 30, 13]];
    for (const [s, n] of spots) {
      const p = track.at(s, n), y = hill(p.x), c1 = new THREE.Color(KERB[0]), c2 = new THREE.Color('#e8431c'), b = root.length / 3; poles.push([box(0.09, 6.4, 0.09), '#d5d8da', p.x, y + 3.2, -p.y]);
      for (let i = 0; i <= 8; i++) for (let j = 0; j <= 1; j++) { root.push(p.x, y + 5, -p.y); U.push(i / 8, j); const c = i < 4 ? c1 : c2; K.push(c.r, c.g, c.b); }
      for (let i = 0; i < 8; i++) { const a = b + i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const m = new THREE.Mesh(join(poles), solid); m.matrixAutoUpdate = false; m.frustumCulled = false; scene.add(m);
    const f = flat({ vertexColors: true }); f.onBeforeCompile = (s) => { Object.assign(s.uniforms, { time: now.time, dir: cloth.dir, strong: cloth.strong }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time, strong; uniform vec2 dir; attribute vec2 flag;').replace('#include <begin_vertex>', 'float w = sin(flag.x * 7. - time * (4. + 9. * strong)) * .22 * flag.x; vec3 transformed = position + vec3(dir.x, 0., dir.y) * flag.x * 2.1 * (.25 + .75 * strong) + vec3(-dir.y, 0., dir.x) * w + vec3(0., flag.y * 1.3 - flag.x * 1.5 * (1. - strong), 0.);'); };
    const g = shape(root, null, I, K); g.setAttribute('flag', new THREE.Float32BufferAttribute(U, 2)); mesh(g, f);
  }

  const cam = { yaw: Math.PI / 2, fov: 62, back: 6.6, ready: false }; let spin = 0, bump = 0, bumpV = 0;
  const slope = (x, a) => Math.atan((hill(x + Math.cos(a)) - hill(x - Math.cos(a))) / 2);
  const set = (o, x, y, a) => { o.position.set(x, hill(x) + 0.05, -y); o.rotation.set(slope(x, a), a - Math.PI / 2, 0); };
  let ratio = old?.ratio || Math.min(devicePixelRatio || 1, light ? 1.6 : 2), W = 0, H = 0;
  const resize = () => { W = innerWidth; H = innerHeight; renderer.setPixelRatio(ratio); renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix(); };
  resize();

  const tint = new THREE.Color();
  return {
    resize, renderer, raining: () => rain.visible,
    // 空と光を入れ替える
    setWeather(weather, art2) {
      look = LOOK[art2.id]; SUN = look.glare ? track.at(C.end + 50).a - 0.06 : look.az; windy = { tail: 1, head: -1 }[weather] || 0; tint.set(look.tint);
      const { sky, mirror } = art2; if (skyMat.map && skyMat.map !== sky) skyMat.map.dispose(); sky.generateMipmaps = false; sky.minFilter = THREE.LinearFilter; skyMat.map = sky; skyMat.needsUpdate = true;
      if (!mirrors[art2.id]) { mirror.mapping = THREE.EquirectangularReflectionMapping; mirrors[art2.id] = pm.fromEquirectangular(mirror).texture; } scene.environment = mirrors[art2.id];
      const u = art.info.sun[art2.id].u * Math.PI * 2; skyBall.rotation.y = -Math.atan2(-Math.sin(u), -Math.cos(u)) + SUN;
      scene.background.set(look.haze); scene.fog.color.set(look.haze); scene.fog.near = look.near; scene.fog.far = look.far;
      sun.color.set(look.sun); sun.intensity = look.power; fill.intensity = look.fill; sun.position.set(Math.cos(SUN) * Math.cos(look.el), Math.sin(look.el), -Math.sin(SUN) * Math.cos(look.el));
      for (const [m, c] of tinted) m.color.copy(c).multiply(tint); treeMat.uniforms.tint.value.copy(tint); shade.material.opacity = 0.45 + 0.55 * look.shade;
      // 遠い山は、もやの色に寄せる
      const haze = new THREE.Color(look.haze), c = new THREE.Color();
      for (const [q, a] of peaks) { const k = q.geometry.attributes.color; c.copy(a).multiply(tint).lerp(haze, look.far < 700 ? 0.86 : 0); for (let i = 0; i < k.count; i += 2) { k.setXYZ(i, haze.r, haze.g, haze.b); k.setXYZ(i + 1, c.r, c.g, c.b); } k.needsUpdate = true; }
      now.wet.value = look.wet; now.tone.value.set(look.tone); rain.visible = weather === 'rain'; castTrees(); treeShade.opacity = look.shade;
      glare.visible = !!look.glare; if (look.glare) { const e = 0.1; glare.position.set(Math.cos(SUN) * Math.cos(e), Math.sin(e), -Math.sin(SUN) * Math.cos(e)).multiplyScalar(1800); glare.lookAt(0, 0, 0); }
      const to = track.at(C.end + 50).a + (windy < 0 ? Math.PI : 0); cloth.dir.value.set(Math.cos(to), -Math.sin(to)); cloth.strong.value = windy ? 1 : weather === 'rain' ? 0.25 : 0.4;
    },
    setCar(kind) { const u = paint.userData.look, [a, b, c] = LOOKS[kind]; u.cBase.value.set(a); u.cHot.value.set(b); u.cTeal.value.set(c); },
    // 重い端末では、次の走りから画面の細かさを下げる
    lighten() { if (ratio <= 0.8) return false; ratio = Math.max(0.8, ratio * 0.8); resize(); return true; },
    get ratio() { return ratio; },
    reset() { cam.ready = false; dust.life.fill(0); dust.c.fill(0); dg.attributes.color.needsUpdate = true; },
    // pose: {x,y,a}, car: 物理の状態, other: 昨日の自分 {x,y,a} か null, guide: 手本の車 か null, wide: 題名と紹介画像用の、引いた眺め
    draw(pose, car, other, guide, dt, wide) {
      now.time.value = (now.time.value + dt) % 1000;
      set(me, pose.x, pose.y, pose.a);
      const calm = Math.min(1, car.v / 12), gas = car.phase === 'gas';
      // 路面の細かい凹凸で、車体が小さく震える
      const kick = (Math.random() - 0.5) * (car.off > 0 ? 9 : 1.5) * calm; bumpV += (-bump * 900 - bumpV * 22) * dt + kick * dt * 9; bump = Math.max(-0.03, Math.min(0.03, bump + bumpV * dt));
      tilt.position.y = bump; tilt.rotation.x = car.sway * 0.017 * calm; tilt.rotation.z = -car.across * 0.0016;
      const slip = Math.sign(car.across) * Math.min(0.12, car.slide * 0.3 + Math.abs(car.across) * 0.003); me.rotation.y += slip;
      spin -= (car.v / model.radius) * dt; const steer = car.v > 1 ? Math.max(-0.35, Math.min(0.35, (car.across / Math.max(60, car.v * car.v)) * 3.4 + (car.phase === 'brake' ? car.steer * 0.05 : 0) - slip)) : 0;
      for (const w of wheels) { w.turn.rotation.x = w.flip ? -spin : spin; if (w.front) w.hub.rotation.y = (w.flip ? Math.PI : 0) + steer; }
      const away = pose.a + slip - SUN; shade.position.set(-Math.sin(away) * 0.3, 0.012, Math.cos(away) * 0.3);
      lampMat.color.set(car.brake > 0 ? '#ff2a14' : '#3a0805');

      for (const [who, o, skin, lane] of [[ghost, other, veil, guide ? 3 : 3.6], [model2, guide, gold, 5.9]]) {
        who.visible = !!o; if (!o) continue;
        // 直線では重ならないよう、左の車線に寄せて見せる（道のり方向の位置は記録のまま）
        const q = track.locate(o.x, o.y, o.s), out = lane * smooth((q.s - C.end + 10) / 90);
        set(who, o.x - Math.sin(q.a) * out, o.y + Math.cos(q.a) * out, o.a);
        skin.uniforms.alpha.value = 0.22 + 0.6 * smooth((Math.hypot(who.position.x - me.position.x, who.position.z - me.position.z) - 0.8) / 2.6);
      }

      // カメラ。曲がる先を少しのぞく
      const s = car.s, look = track.at(s + 16 + car.v * 0.45);
      const to = Math.atan2(look.y - pose.y, look.x - pose.x), corner = smooth((s - C.enter + 60) / 40) * (1 - smooth((s - C.end) / 60));
      const want = pose.a + wrap(to - pose.a) * 0.78 * corner;
      const speed = smooth((car.v - 30) / 55), fov = (W < H ? 64 : 48) + 17 * speed, back = 6.9 + (car.throttle && gas ? 0.6 : 0) - car.brake * 0.5;
      if (!cam.ready) { cam.yaw = want; cam.fov = fov; cam.back = back; cam.ready = true; }
      const k = 1 - Math.exp(-dt * 7), slow = 1 - Math.exp(-dt * 2.5);
      cam.yaw += wrap(want - cam.yaw) * k; cam.fov += (fov - cam.fov) * slow; cam.back += (back - cam.back) * slow;
      const cx = pose.x - Math.cos(cam.yaw) * cam.back, cy = pose.y - Math.sin(cam.yaw) * cam.back, shake = speed * 0.014 + (car.off > 0 && car.v > 1 ? 0.05 : 0);
      camera.position.set(cx, Math.max(hill(cx) + 1.3, hill(pose.x) + 2.25) + (Math.random() - 0.5) * shake, -cy);
      if (wide) { cam.yaw = pose.a + wide.turn; cam.fov = wide.fov; camera.position.set(pose.x - Math.cos(cam.yaw) * wide.back, hill(pose.x) + wide.up, -(pose.y - Math.sin(cam.yaw) * wide.back)); }
      camera.lookAt(pose.x + Math.cos(cam.yaw) * 9, hill(pose.x) + 1.05 + (wide ? wide.tilt : 0) + Math.tan(slope(pose.x, cam.yaw)) * 9, -(pose.y + Math.sin(cam.yaw) * 9));
      if (!wide) camera.rotateZ(-car.across * 0.0022);
      camera.fov = cam.fov; camera.updateProjectionMatrix(); far.position.set(camera.position.x, camera.position.y, camera.position.z);
      puff.material.uniforms.k.value = (H * ratio) / (2 * Math.tan((cam.fov * Math.PI) / 360));

      if (rain.visible) { rain.material.uniforms.eye.value.copy(camera.position); rain.material.uniforms.run.value.set(-Math.cos(pose.a) * car.v, 0, Math.sin(pose.a) * car.v); }
      const stony = car.off > 0 && car.v > 2, spray = look === LOOK.rain && car.v > 12, smoky = stony || spray ? 1 : car.slide > 0.1 && car.v > 15 ? 0.3 : 0;
      dust.due -= dt;
      if (smoky && dust.due <= 0) {
        dust.due = 0.022; const i = dust.next = (dust.next + 1) % N, r = Math.random() < 0.5 ? -0.77 : 0.77, b = stony ? 1.7 : car.phase === 'brake' ? -1.7 : 1.7;
        dust.life[i] = 1; dust.p.set([pose.x - Math.cos(pose.a) * b - Math.sin(pose.a) * r, hill(pose.x) + 0.2, -(pose.y - Math.sin(pose.a) * b + Math.cos(pose.a) * r)], i * 3);
        dust.v.set([Math.cos(pose.a) * car.v * 0.25 + (Math.random() - 0.5) * 2, 0.7 + Math.random() * (stony ? 2 : 0.7), -Math.sin(pose.a) * car.v * 0.25 + (Math.random() - 0.5) * 2], i * 3);
        dust.c.set(stony ? [0.7, 0.62, 0.5, 0.6] : [0.86, 0.87, 0.89, 0.26], i * 4);
      }
      for (let i = 0; i < N; i++) if (dust.life[i] > 0) {
        const l = dust.life[i] = Math.max(0, dust.life[i] - dt * 1.1); for (let j = 0; j < 3; j++) { dust.p[i * 3 + j] += dust.v[i * 3 + j] * dt; dust.v[i * 3 + j] *= 1 - dt * 1.6; }
        dust.z[i] = 0.7 + (1 - l) * 3.4; dust.c[i * 4 + 3] = l * l * (dust.c[i * 4] < 0.8 ? 0.6 : 0.26);
      }
      puff.visible = dust.life.some((l) => l > 0);
      for (const a of ['position', 'color', 'size']) dg.attributes[a].needsUpdate = true;
      renderer.render(scene, camera);
    },
    // ステージを替える時に、画像用のメモリーを空ける。写真は次の景色でも使うので残す
    dispose() {
      const keep = new Set([...Object.values(art), skyMat.map]), drop = (m) => { if (m.map && !keep.has(m.map)) m.map.dispose(); m.dispose(); };
      scene.traverse((o) => { o.geometry?.dispose(); o.dispose?.(); if (o.material) [o.material].flat().forEach(drop); }); pm.dispose();
    },
    warmUp() { const was = [rain.visible, glare.visible]; ghost.visible = model2.visible = puff.visible = rain.visible = glare.visible = true; for (const t of Object.values(art)) if (t.isTexture) renderer.initTexture(t); renderer.compile(scene, camera); [rain.visible, glare.visible] = was; },
  };
}
