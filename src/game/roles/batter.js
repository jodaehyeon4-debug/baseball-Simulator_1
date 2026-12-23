// 내가 타자: 투수가 던진 공을 보고 휘두르거나 참는다. 방망이에 맞히고 나면 그대로 주자가 되어 달린다.
import { uv, ZONE } from '../../sim/base.js';
import { clamp } from '../../sim/body.js';
import { sampleAt } from '../../play/physics.js';
import { Runner, boxCam } from './runner.js';
import { THINK, SLOW } from './think.js';
import { jo } from '../why.js';

const S2 = Math.SQRT1_2;
export const WIN = 1.6;                                                           // 공을 맞힐 창: 홈플레이트 꼭짓점에서 투수 쪽으로 1.6m 앞(타자 눈에 잘 보이는 자리)
export const SWING = [{ W: 0.085, R: 0.42, slow: 0.42, luck: 3 }, { W: 0.06, R: 0.30, slow: 0.6, luck: 2 }, { W: 0.045, R: 0.21, slow: 0.85, luck: 1 }];   // 난이도: 때의 폭(초), 자리의 폭(m), 공이 올 때의 느림, 잘 맞힌 공이 고를 수 있는 갈래
// 공이 창을 지나는 때와 자리 [가로, 높이]
export function atWindow(P, u = WIN) {
  if (P.winTr === P.pitchTr && P.win) return P.win; const tr = P.pitchTr; if (!tr) return null; let a = 0.05, b = Math.min(tr.end.t, 2); const f = (s) => { const q = sampleAt(tr, s); return (q.x + q.y) * S2 - u; }; for (let i = 0; i < 26; i++) { const m = (a + b) / 2; if (f(m) > 0) a = m; else b = m; }
  const q = sampleAt(tr, b); P.winTr = tr; return (P.win = { t: P.pitchT0 + b, v: (q.x - q.y) * S2, h: q.h });
}
const batting = (P) => !P.batted && !P.d3 && !P.awarded, driving = (P) => P.o.derby && P.batted;
// 도루 사인을 낼 수 있나: 뛸 수 있는 주자가 있고(sit.canRun, 나 홀로 경기), 이번 공에 이미 뛰기로 한 것이 아닐 때
const signing = (g) => g.sit.canRun && batting(g.play) && !g.play.kind && (g.play.phase === 'set' || !g.sit.pitch?.steal), signed = (g) => (g.play.phase === 'set' ? !!g.sit.pitch.steal : !!g.send);
// 타격 연습에서 멀리 뜬 공: 스윙을 다 보여 준 다음 카메라가 공을 뒤쫓아 담장까지 날아가고, 공이 관중석에 닿으면 그 자리에 멈춰 지켜봄. 땅볼과 파울은 타석에서 그대로 바라봄
function chase(P, g, o) {
  o = { ...o, q: 0.72 };                                                                 // 당겨 친 공을 볼 때도 내가 화면 끝에 잘리지 않게 카메라가 함께 돎
  const h = P.h, up = h.speed * Math.sin(h.angle * Math.PI / 180); if (up < 9 || h.angle > 52 || Math.abs(h.spray - 45) > 50) return { ...o, f: 50 };
  const L = P.ball.tr.past?.hits[0], b = L && P.t - P.ball.t0 > L.t ? [L.x, L.y, L.h] : g.S.cast.ballP, x = clamp((P.t - P.hitT - 0.62) / 1.15, 0, 1), e = x * x * (3 - 2 * x), D = Math.hypot(b[0], b[1]) || 1, k = Math.max(0, D - 12) / D, t = [b[0] * k, b[1] * k, Math.max(2.4 + b[2] * 0.92, L ? (L.k === 'ground' ? 14 : L.h + 2.6) : 0)], w = clamp(x * 3, 0, 1);
  return x ? { ...o, at: o.at.map((v, i) => v + (t[i] - v) * e), b: o.b * (1 - e), r: o.r * (1 + 0.5 * w), u: o.u * (1 - w), tall: { ...o.tall, b: o.tall.b * (1 - e), u: o.tall.u * (1 - w) }, f: 50, q: undefined, m: 0.9 } : o;
}

