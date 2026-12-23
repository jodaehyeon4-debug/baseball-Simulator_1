// 내가 투수: 던질 공을 고르고, 존을 겨누고, 손을 놓는 때를 맞춘다. 던지고 나면 다섯 번째 내야수가 되어 수비한다.
import { BAG, uv, ZONE } from '../../sim/base.js';
import { clamp } from '../../sim/body.js';
import { PITCHES } from '../../play/pitches.js';
import { ARSENAL, pitchName } from '../arms.js';
import { FORM } from '../../sim/pitching.js';
import { aiSwing, catcherSign } from '../../sim/aibat.js';
import { Fielder, moundCam } from './fielder.js';
import { Batter } from './batter.js';
import { sampleAt } from '../../play/physics.js';
import { where } from '../sits/practice.js';

const TIME = [0.5, 0.17, 0.11], EARLY = 0.11;                                    // 손을 놓는 때의 폭(초). 딱 좋은 때는 공이 손을 떠나기 EARLY초 앞(조금 늦어도 던질 수 있게)
// 지금 1루 주자를 보고 있나(견제할지 정하는 중)
const eyeing = (g) => (g.sit.pick || g.peek) && g.play.phase === 'set';
const throwing = (P) => ['set', 'windup', 'flight'].includes(P.phase) && !P.batted && !P.dead;
// 내가 끼지 않는 플레이는 멀리 있는 공을 당겨서 봄
export const far = (g) => { const P = g.play, b = g.S?.cast?.ballP || P.ballAt(), d = Math.hypot(b[0] - g.body.x, b[1] - g.body.y); return clamp(62 - (d - 14) * 0.95, 26, 60); };
const KEYS = [1, 2, 3, 4, 5, 6, 7, 8].flatMap((n) => [['Digit' + n, n - 1], ['Numpad' + n, n - 1]]), NTH = Object.fromEntries(KEYS);

