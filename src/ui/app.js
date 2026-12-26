// 메뉴와 경기를 오가는 틀: 첫 화면(타순표), 자리 지도, 규칙 9이닝, 타격장과 투구장, 내 선수, 설정, 잠깐 멈춤.
import * as THREE from 'three';
import { ALL, byId, deal } from '../game/sits/index.js';
import { COURSE, SPOTS, ROLE, spotOf, inningOf } from '../game/course.js';
import { Match, POS } from '../game/match.js';
import { UmpMatch } from '../game/umpmatch.js';
import { LENGTHS, SoloMatch } from '../game/solo.js';
import { ARSENAL, SLOTS, bendIcon, cleanArms, pitchName } from '../game/arms.js';
import { PITCHES, PITCH_ORDER } from '../play/pitches.js';
import { Backdrop } from '../game/backdrop.js';
import { born, nameOf, numOf, rename } from '../game/roster.js';
import { IDS } from '../game/league.js';
import { jo } from '../game/why.js';
import { cleanName, cleanNum } from './store.js';
import { STAR } from './hud.js';
import { CareerPages } from './career.js';
import { landOf } from '../game/world.js';

// 경기마다 다른 상대: 아홉 구단 가운데 하나와 그 팀의 선발 다섯 명 가운데 하나
const anyFoe = () => ({ id: IDS[1 + Math.floor(Math.random() * (IDS.length - 1))], turn: Math.floor(Math.random() * 5) });

const el = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstElementChild; }, V = new THREE.Vector3();
const CAGE = ['x-bat', 'x-derby', 'x-pitch'], LEVEL = ['쉬움', '보통', '어려움'], STEP = ['', '기본', '응용', '도전'];
const stars = (n) => `<i class="stars" aria-label="${n < 0 ? '아직 하지 않음' : `별 ${n}개`}">${[0, 1, 2].map((i) => `<span class="${i < n ? 'on' : ''}">${STAR}</span>`).join('')}</i>`;
const seg = (id, L, v) => `<div class="seg" role="group">${L.map(([k, t]) => `<button data-set="${id}" data-v="${k}" aria-pressed="${k === v}" class="${k === v ? 'on' : ''}">${t}</button>`).join('')}</div>`;

// 하다가 멈춘 경기가 어디까지 갔는지: '5회말 3 : 4'
const at = (M) => `${M.st.inning}회${M.st.half === 'top' ? '초' : '말'} ${M.st.score.away} : ${M.st.score.home}`;
// 내 경기에서만 고를 수 있는 자리: 한 경기를 심판으로 뜀
const JUDGE = { name: '심판', text: '주심으로 볼과 스트라이크를 가리다가, 아슬아슬한 플레이가 나오면 그 베이스의 심판이 돼요.' };

// 지나온 화면들. 보통은 브라우저의 '뒤로'와 함께 움직이고, 다른 페이지 안에 담겨 있을 때는(미리 보기 따위) 바깥 페이지가 넘어가지 않게 스스로만 기억함
class Trail {
  constructor(go) { this.go = go; this.n = 0; this.own = window.top !== window ? [] : null; if (!this.own) addEventListener('popstate', (e) => { this.n = e.state?.n || 0; go(e.state || { s: 'home' }); }); }
  put(s) { s.n = this.n; if (this.own) this.own[this.n] = s; else history.replaceState(s, ''); }
  add(s) { this.n++; if (!this.own) s.n = this.n, history.pushState(s, ''); else this.put(s); }
  back() { if (!this.n) return this.go({ s: 'home' }); if (this.own) this.go(this.own[--this.n]); else history.back(); }
}

export class App {
  constructor({ root, game, hud, store, sound, stage }) {
    Object.assign(this, { root, game, hud, store, sound, stage, back: new Backdrop(game), scr: null, args: {}, run: null, held: false });
    game.onAct = (a, v) => this.act(a, v); game.onResult = (r, s) => this.result(r, s); game.onMatch = (r, M) => { if (r.career) this.careerDone(r, M); store.match(r); }; game.onHalf = (M, X) => { const f = (X.state.inning - 1) / Math.max(1, M.N - 1); this.sky((M.career && landOf(M.C).sky) || (f < 0.4 ? 'day' : f < 0.7 ? 'dusk' : 'night')); };   // 하늘이 '자동'이면 낮에 시작해 밤에 끝남
    game.onView = (b) => { store.opt.backs = b; store.save(); }; hud.nextName = () => this.nextName();
    root.addEventListener('click', (e) => this.click(e)); for (const k of ['input', 'compositionend', 'change']) root.addEventListener(k, (e) => this.typed(e)); root.addEventListener('submit', (e) => { e.preventDefault(); this.go('home'); });
    addEventListener('keydown', (e) => this.key(e), true); this.trail = new Trail((s) => { if (this.run) this.leave(false); s = this.to || s; this.to = null; this.show(s.s, s.a || {}, false); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.pause(true); }); this.dress(); this.apply();
  }
  // 저장된 설정을 게임에 옮김
  apply() { const o = this.store.opt; this.game.level = o.level; this.game.films = o.film !== false; this.game.arms = cleanArms(o.arms); if (this.run?.solo && this.game.M) this.game.M.level = o.level; this.game.backs = { ...o.backs }; this.sound?.volume?.(o.sfx, o.voice, o.tune, o.crowd, o.talk); if (this.game.talk) { this.game.talk.on = o.talk > 0; if (!o.talk) this.game.talk.clear(); } this.onLook?.(o.look); }
  // 내 이름과 등번호를 입힘. d: 연습 상황(내가 맡은 자리의 선수가 나). 없으면 내 자리의 우리 팀 선수
  dress(d = null) {
    if (this.inCareer()) return this.careerDress();
    const m = this.store.me, o = {}, u = d?.user; if (m.name) o.name = m.name; if (m.num !== '') o.num = +m.num; let at = ['home', m.pos - 1];
    if (u?.F || u?.R) { const def = d.state.half === 'top' ? 'home' : 'away', k = u.R && u.R !== 'B' ? +u.R[1] : 0; at = u.F ? [def, u.F === 1 ? d.cast?.P ?? 0 : u.F - 1] : [def === 'home' ? 'away' : 'home', d.cast?.[u.R] ?? ((d.order ?? 3) + 9 - k) % 9]; }
    rename(...at, Object.keys(o).length ? o : null);
  }
  sky(k) { const o = this.store.opt.sky, t = o === 'auto' ? k : o; if ((this.stage.park.next || this.stage.park.time) !== t) return this.stage.park.setTime(t, this.stage.r, this.stage.scene); }