export const Batter = {
  // 앞 공이 날아오는 동안 낸 도루 사인은 이번 공에 이루어짐
  start(g) { const T = g.sit.canRun; if (T && g.send) this.steal(g, T.k); g.send = false; },
  steal(g, k) { g.sit.pitch.steal = [k]; },
  sent: (T, next) => `${next ? '다음' : '이번'} 공에 ${T.k}루 주자 ${jo(T.name, '이/가')} 뛰어요. ${T.run}`,
  aim: true, pad: 'view', padWhen: (g) => !batting(g.play),
  buttons(g) {
    const s = g.sit, P = g.play, W = { a: 'swing', t: '휘두르기', k: 'Space', c: 'hot' }; if (s.third) return g.asking ? [{ a: 'stay', t: '서 있기', k: 'S', c: 'big' }, { a: 'go', t: '1루로 뛰기', k: 'W', c: 'big hot' }].map((b) => ({ ...b, big: true })) : P.kind && !P.d3 ? null : P.d3 && g.dec === 'go' ? Runner.buttons(g) : null;
    return driving(P) || P.awarded ? null : !batting(P) ? (P.d3 ? [{ a: 'go', t: '1루로 뛰기', k: 'W', c: 'hot' }] : Runner.buttons(g)) : P.o.derby ? [W] : s.bunt ? [{ ...W, c: 'dim' }, { a: 'bunt', t: P.sq ? '방망이 빼기' : '번트', k: 'B', c: 'hot' }] : [...(signing(g) ? [{ a: 'steal', t: signed(g) ? '도루 취소' : '도루', k: 'R', c: signed(g) ? 'sent' : 'dim' }] : []), { a: 'bunt', t: P.sq ? '방망이 빼기' : '번트', k: 'B', c: 'dim' }, W];
  },
  key(g, c) { if (g.sit.third && g.asking) return c === 'KeyW' || c === 'ArrowUp' || c === 'Space' ? ['go'] : c === 'KeyS' || c === 'ArrowDown' ? ['stay'] : undefined; if (!batting(g.play)) return Runner.key(g, c); if (c === 'Space' || c === 'Enter') return ['swing']; if (c === 'KeyB') return ['bunt']; if (c === 'KeyR' && signing(g)) return ['steal']; },
  act(g, a) {
    const P = g.play; if (g.sit.third) { if (g.asking && (a === 'go' || a === 'stay')) { g.dec = a; g.decT = P.t; g.asking = null; g.hud.buttons(null); if (a === 'go') { if (P.d3) P.input.run = 'go'; } g.snd?.play('tick'); } return; } if (!batting(P)) return Runner.act(g, a); if (a === 'bunt') { if (P.o.derby) return; P.sqR = SWING[g.level].R; P.square(!P.sq); g.hud.buttons(this.buttons(g)); return; }
    if (a === 'steal') { if (!signing(g)) return; const T = g.sit.canRun, set = P.phase === 'set'; if (!set) g.send = !g.send; else if (g.sit.pitch.steal) delete g.sit.pitch.steal; else this.steal(g, T.k); g.hud.buttons(this.buttons(g)); g.hud.prompt(signed(g) ? this.sent(T, !set) : g.sit.goal, g.sit.tag); g.snd?.play('tick'); return; }
    if (a !== 'swing') return;
    const S = SWING[g.level], w = atWindow(P), lead = w ? P.contactT - w.t : 0.05; if (P.sq) return; const wide = g.sit.wide || 1, c = P.swing({ W: S.W * wide, R: S.R * wide, aim: this.aimAt(g), lead, power: g.sit.power || 0, lift: g.sit.lift || 0, luck: g.sit.luck ?? S.luck }); if (c) { g.swing = c; g.snd?.play('whoosh'); }
  },
  // 창 위에 겨눈 곳을 홈플레이트 위 자리로 옮김. 쉬움은 저절로 맞춰 줌
  aimAt(g) { const P = g.play, w = atWindow(P), c = g.cur; if (g.level === 0 || !w || !c) return null; return [P.p.to[0] + (c[0] - w.v), P.p.to[1] + (c[1] - w.h)]; },
  pointer(g, kind, c) { if (g.play.swung && !g.play.sq) return; g.cur = [clamp(c[0], -0.75, 0.75), clamp(c[1], 0.1, 1.75)]; if (kind === 'down' && batting(g.play)) this.act(g, 'swing'); },
  aimU: WIN, facing: () => (Math.PI * 3) / 4 + 0.06,                              // 시작 화면에서 투수 쪽을 봄
  pace(g, dt) {
    const P = g.play; if (g.sit.third) { if (P.kind === 'strike' && !g.asks_.d3 && P.t > P.contactT + 0.42) { g.asks_.d3 = true; g.asking = { k: 'd3' }; g.think = 0; g.hud.buttons(this.buttons(g)); } if (g.asking) { const L = THINK[g.level]; if (g.think >= L) { g.asking = null; g.dec = 'stay'; g.hud.buttons(null); return 1; } return g.ask(g.sit.ask, L, dt, SLOW.third[g.level]); } return P.phase === 'flight' ? 0.8 : 1; }
    if (driving(P)) return P.t - P.hitT < 0.12 ? 0.3 : 1; if (!batting(P)) return Runner.pace(g, dt); if (P.sq) P.sqAim = this.aimAt(g); if (P.phase !== 'flight') return 1; if (P.swung && P.contact?.kind !== 'miss' && P.t > P.contactT - 0.02) return 0.25; const s = SWING[g.level].slow; return P.crossed ? 1 : s;
  },
  look(g) {
    const P = g.play; if (g.sit.third && P.kind && g.dec !== 'go') { const b = g.S.cast.ballP; return P.t < P.contactT + 0.06 ? [...uv(2, 0.6), 0.4] : [b[0], b[1], Math.max(0.1, b[2])]; } if (driving(P)) return g.S.cast.ballP; if (!batting(P)) return P.awarded || P.d3 && !P.runner('B')?.go1 ? (P.awarded ? null : g.S.cast.ballP) : Runner.look(g); const L = P.batter.b.left ? -1 : 1; return P.crossed ? [...uv(7, 0.9 * L), 0.5] : P.sq ? [...uv(3.6, 0.8 * L), 0.42] : [...uv(5.4, 1.12 * L), 0.42];
  },
  fov(g) { const P = g.play; if (g.sit.third && P.kind && g.dec !== 'go') return 66; if (driving(P)) { const b = g.S.cast.ballP, d = Math.hypot(b[0], b[1]); return P.t - P.hitT < 0.25 ? 56 : clamp(56 - (d - 12) * 0.42, 17, 56); } return batting(P) ? (P.sq ? 56 : 48) : P.t - P.hitT < 0.35 ? 60 : Runner.fov(g); },
  // 타석 뒤의 붙박이 카메라: 내 자세와 스윙, 공이 오는 길이 함께 보임. '내 눈'으로 바꾸면 휘두르는 순간에만 뒤로 빠짐
  camKey: (g) => (batting(g.play) || driving(g.play) ? 'bat' : 'run'),
  out(g) {
    const P = g.play; if (g.sit.third) return g.dec === 'go' && P.d3 ? Runner.out(g) : g.backs.bat && !(P.kind && P.t > P.contactT + 0.36) ? boxCam(P) : (P.kind && !g.asks_.turn && (g.asks_.turn = 1, g.over_.reset()), null); const near = P.batted ? P.t - P.hitT < 0.75 : P.swung && P.t - (P.contactT ?? P.t) < 1.0, fly = driving(P) ? Math.max(34, Math.min(50, this.fov(g))) : 50;
    const slow = P.awarded && Math.abs(P.runner('B')?.v || 0) < 0.4; if (g.backs.bat && !(P.d3 || P.awarded && !slow) || driving(P) || P.batted && !P.bunt && near) { if (!P.batted) return boxCam(P); return driving(P) ? chase(P, g, boxCam(P, fly)) : near ? boxCam(P, fly) : Runner.out(g); }
    return !P.batted && batting(P) && P.swung && !P.sq && near ? { ...boxCam(P), k: 17 } : batting(P) ? null : Runner.out(g);
  },
  rate(g) { const P = g.play; if (driving(P)) return 11; return batting(P) ? (P.crossed ? 3 : 7) : P.t - P.hitT < 0.5 ? 13 : Runner.rate(g); },
  guides(g, M) {
    const P = g.play; if (g.sit.third || !batting(P)) { M.zone(null); M.ring('aim', null); M.ring('meet', null); return g.sit.third || driving(P) ? null : Runner.guides(g, M); }
    const pre = !P.crossed, w = P.phase === 'flight' ? atWindow(P) : null, B = P.sq, L = P.batter.b.left ? -1 : 1, o = g.winO ||= [-0.05, 0.13]; if (w && pre) { const k = 0.14; o[0] += (w.v - P.p.to[0] - o[0]) * k; o[1] += (w.h - P.p.to[1] - o[1]) * k; } else if (P.phase === 'set') { o[0] = -0.05; o[1] = 0.13; } // 창은 '이 길로 오면 스트라이크'인 자리에 놓임: 공이 휘는 만큼 살짝 옮겨 감
    if (g.level < 2 && pre) M.zone({ bottom: ZONE.bottom + o[1], top: ZONE.top + o[1] }, 0.5, '#ffffff', WIN, o[0]); else M.zone(null);
    if (pre && g.level > 0 && g.cur) M.ring('aim', [WIN, g.cur[0], g.cur[1]], SWING[g.level].R * 0.42 * (g.sit.wide || 1), B ? '#7fd4ff' : '#ff8b2c', 0.95); else M.ring('aim', null);
    if (w && pre && !P.swung && g.level < 2) { const l = (w.t - P.t) / 0.4; if (l > -0.1 && (g.level === 0 || l < 0.55)) M.ring('meet', [WIN, w.v, w.h], g.level ? 0.06 : 0.085, '#ffffff', g.level ? 0.6 : 1, clamp(l * 2.4, 0, 1)); else M.ring('meet', null); } else M.ring('meet', null);
  },
  // 공 하나가 끝나면 중계 화면처럼 외야 가운데 카메라로 스트라이크 존과 공이 지나온 길을 보여 줌
  tv: { p: [...uv(118, -9.5), 8.5], l: [...uv(1.2, 0.05), 1.27], f: 2.08 },
  show(P, g) { const tr = P.pitchTr, L = []; if (!tr) return; const S = P.truth?.zone, T = P.contactT - P.pitchT0; for (let i = 0; i <= 26; i++) { const q = sampleAt(tr, T * (0.5 + 0.5 * (i / 26))); L.push([q.x, q.y, q.h]); } g.marks.zone(ZONE, 0.95); g.marks.trail(L, '#ffffff', S ? '#ff8b2c' : '#4fc3ff'); },
  hello(g) { return g.sit.pitch?.steal && g.sit.canRun ? this.sent(g.sit.canRun) : g.sit.goal; },
  cue(g) { const P = g.play; if (g.sit.third) return g.dec === 'go' && P.d3 ? '1루까지 달려요!' : null; if (driving(P)) return ''; if (P.sq && batting(P)) return '번트 자세예요. 방망이를 공이 오는 길에 대요'; if (P.d3 && !P.runner('B')?.go1) return '포수가 공을 놓쳤어요. 지금 1루로 뛰어요!'; if (P.awarded) return P.hbp ? '몸에 맞았어요. 1루로 걸어가요' : '볼넷! 1루로 걸어가요'; if (!batting(P)) return Runner.cue(g); return null; },
  event(g, e) { if (g.sit.third) return; if (g.sit.canRun) { if (e.k === 'pitch') g.hud.buttons(this.buttons(g)); else if ((e.k === 'strike' || e.k === 'ball') && !e.d3 && !e.walk && g.play.R.some((r) => r.steal && !r.out)) { g.hud.buttons(null); g.watch(); } } if (g.play.awarded && g.awd !== g.play) { g.awd = g.play; g.hud.buttons(null); } if (e.k === 'hit' && g.play.o.derby) { g.hud.buttons(null); return; } if (e.k === 'swing' && e.user) { if (e.kind !== 'miss') g.eye.shake = 0.5; } if (e.k === 'hit' || e.k === 'strike' && g.play.d3) { g.in.mode = 'move'; g.hud.buttons(this.buttons(g)); g.hud.pad.show('view'); } },
};
