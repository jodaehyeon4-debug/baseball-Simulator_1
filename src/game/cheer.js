// 관중석: 플레이를 지켜보다가 환호하고 탄식하고, 타자가 나오면 응원가를 부른다. 소리(sound.js)와 관중의 몸짓(gfx/fans.js)을 함께 움직인다.
// 0은 우리 팀(1루 쪽) 관중, 1은 상대 팀(3루 쪽) 관중. 소리를 꺼도 몸짓은 그대로 나온다.
import { CLUB, nameOf, numOf } from './roster.js';
import { compose, riff, seedOf, wordAt } from './song.js';
import { render } from './choir.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), SIDE = { home: 0, away: 1 }, R = Math.random, KEEP = 5, KIND = ['power', 'speed', 'hit'];
// 그 선수의 응원가에 넣을 것. 커리어의 내 선수는 고른 유형과 '다시 만들기'를 따름
export function singer(M, team, i, arm = false) {
  const C = M?.career && team === 'home' && i === M.idx ? M.C : null, who = { name: nameOf(team, i), num: numOf(team, i), club: CLUB[team].short }; if (C) return { ...who, ...ofCareer(C, who.club) };
  const b = !arm && M?.bat?.(team, i); return { ...who, kind: arm ? 'arm' : b ? (b.pow >= b.spd && b.pow > b.eye - 0.1 ? 'power' : b.spd > b.eye ? 'speed' : 'hit') : KIND[seedOf(who.name) % 3], seed: 0, mood: null };
}
export const ofCareer = (C, club) => ({ name: C.name, num: C.num, club, kind: C.pos === 1 ? 'arm' : { pow: 'power', spd: 'speed' }[C.type] || 'hit', seed: C.tune?.n || 0, mood: C.tune?.mood || null });
const keyOf = (w) => (w.organ === undefined ? [w.name, w.num, w.club, w.kind, w.seed, w.mood].join('/') : `organ${w.organ}`);

export class Cheer {
  constructor({ sound, fans, hud } = {}) { Object.assign(this, { snd: sound, fans, hud, P: null, i: 0, songs: new Map(), hush: [0, 0], heat: 0, last: [-9, -9], clock: 0, on: null, work: null }); }

  // ── 응원가 ──
  // 미리 만들어 둠: 한 번에 조금씩만 셈해서 화면이 멈칫하지 않게
  want(w) { const k = keyOf(w); let s = this.songs.get(k); if (!s) { const S = w.organ === undefined ? compose(w, w.seed, w.mood) : riff(w.organ); s = { k, S, buf: null, G: null }; this.songs.set(k, s); if (this.songs.size > KEEP) for (const [q, x] of this.songs) if (x !== this.on?.s && q !== k) { this.songs.delete(q); if (this.songs.size <= KEEP) break; } } else { this.songs.delete(k); this.songs.set(k, s); } return s; }
  bake(s, ms = 3) { if (!s || s.buf || !this.snd?.ctx || !(this.snd.crw > 0)) return; s.G ||= render(s.S, { people: this.fans?.share < 1 ? 7 : 9 }); const t = performance.now(); let x; do x = s.G.next(); while (!x.done && performance.now() - t < ms); if (x.done) { s.buf = this.snd.buffer(x.value.data, x.value.sr); s.G = null; } }
  // who의 노래를 side 관중이 부르기 시작함. 이미 부르고 있으면 그대로
  sing(who, side, g = 1) { const s = this.want(who); if (this.on?.s === s) { this.on.low = false; return; } this.stop(); this.on = { s, side, g, t: 0, low: false, src: null }; }
  stop(fade = 0.5) { if (!this.on) return; this.on.src?.stop(fade); this.on = null; }
  get beat() { const o = this.on; return o ? (o.src ? o.src.time() / (60 / o.s.S.bpm) : o.t * (o.s.S.bpm / 60)) : null; }
  get word() { const o = this.on; return o && !o.low && !o.s.S.tune ? { ...wordAt(o.s.S, this.beat), beat: this.beat } : null; }
  // 커리어 화면의 '들어 보기'
  try_(who) { const s = this.want(who); this.stop(0.1); this.on = { s, side: 0, g: 1, t: 0, low: false, src: null, demo: true }; this.bake(s, 1e9); if (s.buf) { this.on.src = this.snd.song(s.buf, 0, 1); this.on.src.set = true; this.on.lv = 1; } return s; }

