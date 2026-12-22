// 경기 화면 위 글과 단추: 점수판, 할 일, 베이스 판, 판정 자막, 다시 보기, 결과.
import * as THREE from 'three';
import { B, BAG, BASE_KO, NAME } from '../sim/base.js';

const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }, esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
export const STAR = '<svg viewBox="0 0 40 40"><path d="M20 3l5.2 11 12 1.6-8.8 8.3 2.2 11.9L20 30l-10.6 5.8 2.2-11.9L2.8 15.6l12-1.6z"/></svg>';
const T = { away: { name: '울브스', c: '#c9203c' }, home: { name: '웨이브스', c: '#2b57c4' } }, P0 = 134, PR = 98, PI_ = 50, v3 = new THREE.Vector3();
// 경기장 좌표 → 베이스 판(홈이 아래)
const padXY = (x, y, R = PI_) => { const k = R / (B * Math.SQRT1_2), u = (x + y) * Math.SQRT1_2 - B * Math.SQRT1_2, v = (x - y) * Math.SQRT1_2; return [P0 + v * k, P0 - u * k]; };
export const diamond = (bases, o = {}) => `<svg class="dia" viewBox="0 0 66 62"><g transform="translate(33 ${o.dy ?? 33})">${[[15, -1], [0, -16], [-15, -1]].map(([x, y], i) => `<rect class="${bases[i] ? 'on' : ''}" x="-8.5" y="-8.5" width="17" height="17" transform="translate(${x} ${y}) rotate(45)"/>`).join('')}</g></svg>`;

