// 중계석: 경기를 지켜보다가 캐스터와 해설위원이 말한다. 말은 lines.js, 화면 글은 hud.say, 목소리는 미리 읽어 둔 토막을 이어 붙인다.
// 말이 밀리지 않게 한 번에 한 마디만 하고, 더 큰 일이 나면 하던 말을 끊는다.
import { CLUB, nameOf } from './roster.js';
import { lineOf } from './lines.js';
import { errorOf } from './why.js';

const R = Math.random;
export class Talk {
  constructor({ sound, hud } = {}) { Object.assign(this, { snd: sound, hud, on: true, Q: [], cur: null, was: {}, t: 0, P: null, i: 0, B: {}, H: null }); }
  // ── 목소리 꾸러미: 경기를 시작할 때 받아서, 읽을 토막만 그때그때 풀어 씀 ──
  load(f = 'talk') { this.got ||= new Set(); if (this.got.has(f) || !this.snd) return; this.got.add(f); const get = this.snd.get || ((f) => fetch(this.snd.base + f).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null)); get(`pro/${f}.bin`).then((a) => { if (!a) return; const n = new DataView(a).getUint32(4, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(a, 8, n))); for (const k in H) H[k] = [a, 8 + n + H[k][0], H[k][1]]; this.H = { ...this.H, ...H }; }).catch(() => {}); }
  clip(who, t) { const k = `${who}|${t.replace(/([가-힣A-Za-z0-9])[.!]$/, (m, a) => (this.H?.[`${who}|${t}`] ? m : a))}`, h = this.H?.[k]; if (!h || !this.snd.ctx) return null; return (this.B[k] ||= new Promise((ok) => { const p = this.snd.ctx.decodeAudioData(h[0].slice(h[1], h[1] + h[2]), ok, () => ok(null)); p?.catch?.(() => ok(null)); })); }
  async voice(L) {
    const s = this.snd; if (!s?.ctx || s.ctx.state !== 'running' || !(s.tlk > 0) || !this.H) return; const me = L, C = await Promise.all(L.parts.map((t) => this.clip(L.who, t))); if (this.cur !== me) return; const c = s.ctx; let at = c.currentTime + 0.02; me.src = [];
    for (const b of C) { if (!b) continue; const x = c.createBufferSource(); x.buffer = b; x.connect(s.gk); x.start(at); at += b.duration - 0.01; me.src.push(x); } const d = at - c.currentTime; if (me.src.length) { me.till = this.t + d + 0.12; s.duck.gain.setTargetAtTime(0.5, c.currentTime, 0.08); s.duck.gain.setTargetAtTime(1, at, 0.25); }
  }
  hushNow() { const c = this.cur; if (c?.src?.length) { for (const s of c.src) try { s.stop(); } catch {} const d = this.snd.duck.gain; d.cancelScheduledValues(this.snd.ctx.currentTime); d.setTargetAtTime(1, this.snd.ctx.currentTime, 0.15); } this.cur = null; this.hud?.say(null); }
  sample() { this.t += 10; this.hushNow(); this.load(); setTimeout(() => this.now('hr', {}, 9), this.H ? 0 : 900); }

  // ── 말하기 ──
  // key: lines.js의 이름, x: 바뀌는 토막, pr: 얼마나 큰 일인가, wait: 몇 초 뒤에, ttl: 이만큼 지나면 버림
  add(key, x = {}, pr = 1, wait = 0, ttl = 2.5) { if (this.on) this.Q.push({ key, x, pr, at: this.t + wait, end: this.t + wait + ttl }); }
  now(key, x = {}, pr = 5) { this.Q = this.Q.filter((q) => q.pr > pr); this.speak(this.make(key, x, pr)); }
  make(key, x = {}, pr = 1) {
    const L = lineOf(key); let i = Math.floor(R() * L.v.length); if (L.v.length > 1 && i === this.was[key]) i = (i + 1) % L.v.length; this.was[key] = i; const parts = L.v[i].map((t) => t.replace(/^@([a-z]+)/, (_, k) => x[k] ?? '')).filter((t) => /[가-힣A-Za-z0-9]/.test(t)); return { key, who: L.who, parts, text: parts.join(' '), pr };
  }
  speak(L) { this.hushNow(); this.cur = L; this.till = 0; L.till = this.t + 0.7 + L.text.length * 0.085; this.hud?.say(L); this.voice(L); }
  clear() { this.Q = []; this.hushNow(); }
  tick(dt) {
    this.t += dt; const c = this.cur; if (c && this.t > c.till + 0.25) this.hushNow(); this.Q = this.Q.filter((q) => q.end > this.t); const W = this.Q.filter((q) => q.at <= this.t); if (!W.length) return; const q = W.reduce((a, b) => (b.pr > a.pr ? b : a)); if (this.cur && !(q.pr > this.cur.pr + 1)) return; this.Q.splice(this.Q.indexOf(q), 1); this.speak(this.make(q.key, q.x, q.pr));
  }

  // ── 경기를 따라감 ──
  names(g) { const M = g.M, i = g.sit?.order; return { h: CLUB.home.short, w: CLUB.away.short, b: M && i !== undefined ? nameOf(M.off, i) : '', no: M?.at ? `${(M.at[M.off] % 9) + 1}번 타자` : '' }; }
  start(M) { this.clear(); this.on = this.snd ? this.snd.tlk > 0 : true; this.M = M; this.lit = this.inn = this.xt = null; this.n = 0; if (!this.on) return; this.load(); this.far = (M.career && M.C.land) || null; if (this.far) this.load('talk2'); const x = { h: CLUB.home.short, w: CLUB.away.short }; if (M.st.inning === 1 && M.st.half === 'top') { const k = this.far ? `hello_${this.far}` : 'hello'; this.add(k, x, 4, 0.2, 6); this.add(k + '_', x, 1, this.far ? 6 : 5, 4); } }
  half(M, X) { if (!this.on) return; const s = X.state; if (X.kind === null || s.inning === 1 && s.half === 'top' || this.inn === s.inning + s.half) return; this.inn = s.inning + s.half; if (this.far === 'mlb' && s.inning > 9 && !M.C.post) { this.add('extra', {}, 3, 0.6, 5); if (!this.xt) { this.xt = true; this.add('extra_', {}, 1, 3.6, 5); } return; } this.add('half', { inn: `${s.inning}회${s.half === 'top' ? '초' : '말'}` }, 2, 0.35, 3); if (s.inning === M.N - 1 && Math.abs(s.score.home - s.score.away) < 3) this.add('late_', {}, 1, 1.8, 3); }
  // 내가 하는 타석이나 투구가 시작됨
  turn(g) {
    if (!this.on || g.sit.user?.U !== undefined) return; const s = g.sit.state, x = this.names(g), B = s.bases.filter(Boolean).length, me = g.sit.user?.bat, k = `${s.inning}${s.half}${x.b}`, lite = this.lit === k; this.lit = k; if (lite) return;
    if (g.sit.intro?.clutch) { this.add('clutch', x, 3, 0.1, 3); this.add('clutch_', x, 1, 1.8, 4); } else this.add(me && (g.M.career || !g.M.solo) ? (this.far && R() < 0.5 ? 'mine_far' : 'mine') : 'up', x, 2, 0.1, 3); const w = g.sit.intro?.clutch ? 4 : 2; if (this.far && me && R() < 0.3) this.add('fast_', x, 1, w, 4); else if (B === 3) this.add('loaded', x, 1, w, 4); else if ((s.bases[1] || s.bases[2]) && R() < 0.6) this.add('score_', x, 1, w, 4); else if (s.bases[0] && R() < 0.35) this.add('first_', x, 1, w, 4);
  }
  // 공 하나가 끝나고 타석이 이어짐
  pitch(P, n, g) {
    if (!this.on || !n?.state || !g?.M || g.sit.user?.U !== undefined) return; const s = n.state, foul = P.dead === 'foul', sw = P.log.some((e) => e.k === 'swing'), add = (k, pr, w, t = 1.6) => this.add(k, {}, pr, w, t), a = P.log.filter((e) => e.k === 'steal').map((e) => P.runner(e.who)); if (a.length && !foul) { const o = a.some((r) => r.out); add(o ? 'cs' : 'stl', 4, 0, 3); add(o ? 'cs_' : 'stl_', 2, 1.6, 4); return; }
    if (P.kind === 'ball') { if (s.balls === 3 && s.strikes === 2) return add('full', 2, 0.35); if (R() < 0.6) add('ball', 1, 0.45); if (s.balls === 3 && s.strikes === 0) add('behind_', 1, 1.2, 3); else if (s.strikes === 2 && R() < 0.4) add('eye_', 1, 1.2, 3); return; }
    if (foul) { if (R() < 0.7) add('foul', 1, 0.15); if (P.state.strikes === 2 && !this.fl) { this.fl = true; add('foul_', 1, 1.1, 3); } return; } add(sw ? 'whiff' : 'strike', 1, 0.6); if (s.strikes === 2 && R() < 0.4) add('ahead_', 1, 1.5, 3); else if (R() < 0.3) add(sw ? 'whiff_' : 'look_', 1, 1.5, 3);
  }
  // 타석이나 플레이가 끝남. x: match.settle의 셈, a: 앞의 상태, st: 뒤의 상태, me: 내가 한 일인가, wait: 몇 초 뒤부터 말할까
  done(P, x, a, st, { me = false, name = '', fast = false } = {}) {
    if (!this.on || !P) return; const run = !P.batted && !x.over ? P.log.find((e) => e.k === 'steal') : null, [k, why] = run ? (P.runner(run.who)?.out ? ['cs', 'cs_'] : ['stl', 'stl_']) : kindOf(P), n = { b: name, h: CLUB.home.short, w: CLUB.away.short }, side = a.half === 'top' ? 'away' : 'home', d0 = a.score[side] - a.score[side === 'home' ? 'away' : 'home'], d1 = d0 + x.runs, big = k === 'hr';
    if (!(big && this.cur?.key?.startsWith('hr'))) this.add(me && { hr: 'hrm', one: 'hitm' }[k] && R() < (this.far && k === 'hr' ? 0.3 : 0.6) ? { hr: 'hrm', one: 'hitm' }[k] : big && x.runs === 4 ? 'hrs' : this.far && me && k === 'hr' ? 'hr_far' : k, n, big ? 6 : 3, 0, 3); if (this.M?.res === 'walkoff') { this.add('off', n, 5, 1.2, 5); return; }
    if (x.runs && !big) this.add('run' + Math.min(4, x.runs), n, 4, 0.9, 4); if (x.runs && d0 < 0 && d1 >= 0) this.add(d1 > 0 ? 'lead' : 'tie', n, 4, 1.8, 4); if (fast) return; if (me && ['hr', 'one', 'two'].includes(k) && R() < 0.35) this.add('me_', n, 1, 2, 5); else if (lineOf(why) && (R() < 0.75 || !(this.told ||= new Set()).has(why))) { (this.told ||= new Set()).add(why); this.add(why, n, 1, 1.7, 5); } if (x.flip) this.add('out3', n, 2, 3.2, 2.4);
  }
  end(M, r) { if (!this.on) return; this.Q = []; const s = M.st.score, n = { h: CLUB.home.short, w: CLUB.away.short }; this.add(s.home > s.away ? 'win' : s.home < s.away ? 'lose' : 'draw', n, 6, 0.6, 5); this.add('end_', n, 2, 3, 6); }

  frame(g, dt, v = 1) {
    const now = performance.now(), d = Math.min(0.1, (now - (this.pt || now)) / 1000); this.pt = now; if (!g.M || this.snd?.menu) { if (this.cur && !this.demo && this.snd?.menu && this.cur.pr < 9 || this.Q.length) this.clear(); if (this.cur) this.tick(d); return; } this.tick(d);
    // 타구가 뻗어 가는 동안의 외침
    const P = g.S?.cast?.play; if (!P || !['live', 'ticker'].includes(g.mode)) { this.P = null; return; } const tape = !!P.src, L = P.log; if (this.P !== P) { this.P = P; this.i = tape ? L.findIndex((e) => e.t > P.t) : L.length; if (this.i < 0) this.i = L.length; } while (this.i < L.length && (!tape || L[this.i].t <= P.t)) { const e = L[this.i++]; if (!this.on) continue; if (e.k === 'hit' && e.hit.speed > 30 && Math.abs(e.hit.spray ?? 0) < 45) { const far = e.hit.speed > 38 && e.hit.angle > 16 && e.hit.angle < 45; if (far || R() < 0.6) this.add('hit', {}, 3, 0.05, 0.8); if (far) this.add('big', {}, 5, 0.8, 1.2); } else if (e.k === 'dead' && e.why === 'home_run') { this.add('hr', {}, 7, 0, 2); } }
  }
}
// 어떤 플레이였나: [캐스터의 말, 해설위원의 말]
export function kindOf(P) {
  const B = P.runner('B'), outs = P.log.filter((e) => e.k === 'out'), o = P.retired.length, sw = P.log.some((e) => e.k === 'swing'); if (P.kind === 'strike') return sw ? ['ks', 'ks_'] : ['kl', 'kl_']; if (P.hbp) return ['hbp', 'hbp_']; if (P.kind === 'ball') return ['bb', 'bb_'];
  if (P.dead === 'home_run') return ['hr', 'hr_']; if (P.dead === 'ground_rule_double') return ['two', 'two_']; if (o >= 2) return ['dp', 'dp_']; if (P.ifly) return ['ifly', 'ifly_']; if (P.flyCaught) return P.result?.runs ? ['sf', 'sf_'] : P.h.angle < 18 ? ['line', 'line_'] : P.h.speed > 37 && P.primary > 6 ? ['far', 'far_'] : ['fly', 'fly_'];
  if (B?.out && !(outs.find((e) => e.who === 'B')?.base > 1)) return ['gnd', 'gnd_']; if (o) return outs.some((e) => e.how === 'tag') ? ['tag', 'tag_'] : ['frc', 'frc_']; if (errorOf(P)) return ['err', 'err_']; const n = Math.min(3, Math.max(1, B?.touched || 1)); return [['one', 'one_'], ['two', 'two_'], ['three', 'two_']][n - 1];
}
