// 커리어 모드의 화면: 선수 만들기, 다음 경기, 훈련, 기록, 순위, 이야기 카드. 셈은 모두 game/career.js가 한다.
import * as K from '../game/career.js';
import { CareerMatch } from '../game/carmatch.js';
import { CLUBS, ranked, setClubs } from '../game/league.js';
import { MOODS, compose } from '../game/song.js';
import { ofCareer } from '../game/cheer.js';
import { squadOf } from '../game/players.js';
import { traitOf } from '../game/squad.js';
import { POS } from '../game/match.js';
import { born, rename } from '../game/roster.js';
import { jo } from '../game/why.js';
import { ACH, CATS, GIFT, HALL, STAGE, TIER, careerWar, listOf, ownWar, ranksOf, seasonWar, stageOf, titleOf } from '../game/honor.js';
import { boards, sayLine } from '../game/race.js';
import { both } from '../game/abroad.js';
import { LAND, cash } from '../game/world.js';
import { one, warOf, wrcOf } from '../game/stats.js';
import { FA, other } from '../game/front.js';
import { badge, medal } from './hud.js';
import { cleanName, cleanNum } from './store.js';

const TABS = { next: '경기', train: '훈련', way: '진로', ach: '업적', rec: '기록', rank: '순위', song: '응원가' };
const MOOD = [['', '알아서'], ...MOODS];
const bar = (v, c = '') => `<i class="bar_ ${c}" style="--v:${Math.max(0, Math.min(100, v))}%"></i>`;
const warNow = (C, i) => (i ? seasonWar(C) : warOf(C.S[0], { pos: C.pos, glv: C.A.glv, lvl: 0, start: C.role === 'start' }));
const seg = (k, L, v) => `<div class="seg" role="group">${L.map(([x, t]) => `<button data-car="${k}" data-v="${x}" aria-pressed="${x === v}" class="${x === v ? 'on' : ''}">${t}</button>`).join('')}</div>`;

