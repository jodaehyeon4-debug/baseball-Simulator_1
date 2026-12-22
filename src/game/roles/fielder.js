// 내가 수비수: 달려가서 잡고, 느려진 순간에 던질 베이스를 고른다.
import { B, BAG, BASE_KO, uv } from '../../sim/base.js';
import { clamp, dist } from '../../sim/body.js';
import { THINK } from './think.js';
import { jo } from '../why.js';
import { MOVE } from '../../gfx/moveinfo.js';

const P0 = (g) => g.play.t, MOUND = uv(18.2, 0), HOME = [0.4, 0.4, 1.0];
// 머리 위로 잡은 뒤 글러브를 내리는 동안에는 아직 묻지 않음
const lowering = (b) => b.act && MOVE[b.act.name]?.glove?.[2] > 1.55 && b.act.t < MOVE[b.act.name].catch + 0.34;
const tagging = (b) => b.act && b.act.name.startsWith('Tag') && b.act.t < 0.95, comer = (P, k) => P.R.filter((x) => !x.done && !x.box && (!x.out || P.t - x.outT < 0.8)).sort((x, y) => Math.abs(k * B - x.s) - Math.abs(k * B - y.s))[0];
export const Fielder = {
  pad: 'pick', move: true,
  buttons: (g) => (g.play.choice ? [{ a: 'choose', v: 'step', t: '베이스만 밟기', k: 'Q', big: 1 }, { a: 'choose', v: 'tag', t: '주자 태그하기', k: 'E', c: 'hot' }] : [{ a: 'dive', t: '다이빙', k: 'Space', c: 'dim' }]),
  // 몸을 날려야 닿는 공이면 다이빙 단추를 밝힘. 쓸 일이 없으면 감춤
  lit(g) { const P = g.play, G = P.guide, on = P.phase === 'live' && P.holder !== g.body && G?.kind === 'ball' && !g.thrown; return { dive: !on ? null : G.dive || P.catchPlan?.dive && P.primary === g.sit.user.F ? 'hot' : 'dim' }; },
  way(g) { const P = g.play, G = P.guide; return g.level < 2 && P.phase === 'live' && P.holder !== g.body && !g.body.grab && !g.body.throwing && !P.dead && G ? G.at : null; },
  key(g, c) { if (g.play.choice) return c === 'KeyQ' ? ['choose', 'step'] : c === 'KeyE' ? ['choose', 'tag'] : null; const n = { Digit1: 1, Digit2: 2, Digit3: 3, Digit4: 4, Numpad1: 1, Numpad2: 2, Numpad3: 3, Numpad4: 4, KeyH: 4 }[c]; if (n) return ['base', n]; if (c === 'Space') return ['dive']; },
  act(g, a, v) {
    const P = g.play, I = P.input; if (a === 'base') { if (P.holder === g.body && P.phase === 'set') return; I.base = I.base === v ? 0 : v; g.sel = I.base; g.hud.pad.select(I.base); g.snd?.play('tick'); }
    else if (a === 'choose') { P.choose(v); g.asked = null; g.think = 0; g.hud.pad.show('pick'); g.hud.buttons(this.buttons(g)); g.hud.decide(null); g.snd?.play('tick'); }
    else if (a === 'dive') { I.dive = true; setTimeout(() => (I.dive = false), 350); }
  },
  pace(g, dt) {
    const P = g.play, b = g.body, lim = THINK[g.level]; if (P.choice) { if (g.think >= lim) { this.act(g, 'choose', 'step'); return 1; } return g.ask(g.sit.choiceQ || '공을 받았어요! 어떻게 할까요?', lim, dt, 0.05); }
    if (b.throwing && b.throwing.t - P.t < 0.05 || P.t - g.relT < 0.09) return 0.3;                 // 공을 놓는 순간은 살짝 느리게: 팔이 눈앞을 지나감
    if (P.holder === b && !b.throwing && !P.input.base && !tagging(b) && !lowering(b) && P.options(b).some((o) => o.m > -0.5) && g.think < lim) return g.ask('어디로 던질까요?', lim, dt, 0.14); return 1;
  },
  look(g) {
    const P = g.play, b = g.body, ball = g.S.cast.ballP || P.ballAt(), gb = b.grab; if (P.choice) g.tagAt = P.choice.base; if (P.choice || tagging(b)) { const k = P.choice?.base || g.tagAt || [1, 2, 3, 4].sort((p, q) => dist(BAG[p], b.p) - dist(BAG[q], b.p))[0], r = comer(P, k); if (r) return [r.b.x, r.b.y, P.choice ? 0.9 : 0.35]; } if (gb && gb.t - P.t < 0.5) { g.keep = gb.q[2] > 1.6 ? 0.16 : 0.42; return gb.t - P.t < 0.34 ? gb.q : ball; } if (g.keep > 0 && P.holder === b && !g.asked) return ball;
    if (P.phase !== 'live') return g.sit.user.F === 2 ? [MOUND[0], MOUND[1], 1.6] : HOME; if (P.holder !== b) return ball; const k = b.throwing?.k || P.input.base; if (typeof k === 'number' && k) return [BAG[k][0], BAG[k][1], 1.1];
    const L = P.options(b).sort((x, y) => y.m - x.m).slice(0, 2).map((o) => BAG[o.k]); if (!L.length) return [18, 18, 1.2]; const dx = L.reduce((s, q) => s + (q[0] - b.x) / (dist(q, b.p) || 1), 0), dy = L.reduce((s, q) => s + (q[1] - b.y) / (dist(q, b.p) || 1), 0); return [b.x + dx * 12, b.y + dy * 12, 0.9];
  },
  fov(g) { const P = g.play; if (P.phase !== 'live') return g.sit.user.F > 6 ? 42 : 48; if (g.body.throwing || P.t - g.relT < 0.10) return 74; if (g.thrown && P.holder !== g.body && BAG[g.thrown]) return clamp(950 / dist(BAG[g.thrown], g.body.p), 24, 46); return P.holder === g.body ? 70 : 62; }, // 던진 뒤에는 내 공이 닿는 베이스를 당겨 봄
  up(g) { const G = g.play.guide; if (g.play.phase !== 'live' || g.body.grab || !G?.air) return 1.2; const k = Math.min(1, Math.max(0, (G.t - g.play.t - 0.6) / 0.7)); return 1.2 - 0.62 * k * k * (3 - 2 * k); }, // 뜬공을 쫓을 때는 앞도 조금 보이게 고개를 덜 듦
  back(g) { const b = g.body; return (b.grab && b.grab.q[2] > 1.55 && b.grab.t - g.play.t < 0.6) || lowering(b) ? 0.17 : 0; }, // 머리 위 공을 잡을 때는 글러브가 눈앞을 덮지 않게 눈을 조금 뒤로
  rate(g) { return g.body.grab ? 15 : 10; },
  min(g) { const q = g.body.grab?.q; return q && q[2] < 0.7 ? -1.15 : -0.62; },                     // 고개를 어디까지 숙일지: 땅볼을 집을 때만 깊이
  guides(g, M) {
    const P = g.play, G = g.level < 2 ? P.guide : null; if (G && P.holder !== g.body) { if (G.kind === 'ball') { if (G.air) M.landing(G.q, G.t - P.t); else M.goal(G.at, 0.8); } else if (G.kind === 'base') M.beam(0, BAG[G.base]); else M.goal(G.at, 1.1, '#ffffff'); }
    if (P.holder === g.body && P.phase === 'live') { const k = P.input.base; if (k) M.beam(1, BAG[k]); }
  },
  cue(g) {
    const P = g.play, me = g.body, tg = tagging(me); if (P.choice) return null; if (tg) return '주자의 몸에 글러브를 대요'; const G = P.guide, k = me.throwing?.k || P.input.base; if (P.holder === me && !me.throwing && !P.options(me).length) return P.outs > P.state.outs ? '잡았어요!' : ''; if (P.holder === me && !me.throwing) return typeof k === 'number' && k ? `${jo(BASE_KO[k], '으로/로')} 던져요` : '던질 베이스를 골라요'; if (me.throwing || g.thrown) return ''; if (G?.kind === 'ball') return G.air ? '공이 떨어질 곳으로 달려요' : '공이 오는 길 앞으로 가요'; if (G?.kind === 'base') return `${jo(BASE_KO[G.base], '을/를')} 밟고 공을 받을 준비를 해요`; if (G?.kind === 'cut') return '외야에서 오는 공을 이어 받으러 가요'; return null;
  },
  event(g, e) { const n = g.sit.user.F; if (e.by !== n) return; if (e.k === 'choice') { g.think = 0; g.hud.pad.show(null); g.hud.buttons(this.buttons(g)); return; } if (e.k === 'catch') { g.eye.shake = 0.5; g.thrown = false; } if (e.k === 'throw') { g.sel = 0; g.relT = P0(g); g.thrown = g.play.lastPick?.k || e.base || true; g.hud.pad.select(0); } },
};