  // ── 화면 바꾸기 ──
  go(s, a = {}) { this.show(s, a, true); }
  show(s, a = {}, push = false) {
    if (this.sound?.cheer?.on?.demo) this.sound.cheer.stop(0.2); this.game.talk?.clear();
    this.scr = s; this.league(); this.dress(); this.args = a; this.pins = null; const f = this['s_' + s]; this.root.innerHTML = ''; this.root.hidden = false; this.root.className = 'app at-' + s; f.call(this, a); this.trail[push ? 'add' : 'put']({ s, a }); this.sound?.scene?.('menu'); const b = this.root.querySelector('[data-first]') || this.root.querySelector('nav button, .sits button'); if (this.keyed) b?.focus({ preventScroll: true });
  }
  html(h) { this.root.appendChild(el(h)); this.fresh(); this.bandK = null; }
  bar(t, sub = '') { return `<header class="bar"><button class="back" data-back aria-label="뒤로"><svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8"/></svg></button><h2>${t}</h2>${sub}</header>`; }

  s_home() {
    this.sky('dusk'); this.back.side(0.19); this.back.show('play'); const S = this.store, R = S.rec, all = COURSE.flatMap((c) => c.ids), n = all.filter((id) => S.star(id) > 0).length, d = S.d.best['x-derby'], me = S.me, i = me.pos - 1, M = this.saved(), wl = (r) => (r.g ? `${r.w}승 ${r.l}패${r.t ? ` ${r.t}무` : ''}` : '');
    // 큰 단추는 하나만: 키우던 선수가 있으면 그 선수로 이어서, 없으면 내 경기. 나머지는 두 갈래 차림표
    const go = !!S.d.car && !S.d.car.done, L = { match: ['내 경기', `${POS[me.pos]}로 경기를 직접 뛰어요`, wl(R)], career: ['커리어 모드', S.d.car ? this.careerSay() : '신인을 1군 스타로 키워요', ''], solo: ['나 홀로 9이닝', M ? `${at(M)}에서 멈췄어요` : '던지기도 치기도 모두 내가', M ? '' : wl(S.d.one)], cage: ['타격장과 투구장', '홈런 더비와 구종 열여섯 가지', d ? `홈런 ${d.v}개` : ''], course: ['규칙 9이닝', '쉬운 규칙부터 차례대로', n ? `${n} / ${all.length}` : ''], map: ['자리별 연습', '수비수, 주자, 심판이 되기', ''], class: ['규칙 교실', '설명 장면과 퀴즈', ''] }, main = go ? 'career' : 'match', [t, u] = L[main];
    const col = (h, ids) => `<div><h3>${h}</h3>${ids.map((k) => `<button data-go="${k}"><b>${L[k][0]}${L[k][2] ? `<i>${L[k][2]}</i>` : ''}</b><small>${L[k][1]}</small></button>`).join('')}</div>`;
    this.html(`<section class="home"><div class="brand"><h1>내가 뛴다</h1><p>직접 뛰면서 배우는 야구 규칙</p></div><button class="play" data-go="${main}" data-first><span><b>${go ? '이어서 뛰기' : t}</b><small>${u}</small></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4l9 8-9 8"/></svg></button><nav class="ways_" aria-label="차림표">${col('경기', [go ? 'match' : 'career', 'solo', 'cage'])}${col('규칙 배우기', ['course', 'map', 'class'])}</nav><footer><button class="mine" data-go="me"><em>${numOf('home', i)}</em><span><small>내 선수</small><b>${nameOf('home', i)}</b></span></button><button class="plain" data-go="set">설정</button><button class="plain" data-go="about">만든 이야기</button></footer></section>`);
  }
  s_class() { location.href = 'classroom.html'; }

