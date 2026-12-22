// 내가 포수: 미트를 공이 오는 곳에 대고, 땅에 튀는 공은 몸으로 막고, 뛰는 주자가 있으면 베이스로 던진다.
import { uv } from '../../sim/base.js';
import { clamp } from '../../sim/body.js';
import { Fielder } from './fielder.js';

const REACH = [0.34, 0.21, 0.14], SLOW = [0.42, 0.62, 0.9], U = 0.30;             // 미트가 닿는 거리(m), 공이 올 때의 느림, 겨누는 창의 자리
const recv = (P) => ['set', 'windup', 'flight'].includes(P.phase) && !P.batted && !P.dead && !P.kind;
// 받을 때는 눈을 머리 뒤로 BACK만큼 빼고, 미트는 그 눈에서 ARM만큼 앞에 두어 공이 미트에 꽂히는 순간이 늘 보이게 함(m)
const BACK = 0.42, ARM = 0.82, ease = (x) => ((x = clamp(x, 0, 1)), x * x * (3 - 2 * x));
const held = (g) => { const P = g.play, m = g.mittT, a = P.F[2].act; return m?.P === P && P.holder === P.F[2] && !g.asked && P.t - m.t < (P.phase === 'live' ? 0.12 : 0.6) && (!a || a.name === 'CatchSet'); };          // 막 잡은 공을 잠깐 그대로 들고 있음
const eyes = (g) => recv(g.play) || held(g);
export const Catcher = {
  ...Fielder, aim: true, aimU: U, padWhen: (g) => !recv(g.play), facing: () => (Math.PI * 3) / 4, up: (g) => (eyes(g) ? 1.2 : Fielder.up(g)), min: (g) => (eyes(g) ? -1.28 : Fielder.min(g)), back: (g) => (eyes(g) ? BACK : Fielder.back(g)),
  buttons: (g) => (recv(g.play) ? [{ a: 'block', t: '몸으로 막기', k: 'Space', c: 'hot' }] : Fielder.buttons(g)),
  key(g, c) { if (!recv(g.play)) return Fielder.key(g, c); if (c === 'Space' || c === 'KeyS') return ['block']; },
  start(g) { const P = g.play; P.input.easy = false; P.input.mittR = REACH[g.level]; g.spot ||= [0, 0.72]; if (g.in.touch) g.spot = [0, 0.72]; this.put(g); g.blocked = false; },
  // 창(홈플레이트 위)에서 겨눈 곳 → 공을 받는 면의 자리. 공은 뒤로 오면서 조금 더 떨어짐
  // 화면에서는 미트가 겨눈 고리 바로 아래에 보이게 두고, 잡을 공이면 마지막에 공이 지나는 자리로 가서 받음
  put(g) {
    const P = g.play, b = P.F[2], G = b.grab?.pitch ? b.grab : null, m = g.mittT?.P === P ? P.t - g.mittT.t : -1, k = m >= 0 ? 1 : G ? ease((P.t - G.t + 0.13) / 0.11) : 0, to = P.p?.to, [v, h] = g.spot; if (recv(P)) P.mitt(v, h - 0.03);
    const V = k ? v + (to[0] - v) * k : v, H = k ? h + (Math.max(0.12, to[1]) - h) * k : h, c = g.S.cam.position, e = g.eye.p, q = [...uv(U, V), H], d = [q[0] - c.x, q[1] + c.z, q[2] - c.y], l = Math.hypot(...d) || 1, r = (ARM - (m >= 0 ? 0.10 * Math.exp(-m * 11) : 0)) / l, on = e.y > 0.4 && Math.hypot(e.x, e.z) < 3; b.mine = on;
    b.show = on ? [c.x + d[0] * r, -c.z + d[1] * r, Math.max(0.12, c.y + d[2] * r - 0.13 + 0.10 * k)] : [...uv(-0.40, v), clamp(h - 0.1, 0.16, 1.35)];
  },
  drop(g) { const b = g.play.F[2]; b.show = null; b.mine = false; },
  tick(g) { const b = g.play.F[2]; if (eyes(g) ? b.show : b.mine && g.mittT?.P === g.play) eyes(g) ? this.put(g) : this.drop(g); },
  pointer(g, kind, c) { if (!recv(g.play)) return; g.spot = [clamp(c[0], -0.7, 0.7), clamp(c[1], 0.05, 1.45)]; this.put(g); },
  act(g, a, v) { const P = g.play; if (!recv(P)) return Fielder.act(g, a, v); if (a === 'block' && P.phase === 'flight' && !g.blocked) { g.blocked = true; P.input.block = true; const Q = P.recv; if (Q && P.t < Q.t && !P.blockGo) { P.blockGo = true; this.drop(g); P.F[2].play('Block', { hold: true, blend: 0.1 }); } g.snd?.play('tick'); } },
  pace(g, dt) { const P = g.play; if (!recv(P)) { if (P.phase === 'live' && g.wasRecv) { g.wasRecv = false; g.in.mode = 'move'; g.hud.pad.show('pick'); g.hud.buttons(Fielder.buttons(g)); } return Fielder.pace(g, dt); } g.wasRecv = true; return P.phase === 'flight' ? SLOW[g.level] : 1; },
  look(g) { const P = g.play; if (eyes(g)) return P.phase === 'flight' || !recv(P) ? [...uv(6, 0), -0.1] : [...uv(17.6, -0.2), -0.9]; if (P.phase !== 'live') return [...uv(17.6, 0), 1.3]; if (P.t - P.hitT < 0.35 && P.holder === P.F[2]) return [...uv(20, 0), 1.2]; return Fielder.look(g); },
  fov(g) { return eyes(g) ? 66 : Fielder.fov(g); }, camKey: (g) => (eyes(g) ? null : 'field'), out(g) { return eyes(g) ? null : Fielder.out(g); }, rate(g) { return eyes(g) ? 5 : Fielder.rate(g); },
  guides(g, M) {
    const P = g.play; if (!recv(P)) { M.zone(null); for (const k of ['aim', 'meet']) M.ring(k, null); return Fielder.guides(g, M); } M.zone({ bottom: 0.5, top: 1.05 }, g.level < 2 ? 0.4 : 0.22, '#ffffff', U); M.ring('aim', [U, g.spot[0], g.spot[1]], REACH[g.level] * 0.55, '#ff8b2c', 0.9);
    const T = P.phase === 'flight' && P.recv, l = T ? (P.contactT - P.t) / 0.42 : 0; M.ring('meet', T && g.level < 2 && l > -0.1 ? [U, P.p.to[0], Math.max(0.05, P.p.to[1])] : null, g.level ? 0.06 : 0.09, '#ffffff', g.level ? 0.65 : 1, clamp(l * 2.2, 0, 1.6));
  },
  cue(g) { const P = g.play; if (P.phase === 'flight' && recv(P)) return P.recv?.dirt && g.level < 2 ? '땅에 튀는 공이에요. 몸으로 막아요!' : null; if (recv(P)) return g.sit.goal; if (P.dead || P.phase !== 'live') return ''; return Fielder.cue(g); },
  event(g, e) { if (['mitt', 'block', 'passed', 'hit', 'hbp'].includes(e.k)) { if (e.k === 'mitt') g.mittT = { P: g.play, t: g.play.t }; else this.drop(g); g.in.mode = 'move'; g.hud.buttons(null); if (e.k === 'hit') { g.hud.pad.show('pick'); g.hud.buttons(Fielder.buttons(g)); } } if (e.k === 'mitt') g.eye.shake = 0.35; Fielder.event(g, e); },
};