  // ── 매 프레임 ──
  frame(g, dt, v = 1) {
    const F = this.fans, live = ['set', 'live', 'verdict'].includes(g.mode), M = g.M, menu = !!this.snd?.menu; this.clock += dt / Math.max(v, 0.05) || 0; this.real = Math.min(0.1, (performance.now() - (this.pt || 0)) / 1000); this.pt = performance.now(); this.menu = menu;
    if (this.on?.demo && !menu) this.stop(); if (!this.on?.demo) { const w = !menu && M && live && g.sit?.match ? this.turn(g, M) : null; if (w) this.sing(w.who, w.side, w.g); else if (this.on) this.stop(0.8); }
    const o = this.on; if (o) { o.t += this.real; this.bake(o.s); if (!o.src && o.s.buf) o.src = this.snd.song(o.s.buf, this.at(o.side), 0); const P = g.play, hit = P?.batted && P.t > P.contactT + 0.05, low = !o.demo && (hit || P?.dead || g.mode === 'verdict' && !g.next); if (low !== o.low || o.lv === undefined) { o.low = low; } const lv = o.low ? 0 : o.g; if (lv !== o.lv) { o.lv = lv; o.src?.gain(lv, lv ? 0.35 : 0.12); } else if (o.src && !o.src.set) { o.src.set = true; o.src.gain(lv, 0.1); } o.src?.pan(this.at(o.side)); }
    else if (this.next) this.bake(this.next, 2);
    this.hud?.sing?.(!menu && o && !o.demo && o.side === 0 ? this.word : null);
    // 몸짓과 웅성거림
    this.heat += (this.tense(g) - this.heat) * (1 - Math.exp(-this.real * 0.8)); const base = menu ? 0.10 : 0.20 + 0.30 * this.heat; this.snd?.murmur?.(o && !o.low ? base * 0.75 : base); if (F) for (let t = 0; t < 2; t++) { const m = F.mode[t], sing = o && !o.low && o.side === t; if (m.left !== undefined && m.left < 1e6) continue; if (sing && !m.beat) F.set(t, { up: 0.52, clap: 0.8, beat: () => this.beat }); else if (!sing && m.beat) F.set(t, {}); }
    this.watch(g, v);
  }
  at(side) { const C = this.snd?.cam; if (!C) return side ? -0.3 : 0.3; const e = C.matrixWorld.elements, p = side ? [-30, -35] : [35, 30], dx = p[0] - C.position.x, dz = p[1] - C.position.z; return clamp(((dx * e[0] + dz * e[2]) / (Math.hypot(dx, dz) || 1)) * 0.6, -0.6, 0.6); }
  // 지금 누구의 노래를 부를까: 내가 던질 때는 우리 투수(나), 그 밖에는 타자
  turn(g, M) {
    // 메이저리그에서는 선수마다 응원가를 부르지 않음: 우리 공격에는 오르간과 박수, 내 차례에는 한국에서 온 팬들의 노래
    const far = M.career && M.C.land === 'mlb', org = () => (g.sit.state.half === 'top' ? null : { who: { organ: M.st.inning % 3 }, side: 0, g: 0.6 });
    const t = g.sit.state.half === 'top' ? 'away' : 'home', u = g.sit.user || {}, i = g.sit.order; if (i === undefined || g.sit.wait === 9) return null; if (u.pitch && !M.solo && M.pos === 1 || u.pitch && M.career) return { who: singer(M, 'home', M.idx, true), side: 0, g: 0.8 };
    if (far && !(t === 'home' && i === M.idx)) return org(); const n = !far && M.ord?.[t]; if (n) { const j = n[(M.at[t] + 1) % 9]; this.next = this.want(singer(M, t, j)); } return { who: singer(M, t, i), side: SIDE[t], g: far ? 0.75 : t === 'home' ? 1 : 0.55 };
  }
  // 경기가 얼마나 뜨거운가(0~1): 주자, 볼카운트, 막판의 작은 점수 차
  tense(g) { const s = g.sit?.state || g.X?.state; if (!g.M || !s) return 0.15; const on = s.bases?.filter(Boolean).length || 0, d = Math.abs((s.score?.home || 0) - (s.score?.away || 0)); return clamp(0.12 + on * 0.17 + (s.strikes === 2 ? 0.1 : 0) + (s.balls === 3 ? 0.08 : 0) + (s.inning >= (g.M.N || 9) - 2 && d < 3 ? 0.25 : 0), 0, 1); }

