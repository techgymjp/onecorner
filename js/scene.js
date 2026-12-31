// 見た目。実在のコースの景色、縁石の色、看板は使わない。
// スマホで軽く動くように、影なし・部品は種類ごとに1回で描く。
import * as THREE from '../vendor/three.module.min.js';

const smooth = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// 丘。左（出口の方）へ行くほど上がり、直線の途中からゆるく下る
export const hill = (x) => 6.5 * smooth((-x - 45) / 150) - 9 * smooth((-x - 260) / 900);

const COLOR = {
  zenith: '#3f8cbf', sky: '#9fd0e2', horizon: '#ffe6c4', haze: '#f1dcc0',
  grass: '#7da24d', grassDark: '#6b9143', road: '#5b5f66', gravel: '#dcc096',
  kerbA: '#1d7f8c', kerbB: '#fff4dc', line: '#fbf6ea', hot: '#f0562b',
};
let seed = 11;
const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

function picture(w, h, paint, anisotropy) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = anisotropy;
  return t;
}
const specks = (g, w, h, n, tones, sx, sy) => {
  for (let i = 0; i < n; i++) { g.fillStyle = tones[(rand() * tones.length) | 0]; g.fillRect(rand() * w, rand() * h, sx * (0.5 + rand()), sy * (0.5 + rand())); }
};

