// 車輪がむき出しの1人乗りレースカー。独自の形と配色で、実在の車・チーム・企業の印は使わない。
// 向き: 前が −z、右が ＋x、上が ＋y。長さはメートル
import * as THREE from '../vendor/three.module.min.js';

const C = { ivory: '#f4efe2', hot: '#e8431c', teal: '#0f6e7c', carbon: '#101214', soft: '#1b1d20', metal: '#a9adb2', black: '#050506' };
const pow = (v, p) => Math.sign(v) * Math.abs(v) ** p;
const rom = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

// 面がどれも外を向くように、必要なら裏返す
function outward(P, I) {
  let v = 0; for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3]; v += P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) + P[a + 1] * (P[b + 2] * P[c] - P[b] * P[c + 2]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c]); }
  if (v < 0) for (let i = 0; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]];
}
// 断面を並べて、なめらかな胴体を作る。断面: [z, 半分の幅, 下, 上, 上の幅の割合, 角の丸さ, 横のずれ]
function loft(rows, sub, seg) {
  const P = [], I = [], n = rows.length, line = [];
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < sub; k++) line.push(rows[0].map((_, j) => rom(rows[Math.max(0, i - 1)][j], rows[i][j], rows[i + 1][j], rows[Math.min(n - 1, i + 2)][j], k / sub)));
  line.push(rows[n - 1]);
  const ring = ([z, w, y0, y1, top, round, x]) => {
    for (let k = 0; k <= seg; k++) { const a = (k / seg) * Math.PI * 2 - Math.PI / 2, v = (pow(Math.sin(a), round) + 1) / 2; P.push(x + w * pow(Math.cos(a), round) * (1 + (top - 1) * v), y0 + (y1 - y0) * v, z); }
  };
  line.forEach(ring); const c = seg + 1;
  for (let r = 0; r < line.length - 1; r++) for (let k = 0; k < seg; k++) { const a = r * c + k, b = a + c; I.push(a, b, a + 1, a + 1, b, b + 1); }
  for (const [r, flip] of [[0, false], [line.length - 1, true]]) { // 両端をふさぐ
    const o = P.length / 3, L = line[r]; P.push(L[6], (L[2] + L[3]) / 2, L[0]);
    for (let k = 0; k < seg; k++) { const a = r * c + k; flip ? I.push(o, a + 1, a) : I.push(o, a, a + 1); }
  }
  outward(P, I);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
  const N = g.attributes.normal; // 輪のつなぎ目で光が途切れないようにする
  for (let r = 0; r < line.length; r++) { const a = r * c, b = a + seg, v = new THREE.Vector3(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z); }
  return g;
}
// 羽根。反った断面を横へのばす。y と z は前の縁の位置
function wing(span, chord, y, z, tilt, bow = 0) {
  const P = [], I = [], m = 8, q = 10;
  for (let i = 0; i <= q; i++) {
    const u = (i / q) * 2 - 1, x = (u * span) / 2, lift = bow * (1 - u * u);
    for (let k = 0; k <= m * 2; k++) {
      const t = k <= m ? k / m : 2 - k / m, thick = (k <= m ? 1 : -1) * 0.075 * chord * Math.sqrt(Math.max(0, t)) * (1 - t) * 2.2, camber = -0.09 * chord * Math.sin(Math.PI * t);
      const a = t * chord, b = thick + camber; P.push(x, y + lift + b * Math.cos(tilt) + a * Math.sin(tilt), z + a * Math.cos(tilt) - b * Math.sin(tilt));
    }
  }
  const c = m * 2 + 1; for (let i = 0; i < q; i++) for (let k = 0; k < c - 1; k++) { const a = i * c + k, b = a + c; I.push(a, a + 1, b, a + 1, b + 1, b); }
  for (const e of [0, q * c]) for (let k = 1; k < c - 2; k++) e ? I.push(e, e + k, e + k + 1) : I.push(0, k + 1, k);
  outward(P, I); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
const move = (g, x, y, z) => g.translate(x, y, z);
const box = (w, h, d, x, y, z) => move(new THREE.BoxGeometry(w, h, d), x, y, z);
function rod(a, b, r, seg = 6) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A);
  return new THREE.CylinderGeometry(r, r, d.length(), seg).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())).translate(...A.add(B).multiplyScalar(0.5).toArray());
}
function plate(pts, thick, x) { // 横から見た形の、薄い板（翼の端など）
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y))), { depth: thick, bevelEnabled: false });
  return g.translate(0, 0, -thick / 2).rotateY(-Math.PI / 2).translate(x, 0, 0);
}
// list: [形, 色 または 面の中心で決める関数, つやのなさ, 金属らしさ]
function join(list) {
  const P = [], N = [], K = [], S = [], c = new THREE.Color();
  for (const [geo, color, rough = 0.3, metal = 0] of list) {
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i += 3) {
      const m = [0, 1, 2].map((j) => (p.getComponent(i, j) + p.getComponent(i + 1, j) + p.getComponent(i + 2, j)) / 3), hit = typeof color === 'function' ? color(...m) : color;
      const [col, ro = rough, me = metal, zone = { [C.hot]: 4, [C.teal]: 5, [C.ivory]: 6 }[Array.isArray(hit) ? hit[0] : hit] || 0] = Array.isArray(hit) ? hit : [hit]; c.set(col);
      for (let j = 0; j < 3; j++) { P.push(p.getX(i + j), p.getY(i + j), p.getZ(i + j)); N.push(n.getX(i + j), n.getY(i + j), n.getZ(i + j)); K.push(c.r, c.g, c.b); S.push(ro, me, zone); }
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [k, a, n] of [['position', P, 3], ['normal', N, 3], ['color', K, 3], ['skin', S, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
  return g;
}

export const AXLE = { front: -1.72, rear: 1.66 };
export function buildCar(light) {
  const sub = light ? 5 : 7, seg = light ? 20 : 28, both = (f) => [...f(-1), ...f(1)];
  const dark = [C.carbon, 0.42];
  // 中央の胴体と、とがった鼻先
  const tub = loft([[-2.62, 0.07, 0.16, 0.24, 0.9, 0.8, 0], [-2.5, 0.12, 0.15, 0.29, 0.9, 0.75, 0], [-2.1, 0.15, 0.17, 0.41, 0.85, 0.7, 0], [-1.6, 0.19, 0.17, 0.53, 0.8, 0.62, 0], [-1.05, 0.25, 0.13, 0.63, 0.74, 0.56, 0], [-0.55, 0.33, 0.08, 0.66, 0.72, 0.52, 0], [0, 0.39, 0.06, 0.65, 0.74, 0.5, 0], [0.45, 0.38, 0.06, 0.62, 0.7, 0.52, 0], [0.9, 0.3, 0.07, 0.55, 0.6, 0.6, 0]], sub, seg);
  // エンジンの覆い
  const cover = loft([[0.2, 0.15, 0.56, 0.95, 0.75, 0.75, 0], [0.32, 0.2, 0.45, 0.985, 0.62, 0.8, 0], [0.6, 0.29, 0.3, 0.95, 0.42, 0.85, 0], [1, 0.3, 0.2, 0.8, 0.3, 0.88, 0], [1.5, 0.2, 0.2, 0.62, 0.32, 0.85, 0], [2, 0.09, 0.24, 0.47, 0.5, 0.85, 0], [2.15, 0.06, 0.27, 0.42, 0.6, 0.9, 0]], sub, seg);
  // 左右のふくらみ。下はえぐれ、後ろへ向けて絞られる
  const pod = (x) => loft([[-0.32, 0.2, 0.29, 0.6, 1.02, 0.5, x * 0.55], [-0.2, 0.25, 0.24, 0.62, 1.0, 0.52, x * 0.55], [0.2, 0.28, 0.15, 0.6, 0.94, 0.58, x * 0.54], [0.7, 0.27, 0.1, 0.5, 0.8, 0.68, x * 0.48], [1.2, 0.21, 0.09, 0.35, 0.7, 0.78, x * 0.37], [1.7, 0.1, 0.1, 0.22, 0.7, 0.85, x * 0.24]], sub, seg);
  const skinTub = [C.ivory, 0.24, 0, 1], skinCover = [C.ivory, 0.24, 0, 2], skinPod = [C.ivory, 0.24, 0, 3];

  const arms = (z, hub, inX, y0, y1) => both((s) => [[z - 0.32, y0, 0], [z + 0.28, y0, 0], [z - 0.26, y1, 0.17], [z + 0.24, y1, 0.17]].map(([zz, y, up]) => [rod([s * inX, y, zz], [s * hub, 0.24 + up, z], 0.017), dark]).concat([[rod([s * inX, y1 + 0.02, z + 0.05], [s * hub, 0.22, z], 0.015), dark], [rod([s * inX, (y0 + y1) / 2, z - 0.12], [s * (hub + 0.02), 0.34, z - 0.12], 0.013), dark]]));
  const halo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.3, 0.66, 0.34], [-0.33, 0.83, 0.12], [-0.29, 0.89, -0.22], [-0.13, 0.89, -0.5], [0, 0.885, -0.56], [0.13, 0.89, -0.5], [0.29, 0.89, -0.22], [0.33, 0.83, 0.12], [0.3, 0.66, 0.34]].map((v) => new THREE.Vector3(...v))), light ? 26 : 40, 0.027, 8);
  const cockpit = move(new THREE.SphereGeometry(1, 18, 10).scale(0.235, 0.06, 0.46), 0, 0.648, -0.08);
  const helmet = move(new THREE.SphereGeometry(0.135, 18, 14).scale(1, 1.05, 1.12), 0, 0.745, 0.03);

  const body = join([
    [tub, skinTub, 0.24], [cover, skinCover, 0.24], ...both((s) => [[pod(s), skinPod, 0.24], [move(new THREE.SphereGeometry(1, 12, 8).scale(0.17, 0.115, 0.03), s * 0.55, 0.455, -0.315), C.black, 0.9]]),
    [move(new THREE.SphereGeometry(1, 12, 8).scale(0.105, 0.125, 0.03), 0, 0.79, 0.2), C.black, 0.9],
    [cockpit, C.black, 0.8], [helmet, (x, y, z) => (z < -0.03 && y > 0.72 && y < 0.79 ? [C.black, 0.08] : y > 0.835 ? C.hot : C.teal), 0.18], [halo, dark], [rod([0, 0.64, -0.62], [0, 0.88, -0.55], 0.022), dark],
    // 床と、後ろの下のひれ
    [plate([[-0.75, 0.045], [1.95, 0.045], [1.95, 0.075], [-0.75, 0.075]], 1.05, 0), dark], ...both((s) => [[plate([[-0.45, 0.045], [1.22, 0.045], [1.22, 0.075], [-0.45, 0.075]], 0.24, s * 0.62), dark], [plate([[-0.7, 0.06], [-0.3, 0.06], [-0.3, 0.3], [-0.6, 0.27]], 0.012, s * 0.66), dark]]),
    ...[-0.42, -0.25, -0.08, 0.08, 0.25, 0.42].map((x) => [plate([[1.75, 0.06], [2.25, 0.1], [2.25, 0.3], [1.95, 0.24]], 0.012, x), dark]), [wing(0.98, 0.5, 0.075, 1.8, 0.42), dark],
    // 後ろの羽根
    [wing(0.98, 0.3, 0.8, 2.02, 0.16), dark], [wing(0.98, 0.2, 0.865, 2.27, 0.62), C.hot], [wing(0.9, 0.18, 0.4, 2.1, 0.2), dark],
    ...both((s) => [[plate([[1.98, 0.3], [2.42, 0.36], [2.52, 0.62], [2.52, 1.0], [2.02, 0.93], [1.95, 0.7]], 0.016, s * 0.5), (x, y) => (y > 0.82 ? C.hot : C.ivory), 0.28], [rod([s * 0.09, 0.42, 1.98], [s * 0.07, 0.83, 2.12], 0.016), dark]]),
    [plate([[0.62, 0.9], [1.9, 0.52], [1.9, 0.74], [1.3, 0.9]], 0.012, 0), C.ivory],
    // 前の羽根
    [wing(1.86, 0.27, 0.085, -2.72, 0.05, 0.03), dark], [wing(1.84, 0.17, 0.115, -2.5, 0.26, 0.04), C.ivory], [wing(1.8, 0.14, 0.16, -2.36, 0.42, 0.04), C.hot],
    ...both((s) => [[plate([[-2.78, 0.06], [-2.18, 0.06], [-2.15, 0.26], [-2.3, 0.3], [-2.7, 0.2]], 0.014, s * 0.935), C.hot, 0.28]]),
    ...arms(AXLE.front, 0.66, 0.19, 0.24, 0.45), ...arms(AXLE.rear, 0.62, 0.17, 0.22, 0.42), ...both((s) => [[rod([s * 0.1, 0.3, AXLE.rear], [s * 0.66, 0.36, AXLE.rear], 0.025, 8), [C.soft, 0.5]]]),
    // 鏡、排気の口、尾灯の枠
    ...both((s) => [[move(new THREE.SphereGeometry(1, 10, 8).scale(0.095, 0.04, 0.045), s * 0.56, 0.735, -0.5), C.hot], [rod([s * 0.3, 0.6, -0.42], [s * 0.52, 0.72, -0.5], 0.01), dark]]),
    [new THREE.CylinderGeometry(0.062, 0.062, 0.16, 14, 1, true).rotateX(Math.PI / 2).translate(0, 0.45, 2.16), [C.metal, 0.35, 0.9]], [move(new THREE.CircleGeometry(0.06, 14), 0, 0.45, 2.2), C.black, 1], [box(0.12, 0.16, 0.05, 0, 0.285, 2.2), dark],
  ]);
  const lamp = box(0.085, 0.125, 0.02, 0, 0.285, 2.235);

  // タイヤと輪。外側が ＋x
  const wheel = (w) => {
    const r = 0.36, h = w / 2, s = light ? 24 : 34, side = (pts) => new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), s).rotateZ(-Math.PI / 2);
    const tyre = side([[0.235, -h * 0.9], [0.3, -h], [0.338, -h * 0.94], [0.356, -h * 0.78], [r, -h * 0.5], [r, 0], [r, h * 0.5], [0.356, h * 0.78], [0.338, h * 0.94], [0.3, h], [0.235, h * 0.9]]);
    const list = [[tyre, '#17181a', 0.86], [side([[0.262, h * 0.972], [0.286, h * 1.006], [0.3, h * 1.004]]), C.hot, 0.7], [side([[0.3, -h * 1.004], [0.286, -h * 1.006], [0.262, -h * 0.972]]), C.hot, 0.7],
      [side([[0.236, h * 0.92], [0.225, h * 0.8], [0.21, h * 0.5]]), C.metal, 0.3, 0.9], [move(new THREE.CylinderGeometry(0.232, 0.232, w * 0.86, 20).rotateZ(Math.PI / 2), -0.01, 0, 0), C.black, 0.8], [move(new THREE.CylinderGeometry(0.035, 0.05, 0.05, 10).rotateZ(-Math.PI / 2), h * 0.92, 0, 0), C.teal, 0.3, 0.6]];
    for (const side2 of [1, -1]) for (let i = 0; i < 9; i++) list.push([new THREE.BoxGeometry(0.02, 0.2, 0.03).translate(0, 0.13, 0).rotateX((i / 9) * Math.PI * 2).translate(side2 * h * 0.88, 0, 0), side2 > 0 ? C.soft : C.metal, 0.35, 0.7]);
    return join(list);
  };
  const front = wheel(0.31), rear = wheel(0.4);
  const spots = [[-0.8, AXLE.front, front], [0.8, AXLE.front, front], [-0.77, AXLE.rear, rear], [0.77, AXLE.rear, rear]].map(([x, z, geo]) => ({ x, z, geo, flip: x < 0 }));
  // 昨日の自分は、車輪まで1つにまとめて軽くする
  const P = [...body.attributes.position.array], N = [...body.attributes.normal.array];
  for (const w of spots) { const g = w.geo.clone(); if (w.flip) g.rotateY(Math.PI); g.translate(w.x, 0.36, w.z); for (const v of g.attributes.position.array) P.push(v); for (const v of g.attributes.normal.array) N.push(v); }
  const whole = new THREE.BufferGeometry(); whole.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); whole.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  return { body, lamp, spots, whole, radius: 0.36 };
}