  // 나 홀로 9이닝: 하던 경기를 이어서 하거나, 길이와 난이도와 던질 공을 골라 새로 시작함
  s_solo() {
    const S = this.store, o = S.opt, M = this.saved(), O = S.d.one, avg = O.ab ? (O.h / O.ab).toFixed(3).replace(/^0/, '') : ''; this.sky('day'); this.back.side(0.19); this.back.show('plate');
    this.html(`<section class="setting solo">${this.bar('나 홀로 9이닝')}<div class="rows"><p>우리 팀의 공은 모두 내가 던지고, 타석에도 모두 내가 서요. 다른 수비수와 먼저 나간 주자는 컴퓨터가 맡아요.</p>${M ? `<button class="big keep" data-solo="keep" data-first>이어서 하기<small>${at(M)}, ${M.first}이닝 경기</small></button>` : ''}<div class="set"><label>길이</label>${seg('len', LENGTHS.map((n) => [n, `${n}이닝`]), o.len)}</div><div class="set"><label>난이도</label>${seg('level', LEVEL.map((x, i) => [i, x]), o.level)}</div>${this.chips()}${M ? '<button class="quiet" data-solo="new">새로 시작</button>' : '<button class="big" data-solo="new" data-first>경기 시작<kbd>Enter</kbd></button>'}<p class="tip">${M ? '새로 시작하면 하던 경기는 지워져요.' : '9이닝은 30분 넘게 걸려요. 하다가 나가도 그 자리에서 이어서 할 수 있어요.'}${O.g ? ` 지금까지 ${O.w}승 ${O.l}패${O.t ? ` ${O.t}무` : ''}, 팀 타율 ${avg}, 잡은 삼진 ${O.k}개예요.` : ''}</p></div></section>`);
  }
  chips(short) { const L = this.game.arms.map(pitchName); return `<div class="set"><label>던질 공</label><button class="chips" data-go="arms" aria-label="던질 공 바꾸기"><span>${short ? `${L.slice(0, 2).join(', ')}${L.length > 2 ? ` 등 ${L.length}가지` : ''}` : L.map((t) => `<i>${t}</i>`).join('')}</span><b>바꾸기</b></button></div>`; }
  // 하다가 멈춘 경기. 없거나 읽을 수 없으면 null
  saved() { const d = this.store.d.solo; return d ? SoloMatch.load(d) : null; }
  // 던질 공 고르기: 열여섯 가지 가운데 여덟 가지까지. 뺀 자리에 새로 고른 공이 들어가므로 번호가 뒤섞이지 않음
  s_arms(a) {
    const L = this.game.arms, v = (this.pt = a.v && PITCHES[a.v] ? a.v : L[0]), p = PITCHES[v], full = a.full, touch = this.game.in.touch, tip = full ? '여덟 가지를 모두 골랐어요. 뺄 공을 두 번 눌러서 자리를 비워요.' : a.v && L.includes(v) && L.length > 2 ? `한 번 더 누르면 ${jo(pitchName(v), '을/를')} 빼요. 번호는 경기에서 ${touch ? '나오는 차례' : '누를 숫자'}예요.` : L.length < SLOTS ? `${L.length}가지를 골랐어요. 여덟 가지까지 고를 수 있어요.` : '여덟 가지를 골랐어요. 다른 공을 넣으려면 뺄 공을 두 번 눌러요.'; this.sky('day'); this.back.side(0.19); this.back.show('plate');
    this.html(`<section class="setting arsenal">${this.bar('던질 공 고르기')}<div class="rows"><div class="all">${PITCH_ORDER.map((t) => { const n = L.indexOf(t) + 1; return `<button data-arm="${t}" class="${n ? 'on' : ''} ${t === v ? 'now' : ''}" aria-pressed="${!!n}">${bendIcon(t)}<b>${pitchName(t)}</b>${n ? `<em>${n}</em>` : ''}</button>`; }).join('')}</div><div class="how"><h3>${bendIcon(v)}<span>${pitchName(v)}</span><em>${p.kmh}<u>km/h</u></em></h3><p>${p.how}</p></div><p class="tip ${full ? 'no' : ''}">${tip}</p><div class="two_"><button class="quiet" data-arm="base">처음대로</button><button class="big" data-back data-first>다 골랐어요</button></div></div></section>`);
  }
  armed(t) {
    let L = [...this.game.arms], full = false; if (t === 'base') { L = [...ARSENAL]; this.hole = null; t = this.pt; } else { const i = L.indexOf(t); if (i >= 0) { if (L.length > 2 && t === this.pt) { L.splice(i, 1); this.hole = i; } } else if (L.length < SLOTS) { L.splice(Math.min(this.hole ?? L.length, L.length), 0, t); this.hole = null; } else full = true; }
    this.store.set('opt', { arms: L }); this.apply(); const y = this.root.querySelector('section').scrollTop; this.show('arms', { v: t, full }); this.root.querySelector('section').scrollTop = y; this.root.querySelector(`[data-arm="${t}"]`)?.focus({ preventScroll: true });
  }

  // 자리 지도: 내 경기(mode: match)와 자리별 연습이 함께 씀
  s_match(a) { this.s_map({ ...a, mode: 'match' }); }
  s_map(a) {
    const m = a.mode === 'match', at = a.at || (m ? String(this.store.me.pos) : '6'), g = m ? 'field' : Object.keys(SPOTS).find((k) => SPOTS[k].L.includes(at)); this.sky('day'); this.at = at; this.grp = g; this.mode = m; this.aside(); this.back.show('map', { at });
    this.html(`<section class="map">${this.bar(m ? '어느 자리에서 뛸까요?' : '무엇이 되어 볼까요?', m ? '' : `<div class="tabs" role="tablist">${Object.entries(SPOTS).map(([k, x]) => `<button role="tab" data-tab="${k}" aria-selected="${k === g}" class="${k === g ? 'on' : ''}">${x.name}</button>`).join('')}</div>`)}<div class="pins"></div><aside class="spot"><div class="in"></div></aside></section>`); this.drawPins(); this.drawSpot();
  }
  sitsAt(t) { return ALL.filter((s) => s.role !== 'X' && spotOf(s) === t).sort((a, b) => a.level - b.level); }
  drawPins() {
    const box = this.root.querySelector('.pins'); box.innerHTML = ''; this.pins = (this.mode ? [...SPOTS.field.L, 'U0'] : SPOTS[this.grp].L).map((t) => { const L = this.sitsAt(t), e = el(`<button class="pin ${t === this.at ? 'on' : ''} ${this.mode ? { 2: 'l', U0: 'r' }[t] || '' : ''}" data-spot="${t}"><b>${this.mode && t === 'U0' ? JUDGE.name : ROLE[t].name}</b>${this.mode ? '' : `<i>${L.map((s) => `<u class="${this.store.star(s.id) > 0 ? 'on' : ''}"></u>`).join('')}</i>`}</button>`); box.appendChild(e); return [t, e]; });
  }
  drawSpot() {
    const t = this.at, um = this.mode && t === 'U0', r = um ? JUDGE : ROLE[t], box = this.root.querySelector('.spot'), o = this.store.opt; this.root.querySelectorAll('.pin').forEach((e) => e.classList.toggle('on', e.dataset.spot === t));
    const head = `<div class="who"><em>${/^\d/.test(t) ? t : t[0] === 'U' ? '심' : t[0] === 'R' ? t[1] : '타'}</em><h3>${r.name}</h3></div><p>${r.text}</p>`;
    box.querySelector('.big')?.remove(); box.querySelector('.in').innerHTML = this.mode ? `${head}<div class="set"><label>길이</label>${seg('innings', [[3, '3이닝'], [5, '5이닝']], o.innings)}</div><div class="set"><label>난이도</label>${seg('level', LEVEL.map((x, i) => [i, x]), o.level)}</div>${t === '1' ? this.chips(true) : ''}<p class="tip">${um ? '틀린 판정은 비디오 판독으로 바로잡아요. 판정할 일이 없는 타석은 중계 화면으로 빠르게 지나가요.' : '내게 오는 공과 내 타석, 내 주루만 직접 해요. 나머지는 중계 화면으로 빠르게 지나가요.'}</p>` : `${head}<ul class="sits">${this.sitsAt(t).map((s) => this.row(s)).join('')}</ul>`; if (this.mode) box.appendChild(el('<button class="big" data-start data-first>경기 시작<kbd>Enter</kbd></button>'));
  }
  row(s, who = false) { return `<li><button data-sit="${s.id}">${who ? `<em>${ROLE[spotOf(s)].name}</em>` : ''}<b>${s.title}</b>${who ? '' : `<small>${STEP[s.level]}</small>`}${stars(this.store.star(s.id))}</button></li>`; }

