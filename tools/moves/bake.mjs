// 손으로 짠 동작을 구워 assets/pro/anim.bin에 합치기: node tools/moves/bake.mjs 캡처.bin[,순환.bin] 나갈파일 [이름…]
import fs from 'node:fs';
import { RigDef, Pose } from '../../src/gfx/rig.js';
import { Rigger, KeyMove, bake, GRIP } from '../../src/gfx/control.js';
import { MOVES } from './moves.mjs';
import { read, write, quant } from './pack.mjs';
const [, , src, out, ...only] = process.argv;
const pl = fs.readFileSync(new URL('../../assets/pro/player.bin', import.meta.url)), h = JSON.parse(pl.subarray(8, 8 + pl.readUInt32LE(4)).toString());
const def = new RigDef(h.bones), rg = new Rigger(def), clips = {}; let bones = def.names, parent = [...def.parent];
for (const f of src.split(',').filter((s) => s && fs.existsSync(s))) { const a = read(f); if (a.bones.join() !== bones.join()) throw new Error('뼈 순서가 다름: ' + f); Object.assign(clips, a.clips); }
// 캡처에는 손가락이 없으므로 쥔 모양을 입힘
const HANDS = [[/^Swing/, () => ['bat', 'bat']], [/^(Pitch|Throw)/, (t, c) => ['glove', t < c.ev.release - 0.004 ? 'ball' : t < c.ev.release + 0.10 ? 'open' : 'relax']], [/^(Jog|Run|Sprint)$/, () => ['run', 'run']], [/^(ShufL|Drop)$/, () => ['open', 'open']], [/^Walk$/, () => ['relax', 'relax']]];
for (const [name, c] of Object.entries(clips)) {
  const f = HANDS.find(([re]) => re.test(name)); if (!f) continue;
  const nb4 = def.n * 4, P = new Pose(def);
  for (let i = 0; i < c.T.length; i++) { for (let k = 0; k < nb4; k++) P.q[k] = c.Q[i * nb4 + k] / 32767; const [l, r] = f[1](c.T[i], c); rg.fingers('l', GRIP[l], P); rg.fingers('r', GRIP[r], P); for (let k = 0; k < nb4; k++) c.Q[i * nb4 + k] = Math.round(P.q[k] * 32767); }
}
const t0 = performance.now(); let keys = 0, n = 0;
for (const [name, m] of Object.entries(MOVES)) {
  if (only.length && !only.includes(name)) continue;
  const mv = new KeyMove(rg, m.k, { loop: !!m.loop }), c = bake(mv); keys += c.t.length; n++;
  clips[name] = quant(c, { ...(m.loop ? { loop: 1 } : {}), ev: m.ev || {}, ...(m.move ? { move: m.move } : {}) });
}
console.log(n, '동작', keys, '열쇠', (performance.now() - t0).toFixed(0), 'ms', write(out, bones, parent, clips), 'bytes');
