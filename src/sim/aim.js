// 송구 조준: 공기저항과 회전까지 넣어 받는 곳에 꼭 닿는 처음 빠르기를 찾음
import { simulate, G } from '../play/physics.js';
const RPM = (2 * Math.PI) / 60;

export function aimThrow(from, to, speed, rpm = 1500) {
  const dx = to[0] - from[0], dy = to[1] - from[1], D = Math.hypot(dx, dy) || 1e-6, ux = dx / D, uy = dy / D, spin = [uy * rpm * RPM, -ux * rpm * RPM, 0];
  let T = D / speed, vz = (to[2] - from[2]) / T + 0.5 * G * T, vh = speed, ok = true;
  const reach = (s) => (s.p[0] - from[0]) * ux + (s.p[1] - from[1]) * uy >= D;
  for (let i = 0; i < 7; i++) {
    vh = Math.sqrt(Math.max(4, speed * speed - vz * vz)); const e = simulate(from, [ux * vh, uy * vh, vz], { spin, airOnly: true, maxT: 5, stopWhen: reach }); ok = !!e.events.stopped; T = e.end.t; const er = to[2] - e.end.h; if (Math.abs(er) < 0.004) break; vz += er / T; if (vz > speed * 0.78) { vz = speed * 0.78; ok = false; }
  }
  return { v0: [ux * vh, uy * vh, vz], spin, T, ok };
}
// 정해진 시간 T에 맞춰 닿게(받는 사람이 늦으면 조금 띄워 던짐)
export function lobThrow(from, to, T) {
  const D = Math.hypot(to[0] - from[0], to[1] - from[1]); let lo = Math.max(3.4, (D / T) * 0.8), hi = 46, r = aimThrow(from, to, hi); if (r.T >= T) return r;
  for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; r = aimThrow(from, to, m); if (!r.ok || r.T > T) lo = m; else hi = m; } return aimThrow(from, to, hi);
}