  // 규칙 9이닝: 점수판처럼 회마다 모은 별을 보여 줌
  s_course(a) {
    const S = this.store, next = COURSE.findIndex((c) => c.ids.some((id) => S.star(id) < 1)), k = (this.k = a.k ?? (next < 0 ? 0 : next)), c = COURSE[k], go = c.ids.find((id) => S.star(id) < 1) || c.ids[0], all = COURSE.flatMap((x) => x.ids); this.sky('day'); this.back.side(0); this.back.show('plate');
    this.html(`<section class="course">${this.bar('규칙 9이닝')}<table class="nine"><tr><th></th>${COURSE.map((_, i) => `<th>${i + 1}</th>`).join('')}<th>모두</th></tr><tr><th>모은 별</th>${COURSE.map((x, i) => { const n = S.sum(x.ids), full = n === x.ids.length * 3; return `<td><button data-inn="${i}" class="${i === k ? 'on' : ''} ${full ? 'full' : ''}" aria-label="${i + 1}회, 별 ${n}개">${n || (x.ids.some((id) => S.star(id) >= 0) ? 0 : '·')}</button></td>`; }).join('')}<td class="sum">${S.sum(all)}</td></tr></table><div class="inn"><div><h3><em>${k + 1}회</em>${c.title}</h3><p>${c.text}</p><button class="big" data-sit="${go}" data-first>${S.star(go) < 0 && go === c.ids[0] ? '시작하기' : S.star(go) < 1 ? '이어서 하기' : '다시 하기'}<kbd>Enter</kbd></button></div><ol class="sits">${c.ids.map((id) => this.row(byId(id), true)).join('')}</ol></div></section>`);
  }
  s_cage() {
    const B = this.store.d.best, say = { 'x-bat': (b) => `가장 먼 타구 ${b.v}m`, 'x-derby': (b) => `홈런 ${b.v}개`, 'x-pitch': (b) => `미트에 꽂은 공 ${b.v}개` }; this.sky('day'); this.back.side(0.2); this.back.show('plate');
    this.html(`<section class="cage">${this.bar('타격장과 투구장')}<nav class="lineup">${CAGE.map((id, i) => { const s = byId(id); return `<button data-sit="${id}" ${i ? '' : 'data-first'}><em>${i + 1}</em><span><b>${s.who}</b><small>${['공 열 개를 마음껏 쳐요', '담장을 몇 번 넘길 수 있을까요?', '투구 폼과 구종을 골라 던져요'][i]}</small></span><i>${B[id] ? say[id](B[id]) : ''}</i></button>`; }).join('')}</nav></section>`);
  }
  s_me() {
    const m = this.store.me, B = born('home', m.pos - 1), R = this.store.rec, U = this.store.d.ump, avg = R.ab ? (R.h / R.ab).toFixed(3).replace(/^0/, '') : '-', T = [['경기', R.g, R.g ? `${R.w}승 ${R.l}패${R.t ? ` ${R.t}무` : ''}` : ''], ['타율', avg, R.ab ? `${R.ab}타수 ${R.h}안타` : ''], ['홈런', R.hr], ['타점', R.rbi], ['도루', R.sb], ['잡아낸 아웃', R.outs], ...(U.g ? [['심판', Math.round((U.ok / Math.max(1, U.n)) * 100) + '%', `${U.g}경기, 판정 ${U.n}개`]] : [])]; this.sky('day'); this.back.side(0.18); this.back.show('me', { at: String(m.pos) });
    this.html(`<section class="mypage">${this.bar('내 선수')}<form autocomplete="off"><div class="two"><label>이름<input name="name" maxlength="5" value="${m.name}" placeholder="${B.name}" enterkeyhint="done"></label><label>등번호<input name="num" maxlength="2" inputmode="numeric" value="${m.num}" placeholder="${B.num}" enterkeyhint="done"></label></div><div class="set"><label>주로 뛰는 자리</label>${seg('pos', [1, 2, 3, 4, 5, 6, 7, 8, 9].map((p) => [p, POS[p]]), m.pos)}</div><div class="set"><label>타석</label>${seg('left', [[false, '오른손 타자'], [true, '왼손 타자']], m.left)}</div><dl>${T.map(([a, b, c]) => `<div><dt>${a}</dt><dd>${b}${c ? `<small>${c}</small>` : ''}</dd></div>`).join('')}</dl><p class="tip">이름과 기록은 이 기기에만 남아요.</p></form></section>`);
  }
  setRows() { const o = this.store.opt, V5 = [[0, '끔'], [0.4, '작게'], [0.8, '보통'], [1.2, '크게']]; return `<div class="set"><label>난이도</label>${seg('level', LEVEL.map((x, i) => [i, x]), o.level)}</div><div class="set"><label>타격음</label>${seg('sfx', V5, o.sfx)}</div><div class="set"><label>빠밤 소리</label>${seg('tune', V5, o.tune)}</div><div class="set"><label>심판 목소리</label>${seg('voice', V5.map(([v, t]) => [v === 0.8 ? 0.9 : v, t]), o.voice)}</div><div class="set"><label>관중과 응원가</label>${seg('crowd', V5, o.crowd)}</div><div class="set"><label>중계 해설</label>${seg('talk', V5.map(([v, t]) => [v === 0.8 ? 0.9 : v, t]), o.talk)}</div><div class="set"><label>화면</label>${seg('look', [['auto', '자동'], ['low', '가볍게'], ['mid', '보통'], ['high', '곱게']], o.look)}</div><div class="set"><label>타구 컷씬</label>${seg('film', [[true, '켜기'], [false, '끄기']], o.film)}</div><div class="set"><label>하늘</label>${seg('sky', [['auto', '자동'], ['day', '낮'], ['dusk', '노을'], ['night', '밤']], o.sky)}</div>`; }
  s_set() { this.back.side(0.19); this.back.show('play'); this.html(`<section class="setting">${this.bar('설정')}<div class="rows">${this.setRows()}<button class="plain wipe" data-wipe>별과 기록 지우기</button></div></section>`); }
  s_about() {
    this.back.side(0.19); this.back.show('play'); this.html(`<section class="about">${this.bar('만든 이야기')}<div class="rows"><p>규칙은 한국야구위원회(KBO) 공식 야구규칙을 바탕으로 쉽게 풀어 썼어요. 구단과 선수의 이름, 등번호, 기록은 2026시즌 KBO 리그의 실제 것이에요. 선수의 솜씨는 그 기록으로 셈했고, 투구 폼과 구종, 약한 공은 게임에 맞춰 정해서 실제와 달라요. 경기 결과와 이야기, 라이벌, 광고판은 모두 지어낸 것이에요. 학교에서 야구 규칙을 배우려고 만든 비상업 게임이고, KBO와 구단이 만들거나 허락한 게임이 아니에요.</p><h3>동작</h3><p>투구와 타격은 실제 선수의 움직임을 기록한 자료로 만들었어요. OpenBiomechanics Project(Driveline Baseball), CC BY-NC-SA 4.0. 이 동작을 고쳐 만든 자료에도 같은 조건이 붙고, 돈을 버는 일에는 쓸 수 없어요. 달리기와 걷기 등은 CMU Graphics Lab Motion Capture Database(mocap.cs.cmu.edu)를 썼어요.</p><h3>소리</h3><p>방망이와 글러브, 발소리는 소리가 나는 원리를 계산해서 만들고, Kenney와 rubberduck이 공개한 녹음(CC0)을 얇게 겹쳤어요. 심판의 목소리는 ElevenLabs로 만든 합성 음성이에요. 관중의 함성과 응원가도 셈해서 만든 소리이고, 노랫말과 가락은 이 게임에서 새로 지었어요. 중계석의 캐스터와 해설위원은 지어낸 인물이고, 목소리는 Supertone의 Supertonic 3로 만든 합성 음성이에요.</p><h3>몸과 글꼴</h3><p>사람의 몸은 MakeHuman(CC0)에서 시작해 유니폼과 장비를 새로 입혔어요. 글꼴은 SUIT, 검은고딕, Barlow Condensed, Graduate(OFL 1.1)와 Yellowtail(Apache 2.0)이에요. 화면은 three.js(MIT)로 그려요.</p></div></section>`);
  }

