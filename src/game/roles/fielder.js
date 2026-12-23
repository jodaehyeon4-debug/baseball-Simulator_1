// 내가 수비수: 달려가서 잡고, 느려진 순간에 던질 베이스를 고른다.
import { B, BAG, BASE_KO, uv } from '../../sim/base.js';
import { clamp, dist, yawOf } from '../../sim/body.js';
import { THINK, SLOW } from './think.js';
import { jo } from '../why.js';
import { MOVE } from '../../gfx/moveinfo.js';

const P0 = (g) => g.play.t, MOUND = uv(18.2, 0), HOME = [0.4, 0.4, 1.0];
// 머리 위로 잡은 뒤 글러브를 내리는 동안에는 아직 묻지 않음
const lowering = (b) => b.act && MOVE[b.act.name]?.glove?.[2] > 1.55 && b.act.t < MOVE[b.act.name].catch + 0.34;
const hold = (g) => g.keep > 0 && g.play.holder === g.body && (!g.asked || g.clock - g.asked < 0.24);          // 막 잡은 공을 글러브 안에서 한 번 보고 나서 고개를 듦
const tagging = (b) => b.act && b.act.name.startsWith('Tag') && b.act.t < 0.95, comer = (P, k) => P.R.filter((x) => !x.done && !x.box && (!x.out || P.t - x.outT < 0.8)).sort((x, y) => Math.abs(k * B - x.s) - Math.abs(k * B - y.s))[0];
// 마운드 뒤 붙박이 카메라: 던지는 내 뒷모습과 스트라이크 존이 함께 보임
export const moundCam = (P) => { const s = P.F[1].left ? -1 : 1; return { at: [...uv(18.9, 0), 1.75], b: 11.5, r: 1.73 * s, u: 0.42, tall: { b: 11.5, r: 0.3 * s, u: 1.75, l: [...uv(0, -0.20 * s), 0.2] }, f: 9.4, l: [...uv(0, -0.20 * s), 0.98], k: 8, x: 7 }; };
// 주자가 도루하는 동안 내가 맡은 베이스로 가야 하나
const covering = (g) => { const P = g.play; return (['windup', 'flight'].includes(P.phase) || P.phase === 'live' && P.noBat && !P.pick && !P.ball.thrown && P.holder !== g.body) && P.guide?.kind === 'base' && g.sit.user.F > 2 ? P.guide : null; };
const onMound = (g) => g.sit.user.F === 1 && !g.sit.user.pitch && !g.play.batted && ['set', 'windup', 'flight'].includes(g.play.phase);
const unit = (x, y) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
export const Fielder = {
  pad: 'pick', move: true,
  buttons: (g) => (g.play.choice ? [{ a: 'choose', v: 'step', t: '베이스만 밟기', k: 'Q', big: 1 }, { a: 'choose', v: 'tag', t: '주자 태그하기', k: 'E', c: 'hot' }] : [{ a: 'dive', t: '다이빙', k: 'Space', c: 'dim' }]),
  // 몸을 날려야 닿는 공이면 다이빙 단추를 밝힘. 쓸 일이 없으면 감춤
  lit(g) { const P = g.play, G = P.guide, on = P.phase === 'live' && P.holder !== g.body && G?.kind === 'ball' && !g.thrown; return { dive: !on ? null : G.dive || P.catchPlan?.dive && P.primary === g.sit.user.F ? 'hot' : 'dim' }; },
  way(g) { const P = g.play, G = P.guide, C = g.level < 2 && (covering(g) || G?.kind === 'charge' && P.phase !== 'live' && G); if (C) return C.at; return g.level < 2 && P.phase === 'live' && P.holder !== g.body && !g.body.grab && !g.body.throwing && !P.dead && G ? G.at : null; },
  key(g, c) { if (g.play.choice) return c === 'KeyQ' ? ['choose', 'step'] : c === 'KeyE' ? ['choose', 'tag'] : null; const n = { Digit1: 1, Digit2: 2, Digit3: 3, Digit4: 4, Numpad1: 1, Numpad2: 2, Numpad3: 3, Numpad4: 4, KeyH: 4 }[c]; if (n) return ['base', n]; if (c === 'Space') return ['dive']; },
  act(g, a, v) {
    const P = g.play, I = P.input; if (a === 'base') { if (P.holder === g.body && P.phase === 'set') return; I.base = I.base === v ? 0 : v; g.sel = I.base; g.hud.pad.select(I.base); g.snd?.play('tick'); }
    else if (a === 'choose') { P.choose(v); g.asked = null; g.think = 0; g.hud.pad.show('pick'); g.hud.buttons(this.buttons(g)); g.hud.decide(null); g.snd?.play('tick'); }
    else if (a === 'dive') { I.dive = true; setTimeout(() => (I.dive = false), 350); }
  },
  pace(g, dt) {
    const P = g.play, b = g.body, lim = THINK[g.level]; if (P.choice) { if (g.think >= lim) { this.act(g, 'choose', 'step'); return 1; } return g.ask(g.sit.choiceQ || '공을 받았어요! 어떻게 할까요?', lim, dt, SLOW.choose[g.level]); }
    if (b.throwing && b.throwing.t - P.t < 0.05 || P.t - g.relT < 0.09) return 0.3;                 // 공을 놓는 순간은 살짝 느리게: 팔이 눈앞을 지나감
    if (P.holder === b && !b.throwing && !P.input.base && !tagging(b) && !lowering(b) && P.options(b).some((o) => o.m > -0.5) && g.think < lim) return g.ask('어디로 던질까요?', lim, dt, SLOW.throw[g.level]); return 1;
  },
  look(g) {
    const P = g.play, b = g.body, ball = g.S.cast.ballP || P.ballAt(), gb = b.grab; if (P.choice) g.tagAt = P.choice.base; if (P.choice || tagging(b)) { const k = P.choice?.base || g.tagAt || [1, 2, 3, 4].sort((p, q) => dist(BAG[p], b.p) - dist(BAG[q], b.p))[0], r = comer(P, k); if (r) return [r.b.x, r.b.y, P.choice ? 0.9 : 0.35]; } if (gb && gb.t - P.t < 0.5) { g.keep = gb.q[2] > 1.6 ? 0.16 : 0.42; g.scoop = gb.q[2] < 0.7; const k = clamp((0.36 - gb.t + P.t) / 0.3, 0, 1), w = k * k * (3 - 2 * k); return ball.map((v, i) => v + (gb.q[i] - v) * w); } if (hold(g)) return ball;
    if (P.phase !== 'live') return g.sit.user.F === 2 ? [MOUND[0], MOUND[1], 1.6] : HOME; if (P.holder !== b) return ball; const k = b.throwing?.k || P.input.base; if (typeof k === 'number' && k) return [BAG[k][0], BAG[k][1], 1.1];
    const L = P.options(b).sort((x, y) => y.m - x.m).slice(0, 2).map((o) => BAG[o.k]); if (!L.length) return [18, 18, 1.2]; const dx = L.reduce((s, q) => s + (q[0] - b.x) / (dist(q, b.p) || 1), 0), dy = L.reduce((s, q) => s + (q[1] - b.y) / (dist(q, b.p) || 1), 0); return [b.x + dx * 12, b.y + dy * 12, 0.9];
  },
  fov(g) { const P = g.play; if (covering(g)) return 58; if (P.phase !== 'live') { const of = g.sit.user.F > 6; return P.phase === 'set' || P.phase === 'over' ? (of ? 42 : 48) : of ? 27 : 35; } if (g.body.throwing || P.t - g.relT < 0.10) return 74; if (g.thrown && P.holder !== g.body && BAG[g.thrown]) return clamp(950 / dist(BAG[g.thrown], g.body.p), 24, 46); if (P.holder !== g.body) return 62; const D = Math.hypot(g.body.x - 13.7, g.body.y - 13.7); return D > 34 && (g.asked || P.t - g.relT > 1 && P.options(g.body).length) ? clamp(114.6 * Math.atan(15.5 / D), 22, 60) : 70; }, // 던진 뒤에는 내 공이 닿는 베이스를 당겨 봄. 외야에서 던질 곳을 고를 때는 먼 내야를 당겨 봄
  up(g) { const G = g.play.guide; if (g.play.phase !== 'live' || g.body.grab || !G?.air) return 1.2; const k = Math.min(1, Math.max(0, (G.t - g.play.t - 0.6) / 0.7)); return 1.2 - 0.62 * k * k * (3 - 2 * k); }, // 뜬공을 쫓을 때는 앞도 조금 보이게 고개를 덜 듦
  back(g) { const b = g.body; return (b.grab && b.grab.q[2] < 0.7 && b.grab.t - g.play.t < 0.5) || g.scoop && hold(g) ? 0.32 : (b.grab && b.grab.q[2] > 1.55 && b.grab.t - g.play.t < 0.6) || lowering(b) ? 0.17 : 0; }, // 머리 위 공을 잡을 때는 글러브가 눈앞을 덮지 않게, 땅볼을 집을 때는 글러브가 화면 안에 들어오게 눈을 조금 뒤로
  rate(g) { return g.body.grab ? 15 : 10; },
  // 내 몸이 보이게 눈을 뒤로 뺌: 뜬공을 쫓아 달릴 때, 베이스에서 공을 받을 때, 던질 때, 몸을 날릴 때. 공을 보고 정하는 순간은 내 눈으로 봄
  camKey: (g) => (onMound(g) ? 'pitch' : 'field'),
  out(g) {
    const P = g.play, b = g.body, n = b.act?.name || '', s = b.left ? -1 : 1, back = g.backs.field; if (onMound(g)) return g.backs.pitch ? moundCam(P) : null; if (b.throwing || P.t - g.relT < 0.45) return { b: 1.45, r: 0.55 * s, u: 0.14, f: 56, k: 11, x: 5 };
    if (g.thrown && BAG[g.thrown] && P.holder !== b && P.guide?.kind !== 'ball' && P.t - g.relT < 3.5) { const D = dist(BAG[g.thrown], b.p), L = P.ball.mode === 'live' ? (P.ball.to?.grab?.t ?? P.t + 9) - P.t : 0; return { b: 1.95, r: 0.98 * s, u: 0.12, f: L > 0.55 ? Math.max(30, this.fov(g)) : clamp(720 / D, 15, 40), k: 8, x: 5, s: 3.5 }; }          // 내가 던진 공이 닿을 때까지. 닿을 때가 되면 그 베이스를 당겨 봄
    if (n === 'Dive' && b.act.t < 1.2) return { b: 2.5, r: 0.7, u: -0.15, f: 58, k: 11, x: 4 }; if (n === 'JumpCatch' && b.act.t < 0.75) return { b: 2.3, r: 0.8, u: -0.2, f: 62, k: 10, x: 5 };
    if (covering(g)) return { b: 3.0, r: 0.75, u: 0.45, f: 60, k: 7, x: 5 }; const c = this.recv(g) || this.chase(g); if (c) return c;
    return back ? { b: 2.9, r: 0.65, u: 0.5, f: P.phase === 'live' ? 56 : g.sit.user.F > 6 ? 38 : 42, k: 6 } : null;
  },
  // 베이스에서 공을 받는 순간: 내 몸 너머로 날아오는 공과 달려오는 주자가 한 화면에 들어오게 함
  recv(g) {
    const P = g.play, b = g.body, C = g.rc, got = P.holder === b; if (!C || P.phase !== 'live' || g.asked || P.choice) return null; if (got) { C.at ??= P.t; if (P.t - C.at > 0.5 && !tagging(b) && !P.dead && P.options(b).length) return null; } else if (P.ball.to !== b || !P.ball.thrown || P.ball.mode !== 'live' || !b.grab?.base) return null;
    const r = comer(P, C.k), a = unit(C.q[0] - b.x, C.q[1] - b.y), d = r && dist(r.b.p, b.p) > 0.8 ? unit(r.b.x - b.x, r.b.y - b.y) : C.d; C.d = d; let w = 0, L = 1; if (d) { const dot = a[0] * d[0] + a[1] * d[1]; w = dot > -0.35 ? 0.75 : 0.35; L = a[0] * d[1] - a[1] * d[0] > 0 ? -1 : 1; } const q = d ? unit(a[0] + d[0] * w, a[1] + d[1] * w) : a;
    return { b: 2.7, r: 0.95 * L, u: 0.3, f: 60, k: 9, x: 5, s: 5, l: [b.x + q[0] * 9, b.y + q[1] * 9, 0.75] };
  },
  // 뜬공이나 먼 공을 쫓을 때: 내 뒤 높은 곳에서 떨어질 자리와 공을 함께 보다가, 공이 내려오면 낮아지며 다가가고, 잡고 나면 온몸이 보이게 물러남. 보는 쪽은 돌지 않아 움직이는 방향이 헷갈리지 않음
  chase(g) {
    const P = g.play, b = g.body, G = P.guide; if (P.phase !== 'live' || P.dead || g.asked || P.hitT === null) return null; const got = P.holder === b; if (got) { if (!g.ch?.o) return null; g.ch.at ??= P.t; if (P.t - g.ch.at >= 0.55 && P.options(b).length) return null; const x = clamp((P.t - g.ch.at - 0.12) / 0.6, 0, 1), e = x * x * (3 - 2 * x), O = g.ch.o, m = (p, q) => p + (q - p) * e, ax = Math.sin(O.y), ay = -Math.cos(O.y); return { ...O, b: m(O.b, 3.6), r: m(O.r, 0.85), u: m(O.u, 0.16), f: m(O.f, 50), l: [m(O.l[0], b.x + ax * 12), m(O.l[1], b.y + ay * 12), m(O.l[2], 3.1)] }; } if (G?.kind !== 'ball' || P.ball.thrown) return (g.ch = null);
    const D = dist(G.at, b.p), tl = G.t - P.t; if (!g.ch) { if (P.t - P.hitT < 0.38 || !(G.air && tl > 1.0 && P.ball.h !== 0 || D > 6.5)) return null; g.ch = { y: yawOf(-b.x, -b.y) }; }
    const y = g.ch.y, fx = Math.sin(y), fy = -Math.cos(y), db = clamp((b.x - G.at[0]) * fx + (b.y - G.at[1]) * fy, 0, 16), air = G.air ? 1 : 0, near = air * (1 - clamp((D - 0.6) / 2.4, 0, 1)), e = Math.max(clamp((1.9 - tl) / 1.3, 0, 1), near), k = e * e * (3 - 2 * e), far = Math.max(4.6, db + 4.4), back = far + (2.8 + db - far) * k, up = (air ? 1.25 + (-0.72 - 1.25) * k : 0.75 + (0.1 - 0.75) * k) + db * 0.1, q = g.S.cast.ballP || P.ballAt(), h = 1.42 + up, x0 = b.x - fx * back, y0 = b.y - fy * back, eb = Math.atan2(q[2] - h, Math.max(0.6, (q[0] - x0) * fx + (q[1] - y0) * fy)), ep = Math.atan2(0.75 + 0.85 * near - h, back), t = clamp((1.2 - g.S.cam.aspect) / 0.74, 0, 1), lo = (0.92 - 0.2 * near) * (1 - t) + 0.3 * t, F = clamp((eb - ep) / (0.6 + lo), 0.506, 0.64 + 0.15 * t), fov = (F * 360) / Math.PI, c = Math.min(Math.max(-0.12, eb - F * 0.6), ep + F * lo);                 // 공은 위쪽 글 상자 밑에, 내 몸은 화면 안(세워 든 화면에서는 아래쪽 베이스 판 위)에 둠
    return (g.ch.o = { b: back, r: 0.55, u: up, f: fov, k: 5, x: 4.5, s: 6, y, l: [x0 + fx * 14, y0 + fy * 14, h + 14 * Math.tan(c)] });
  },
  min(g) { const q = g.body.grab?.q; return q && q[2] < 0.7 || g.scoop && hold(g) ? -0.95 : -0.62; },                     // 고개를 어디까지 숙일지: 땅볼을 집을 때만 깊이
  guides(g, M) {
    const P = g.play, b = g.body, G = g.level < 2 ? P.guide : null; if (G && P.holder !== b) { if (G.kind === 'ball') { if (G.air) M.landing(G.q, G.t - P.t); else M.goal(G.at, 0.8); } else if (G.kind === 'base') { if (dist(BAG[G.base], b.p) > 1.4) M.beam(0, BAG[G.base]); } else M.goal(G.at, 1.1, '#ffffff'); if ((P.phase === 'live' || covering(g)) && !b.grab && !b.throwing && !P.dead && G.at) M.way(b.p, G.at, g.over_.w > 0.4 ? 0.9 : 0.5); }
    if (P.holder === g.body && P.phase === 'live') { const k = P.input.base; if (k) M.beam(1, BAG[k]); }
  },
  cue(g) {
    const P = g.play, me = g.body, tg = tagging(me); if (P.choice) return null; if (tg) return '주자의 몸에 글러브를 대요'; const G = P.guide, k = me.throwing?.k || P.input.base; if (P.holder === me && !me.throwing && !P.options(me).length) return P.outs > P.state.outs ? '잡았어요!' : ''; if (P.holder === me && !me.throwing) return typeof k === 'number' && k ? `${jo(BASE_KO[k], '으로/로')} 던져요` : '던질 베이스를 골라요'; if (me.throwing || g.thrown) return ''; if (G?.kind === 'ball') { const by = dist(G.at, me.p) < 0.7; if (G.air) return by ? '좋아요! 공을 끝까지 봐요' : '공이 떨어질 곳으로 달려요'; const v = P.vel(), q = P.ballAt(); return Math.hypot(v[0], v[1]) < 4 ? '공을 주우러 가요' : (me.x - q[0]) * v[0] + (me.y - q[1]) * v[1] > 0 ? (by ? '몸을 낮추고 공을 기다려요' : '공이 오는 길 앞으로 가요') : '굴러가는 공을 쫓아가요'; } if (G?.kind === 'charge') return '번트예요! 앞으로 달려 나가요'; if (G?.kind === 'base') return covering(g) && dist(G.at, me.p) > 2 ? `주자가 뛰어요! ${jo(BASE_KO[G.base], '으로/로')} 달려요` : `${jo(BASE_KO[G.base], '을/를')} 밟고 공을 받을 준비를 해요`; if (G?.kind === 'cut') return '외야에서 오는 공을 이어 받으러 가요'; return null;
  },
  event(g, e) { const n = g.sit.user.F; if (e.k === 'throw' && e.to === n) { const q = g.play.ballAt(); g.rc = { q: [q[0], q[1]], k: e.base }; g.ch = null; } if (e.by !== n) return; if (e.k === 'choice') { g.think = 0; g.hud.pad.show(null); g.hud.buttons(this.buttons(g)); return; } if (e.k === 'catch') { g.eye.shake = 0.5; g.thrown = false; } if (e.k === 'throw') { g.sel = 0; g.relT = P0(g); g.thrown = g.play.lastPick?.k || e.base || true; g.hud.pad.select(0); } },
};