export class Hud {
  constructor(root) {
    this.root = root; this.on = null; this.labs = new Map(); this.W = 1; this.H = 1; const $ = (h) => root.appendChild(el(h));
    this.bug = $(`<div class="bug" hidden><div class="teams"><div class="row away" style="--c:${T.away.c}"><i></i><b>${T.away.name}</b><em>0</em></div><div class="row home" style="--c:${T.home.c}"><i></i><b>${T.home.name}</b><em>0</em></div></div><div class="inn"><em>1</em><small>회초</small></div><div class="d"></div><div class="bso"><p class="b">B<i></i><i></i><i></i></p><p class="s">S<i></i><i></i></p><p class="o">O<i></i><i></i></p></div></div>`);
    this.cueEl = $('<div class="cue" hidden><span></span><b></b></div>'); this.slow = $('<div class="slow"></div>'); this.box = $('<div></div>'); this.box.style.inset = 0; this.pad = this.makePad(); this.acts = $('<div class="acts" hidden></div>'); this.callsEl = $('<div class="calls" hidden></div>'); this.stick = $('<div class="stick" hidden><i></i></div>'); this.edge = $('<div class="edge" hidden><svg viewBox="0 0 46 46"><circle cx="23" cy="23" r="13" fill="#fff"/><path d="M14 17c5 4 5 9 0 13M32 17c-5 4-5 9 0 13" fill="none" stroke="#d4342c" stroke-width="2"/><path class="a" d="M23 1l8 8H15z" fill="#fff"/></svg></div>'); this.layer = $('<div></div>'); this.layer.style.inset = 0; this.move = $('<div class="hintmove" hidden><div class="keys"><b>W</b><b>A</b><b>S</b><b>D</b></div><span>움직이기</span></div>');
    root.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b) { this.on?.(b.dataset.a, b.dataset.v ? (isNaN(b.dataset.v) ? b.dataset.v : +b.dataset.v) : undefined); b.blur(); } });
    // 경기 중 단추는 눌린 순간 바로 듣게
    root.addEventListener('pointerdown', (e) => { const b = e.target.closest('[data-p]'); if (b) { e.preventDefault(); this.on?.(b.dataset.p, b.dataset.v ? (isNaN(b.dataset.v) ? b.dataset.v : +b.dataset.v) : undefined); } });
  }
  makePad() {
    const S = (k) => padXY(...BAG[k], PR), p = [[0, 0], [B, 0], [B, B], [0, B]].map((q) => padXY(...q).map((n) => n.toFixed(1)).join(' ')).join('L'), e = this.root.appendChild(el(`<div class="pad" hidden><svg viewBox="0 0 268 268"><circle class="back" cx="134" cy="134" r="128"/><path class="path" d="M${p}Z"/><circle class="time" cx="134" cy="134" r="130" pathLength="100" stroke-dasharray="100 100" transform="rotate(-90 134 134)"/></svg>${[1, 2, 3, 4].map((k) => { const [x, y] = S(k); return `<button class="k${k}" data-p="base" data-v="${k}" style="left:${x}px;top:${y}px" aria-label="${BASE_KO[k]}"><span>${BASE_KO[k]}</span><kbd>${k}</kbd></button>`; }).join('')}<div class="dots"></div></div>`)), dots = e.querySelector('.dots'), pool = [];
    const btn = [...e.querySelectorAll('button')], ring = e.querySelector('.time');
    return { e, show: (m) => { e.hidden = !m; e.classList.toggle('view', m === 'view'); }, select: (k) => btn.forEach((b, i) => b.classList.toggle('on', i + 1 === k)), big: (v) => e.classList.toggle('zoom', !!v), time: (v) => ring.setAttribute('stroke-dasharray', `${(v * 100).toFixed(1)} 100`),
      dots: (L) => { L.forEach((d, i) => { const n = (pool[i] ||= dots.appendChild(el('<div class="dot"></div>'))), [x, y] = padXY(d.x, d.y); n.hidden = false; const c = 'dot ' + d.k; if (n.className !== c) n.className = c; n.style.transform = `translate(${Math.max(4, Math.min(264, x)).toFixed(1)}px,${Math.max(4, Math.min(264, y)).toFixed(1)}px)`; }); for (let i = L.length; i < pool.length; i++) pool[i].hidden = true; } };
  }
  size(w, h) { this.W = w; this.H = h; }
  touch(v) { this.root.classList.toggle('touch', !!v); }
  score(s) { const q = (c) => this.bug.querySelector(c); q('.away em').textContent = s.score.away; q('.home em').textContent = s.score.home; q('.away').classList.toggle('at', s.half === 'top'); q('.home').classList.toggle('at', s.half === 'bottom'); q('.inn em').textContent = s.inning; q('.inn small').textContent = s.half === 'top' ? '회초' : '회말'; q('.d').innerHTML = diamond(s.bases); for (const [c, n] of [['b', s.balls], ['s', s.strikes], ['o', s.outs]]) this.bug.querySelectorAll('.' + c + ' i').forEach((x, i) => x.classList.toggle('on', i < n)); }
  outs(n) { this.bug.querySelectorAll('.o i').forEach((x, i) => x.classList.toggle('on', i < n)); }
  prompt(text, tag) { this.cueEl.hidden = !text; if (!text) return; const b = this.cueEl.querySelector('b'); if (b.textContent !== text) { b.textContent = text; this.cueEl.classList.remove('pop'); void this.cueEl.offsetWidth; this.cueEl.classList.add('pop'); } if (tag) this.cueEl.querySelector('span').textContent = tag; }
  buttons(L, alone) { this.acts.hidden = !L?.length; this.acts.classList.toggle('alone', !!alone); if (L) this.acts.innerHTML = L.map((b) => `<button class="act ${b.c || ''}" data-p="${b.a}"${b.v ? ` data-v="${b.v}"` : ''}>${b.t}${b.k ? `<kbd>${b.k}</kbd>` : ''}</button>`).join(''); }
  calls(L) { this.callsEl.hidden = !L; if (L) this.callsEl.innerHTML = L.map((b) => `<button class="act ${b.c || ''}" data-p="call" data-v="${b.v}">${b.t}${b.k ? `<kbd>${b.k}</kbd>` : ''}</button>`).join(''); }

  brief(s) {
    this.clear(); this.bug.hidden = false; const st = { outs: 0, bases: [], ...s.state }; this.cueEl.querySelector('span').textContent = s.tag;
    this.panel = this.root.appendChild(el(`<div class="brief"><div><div class="who">${esc(s.who || s.tag)}</div><h1>${esc(s.title)}</h1><p>${s.text}</p></div><div class="go"><div class="now"><div>${st.outs ? st.outs + '아웃' : '노아웃'}<b>${where(st.bases)}</b></div>${diamond(st.bases)}</div><button class="big" data-a="start">뛰기<kbd>Enter</kbd></button></div></div>`)); this.bug.hidden = true;
  }
  play(s) {
    this.panel?.remove(); this.panel = null; this.bug.hidden = false; const u = s.user; this.pad.select(0); this.pad.big(false); this.pad.show(u.F ? 'pick' : u.R && u.R !== 'B' ? 'view' : null); this.move.hidden = !(u.F && u.F !== 1 && u.F !== 2) || this.root.classList.contains('touch'); this.move.style.opacity = 1;
    if (u.F && u.F > 2) this.buttons([{ a: 'dive', t: '다이빙', k: 'Space', c: 'dim' }]); else if (u.R && u.R !== 'B') this.buttons([{ a: 'back', t: '돌아가기', k: 'E' }, { a: 'stop', t: '멈추기', k: 'Q', c: 'dim' }, { a: 'go', t: '다음 베이스로', k: 'Space', c: 'hot' }]); else this.buttons(null); this.calls(s.callSet || null);
  }
  clear() { this.panel?.remove(); this.panel = null; this.prompt(null); this.pad.show(null); this.buttons(null); this.calls(null); this.stick.hidden = true; this.slow.classList.remove('on'); this.layer.innerHTML = ''; this.move.hidden = true; this.edge.hidden = true; for (const e of this.labs.values()) e.remove(); this.labs.clear(); this.box.innerHTML = ''; this.bug.hidden = true; this.rep = null; }
  decide(q) { const on = !!q; this.slow.classList.toggle('on', on); this.pad.big(on); if (on) this.prompt(q); this.pad.time(1); }
  timer(v) { this.pad.time(Math.max(0, v)); }
  banner(t, sub = '', c = '') { this.layer.querySelector('.call')?.remove(); const e = this.layer.appendChild(el(`<div class="call ${c}"><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</div>`)); clearTimeout(this.bt); this.bt = setTimeout(() => e.remove(), 1750); }
  event(e, g) {
    const s = g.sit; if (e.k === 'out' && s.user.U === undefined) { this.outs(e.outs); } if (e.k === 'call' && e.clip && (s.user.U === undefined)) { const n = e.who ? NAME[e.who] : ''; if (e.voice === 'out') this.banner('아웃', e.base ? `${BASE_KO[e.base]}에서 ${n} 아웃` : n ? n + ' 아웃' : ''); else if (e.voice === 'safe') this.banner('세이프', e.base ? `${BASE_KO[e.base]}에서 ${n} 세이프` : '', 'safe'); else if (e.voice === 'infieldfly') this.banner('인필드 플라이', '타자는 바로 아웃', 'note'); else if (e.voice === 'foul') this.banner('파울', '', 'note'); else if (e.voice === 'balk') this.banner('보크', '주자는 한 베이스씩 나아감', 'note'); else if (e.voice === 'strike3') this.banner('삼진', ''); }
    if (e.k === 'dead' && e.why === 'home_run') this.banner('홈런', '', 'note');
  }
  // 세상 좌표에 붙는 이름표
  label(id, text, p, cam, cls = '') { let e = this.labs.get(id); if (!e) { e = this.box.appendChild(el('<div class="lab"></div>')); this.labs.set(id, e); } if (!p) { e.hidden = true; return; } v3.set(p[0], p[2], -p[1]).project(cam); const vis = v3.z < 1 && Math.abs(v3.x) < 1.05 && Math.abs(v3.y) < 1.05; e.hidden = !vis; if (!vis) return; if (e.textContent !== text) e.textContent = text; const c = 'lab ' + cls; if (e.className !== c) e.className = c; e.style.transform = `translate(${((v3.x * 0.5 + 0.5) * this.W).toFixed(1)}px,${((0.5 - v3.y * 0.5) * this.H).toFixed(1)}px) translate(-50%,-100%)`; }
  frame(g, dt) {
    const P = g.play, cam = g.S.cam, u = g.sit.user, me = g.body, live = g.mode === 'live' && P.phase === 'live', off = P.state.half === 'top' ? '' : 'home'; if (g.mode === 'brief') return;
    if (!this.pad.e.hidden) { const L = P.R.filter((r) => !r.out && !r.done && !r.box).map((r) => ({ x: r.b.x, y: r.b.y, k: u.R === r.id ? 'me' : off })); if (me && u.F) L.push({ x: me.x, y: me.y, k: 'me' }); if (live) { const b = g.S.cast.ballP || P.ballAt(); L.push({ x: b[0], y: b[1], k: 'ball' }); } this.pad.dots(L); }
    const show = live && (g.asked || g.level === 0) && !P.dead; for (const k of [1, 2, 3, 4]) this.label('b' + k, BASE_KO[k], show && u.U === undefined ? [BAG[k][0], BAG[k][1], 0.75] : null, cam, 'base'); for (const r of P.R) this.label(r.id, NAME[r.id] === '타자' ? '타자 주자' : NAME[r.id], show && u.F && !r.out && !r.done && !r.box ? [r.b.x, r.b.y, 2.15] : null, cam, 'run ' + off);
    const s = g.in.stick; this.stick.hidden = !s; if (s) { this.stick.style.left = s.x0 + 'px'; this.stick.style.top = s.y0 + 'px'; this.stick.firstElementChild.style.transform = `translate(${s.x * 38}px,${-s.y * 38}px)`; } if (P.input.move) this.move.style.opacity = 0;
    // 공이 화면 밖이면 가장자리에 방향을 알림
    const b = live && P.ball.mode === 'live' && u.U === undefined ? g.S.cast.ballP : null; let ed = false; if (b) { v3.set(b[0], b[2], -b[1]).applyMatrix4(cam.matrixWorldInverse); const z = v3.z, x = v3.x, y = v3.y; v3.applyMatrix4(cam.projectionMatrix); if (z > 0 || Math.abs(v3.x) > 0.98 || Math.abs(v3.y) > 0.98) { ed = true; const a = Math.atan2(y, x), R = Math.min(this.W, this.H) * 0.36; this.edge.style.left = this.W / 2 + Math.cos(a) * R * 1.5 + 'px'; this.edge.style.top = this.H / 2 - Math.sin(a) * R + 'px'; this.edge.querySelector('.a').setAttribute('transform', `rotate(${90 - (a * 180) / Math.PI} 23 23)`); } } this.edge.hidden = !ed;
    if (live && !g.asked) this.liveCue(g);
  }
  liveCue(g) {
    const P = g.play, u = g.sit.user, me = g.body; if (P.dead || P.endAt) return; if (u.F) { const G = P.guide, k = me.throwing?.k || P.input.base; if (P.holder === me && !me.throwing) this.prompt(k ? `${BASE_KO[k]}로 던져요` : '던질 베이스를 골라요'); else if (me.throwing || g.thrown) this.prompt(null); else if (G?.kind === 'ball') this.prompt(G.air ? '공이 떨어질 곳으로 달려요' : '공이 오는 길 앞으로 가요'); else if (G?.kind === 'base') this.prompt(`${BASE_KO[G.base]}를 밟고 공을 받을 준비를 해요`); else if (G?.kind === 'cut') this.prompt('외야에서 오는 공을 이어 받으러 가요'); }
    else if (u.R && u.R !== 'B' && g.sit.liveCue) this.prompt(g.sit.liveCue(P)); }
  called() {}

  replay(res, D) { this.clear(); const e = (this.rep = el(`<div class="bars"><div class="rtag"><b>다시 보기</b></div><div class="race" hidden></div><button class="quiet skip" data-a="skip" style="position:absolute;background:var(--ink)">건너뛰기</button></div>`)); this.layer.appendChild(e); const t = e.querySelector('.rtag'); t.style.position = e.querySelector('.race').style.position = 'absolute'; }
  replayFrame(D, g) {
    const e = this.rep; if (!e) return; const r = D.race, q = e.querySelector('.race'), s = D.shot; if (!r || !s || s.cam !== 'base' || D.t < Math.min(r.ballT, r.footT) - 0.001) { q.hidden = true; return; } if (!q.hidden) return; const d = r.footT - r.ballT, ball = d > 0, a = r.tag ? '태그' : '공', n = NAME[r.who] === '타자' ? '타자의 발' : NAME[r.who] + '의 발'; q.innerHTML = `<div class="${ball ? 'win' : ''}"><b>${a}</b>${ball ? '먼저' : '늦음'}</div><div class="gap"><b>${Math.abs(d).toFixed(2)}<u>초</u></b>차이</div><div class="${ball ? '' : 'win'}"><b>${n}</b>${ball ? '늦음' : '먼저'}</div>`; q.hidden = false;
  }
  result(r, s) {
    this.clear(); this.panel = this.root.appendChild(el(`<div class="res"><div class="st" aria-label="별 ${r.stars}개">${[1, 2, 3].map((i) => `<span class="${i <= r.stars ? 'on' : ''}">${STAR}</span>`).join('')}</div><h2>${r.title}</h2><p class="why">${r.why}</p>${r.table ? `<table>${r.table.map((x) => `<tr class="${x.me ? 'me' : ''}"><td>${x.name}</td><td>${x.text}</td></tr>`).join('')}</table>` : ''}${r.rule || s.rule ? `<div class="rule"><h3>${esc((r.rule || s.rule).name)}</h3>${(r.rule || s.rule).text}</div>` : ''}<div class="foot"><button class="big" data-a="next">다음 상황<kbd>Enter</kbd></button><button class="quiet" data-a="again">다시 하기</button><button class="quiet" data-a="quit">나가기</button></div></div>`));
  }
}
export const where = (b) => { const L = [1, 2, 3].filter((k) => b[k - 1]); return !L.length ? '주자 없음' : L.length === 3 ? '주자 만루' : '주자 ' + L.map((k) => k + '루').join('·'); };
