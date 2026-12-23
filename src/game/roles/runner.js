// 내가 주자: 타구를 보고 뛸지, 기다릴지, 돌아갈지 정한다. 정할 때가 오면 시간이 느려진다.
import { B, BAG, BASE_KO, uv } from '../../sim/base.js';
import { clamp, dist, yawOf } from '../../sim/body.js';
import { THINK, SLOW } from './think.js';
import { jo } from '../why.js';

const MOUND = uv(18.2, 0);
const to = (g) => +g.sit.user.R[1] + 1;                                            // 도루할 때 노리는 베이스
// 달리면서 공과 수비수를 흘끗 살피는 때: 1.5초마다 0.6초쯤
export const glance = (t) => (t % 1.5) < 0.6;
const next = (r) => clamp(Math.floor((r.s + 0.45) / B) + 1, 1, 4);
// 타석 뒤에서 내 타격을 보는 카메라. 맞기 전에는 붙박이로 있다가, 맞으면 포수 반대쪽으로 비켜서며 낮아져 내 몸과 날아가는 공이 한 화면에 들어온다.
export function boxCam(P, fov = 50) {
  const L = P.batter?.b.left ? -1 : 1, s = P.batted ? P.t - P.hitT : -1, l = [...uv(6, 0.42 * L), 0.62], box = { at: [...uv(-0.15, -0.62 * L), 1.62], b: 1.75, r: 0.42 * L, u: 0.16, tall: { b: 2.35, r: 0.62 * L, u: 0.46, f: 48, l: [...uv(6, -0.62 * L), 0.62] }, f: 46, l, k: 8, x: 5, s: 9, see: true }; if (s < 0.04) return box;
  const fly = P.o.derby; const b = fly ? 2.5 : 1.9, r = (fly ? -0.95 : -0.7) * L, u = fly ? -0.7 : -0.35; return { ...box, l: s < 0.16 ? l : undefined, b, r, u, tall: { b: b * 1.25, r: r * 0.5, u: u + 0.1 }, f: fov, s: 5.5, m: 0.32, q: 0.55 };
}
export const Runner = {
  pad: 'view', padWhen: (g) => g.sit.user.R !== 'B' || g.play.batted,
  // 내가 노릴 다음 베이스. 타자 주자는 1루를 밟기 전에도 2루를 노릴 수 있음
  goal(g) { const r = g.play.runner(g.sit.user.R); return !r ? 2 : r.id === 'B' && r.touched < 1 ? 2 : next(r); },
  buttons: (g) => (g.sit.steal ? [{ a: 'back', t: '돌아가기', k: 'S', c: 'hot' }, { a: 'go', t: `${BASE_KO[to(g)]}로 뛰기`, k: 'W', c: 'hot' }] : g.sit.user.R === 'B' ? [...(g.sit.user.bat ? [{ a: 'back', t: '멈추기', k: 'S', c: 'dim' }] : []), { a: 'go', t: `${BASE_KO[Runner.goal(g)]}까지`, k: 'W', c: 'hot' }] : [{ a: 'back', t: '돌아가기', k: 'S' }, { a: 'stop', t: '멈추기', k: 'X', c: 'dim' }, { a: 'go', t: '뛰기', k: 'W', c: 'hot' }]),
  // 더 뛸 수 없을 때는 단추를 감춤
  lit(g) { const P = g.play, r = P.runner(g.sit.user.R), on = P.onBase(r), H = P.ball.mode === 'held' && P.holder?.no < 7, no = !r || r.out || r.done || P.dead || P.endAt; if (g.sit.steal) { const run = r && (r.steal || r.aim > r.k * B + 12); return { go: no || run || r.touched > r.k ? null : 'hot', back: no || r.sl || r.touched > r.k ? null : run ? 'dim' : 'hot' }; } if (r?.id !== 'B') return { go: no || on && H && P.t - P.ball.t > 0.6 ? null : 'hot', back: no || on && Math.abs(r.v) < 0.5 ? null : 'dim', stop: no || Math.abs(r.v) < 0.5 ? null : 'dim' }; const k = this.goal(g); if (g.goK !== k) { g.goK = k; g.hud.buttons(this.buttons(g)); } return { back: no || P.d3 && !r.go1 || r.mine === -1 || !(r.aim > (r.touched + (r.touched ? 0.3 : 1.3)) * B && !r.through) ? null : 'dim', go: no || k > 3 || !(P.primary > 6) && !P.o.wild || on && H ? null : 'hot' }; },
  key(g, c) { if (c === 'KeyW' || c === 'ArrowUp' || c === 'Space') return ['go']; if (c === 'KeyS' || c === 'ArrowDown') return ['back']; if (c === 'KeyX') return ['stop']; if (c === 'KeyF') return ['slide']; },
  act(g, a) {
    const P = g.play, I = P.input; if (a === 'slide') { I.slide = true; return; } if (!['go', 'back', 'stop'].includes(a)) return; if (P.phase === 'set' && a === 'go' && !g.sit.steal) return; if (g.sit.steal && (P.runner(g.sit.user.R).steal && a === 'go' || P.phase === 'set' && a === 'back')) return; I.run = a; g.snd?.play('tick'); (g.decs ||= []).push({ a, t: P.t, q: g.asking }); g.answered = g.asking; g.asking = null; g.dec = a; if (g.sit.steal && P.phase !== 'live' && a === 'go') P.userSteal?.();
  },
  // 물어볼 때: 맞은 직후, 뜬공이 잡힌 순간, 베이스 앞에서 더 갈지. 도루는 시간 안에 옳게 고르면 살 수 있는 빠르기로 느려짐
  moment(g) {
    const P = g.play, r = P.runner(g.sit.user.R); if (!r || r.out || r.done || r.sl) return null; if (g.sit.steal) return !g.asks_.move && !r.steal && P.moveT !== undefined && P.t - P.moveT > 0.15 ? { k: 'move', q: g.sit.ask, slow: SLOW.steal[g.level] } : null; if (P.hitT === null) return null; const s = r.s, on = P.onBase(r), out = P.primary > 6;
    if (r.id !== 'B' && P.t - P.hitT > 0.10 && !g.asks_.hit) return { k: 'hit', q: g.sit.ask || '어떻게 할까요?' };
    if (r.id !== 'B' && P.flyCaught && !g.asks_.caught) { if (r.retouched && on) return { k: 'caught', q: '공이 잡혔어요! 지금 뛸까요?' }; if (!r.retouched && r.aim > r.k * B + 1) return { k: 'caught', q: '공이 잡혔어요! 어떻게 할까요?' }; if (!r.retouched) return null; }
    if (r.id !== 'B' && P.landed && !P.flyCaught && P.fair !== 'foul' && !g.asks_.drop && r.touched === r.k && r.aim < (r.k + 1) * B - 1) { const L = P.log.find((e) => e.k === 'land'); if (L && L.t - P.hitT > 0.9 && P.t - L.t < 1.0) return { k: 'drop', q: '공이 떨어졌어요! 뛸까요?' }; }   // 뜬 공을 보며 기다리다가 공이 떨어졌을 때
    if (P.batted && !P.flyCaught && P.landed && out && r.v > 4) { const k = next(r), d = k * B - s; if (k < 4 && k > r.k && d < 8.5 && d > 2 && r.aim < (k + 1) * B - 1 && !g.asks_['x' + k] && !(r.id === 'B' && k > 1 && !P.selfRun(r)) && (!P.selfRun(r) || P.room(r, k + 1) > P.need(k + 1) - 0.55)) return { k: 'x' + k, q: `${BASE_KO[k + 1]}까지 더 뛸까요?`, half: true }; }
    return null;
  },
  pace(g, dt) {
    const P = g.play; g.asks_ ||= {}; const lim = THINK[g.level]; if (!g.asking) { const m = this.moment(g); if (m) { g.asks_[m.k] = true; g.asking = m; g.think = 0; } } const m = g.asking; if (!m) return 1; const L = m.half ? lim * 0.6 : lim; if (g.think >= L) { g.asking = null; if (g.sit.match && !g.sit.steal) P.user.help = true; return 1; } return g.ask(m.q, L, dt, m.slow || SLOW.run[g.level]);
  },
  look(g) {
    const P = g.play, b = g.body, ball = g.S.cast.ballP || P.ballAt(), u = g.sit.user; if (g.sit.steal) { const r = P.runner(u.R); if (r.steal && !g.asking) { const t = BAG[to(g)], d = dist(t, b.p); return d > 1.5 ? [t[0], t[1], d > 9 ? 1.1 : 0.4] : ball; } if (P.phase !== 'live' || g.asking) return [MOUND[0], MOUND[1], 1.15]; } if (P.phase !== 'live') return [MOUND[0], MOUND[1], 1.5]; const r = P.runner(u.R); if (g.asking || Math.abs(r.v) < 2.5 || P.t - P.hitT < 0.7) return ball; const k = clamp(Math.round(r.aim / B - (r.through ? 0.2 : 0)), 1, 4), t = BAG[k], d = dist(t, b.p); if (d > 7 && P.ball.mode !== 'gone' && glance(P.t)) return ball; return d < 1.5 ? (r.through ? [t[0] + 12, t[1] - 1, 0.8] : ball) : [t[0], t[1], d > 6 ? 1.62 - d * 0.145 : 0.75 - (6 - d) * 0.06];
  },
  event(g, e) { if (e.k === 'hit' && g.sit.user.R === 'B') g.hud.pad.show('view'); },
  fov(g) { const P = g.play, r = P.runner(g.sit.user.R); if (g.sit.steal && g.asking) return 19; if (g.sit.steal && Math.abs(r.v) < 3 && !(P.phase === 'live' && !g.asking)) return 34; return P.phase !== 'live' ? 56 : g.asking ? 60 : Math.abs(r?.v || 0) > 4 ? 72 : 62; },
  rate(g) { return g.asking ? 7 : 10; },
  // 달릴 때는 눈을 조금 뒤로 빼고 고개를 숙여, 앞뒤로 흔드는 내 팔이 화면 아래에 보이게 함
  back(g) { return 0.10 * this.sprint(g); }, sprint(g) { const v = Math.hypot(g.body.vx, g.body.vy); return g.play.phase !== 'live' || g.asking ? 0 : clamp((v - 3) / 3, 0, 1); },
  camKey: () => 'run',
  out(g) { // 미끄러져 들어갈 때와 홈런을 치고 베이스를 돌 때는 내 뒷모습이 보임
    const P = g.play, r = P.runner(g.sit.user.R), n = g.body?.act?.name || ''; if (r?.sl || /^(Slide|Rise)/.test(n)) { const h = /^(SlideUp|RiseHead)$/.test(n) ? clamp((g.body.act.t - 0.2) / 0.65, 0, 1) : 0, e = h * h * (3 - 2 * h), k = clamp(Math.round((r.sl?.s1 ?? r.s) / B), 1, 4), t = BAG[k], f = BAG[k - 1] || BAG[4], w = r.sl?.head || n === 'SlideHead' ? BAG[k + 1] || BAG[1] : f; return { b: 2.6 + 0.7 * e, r: 1.8, u: 0.02 + 0.22 * e, f: 52, k: 12, x: 3.5, y: yawOf(t[0] - w[0], t[1] - w[1]), l: [t[0], t[1], 0.4 + 0.72 * e] }; } if (P.dead === 'home_run' && r && !r.done) return { b: 3.3, r: 0.95, u: 0.3, f: 50, k: 2.5 };          // 미끄러진 뒤 일어나면 카메라도 따라 올라가 얼굴까지 담음
    if (g.sit.user.R === 'B' && (!P.batted && !P.d3 && !P.awarded && (!P.crossed || !P.kind) || P.batted && !P.bunt && P.t - P.hitT < 0.75)) return boxCam(P);
    return g.backs.run ? { b: 3.1, r: 0.8, u: 0.45, f: g.sit.steal && P.phase !== 'live' ? 34 : P.phase === 'live' ? 58 : 46, k: 6 } : null;
  },
  guides(g, M) { const P = g.play, r = P.runner(g.sit.user.R); if (P.phase !== 'live' || !r || r.out || r.done || g.level > 1) return; const k = clamp(Math.round(r.aim / B - (r.through ? 0.2 : 0)), 1, 4); if (Math.abs(r.aim - r.s) > 1) M.beam(1, BAG[k]); },
  cue(g) { const P = g.play, r = P.runner(g.sit.user.R); if (!r || r.out || r.done) return ''; if (g.sit.steal && P.moveT === undefined) return r.steal ? '너무 일찍 뛰었어요!' : null; if (g.sit.steal && r.steal) return r.touched > r.k ? '' : `${jo(BASE_KO[to(g)], '으로/로')} 달려요!`; if (P.dead || P.endAt) return ''; const oc = P.log.findLast((e) => e.k === 'occupied' && e.who === r.id); if (oc && P.t - oc.t < 2.2) return `${BASE_KO[oc.base]}에 앞 주자가 있어요. 되돌아가요`; if (P.mustRetouch(r) && r.aim > r.k * B + 1) return `뜬공이 잡혔어요. ${jo(BASE_KO[r.k], '으로/로')} 돌아가야 해요`; if (P.mustRetouch(r)) return `${jo(BASE_KO[r.k], '으로/로')} 돌아가는 중이에요`; const k = clamp(Math.round(r.aim / B - (r.through ? 0.2 : 0)), 1, 4), d = r.aim - r.s; return Math.abs(d) < 0.8 ? (P.onBase(r) ? '베이스를 밟고 있어요. 공을 잘 봐요' : '공을 보며 기다려요') : d > 0 ? (k <= r.touched || d < 4 && Math.abs(r.aim - k * B) > 0.6 && P.onBase(r) !== null ? '몇 걸음 나와서 공을 봐요' : `${jo(BASE_KO[k], '으로/로')} 달려요`) : `${jo(BASE_KO[Math.max(1, Math.round(r.aim / B))], '으로/로')} 돌아가요`; },
};
