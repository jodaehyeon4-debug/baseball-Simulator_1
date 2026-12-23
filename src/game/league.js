// 커리어 모드의 리그: 가상 구단 열 곳의 이름과 색, 선수 이름, 순위표.
import { TEAMS } from '../gfx/teams.js';
import { CLUB, setRoster } from './roster.js';
import { squadOf } from './players.js';

// main 모자와 소매, accent 테두리, c 점수판의 색, mark 가슴 글씨. 이름은 모두 지어낸 것
const club = (id, name, short, mark, main, accent, c) => ({ id, name, short, mark, letter: mark[0], main, accent, c });
export const CLUBS = {
  waves: club('waves', '섬진강 웨이브스', '웨이브스', 'Waves', '#12305e', '#e4572e', '#2b57c4'),
  wolves: club('wolves', '지리산 울브스', '울브스', 'Wolves', '#8f1d2c', '#1d1f24', '#c9203c'),
  knights: club('knights', '한강 나이츠', '나이츠', 'Knights', '#23262d', '#c9a227', '#6b7385'),
  cranes: club('cranes', '낙동강 크레인스', '크레인스', 'Cranes', '#0d5c63', '#d9e2e1', '#148a94'),
  otters: club('otters', '금강 오터스', '오터스', 'Otters', '#5a3318', '#e9b44c', '#a1622f'),
  falcons: club('falcons', '영산강 팰컨스', '팰컨스', 'Falcons', '#3b1f6e', '#d7c9f2', '#6f45c1'),
  climbers: club('climbers', '설악산 클라이머스', '클라이머스', 'Climbers', '#1d5133', '#e8e2cf', '#2f8a56'),
  storms: club('storms', '한라산 스톰스', '스톰스', 'Storms', '#b8470f', '#1b2a41', '#e2681f'),
  sailors: club('sailors', '동해 세일러스', '세일러스', 'Sailors', '#0a6aa6', '#f3d54e', '#1e8fd6'),
  anchors: club('anchors', '서해 앵커스', '앵커스', 'Anchors', '#4a1530', '#e7b9c6', '#a83a68'),
};
export const IDS = Object.keys(CLUBS);

// 구단마다 늘 같은 선수들(players.js). 번호는 roster.js와 같은 자리
export const rosterOf = (id, turn = 0) => squadOf(id, turn).list;
// 두 팀의 옷과 이름을 그 구단으로 바꿈. 홈은 흰 유니폼, 원정은 회색 유니폼. turn, homeTurn: 상대와 우리의 몇 번째 선발이 나오나, guest: { i, name, num } 그 자리에 대신 서는 선수(라이벌), me: 내 선수의 자리
export function setClubs(home = 'waves', away = 'wolves', { turn = 0, homeTurn = 0, guest = null, me = -1 } = {}) {
  for (const [side, id] of [['home', home], ['away', away]]) {
    const K = CLUBS[id], T = TEAMS[side], h = side === 'home'; Object.assign(T, { name: K.name, short: K.short, mark: K.mark, letter: K.letter, main: K.main, accent: K.accent, ink: K.main, num: K.main, edge: h || K.id === 'wolves' ? (h ? K.accent : '#ffffff') : '#ffffff' });
    Object.assign(CLUB[side], { id, name: K.name, short: K.short, c: K.c }); const Q = squadOf(id, h ? homeTurn : turn), L = Q.list.map((x, i) => ({ ...x, size: Q.size?.[i] ?? null })); if (!h && guest) L[guest.i] = { name: guest.name, num: guest.num, size: 0.1 }; if (h && L[me]) L[me].size = 0; setRoster(side, L);
  }
}

// ── 순위표: 구단마다 힘을 두고, 열두 경기씩 치른 셈을 더함 ──
export function newTable(r, mine) { return IDS.map((id) => ({ id, p: 0.5 + (r() - 0.5) * 0.2 + (id === mine ? 0.01 : 0), w: 0, l: 0, t: 0 })); }
export function playRound(T, r, n = 12, mine = null, edge = 0) { // mine: 내 구단. edge: 내가 뛰어 보태는 힘
  for (const x of T) { const p = Math.max(0.25, Math.min(0.75, x.p + (x.id === mine ? edge : 0))); for (let i = 0; i < n; i++) { const u = r(); if (u < 0.02) x.t++; else if (u < 0.02 + p * 0.98) x.w++; else x.l++; } } return T;
}
export const ranked = (T) => [...T].sort((a, b) => b.w / Math.max(1, b.w + b.l) - a.w / Math.max(1, a.w + a.l));
export const rankOf = (T, id) => ranked(T).findIndex((x) => x.id === id) + 1;