  // ── 플레이에 반응하기 ──
  watch(g, v) {
    const P = g.S?.cast?.play; if (!P || this.menu || !['live', 'ticker', 'verdict', 'set'].includes(g.mode)) { this.P = null; return; } const tape = !!P.src, L = P.log, now = P.t; if (this.P !== P || now < this.t - 0.02) { this.P = P; this.i = tape ? L.findIndex((e) => e.t > now) : L.length; if (this.i < 0) this.i = L.length; this.wall = false; } this.t = now;
    const ump = g.sit?.user?.U !== undefined && g.mode !== 'ticker'; while (this.i < L.length && (!tape || L[this.i].t <= now)) this.see(L[this.i++], P.src || P, g, ump);
  }
  see(e, P, g, ump) {
    const bat = P.state?.half === 'top' ? 1 : 0, arm = 1 - bat, k = e.k, outs = (P.state?.outs || 0) + (e.outs ? 0 : 0); if (P.o?.derby && k !== 'hit' && k !== 'dead') return;
    if (k === 'hit') { const h = e.hit, far = h.speed > 37 && h.angle > 14 && h.angle < 46 && Math.abs(h.spray ?? 0) < 46; if (far) { this.yell('ooh', bat, 0.75, 0.25, 1); this.pose(bat, { up: 0.45, clap: 0, rate: 0.5, for: 2.4 }); this.pose(arm, { up: 0.12, for: 2.2 }); } else if (h.speed > 33 && h.angle > 0 && h.angle < 26) this.yell('yea', bat, 0.4, 0.15); }
    else if (k === 'dead' && e.why === 'home_run') { this.yell('roar', bat, 1.15, 0, 3); this.yell('groan', arm, 0.6, 0.2, 2); this.pose(bat, { up: 0.96, clap: 1, rate: 2.6, for: 7 }); this.pose(arm, { sad: 0.55, up: 0, for: 4 }); }
    else if (k === 'score' && P.dead !== 'home_run') { this.yell('roar1', bat, 0.95, 0, 2.5); this.pose(bat, { up: 0.85, clap: 1, rate: 2.5, for: 4.5 }); this.pose(arm, { sad: 0.35, for: 2.6 }); }
    else if (ump) return;
    else if (k === 'out') { const n = e.outs ?? outs, big = n >= 3 || e.how === 'tag' || P.h?.speed > 38; this.yell(big ? 'yea1' : 'clap', arm, big ? 0.85 : 0.5, 0.1, big ? 2 : 1); this.pose(arm, { up: big ? 0.6 : 0.15, clap: 1, rate: 2.4, for: big ? 3 : 2 }); if (P.h?.speed > 37 || n >= 3) { this.yell('groan', bat, 0.55, 0.15, 1.5); this.pose(bat, { sad: 0.4, for: 2.2 }); } }
    else if (k === 'drop' && P.batted || k === 'windthrow') { this.yell('gasp', arm, 0.8, 0, 2); this.yell('yea', bat, 0.75, 0.35, 2); this.pose(arm, { sad: 0.5, for: 2.5 }); this.pose(bat, { up: 0.6, clap: 1, rate: 2.4, for: 3 }); }
    else if (k === 'call' && e.voice === 'strike3') { this.yell('yea1', arm, 0.95, 0.15, 2); this.yell('groan', bat, 0.4, 0.3, 1.5); this.pose(arm, { up: 0.7, clap: 1, rate: 2.4, for: 3 }); this.pose(bat, { sad: 0.25, for: 2 }); }
    else if (k === 'call' && e.voice === 'ball4') { this.yell('clap', bat, 0.6, 0.2, 1); this.pose(bat, { up: 0.2, clap: 1, rate: 2.2, for: 2.4 }); }
    else if (k === 'safe') { this.yell('yea', bat, 0.75, 0.1, 1.5); this.pose(bat, { up: 0.55, clap: 1, rate: 2.4, for: 2.6 }); }
    else if (k === 'land' && P.batted && !P.dead && (P.h?.speed || 0) > 27 && (P.primary > 6)) { this.yell('yea', bat, 0.9, 0.05, 2); this.pose(bat, { up: 0.7, clap: 1, rate: 2.4, for: 3.4 }); }
    else if (k === 'catch' && e.air && (P.h?.speed || 0) > 36) { this.yell('yea1', arm, 0.8, 0, 1.5); }
    else if (k === 'steal') this.yell('ooh', bat, 0.5, 0, 1);
  }
  // 큰 소리가 나는 동안 작은 소리는 겹치지 않음. lv: 얼마나 큰 일인가
  yell(k, side, g = 1, at = 0, lv = 1) { const S = this.hush, now = this.clock; if (now < (S[side]?.t ?? -9) && lv <= S[side].lv) return; S[side] = { t: now + (lv >= 2.5 ? 3 : 1.1), lv }; this.snd?.crowd?.(k, g * (side ? 0.62 : 1), this.at(side), at, 0.95 + R() * 0.1); }
  pose(side, o) { const m = this.fans?.mode[side]; if (m && m.left < 1e6 && m.up > 0.8 && (o.up || 0) < m.up) return; this.fans?.set(side, o); }
  // 경기가 끝났을 때. win: 우리가 이겼나(비기면 null)
  end(win) { this.stop(); if (win === null) { this.yell('clap', 0, 1, 0, 3); this.yell('clap', 1, 1, 0.2, 3); return; } const t = win ? 0 : 1; this.yell('roar', t, 1.2, 0, 4); this.yell('groan', 1 - t, 0.7, 0.2, 4); this.pose(t, { up: 0.97, clap: 1, rate: 2.6, for: 12 }); this.pose(1 - t, { sad: 0.5, for: 6 }); }
}