  // ── 경기로 ──
  enter() { this.root.hidden = true; this.root.innerHTML = ''; this.pins = null; this.back.stop(); this.sound?.scene?.('game'); }
  begin(run) { if (!this.run) this.trail.add({ s: this.scr, a: this.args }); this.run = run; this.hud.blink(); this.enter(); }
  // 상황 하나. L: 이어서 할 목록
  async sit(id, L, seed) { const s = byId(id); this.begin({ id, L, from: this.run?.from || { s: this.scr, a: this.args } }); this.sky('day'); this.pick ||= {}; const m = this.store.me; if (s.opts?.some((o) => o.id === 'left') && !this.pick[id]) this.pick[id] = { left: m.left ? 1 : 0 }; const d = deal(s, { seed, level: this.game.level, opt: this.pick[id] }); this.dress(d); this.game.load(d); }
  match(ump = this.run ? this.run.ump : this.at === 'U0') { const o = this.store.opt, m = this.store.me; this.begin({ match: true, ump, foe: anyFoe(), from: this.run?.from || { s: 'match', a: { at: ump ? 'U0' : String(m.pos) } } }); this.league(); const M = ump ? new UmpMatch({ level: o.level, innings: o.innings }) : new Match({ pos: m.pos, level: o.level, left: m.left, innings: o.innings }); this.dress(); this.game.startMatch(M); }
  // 나 홀로 경기. M: 이어서 할 경기(없으면 새 경기). 공 하나가 끝날 때마다 저장해 둠
  solo(M = null) {
    const o = this.store.opt, m = this.store.me, S = this.store; const f = anyFoe(); M ||= new SoloMatch({ foe: f.id, turn: f.turn, innings: o.len, me: m.pos, level: o.level, left: m.left }); M.level = this.game.level; M.onSave = (x) => { S.d.solo = x.done ? null : x.save(); S.save(); }; this.begin({ match: true, solo: true, foe: { id: M.teams.away[0], turn: M.teams.away[1] }, from: this.run?.from || { s: 'solo', a: {} } }); this.league(); this.dress(); this.game.startMatch(M);
  }
  // 경기에서 메뉴로. pop: 뒤로 가기를 눌러서 온 것이 아니면 기록을 한 칸 되돌림
  leave(pop = true) { const from = this.run?.from; this.run = null; this.closePause(); this.game.paused = false; this.game.quit(); if (pop) { this.to = from; this.trail.back(); } }
  act(a, v) {
    const g = this.game, R = this.run; if (a === 'pause') return this.pause(); if (a === 'stats') return this.careerStats(); if (!R) return; if (a === 'quit') return this.leave(); if (R.match) { if (a === 'next') R.career ? this.leave() : R.solo ? this.solo() : this.match(); return; }
    if (a === 'opt') { const [k, n] = v.split(':'), s = byId(R.id), o = s.opts.find((x) => x.id === k); ((this.pick ||= {})[R.id] ||= {})[k] = o.L[+n][0]; return g.load(deal(s, { seed: g.top.seed, level: g.level, opt: this.pick[R.id] })); }
    if (a === 'next') { const i = R.L.indexOf(R.id); if (i >= 0 && i < R.L.length - 1) return this.sit(R.L[i + 1], R.L); if (R.from.s === 'course') R.from.a.k = Math.min(8, inningOf(R.id) + 1); return this.leave(); }
  }
  nextName() { const R = this.run; if (!R || R.match) return null; const i = R.L.indexOf(R.id); return i >= 0 && i < R.L.length - 1 ? byId(R.L[i + 1]).title : null; }
  result(r, s) { r.fresh = this.store.done(s.id, r); }

