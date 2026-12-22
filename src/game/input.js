// 손짓 모으기: 키보드·마우스·터치를 한 가지 뜻으로 바꾼다. 화면 왼쪽을 누르면 조이스틱이 생기고, 오른쪽을 끌면 둘러본다.
const MOVE = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };

export class Input {
  constructor(el, { onKey, onTap, onStick, onAim } = {}) {
    this.el = el; this.keys = new Set(); this.stick = null; this.look = [0, 0]; this.onKey = onKey; this.onTap = onTap; this.onStick = onStick; this.onAim = onAim; this.mode = 'move'; this.aim = [0, 0]; this.dz = 0; this.free = false; this.touch = matchMedia?.('(pointer: coarse)').matches; this.on = true; this.p = new Map();
    addEventListener('keydown', (e) => { if (e.target.closest?.('input, textarea, select')) return; if (MOVE[e.code] || e.code === 'Space') { if (this.on) e.preventDefault(); } if (e.repeat) return; this.keys.add(e.code); this.onKey?.(e.code, e); });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); this.onKeyUp?.(e.code); }); addEventListener('blur', () => { this.keys.clear(); this.stick = null; this.onStick?.(null); });
    el.addEventListener('pointerdown', (e) => this.down(e)); addEventListener('pointermove', (e) => this.moveP(e)); const up = (e) => this.up(e); addEventListener('pointerup', up); addEventListener('pointercancel', up); el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('wheel', (e) => { if (!this.on) return; e.preventDefault(); this.dz += Math.max(-1.5, Math.min(1.5, e.deltaY * (e.deltaMode ? 0.03 : 0.001))) * (e.ctrlKey ? 6 : 1); }, { passive: false });           // 굴리면 가까이·멀리(노트북의 두 손가락 벌리기 포함)
  }
  down(e) {
    if (!this.on) return; const r = this.el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, left = e.pointerType !== 'mouse' && x < r.width * 0.45 && this.mode === 'move' && !this.free; const q = { id: e.pointerId, x, y, x0: x, y0: y, t: performance.now(), kind: left ? 'stick' : 'look', moved: 0 }; this.p.set(e.pointerId, q);
    if (left) { this.stick = { x0: x, y0: y, x: 0, y: 0 }; this.onStick?.(this.stick); } if (this.mode === 'aim' && !this.free) { this.aim = [(x / r.width) * 2 - 1, 1 - (y / r.height) * 2]; this.onAim?.(this.aim, 'down', e); } this.touch = e.pointerType !== 'mouse';
  }
  moveP(e) {
    const r = this.el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; if (this.mode === 'aim' && !this.free && this.on && (e.pointerType === 'mouse' || this.p.has(e.pointerId))) { this.aim = [(x / r.width) * 2 - 1, 1 - (y / r.height) * 2]; this.onAim?.(this.aim, 'move', e); }
    const q = this.p.get(e.pointerId); if (!q) return; const dx = x - q.x, dy = y - q.y, w = q.kind === 'look' && [...this.p.values()].find((o) => o !== q && o.kind === 'look'); if (w) this.dz -= Math.log(Math.max(20, Math.hypot(x - w.x, y - w.y)) / Math.max(20, Math.hypot(q.x - w.x, q.y - w.y))); q.x = x; q.y = y; q.moved += Math.abs(dx) + Math.abs(dy); if (w) return;       // 두 손가락을 벌리면 가까이
    if (q.kind === 'stick') { let sx = (x - q.x0) / 58, sy = (q.y0 - y) / 58; const l = Math.hypot(sx, sy); if (l > 1) { sx /= l; sy /= l; } this.stick.x = sx; this.stick.y = sy; this.onStick?.(this.stick); } else if (this.mode !== 'aim' || this.free) { this.look[0] -= dx * 0.0042; this.look[1] -= dy * 0.0036; }
  }
  up(e) { const q = this.p.get(e.pointerId); if (!q) return; this.p.delete(e.pointerId); if (q.kind === 'stick') { this.stick = null; this.onStick?.(null); } if (this.mode === 'aim' && !this.free) this.onAim?.(this.aim, 'up', e); if (q.moved < 10 && performance.now() - q.t < 350) this.onTap?.(q.x, q.y, e); }
  // 화면 기준 움직임 [오른쪽, 앞], 길이 0~1
  vec() { let x = 0, y = 0; for (const k of this.keys) { const m = MOVE[k]; if (m) { x += m[0]; y += m[1]; } } if (this.stick) { x += this.stick.x; y += this.stick.y; } const l = Math.hypot(x, y); return l < 0.1 ? null : l > 1 ? [x / l, y / l] : [x, y]; }
  takeLook() { const l = this.look; this.look = [0, 0]; return l; }
  takeZoom() { const z = this.dz; this.dz = 0; return z; }                                                                                      // 가까이는 −, 멀리는 +
  get dragging() { for (const q of this.p.values()) if (q.kind === 'look' && q.moved > 6) return true; return false; }
}