// 頂点ごとに、つやと金属らしさを変えられる塗装
export const LOOKS = { // 車の種類ごとの配色: 地、差し色、帯
  normal: ['#f4efe2', '#e8431c', '#0f6e7c'], heavy: ['#22313f', '#d9a441', '#e9e2d0'], light: ['#e9c63a', '#1d2024', '#f4efe2'], loose: ['#7d1f33', '#f4efe2', '#1d2024'],
};
export function paintMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, envMapIntensity: 1.15 });
  const u = m.userData.look = { cBase: { value: new THREE.Color() }, cHot: { value: new THREE.Color() }, cTeal: { value: new THREE.Color() } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 skin; varying vec3 vSkin, vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkin = skin; vAt = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSkin, vAt; uniform vec3 cBase, cHot, cTeal;\n#define CUT(v) smoothstep(-fwidth(v), fwidth(v), v)').replace('#include <color_fragment>', LIVERY).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(vSkin.x, .42, bare);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSkin.y;');
  };
  return m;
}
// 塗り分け。場所の式で決めるので、近くで見ても境目がなめらか
const LIVERY = `
  diffuseColor.rgb *= vColor; float bare = 0.; {
  vec3 p = vAt; float ax = abs(p.x), z = p.z, y = p.y, hot = 0., teal = 0.;
  if (vSkin.z > 3.5) { hot = float(vSkin.z < 4.5); teal = float(vSkin.z > 4.5 && vSkin.z < 5.5); }
  else if (vSkin.z > 2.5) { bare = max(1. - CUT(y - .2 + max(0., z) * .03), CUT(z - 1.3)); teal = 1. - CUT(y - .285 - (z + .3) * .02); hot = CUT(.026 - abs(y - .315 - (z + .3) * .02)); }
  else if (vSkin.z > 1.5) { bare = CUT(z - 1.62); hot = max(CUT(.045 - ax) * CUT(y - .45), CUT(y - .9 - max(0., z - .3) * .4)); }
  else if (vSkin.z > .5) { bare = 1. - CUT(y - .17); hot = max(CUT(-2.24 - z), CUT(.07 - ax) * CUT(y - .3) * CUT(-.62 - z)); teal = CUT(.03 - abs(z + 2.2)); }
  if (vSkin.z > .5) diffuseColor.rgb = mix(mix(mix(cBase, cTeal, teal), cHot, hot), vec3(.0052,.006,.007), bare);
  }`;
// 昨日の自分。輪郭だけが光る、透けた車
export const ghostMaterial = (deep = '#3fb8e6', edge = '#e6ffff') => new THREE.ShaderMaterial({
  transparent: true, uniforms: { alpha: { value: 0.6 }, deep: { value: new THREE.Color(deep).convertLinearToSRGB() }, edge: { value: new THREE.Color(edge).convertLinearToSRGB() } },
  vertexShader: 'varying vec3 n; varying vec3 e; void main(){ vec4 p = modelViewMatrix * vec4(position,1.); n = normalMatrix * normal; e = -p.xyz; gl_Position = projectionMatrix * p; }',
  fragmentShader: 'uniform float alpha; uniform vec3 deep, edge; varying vec3 n; varying vec3 e; void main(){ float r = pow(1. - abs(dot(normalize(n), normalize(e))), 1.6); gl_FragColor = vec4(mix(deep, edge, r), alpha * (.3 + .7 * r)); }',
});
