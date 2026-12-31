// コースの中心線。x=右, y=前（スタート時の向き）。左へ曲がる。
// s=道のり、n=中心からのずれ（＋が左＝内側）
import { CONFIG } from './config.js';

const DS = 0.5;
const rad = (d) => (d * Math.PI) / 180;
const smooth = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };

export function buildTrack(c = CONFIG.track) {
  const k1 = 1 / c.entryRadius, k2 = 1 / c.exitRadius;
  const parts = [
    [c.approach, 0, 0],
    [c.entryEase, 0, k1],
    [rad(c.entryAngle) * c.entryRadius, k1, k1],
    [c.openEase, k1, k2],
    [rad(c.exitAngle) * c.exitRadius, k2, k2],
    [c.exitEase, k2, 0],
    [c.straight + c.runoff, 0, 0],
  ];
  const ends = [];
  let total = 0;
  for (const p of parts) ends.push((total += p[0]));

  const curvature = (s) => {
    let from = 0;
    for (let i = 0; i < parts.length; i++) {
      if (s < ends[i]) return parts[i][1] + (parts[i][2] - parts[i][1]) * Math.max(0, s - from) / parts[i][0];
      from = ends[i];
    }
    return 0;
  };

  const count = Math.floor(total / DS) + 1;
  const X = new Float64Array(count), Y = new Float64Array(count), A = new Float64Array(count);
  let x = 0, y = 0, a = Math.PI / 2;
  for (let i = 0; i < count; i++) {
    X[i] = x; Y[i] = y; A[i] = a;
    const k = curvature((i + 0.5) * DS);
    x += Math.cos(a + k * DS / 2) * DS;
    y += Math.sin(a + k * DS / 2) * DS;
    a += k * DS;
  }

  const corner = { start: ends[0], tightEnd: ends[2], openEnd: ends[3], end: ends[5] };
  const at = (s, n = 0) => {
    const f = Math.min(count - 1.001, Math.max(0, s / DS)), i = Math.floor(f), t = f - i;
    const ang = A[i] + (A[i + 1] - A[i]) * t;
    return {
      x: X[i] + (X[i + 1] - X[i]) * t - Math.sin(ang) * n,
      y: Y[i] + (Y[i + 1] - Y[i]) * t + Math.cos(ang) * n,
      a: ang,
    };
  };
  const halfWidth = (s) =>
    c.halfWidthEntry + (c.halfWidthExit - c.halfWidthEntry) *
    smooth((s - (corner.tightEnd - 25)) / (corner.end - corner.tightEnd));

  // 前回の s の近くだけを探して、位置を道のりに直す
  const locate = (px, py, near) => {
    let s = near;
    for (let k = 0; k < 4; k++) {
      const p = at(s);
      const d = (px - p.x) * Math.cos(p.a) + (py - p.y) * Math.sin(p.a);
      s = Math.min(total - 1, Math.max(0, s + d));
      if (Math.abs(d) < 0.001) break;
    }
    const p = at(s);
    return { s, n: -(px - p.x) * Math.sin(p.a) + (py - p.y) * Math.cos(p.a), a: p.a };
  };

  return { total, finish: ends[5] + c.straight, corner, curvature, at, halfWidth, locate, config: c };
}
