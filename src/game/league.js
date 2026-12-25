// 커리어 모드의 리그: KBO 열 구단의 이름과 색, 선수 이름, 순위표.
import { TEAMS } from '../gfx/teams.js';
import { CLUB, setRoster } from './roster.js';
import { squadOf } from './players.js';
import { FAR, FARS } from './world.js';

// main 모자와 소매, accent 테두리, c 점수판의 색, mark 가슴 글씨. 앞의 영어 이름표는 저장 자료에 적힌 것이라 바꾸지 않음. 로고 대신 보통 글꼴로 이름만 적음
const club = (id, name, short, mark, main, accent, c) => ({ id, name, short, mark, letter: mark[0], main, accent, c });
export const CLUBS = {
  waves: club('waves', 'KIA 타이거즈', 'KIA', 'KIA', '#b3122a', '#1c1c20', '#c8102e'),
  wolves: club('wolves', '삼성 라이온즈', '삼성', 'Samsung', '#0d4a94', '#b9c3cf', '#1f5fbf'),
  knights: club('knights', 'LG 트윈스', 'LG', 'LG', '#22222a', '#c0184c', '#a5204c'),
  cranes: club('cranes', 'KT 위즈', 'KT', 'KT', '#17171b', '#d8232f', '#565b68'),
  otters: club('otters', '두산 베어스', '두산', 'Doosan', '#15183c', '#cf2a33', '#343a80'),
  falcons: club('falcons', '한화 이글스', '한화', 'Hanwha', '#d85a12', '#1d2433', '#e2681f'),
  climbers: club('climbers', 'NC 다이노스', 'NC', 'NC', '#1b4478', '#c3a077', '#2f6aa8'),
  storms: club('storms', '키움 히어로즈', '키움', 'Kiwoom', '#6a1029', '#d9b8c0', '#8d2446'),
  sailors: club('sailors', '롯데 자이언츠', '롯데', 'Lotte', '#0b2550', '#cc2233', '#2a56a0'),
  anchors: club('anchors', 'SSG 랜더스', 'SSG', 'SSG', '#a8182c', '#f0b632', '#c0392b'),
};
export const IDS = Object.keys(CLUBS);
Object.assign(CLUBS, FAR);
// 그 나라에서 만나는 모든 구단과, 순위를 함께 다투는 구단들
export const clubsOf = (land) => (land ? FARS.filter((x) => FAR[x].land === land) : IDS);
export const groupOf = (id) => (FAR[id] ? FARS.filter((x) => FAR[x].group === FAR[id].group) : IDS);

// 구단마다 늘 같은 선수들(players.js). 번호는 roster.js와 같은 자리
export const rosterOf = (id, turn = 0) => squadOf(id, turn).list;
// 두 팀의 옷과 이름을 그 구단으로 바꿈. 홈은 흰 유니폼, 원정은 회색 유니폼. turn, homeTurn: 상대와 우리의 몇 번째 선발이 나오나, guest: { i, name, num } 그 자리에 대신 서는 선수(라이벌), me: 내 선수의 자리
export function setClubs(home = 'waves', away = 'wolves', { turn = 0, homeTurn = 0, guest = null, me = -1 } = {}) {
  for (const [side, id] of [['home', home], ['away', away]]) {
    const K = CLUBS[id], T = TEAMS[side], h = side === 'home'; Object.assign(T, { name: K.name, short: K.short, mark: K.mark, letter: K.letter, main: K.main, accent: K.accent, ink: K.main, num: K.main, edge: h || K.id === 'wolves' ? (h ? K.accent : '#ffffff') : '#ffffff' });
    Object.assign(CLUB[side], { id, name: K.name, short: K.short, c: K.c, land: K.land || null }); const Q = squadOf(id, h ? homeTurn : turn), L = Q.list.map((x, i) => ({ ...x, size: Q.size?.[i] ?? null })); if (!h && guest) L[guest.i] = { name: guest.name, num: guest.num, size: 0.1 }; if (h && L[me]) L[me].size = 0; setRoster(side, L);
  }
}

// ── 순위표: 구단마다 힘을 두고, 열두 경기씩 치른 셈을 더함 ──
export function newTable(r, mine) { return groupOf(mine).map((id) => ({ id, p: 0.5 + (r() - 0.5) * 0.2 + (id === mine ? 0.01 : 0), w: 0, l: 0, t: 0 })); }
export function playRound(T, r, n = 12, mine = null, edge = 0) { // mine: 내 구단. edge: 내가 뛰어 보태는 힘
  for (const x of T) { const p = Math.max(0.25, Math.min(0.75, x.p + (x.id === mine ? edge : 0))); for (let i = 0; i < n; i++) { const u = r(); if (u < 0.02) x.t++; else if (u < 0.02 + p * 0.98) x.w++; else x.l++; } } return T;
}
export const ranked = (T) => [...T].sort((a, b) => b.w / Math.max(1, b.w + b.l) - a.w / Math.max(1, a.w + a.l));
export const rankOf = (T, id) => ranked(T).findIndex((x) => x.id === id) + 1;
