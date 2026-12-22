// 기기의 빠르기에 맞추기: 화면이 버벅이면 그림의 크기와 세밀함을 한 칸씩 낮추고, 넉넉하면 다시 올려 본다.
// 화면이 원래 1초에 30번만 바뀌는 기기(배터리 절약 등)에서는 낮춰도 나아지지 않으므로, 끝까지 낮춰 본 뒤 처음 자리로 돌아온다.
const SLOW = 1 / 46, FAST = 1 / 54, N = 40, mid = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];

export class Pace {
  // rungs: 좋은 것부터 [{ s: 그림 배율, lite: 가볍게 }], at: 시작 칸, set: 칸이 바뀔 때 부름
  constructor({ rungs, at = 0, set = () => {} }) { this.L = rungs; this.i = Math.min(at, rungs.length - 1); this.set = set; this.slow = SLOW; this.a = []; this.skip = 30; this.good = 0; this.bar = new Map(); this.from = null; this.t = 0; if (this.i) this.bar.set(this.i - 1, { n: 1, t: 60 }); this.set(this.L[this.i], this.i); }   // 지난번에 찾은 칸에서 시작하면 한동안은 올려 보지 않음
  to(i) { this.i = i; this.a.length = 0; this.skip = 14; this.good = 0; this.set(this.L[i], i); }
  frame(dt) {
    this.t += dt; if (dt > 0.25 || dt <= 0) { this.skip = 10; this.a.length = 0; return; } if (this.skip > 0) { this.skip--; return; } this.a.push(dt); if (this.a.length < N) return; const m = mid(this.a), end = this.L.length - 1; this.a.length = 0;
    if (m > this.slow) {
      this.good = 0; const f = (this.from ||= { i: this.i, m }); if (this.i < end) { const b = this.bar.get(this.i) || { n: 0 }; this.bar.set(this.i, { n: b.n + 1, t: this.t + 20 * 2 ** Math.min(5, b.n) }); return this.to(this.i + 1); }
      if (m > f.m * 0.88) { this.slow = Math.max(this.slow, f.m * 1.2); this.from = null; this.bar.clear(); if (f.i !== this.i) this.to(f.i); } return;                 // 바닥까지 내려와도 그대로면 그림 탓이 아님
    }
    this.from = null; if (m > Math.max(FAST, this.slow * 0.86)) { this.good = 0; return; } this.good += m * N; const b = this.bar.get(this.i - 1); if (this.i > 0 && this.good > 6 && (!b || this.t > b.t)) this.to(this.i - 1);
  }
}

// 설정 '화면'에 따라 오르내릴 칸. px: 기기의 화면 배율
export function rungsFor(look, px = 1) {
  const cap = Math.min(px, look === 'high' ? 2 : look === 'low' ? 1 : 1.25), S = look === 'high' ? [1, 0.85, 0.72] : look === 'low' ? [1, 0.82, 0.68, 0.56] : [1, 0.85, 0.72, 0.6], L = [];
  for (const k of S) { const s = +(cap * k).toFixed(3); if (s >= 0.5) L.push({ s, lite: look === 'low' || k < 0.8 }); } return L;
}