export const CareerPages = {
  inCareer() { return !!(this.run ? this.run.career : this.scr === 'career') && !!(this.store.d.car || this.new_); },
  // 화면에 맞는 두 구단의 옷과 이름을 입힘. 커리어 밖에서는 처음 두 팀으로
  league() { const C = (this.run ? this.run.career : this.scr === 'career') && this.store.d.car, f = C ? K.faceOff(C) : this.run?.foe, k = C ? [C.club, C.foe, f.turn, f.guest?.name].join('/') : f ? [f.id, f.turn].join('/') : 'base'; if (k === (this.clubs_ || 'base')) return; this.clubs_ = k; C ? setClubs(C.club, C.foe || undefined, { ...f, homeTurn: C.pos === 1 ? 0 : f.turn, me: C.pos - 1 }) : f ? setClubs('waves', f.id, f) : setClubs(); this.hud.clubs(); },
  // 오늘 만날 사람: 라이벌이 있으면 라이벌, 아니면 상대 선발(투수라면 상대 4번 타자)
  foeSay(C, arm) { const f = K.faceOff(C), Q = squadOf(C.foe, f.turn), four = Q.order[3]; return `<p>${f.guest ? `라이벌 <b>${f.guest.name}</b> 선수가 나와요. 지지 마세요!` : arm ? `4번 타자 <b>${Q.list[four].name}</b>, ${traitOf(Q.bats[four])}` : `선발 투수 <b>${Q.list[0].name}</b>, ${Q.staff[0].say}`}</p>`; },
  careerDress() { const C = this.store.d.car || this.new_; rename('home', C.pos - 1, { name: C.name || born('home', C.pos - 1).name, num: C.num === '' ? (C.pos === 1 ? 47 : 37) : +C.num }); },
  careerSay() { const C = this.store.d.car; return C.done ? `${jo(C.name, '은/는')} 은퇴했어요` : `${C.name}, ${C.year}년차 ${K.leagueKo(C)}`; },
  // 선수의 업적을 모두의 업적 모음에도 적고, 은퇴한 선수는 명예의 전당에 남김
  keep() {
    const C = this.store.d.car, H = this.store.d.fame; if (C?.ach) { for (const id in C.ach) H.ach[id] ||= C.name; if (C.done && !C.kept) { C.kept = true; H.hall.push({ name: C.name, num: C.num, pos: C.pos, club: C.club, n: C.hist.length, score: C.score, fame: !!C.fame, title: titleOf(C), war: +careerWar(C).toFixed(1), T: C.T[1], ach: Object.keys(C.ach).length, aw: C.awards.length }); H.hall.sort((a, b) => b.score - a.score); H.hall.length = Math.min(30, H.hall.length); } } this.store.save();
  },
  // 앞선 선수들이 남긴 것: 새 선수가 훈련 점수를 더 받고 시작함
  gift() { const H = this.store.d.fame; return Math.min(24, Math.floor(Object.keys(H.ach).length / 5) + H.hall.length * 2); },

  s_career(a) {
    const C = this.store.d.car; this.sky((C && K.landOf(C).sky) || 'day'); this.back.side(0.19); if (!C) return this.careerNew(); K.fill(C); if (!C.Q.length) K.laurels(C); this.back.show('me', { at: String(C.pos) }); this.redress(); const q = K.card(C); if (q) return this.careerCardPage(C, q); if (C.done) return this.careerHall(C); this.careerHub(C, a.tab || 'next');
  },
  page(cls, title, h, foot = '', sub = '') { const y = this.keepY ? this.root.querySelector('.rows')?.scrollTop : 0; this.html(`<section class="setting career ${cls}">${this.bar(title, sub)}<div class="rows">${h}${foot ? `<div class="end">${foot}</div>` : ''}</div></section>`); if (y) this.root.querySelector('.rows').scrollTop = y; },

  // ── 선수 만들기 ──
  careerNew() {
    const N = (this.new_ ||= { name: this.store.me.name, num: this.store.me.num, pos: this.store.me.pos, left: this.store.me.left, type: null }), arm = N.pos === 1, T = K.TYPES[arm ? 'arm' : 'bat']; if (!T[N.type]) N.type = Object.keys(T)[0]; this.dress(); this.back.show('me', { at: String(N.pos) }); this.redress(); const t = T[N.type], S = K.SKILL[arm ? 'arm' : 'bat'];
    this.page('new', '커리어 모드', `<p>신인 선수가 되어 퓨처스리그에서 시작해요. 직접 뛰고 훈련하면서 1군에 오르고, 우승과 은퇴까지 가요.</p><form class="two" autocomplete="off"><label>이름<input name="cname" maxlength="5" value="${N.name}" placeholder="${arm ? '한태산' : '강태산'}" enterkeyhint="done"></label><label>등번호<input name="cnum" maxlength="2" inputmode="numeric" value="${N.num}" placeholder="${arm ? 47 : 37}" enterkeyhint="done"></label></form><div class="set wide"><label>자리</label>${seg('pos', [1, 2, 3, 4, 5, 6, 7, 8, 9].map((p) => [p, POS[p]]), N.pos)}</div><div class="set wide"><label>어떤 선수</label>${seg('type', Object.entries(T).map(([k, x]) => [k, x.t]), N.type)}</div><div class="abil small">${Object.keys(S).map((k) => `<div><span>${S[k][0]}</span>${bar(t.A[k])}<em>${t.A[k]}</em></div>`).join('')}</div>${arm ? '' : `<div class="set"><label>타석</label>${seg('left', [[false, '오른손'], [true, '왼손']], N.left)}</div>`}${this.gift() ? `<p class="tip">앞선 선수들이 남긴 업적 덕분에 훈련 점수 <b>${this.gift()}점</b>을 더 받고 시작해요.</p>` : ''}${this.hallList()}`, `<button class="big" data-car="make" data-first>입단하기<kbd>Enter</kbd></button>`);
  },
  careerTyped(t) { const N = this.new_; if (!N) return; if (t.name === 'cname') N.name = cleanName(t.value); else N.num = t.value = cleanNum(t.value); },

  // ── 이야기와 알림 ──
  careerCardPage(C, q) {
    const M = q.medals || []; if (q.big && this.sang !== C.Q[0]) { this.sang = C.Q[0]; this.sound?.play?.('win'); } this.page(`story ${q.big ? 'grand' : ''} t${q.tier || 0}`, '커리어 모드', `${q.big && q.tier ? `<div class="burst">${medal(q.tier)}</div>` : ''}${q.tag ? `<small class="tag">${q.tag}</small>` : ''}<h3 class="${q.good ? 'good' : ''}">${q.h}</h3>${q.p ? `<p>${q.p}</p>` : ''}${M.length > 1 ? `<ul class="medals">${M.map((id) => this.achRow(ACH[id], C, true)).join('')}</ul>` : ''}${q.chips?.length ? `<ul class="gain">${q.chips.map(([a, b]) => `<li><span>${a}</span><b>${b}</b></li>`).join('')}</ul>` : ''}`, q.L.length > 1 ? `<div class="picks ${q.L.length > 2 ? 'many' : ''}">${q.L.map((x, i) => `<button data-car="card" data-v="${i}"><b>${x[0]}</b>${x[2] ? `<small>${x[2]}</small>` : ''}</button>`).join('')}</div>` : `<button class="big" data-car="card" data-v="0" data-first>${q.L[0][0]}<kbd>Enter</kbd></button>`);
  },

  // ── 다음 경기 · 훈련 · 기록 · 순위 ──
  careerHub(C, tab) {
    const arm = K.isArm(C), s = C.S[C.lvl], me = `<div class="card_" style="--c:${CLUBS[C.club].main}"><em>${C.num}</em><div><small>${CLUBS[C.club].name}</small><b>${C.name}${badge(titleOf(C))}</b><span>${K.jobKo(C)}${arm ? '' : `, ${POS[C.pos]}`}, ${C.age}살, ${C.year}년차</span></div><u><small>종합</small>${K.ovr(C)}</u></div>${this.fanBar(C)}`, tabs = `<div class="tabs" role="tablist">${Object.entries(TABS).map(([k, t]) => `<button role="tab" data-car="tab" data-v="${k}" aria-selected="${k === tab}" class="${k === tab ? 'on' : ''}">${t}${k === 'train' && C.pts ? `<sup>${C.pts}</sup>` : ''}</button>`).join('')}</div>`; let h, f = '';
    if (tab === 'next') [h, f] = this.careerNext(C, s, arm); else if (tab === 'train') h = this.careerTrain(C); else if (tab === 'way') h = this.careerWay(C); else if (tab === 'ach') h = this.careerAch(C, arm); else if (tab === 'rec') h = this.careerRec(C, arm); else if (tab === 'song') [h, f] = this.careerSong(C); else h = this.careerRank(C);
    this.page('hub', '커리어 모드', `${me}${tabs}${h}`, f);
  },
  fanBar(C) { const k = stageOf(C.fans), a = STAGE[k][0], b = STAGE[k + 1]?.[0]; return `<div class="fanbar"><b>${STAGE[k][1]}</b>${bar(b ? ((C.fans - a) / (b - a)) * 100 : 100)}<span>팬 ${C.fans.toLocaleString()}명</span></div>`; },
  careerNext(C, s, arm) {
    const F = CLUBS[C.foe], P = arm ? K.PREP_ARM : K.PREP, st = C.post, M = this.careerSaved(), G = C.goals.map((g) => K.GOAL[g]), trust = Math.round(C.trust);
    const when = st ? K.landOf(C).post[st.r] : K.WHEN[C.stop], h = `${st ? '' : `<div class="year" aria-label="시즌 진행">${K.WHEN.map((_, i) => `<i class="${i < C.stop ? 'past' : i === C.stop ? 'now' : ''}"></i>`).join('')}</div>`}<div class="versus" style="--c:${F.c}"><small>${when}, ${st ? '가을야구' : K.leagueKo(C)}</small><b>${jo(F.name, '과/와')} 경기해요</b>${this.foeSay(C, arm)}</div>${K.dual(C) ? `<div class="set wide"><label>오늘 할 일</label>${M ? `<p class="tip">${arm ? '투수' : '타자'}로 뛰던 경기가 남아 있어요.</p>` : seg('today', [['bat', '타자로 뛰기'], ['arm', '투수로 던지기']], arm ? 'arm' : 'bat')}</div>` : ''}
      <dl class="how_"><div><dt>${arm ? '맡은 일' : '타순'}</dt><dd class="job"><b>${K.jobKo(C)}</b>${C.rung < 6 && !(arm && C.role === 'close') ? `${bar(K.nextRung(C) * 100)}<small>${arm ? '잘 던지면 더 중요한 자리를 맡아요' : `잘 치면 올라가요. 가장 높은 자리는 ${K.topOf(C)}번이에요`}</small>` : `<small>${arm ? '팀에서 가장 믿는 자리예요' : '내가 오를 수 있는 가장 높은 타순이에요'}</small>`}</dd></div><div><dt>감독의 믿음</dt><dd>${bar(trust, trust < 30 ? 'low' : '')}<small>${C.lvl ? (trust < 30 ? `낮으면 ${jo(K.leagueKo(C, 0), '으로/로')} 내려가요` : '높을수록 자주 나가요') : `높아지면 ${jo(K.leagueKo(C, 1), '으로/로')} 올라가요`}</small></dd></div>${!arm && C.streak >= 3 ? `<div><dt>연속 안타</dt><dd>${C.streak}경기째</dd></div>` : ''}<div><dt>몸 상태</dt><dd>${K.tiredKo(C.tired)}</dd></div><div><dt>요즘 감각</dt><dd>${K.formKo(C.form)}</dd></div></dl>
      ${M ? '' : `<div class="set wide"><label>오늘의 목표</label><div class="two_g">${G.map((g, i) => `<button data-car="goal" data-v="${i}" class="${C.goal === i ? 'on' : ''}" aria-pressed="${C.goal === i}"><b>${g[0]}</b><small>훈련 점수 ${g[1]}점</small></button>`).join('')}</div></div>${st ? '' : `<div class="set wide"><label>경기 전에 할 일</label>${seg('prep', Object.entries(P).map(([k, x]) => [k, x[0]]), C.prep || 'study')}<p class="tip">${P[C.prep || 'study'][1]}</p></div>`}${arm ? '' : `<div class="set"><label>내 차례</label>${seg('only', [[false, '모두'], [true, '타석만']], !!C.only)}</div>`}`}<div class="skip"><button class="quiet" data-car="sim">이번 경기 맡기기</button>${st ? '' : '<button class="quiet" data-car="simall">일이 생길 때까지 맡기기</button>'}</div>`;
    return [h, `<button class="big" data-car="play" data-first>${M ? `${M.st.inning}회부터 이어서 하기` : '경기 뛰기'}<kbd>Enter</kbd></button>`];
  },
  // ── 진로: 계약과 내가 고르는 큰 결정들 ──
  careerWay(C) {
    const need = Math.max(0, (C.faAt ?? FA) - C.serv), Y = Math.floor(need / K.STOPS), D = [['연봉', C.land ? cash(C.pay, C.land) : K.won(C.pay)], ['지금까지 모은 돈', K.won(C.money)], ['계약', K.bound(C) ? `${C.deal.end - C.year}년 더 남음` : '해마다 겨울에 정해요'], C.land ? ['소속', CLUBS[C.club].group] : ['FA까지', need ? `1군 ${Y ? `${Y}시즌` : ''}${Y && need % K.STOPS ? '과 ' : ''}${need % K.STOPS ? `보름 ${need % K.STOPS}번` : ''}` : '올겨울부터 할 수 있어요']];
    return `<ul class="gain deal">${D.map(([a, b]) => `<li><span>${a}</span><b>${b}</b></li>`).join('')}</ul><ul class="ways">${K.ways(C).map((w) => `<li class="${w.no ? 'no' : ''}"><div><b>${w.t}</b><small>${w.s}</small>${w.no ? `<small class="why">${w.no}</small>` : ''}</div>${w.no ? '' : w.opts ? `<div class="seg" role="group">${w.opts.map(([p, t]) => `<button data-car="way" data-v="${w.id}" data-o="${p}">${t}</button>`).join('')}</div>` : `<button data-car="way" data-v="${w.id}" data-ask="${w.sure || ''}">${w.go}</button>`}</li>`).join('')}</ul>`;
  },
  careerTrain(C) {
    const S = K.skills(C), perks = Object.entries(K.PERK).filter(([, p]) => p.kind === (K.isArm(C) ? 'arm' : 'bat')); return `<p class="pts">훈련 점수 <b>${C.pts}</b></p><div class="abil">${Object.keys(S).map((k) => { const v = C.A[k], c = K.costOf(v), ok = C.pts >= c; return `<div><span>${S[k][0]}<small>${S[k][1]}</small></span>${bar(v)}<em>${v}</em><button data-car="up" data-v="${k}" ${ok ? '' : 'disabled'} aria-label="${S[k][0]} 올리기">${v >= 99 ? '최고' : `+1<small>${c}점</small>`}</button></div>`; }).join('')}</div>${Object.keys(S).some((k) => K.costOf(C.A[k]) <= C.pts) ? '<button class="quiet" data-car="auto">점수를 골고루 쓰기</button>' : ''}<h3>특기</h3><p class="tip">직접 뛴 경기에서 조건을 채우면 얻어요. 두 개까지 켤 수 있어요.</p><div class="perks">${perks.map(([k, p]) => { const got = C.perks.includes(k), on = C.on.includes(k), n = Math.min(p.n, C.X[p.k] || 0); return `<button data-car="perk" data-v="${k}" class="${on ? 'on' : ''}" ${got ? '' : 'disabled'} aria-pressed="${on}"><b>${p.t}</b><small>${got ? p.s : `${p.need} (${n} / ${p.n})`}</small></button>`; }).join('')}</div>`;
  },
  careerTable(L, arm, sum) {
    const H = arm ? ['경기', '이닝', '평균자책', '승', '세이브', '삼진', 'WAR'] : ['경기', '타율', '홈런', '타점', '도루', 'OPS', 'wRC+', 'WAR'], d = (x) => K.dot3(x), R = ([, s, w, lvl = 1]) => (arm ? [s.g, K.innOf(s.o), s.o ? K.eraOf(s).toFixed(2) : '-', s.w, s.sv, s.k, one(w)] : [s.g, s.ab ? d(K.avgOf(s)) : '-', s.hr, s.rbi, s.sb, s.pa ? d(K.opsOf(s)) : '-', s.pa ? wrcOf(s, lvl) : '-', one(w)]);
    return `<table class="hist fine"><tr><th></th>${H.map((x) => `<th>${x}</th>`).join('')}</tr>${L.map((x) => `<tr><td>${x[0]}</td>${R(x).map((v) => `<td>${v}</td>`).join('')}</tr>`).join('')}${sum ? `<tr class="sum"><td>통산</td>${R(['', ...sum]).map((v) => `<td>${v}</td>`).join('')}</tr>` : ''}</table>`;
  },
  // again: 투타 겸업 선수의 다른 한쪽 기록만
  careerRec(C, arm, again = false) {
    const past = C.hist.filter((h) => h.S[1].g && !h.land).map((h) => [`${h.y}년차`, h.S[1], h.war]), now = C.S.map((s, i) => [K.leagueKo(C, i).replace('퓨처스리그', '퓨처스'), s, warNow(C, i), i]).filter(([, s]) => s.g).reverse(), awards = {}, v = C.rival, two = C.two && !again ? other(C, () => this.careerRec(C, !arm, true)) : ''; for (const a of C.awards) awards[a.t] = (awards[a.t] || 0) + 1; const all = { ...C.T[1] }; for (const k in all) all[k] += C.done || C.land ? 0 : C.S[1][k]; const home = past.reduce((s, x) => s + (x[2] || 0), 0) + (C.done || C.land || C.hist.at(-1)?.y === C.year ? 0 : seasonWar(C)), far = ['mlb', 'npb'].map((k) => { const L = C.hist.filter((h) => h.S[1].g && h.land === k); if (!L.length) return ''; const s = K.lineOf(arm); for (const h of L) for (const q in s) s[q] += h.S[1][q] || 0; return `<h3>${LAND[k].name} 기록</h3>${this.careerTable(L.map((h) => [`${h.y}년차`, h.S[1], h.war]), arm, [s, L.reduce((n, h) => n + (h.war || 0), 0)])}`; }).join('');
    if (again) return now.length || past.length || far ? `<h3>${arm ? '투수' : '타자'}로 남긴 기록</h3>${now.length && !C.done ? this.careerTable(now, arm) : ''}${past.length ? this.careerTable(past, arm, [all, home]) : ''}${far}` : '';
    return `<p class="pts">${C.two ? `투타를 더한 통산 WAR <b>${one(careerWar(C))}</b>` : `연봉 <b>${C.land ? both(C.pay, C.land) : K.won(C.pay)}</b>`}</p>${C.done ? '' : `<h3>${C.year}년차</h3>${now.length ? this.careerTable(now, arm) : '<p class="tip">시즌이 막 시작했어요.</p>'}`}${past.length ? `<h3>1군 기록</h3>${this.careerTable(past, arm, [all, home])}` : ''}${far}${two}<p class="tip">${arm ? '' : '<b>wRC+</b>는 타석마다 점수를 얼마나 만들었는지 나타내요. 100이 리그 평균이고, 150이면 평균보다 50% 더 만든 거예요. '}<b>WAR</b>는 후보 선수 대신 내가 뛰어서 팀이 더 얻은 승리예요. 한 시즌 2면 주전, 5면 올스타, 8이면 최우수 선수를 다퉈요.</p>
      ${all.g ? `<h3>통산 순위</h3><ul class="climb">${ranksOf(C).filter((x) => x.v).map((x) => { const u = x.k === 'w' ? '승' : '개'; return `<li><span>${x.t}<small>${x.v.toLocaleString()}${u}</small></span><b>${x.rank > 30 ? `${x.last}위 밖` : `${x.rank}위`}</b><small>${x.next ? `${x.next.name} ${x.next.v.toLocaleString()}${u}까지 ${(x.next.v - x.v + 1).toLocaleString()}${u}` : '가장 높은 자리예요'}</small></li>`; }).join('')}</ul><p class="tip">실제 KBO 리그 선수들의 통산 기록과 견준 순위예요. 도루와 삼진은 2026시즌, 나머지는 2025시즌까지의 기록이에요.</p>` : ''}
      ${v ? `<h3>라이벌</h3><div class="rival" style="--c:${CLUBS[v.club].main}"><em>${v.num}</em><div><small>${CLUBS[v.club].name}</small><b>${v.name}</b><span>${sayLine(v.S.g || !v.hist.length ? v.S : v.hist.at(-1).S, arm)}</span></div><u><small>이긴 시즌</small>${C.F.rv || 0} : ${v.hist.length - (C.F.rv || 0)}</u></div>` : ''}
      ${C.awards.length ? `<h3>받은 상</h3><ul class="gain">${Object.entries(awards).map(([t, n]) => `<li><span>${t}</span><b>${n}번</b></li>`).join('')}</ul>` : ''}`;
  },
  careerRank(C) {
    const B = boards(C), n = C.stop; return `${n ? `<h3>개인 타이틀 경쟁</h3><p class="tip">시즌이 끝났을 때 맨 위에 있는 선수가 상을 받아요.${C.lvl ? '' : ` ${K.leagueKo(C, 1)}에 올라가면 내 이름도 나와요.`}</p><div class="fight">${B.map((b) => `<div><h4>${b.t}</h4><ol>${b.L.slice(0, 3).concat(b.rank > 3 ? [b.L[b.rank - 1]] : []).map((x) => `<li class="${x.me ? 'me' : x.rival ? 'rv' : ''}"><i>${b.L.indexOf(x) + 1}</i><span>${x.name}</span><b>${x.say}</b></li>`).join('') || '<li><span>아직 없어요</span></li>'}</ol></div>`).join('')}</div>` : ''}<h3>${C.land ? CLUBS[C.club].group : '구단'} 순위</h3><p class="tip">${K.landOf(C).fall}</p><table class="hist rank"><tr><th></th><th>구단</th><th>승</th><th>패</th><th>무</th><th>승률</th></tr>${ranked(C.table).map((x, i) => `<tr class="${x.id === C.club ? 'me' : ''} ${i === (C.land === 'mlb' ? 0 : C.land ? 2 : 4) ? 'cut' : ''}"><td>${i + 1}</td><td>${CLUBS[x.id].name}</td><td>${x.w}</td><td>${x.l}</td><td>${x.t}</td><td>${x.w + x.l ? K.dot3(x.w / (x.w + x.l)) : '-'}</td></tr>`).join('')}</table>${K.canRetire(C) ? '<button class="plain wipe" data-car="retire">은퇴하기</button>' : ''}`;
  },

  // ── 업적과 칭호 ──
  achRow(a, C, plain = false) {
    const got = !!C.ach[a.id], v = got ? a.n : Math.min(a.n, a.v(C)), f = a.won ? K.won : a.f || ((x) => Math.floor(x).toLocaleString() + (a.unit || '')), was = !got && this.store.d.fame.ach[a.id]; return `<li class="${got ? 'got' : ''} t${a.tier}">${medal(a.tier, got)}<div><b>${a.t}</b><small>${a.s}</small>${plain ? '' : got ? `<small class="when">${C.ach[a.id]}년차에 이룸${a.title ? `, 칭호 ‘${a.title}’` : ''}</small>` : `${a.n > 1 || a.f ? `<span class="go_">${bar((v / a.n) * 100)}<small>${f(v)} / ${f(a.n)}</small></span>` : ''}<small class="when">${a.title ? `칭호 ‘${a.title}’, ` : ''}훈련 점수 ${GIFT[a.tier]}점${was ? `. ${was} 선수가 먼저 이뤘어요` : ''}</small>`}</div></li>`;
  },
  careerAch(C, arm) {
    const L = listOf(arm), got = L.filter((a) => C.ach[a.id]), cat = this.args.cat || 'near', T = got.filter((a) => a.title).sort((a, b) => b.tier - a.tier), near = L.filter((a) => !C.ach[a.id] && a.n > 1 && a.v(C) > 0).map((a) => ({ a, p: a.v(C) / a.n })).sort((x, y) => y.p - x.p).slice(0, 6).map((x) => x.a), S = cat === 'near' ? near : L.filter((a) => a.cat === cat).sort((a, b) => !!C.ach[b.id] - !!C.ach[a.id] || a.tier - b.tier), n = [1, 2, 3, 4].map((t) => got.filter((a) => a.tier === t).length);
    return `<div class="tally_"><div><small>이룬 업적</small><b>${got.length}<u> / ${L.length}</u></b></div>${n.map((x, i) => `<span>${medal(i + 1, x > 0)}<b>${x}</b></span>`).join('')}</div><h3>칭호</h3>${T.length ? `<div class="wear">${T.map((a) => `<button data-car="wear" data-v="${a.id}" class="title t${a.tier} ${C.title === a.id ? 'on' : ''}" aria-pressed="${C.title === a.id}">${a.title}</button>`).join('')}</div><p class="tip">하나를 골라 달면 타석에 들어설 때 이름 위에 나와요.</p>` : '<p class="tip">업적을 이루면 칭호를 얻어요. 타석에 들어설 때 이름 위에 나와요.</p>'}${seg('cat', [['near', '거의 다 온 것'], ...Object.entries(CATS)], cat)}<ul class="medals">${S.map((a) => this.achRow(a, C)).join('') || '<li><div><small>경기를 뛰면 여기에 나와요.</small></div></li>'}</ul>${this.hallList()}`;
  },
  hallList() { const H = this.store.d.fame.hall; return H.length ? `<h3>은퇴한 선수들</h3><ul class="hall">${H.map((x) => `<li class="${x.fame ? 'in' : ''}"><em>${x.num}</em><div><b>${x.name}${badge(x.title)}</b><small>${POS[x.pos]}, ${x.n}시즌, WAR ${x.war}, 업적 ${x.ach}개</small></div><u>${x.fame ? '<small>명예의 전당</small>' : ''}${x.score}점</u></li>`).join('')}</ul>` : ''; },

  // ── 경기 중에 내 기록 자세히 보기 ──
  careerStats() {
    const g = this.game, M = g.M; if (!this.run?.career || g.paused || this.pz || !M?.live || M.done || !['set', 'live', 'ticker', 'verdict'].includes(g.mode)) return false; g.paused = true; g.in.keys.clear(); const C = M.C, L = M.live(), arm = L.arm, B = M.box.home.find((q) => q.i === M.idx), st = C.post ? '가을야구 오늘' : `${C.year}년차 ${K.leagueKo(C)}`, t = titleOf(C), cw = (C.land ? C.hist.filter((h) => h.land === C.land).reduce((s, h) => s + (h.war || 0), 0) + seasonWar(C) : C.hist.filter((h) => !h.land).reduce((s, h) => s + (h.war || 0), 0) + (C.hist.at(-1)?.y === C.year ? 0 : seasonWar(C))) + (C.lvl && !C.post ? L.war - M.war_(L.base) : 0);
    const now = M.nums(), more = arm ? [['승', L.S.w], ['세이브', L.S.sv], ['이닝', K.innOf(L.S.o)], ['삼진', L.S.k], ['볼넷', L.S.bb], ['맞은 안타', L.S.h]] : [['안타', L.S.h], ['홈런', L.S.hr], ['타점', L.S.rbi], ['도루', L.S.sb], ['볼넷', L.S.bb], ['삼진', L.S.so], ['출루율', L.S.pa ? K.dot3((L.S.h + L.S.bb) / L.S.pa) : '-'], ['장타율', L.S.ab ? K.dot3(K.opsOf(L.S) - (L.S.h + L.S.bb) / L.S.pa) : '-']], cells = (X, c = '') => `<div class="cells ${c}">${X.map(([a, b]) => `<div><small>${a}</small><b>${b}</b></div>`).join('')}</div>`;
    this.pz = document.createElement('div'); this.pz.className = 'app pause stats'; this.pz.innerHTML = `<section><h2>${C.name}${badge(t)}</h2><p class="who_">${K.jobKo(C)}, 팬 ${C.fans.toLocaleString()}명</p><h3>오늘</h3>${arm ? cells([['이닝', K.innOf(L.day.o)], ['실점', L.day.r], ['삼진', L.day.k], ['볼넷', L.day.bb]]) : `<p class="log">${B.log.length ? B.log.map((x) => `<i class="${/안타|루타|홈런/.test(x) ? 'hit' : ''}">${x}</i>`).join('') : '아직 타석에 서지 않았어요.'}</p>`}<h3>${st}</h3>${cells(now, 'main')}${cells(more)}<h3>${C.land ? K.leagueKo(C, 1) : '1군'} 통산</h3>${L.T.g ? this.careerTable([], arm, [L.T, cw]) : '<p class="tip">아직 기록이 없어요.</p>'}<p class="tip">${arm ? 'WHIP는 한 이닝에 내보낸 주자의 수, FIP는 수비의 도움을 뺀 평균자책점이에요. 낮을수록 좋아요.' : 'wRC+는 100이 리그 평균이에요. 높을수록 점수를 많이 만드는 타자예요.'} WAR는 내가 팀에 더 안긴 승리예요.</p><button class="big" data-resume data-first>돌아가기<kbd>Tab</kbd></button></section>`; document.body.appendChild(this.pz); this.pz.addEventListener('click', (e) => this.click(e)); this.pz.querySelector('[data-first]').focus({ preventScroll: true }); return true;
  },
  // 내 선수의 응원가: 이름, 등번호, 유형으로 지은 노래를 들어 보고, 마음에 들 때까지 다시 만듦
  songOf(C) { return ofCareer(C, CLUBS[C.club].short); },
  careerSong(C) {
    const w = this.songOf(C), S = compose(w, w.seed, w.mood), on = this.sound?.cheer?.on?.demo; return [`<div class="song"><h3>${C.name} 응원가<small>${Math.round(S.bpm)}박, ${MOODS.find((m) => m[0] === S.mood)[1]}</small></h3><ol>${S.lyric.map((t) => `<li>${t}</li>`).join('')}</ol></div><div class="set"><label>분위기</label><div class="seg" role="group">${MOOD.map(([k, t]) => `<button data-car="mood" data-v="${k}" aria-pressed="${(C.tune?.mood || '') === k}" class="${(C.tune?.mood || '') === k ? 'on' : ''}">${t}</button>`).join('')}</div></div><p class="tip">내가 ${C.pos === 1 ? '마운드에 오르면' : '타석에 서면'} 1루 쪽 관중석에서 이 노래를 불러요. 이름과 등번호, 선수 유형에 맞춰 노랫말과 가락을 새로 지었어요.</p>`, `<button class="big" data-car="hear" data-first>${on ? '멈추기' : '들어 보기'}<kbd>Enter</kbd></button><button class="quiet" data-car="tune">다시 만들기</button>`];
  },
  careerSing(C) {
    const Y = this.sound?.cheer, b = this.root.querySelector('[data-car="hear"]'); clearInterval(this.singing); if (!Y) return; if (Y.on?.demo) { Y.stop(0.2); if (b) b.firstChild.textContent = '들어 보기'; this.root.querySelectorAll('.song li').forEach((e) => e.classList.remove('on')); return; } const s = Y.try_(this.songOf(C)); if (b) b.firstChild.textContent = '멈추기';
    this.singing = setInterval(() => { const L = this.root.querySelectorAll('.song li'); if (!Y.on?.demo || !L.length) return clearInterval(this.singing); const t = ((Y.beat % s.S.beats) + s.S.beats) % s.S.beats, i = Math.min(4, Math.floor(t / 8)); L.forEach((e, k) => e.classList.toggle('on', k === i)); }, 100);
  },
  careerHall(C) { this.page('hub', '커리어 모드', `<div class="card_" style="--c:${CLUBS[C.club].main}"><em>${C.num}</em><div><small>은퇴한 선수</small><b>${C.name}${badge(titleOf(C))}</b><span>${POS[C.pos]}, ${C.hist.length}시즌</span></div><u><small>${C.fame ? '명예의 전당' : '선수 점수'}</small>${C.score}</u></div><p class="tip">${C.fame ? '명예의 전당에 이름을 남겼어요.' : `${HALL}점을 넘으면 명예의 전당에 올라요.`} WAR, 상, 우승, 통산 순위를 모아 점수를 매겨요.</p>${this.careerRec(C, K.isArm(C))}${this.careerAch(C, K.isArm(C))}`, '<button class="big" data-car="fresh" data-first>새 선수로 시작<kbd>Enter</kbd></button>'); },

  // ── 누르기 ──
  careerSaved() { const C = this.store.d.car; return C?.game ? CareerMatch.load(C.game, C) : null; },
  careerDo(k, v, b) {
    const S = this.store, C = S.d.car, N = this.new_, val = v === 'true' ? true : v === 'false' ? false : isNaN(v) || v === undefined ? v : +v, again = (tab = this.args.tab) => { this.keep(); const e = this.root.querySelector('.rows'), y = e?.scrollTop || 0; this.show('career', { tab, cat: this.args.cat }); const n = this.root.querySelector('.rows'); if (n && k !== 'tab' && k !== 'card') n.scrollTop = y; };
    if (!C) { if (k === 'pos' || k === 'left' || k === 'type') { N[k] = val; return again(); } if (k === 'make') { S.d.car = K.newCareer({ ...N, num: N.num === '' ? '' : N.num, gift: this.gift() }); this.new_ = null; return again('next'); } return; }
    if (k === 'hear') return this.careerSing(C); if (k === 'tune' || k === 'mood') { C.tune = { n: C.tune?.n || 0, mood: C.tune?.mood || '' }; if (k === 'tune') C.tune.n++; else C.tune.mood = v; again('song'); return this.careerSing(C); } if (k === 'tab') return again(v); if (k === 'card') { const club = C.club; K.answer(C, +v); if (club !== C.club) this.clubs_ = null; return again('next'); } if (k === 'way') { if (!b.dataset.sure && b.dataset.ask !== '') { b.dataset.sure = 1; b.textContent = b.dataset.ask || `${b.textContent}, 한 번 더 누르기`; b.classList.add('sure'); return; } K.go(C, v, b.dataset.o); this.clubs_ = null; this.sang = null; return again(C.Q.length ? 'next' : 'way'); } if (k === 'today') { K.today(C, v === 'arm'); this.clubs_ = null; } else if (k === 'goal') C.goal = +v; else if (k === 'prep') C.prep = v; else if (k === 'only') C.only = val; else if (k === 'up') K.train(C, v); else if (k === 'auto') K.spend(C); else if (k === 'perk') K.equip(C, v); else if (k === 'wear') K.wear(C, v); else if (k === 'cat') this.args.cat = v; else if (k === 'play') return this.careerPlay(); else if (k === 'sim') { this.careerSim(C); return again('next'); }
    else if (k === 'simall') { for (let i = 0; i < K.STOPS && !C.post && !C.done; i++) { this.careerSim(C); const at = C.Q.findIndex((q) => q.k !== 'week' && !(q.k === 'ach' && q.L.every((id) => ACH[id].tier < 2))); if (at >= 0) { C.Q.splice(0, Math.max(0, at - 1)); break; } } return again('next'); }
    else if (k === 'retire' || k === 'fresh') { if (k === 'fresh') { S.d.car = null; return again(); } if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = '한 번 더 누르면 은퇴해요'; b.classList.add('sure'); return; } K.retire(C); return again('next'); } again();
  },
  careerSim(C) { C.game = null; C.prep ||= 'study'; if (C.post) K.postSim(C); else K.advance(C); },
  careerPlay() {
    const S = this.store, C = S.d.car; C.prep ||= 'study'; const M = this.careerSaved() || new CareerMatch(C, { level: S.opt.level }); M.level = this.game.level; M.goal = K.GOAL[C.goals[C.goal]][0]; M.onSave = (x) => { C.game = x.done ? null : x.save(); S.save(); }; this.begin({ match: true, career: C, from: { s: 'career', a: { tab: 'next' } } }); this.league(); this.dress(); if (C.land) this.sky(K.landOf(C).sky); C.game = M.save(); S.save(); this.game.startMatch(M);
  },
  // 경기가 끝나자마자 적어 둠: 기록지를 보다가 꺼도 잃지 않게
  careerDone(r, M) { const C = M.C; C.game = null; K.fill(C); r.got = K.GOAL[C.goals[C.goal]][2](r.me); const f = C.fans, had = new Set(Object.keys(C.ach)); if (C.post) K.postDone(C, r.me, r.win, r.x); else K.advance(C, r.me, r.win, r.x); r.ach = Object.keys(C.ach).filter((id) => !had.has(id)).map((id) => ACH[id]); r.fans = Math.max(0, C.fans - f); this.keep(); },
};
