// 내가 투수: 던질 공을 고르고, 존을 겨누고, 손을 놓는 때를 맞춘다. 던지고 나면 다섯 번째 내야수가 되어 수비한다.
import { uv, ZONE, S2 } from '../../sim/base.js';
import { MOVE, clamp } from '../../sim/body.js';
import { PITCHES } from '../../play/pitches.js';
import { aiSwing } from '../../sim/aibat.js';
import { Fielder } from './fielder.js';
import { sampleAt } from '../../play/physics.js';

const NAME_ = { four: '직구', two: '투심', cutter: '커터', slider: '슬라이더', sweeper: '스위퍼', curve: '커브', kcurve: '너클커브', slurve: '슬러브', change: '체인지업', split: '스플리터', fork: '포크볼', palm: '팜볼', screw: '스크루볼', knuckle: '너클볼', eephus: '느린 공' };
const TIME = [0.5, 0.17, 0.11];                                                  // 손을 놓는 때의 폭(초): 이만큼 어긋나면 크게 빗나감
const throwing = (P) => ['set', 'windup', 'flight'].includes(P.phase) && !P.batted && !P.dead;
export const pitchName = (t) => NAME_[t] || PITCHES[t]?.name || t;

export const Pitcher = {
  aim: true, aimU: 0.30, pad: 'pick', padWhen: (g) => !throwing(g.play), facing: () => -Math.PI / 4, up: () => 1.2,
  arms: (g) => g.sit.arms || ['four', 'slider', 'curve', 'change'],
  buttons(g) { const P = g.play; if (!throwing(P)) return Fielder.buttons(g); if (P.phase !== 'set') return null; const L = this.arms(g).map((v, i) => ({ a: 'type', v, t: pitchName(v), k: String(i + 1), c: v === g.ptype ? 'hot' : 'dim' })); return g.sit.pick ? [...L.slice(0, 2), { a: 'pick', v: 1, t: '1루로 견제', k: 'Q' }, { a: 'fake', v: 1, t: '던지는 척', k: 'E' }] : L; },
  key(g, c) {
    if (!throwing(g.play)) return Fielder.key(g, c); const n = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3 }[c], A = this.arms(g); if (n !== undefined && A[n]) return ['type', A[n]]; if (c === 'Space' || c === 'Enter') return ['down']; if (g.sit.pick && c === 'KeyQ') return ['pick', 1]; if (g.sit.pick && c === 'KeyE') return ['fake', 1];
  },
  keyUp(g, c) { if (c === 'Space' || c === 'Enter') this.act(g, 'up'); },
  start(g) { g.ptype = this.arms(g).includes(g.ptype) ? g.ptype : this.arms(g)[0]; g.spot ||= [0, 0.62]; g.relE = null; g.held = false; },
  act(g, a, v) {
    const P = g.play; if (!throwing(P)) return Fielder.act(g, a, v); if (a === 'type' && P.phase === 'set') { g.ptype = v; g.hud.buttons(this.buttons(g)); g.snd?.play('tick'); return; }
    if ((a === 'pick' || a === 'fake') && P.phase === 'set') { g.mode = 'live'; g.pitched = true; P.pickoff(v, { fake: a === 'fake' }); g.hud.buttons(null); return; }
    if (a === 'down' && P.phase === 'set' && g.wait <= 0) return this.throw_(g); if (a === 'up' && P.phase === 'windup' && g.held && g.level > 0) { g.held = false; this.let(g); }
  },
  pointer(g, kind, c) { const P = g.play; if (P.phase === 'set') g.spot = [clamp(c[0], -0.62, 0.62), clamp(c[1], 0.12, 1.5)]; if (kind === 'down') this.act(g, 'down'); if (kind === 'up') this.act(g, 'up'); },
  throw_(g) {
    const P = g.play, s = g.sit, form = s.form || 'Pitch_A'; g.mode = 'live'; g.pitched = true; g.held = true; g.aimTo = [...g.spot]; P.pitch({ ...s.pitch, type: g.ptype, to: [...g.spot], form, steal: s.steal, jump: s.jump }); g.hud.buttons(null); g.hud.prompt(g.level ? '고리가 겹칠 때 손을 떼요' : '던지는 중이에요', s.tag);
    P.onRelease = () => { // 손을 놓는 때가 어긋난 만큼 빗나감: 빠르면 높게, 늦으면 낮게
      const T = TIME[g.level], e = g.level === 0 ? 0 : g.relE ?? 1.15, r = P.r, sc = [0.02, 0.035, 0.05][g.level], k = clamp(e, -1.4, 1.4), hard = PITCHES[g.ptype].kmh > 138 ? 1 : 1.25, to = [g.aimTo[0] + (r() - 0.5) * 2 * sc * hard + k * -0.05, Math.max(0.03, g.aimTo[1] + (r() - 0.5) * 2 * sc * hard - Math.sign(k) * k * k * 0.34)]; P.aimPitch(to); g.relK = Math.abs(k) < 0.3 ? 'good' : k < 0 ? 'early' : 'late';
      const seen = (g.seen ||= []), sw = s.bat === 'take' ? null : s.swing || aiSwing(P, { seen, skill: s.skill ?? [0.25, 0.5, 0.75][g.level] }); if (sw) P.p.swing = { ...sw }; else P.p.swing = undefined; seen.push({ type: g.ptype, kmh: P.pt.kmh, to });
    };
  },
  let(g) { const P = g.play, e = (P.t - P.relT) / TIME[g.level]; g.relE = e; if (e < -5.2 && g.level > 0 && P.state.bases.some(Boolean)) { P.balk('start'); } g.hud.prompt(Math.abs(e) < 0.3 ? '좋아요!' : e < 0 ? '조금 일찍 놓았어요' : '조금 늦게 놓았어요', g.sit.tag); },
  pace(g, dt) { const P = g.play; if (!throwing(P)) { P.input.assist = g.level < 2 ? 0 : 1; return Fielder.pace(g, dt); } if (P.phase === 'windup' && g.held && P.t > P.relT + 0.02 && g.level) { g.held = false; } if (P.phase === 'windup') return g.level ? [1, 0.62, 0.85][g.level] : 1; return P.phase === 'flight' ? 0.8 : 1; },
  look(g) { const P = g.play; return throwing(P) ? [...uv(0, 0), P.phase === 'set' ? 0.86 : 0.9] : P.dead ? null : Fielder.look(g); },
  fov(g) { const P = g.play; return P.phase === 'set' ? (g.sit.pick ? 26 : 11.5) : P.phase === 'windup' ? 13 : P.phase === 'flight' ? 17 : P.t - P.hitT < 0.3 ? 40 : Fielder.fov(g); },
  rate(g) { return throwing(g.play) ? 16 : Fielder.rate(g); },
  guides(g, M) {
    const P = g.play; if (!throwing(P)) { M.zone(null); M.ring('aim', null); M.ring('meet', null); return P.dead ? null : Fielder.guides(g, M); } const set = P.phase === 'set', s = set ? g.spot : g.aimTo; if (P.phase !== 'flight') M.zone(ZONE, 0.75); if (!s) return;
    M.ring('aim', P.phase === 'flight' ? null : [0.3, s[0], s[1]], 0.085, '#ff8b2c', 1); const l = P.phase === 'windup' ? (P.relT - P.t) / 1.05 : 1; M.ring('meet', P.phase === 'windup' && g.level ? [0.3, s[0], s[1]] : null, 0.17, '#ffffff', 0.95, clamp(l * 3.2, 0, 3.2));
  },
  show(P, g) { const tr = P.pitchTr, L = []; if (!tr) return; const S = P.truth?.zone, T = P.contactT - P.pitchT0; for (let i = 0; i <= 30; i++) { const q = sampleAt(tr, T * (0.12 + 0.88 * (i / 30))); L.push([q.x, q.y, q.h]); } g.marks.zone(ZONE, 0.95); g.marks.trail(L, '#ffffff', S ? '#ff8b2c' : '#4fc3ff'); },
  tv: null,
  cue(g) { const P = g.play; if (P.phase === 'set') return g.sit.goal; if (throwing(P)) return null; if (P.dead || P.phase !== 'live') return ''; const j = P.F[1].job?.k; return j === 'ball' || j === 'base' || P.holder === P.F[1] ? Fielder.cue(g) : ''; },
  event(g, e) { if (e.k === 'hit' || (e.k === 'pickoff')) { g.in.mode = 'move'; g.hud.pad.show('pick'); } Fielder.event(g, e); },
};
export { MOVE, S2 };
