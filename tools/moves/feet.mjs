// 동작마다 어느 발이 땅을 딛고 있는지 1/30초마다 표로 뽑음(발이 미끄러지지 않게 붙드는 데 씀): node tools/moves/feet.mjs
// 글자 하나가 1/30초: 0 둘 다 뗌, 1 왼발, 2 오른발, 3 두 발
import fs from 'node:fs';
import * as THREE from 'three';
import { RigDef, Pose, Solver } from '../../src/gfx/rig.js';
import { read } from './pack.mjs';
const url = (p) => new URL('../../' + p, import.meta.url), pl = fs.readFileSync(url('assets/pro/player.bin')), h = JSON.parse(pl.subarray(8, 8 + pl.readUInt32LE(4)).toString());
const def = new RigDef(h.bones), S = new Solver(def), P = new Pose(def), I = def.ix, nb4 = def.n * 4, V = new THREE.Vector3(), { clips } = read(url('assets/pro/anim.bin').pathname), out = {}, FPS = 30, H = Math.min(def.head[I.ball_l * 3 + 2], def.head[I.ball_r * 3 + 2]);
const at = (c, t) => { let i = 0; while (i < c.T.length - 2 && c.T[i + 1] <= t) i++; const f = Math.max(0, Math.min(1, (t - c.T[i]) / (c.T[i + 1] - c.T[i]))); for (let j = 0; j < nb4; j += 4) { let d = 0, l = 0; for (let k = 0; k < 4; k++) d += c.Q[i * nb4 + j + k] * c.Q[(i + 1) * nb4 + j + k]; const g = d < 0 ? -f : f; for (let k = 0; k < 4; k++) { P.q[j + k] = c.Q[i * nb4 + j + k] * (1 - f) + c.Q[(i + 1) * nb4 + j + k] * g; l += P.q[j + k] ** 2; } l = Math.sqrt(l); for (let k = 0; k < 4; k++) P.q[j + k] /= l; } for (let k = 0; k < 3; k++) P.p[k] = c.P[i * 3 + k] * (1 - f) + c.P[(i + 1) * 3 + k] * f; S.fk(P); return ['ball_l', 'ball_r'].map((b) => { S.pos(I[b], V); return [V.x, V.y, V.z]; }); };
// 걸음 순환: 발이 땅과 같은 빠르기로 뒤로 가는 구간을 [처음, 끝]으로(한 바퀴를 1로)
const loco = {}; for (const name of ['Walk', 'Jog', 'Sprint', 'ShufL']) {
  const c = clips[name], D = c.T.at(-1), w = (t) => ((t % D) + D) % D, dir = name === 'ShufL' ? [1, 0] : [0, -1], N = 120, e = 0.012, o = (loco[name] = {}); for (const i of [0, 1]) {
    const ok = Array.from({ length: N }, (_, k) => { const t = (k / N) * D, A = at(c, w(t - e))[i], B = at(c, w(t + e))[i], M = at(c, t)[i]; return M[2] < H + 0.07 && Math.hypot((B[0] - A[0]) / (2 * e) + dir[0] * c.speed, (B[1] - A[1]) / (2 * e) + dir[1] * c.speed) < 0.35 + c.speed * 0.2; });
    let best = [0, 0]; for (let k = 0; k < N; k++) if (ok[k] && !ok[(k + N - 1) % N]) { let n = 0, gap = 0; for (let j = 0; j < N && gap < 4; j++) if (ok[(k + j) % N]) { n = j + 1; gap = 0; } else gap++; if (n > best[1]) best = [k, n]; } o['lr'[i]] = [+(best[0] / N).toFixed(3), +(((best[0] + best[1]) / N) % 1).toFixed(3)]; }
}
for (const [name, c] of Object.entries(clips)) {
  if (c.speed || /^Slide/.test(name)) continue; const dur = c.T.at(-1) - c.T[0]; let s = ''; for (let t = 0; t <= dur + 1e-6; t += 1 / FPS) { const e = 1 / 60, A = at(c, Math.max(0, t - e)), B = at(c, Math.min(dur, t + e)), M = at(c, t); let m = 0; for (const i of [0, 1]) { const v = Math.hypot(B[i][0] - A[i][0], B[i][1] - A[i][1]) / (2 * e); if (M[i][2] < H + 0.028 && v < 0.6) m |= 1 << i; } s += m; }
  if (!c.loop || /[012]/.test(s)) out[name] = s.replace(/(\d)\1*/g, (x, d) => (x.length > 3 ? `${d}*${x.length} ` : x + ' ')).trim();
}
fs.writeFileSync(url('src/gfx/footinfo.js'), `// 저절로 만들어짐(tools/moves/feet.mjs): 동작마다 1/30초 단위로 땅을 딛는 발. 1 왼발, 2 오른발, 3 두 발\nconst F = ${JSON.stringify(out, null, 1)};\nexport const STEP = ${JSON.stringify(loco)};\nexport const FEET = Object.fromEntries(Object.entries(F).map(([k, s]) => [k, s.split(' ').map((x) => (x.includes('*') ? x[0].repeat(+x.slice(2)) : x)).join('')]));\n`);
