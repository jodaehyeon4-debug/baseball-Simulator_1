// 발 붙이기: 땅을 딛는 발은 디딘 자리에 붙들고 다리를 맞춰 굽힌다. 몸이 너무 멀어지면 발을 살짝 들어 새 자리로 옮긴다.
// 어느 발이 딛고 있는지(ct: 1 왼발, 2 오른발, 3 둘 다)는 동작마다 미리 뽑은 표(footinfo.js)와 걸음 순환에서 온다.
import * as THREE from 'three';

const V = () => new THREE.Vector3(), A = V(), T = V(), L = V(), K = V(), E = V(), R = new THREE.Quaternion(), RB = new THREE.Quaternion();
const BALL = 0.012;                                                              // 발볼 관절의 가장 낮은 높이(이보다 내려가면 땅속)
const fresh = () => ({ on: false, x: 0, z: 0, ox: 0, oz: 0, step: 0, dur: 1, amp: 0, low: 0 });

export class Feet {
  static all = false;                                                                // 멀리 있는 선수까지 모두(검사할 때만)
  constructor() { this.l = fresh(); this.r = fresh(); }
  reset() { this.l = fresh(); this.r = fresh(); }
  apply(a, dt) {
    const s = a.a.solver, P = a.P, I = a.I, rig = a.a.rig, sc = a.a.scale, still = a.mode.startsWith('base'), far = still ? 0.16 : 0.36; rig.updateWorldMatrix(true, false);
    for (const [c, bit] of [['l', 1], ['r', 2]]) {
      const S = this[c], F = I['foot_' + c], B = I['ball_' + c]; s.pos(B, L); A.copy(L); rig.localToWorld(A); let h = Math.max(L.z, BALL) * sc; const down = (a.ct & bit) && h < (a.seam.on ? 0.17 : 0.08); if (S.step > 0) S.step -= dt;
      if (S.on) { const e = Math.hypot(S.x - A.x, S.z - A.z); if (!down || e > far) { S.on = false; S.ox = S.x - A.x; S.oz = S.z - A.z; if (down) { S.step = S.dur = 0.18; S.amp = Math.min(0.10, 0.025 + e * 0.2); } } }
      else if (down && !(S.step > 0)) { S.on = true; S.x = A.x + S.ox; S.z = A.z + S.oz; }
      let x = S.x, z = S.z, up = 0; if (S.on) { S.ox = x - A.x; S.oz = z - A.z; } else { const k = Math.exp(-dt * (S.step > 0 ? 17 : 12)); S.ox *= k; S.oz *= k; x = A.x + S.ox; z = A.z + S.oz; if (S.step > 0) up = Math.sin((Math.PI * S.step) / S.dur) * S.amp; }
      S.low += ((S.on && h > 0.03 * sc ? 1 : 0) - S.low) * (1 - Math.exp(-dt * 16)); h += (0.024 * sc - h) * S.low * (h > 0.024 * sc ? 1 : 0); const y = a.h + h + up; if (Math.abs(x - A.x) + Math.abs(z - A.z) + Math.abs(y - A.y) < 0.003) continue;
      T.set(x, y, z); rig.worldToLocal(T); T.sub(L).add(s.pos(F, E)); s.quat(F, R); s.quat(B, RB); s.pos(I['shin_' + c], K).sub(s.pos(I['thigh_' + c], E)); if (K.lengthSq() < 1e-6) K.set(0, -1, 0); K.y -= 0.10;
      s.ik(P, I['thigh_' + c], I['thigh_tw_' + c], I['shin_' + c], F, T.clone(), K.clone(), 1, R.clone()); s.setGlobal(P, B, RB); s.fk(P, [B]);
    }
  }
}