export const Pitcher = {
  ...Fielder, aim: true, aimU: 0.30, padWhen: (g) => !throwing(g.play), facing: () => -Math.PI / 4, up: (g) => (throwing(g.play) ? 1.2 : Fielder.up(g)), min: (g) => (throwing(g.play) ? -1.28 : Fielder.min(g)),
  arms: (g) => g.sit.arms || g.arms || ARSENAL,
  // 던질 공을 고르는 판. 1루를 보고 있거나 견제만 하는 상황, 연습장에서는 나오지 않음
  panel(g) { const P = g.play, s = g.sit; return P.phase !== 'set' || s.free || s.pick || g.peek ? null : { L: this.arms(g), v: g.ptype, sign: g.sign?.type, kmh: (t) => this.kmh(g, t) }; },
  kmh(g, t) { return Math.round(PITCHES[t].kmh + (FORM[this.form(g)]?.kmh || 0) + (g.sit.arm?.kmh || 0)); },
  form: (g) => g.sit.arm?.form || g.form || g.sit.form || 'Pitch_A',
  draw(g) { g.hud.buttons(this.buttons(g)); g.hud.arms?.(this.panel(g)); },
  buttons(g) {
    const P = g.play; if (!throwing(P)) return Fielder.buttons(g); if (P.phase !== 'set') return null; if (g.sit.free) return [{ a: 'down', t: '던지기', k: 'Space', c: 'hot' }]; const T = [{ a: 'down', t: '던지기', k: 'Space', c: 'hot' }];
    if (g.sit.pick) return [{ a: 'fake', v: 1, t: '1루로 던지는 척', k: 'E' }, { a: 'pick', v: 1, t: '1루로 견제', k: 'Q' }, { a: 'down', t: '타자에게 던지기', k: 'Space', c: 'hot' }];
    if (g.peek) return [{ a: 'peek', t: '타자 보기', k: 'E' }, { a: 'pick', v: 1, t: '1루로 견제', k: 'Q', c: 'hot' }]; return [...(g.sit.eye ? [{ a: 'peek', t: '1루 보기', k: 'Q', c: g.sit.steal && g.level < 2 ? 'warn' : '' }] : []), ...T];
  },
  key(g, c) {
    if (!throwing(g.play)) return Fielder.key(g, c); if (g.sit.free && ['KeyQ', 'KeyE', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(c)) { const A = this.arms(g), i = A.indexOf(g.ptype), d = { KeyQ: -1, ArrowLeft: -1, KeyE: 1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 }[c]; return ['type', A[(i + d + A.length) % A.length]]; } const n = NTH[c], A = this.arms(g); if (n !== undefined && A[n] && !g.sit.pick) return ['type', A[n]]; if (g.sit.eye && g.play.phase === 'set') { if (c === 'KeyQ') return g.peek ? ['pick', 1] : ['peek']; if (g.peek && ['KeyE', 'Space', 'Enter', 'Escape'].includes(c)) return ['peek']; } if (c === 'Space' || c === 'Enter') return ['down']; if (g.sit.pick && c === 'KeyQ') return ['pick', 1]; if (g.sit.pick && c === 'KeyE') return ['fake', 1];
  },
  keyUp(g, c) { if (c === 'Space' || c === 'Enter') this.act(g, 'up'); },
  start(g) { const P = g.play, s = g.sit; g.relE = null; g.held = g.peek = false; if (s.free) { g.ptype = this.arms(g).includes(g.ptype) ? g.ptype : 'four'; g.sign = { to: s.spot, type: g.ptype, say: where(s.spot, P.batter?.b.left) }; g.spot ||= [...s.spot]; this.mitt(g); g.hud.types?.(this.arms(g), g.ptype); return; } g.sign = s.pick || s.sign === false ? null : catcherSign(P.state, { arms: this.arms(g), seen: g.seen || [], left: P.batter?.b.left, weak: s.weak, r: P.r }); if (g.sign) { g.ptype = g.sign.type; if (!g.aimN || g.in.touch) g.spot = [...g.sign.to]; } g.ptype = this.arms(g).includes(g.ptype) ? g.ptype : this.arms(g)[0]; g.spot ||= [0, 0.62]; this.mitt(g); },
  // 포수가 미트를 댐: 사인대로, 사인이 없으면 내가 겨눈 곳에
  mitt(g) { const c = g.play.F[2], t = g.sign?.to || g.spot; c.shiftTo = uv(-1.02, clamp(Math.abs(t[0]) > 0.2 ? t[0] - Math.sign(t[0]) * 0.16 : 0, -0.4, 0.4)); c.show = [...uv(-0.42, t[0]), clamp(t[1], 0.3, 1.2)]; },
  act(g, a, v) {
    const P = g.play; if (!throwing(P)) return Fielder.act(g, a, v); if (a === 'type' && P.phase === 'set') { if (!this.arms(g).includes(v)) return; g.ptype = v; if (g.sit.free) g.hud.types?.(this.arms(g), v); this.draw(g); g.snd?.play('tick'); return; }
    if (a === 'peek' && P.phase === 'set' && g.sit.eye) { g.peek = !g.peek; this.draw(g); g.hud.prompt(this.cue(g), g.sit.tag); g.snd?.play('tick'); return; }
    if ((a === 'pick' || a === 'fake') && P.phase === 'set') { if (g.wait > 0 || !P.runner('R' + v) || !(g.sit.pick || g.sit.eye)) return; g.mode = 'live'; g.pitched = true; P.F[2].show = null; P.pickoff(v, { fake: a === 'fake' }); g.hud.buttons(null); g.hud.arms?.(null); return; }
    if (a === 'down') { if (P.phase === 'set' && g.wait <= 0 && !g.peek) return this.throw_(g); if (P.phase === 'windup' && g.level > 0 && g.relE === null) return this.let(g); } // 한 번 눌러 시작하고, 떼거나 다시 눌러 놓음
    if (a === 'up' && P.phase === 'windup' && g.held && g.level > 0 && g.relE === null && P.t - P.windT > 0.45) this.let(g);
  },
  pointer(g, kind, c) { const P = g.play; if (eyeing(g)) return; if (P.phase === 'set') g.spot = [clamp(c[0], -0.62, 0.62), clamp(c[1], 0.12, 1.5)]; if (g.in.touch) return; if (kind === 'down') this.act(g, 'down'); if (kind === 'up') this.act(g, 'up'); },
  throw_(g) {
    const P = g.play, s = g.sit, form = this.form(g); g.hud.types?.(null); g.hud.arms?.(null); g.mode = 'live'; g.pitched = true; g.held = true; g.aimTo = [...g.spot]; P.pitch({ ...s.pitch, type: g.ptype, to: [...g.spot], form, kmh: s.arm ? this.kmh(g, g.ptype) : s.pitch?.kmh, left: s.leftP, steal: s.steal, jump: s.jump }); g.hud.buttons(g.in.touch && g.level ? [{ a: 'down', t: '놓기', c: 'hot' }] : null); g.hud.prompt(g.level ? '고리가 겹칠 때 손을 떼요' : '던지는 중이에요', s.tag);
    P.onRelease = () => { // 손을 놓는 때가 어긋난 만큼 빗나감: 빠르면 높게, 늦으면 낮게
      const e = g.level === 0 ? 0 : g.relE ?? 1.1, r = P.r, sc = [0.015, 0.032, 0.048][g.level] * (s.arm?.loose || 1), k = clamp(e, -1.4, 1.4), hard = PITCHES[g.ptype].kmh > 138 ? 1 : 1.25, w = Math.max(0, Math.abs(k) - 0.25), to = [g.aimTo[0] + (r() + r() - 1) * 1.6 * sc * hard - w * 0.05, Math.max(0.03, g.aimTo[1] + (r() + r() - 1) * 1.6 * sc * hard - Math.sign(k) * w * 0.36)]; P.aimPitch(to); P.F[2].show = null; g.hud.buttons(null); const at = P.p.to;                                    // 너클볼은 겨눈 곳이 아니라 흔들려서 실제로 지나갈 곳
      const seen = (g.seen ||= []), sw = s.bat === 'take' ? null : s.swing || aiSwing(P, { seen, skill: s.skill ?? [0.2, 0.5, 0.8][g.level], weak: s.weak, power: s.might || 0, keen: s.keen || 0, read: s.read?.(g.ptype) || 0 }); if (sw) P.p.swing = { ...sw }; else { P.p.swing = undefined; if (P.batter && s.bat !== 'take' && at[0] * P.bodySide() > 0.55 && at[1] > 0.3 && at[1] < 1.65) P.p.hbp = true; }                          // 몸 쪽으로 너무 깊으면 타자가 맞음
      seen.push({ type: g.ptype, kmh: P.pt.kmh, to: at }); s.threw?.(g.ptype, P);
    };
  },
  let(g) { const P = g.play, e = (P.t - (P.relT - EARLY)) / TIME[g.level]; g.held = false; g.relE = e; const a = Math.abs(e); g.hud.prompt(a < 0.28 ? '딱 좋아요!' : e < 0 ? '조금 일러서 공이 높아져요' : '조금 늦어서 공이 낮아져요', g.sit.tag); g.snd?.play(a < 0.28 ? 'good1' : 'tick'); },
  pace(g, dt) { const P = g.play; if (!throwing(P)) return Fielder.pace(g, dt); if (P.phase === 'windup') return g.level ? [1, 0.66, 0.85][g.level] : 1; return P.phase === 'flight' ? 0.8 : 1; },
  look(g) { const P = g.play; if (eyeing(g)) { const r = P.runner(g.sit.pickR || 'R1')?.b; if (r) return [r.x * 0.75 + BAG[1][0] * 0.25, r.y * 0.75, 0.9]; } if (throwing(P)) return [...uv(0, 0), P.phase === 'set' ? 0.86 : 0.9]; if (P.pick) { const b = P.runner(g.sit.pickR || 'R1')?.b, q = BAG[P.pick]; return b ? [b.x * 0.4 + q[0] * 0.6, b.y * 0.4 + q[1] * 0.6, 0.85] : [q[0], q[1], 0.9]; } return P.dead ? null : Fielder.look(g); },
  fov(g) { const P = g.play; return P.phase === 'set' ? (eyeing(g) ? 19 : 11.5) : P.phase === 'windup' ? (g.sit.pick ? 20 : 12.5) : P.phase === 'flight' ? 16 : P.pick ? (P.t - P.hitT < 0.5 ? 40 : 15) : P.t - P.hitT < 0.3 ? 40 : this.busy(g) ? Fielder.fov(g) : far(g); },
  busy(g) { const P = g.play, f = P.F[1], j = f.job?.k; return j === 'ball' || j === 'base' || P.holder === f || !!f.grab; },
  rate(g) { return throwing(g.play) ? 16 : Fielder.rate(g); },
  // 마운드 뒤의 붙박이 카메라: 내 투구 동작과 스트라이크 존이 함께 보임. '내 눈'으로 바꾸면 던지는 동안만 뒤로 빠짐
  camKey: (g) => (g.play.batted || g.play.d3 || g.play.pick ? 'field' : 'pitch'),
  out(g) {
    const P = g.play, s = P.F[1].left ? -1 : 1, pick = eyeing(g); if (P.pick) return P.t - P.hitT < 0.5 ? { b: 2.4, r: 0.8 * s, u: 0.2, f: 40, k: 9, x: 7 } : null; if (P.batted || P.dead && P.dead !== 'foul' || P.d3 || !throwing(P) && P.phase === 'live' && P.ball.mode === 'live') return Fielder.out(g);
    if (pick && P.phase === 'set') return null; if (g.backs.pitch) return moundCam(P);
    return P.phase === 'set' || !throwing(P) && P.t - P.contactT > 0.9 ? null : { at: [...uv(18.9, 0), 1.75], b: 3.0, r: 1.0 * s, u: 0.3, f: P.phase === 'windup' ? 34 : 17, l: [...uv(0, 0), 0.95], k: 6, x: 6, s: 6 };
  },
  guides(g, M) {
    const P = g.play; if (!throwing(P)) { for (const k of ['aim', 'meet', 'mit']) M.ring(k, null); M.zone(null); return P.dead ? null : Fielder.guides(g, M); } if (P.phase === 'set') this.mitt(g); const s = P.phase === 'set' ? g.spot : g.aimTo; M.zone(P.phase === 'flight' ? null : ZONE, 0.75); if (!s) return; const fl = P.phase === 'flight', k = g.sign?.to;
    M.ring('mit', !fl && k && g.level < 2 ? [0.3, k[0], k[1]] : null, 0.075, '#7fd4ff', 0.75); M.ring('aim', fl ? null : [0.3, s[0], s[1]], 0.085, '#ff8b2c', 1); const l = P.phase === 'windup' ? (P.relT - EARLY - P.t) / 0.95 : 1; M.ring('meet', P.phase === 'windup' && g.level && g.relE === null ? [0.3, s[0], s[1]] : null, 0.085, l < -0.02 ? '#ff5a4d' : '#ffffff', 0.95, clamp(l * 2.6, 0, 2.6));
  },
  show(P, g) { const tr = P.pitchTr, L = []; if (!tr || P.batted && P.dead !== 'foul') return; const S = P.truth?.zone, T = P.contactT - P.pitchT0; for (let i = 0; i <= 30; i++) { const q = sampleAt(tr, T * (0.12 + 0.88 * (i / 30))); L.push([q.x, q.y, q.h]); } g.marks.zone(ZONE, 0.95); g.marks.trail(L, '#ffffff', S ? '#ff8b2c' : '#4fc3ff'); },
  tv: Batter.tv,
  hello: (g) => (g.sit.free ? `포수가 ${g.sign.say}에 미트를 댔어요` : g.sign ? `포수 사인: ${g.sign.say} ${pitchName(g.sign.type)}` : g.sit.goal),
  cue(g) { const P = g.play; if (P.phase === 'set') { const r = eyeing(g) ? P.runner(g.sit.pickR || 'R1') : null, out = r?.far && r.s - r.k * BAG[1][0] > 4.3; if (out && g.level < 2) return '주자가 지금 멀리 나왔어요!'; return g.peek ? '주자가 멀리 나오면 1루로 던져요' : g.sit.eye && g.sit.steal && g.level < 2 ? '1루 주자가 뛰려는 것 같아요. 1루를 한번 봐요' : this.hello(g); } if (throwing(P)) return null; if (P.dead || P.phase !== 'live') return ''; const j = P.F[1].job?.k; return j === 'ball' || j === 'base' || P.holder === P.F[1] ? Fielder.cue(g) : ''; },
  event(g, e) { if (g.M) g.chase(e); if (e.k === 'hit') { g.in.mode = 'move'; g.hud.pad.show('pick'); g.hud.buttons(Fielder.buttons(g)); } Fielder.event(g, e); },
};