  // ── 잠깐 멈춤 ──
  pause(quiet = false) {
    const g = this.game; if (!this.run || g.paused || this.pz || !['set', 'live', 'ticker', 'verdict', 'replay'].includes(g.mode)) return; if (quiet && !['set', 'live'].includes(g.mode)) return; g.paused = true; const m = this.run.match, K = this.keysFor(), M = (this.run.solo || this.run.career) && !g.M.done ? g.M : null; g.in.keys.clear();
    this.pz = el(`<div class="app pause"><section><h2>잠깐 멈춤</h2><nav><button class="big" data-resume data-first>계속하기<kbd>Esc</kbd></button>${m ? '' : '<button class="quiet" data-again>처음부터 다시</button>'}${M ? `${M.mine || M.career || !M.spare('home').length ? '' : '<button class="quiet" data-pen>투수 바꾸기</button>'}${M.hand ? '' : `<button class="quiet" data-relieve="hand">이번 ${M.mine ? '공격' : '수비'} 맡기기</button>`}` : ''}<button class="quiet out" data-quit>${M ? '저장하고 나가기' : m ? '경기 그만두기' : '나가기'}</button></nav>${K ? `<div class="keys">${K}</div>` : ''}<div class="rows">${this.setRows()}</div></section></div>`); document.body.appendChild(this.pz); this.pz.addEventListener('click', (e) => this.click(e)); this.pz.querySelector('[data-first]').focus();
  }
  // 지금 내가 맡은 일에 쓰는 조작만 골라 보여 줌
  keysFor() {
    const s = this.game.sit || {}, u = s.user || {}, B = (k) => `<b>${k}</b>`, L = this.game.in.touch ? {
      move: '화면 왼쪽을 누른 채 끌면 움직이고, 오른쪽을 끌면 둘러봐요.', throw: '베이스 판에서 던질 곳을 눌러요.', bat: `공이 오는 자리를 누르면 그곳으로 휘둘러요.${s.canRun ? ' 도루 단추를 누르면 주자가 뛰어요.' : ''}`, pitch: '던질 공을 고르고 겨눌 곳을 눌러요. 그다음 던지기를 누르고 있다가 고리가 겹칠 때 떼요.', catch: '손가락을 끌어 미트를 공이 오는 곳에 대요.', ump: '아래 단추로 판정해요.', run: u.R === 'B' ? '오른쪽 아래 단추를 누르면 다음 베이스까지 뛰어요.' : '오른쪽 아래 단추로 뛰고 돌아가요.', view: '눈 모양 단추를 누르면 내 눈으로 보거나 내 뒤에서 봐요.',
    } : {
      move: `${B('W A S D')}나 화살표로 움직이고, ${B('Space')}로 몸을 던져 잡아요. 마우스를 끌면 둘러봐요.`, throw: `숫자 ${B('1 2 3 4')}로 던질 베이스를 골라요. 4는 홈이에요. 베이스만 밟을 때는 ${B('Q')}, 주자를 태그할 때는 ${B('E')}를 눌러요.`, bat: `마우스로 겨누고 ${B('눌러서')} 휘둘러요.${s.derby || s.third ? '' : ` ${B('B')}를 누르면 번트 자세를 잡아요.`}${s.canRun ? ` ${B('R')}을 누르면 주자가 도루해요.` : ''}`, pitch: s.pick ? `${B('Q')}를 누르면 1루로 견제하고, ${B('E')}를 누르면 던지는 척만 해요. 타자에게 던질 때는 마우스로 겨눈 채 누르고 있다가 고리가 겹칠 때 떼요.` : `${s.free ? '' : `숫자 ${B('1')}부터 ${B('8')}까지로 던질 공을 골라요. `}마우스로 겨눈 채 누르고 있다가 고리가 겹칠 때 떼요.${s.eye ? ` ${B('Q')}를 누르면 1루 주자를 봐요.` : ''}`, catch: `마우스로 미트를 공이 오는 곳에 대요. 땅에 튀는 공은 ${B('Space')}로 막아요.`, ump: `화살표 ${B('←')} ${B('→')}나 아래 단추로 판정해요.`, run: u.R === 'B' ? `${B('W')}를 누르면 다음 베이스까지 뛰어요.` : `${B('W')}로 뛰고 ${B('S')}로 돌아가요.${s.steal ? '' : ` ${B('X')}를 누르면 멈춰요.`}`, view: `${B('V')}를 누르면 내 눈으로 보거나 내 뒤에서 봐요.`,
    };
    const a = u.U !== undefined ? ['ump', 'view'] : u.bat ? ['bat', ...(s.derby ? [] : ['run']), 'view'] : u.pitch ? ['pitch', ...(s.free || s.pick ? [] : ['throw']), 'view'] : u.R ? ['run', 'view'] : u.mask ? ['catch', 'throw'] : u.F ? ['move', 'throw', 'view'] : []; return a.map((k) => `<p>${L[k]}</p>`).join('') + (this.run.career ? `<p>${this.game.in.touch ? '이름표의 숫자를 누르면' : `${B('Tab')}을 누르면`} 내 기록을 자세히 봐요.</p>` : '');
  }
  // 멈춤 화면에서 투수를 고름
  penList() { const M = this.game.M, n = this.pz.querySelector('nav'), A = M.arm('home'); n.className = 'pen'; n.innerHTML = `<p>지금 투수는 ${nameOf('home', A.i)}, 던진 공은 ${A.line.n}개예요. 내려간 투수는 다시 나올 수 없어요.</p>${M.spare('home').map((i) => `<button data-relieve="${i}"><em>${numOf('home', i)}</em><span><b>${nameOf('home', i)}</b><small>${M.squad('home').staff[i].say}</small></span></button>`).join('')}<button class="quiet" data-resume>그대로 던지기</button>`; n.querySelector('button').focus(); }
  closePause() { this.pz?.remove(); this.pz = null; }
  resume() { this.closePause(); this.game.paused = false; }

