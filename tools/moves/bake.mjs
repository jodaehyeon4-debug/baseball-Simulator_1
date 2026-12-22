// 손으로 짠 동작을 구워 assets/pro/anim.bin에 합치기: node tools/moves/bake.mjs 원본.bin[,순환.bin] 나갈파일 [이름…]. 원본은 캡처 묶음이거나 지금의 anim.bin
import fs from 'node:fs';
import * as THREE from 'three';
import { RigDef, Pose, Solver } from '../../src/gfx/rig.js';
import { Rigger, KeyMove, bake, GRIP, SPOT } from '../../src/gfx/control.js';
import { MOVES, takeMove } from './moves.mjs';
import { read, write, quant } from './pack.mjs';
import { mendSwivel, LIMB } from './mend.mjs';
const [, , src, out, ...only] = process.argv;
const pl = fs.readFileSync(new URL('../../assets/pro/player.bin', import.meta.url)), h = JSON.parse(pl.subarray(8, 8 + pl.readUInt32LE(4)).toString());
const def = new RigDef(h.bones), rg = new Rigger(def), clips = {}; let bones = def.names, parent = [...def.parent];
for (const f of src.split(',').filter((s) => s && fs.existsSync(s))) { const a = read(f); if (a.bones.join() !== bones.join()) throw new Error('뼈 순서가 다름: ' + f); Object.assign(clips, a.clips); }
// 무릎과 팔꿈치가 순간적으로 홱 도는 곳을 이음(던지는 팔은 원래 빨리 돌므로 그대로 둠)
const mend = () => { for (const [name, c] of Object.entries(clips)) for (const l in LIMB) { if (l === 'ra' && /^(Pitch|Throw)/.test(name)) continue; const L = mendSwivel(def, c, l); if (L.length) console.log('이음', name, l, L.join(', ')); } };
mend();
// 캡처에는 손가락이 없으므로 쥔 모양을 입힘
const HANDS = [[/^Swing/, () => ['bat', 'bat']], [/^(Pitch|Throw)/, (t, c) => ['glove', t < c.ev.release - 0.004 ? 'ball' : t < c.ev.release + 0.10 ? 'open' : 'relax']], [/^(Jog|Run|Sprint)$/, () => ['run', 'run']], [/^(ShufL|Drop)$/, () => ['open', 'open']], [/^Walk$/, () => ['relax', 'relax']]];
for (const [name, c] of Object.entries(clips)) {
  const f = HANDS.find(([re]) => re.test(name)); if (!f) continue;
  const nb4 = def.n * 4, P = new Pose(def);
  for (let i = 0; i < c.T.length; i++) { for (let k = 0; k < nb4; k++) P.q[k] = c.Q[i * nb4 + k] / 32767; const [l, r] = f[1](c.T[i], c); rg.fingers('l', GRIP[l], P); rg.fingers('r', GRIP[r], P); for (let k = 0; k < nb4; k++) c.Q[i * nb4 + k] = Math.round(P.q[k] * 32767); }
}
// 언더핸드(잠수함) 폼: 사이드암 캡처에서 발을 내디딜 때부터 윗몸을 팔 쪽으로 눕히고 앞으로 숙여, 공을 무릎 높이에서 놓게 함
{
  const c = clips.Pitch_Side, nb4 = def.n * 4, d = { ...c, ev: { ...c.ev }, Q: Int16Array.from(c.Q), H: c.H && Float32Array.from(c.H) }, P = new Pose(def), S = new Solver(def), q = new THREE.Quaternion(), F = new THREE.Vector3(0, -1, 0), L = new THREE.Vector3(1, 0, 0), I = def.ix, R = c.ev.release, ss = (x, a, b) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  for (let i = 0; i < c.T.length; i++) {
    const t = c.T[i], w = ss(t, R - 0.62, R - 0.16) * (1 - 0.62 * ss(t, R + 0.05, R + 0.26)), side = 0.62 * w, bend = 0.95 * ss(t, R - 0.7, R - 0.2) * (1 - 0.75 * ss(t, R + 0.05, R + 0.26)); for (let k = 0; k < nb4; k++) P.q[k] = c.Q[i * nb4 + k] / 32767; S.fk(P);
    for (const [b, k] of [['spine1', 0.36], ['spine2', 0.34], ['chest', 0.30]]) { S.turn(P, I[b], q.setFromAxisAngle(F, side * k)); S.turn(P, I[b], q.setFromAxisAngle(L, bend * k)); }
    { const u = ss(t, R - 0.55, R - 0.12) * (1 - ss(t, R + 0.08, R + 0.3)); S.turn(P, I.uparm_r, q.setFromAxisAngle(F, -0.30 * u)); S.turn(P, I.uparm_l, q.setFromAxisAngle(F, -0.35 * u)); }                 // 팔은 몸이 누운 만큼 다시 들어 땅에 닿지 않게
    for (const [b, k] of [['neck', 0.4], ['head', 0.42]]) { S.turn(P, I[b], q.setFromAxisAngle(F, -side * k)); S.turn(P, I[b], q.setFromAxisAngle(L, -bend * k)); } for (let k = 0; k < nb4; k++) d.Q[i * nb4 + k] = Math.round(P.q[k] * 32767);
  }
  clips.Pitch_Sub = d;
}
// 타석에서 기다리는 자세: 스윙 캡처의 처음(아직 힘을 모으기 전)을 느리게 오가며 되풀이
for (const k of ['A', 'B', 'C', 'Low']) {
  const c = clips['Swing_' + k], nb4 = def.n * 4, end = { A: 0.45, B: 0.22, C: 0.4, Low: 0.35 }[k], T = [], Q = [], H = [], P = new Pose(def), N = 12, dur = 1.9;
  const smp = (t) => { let i = 0; while (i < c.T.length - 2 && c.T[i + 1] <= t) i++; const f = Math.max(0, Math.min(1, (t - c.T[i]) / (c.T[i + 1] - c.T[i]))); for (let j = 0; j < nb4; j += 4) { let d = 0; for (let m = 0; m < 4; m++) d += c.Q[i * nb4 + j + m] * c.Q[(i + 1) * nb4 + j + m]; const g = d < 0 ? -f : f, q = [0, 1, 2, 3].map((m) => c.Q[i * nb4 + j + m] * (1 - f) + c.Q[(i + 1) * nb4 + j + m] * g), l = Math.hypot(...q); q.forEach((v, m) => { P.q[j + m] = v / l; }); } for (let m = 0; m < 3; m++) P.p[m] = c.P[i * 3 + m] * (1 - f) + c.P[(i + 1) * 3 + m] * f; };
  for (let i = 0; i <= N; i++) { const u = i / N; smp(end * (0.5 - 0.5 * Math.cos(u * 2 * Math.PI))); T.push(u * dur); Q.push(Float32Array.from(P.q)); H.push(Float32Array.from(P.p)); }
  clips['Stance_' + k] = quant({ t: T, q: Q, p: H }, { loop: 1, ev: {} });
}
// 공을 보낸 타자: 스윙 캡처에서 앞발을 내디딘 순간(맞는 때의 0.22초 앞, 시뮬레이터가 스윙을 멈추는 때)의 두 발과 두 손에서 이어짐
for (const k of ['A', 'B', 'C', 'Low']) {
  const c = clips['Swing_' + k], S = new Solver(def), P = new Pose(def), nb4 = def.n * 4, I = def.ix, v = new THREE.Vector3(), q = new THREE.Quaternion(), t = c.ev.contact - 0.22; let i = 0; while (i < c.T.length - 2 && c.T[i + 1] <= t) i++; for (let m = 0; m < nb4; m++) P.q[m] = c.Q[i * nb4 + m] / 32767; for (let m = 0; m < 3; m++) P.p[m] = c.P[i * 3 + m]; S.fk(P);
  const at = (b, o) => { S.pos(I[b], v); if (o) v.add(new THREE.Vector3(...o).applyQuaternion(S.quat(I[b], q))); return [v.x, -v.y, v.z]; }, dir = (b, ...a) => { v.set(...a).applyQuaternion(S.quat(I[b], q)); return [v.x, -v.y, v.z]; }, foot = (s) => { const a = at('foot_' + s), b = at('ball_' + s); return [b[0], b[1], (Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI, Math.max(0, b[2] - 0.05), 0]; }, hand = (b) => ({ p: at(b, b === 'hand_r' ? [-SPOT.bat[0], SPOT.bat[1], SPOT.bat[2]] : SPOT.bat), f: dir(b, 0, 1, 0), n: dir(b, 0, 0, 1) });
  MOVES['Take_' + k] = { k: takeMove({ l: foot('l'), r: foot('r'), hip: at('pelvis'), lh: hand('hand_l'), rh: hand('hand_r') }) };
}
const t0 = performance.now(); let keys = 0, n = 0;
for (const [name, m] of Object.entries(MOVES)) {
  if (only.length && !only.includes(name)) continue;
  const mv = new KeyMove(rg, m.k, { loop: !!m.loop }), c = bake(mv); keys += c.t.length; n++;
  clips[name] = quant(c, { ...(m.loop ? { loop: 1 } : {}), ev: m.ev || {}, ...(m.move ? { move: m.move } : {}) });
}
mend();
// 사건 순간의 글러브 주머니·공 쥔 손·방망이 자리(몸 기준 [왼쪽, 앞, 위])를 표로 뽑아 시뮬레이터가 자리를 맞추게 함
const info = {}, S2 = new Solver(def), P2 = new Pose(def), V = (x, y, z) => new THREE.Vector3(x, y, z), I = def.ix;
const at = (c, t) => { const nb4 = def.n * 4; let i = 0; while (i < c.T.length - 2 && c.T[i + 1] <= t) i++; const f = Math.max(0, Math.min(1, (t - c.T[i]) / (c.T[i + 1] - c.T[i]))); for (let j = 0; j < nb4; j += 4) { let d = 0; for (let k = 0; k < 4; k++) d += c.Q[i * nb4 + j + k] * c.Q[(i + 1) * nb4 + j + k]; const g = d < 0 ? -f : f, q = [0, 1, 2, 3].map((k) => c.Q[i * nb4 + j + k] * (1 - f) + c.Q[(i + 1) * nb4 + j + k] * g), l = Math.hypot(...q); q.forEach((v, k) => { P2.q[j + k] = v / l; }); } for (let k = 0; k < 3; k++) P2.p[k] = c.P[i * 3 + k] * (1 - f) + c.P[(i + 1) * 3 + k] * f; S2.fk(P2); };
const spot = (bone, o) => { const v = V(...o).applyQuaternion(S2.quat(I[bone], new THREE.Quaternion())).add(S2.pos(I[bone], V())); return [v.x, -v.y, v.z].map((x) => +x.toFixed(3)); };
for (const [name, c] of Object.entries(clips)) {
  const o = { dur: +(c.T.at(-1) - c.T[0]).toFixed(3) }; for (const [k, v] of Object.entries(c.ev || {})) o[k] = v; if (c.move) o.move = c.move; if (c.speed) o.speed = c.speed;
  // 몸의 중심(골반과 두 발의 가운데)이 뿌리에서 얼마나 옮겨 가는지 0.1초마다: 동작을 갈아탈 때 자리가 튀지 않게 함
  if (!c.loop && !c.speed) { o.anc = []; for (let t = 0; ; t += 0.1) { const e = Math.min(t, o.dur); at(c, e); const p = S2.pos(I.pelvis, V()), l = S2.pos(I.ball_l, V()), r = S2.pos(I.ball_r, V()); o.anc.push([(p.x + (l.x + r.x) / 2) / 2, -(p.y + (l.y + r.y) / 2) / 2].map((v) => +v.toFixed(2))); if (t >= o.dur) break; } }
  if (o.catch !== undefined) { at(c, o.catch); o.glove = spot('hand_l', SPOT.pocket); }
  if (o.tag !== undefined) { at(c, o.tag); o.tagAt = spot('hand_l', SPOT.pocket); }
  if (name === 'SlideHead') { o.tip = []; for (let t = 0; ; t += 0.05) { const e = Math.min(t, o.dur); at(c, e); o.tip.push([S2.pos(I.pelvis, V()), V(0, 0.17, 0).applyQuaternion(S2.quat(I.hand_r, new THREE.Quaternion())).add(S2.pos(I.hand_r, V()))].map((v) => +(-v.y).toFixed(2))); if (t >= o.dur) break; } }                 // 0.05초마다 골반과 뻗은 손끝이 앞으로 얼마나 나갔는지
  if (o.release !== undefined) { at(c, o.release); o.hand = spot('hand_r', [0, 0.115, 0.045]); }
  if (o.contact !== undefined && name.startsWith('Swing')) { at(c, o.contact); const g = (24 * Math.PI) / 180, d = [-Math.cos(g), Math.sin(g), 0], k = [0, 0.082, 0.03]; o.knob = spot('hand_l', k.map((v, i) => v - d[i] * 0.075)); o.bat = spot('hand_l', k.map((v, i) => v + d[i] * (0.70 - 0.075))); }
  info[name] = o;
}
fs.writeFileSync(new URL('../../src/gfx/moveinfo.js', import.meta.url), '// tools/moves/bake.mjs가 만든 표(손대지 말 것): 길이·사건 시각(초)과 그 순간 글러브·손·방망이 자리 [왼쪽, 앞, 위] m\nexport const MOVE = ' + JSON.stringify(info).replace(/\},"/g, '},\n  "').replace('{"', '{\n  "').replace(/\}\}$/, '},\n}') + ';\n');
console.log(n, '동작', keys, '열쇠', (performance.now() - t0).toFixed(0), 'ms', write(out, bones, parent, clips), 'bytes');