export function createScene(canvas, track, light) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !light, powerPreference: 'high-performance', stencil: false });
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(COLOR.haze, 160, 1050);
  const camera = new THREE.PerspectiveCamera(72, 1, 0.8, 2600);
  scene.add(new THREE.HemisphereLight('#e9f4ff', '#a39a6a', 2.1));
  const sun = new THREE.DirectionalLight('#ffe2b4', 2.3); sun.position.set(0.5, 0.9, 0.55); scene.add(sun);
  const aniso = Math.min(light ? 4 : 8, renderer.capabilities.getMaxAnisotropy());
  const C = track.corner;

  const mesh = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.matrixAutoUpdate = false; m.frustumCulled = false; scene.add(m); return m; };
  const flat = (o, layer) => new THREE.MeshBasicMaterial({ ...o, polygonOffset: true, polygonOffsetFactor: -layer, polygonOffsetUnits: -layer * 2 });

  // 道に沿った帯
  function ribbon(from, to, step, nAt, lift, uv = [1, 12], paint) {
    const P = [], U = [], K = [], I = []; let rows = 0; const cols = nAt(from).length;
    for (let s = from; ; s = Math.min(to, s + step(s))) {
      nAt(s).forEach((n) => { const p = track.at(s, n); P.push(p.x, hill(p.x) + lift, -p.y); U.push(n / uv[0], s / uv[1]); if (paint) K.push(...paint(s)); });
      rows++; if (s >= to) break;
    }
    for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) { const a = r * cols + c, b = a + cols; I.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    if (paint) g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3));
    g.setIndex(I); return g;
  }
  const last = track.total - 2;
  const fine = (s) => (s > C.start - 30 && s < C.end + 30 ? 2.5 : 8);

  // 草地（丘の形は x だけで決まるので、細長い板で足りる）
  {
    const P = [], U = [], I = []; let i = 0;
    for (let x = 900; x > -2300; x -= x > 60 || x < -1200 ? 80 : x < -300 ? 20 : 5, i++) {
      for (const y of [-1700, 1500]) { P.push(x, hill(x) - 0.06, -y); U.push(x / 24, y / 24); }
      if (i) I.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
    mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, map: picture(256, 256, (c, w, h) => {
      c.fillStyle = COLOR.grass; c.fillRect(0, 0, w, h); c.fillStyle = COLOR.grassDark; c.fillRect(0, 0, w / 2, h);
      specks(c, w, h, 1500, ['#8bb05a55', '#5d823955', '#a3bd6455'], 3, 5);
    }, aniso) }));
  }
  // 砂利。外側は広く取り、止まり切れる場所にする
  const outer = (s) => 9 + 66 * smooth((s - (C.start - 75)) / 70) * (1 - smooth((s - C.end - 70) / 130));
  mesh(ribbon(0, last, fine, (s) => { const o = outer(s), w = track.halfWidth(s); return [-w - o, -w - o * 0.6, -w - o * 0.3, -w - 0.5, w + 0.5, w + 8]; }, 0.0, [7, 7]), flat({ side: THREE.DoubleSide, map: picture(128, 128, (c, w, h) => {
    c.fillStyle = COLOR.gravel; c.fillRect(0, 0, w, h); specks(c, w, h, 1500, ['#cbae8288', '#efd9b588', '#b99c7288'], 3, 3);
  }, aniso) }, 1));
  // 路面
  mesh(ribbon(0, last, fine, (s) => { const w = track.halfWidth(s); return [-w, 0, w]; }, 0.03, [8, 16]), flat({ side: THREE.DoubleSide, map: picture(256, 512, (c, w, h) => {
    c.fillStyle = COLOR.road; c.fillRect(0, 0, w, h); specks(c, w, h, 900, ['#4f535a55', '#6d717855', '#7b7e8433'], 1.4, 40); specks(c, w, h, 2200, ['#4a4e5555', '#7a7e8555'], 1.2, 1.6);
    c.fillStyle = '#4a4d5455'; c.fillRect(0, h * 0.3, w, 5); c.fillRect(0, h * 0.8, w, 3);
  }, aniso) }, 2));
  // 白線と縁石
  for (const side of [-1, 1]) {
    mesh(ribbon(0, last, fine, (s) => { const w = track.halfWidth(s) * side; return [w - 0.22 * side, w]; }, 0.045), flat({ color: COLOR.line, side: THREE.DoubleSide }, 3));
    const P = [], K = [], a = new THREE.Color(COLOR.kerbA), b = new THREE.Color(COLOR.kerbB);
    for (let s = C.start - 30, i = 0; s < C.end + 60; s += 2.5, i++) {
      const c = i % 2 ? a : b, q = (ss, out) => { const p = track.at(ss, side * (track.halfWidth(ss) + out)); return [p.x, hill(p.x) + 0.05 + out * 0.05, -p.y]; };
      const A = q(s, 0), B = q(s, 1), D = q(s + 2.5, 0), E = q(s + 2.5, 1);
      P.push(...A, ...B, ...D, ...B, ...E, ...D); for (let j = 0; j < 6; j++) K.push(c.r, c.g, c.b);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3));
    mesh(g, flat({ vertexColors: true, side: THREE.DoubleSide }, 3));
  }
  // ゴールの線
  {
    const w = track.halfWidth(track.finish), P = [], K = [];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 15; c++) {
      const v = (r + c) % 2 ? 0.05 : 0.95, q = (ds, k) => { const p = track.at(track.finish + ds, -w + (2 * w * k) / 15); return [p.x, hill(p.x) + 0.05, -p.y]; };
      P.push(...q(r, c), ...q(r, c + 1), ...q(r + 1, c), ...q(r, c + 1), ...q(r + 1, c + 1), ...q(r + 1, c)); for (let j = 0; j < 6; j++) K.push(v, v, v);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3));
    mesh(g, flat({ vertexColors: true, side: THREE.DoubleSide }, 4));
  }

  // 箱などを1つにまとめる（色は頂点に持たせる）
  function join(list) {
    const P = [], N = [], K = [];
    for (const [geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0] of list) {
      const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
      const c = new THREE.Color(color); P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array);
      for (let i = 0; i < g.attributes.position.count; i++) K.push(c.r, c.g, c.b);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3));
    return g;
  }
  const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
  const paint = new THREE.MeshLambertMaterial({ vertexColors: true });
  const place = (geo, spots, mat = paint) => {
    const m = new THREE.InstancedMesh(geo, mat, spots.length), o = new THREE.Object3D();
    spots.forEach((p, i) => { o.position.set(p.x, hill(p.x) + (p.lift || 0), -p.y); o.rotation.y = p.a || 0; o.scale.setScalar(p.k || 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
    m.frustumCulled = false; scene.add(m);
  };
  // 直線の両わきの柱。流れて速さが見える
  const posts = [];
  for (let s = C.end + 40; s < last - 200; s += 20) for (const side of [-1, 1]) posts.push(track.at(s, side * (track.halfWidth(s) + 5)));
  for (let s = 0; s < C.start - 85; s += 15) posts.push(track.at(s, 11));
  place(join([[box(0.16, 1.1, 0.16), '#fff6e2', 0, 0.55], [box(0.18, 0.28, 0.18), COLOR.hot, 0, 0.95]]), posts);
  // ブレーキの目印（帯の数が減っていく）
  [100, 75, 50].forEach((d, i) => {
    const p = track.at(C.start - d, -track.halfWidth(0) - 3.2), parts = [[box(1.7, 2, 0.1), '#fff6e2', 0, 1.7], [box(0.12, 1, 0.08), '#5a5a55', 0, 0.4]];
    for (let j = 0; j < 3 - i; j++) parts.push([box(0.24, 1.5, 0.05), COLOR.kerbA, (j - (2 - i) / 2) * 0.46, 1.7, 0.06]);
    place(join(parts), [p]);
  });
  // ゴールの門
  {
    const p = track.at(track.finish), w = track.halfWidth(track.finish) + 3.5;
    place(join([[box(0.5, 7, 0.5), '#fff6e2', -w, 3.5], [box(0.5, 7, 0.5), '#fff6e2', w, 3.5], [box(2 * w + 0.5, 1.1, 0.5), COLOR.hot, 0, 6.8]]), [{ ...p, a: p.a - Math.PI / 2 }]);
  }
  // 木
  {
    const leaf = new THREE.IcosahedronGeometry(1, 0), a = leaf.clone().scale(2.5, 2.9, 2.5), b = leaf.clone().scale(1.8, 2, 1.8);
    const tree = join([[new THREE.CylinderGeometry(0.22, 0.32, 2.4, 5), '#7b6247', 0, 1.1], [a, '#547f43', 0, 4.4], [b, '#6d9a4e', 0.8, 6.3, 0.4]]);
    const spots = [], clear = (p) => { for (let s = 0; s < C.end + 200; s += 12) { const q = track.at(s, s > C.start - 80 ? -30 : 0); if (Math.hypot(p.x - q.x, p.y - q.y) < (s > C.start - 80 ? 58 : 24)) return false; } return true; };
    const add = (s, n) => { const p = track.at(s, n); if (clear(p)) spots.push({ x: p.x, y: p.y, a: rand() * 6, k: 0.75 + rand() * 0.8 }); };
    for (let s = C.end + 60; s < last - 150; s += light ? 17 : 12) { add(s, 24 + rand() * 30); add(s, -26 - rand() * 34); }
    for (let i = 0; i < (light ? 70 : 120); i++) add(C.start - 90 + rand() * (C.end - C.start + 150), -88 - rand() * 60);
    for (let s = 0; s < C.start; s += 13) { add(s, -26 - rand() * 30); add(s, 26 + rand() * 12); }
    place(tree, spots);
  }

  // 空と遠い山。カメラと一緒に動く
  const far = new THREE.Group(); scene.add(far);
  {
    const g = new THREE.SphereGeometry(2000, 20, 12), K = [], stops = [[-0.2, COLOR.haze], [0.02, COLOR.horizon], [0.2, '#cfe4e2'], [0.42, COLOR.sky], [1, COLOR.zenith]].map(([h, c]) => [h, new THREE.Color(c)]);
    const c = new THREE.Color();
    for (let i = 0; i < g.attributes.position.count; i++) {
      const h = g.attributes.position.getY(i) / 2000; let j = 0; while (j < stops.length - 2 && h > stops[j + 1][0]) j++;
      c.lerpColors(stops[j][1], stops[j + 1][1], Math.min(1, Math.max(0, (h - stops[j][0]) / (stops[j + 1][0] - stops[j][0])))); K.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3));
    const sky = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })); sky.renderOrder = -10; far.add(sky);
    [['#b9cdc9', 1900, 150, 1.7], ['#9dbba6', 1700, 85, 4.1]].forEach(([color, r, tall, ph], k) => {
      const P = [], I = [], n = 96;
      for (let i = 0; i <= n; i++) {
        const t = (i / n) * Math.PI * 2, h = tall * (0.45 + 0.3 * Math.sin(t * 3 + ph) + 0.18 * Math.sin(t * 8 + ph * 2) + 0.09 * Math.sin(t * 19));
        P.push(Math.cos(t) * r, -40, Math.sin(t) * r, Math.cos(t) * r, Math.max(4, h), Math.sin(t) * r); if (i) I.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
      }
      const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); m.setIndex(I);
      const q = new THREE.Mesh(m, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, fog: false, depthWrite: false })); q.renderOrder = -9 + k; far.add(q);
    });
  }

  // 車（特定の実車に似せない）。前が −z
  const side = (pts, width, bevel) => {
    const sh = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
    return new THREE.ExtrudeGeometry(sh, { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1 }).translate(0, 0, -(width - bevel * 2) / 2).rotateY(-Math.PI / 2);
  };
  const wheel = new THREE.CylinderGeometry(0.33, 0.33, 0.26, light ? 10 : 16).rotateZ(Math.PI / 2);
  const body = side([[-2.05, 0.3], [2.0, 0.3], [2.05, 0.74], [1.9, 0.84], [1.0, 0.86], [-0.8, 0.78], [-1.9, 0.6], [-2.1, 0.48]], 1.8, 0.08);
  const glass = side([[1.62, 0.84], [0.72, 1.24], [-0.12, 1.24], [-0.98, 0.78]], 1.44, 0.06);
  const wheels = [[-0.8, -1.3], [0.8, -1.3], [-0.8, 1.28], [0.8, 1.28]].map(([x, z]) => [wheel, '#24272b', x, 0.33, z]);
  const carGeo = join([[body, '#fffaf0'], [glass, '#25404c'], [box(1.26, 0.07, 0.86), '#fffaf0', 0, 1.31, 0.3], [box(0.3, 0.02, 0.86), COLOR.hot, 0, 1.352, 0.3],
    [box(1.62, 0.3, 0.06), '#2b3034', 0, 0.42, 2.12], [box(1.7, 0.06, 0.3), COLOR.hot, 0, 0.93, 1.98], [box(0.5, 0.14, 0.03), '#fff6e2', 0, 0.44, 2.16], ...wheels]);
  const lamps = join([[box(0.44, 0.13, 0.05), '#ffffff', -0.6, 0.72, 2.13], [box(0.44, 0.13, 0.05), '#ffffff', 0.6, 0.72, 2.13]]);
  const shade = new THREE.PlaneGeometry(2.5, 5).rotateX(-Math.PI / 2);
  const shadeMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -10, map: picture(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 10, 32, 32, 32); g.addColorStop(0, '#0a1418b8'); g.addColorStop(1, '#0a141800'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); }, 1) });

  const me = new THREE.Group(), tilt = new THREE.Group();
  const lampMat = new THREE.MeshBasicMaterial({ color: '#8c1d14' });
  tilt.add(new THREE.Mesh(carGeo, paint), new THREE.Mesh(lamps, lampMat)); me.add(tilt, new THREE.Mesh(shade, shadeMat)); scene.add(me);
  const ghost = new THREE.Group();
  const veil = new THREE.MeshLambertMaterial({ color: '#8ff0ff', emissive: '#2aa7c4', emissiveIntensity: 0.55, transparent: true, opacity: 0.5 });
  const g1 = new THREE.Mesh(carGeo, new THREE.MeshBasicMaterial({ colorWrite: false })), g2 = new THREE.Mesh(carGeo, veil); // 先に奥行きだけ描いて、中が透けて見えないようにする
  g1.renderOrder = 1; g2.renderOrder = 2; ghost.add(g1, g2); scene.add(ghost);
  for (const o of [me, ghost]) o.rotation.order = 'YXZ';

  // 砂ぼこりとタイヤの煙
  const N = 40, dust = { p: new Float32Array(N * 3), c: new Float32Array(N * 4), v: new Float32Array(N * 3), life: new Float32Array(N), next: 0, due: 0 };
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dust.p, 3)); dg.setAttribute('color', new THREE.BufferAttribute(dust.c, 4));
  const puff = new THREE.Points(dg, new THREE.PointsMaterial({ size: 2.1, vertexColors: true, transparent: true, depthWrite: false, map: picture(32, 32, (c) => { const g = c.createRadialGradient(16, 16, 1, 16, 16, 16); g.addColorStop(0, '#fff'); g.addColorStop(1, '#fff0'); c.fillStyle = g; c.fillRect(0, 0, 32, 32); }, 1) }));
  puff.frustumCulled = false; puff.renderOrder = 3; scene.add(puff);

  const cam = { yaw: Math.PI / 2, fov: 72, back: 7.6, ready: false };
  const slope = (x, a) => Math.atan((hill(x + Math.cos(a)) - hill(x - Math.cos(a))) / 2);
  const set = (o, x, y, a) => { o.position.set(x, hill(x) + 0.05, -y); o.rotation.set(slope(x, a), a - Math.PI / 2, 0); };
  let ratio = Math.min(devicePixelRatio || 1, light ? 1.5 : 2), W = 0, H = 0;
  const resize = () => {
    W = innerWidth; H = innerHeight; renderer.setPixelRatio(ratio); renderer.setSize(W, H, false);
    camera.aspect = W / H; camera.updateProjectionMatrix();
  };
  resize();

  return {
    resize, renderer,
    // 重い端末では、次の走りから画面の細かさを下げる
    lighten() { if (ratio <= 0.8) return false; ratio = Math.max(0.8, ratio * 0.8); resize(); return true; },
    get ratio() { return ratio; },
    reset() { cam.ready = false; dust.life.fill(0); dust.c.fill(0); dg.attributes.color.needsUpdate = true; },
    // pose: {x,y,a}, car: 物理の状態, other: 昨日の自分 {x,y,a} か null
    // wide: 題名と紹介画像用の、引いた眺め
    draw(pose, car, other, dt, wide) {
      set(me, pose.x, pose.y, pose.a);
      const near = Math.max(0, 1 - car.v / 12);
      tilt.rotation.x = car.sway * 0.035 * (1 - near);
      tilt.rotation.z = -car.across * 0.0042;
      tilt.rotation.y = Math.sign(car.across) * Math.min(0.13, car.slide * 0.3 + Math.abs(car.across) * 0.004);
      lampMat.color.set(car.brake > 0 ? '#ff3b22' : '#8c1d14');

      ghost.visible = !!other;
      if (other) {
        // 直線では重ならないよう、左の車線に寄せて見せる（道のり方向の位置は記録のまま）
        const q = track.locate(other.x, other.y, other.s), out = 3.6 * smooth((q.s - C.end + 10) / 90);
        set(ghost, other.x - Math.sin(q.a) * out, other.y + Math.cos(q.a) * out, other.a);
        const d = Math.hypot(ghost.position.x - me.position.x, ghost.position.z - me.position.z);
        veil.opacity = 0.14 + 0.4 * smooth((d - 0.8) / 2.6);
      }

      // カメラ。曲がる先を少しのぞく
      const s = car.s, look = track.at(s + 16 + car.v * 0.45);
      const to = Math.atan2(look.y - pose.y, look.x - pose.x), corner = smooth((s - C.start + 60) / 40) * (1 - smooth((s - C.end) / 60));
      const want = pose.a + wrap(to - pose.a) * 0.78 * corner;
      const speed = smooth((car.v - 30) / 55), fov = (W < H ? 70 : 52) + 15 * speed, back = 7.6 + (car.throttle && car.phase === 'gas' ? 0.7 : 0) - car.brake * 0.5;
      if (!cam.ready) { cam.yaw = want; cam.fov = fov; cam.back = back; cam.ready = true; }
      const k = 1 - Math.exp(-dt * 7), slow = 1 - Math.exp(-dt * 2.5);
      cam.yaw += wrap(want - cam.yaw) * k; cam.fov += (fov - cam.fov) * slow; cam.back += (back - cam.back) * slow;
      const cx = pose.x - Math.cos(cam.yaw) * cam.back, cy = pose.y - Math.sin(cam.yaw) * cam.back;
      const shake = speed * 0.012 + (car.off > 0 && car.v > 1 ? 0.05 : 0);
      camera.position.set(cx, Math.max(hill(cx) + 1.6, hill(pose.x) + 2.95) + (Math.random() - 0.5) * shake, -cy);
      if (wide) { cam.yaw = pose.a + wide.turn; cam.fov = wide.fov; camera.position.set(pose.x - Math.cos(cam.yaw) * wide.back, hill(pose.x) + wide.up, -(pose.y - Math.sin(cam.yaw) * wide.back)); }
      camera.lookAt(pose.x + Math.cos(cam.yaw) * 9, hill(pose.x) + 1.35 + (wide ? wide.tilt : 0) + Math.tan(slope(pose.x, cam.yaw)) * 9, -(pose.y + Math.sin(cam.yaw) * 9));
      camera.fov = cam.fov; camera.updateProjectionMatrix();
      far.position.copy(camera.position);

      const smoky = car.off > 0 && car.v > 2 ? 1 : car.slide > 0.12 && car.v > 15 ? 0.35 : 0;
      dust.due -= dt;
      if (smoky && dust.due <= 0) {
        dust.due = 0.025; const i = dust.next = (dust.next + 1) % N, r = Math.random() - 0.5;
        dust.life[i] = 1; dust.p.set([pose.x - Math.cos(pose.a) * 1.6 - Math.sin(pose.a) * r * 2, hill(pose.x) + 0.4, -(pose.y - Math.sin(pose.a) * 1.6 + Math.cos(pose.a) * r * 2)], i * 3);
        dust.v.set([r * 2, 1.2 + Math.random(), (Math.random() - 0.5) * 2], i * 3);
        dust.c.set(car.off > 0 ? [0.78, 0.6, 0.38, 0.8] : [0.9, 0.9, 0.9, 0.35], i * 4);
      }
      for (let i = 0; i < N; i++) if (dust.life[i] > 0) {
        dust.life[i] = Math.max(0, dust.life[i] - dt * 1.3); for (let j = 0; j < 3; j++) dust.p[i * 3 + j] += dust.v[i * 3 + j] * dt;
        dust.c[i * 4 + 3] = dust.life[i] * (dust.c[i * 4] < 0.85 ? 0.8 : 0.35);
      }
      puff.visible = dust.life.some((l) => l > 0);
      dg.attributes.position.needsUpdate = dg.attributes.color.needsUpdate = true;
      renderer.render(scene, camera);
    },
    warmUp() { ghost.visible = puff.visible = true; renderer.compile(scene, camera); },
  };
}
