// 내가 주자: 타구를 보고 뛸지, 기다릴지, 돌아갈지 정한다. 정할 때가 오면 시간이 느려진다.
import { B, BAG, BASE_KO, uv } from '../../sim/base.js';
import { clamp, dist } from '../../sim/body.js';
import { THINK } from './think.js';
import { jo } from '../why.js';

const MOUND = uv(18.2, 0);
const to = (g) => +g.sit.user.R[1] + 1;                                            // 도루할 때 노리는 베이스
const next = (r) => clamp(Math.floor((r.s + 0.45) / B) + 1, 1, 4);
export const Runner = {
  pad: 'view',
  // 내가 노릴 다음 베이스. 타자 주자는 1루를 밟기 전에도 2루를 노릴 수 있음
  goal(g) { const r = g.play.runner(g.sit.user.R); return !r ? 2 : r.id === 'B' && r.touched < 1 ? 2 : next(r); },
  buttons: (g) => (g.sit.steal ? [{ a: 'back', t: '돌아가기', k: 'S', c: 'hot' }, { a: 'go', t: `${BASE_KO[to(g)]}로 뛰기`, k: 'W', c: 'hot' }] : g.sit.user.R === 'B' ? [{ a: 'go', t: `${BASE_KO[Runner.goal(g)]}까지`, k: 'W', c: 'hot' }] : [{ a: 'back', t: '돌아가기', k: 'S' }, { a: 'stop', t: '멈추기', k: 'X', c: 'dim' }, { a: 'go', t: '뛰기', k: 'W', c: 'hot' }]),
  // 더 뛸 수 없을 때는 단추를 감춤
  lit(g) { const P = g.play, r = P.runner(g.sit.user.R), on = P.onBase(r), H = P.ball.mode === 'held' && P.holder?.no < 7, no = !r || r.out || r.done || P.dead || P.endAt; if (g.sit.steal) return { go: no || r.touched > r.k ? null : 'hot', back: no || r.touched > r.k ? null : 'hot' }; if (r?.id !== 'B') return { go: no || on && H && P.t - P.ball.t > 0.6 ? null : 'hot', back: no || on && Math.abs(r.v) < 0.5 ? null : 'dim', stop: no || Math.abs(r.v) < 0.5 ? null : 'dim' }; const k = this.goal(g); if (g.goK !== k) { g.goK = k; g.hud.buttons(this.buttons(g)); } return { go: no || k > 3 || P.primary < 7 && !P.o.wild || on && H ? null : 'hot' }; },
  key(g, c) { if (c === 'KeyW' || c === 'ArrowUp' || c === 'Space') return ['go']; if (c === 'KeyS' || c === 'ArrowDown') return ['back']; if (c === 'KeyX') return ['stop']; if (c === 'KeyF') return ['slide']; },
  act(g, a) {
    const P = g.play, I = P.input; if (a === 'slide') { I.slide = true; return; } if (!['go', 'back', 'stop'].includes(a)) return; if (P.phase === 'set' && a === 'go' && !g.sit.steal) return; if (g.sit.steal && (P.runner(g.sit.user.R).steal && a === 'go' || P.phase === 'set' && a === 'back')) return; I.run = a; g.snd?.play('tick'); (g.decs ||= []).push({ a, t: P.t, q: g.asking }); g.answered = g.asking; g.asking = null; g.dec = a; if (g.sit.steal && P.phase !== 'live' && a === 'go') P.userSteal?.();
  },
  // 물어볼 때: 맞은 직후, 뜬공이 잡힌 순간, 베이스 앞에서 더 갈지
  moment(g) {
    const P = g.play, r = P.runner(g.sit.user.R); if (!r || r.out || r.done || r.sl) return null; if (g.sit.steal) return !g.asks_.move && !r.steal && P.moveT !== undefined && P.t - P.moveT > 0.13 ? { k: 'move', q: g.sit.ask, slow: [0.05, 0.085, 0.1][g.level] } : null; if (P.hitT === null) return null; const s = r.s, on = P.onBase(r), out = P.primary > 6;
    if (r.id !== 'B' && P.t - P.hitT > 0.10 && !g.asks_.hit) return { k: 'hit', q: g.sit.ask || '어떻게 할까요?' };
    if (r.id !== 'B' && P.flyCaught && !g.asks_.caught) { if (r.retouched && on) return { k: 'caught', q: '공이 잡혔어요! 지금 뛸까요?' }; if (!r.retouched && r.aim > r.k * B + 1) return { k: 'caught', q: '공이 잡혔어요! 어떻게 할까요?' }; if (!r.retouched) return null; }
    if (P.batted && !P.flyCaught && P.landed && out && r.v > 4) { const k = next(r), d = k * B - s; if (k < 4 && k > r.k && d < 8.5 && d > 2 && r.aim < (k + 1) * B - 1 && !g.asks_['x' + k] && !(r.id === 'B' && k > 1)) return { k: 'x' + k, q: `${BASE_KO[k + 1]}까지 더 뛸까요?`, half: true }; }
    return null;
  },
  pace(g, dt) {
    g.asks_ ||= {}; const lim = THINK[g.level]; if (!g.asking) { const m = this.moment(g); if (m) { g.asks_[m.k] = true; g.asking = m; g.think = 0; } } const m = g.asking; if (!m) return 1; const L = m.half ? lim * 0.6 : lim; if (g.think >= L) { g.asking = null; return 1; } return g.ask(m.q, L, dt, m.slow || 0.13);
  },
  look(g) {
    const P = g.play, b = g.body, ball = g.S.cast.ballP || P.ballAt(), u = g.sit.user; if (g.sit.steal) { const r = P.runner(u.R); if (r.steal && !g.asking) { const t = BAG[to(g)], d = dist(t, b.p); return d > 1.5 ? [t[0], t[1], d > 9 ? 1.1 : 0.4] : ball; } if (P.phase !== 'live' || g.asking) return [MOUND[0], MOUND[1], 1.15]; } if (P.phase !== 'live') return [MOUND[0], MOUND[1], 1.5]; const r = P.runner(u.R); if (g.asking || Math.abs(r.v) < 2.5 || P.t - P.hitT < 0.7) return ball; const k = clamp(Math.round(r.aim / B - (r.through ? 0.2 : 0)), 1, 4), t = BAG[k], d = dist(t, b.p); return d < 1.5 ? (r.through ? [t[0] + 12, t[1] - 1, 0.8] : ball) : [t[0], t[1], d > 9 ? 1.1 : 0.4];
  },
  fov(g) { const P = g.play, r = P.runner(g.sit.user.R); if (g.sit.steal && Math.abs(r.v) < 3 && !(P.phase === 'live' && !g.asking)) return 34; return P.phase !== 'live' ? 56 : g.asking ? 60 : Math.abs(r?.v || 0) > 4 ? 68 : 62; },
  rate(g) { return g.asking ? 7 : 10; },
  guides(g, M) { const P = g.play, r = P.runner(g.sit.user.R); if (P.phase !== 'live' || !r || r.out || r.done || g.level > 1) return; const k = clamp(Math.round(r.aim / B - (r.through ? 0.2 : 0)), 1, 4); if (Math.abs(r.aim - r.s) > 1) M.beam(1, BAG[k]); },
  cue(g) { const P = g.play, r = P.runner(g.sit.user.R); if (!r || r.out || r.done) return ''; if (g.sit.steal && P.moveT === undefined) return r.steal ? '너무 일찍 뛰었어요!' : null; if (g.sit.steal && r.steal) return r.touched > r.k ? '' : `${jo(BASE_KO[to(g)], '으로/로')} 달려요!`; if (P.dead || P.endAt) return ''; if (P.mustRetouch(r) && r.aim > r.k * B + 1) return `뜬공이 잡혔어요. ${jo(BASE_KO[r.k], '으로/로')} 돌아가야 해요`; if (P.mustRetouch(r)) return `${jo(BASE_KO[r.k], '으로/로')} 돌아가는 중이에요`; const k = clamp(Math.round(r.aim / B - (r.through ? 0.2 : 0)), 1, 4), d = r.aim - r.s; return Math.abs(d) < 0.8 ? (P.onBase(r) ? '베이스를 밟고 있어요. 공을 잘 봐요' : '공을 보며 기다려요') : d > 0 ? (d < 4 && Math.abs(r.aim - k * B) > 0.6 && P.onBase(r) !== null ? '몇 걸음 나와서 공을 봐요' : `${jo(BASE_KO[k], '으로/로')} 달려요`) : `${jo(BASE_KO[Math.max(1, Math.round(r.aim / B))], '으로/로')} 돌아가요`; },
};
