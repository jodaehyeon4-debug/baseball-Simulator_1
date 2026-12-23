// 주자의 머리: 공이 베이스에 언제 닿을지 어림하고, 다음 베이스까지 뛸지, 돌아갈지, 베이스를 돌아 나와 살필지 정한다.
// 사람이 맡은 주자도 스스로 고르기 전에는 이 머리가 대신 달려 준다.
import { clamp, dist } from './body.js';
import { B, BAG, OVER, runTime, fly } from './base.js';

// 다음 베이스를 노릴 때 바라는 여유(초), 아웃 수마다. 득점 기대값의 본전 성공률(2루 72%, 3루 77·66·90%, 홈 89·74·32%)에서 정하고, 사람처럼 조금 더 욕심내게 낮춤
export const NEED = { 2: [0.08, 0.08, 0.04], 3: [0.18, 0.06, 0.26], 4: [0.24, 0.04, -0.16] };
// 베이스를 돌아 나와 공을 살피는 거리(m)
export const TURN = 4;
const HOP = 0.75, far = (w) => (w > 68 ? 0.7 : 0);                                  // HOP: 받아서 다시 던지기까지

export const Running = {
  // 주자가 k루에 닿는 때. 1루를 지나 곧장 달려 나간 타자는 멈췄다가 비스듬히 2루로 가야 함
  runAt(r, k) {
    if (r.line && r.s > B && k > 1) return this.t + runTime(Math.hypot(r.s - B, B) + (k - 2) * B, 0, r.vmax);
    const D = k * B - r.s, v = r.v * (Math.sign(D) || 1); return this.t + runTime(Math.abs(D), Math.max(0, v), r.vmax) + Math.max(0, -v) / 7;
  },
  // 공이 k루에 닿는 때
  ballTo(k) {
    const b = this.ball, to = BAG[k], c = this.catchPlan, cover = this.F[this.cov?.[k]];
    if (b.mode === 'held') {
      const f = this.holder, T = f.throwing, w = dist(f.p, to); if (T) { const at = T.p?.root || T.c.p, t = T.t + fly(dist(f.p, at), f.arm); return T.k === k ? t + 0.1 : t + HOP + fly(dist(at, to), 34); }
      const there = cover && cover !== f ? this.t + cover.eta(to) + 0.1 : 0; return Math.min(Math.max(this.t + this.prepOf(f) + fly(w, f.arm) + far(w), there), this.t + f.eta(to));
    }
    if (b.thrown && b.to) { const t = b.to.grab?.t ?? b.due ?? this.t + 1; return b.k === k ? t + 0.1 : t + HOP + fly(dist(BAG[b.k] || b.to.p, to), 34); }     // 빠진 송구도 받을 사람을 지나치기 전까지는 빠진 줄 모름
    if (!c) return 1e9; const w = dist(c.q, to), f = this.F[this.primary]; return c.t + Math.min(HOP + 0.2 + fly(w, f?.arm || 36) + far(w), 0.3 + w / 6.6);
  },
  // k루를 노릴 여유(초): 공이 닿는 때 − 주자가 닿는 때
  room(r, k) { return this.ballTo(k) - this.runAt(r, k); },
  // 사람의 눈대중: 주자마다, 베이스마다 조금씩 빗나감(그래서 가끔은 무리하다 태그 아웃됨)
  sense(r, k) { r.eyeing ||= [0, 0, 0, 0, 0].map(() => (this.r() + this.r() + this.r() - 1.5) * 0.56); return this.room(r, k) + r.eyeing[k]; },
  need(k) { return NEED[k][Math.min(2, this.outs)]; },
  runnersThink() {
    if (this.phase !== 'live' || this.dead) return; const L = this.R.filter((r) => !r.out && !r.done && !r.box).sort((a, b) => b.s - a.s); let ahead = 9;
    for (const r of L) { if (this.selfRun(r)) this.think(r, ahead); ahead = Math.max(r.touched, this.goal(r)); }
  },
  // 스스로 달리는 주자인가: 컴퓨터이거나, 내 선수라도 아직 내가 고르지 않았을 때(sit.user.help)
  selfRun(r) { return this.user.R !== r.id || this.auto || !!(this.user.bat || this.user.help) && !r.mine && !this.input.run && !(r.id === 'B' && this.d3 && !r.go1); },
  goal(r) { return r.through ? 1 : Math.round(r.aim / B - 0.15); },                  // 그 주자가 차지하려는 베이스(리드하거나 돌아 나온 몇 걸음은 치지 않음)
  aheadOf(r) { const q = this.R.filter((x) => x !== r && !x.out && !x.done && !x.box && (x.k > r.k || x.s > r.s + 0.1)).sort((a, c) => a.s - c.s)[0]; return q ? { q, k: Math.max(q.touched, this.goal(q)) } : null; },
  think(r, ahead) {
    this.plan_(r, ahead); if (r.sl) return; if (r.id === 'B' && ahead === 1 && r.touched < 1 && this.ball.batted && !this.landed && this.catchPlan?.air) { r.through = false; r.aim = B - 1.9; }      // 뜬공에 1루 주자가 돌아와 있으면 타자는 한 걸음 앞에서 멈춤
    if (ahead < 9 && !this.forced(r) && this.goal(r) >= ahead && ahead > r.touched && ahead < 4) { r.aim = Math.max(r.touched, ahead - 1, 1) * B; r.through = false; }                                  // 앞 주자가 있는 베이스로는 가지 않음
  },
  plan_(r, ahead) {
    const o = this.o, b = this.ball, c = this.catchPlan, k = r.k, at = (n) => n * B, air = b.batted && !this.landed && c?.air && !this.flyCaught; if (r.sl) return;
    if (o.react?.[r.id] && this.batted && this.t < this.hitT + o.react[r.id]) return;                            // 사람이 알아보고 움직이는 데 걸리는 시간만큼 늦게 출발
    if (this.pick && !b.wild && b.mode !== 'gone') { if (this.t >= (r.reactAt || 0) && r.touched === k) r.aim = at(k); return; }
    if (r.steal && !b.batted && r.touched === k && !(b.wild || b.loose)) { r.aim = at(k + 1); return; }
    if (this.ifly && !this.landed && !this.flyCaught) { r.aim = at(k) + 1.2; return; }
    if (this.fair === 'foul') { r.aim = at(k); return; }
    if (o.dash === r.id && !this.flyCaught && this.batted && !this.landed) { r.aim = at(k + 1); return; }          // 뜬공인데도 안타인 줄 알고 냅다 뛰는 주자
    if (this.flyCaught) { if (!k) return; if (!r.retouched) { r.jog = 1; r.aim = at(k); return; } return this.advance(r, ahead); }
    if (r.id === 'B' && o.send?.B && this.batRun && !(air && c.slack > 0) && r.touched < 2) { r.through = false; r.round = true; r.aim = at(o.send.B); return; }
    if (air) return this.waitFly(r, ahead);
    if (r.id === 'B' && r.touched < 1) return this.toFirst(r, ahead);
    if (k && o.send?.[r.id] && this.batted) { r.aim = at(o.send[r.id]); return; }                                 // 주루 코치가 끝까지 돌리는 주자
    this.advance(r, ahead);
  },
  // 뜬공이 떠 있는 동안
  waitFly(r, ahead) {
    const k = r.k, c = this.catchPlan, inf = this.primary <= 6, f = this.F[this.primary]; r.jog = 1;
    if (!k) { r.through = inf; r.round = !inf; r.aim = inf ? B + OVER : ahead > 2 && r.s > B - 8 ? 2 * B : B + TURN; return; }                     // 높이 뜬 공이면 2루까지 내달림(잡히면 어차피 아웃)
    if (this.outs >= 2) { r.aim = (r.s > k * B + 15 ? Math.min(4, k + 2) : k + 1) * B; return; }                  // 투아웃이면 맞는 순간 뜀
    const w = dist(c.q, BAG[k + 1]), gain = HOP + 0.2 + fly(w, f.arm) + far(w) - runTime(B, 0, r.vmax);            // 잡힌 다음 뛰면 얼마나 여유가 있나
    if (!inf && (k === 3 || gain > NEED[k + 1][this.outs + 1])) { r.aim = k * B; r.tagup = true; return; }
    const back = HOP + 0.2 + fly(dist(c.q, BAG[k]), f.arm) - 0.75; let x = inf ? 4 : B / 2 + 1; while (x > 1.5 && runTime(x, 0, r.vmax) > back) x -= 0.5; r.tagup = false; r.aim = k * B + x;      // 잡혀도 돌아올 수 있는 만큼만 나와서 기다림
  },
  // 타자가 1루까지: 접전이면 곧장 달려 지나가고, 여유가 있으면 둥글게 돌며 2루를 엿봄
  toFirst(r, ahead) {
    r.jog = 1; if (r.s > B - 5 && (r.through || r.round)) { if (r.round && r.aim < 2 * B - 1 && ahead > 2 && this.sense(r, 2) > this.need(2) + 0.1) r.aim = 2 * B; return; }
    const tight = this.noBat || this.room(r, 1) < 1.2; r.through = tight; r.round = !tight; r.aim = tight ? B + OVER : ahead > 2 && this.sense(r, 2) > this.need(2) ? 2 * B : B + TURN;
  },
  // 마지막으로 밟은 베이스와 다음 베이스 사이에서: 갈까, 설까, 돌아갈까
  advance(r, ahead) {
    const k = Math.max(1, r.touched, r.k), n = k + 1; if (n > 4 || r.done) return; const forced = this.forced(r), brave = this.o.brave?.[r.id], free = n < ahead || n === 4, going = this.goal(r) >= n && !r.through, x = r.s - k * B, m = this.sense(r, n), b = this.ball;
    let go = forced || free && (brave && r.touched === r.k || m > this.need(n) + (going ? -0.45 : 0.1));
    if (!go && free && !this.flyCaught && this.batRun && this.outs === 2 && r.touched === r.k && !(b.mode === 'held' && this.holder.no !== 1 && m < -0.6)) go = b.batted || going && b.thrown && b.k === 1;                                  // 투아웃이면 땅볼에도 맞는 순간 뜀
    if (!go && free && going && r.v > 1 && (x > 14 || this.room(r, k) < m + 0.15)) go = true;                     // 돌아서는 편이 더 위험하면 그대로 감
    if (!go) {
      if (r.over || r.through) return;
      const quiet = !(b.mode === 'held' && this.holder.no < 7) && !(b.thrown && b.k === k), look = r.touched > r.k && r.aim > k * B + 1 && r.aim < n * B - 5 && x < TURN - 0.5; if (look && quiet) return;                                        // 돌아 나오는 중
      const lead = r.touched === r.k && b.mode !== 'held' && !this.flyCaught && !this.pick; r.jog = r.v < 1 && x > 0.6 && x < 6 && quiet && !lead ? 0.5 : 1; r.aim = k * B + (lead ? 2.8 : 0); return;
    }
    r.jog = 1; if (r.line || r.over) { r.over = r.through = false; r.aim = n * B; return; } const D = n * B - r.s, on = r.aim > n * B + TURN + 1; if (r.aim < n * B - 0.1) r.aim = n * B; if (n > 3 || D > 17) return;
    // 다음 베이스를 돌아 한 베이스 더 갈까
    if ((n + 1 < ahead || n === 3) && this.sense(r, n + 1) > this.need(n + 1) + (on ? -0.45 : 0.05)) r.aim = (n + 1) * B; else r.aim = n * B + (m > 1.4 && !(b.mode === 'held' && this.holder.no < 7) && !(b.thrown && b.k === n) ? TURN : 0);
  },
};
