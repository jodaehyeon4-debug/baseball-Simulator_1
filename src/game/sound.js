// 소리: 경기에서 일어나는 일을 듣는 자리에 맞게 들려준다. 멀면 작고 늦고 둔하게, 옆이면 옆에서.
// 재료는 assets/pro/snd.bin(tools/sound/make.py로 만든 꾸러미), 관중 소리 assets/pro/crowd.bin(tools/sound/crowd.py)과 심판 목소리 assets/voice/call_*.mp3.
import { surfaceAt } from '../play/field.js';
import { sampleAt } from '../play/physics.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), R = Math.random;
const VOICE = { strike: 'strike', strike3: 'strikeout', ball: 'ball', ball4: 'walk', out: 'out', safe: 'safe', foul: 'foul', homerun: 'homerun', playball: 'playball' };
const N = { bat: 3, dull: 2, tip: 2, bunt: 2, drop: 2, mitt: 3, glove: 3, pick: 2, pad: 2, swing: 2, arm: 2, dirt: 4, grass: 4, bag: 2, slide: 2, dive: 2, hop: 3, turf: 3, wall: 2 }; // 여러 벌 만들어 둔 소리
const REF = { bat: 30, dull: 26, tip: 12, bunt: 14, mitt: 15, glove: 12, pick: 7, pad: 6, wall: 14, slide: 8, dive: 7, bag: 5, drop: 7, hop: 5, turf: 4, dirt: 2.6, grass: 2.4, swing: 6, arm: 4, hiss: 3 }; // 소리가 절반으로 줄어드는 거리(m)

const TUNE = new Set(['good', 'good1', 'bad', 'half', 'win', 'ready']);                  // 짧은 음악(빠밤). 타격음과 따로 켜고 끔