  // ── 누르기 ──
  click(e) {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset, st = this.store; if (this.early(e, b)) return; this.sound?.ui?.(d.back !== undefined ? 'back' : 'ok'); this.keyed = e.detail === 0;
    if (d.car) return this.careerDo(d.car, d.v, b); if (d.go) return this.go(d.go); if (d.arm) return this.armed(d.arm); if (d.solo) return this.solo(d.solo === 'keep' ? this.saved() : null); if (d.pen !== undefined) return this.penList(); if (d.relieve) { this.resume(); this.game.relieve(d.relieve === 'hand' ? 'hand' : +d.relieve); return; } if (d.back !== undefined) return this.home(); if (d.spot) { this.at = d.spot; this.args.at = d.spot; this.trail.put({ s: this.scr, a: this.args }); this.back.o.at = d.spot; if (this.mode && POS[d.spot]) { st.set('me', { pos: +d.spot }); this.dress(); } return this.drawSpot(); }
    if (d.tab) { this.grp = d.tab; this.at = SPOTS[d.tab].L[d.tab === 'field' ? 5 : 0]; this.args.at = this.at; this.back.o.at = this.at; this.root.querySelectorAll('.tabs button').forEach((x) => { const on = x.dataset.tab === d.tab; x.classList.toggle('on', on); x.setAttribute('aria-selected', on); }); this.drawPins(); return this.drawSpot(); }
    if (d.inn !== undefined) { this.args.k = +d.inn; return this.show('course', this.args); } if (d.sit) { const L = this.scr === 'course' ? COURSE[this.k].ids : this.scr === 'cage' ? CAGE : this.sitsAt(this.at).map((s) => s.id); return this.sit(d.sit, L); } if (d.start !== undefined) return this.match();
    if (d.set) return this.setting(d.set, d.v, b); if (d.resume !== undefined) return this.resume(); if (d.again !== undefined) { this.resume(); return this.game.again(); } if (d.quit !== undefined) return this.leave();
    if (d.wipe !== undefined) { if (d.sure) { st.wipe(); return this.show('set'); } b.dataset.sure = 1; b.textContent = '한 번 더 누르면 모두 지워져요'; b.classList.add('sure'); }
  }
  // 화면이 바뀌자마자 같은 자리에 온 누르기는 버림: 연달아 눌린 마우스, 화면이 멈칫한 사이에 여러 번 누른 것이 다음 카드의 단추까지 누르지 않게.
  // 한 번 더 누르면 지워지는 단추도 두 번 연달아 눌린 것은 세지 않음. 훈련의 +1은 빠르게 눌러도 됨
  early(e, b) { if (!e.isTrusted || b.dataset.car === 'up') return false; const t = e.timeStamp, wait = b.dataset.sure ? 500 : 320, from = b.dataset.sure ? Math.max(this.hit || 0, this.drawn || 0) : this.drawn || 0; if (t - from < wait) return true; this.hit = t; return false; }
  fresh() { this.drawn = performance.now(); requestAnimationFrame(() => { this.drawn = Math.max(this.drawn, performance.now()); }); }
  home() { this.trail.back(); }
  setting(k, v, b) {
    const S = this.store, val = v === 'true' ? true : v === 'false' ? false : isNaN(v) ? v : +v; if (['pos', 'left'].includes(k)) { S.set('me', { [k]: val }); this.dress(); if (k === 'pos') return this.show('me'); } else { S.set('opt', { [k]: val }); this.apply(); if (k === 'sky') this.sky(this.run ? 'day' : 'dusk'); if (['sfx', 'voice', 'tune', 'crowd', 'talk'].includes(k)) this.sound?.sample?.(k); }
    b.parentNode.querySelectorAll('button').forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
  }
  // 이름과 등번호를 쓰는 대로 저장함. 한글은 글자를 조합하는 동안에도 저장해야 함(조합이 끝났다고 따로 알려 주지 않는 자판이 있음)
  typed(e) {
    const t = e.target; if (t.name === 'name') this.store.set('me', { name: cleanName(t.value) }); else if (t.name === 'num') { t.value = cleanNum(t.value); this.store.set('me', { num: t.value }); } else if (t.name === 'cname' || t.name === 'cnum') this.careerTyped(t); else return;
    this.dress(); clearTimeout(this.tt); this.tt = setTimeout(() => this.redress(), e.isComposing ? 420 : 120);
  }
  redress() { const P = this.game.play, S = this.stage, s = this.game.sit; if (!P || this.back.kind !== 'me') return; S.cast.bind(P, { order: s.order, cast: s.cast }); }
  key(e) {
    if (e.repeat && ['Enter', 'NumpadEnter', 'Space'].includes(e.code) && !e.target.closest?.('input')) e.preventDefault(); if (e.repeat && ['Enter', 'NumpadEnter'].includes(e.code)) return;      // 꾹 누르고 있어도 한 번만
    if (this.pz) { if (e.code === 'Escape' || e.code === 'Tab' && this.pz.classList.contains('stats')) { e.preventDefault(); e.stopImmediatePropagation(); this.resume(); } else if (e.code !== 'Enter' && e.code !== 'Tab' && e.code !== 'Space') { e.stopImmediatePropagation(); this.arrows(e, this.pz); } else e.stopImmediatePropagation(); return; } if (this.run) { if (e.code === 'Escape' && ['set', 'live', 'ticker', 'verdict'].includes(this.game.mode)) { e.preventDefault(); e.stopImmediatePropagation(); this.pause(); } else if (e.code === 'Tab' && this.run.career && this.careerStats()) { e.preventDefault(); e.stopImmediatePropagation(); } return; } if (this.root.hidden) return; if (e.code === 'Escape' && this.scr !== 'home') return this.home(); if (e.target.closest?.('input')) { if (e.code === 'Enter') e.target.blur(); return; }
    if (this.scr === 'home' && /^(Digit|Numpad)[1-7]$/.test(e.code)) return this.root.querySelectorAll('.play, .ways_ button')[+e.code.slice(-1) - 1].click(); const f = document.activeElement; if (e.code === 'Enter' && (f === document.body || !this.root.contains(f) || f.matches('.pin.on, .tabs .on'))) { const b = this.root.querySelector('[data-first]'); if (b) { e.preventDefault(); this.keyed = true; b.click(); } return; } this.arrows(e, this.root);
  }
  // 화살표로 가장 가까운 단추로 옮겨 감
  arrows(e, box) { const D = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.code]; if (!D || e.target.closest?.('input')) return; e.preventDefault(); this.keyed = true; const L = [...box.querySelectorAll('button')].filter((b) => b.offsetParent), a = document.activeElement; if (!L.includes(a)) return (box.querySelector('[data-first]') || L[0])?.focus(); const c = (b) => { const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, o = c(a); let best = null, s = 1e9; for (const b of L) { if (b === a) continue; const q = c(b), dx = q[0] - o[0], dy = q[1] - o[1], f = dx * D[0] + dy * D[1], k = Math.abs(dx * D[1]) + Math.abs(dy * D[0]); if (f < 6) continue; const w = f + k * 2.2; if (w < s) { s = w; best = b; } } best?.focus(); }

