// 指1本。触れる=ブレーキ、下へ=強く、左右=曲がる、離す=アクセル
import { CONFIG } from './config.js';

export function createInput(target, lost = () => {}) { // lost: 端末の操作などで、触れている指が途切れた時
  const c = CONFIG.touch, state = { touching: false, brake: 0, steer: 0 };
  let id = null, x0 = 0, y0 = 0, down = 1, left = 1, right = 1, live = false;
  // 画面の端で触れた時は、動かせる幅に合わせて縮める
  const room = (space, range) => Math.min(range, Math.max(c.minRange, space - 14));
  target.addEventListener('pointerdown', (e) => {
    if (!live || id !== null || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault(); id = e.pointerId; try { target.setPointerCapture(id); } catch { /* 古い端末 */ }
    x0 = e.clientX; y0 = e.clientY;
    down = room(innerHeight - y0, c.brakeRange); left = room(x0, c.steerRange); right = room(innerWidth - x0, c.steerRange);
    state.touching = true; state.brake = 0; state.steer = 0;
  });
  target.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return;
    const dx = e.clientX - x0;
    state.brake = Math.min(1, Math.max(0, (e.clientY - y0) / down));
    state.steer = Math.max(-1, Math.min(1, dx < 0 ? -dx / left : -dx / right));
  });
  const up = (e) => { if (e.pointerId === id) { id = null; state.touching = false; } };
  target.addEventListener('pointerup', up);
  target.addEventListener('pointercancel', (e) => { if (e.pointerId !== id) return; if (live) lost(); up(e); });
  target.addEventListener('contextmenu', (e) => e.preventDefault());
  return { state, begin() { live = true; id = null; state.touching = false; state.brake = state.steer = 0; }, end() { live = false; id = null; state.touching = false; } };
}
