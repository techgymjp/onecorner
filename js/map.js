// 上から見た図。自分の線（橙）と昨日の自分の線（水色）、手本の線（金）、踏み始めた場所の旗、直す向きの矢印
const MINE = '#ff6a3c', PAST = '#7fe3f5', GUIDE = '#f2c14e';

export function drawMap(canvas, track, { mine, past, guide, push, pastPush, target }) {
  const W = canvas.clientWidth, H = canvas.clientHeight, k = Math.min(3, devicePixelRatio || 1); if (!W || !H) return;
  canvas.width = W * k; canvas.height = H * k; const g = canvas.getContext('2d'); g.scale(k, k); g.lineJoin = g.lineCap = 'round';
  const C = track.corner, from = C.enter - 22, to = C.end + 22, all = [];
  for (let s = from; s <= to; s += 4) for (const e of [-1, 1]) { const p = track.at(s, e * (track.halfWidth(s) + 5)); all.push([p.x, p.y]); }
  const xs = all.map((p) => p[0]), ys = all.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const z = Math.min((W - 20) / (x1 - x0), (H - 34) / (y1 - y0)), ox = W / 2 - ((x0 + x1) / 2) * z, oy = (H + 12) / 2 + ((y0 + y1) / 2) * z;
  const at = (x, y) => [ox + x * z, oy - y * z], on = (s, n) => { const p = track.at(s, n); return at(p.x, p.y); };
  const trace = (pts) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); };
  const along = (n, a = from - 30, b = to + 30) => { const r = []; for (let s = a; s <= b; s += 2) r.push(on(s, n(s))); return r; };
  // 道と縁石
  trace([...along((s) => -track.halfWidth(s)), ...along((s) => track.halfWidth(s)).reverse()]); g.closePath(); g.fillStyle = '#565c63'; g.fill();
  for (const e of [-1, 1]) { trace(along((s) => e * track.halfWidth(s))); g.strokeStyle = '#f4efe2'; g.lineWidth = 2; g.stroke(); }
  // 走った線。離したあとは太くする
  const near = (path, s) => { let b = 0; for (let i = 0; i < path.length; i += 4) if (Math.abs(path[i + 3] - s) < Math.abs(path[b + 3] - s)) b = i; return at(path[b], path[b + 1]); };
  const line = (path, color, flag) => {
    const a = [], b = []; for (let i = 0; i < path.length; i += 4) { const s = path[i + 3]; if (s < from - 30 || s > to + 30) continue; const p = at(path[i], path[i + 1]); (flag && s >= flag ? b : a).push(p); if (flag && s >= flag && b.length === 1 && a.length) b.unshift(a[a.length - 1]); }
    g.strokeStyle = color; for (const [pts, w] of [[a, 2], [b, 3.6]]) if (pts.length) { trace(pts); g.lineWidth = w; g.stroke(); }
  };
  const flag = (path, s, color, left) => {
    const [x, y] = near(path, s), d = left ? -1 : 1, h = 27;
    g.strokeStyle = '#14282f'; g.lineWidth = 5; trace([[x, y], [x, y - h]]); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke();
    trace([[x, y - h], [x + 16 * d, y - h + 6], [x, y - h + 12]]); g.closePath(); g.lineWidth = 3; g.strokeStyle = '#14282f'; g.stroke(); g.fillStyle = color; g.fill();
    g.beginPath(); g.arc(x, y, 3.6, 0, 7); g.fillStyle = color; g.fill(); g.lineWidth = 1.5; g.stroke();
  };
  if (guide) line(guide, GUIDE);
  if (past) line(past, PAST, pastPush);
  line(mine, MINE, push);
  // 矢印。道の外側に、踏む場所をどちらへ動かすかを描く
  if (push && target && Math.abs(push - target) >= 1) {
    const d = Math.sign(target - push), n = (s) => -track.halfWidth(s) - 3.4, pts = []; for (let s = push; d * (target - s) > 0; s += d) pts.push(on(s, n(s))); pts.push(on(target, n(target)));
    const e = pts[pts.length - 1], b = on(target - d * 3, n(target)), a = Math.atan2(e[1] - b[1], e[0] - b[0]);
    g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 3; trace(pts); g.stroke();
    trace([[e[0] + Math.cos(a) * 7, e[1] + Math.sin(a) * 7], [e[0] + Math.cos(a + 2.4) * 8, e[1] + Math.sin(a + 2.4) * 8], [e[0] + Math.cos(a - 2.4) * 8, e[1] + Math.sin(a - 2.4) * 8]]); g.closePath(); g.fill();
  }
  // 2本の旗が重ならないよう、左右へ開く
  const both = past && pastPush && push, mineLeft = both && near(mine, push)[0] < near(past, pastPush)[0];
  if (past && pastPush) flag(past, pastPush, PAST, both && !mineLeft);
  if (push) flag(mine, push, MINE, mineLeft);
}

// ステージの一覧に出す、コーナーの形だけの図
export function drawShape(canvas, track, color) {
  const W = canvas.clientWidth, H = canvas.clientHeight, k = Math.min(3, devicePixelRatio || 1); if (!W || !H) return;
  canvas.width = W * k; canvas.height = H * k; const g = canvas.getContext('2d'), C = track.corner, pts = []; g.scale(k, k);
  for (let s = C.enter - 45; s <= C.end + 45; s += 3) { const p = track.at(s); pts.push([p.x, p.y]); }
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), z = Math.min((W - 24) / (x1 - x0), (H - 20) / (y1 - y0));
  const at = ([x, y]) => [W / 2 + (x - (x0 + x1) / 2) * z, H / 2 - (y - (y0 + y1) / 2) * z]; g.lineCap = g.lineJoin = 'round'; g.lineWidth = 7; g.strokeStyle = g.fillStyle = color;
  g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(...at(p)) : g.moveTo(...at(p)))); g.stroke();
  const e = at(pts[pts.length - 1]), b = at(pts[pts.length - 3]), a = Math.atan2(e[1] - b[1], e[0] - b[0]); g.beginPath(); for (const [d, r] of [[0, 12], [2.2, 10], [-2.2, 10]]) g.lineTo(e[0] + Math.cos(a + d) * r, e[1] + Math.sin(a + d) * r); g.fill();
}