  // 뜻밖의 오류: 경기는 스스로 되살리고, 안 되면 첫 화면으로 데려다줌
  trouble(e) {
    console.error(e); if (!this.run) { if ((this.sick = (this.sick || 0) + 1) > 3) this.back.stop(); return; } try { if (this.game.rescue()) return; } catch (x) { console.error(x); }
    this.leave(); const m = el('<p class="oops" role="alert">문제가 생겨서 이 화면으로 돌아왔어요. 기록은 그대로 있어요.</p>'); document.body.appendChild(m); setTimeout(() => m.remove(), 6000);
  }

  // ── 매 프레임 ──
  frame(dt) { if (this.run) return this.game.frame(dt); if (this.pins) this.aside(); this.band(); this.back.frame(dt); if (this.pins) this.place(); }
  // 세워 든 화면: 차림표가 아래쪽을 덮으므로, 그 위에 남은 자리에 장면을 담음
  band() {
    const { w, h } = this.stage, k = w + '/' + h; if (k === this.bandK) return; this.bandK = k; const e = w <= h && this.root.querySelector('.home .brand p, .cage .lineup, .mypage form, .career .rows'), y = e ? e.getBoundingClientRect().top : 0;
    this.root.style.setProperty('--band', y + 'px'); this.back.pane(y > h * 0.2 ? [0, 0, 1, y / h] : null);
  }
  // 자리 설명이 가리지 않는 쪽으로 경기장을 밀어 둠(가로 화면은 왼쪽, 세로 화면은 위쪽)
  // 지도는 설명 판과 위쪽 단추가 가리지 않는 곳에 들어오게 맞춤
  aside() {
    const { w, h } = this.stage; if (w > h) { this.back.side(-0.15); return; } this.back.side(0); const o = this.back.o, k = w + '/' + h, q = (s) => this.root.querySelector('.map ' + s); if (!o || o.boxK === k) return;
    const a = q('.bar'), b = q('.spot'); if (a && b) { o.boxK = k; o.box = [a.offsetTop + a.offsetHeight + 38, b.offsetTop - 12]; }
  }
  place() {
    const cam = this.stage.cam, W = this.stage.w, H = this.stage.h, L = [];
    for (const [t, e] of this.pins) { const b = this.back.body(t); if (!b) { e.hidden = true; continue; } if (!e.wh || e.wh[2] !== W) e.wh = [e.offsetWidth, e.offsetHeight, W]; V.set(b.x, (b.h || 0) + (t === '2' ? 1.5 : 2.15), -b.y).project(cam); const w = e.wh[0]; L.push({ e, w, h: e.wh[1], x: (V.x * 0.5 + 0.5) * W + (e.classList.contains('l') ? -w / 2 - 1 : e.classList.contains('r') ? w / 2 + 1 : 0), y: Math.max(112, (0.5 - V.y * 0.5) * H) }); }
    for (let n = 0; n < 4; n++) for (const p of L) for (const q of L) { const dx = q.x - p.x, o = (p.w + q.w) / 2 + 2 - Math.abs(dx); if (p === q || dx < 0 || o <= 0 || Math.abs(q.y - p.y) > (p.h + q.h) / 2) continue; p.x -= o / 2; q.x += o / 2; }          // 좁은 화면에서 이름표가 겹치면 옆으로 벌림
    for (const p of L) p.e.style.transform = `translate(${(p.x - p.w / 2).toFixed(1)}px,${(p.y - p.h).toFixed(1)}px)`;
  }
}
Object.assign(App.prototype, CareerPages);
