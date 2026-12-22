// 내가 심판: 눈과 귀로 확인하고 판정을 부른다. 부를 때까지 경기가 기다려 준다.
import { B, BAG, uv } from '../../sim/base.js';
import { clamp } from '../../sim/body.js';

const HOME = [0.4, 0.4, 1.0];
export const CALLS = { out: { t: '아웃', c: 'r' }, safe: { t: '세이프', c: 'g' }, strike: { t: '스트라이크', c: 'y' }, ball: { t: '볼', c: 'g' }, fair: { t: '페어', c: 'g' }, foul: { t: '파울', c: 'r' }, infieldfly: { t: '인필드 플라이', c: 'y' }, balk: { t: '보크', c: 'r' }, none: { t: '문제없음', c: '' }, two: { t: '2루까지', c: 'g' }, homerun: { t: '홈런', c: 'y' }, dead: { t: '볼데드', c: 'y' }, play: { t: '계속 진행', c: '' } };
export const Umpire = {
  buttons: () => null, calls: (g) => g.sit.calls || ['out', 'safe'],
  key(g, c) { const L = g.sit.calls || ['out', 'safe'], i = { ArrowLeft: 0, KeyA: 0, Digit1: 0, ArrowRight: L.length > 2 ? 2 : 1, KeyD: L.length > 2 ? 2 : 1, Digit2: 1, ArrowDown: 1, Digit3: 2, Digit4: 3 }[c]; if (i !== undefined && L[i]) return ['call', L[i]]; },
  keyName: (n, i) => (n === 2 ? ['←', '→'][i] : String(i + 1)),
  act(g, a, v) { // 뜬공을 두고 부른 판정이면(up) 수비수가 잡는 것까지 봄
    if (a !== 'call' || g.call) return; const P = g.play; if (P.phase === 'set' && !g.sit.free) return; const c = P.umpCall(v); g.call = { what: v, t: P.t, ask: c.ask }; if (c.early && !g.sit.free) { g.early = P.t; setTimeout(() => { if (g.play === P && g.mode === 'live' && !P.asks.some((x) => x.done)) { g.call = null; g.hud.calls(g.callList()); g.hud.prompt('아직이에요. 끝까지 보고 불러요', g.sit.tag); } }, 850); } if (g.sit.free) { P.hold = 0; const up = P.batted && P.ball.batted && !P.landed && P.catchPlan?.air ? P.catchPlan.t + 0.8 : 0; P.endAt = Math.max(P.endAt || 0, P.t + (g.sit.after ?? 1.4), up); } g.hud.picked(v); g.snd?.call?.(v);
  },
  pace(g, dt) { // 결정적인 순간 앞뒤로 느리게
    const P = g.play, b = P.ball, u = g.sit.user.U, slow = [0.30, 0.55, 1][g.level]; if (g.call) return 1; if (u === 0 && b.pitched && b.mode === 'live') return [0.42, 0.68, 1][g.level]; if (g.level > 1 || P.phase !== 'live') return 1; if (g.sit.slow) return g.sit.slow(P, g) ? slow : 1;
    let w = 9; const k = g.sit.base || u || 4; if (b.thrown && b.k === k && b.mode === 'live') { const t = b.to?.grab?.t; if (t) w = Math.min(w, t - P.t); } for (const r of P.R) if (!r.out && !r.done && !r.box && P.heading(r) === k && r.touched < k) w = Math.min(w, P.footIn(r, k)); const near = P.holder && Math.hypot(P.holder.x - BAG[k][0], P.holder.y - BAG[k][1]) < 3, ballIn = near || (b.thrown && b.k === k); return ballIn && w < 0.42 ? slow : 1;
  },
  look(g) {
    const P = g.play, u = g.sit.user.U, ball = g.S.cast.ballP || P.ballAt(); { const l = g.sit.look?.(P, g, ball); if (l) return l; } if (u === 0 && P.phase !== 'live') return [...uv(3.2, 0), 0.95];
    if (P.phase !== 'live') return HOME; const k = g.sit.base || u, bl = P.ball; if (!k) return ball; const mine = [BAG[k][0], BAG[k][1], 0.45];
    if (bl.thrown && bl.k === k && bl.mode === 'live') { const t = bl.to?.grab?.t, w = t ? clamp((t - P.t - 0.12) / 0.4, 0, 1) : 0; return [mine[0] + (ball[0] - mine[0]) * w * 0.35, mine[1] + (ball[1] - mine[1]) * w * 0.35, 0.55 + w * 0.5]; } if (P.races.some((r) => r.base === k && (P.o.askWho || r.who) === r.who) || (P.holder && Math.hypot(P.holder.x - mine[0], P.holder.y - mine[1]) < 4)) return mine; return ball;
  },
  fov(g) { const P = g.play, u = g.sit.user.U, k = g.sit.base || u; { const f = typeof g.sit.fov === 'function' ? g.sit.fov(P, g) : g.sit.fov; if (f) return f; } if (P.phase !== 'live') return u === 0 ? 46 : 34; if (P.ball.thrown && P.ball.k === k || P.races.some((r) => r.base === k && (P.o.askWho || r.who) === r.who)) return 44; if (P.t - P.hitT < 0.5) return 54; const q = g.S.cast.ballP || P.ballAt(), b = g.body, D = Math.hypot(q[0] - b.x, q[1] - b.y); return clamp(1050 / D, 22, 46); },   // 멀리 있는 수비수는 당겨 봄
  sight(g) { const P = g.play, k = g.sit.base || g.sit.user.U || 4; if (g.sit.kind === 'zone' && g.mode === 'verdict' && !P.batted) return { at: uv(1.4, 0), keep: (b) => b !== P.F[2] }; if (P.phase !== 'live' || g.sit.kind === 'zone' || g.sit.kind === 'line') return null; return { at: BAG[k], keep: (b) => b === P.holder || b === P.ball.to || b === P.F[P.cov?.[k]] || P.R.some((r) => r.b === b && !r.done && !r.out && Math.abs(k * B - r.s) < 12) }; },   // 판정할 베이스와, 가려도 비치지 않게 둘 사람(플레이하는 사람)
  camKey: () => 'ump',
  out(g) { const n = g.body?.act?.name || ''; if (/^Ump(Str|Out|Safe|Foul|Fair|HR|Inf|Point)/.test(n) && g.body.act.t < g.body.act.dur - 0.28) return n.startsWith('UmpInf') ? { b: 2.5, r: -1.0, u: -0.45, f: 62, k: 10, x: 5, m: 0.36 } : { b: 2.4, r: -1.05, u: 0.15, f: 50, k: 10, x: 5 }; return g.backs.ump ? { b: 2.6, r: -1.1, u: 0.35, f: 48, k: 6 } : null; },   // 판정 동작을 하는 내 모습
  rate() { return 9; }, guides(g, M) { g.sit.guides?.(g, M); },
  event(g, e) { if (e.k === 'hit' && g.sit.kind === 'zone') { g.hud.calls(null); g.hud.prompt('타자가 쳤어요!', g.sit.tag); if (g.M) g.watch(); } },   // 주심이 공을 판정하던 타석에서 타자가 치면 그 뒤는 중계 화면으로 지켜봄
  cue(g) { if (g.sit.kind === 'zone' && g.play.batted) return null; return g.call ? '' : g.play.asks.some((a) => !a.done) ? (g.sit.now || '지금 판정을 불러요!') : null; },
};