export class Sound {
  constructor({ base = './assets/' } = {}) {
    this.base = base; this.sfx = 0.8; this.voc = 0.9; this.tun = 0.4; this.crw = 0.8; this.tlk = 0.9; this.B = {}; this.last = {}; this.n = 0; this.menu = true; this.P = null; const get = (f) => fetch(base + f).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null); this.pack = get('pro/snd.bin'); this.pack2 = get('pro/crowd.bin'); const wake = () => this.wake();
    if (typeof window !== 'undefined') { for (const e of ['pointerdown', 'pointerup', 'keydown', 'touchend']) window.addEventListener(e, wake, { passive: true, capture: true }); document.addEventListener('visibilitychange', () => { const c = this.ctx; if (c) document.hidden ? c.suspend() : c.resume(); }); }
  }
  // 첫 손짓에 켜짐(브라우저 규칙)
  wake() {
    if (this.ctx) { if (this.ctx.state === 'suspended' && !document.hidden) this.ctx.resume(); return; } const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; const c = (this.ctx = new AC({ latencyHint: 'interactive' })), G = (v, to) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; };
    const out = c.createDynamicsCompressor(); out.threshold.value = -10; out.knee.value = 8; out.ratio.value = 5; out.attack.value = 0.002; out.release.value = 0.14; out.connect(c.destination); this.gs = G(this.sfx, out); this.gv = G(this.voc, out); this.gt = G(this.tun, out); this.gc = G(this.crw * 0.8, out); this.gk = G(this.tlk, out);
    this.slow = c.createBiquadFilter(); this.slow.type = 'lowpass'; this.slow.frequency.value = 19000; this.slow.Q.value = 0.5; this.slow.connect(this.gs); this.field = G(1, this.slow); this.ui_ = G(1, this.gs);
    const hall = c.createConvolver(); hall.normalize = false; hall.buffer = this.stands(); hall.connect(this.slow); this.echo = G(1, hall); const vh = c.createConvolver(); vh.normalize = false; vh.buffer = hall.buffer; vh.connect(this.gv);
    const vc = c.createDynamicsCompressor(); vc.threshold.value = -26; vc.knee.value = 6; vc.ratio.value = 5; vc.attack.value = 0.003; vc.release.value = 0.12; this.mouth = G(1.5, vc); vc.connect(this.gv); this.vecho = G(0.5, vh);
    this.cs = c.createBiquadFilter(); this.cs.type = 'lowpass'; this.cs.frequency.value = 19000; this.cs.Q.value = 0.5; this.duck = G(1, this.gc); this.cs.connect(this.duck); this.air(); this.load();
  }
  async load() {
    const c = this.ctx, dec = (a) => new Promise((ok) => { try { const p = c.decodeAudioData(a, ok, () => ok(null)); p?.catch?.(() => ok(null)); } catch { ok(null); } }), put = (k, b) => { if (!b) return; const d = b.getChannelData(0); let m = 0, at = 0; for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); if (v > m) { m = v; at = i; } } let s = 0; while (s < d.length && Math.abs(d[s]) < m * 0.02) s++; b.t0 = s / b.sampleRate; b.pk = at / b.sampleRate - b.t0; this.B[k] = b; };
    const voices = Object.values(VOICE).map((v) => fetch(`${this.base}voice/call_${v}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : null)).then((a) => a && dec(a)).then((b) => put('v_' + v, b)).catch(() => {})), a = await this.pack; this.load2(dec); if (!a) return; const len = new DataView(a).getUint32(4, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(a, 8, len))), o = 8 + len;
    await Promise.all([...Object.entries(H).map(([k, [at, n]]) => dec(a.slice(o + at, o + at + n)).then((b) => put(k, b))), ...voices]); this.ready = true;
  }
  // 관중 소리 꾸러미. 웅성거림은 끝없이 돌림
  async load2(dec) {
    const a = await this.pack2; if (!a) return; const len = new DataView(a).getUint32(4, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(a, 8, len))), o = 8 + len; await Promise.all(Object.entries(H).map(([k, [at, n]]) => dec(a.slice(o + at, o + at + n)).then((b) => { if (b) this.B['c_' + k] = b; })));
    const b = this.B.c_mur, c = this.ctx; if (!b) return; const s = c.createBufferSource(), g = (this.mur = c.createGain()); s.buffer = b; s.loop = true; s.loopStart = 0.05; s.loopEnd = 12.05 < b.duration ? 12.05 : b.duration; g.gain.value = 0; s.connect(g).connect(this.cs); s.start();
  }
  murmur(v) { if (this.mur && Math.abs(v - (this.murV ?? -1)) > 0.01) { this.murV = v; this.mur.gain.setTargetAtTime(v, this.ctx.currentTime, 0.25); } }
  // 관중의 함성, 탄식, 박수. pan: 왼쪽 −1 ~ 오른쪽 1
  crowd(k, g = 1, pan = 0, at = 0, rate = 1) { const b = this.B['c_' + k], c = this.ctx; if (!b || !c || c.state !== 'running' || !(this.crw > 0)) return; const s = c.createBufferSource(), v = c.createGain(); s.buffer = b; s.playbackRate.value = rate; v.gain.value = g * 0.9; s.connect(v).connect(this.pan_(pan)); s.start(c.currentTime + at); }
  pan_(p, to = this.cs) { const c = this.ctx; if (!c.createStereoPanner) return to; const n = c.createStereoPanner(); n.pan.value = p; n.connect(to); return n; }
  buffer(data, sr) { const b = this.ctx.createBuffer(1, data.length, sr); b.getChannelData(0).set(data); return b; }
  // 응원가를 처음부터 끝없이 되풀이함. 돌려준 것으로 크기, 방향, 멈춤을 다룸
  song(buf, pan = 0, g = 1) {
    const c = this.ctx, s = c.createBufferSource(), v = c.createGain(), n = this.pan_(pan), w = c.createGain(); s.buffer = buf; s.loop = true; v.gain.value = 0; s.connect(v).connect(n); w.gain.value = 0.5; v.connect(w).connect(this.echo); const t0 = c.currentTime + 0.03; s.start(t0); if (g) v.gain.setTargetAtTime(g * 0.62, t0, 0.1);
    return { gain: (x, k = 0.3) => v.gain.setTargetAtTime(x * 0.62, c.currentTime, k), pan: (p) => { if (n.pan) n.pan.value = p; }, time: () => Math.max(0, c.currentTime - t0), stop: (f = 0.4) => { v.gain.setTargetAtTime(0, c.currentTime, f / 3); s.stop(c.currentTime + f * 1.5); } };
  }
  // 빈 관중석에서 돌아오는 메아리: 본부석은 빠르고 외야는 0.6초 뒤
  stands() {
    const c = this.ctx, r = c.sampleRate, n = Math.floor(r * 1.25), b = c.createBuffer(2, n, r), T = [[0.09, 0.16], [0.13, 0.13], [0.21, 0.10], [0.33, 0.09], [0.47, 0.085], [0.58, 0.10], [0.66, 0.075], [0.79, 0.04]];
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let s = 17 + ch * 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 1073741824 - 1); for (const [t, g] of T) { const i0 = Math.floor((t + ch * 0.007) * r), w = Math.floor(r * (0.02 + t * 0.06)); for (let i = 0; i < w && i0 + i < n; i++) d[i0 + i] += rnd() * g * 0.22 * (1 - i / w) ** 2; } for (let i = Math.floor(r * 0.05); i < n; i++) d[i] += rnd() * 0.010 * Math.exp((-i / r) * 4.2); for (let p = 0; p < 2; p++) { let y = 0; for (let i = 0; i < n; i++) d[i] = y += (d[i] - y) * 0.34; } } return b;
  }
  // 바깥 공기: 아주 작은 바람 소리
  air() {
    const c = this.ctx, r = c.sampleRate, n = r * 6, b = c.createBuffer(2, n, r); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let p = 0, q = 0; for (let i = 0; i < n; i++) { const w = R() * 2 - 1; p += (w - p) * 0.045; q += (p - q) * 0.12; d[i] = q; } const k = Math.floor(r * 0.5); for (let i = 0; i < k; i++) { const u = i / k; d[i] = d[i] * Math.sqrt(u) + d[n - k + i] * Math.sqrt(1 - u); } }
    const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.loopEnd = 5.5; const g = c.createGain(); g.gain.value = 0.16; const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 0.09; lg.gain.value = 0.07; l.connect(lg).connect(g.gain); s.connect(g).connect(this.slow); s.start(); l.start();
  }

  // ── 앱에서 부르는 것 ──
  volume(s, v, m, w, k) { this.crw = w ?? this.crw; this.tlk = k ?? this.tlk; this.sfx = s ?? this.sfx; this.voc = v ?? this.voc; this.tun = m ?? this.tun; if (!this.ctx) return; const t = this.ctx.currentTime; this.gs.gain.setTargetAtTime(this.sfx, t, 0.03); this.gv.gain.setTargetAtTime(this.voc, t, 0.03); this.gt.gain.setTargetAtTime(this.tun, t, 0.03); this.gc.gain.setTargetAtTime(this.crw * 0.8, t, 0.03); this.gk.gain.setTargetAtTime(this.tlk, t, 0.03); }
  scene(s) { this.menu = s === 'menu'; this.P = null; }
  ui(k) { this.raw(k, this.ui_, 1); }
  sample(k) { if (k === 'voice') this.raw('v_strike', this.mouth, 1); else if (k === 'tune') this.play('good'); else if (k === 'crowd') this.crowd('yea', 1); else if (k === 'talk') this.talk?.sample(); else this.raw('bat1', this.ui_, 0.8); }
  play(k) { this.raw(k, TUNE.has(k) ? this.gt : this.ui_, 1); }
  raw(k, to, g = 1, rate = 1, at = 0) { const b = this.B[k], c = this.ctx; if (!b || !c || c.state !== 'running') return null; const s = c.createBufferSource(), v = c.createGain(); s.buffer = b; s.playbackRate.value = rate; v.gain.value = g; s.connect(v).connect(to); s.start(c.currentTime + at, b.t0); return s; }

  // ── 자리가 있는 소리 ──
  // p: 경기장 [x, y, 높이]. o: { g 크기, k 빠르기, mine 내 몸에서 나는 소리, lead 앞부분을 건너뛸 시간 }
  at(name, p, o = {}) {
    const c = this.ctx, C = this.cam; if (!c || !C || c.state !== 'running' || this.n > (name === 'dirt' || name === 'grass' ? 9 : 30)) return; let v = name; const m = N[name]; if (m) { let i = Math.floor(R() * m); if (i === this.last[name]) i = (i + 1) % m; this.last[name] = i; v = name + i; } const b = this.B[v]; if (!b) return;
    const e = C.matrixWorld.elements, q = C.position, dx = p[0] - q.x, dy = (p[2] ?? 1) - q.y, dz = -p[1] - q.z, D = Math.hypot(dx, dy, dz) || 0.01, side = (dx * e[0] + dy * e[1] + dz * e[2]) / D, back = (dx * e[8] + dy * e[9] + dz * e[10]) / D, tv = !this.me; let d = tv ? Math.min(D, 7 + D * 0.12) : D; if (o.mine) d = Math.min(d, 1.4);
    const ref = REF[name] || 8, g = (o.g ?? 1) * (this.menu ? 0.30 : 1) * (tv ? 0.8 : 1) / (1 + (d / ref) ** 1.25); if (g < 0.006) return; const k = (o.k || 1) * (0.96 + R() * 0.08) * this.bend, t = c.currentTime + (tv ? 0 : Math.min(0.42, d / 340)), s = c.createBufferSource(), G = c.createGain(), f = c.createBiquadFilter(); s.buffer = b; s.playbackRate.value = k; G.gain.value = g; f.type = 'lowpass'; f.Q.value = 0.3; f.frequency.value = clamp((17000 / (1 + d / 42)) * (back > 0.2 ? 0.7 : 1), 900, 18000);
    s.connect(f).connect(G); let z = G; if (c.createStereoPanner) { const pn = c.createStereoPanner(); pn.pan.value = clamp(side * (tv ? 0.35 : 0.72) * clamp(d / 1.5, 0, 1), -0.9, 0.9); G.connect(pn); z = pn; } z.connect(this.field); if (ref >= 7) { const w = c.createGain(); w.gain.value = clamp(0.35 + d / 90, 0.35, 1) * (ref >= 12 ? 1 : 0.5); z.connect(w).connect(this.echo); }
    this.n++; s.onended = () => { this.n--; }; s.start(t, b.t0 + (o.lead || 0)); return s;
  }
  // 심판의 목소리. p가 없으면 내가 심판이라 바로 귀에 들림
  call(v, p) {
    const b = this.B['v_' + VOICE[v]], c = this.ctx, C = this.cam; if (!b || !c || c.state !== 'running' || this.menu) return; const s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(); s.buffer = b; f.type = 'lowpass'; f.Q.value = 0.3; let d = 0, side = 0; if (p && C && this.me) { const e = C.matrixWorld.elements, q = C.position, dx = p[0] - q.x, dz = -p[1] - q.z; d = Math.hypot(dx, dz); side = (dx * e[0] + dz * e[2]) / (d || 1); }
    g.gain.value = 1 / (1 + (d / 55) ** 1.2); f.frequency.value = clamp(15000 / (1 + d / 40), 2600, 15000); s.connect(f).connect(g); let z = g; if (c.createStereoPanner) { const pn = c.createStereoPanner(); pn.pan.value = side * 0.45; g.connect(pn); z = pn; } z.connect(this.mouth); const w = c.createGain(); w.gain.value = 0.55 + d / 80; z.connect(w).connect(this.vecho); s.start(c.currentTime + Math.min(0.3, d / 340), b.t0);
  }

  // 플레이가 없는 화면(공수 교대): 관중석과 중계석만 움직임
  idle(g, dt) { this.cam = g.S.cam; this.cheer?.frame(g, dt, 1); this.talk?.frame(g, dt, 1); }
  // 잠깐 멈춤: 관중석을 멀리 들리게 함
  rest(v) { if (!this.ctx || !!v === !!this.rs) return; this.rs = !!v; this.gc.gain.setTargetAtTime(this.crw * (v ? 0.15 : 0.8), this.ctx.currentTime, 0.12); }

  // ── 매 프레임: 지금 보이는 판(경기, 다시 보기, 중계)을 듣는다 ──
  // v: 시간의 빠르기(느린 순간이면 0에 가까움)
  listen(g, dt, v = g.ts) {
    const cast = g.S.cast, P = cast.play, c = this.ctx; this.cam = g.S.cam; this.cheer?.frame(g, dt, v); this.talk?.frame(g, dt, v); this.me = cast.me; if (!P || !c) return; const now = P.t, tape = !!P.src; this.bend = v < 0.6 ? 0.68 + 0.5 * clamp(v, 0, 0.6) : 1;
    if (this.P !== P || now < this.t - 0.02 || now > this.t + 0.6) { this.P = P; this.t = now; this.i = tape ? 0 : P.log.length; if (tape) while (this.i < P.log.length && P.log[this.i].t <= now) this.i++; this.tr = null; this.st = new Map(); }
    const L = P.log; while (this.i < L.length && (!tape || L[this.i].t <= now)) this.heard(L[this.i++], P, g, v); this.soon = (this.soon || []).filter((x) => { if (x.P !== P) return false; if (now < x.t) return true; x.f(); return false; });
    this.ball(P, v); if (v > 0) this.feet(cast, P, dt); this.mood(g, dt, v); this.t = now;
  }
  later(P, t, f) { (this.soon ||= []).push({ P, t: P.t + t, f }); }
  // 일어난 일 하나
  heard(e, P, g, v) {
    const F = P.F, src = P.src || P, bat = [0.1, 0.1, 1], who = (n) => { const f = F[n]; return f ? [f.x, f.y, 1.1] : bat; }, run = (id) => { const r = P.R.find((x) => x.id === id); return r ? [r.b.x, r.b.y, 0.2] : bat; }, mine = (n) => g.sit?.user?.F === n && !!this.me, kmh = src.pt?.kmh || 130; const k = e.k;
    if (k === 'hit') { const h = e.hit, s = h.speed; if (src.bunt) this.at('bunt', [0.3, 0.3, 0.8], { g: 0.9 }); else if (s < 24 && Math.abs(h.angle) > 30) this.at('tip', bat, { g: 1 }); else if (s < 31) this.at('dull', [0.3, 0.3, 0.9], { g: 0.9 }); else this.at('bat', [0.3, 0.3, 0.9], { g: clamp(0.62 + (s - 31) / 26, 0.6, 1.25), k: 0.97 + clamp((s - 36) / 60, -0.05, 0.12) }); }
    else if (k === 'swing') { if (!e.bunt) this.at('swing', [0.2, 0.2, 1], { g: g.sit?.user?.bat && this.me ? 1.1 : 0.8 }); }
    else if (k === 'mitt') this.at('mitt', [e.at?.[0] ?? -0.6, e.at?.[1] ?? -0.6, e.at?.[2] ?? 0.7], { g: clamp(0.55 + (kmh - 110) / 60, 0.5, 1.2), mine: mine(2) });
    else if (k === 'catch') { const p = who(e.by), w = this.fast || 20; if (e.air) this.at('glove', p, { g: 0.95, mine: mine(e.by) }); else if (e.thrown) this.at(e.by === 2 || e.by === 3 ? 'mitt' : 'glove', p, { g: clamp(w / 32, 0.35, 1.05), mine: mine(e.by) }); else this.at('pick', p, { g: 1.1, mine: mine(e.by) }); }
    else if (k === 'drop') this.at('pick', who(e.by), { g: 0.9, k: 0.9 });
    else if (k === 'throw') this.at('arm', who(e.by), { g: e.soft ? 0.3 : 0.9, k: e.soft ? 0.8 : 1, lead: 0.05, mine: mine(e.by) });
    else if (k === 'slide') this.at('slide', run(e.who), { g: 1.1 });
    else if (k === 'reach') { if (/^Dive/.test(e.clip)) this.later(P, 0.44, () => this.at('dive', who(e.by), { g: 1.1, mine: mine(e.by) })); }
    else if (k === 'bag') this.at('bag', [...who(e.by).slice(0, 2), 0.1], { g: 0.9, mine: mine(e.by) });
    else if (k === 'safe' || k === 'score' || k === 'retouch') this.at('bag', run(e.who), { g: 1 });
    else if (k === 'out') { if (/tag/.test(e.how || '')) this.at('pad', run(e.who), { g: 1 }); }
    else if (k === 'block' || k === 'hbp' || k === 'runnerhit') this.at('pad', e.at ? [e.at[0], e.at[1], 0.6] : bat, { g: 1.2 });
    else if (k === 'batdrop') this.later(P, 0.42, () => this.at('drop', [...e.at, 0.1], { g: 1 }));
    else if (k === 'balk') this.play('back');
    if (P.src && v < 0.6) return; if (k === 'call' && e.voice) { const u = P.U[e.u]; this.call(e.voice, u && [u.x, u.y]); } else if (k === 'usercall') { const E = e.ask?.ev, w = e.what === 'strike' && E?.third ? 'strike3' : e.what === 'ball' && E?.walk ? 'ball4' : e.what; this.call(w); } else if (k === 'dead' && e.why === 'home_run') this.later(P, 0.55, () => this.call('homerun', [31, 31]));
  }
  // 공: 튀는 소리, 담장에 맞는 소리, 귀 옆을 지나가는 소리
  ball(P, v) {
    const B = P.ball; if (B.mode !== 'live' || !B.tr) { this.tr = null; return; } const s = P.t - B.t0, E = B.tr.events; if (this.tr !== B.tr) { this.tr = B.tr; this.s0 = Math.min(s, 0.001); this.near = null; this.pass = false; }
    for (const e of E.bounces || []) if (e.t > this.s0 && e.t <= s && e.speed > 0.7) this.at(surfaceAt(e.x, e.y) === 'grass' ? 'turf' : 'hop', [e.x, e.y, 0.05], { g: clamp(0.25 + e.speed / 9, 0.2, 1.2) }); const w = E.wall || E.hitPole; if (w && w.t > this.s0 && w.t <= s) this.at('wall', [w.x, w.y, w.h || 1], { g: 1.1 }); for (const h of B.tr.past?.hits || []) if (h.t > this.s0 && h.t <= s && h.v > 1.5) this.at(h.k === 'ground' ? 'turf' : 'wall', [h.x, h.y, h.h], { g: clamp(0.3 + h.v / 16, 0.3, h.k === 'sign' ? 1.5 : 1.2), k: h.k === 'seat' ? 1.25 : h.k === 'sign' ? 0.8 : 1 });
    const a = sampleAt(B.tr, s), b = sampleAt(B.tr, s + 0.02); this.fast = Math.hypot(b.x - a.x, b.y - a.y, b.h - a.h) / 0.02; this.s0 = s;
    if (!this.pass && this.me && this.fast > 9) { // 0.22초 앞을 내다보고, 가장 가까워지는 순간에 맞춰 소리를 냄
      const C = this.cam.position, d = (t) => { const q = sampleAt(B.tr, t); return Math.hypot(q.x - C.x, q.h - C.y, -q.y - C.z); }, h = 0.23 * Math.max(v, 0.05), d1 = d(s + h), d0 = d(s + h - 0.012), d2 = d(s + h + 0.012); if (d1 <= d0 && d1 <= d2 && d1 < 3.2) { this.pass = true; const q = sampleAt(B.tr, s + h), g = clamp(this.fast / 34, 0.2, 1.1) * (d1 < 1.5 ? 1 : 0.6); this.at('hiss', [q.x, q.y, q.h], { g }); } }
  }
  // 발: 땅에 닿는 순간마다
  feet(cast, P, dt) {
    for (const [o, x] of cast.map) {
      const me = x === this.me, S = this.st.get(x) || this.st.set(x, { c: 3, l: 0, r: 0 }).get(x), ct = x.ct ?? 3, up = ct & ~S.c; S.c = ct; S.l += dt; S.r += dt; if (!up) continue; const v = Math.hypot(o.vx, o.vy), act = !!o.act; if (v < 0.5 && !act) continue; const f = up & 1 ? 'l' : 'r'; if (S[f] < 0.15) continue; S[f] = 0;
      const C = this.cam.position; if (!me && (!this.me || Math.hypot(o.x - C.x, -o.y - C.z) > 15)) continue; this.at(surfaceAt(o.x, o.y) === 'grass' ? 'grass' : 'dirt', [o.x, o.y, 0.05], { g: act && v < 1 ? 0.4 : clamp(0.22 + v / 8, 0.2, 1.05), k: 1.06 - clamp(v / 60, 0, 0.12), mine: me });
    }
  }
  // 느린 순간: 소리가 물속처럼 먹먹해지고 심장이 뜀
  mood(g, dt, v) {
    const c = this.ctx, live = g.mode === 'live' && !!this.me, slow = live && v < 0.42; if (slow !== this.dim) { this.dim = slow; for (const f of [this.slow, this.cs]) f.frequency.setTargetAtTime(slow ? 950 : 19000, c.currentTime, slow ? 0.05 : 0.09); if (slow) { this.raw('dip', this.ui_, 0.55); this.beat = 0.25; } }
    if (slow && g.asked) { this.beat -= dt; if (this.beat <= 0) { const k = clamp(g.think / 3, 0, 1); this.raw('heart', this.ui_, 0.55 + 0.25 * k, 1 + 0.08 * k); this.beat = 0.98 - 0.32 * k; } }
  }
}
