// 커리어 모드의 화면: 선수 만들기, 다음 경기, 훈련, 기록, 순위, 이야기 카드. 셈은 모두 game/career.js가 한다.
import * as K from '../game/career.js';
import { CareerMatch } from '../game/carmatch.js';
import { CLUBS, ranked, setClubs } from '../game/league.js';
import { POS } from '../game/match.js';
import { born, rename } from '../game/roster.js';
import { jo } from '../game/why.js';
import { cleanName, cleanNum } from './store.js';

const TABS = { next: '다음 경기', train: '훈련', rec: '기록', rank: '순위' };
const bar = (v, c = '') => `<i class="bar_ ${c}" style="--v:${Math.max(0, Math.min(100, v))}%"></i>`;
const seg = (k, L, v) => `<div class="seg" role="group">${L.map(([x, t]) => `<button data-car="${k}" data-v="${x}" aria-pressed="${x === v}" class="${x === v ? 'on' : ''}">${t}</button>`).join('')}</div>`;

export const CareerPages = {
  inCareer() { return !!(this.run ? this.run.career : this.scr === 'career') && !!(this.store.d.car || this.new_); },
  // 화면에 맞는 두 구단의 옷과 이름을 입힘. 커리어 밖에서는 처음 두 팀으로
  league() { const C = (this.run ? this.run.career : this.scr === 'career') && this.store.d.car, k = C ? C.club + '/' + C.foe : 'base'; if (k === (this.clubs_ || 'base')) return; this.clubs_ = k; C ? setClubs(C.club, C.foe) : setClubs(); this.hud.clubs(); },
  careerDress() { const C = this.store.d.car || this.new_; rename('home', C.pos - 1, { name: C.name || born('home', C.pos - 1).name, num: C.num === '' ? (C.pos === 1 ? 47 : 37) : +C.num }); },
  careerSay() { const C = this.store.d.car; return C.done ? `${jo(C.name, '은/는')} 은퇴했어요` : `${C.name}, ${C.year}년차 ${K.LEAGUE[C.lvl]}`; },
  keep() { this.store.save(); },

  s_career(a) {
    const C = this.store.d.car; this.sky('day'); this.back.side(0.19); if (!C) return this.careerNew(); this.back.show('me', { at: String(C.pos) }); this.redress(); const q = K.card(C); if (q) return this.careerCardPage(C, q); if (C.done) return this.careerHall(C); this.careerHub(C, a.tab || 'next');
  },
  page(cls, title, h, foot = '', sub = '') { const y = this.keepY ? this.root.querySelector('.rows')?.scrollTop : 0; this.html(`<section class="setting career ${cls}">${this.bar(title, sub)}<div class="rows">${h}${foot ? `<div class="end">${foot}</div>` : ''}</div></section>`); if (y) this.root.querySelector('.rows').scrollTop = y; },

  // ── 선수 만들기 ──
  careerNew() {
    const N = (this.new_ ||= { name: this.store.me.name, num: this.store.me.num, pos: this.store.me.pos, left: this.store.me.left, type: null }), arm = N.pos === 1, T = K.TYPES[arm ? 'arm' : 'bat']; if (!T[N.type]) N.type = Object.keys(T)[0]; this.dress(); this.back.show('me', { at: String(N.pos) }); this.redress(); const t = T[N.type], S = K.SKILL[arm ? 'arm' : 'bat'];
    this.page('new', '커리어 모드', `<p>신인 선수가 되어 퓨처스리그에서 시작해요. 직접 뛰고 훈련하면서 1군에 오르고, 우승과 은퇴까지 가요.</p><form class="two" autocomplete="off"><label>이름<input name="cname" maxlength="5" value="${N.name}" placeholder="${arm ? '한태산' : '강태산'}" enterkeyhint="done"></label><label>등번호<input name="cnum" maxlength="2" inputmode="numeric" value="${N.num}" placeholder="${arm ? 47 : 37}" enterkeyhint="done"></label></form><div class="set wide"><label>자리</label>${seg('pos', [1, 2, 3, 4, 5, 6, 7, 8, 9].map((p) => [p, POS[p]]), N.pos)}</div><div class="set wide"><label>어떤 선수</label>${seg('type', Object.entries(T).map(([k, x]) => [k, x.t]), N.type)}</div><div class="abil small">${Object.keys(S).map((k) => `<div><span>${S[k][0]}</span>${bar(t.A[k])}<em>${t.A[k]}</em></div>`).join('')}</div>${arm ? '' : `<div class="set"><label>타석</label>${seg('left', [[false, '오른손'], [true, '왼손']], N.left)}</div>`}`, '<button class="big" data-car="make" data-first>입단하기<kbd>Enter</kbd></button>');
  },
  careerTyped(t) { const N = this.new_; if (!N) return; if (t.name === 'cname') N.name = cleanName(t.value); else N.num = t.value = cleanNum(t.value); },

  // ── 이야기와 알림 ──
  careerCardPage(C, q) {
    this.page('story', '커리어 모드', `${q.tag ? `<small class="tag">${q.tag}</small>` : ''}<h3 class="${q.good ? 'good' : ''}">${q.h}</h3><p>${q.p}</p>${q.chips?.length ? `<ul class="gain">${q.chips.map(([a, b]) => `<li><span>${a}</span><b>${b}</b></li>`).join('')}</ul>` : ''}`, q.L.length > 1 ? `<div class="picks">${q.L.map((x, i) => `<button data-car="card" data-v="${i}"><b>${x[0]}</b>${x[2] ? `<small>${x[2]}</small>` : ''}</button>`).join('')}</div>` : `<button class="big" data-car="card" data-v="0" data-first>${q.L[0][0]}<kbd>Enter</kbd></button>`);
  },

  // ── 다음 경기 · 훈련 · 기록 · 순위 ──
  careerHub(C, tab) {
    const arm = K.isArm(C), s = C.S[C.lvl], me = `<div class="card_" style="--c:${CLUBS[C.club].main}"><em>${C.num}</em><div><small>${CLUBS[C.club].name}</small><b>${C.name}</b><span>${C.lvl && arm ? K.ROLE_KO[K.roleOf(C)] : POS[C.pos]}, ${C.age}살, ${C.year}년차</span></div><u><small>종합</small>${K.ovr(C)}</u></div>`, tabs = `<div class="tabs" role="tablist">${Object.entries(TABS).map(([k, t]) => `<button role="tab" data-car="tab" data-v="${k}" aria-selected="${k === tab}" class="${k === tab ? 'on' : ''}">${t}${k === 'train' && C.pts ? `<sup>${C.pts}</sup>` : ''}</button>`).join('')}</div>`; let h, f = '';
    if (tab === 'next') [h, f] = this.careerNext(C, s, arm); else if (tab === 'train') h = this.careerTrain(C); else if (tab === 'rec') h = this.careerRec(C, arm); else h = this.careerRank(C);
    this.page('hub', '커리어 모드', `${me}${tabs}${h}`, f);
  },
  careerNext(C, s, arm) {
    const F = CLUBS[C.foe], P = arm ? K.PREP_ARM : K.PREP, st = C.post, M = this.careerSaved(), G = C.goals.map((g) => K.GOAL[g]), trust = Math.round(C.trust);
    const when = st ? K.POST[st.r] : K.WHEN[C.stop], h = `${st ? '' : `<div class="year" aria-label="시즌 진행">${K.WHEN.map((_, i) => `<i class="${i < C.stop ? 'past' : i === C.stop ? 'now' : ''}"></i>`).join('')}</div>`}<div class="versus" style="--c:${F.c}"><small>${when}, ${st ? '가을야구' : K.LEAGUE[C.lvl]}</small><b>${jo(F.name, '과/와')} 경기해요</b></div>
      <dl class="how_"><div><dt>감독의 믿음</dt><dd>${bar(trust, trust < 30 ? 'low' : '')}<small>${C.lvl ? (trust < 30 ? '낮으면 퓨처스리그로 내려가요' : '높을수록 자주 나가요') : '높아지면 1군으로 올라가요'}</small></dd></div><div><dt>몸 상태</dt><dd>${K.tiredKo(C.tired)}</dd></div><div><dt>요즘 감각</dt><dd>${K.formKo(C.form)}</dd></div></dl>
      ${M ? '' : `<div class="set wide"><label>오늘의 목표</label><div class="two_g">${G.map((g, i) => `<button data-car="goal" data-v="${i}" class="${C.goal === i ? 'on' : ''}" aria-pressed="${C.goal === i}"><b>${g[0]}</b><small>훈련 점수 ${g[1]}점</small></button>`).join('')}</div></div>${st ? '' : `<div class="set wide"><label>경기 전에 할 일</label>${seg('prep', Object.entries(P).map(([k, x]) => [k, x[0]]), C.prep || 'study')}<p class="tip">${P[C.prep || 'study'][1]}</p></div>`}${arm ? '' : `<div class="set"><label>내 차례</label>${seg('only', [[false, '모두'], [true, '타석만']], !!C.only)}</div>`}`}<div class="skip"><button class="quiet" data-car="sim">이번 경기 맡기기</button>${st ? '' : '<button class="quiet" data-car="simall">일이 생길 때까지 맡기기</button>'}</div>`;
    return [h, `<button class="big" data-car="play" data-first>${M ? `${M.st.inning}회부터 이어서 하기` : '경기 뛰기'}<kbd>Enter</kbd></button>`];
  },
  careerTrain(C) {
    const S = K.skills(C), perks = Object.entries(K.PERK).filter(([, p]) => p.kind === (K.isArm(C) ? 'arm' : 'bat')); return `<p class="pts">훈련 점수 <b>${C.pts}</b></p><div class="abil">${Object.keys(S).map((k) => { const v = C.A[k], c = K.costOf(v), ok = C.pts >= c; return `<div><span>${S[k][0]}<small>${S[k][1]}</small></span>${bar(v)}<em>${v}</em><button data-car="up" data-v="${k}" ${ok ? '' : 'disabled'} aria-label="${S[k][0]} 올리기">${v >= 99 ? '최고' : `+1<small>${c}점</small>`}</button></div>`; }).join('')}</div>${Object.keys(S).some((k) => K.costOf(C.A[k]) <= C.pts) ? '<button class="quiet" data-car="auto">점수를 골고루 쓰기</button>' : ''}<h3>특기</h3><p class="tip">직접 뛴 경기에서 조건을 채우면 얻어요. 두 개까지 켤 수 있어요.</p><div class="perks">${perks.map(([k, p]) => { const got = C.perks.includes(k), on = C.on.includes(k), n = Math.min(p.n, C.X[p.k] || 0); return `<button data-car="perk" data-v="${k}" class="${on ? 'on' : ''}" ${got ? '' : 'disabled'} aria-pressed="${on}"><b>${p.t}</b><small>${got ? p.s : `${p.need} (${n} / ${p.n})`}</small></button>`; }).join('')}</div>`;
  },
  careerTable(L, arm, sum) {
    const H = arm ? ['경기', '이닝', '평균자책', '승', '세이브', '삼진'] : ['경기', '타율', '안타', '홈런', '타점', '도루'], R = (s) => (arm ? [s.g, K.innOf(s.o), s.o ? K.eraOf(s).toFixed(2) : '-', s.w, s.sv, s.k] : [s.g, s.ab ? K.dot3(K.avgOf(s)) : '-', s.h, s.hr, s.rbi, s.sb]);
    return `<table class="hist"><tr><th></th>${H.map((x) => `<th>${x}</th>`).join('')}</tr>${L.map(([n, s]) => `<tr><td>${n}</td>${R(s).map((x) => `<td>${x}</td>`).join('')}</tr>`).join('')}${sum ? `<tr class="sum"><td>통산</td>${R(sum).map((x) => `<td>${x}</td>`).join('')}</tr>` : ''}</table>`;
  },
  careerRec(C, arm) {
    const past = C.hist.filter((h) => h.S[1].g).map((h) => [`${h.y}년차`, h.S[1]]), now = C.S.map((s, i) => [K.LEAGUE[i].replace('리그', ''), s]).filter(([, s]) => s.g), awards = {}; for (const a of C.awards) awards[a.t] = (awards[a.t] || 0) + 1;
    return `<p class="pts">연봉 <b>${K.won(C.pay)}</b></p><h3>${C.year}년차</h3>${now.length ? this.careerTable(now, arm) : '<p class="tip">시즌이 막 시작했어요.</p>'}${past.length ? `<h3>1군 기록</h3>${this.careerTable(past, arm, C.T[1])}` : ''}${C.awards.length ? `<h3>받은 상</h3><ul class="gain">${Object.entries(awards).map(([t, n]) => `<li><span>${t}</span><b>${n}번</b></li>`).join('')}</ul>` : ''}`;
  },
  careerRank(C) { return `<p class="tip">정규시즌이 끝나고 5위 안에 들면 가을야구에 나가요.</p><table class="hist rank"><tr><th></th><th>구단</th><th>승</th><th>패</th><th>무</th><th>승률</th></tr>${ranked(C.table).map((x, i) => `<tr class="${x.id === C.club ? 'me' : ''} ${i === 4 ? 'cut' : ''}"><td>${i + 1}</td><td>${CLUBS[x.id].name}</td><td>${x.w}</td><td>${x.l}</td><td>${x.t}</td><td>${x.w + x.l ? K.dot3(x.w / (x.w + x.l)) : '-'}</td></tr>`).join('')}</table>${K.canRetire(C) ? '<button class="plain wipe" data-car="retire">은퇴하기</button>' : ''}`; },
  careerHall(C) { this.page('hub', '커리어 모드', `<div class="card_" style="--c:${CLUBS[C.club].main}"><em>${C.num}</em><div><small>은퇴한 선수</small><b>${C.name}</b><span>${POS[C.pos]}, ${C.hist.length}시즌</span></div></div>${this.careerRec(C, K.isArm(C)).replace(/<h3>\d+년차<\/h3><p class="tip">[^<]*<\/p>/, '')}`, '<button class="big" data-car="fresh" data-first>새 선수로 시작<kbd>Enter</kbd></button>'); },

  // ── 누르기 ──
  careerSaved() { const C = this.store.d.car; return C?.game ? CareerMatch.load(C.game, C) : null; },
  careerDo(k, v, b) {
    const S = this.store, C = S.d.car, N = this.new_, val = v === 'true' ? true : v === 'false' ? false : isNaN(v) || v === undefined ? v : +v, again = (tab = this.args.tab) => { this.keep(); const e = this.root.querySelector('.rows'), y = e?.scrollTop || 0; this.show('career', { tab }); const n = this.root.querySelector('.rows'); if (n && k !== 'tab' && k !== 'card') n.scrollTop = y; };
    if (!C) { if (k === 'pos' || k === 'left' || k === 'type') { N[k] = val; return again(); } if (k === 'make') { S.d.car = K.newCareer({ ...N, num: N.num === '' ? '' : N.num }); this.new_ = null; return again('next'); } return; }
    if (k === 'tab') return again(v); if (k === 'card') { K.answer(C, +v); return again('next'); } if (k === 'goal') C.goal = +v; else if (k === 'prep') C.prep = v; else if (k === 'only') C.only = val; else if (k === 'up') K.train(C, v); else if (k === 'auto') K.spend(C); else if (k === 'perk') K.equip(C, v); else if (k === 'play') return this.careerPlay(); else if (k === 'sim') { this.careerSim(C); return again('next'); }
    else if (k === 'simall') { for (let i = 0; i < K.STOPS && !C.post && !C.done; i++) { this.careerSim(C); const at = C.Q.findIndex((q) => q.k !== 'week'); if (at >= 0) { C.Q.splice(0, Math.max(0, at - 1)); break; } } return again('next'); }
    else if (k === 'retire' || k === 'fresh') { if (k === 'fresh') { S.d.car = null; return again(); } if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = '한 번 더 누르면 은퇴해요'; b.classList.add('sure'); return; } K.retire(C); return again('next'); } again();
  },
  careerSim(C) { C.game = null; C.prep ||= 'study'; if (C.post) K.postSim(C); else K.advance(C); },
  careerPlay() {
    const S = this.store, C = S.d.car; C.prep ||= 'study'; const M = this.careerSaved() || new CareerMatch(C, { level: S.opt.level }); M.level = this.game.level; M.goal = K.GOAL[C.goals[C.goal]][0]; M.onSave = (x) => { C.game = x.done ? null : x.save(); S.save(); }; this.begin({ match: true, career: C, from: { s: 'career', a: { tab: 'next' } } }); this.league(); this.dress(); C.game = M.save(); S.save(); this.game.startMatch(M);
  },
  // 경기가 끝나자마자 적어 둠: 기록지를 보다가 꺼도 잃지 않게
  careerDone(r, M) { const C = M.C; C.game = null; r.got = K.GOAL[C.goals[C.goal]][2](r.me); if (C.post) K.postDone(C, r.me, r.win); else K.advance(C, r.me, r.win); this.keep(); },
};
