// 커리어 모드의 리그: 가상 구단 열 곳의 이름과 색, 선수 이름, 순위표.
import { rng, stir } from '../sim/base.js';
import { TEAMS } from '../gfx/teams.js';
import { CLUB, setRoster } from './roster.js';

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

const FAMILY = [...'김이박최정강조윤장임한오서신권황안송류홍전고문양손배백허남심노하곽성차주우구민진'], GIVEN = ['태경', '준혁', '건우', '민석', '성훈', '재윤', '동건', '승현', '진욱', '상혁', '도윤', '기백', '정환', '용진', '창모', '병헌', '규석', '원준', '찬혁', '인성', '경민', '광민', '세준', '효준', '태산', '시원', '근우', '무경', '한솔', '치영', '강민', '우람', '석환', '지혁', '형준', '명기', '보근'];
// 구단마다 늘 같은 선수 열세 명(번호는 roster.js와 같은 자리)
export function rosterOf(id) {
  const r = rng(stir([...id].reduce((s, c) => s * 31 + c.charCodeAt(0), 7) % 1e9)), G = GIVEN, got = new Set(), nums = new Set(), L = []; r();
  while (L.length < 13) { const f = FAMILY[Math.floor(r() * FAMILY.length)], g = G[Math.floor(r() * G.length)], n = 1 + Math.floor(r() * 68); if (got.has(g) || got.has('f' + f) || nums.has(n)) continue; got.add(g).add('f' + f); nums.add(n); L.push([f + g, n]); } return L;
}
// 두 팀의 옷과 이름을 그 구단으로 바꿈. 홈은 흰 유니폼, 원정은 회색 유니폼. null이면 처음 두 팀으로
export function setClubs(home = 'waves', away = 'wolves') {
  for (const [side, id] of [['home', home], ['away', away]]) {
    const K = CLUBS[id], T = TEAMS[side], h = side === 'home'; Object.assign(T, { name: K.name, short: K.short, mark: K.mark, letter: K.letter, main: K.main, accent: K.accent, ink: K.main, num: K.main, edge: h || K.id === 'wolves' ? (h ? K.accent : '#ffffff') : '#ffffff' });
    Object.assign(CLUB[side], { id, name: K.name, short: K.short, c: K.c }); setRoster(side, id === (h ? 'waves' : 'wolves') ? null : rosterOf(id));
  }
}

// ── 순위표: 구단마다 힘을 두고, 열두 경기씩 치른 셈을 더함 ──
export function newTable(r, mine) { return IDS.map((id) => ({ id, p: 0.5 + (r() - 0.5) * 0.2 + (id === mine ? 0.01 : 0), w: 0, l: 0, t: 0 })); }
export function playRound(T, r, n = 12, mine = null, edge = 0) { // mine: 내 구단. edge: 내가 뛰어 보태는 힘
  for (const x of T) { const p = Math.max(0.25, Math.min(0.75, x.p + (x.id === mine ? edge : 0))); for (let i = 0; i < n; i++) { const u = r(); if (u < 0.02) x.t++; else if (u < 0.02 + p * 0.98) x.w++; else x.l++; } } return T;
}
export const ranked = (T) => [...T].sort((a, b) => b.w / Math.max(1, b.w + b.l) - a.w / Math.max(1, a.w + a.l));
export const rankOf = (T, id) => ranked(T).findIndex((x) => x.id === id) + 1;
