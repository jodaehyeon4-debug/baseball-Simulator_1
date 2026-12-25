// 커리어 모드의 경쟁자들: 시즌마다 개인 타이틀을 다투는 다른 구단의 선수들과, 데뷔 때부터 함께 가는 라이벌 한 명.
import { CLUBS, IDS, clubsOf } from './league.js';
import { everyone, squadOf } from './players.js';
import { landOf } from './world.js';
import { matesOf, mateWar, nextRival, runMate, turnMate } from './mate.js';
import { rng, stir } from '../sim/base.js';
import { add, avgOf, dot3, eraOf, innOf, lineOf, sample, warOf } from './stats.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), pick = (L, r) => L[Math.floor(r() * L.length)];
// 어떤 선수들이 다투나: 거포 둘, 교타자 둘, 발 빠른 선수 둘, 두루 잘하는 선수 하나 / 선발 넷, 마무리 셋
const BAT = [{ pow: 97, con: 62, eye: 68, spd: 40 }, { pow: 90, con: 66, eye: 64, spd: 45 }, { pow: 55, con: 92, eye: 80, spd: 60 }, { pow: 62, con: 87, eye: 74, spd: 55 }, { pow: 42, con: 72, eye: 68, spd: 93 }, { pow: 50, con: 68, eye: 64, spd: 88 }, { pow: 80, con: 80, eye: 76, spd: 66 }];
const ARM = [{ role: 'start', vel: 88, brk: 86, ctl: 70 }, { role: 'start', vel: 70, brk: 80, ctl: 92 }, { role: 'start', vel: 92, brk: 76, ctl: 62 }, { role: 'start', vel: 74, brk: 74, ctl: 78 }, { role: 'close', vel: 90, brk: 82, ctl: 74 }, { role: 'close', vel: 82, brk: 86, ctl: 70 }, { role: 'close', vel: 76, brk: 74, ctl: 80 }];
// 그 구단에서 이 재주에 어울리는 선수들의 이름. 그래서 홈런 1위를 다투는 선수를 경기에서도 거포로 만남
function likely(club, A, role) {
  if (role) return everyone(club).filter((p) => (role === 'close' ? p.i === 12 : p.i === 0)).map((p) => p.name); const Q = squadOf(club), ok = (b) => (A.pow > 80 && A.con < 80 ? b.pow > 0.75 : A.spd > 80 ? b.spd > 0.65 : A.con > 80 && A.pow < 75 ? b.eye > 0.5 : b.pow > 0.3 && b.eye > 0.3); return Q.order.filter((i) => ok(Q.bats[i])).map((i) => Q.list[i].name);
}
function star(clubs, A, role, used, r) { for (let i = 0; i < 200; i++) { const club = pick(clubs, r), L = likely(club, A, role).filter((n) => !used.has(n)); if (L.length) { const name = pick(L, r); used.add(name); return { name, club }; } } const club = clubs[0], name = everyone(club).find((p) => !used.has(p.name)).name; used.add(name); return { name, club }; }
// 명단이 바뀌기 전에 저장한 경쟁자의 이름을 지금 명단의 선수로 바꿈
export function renameRace(C) { const bad = C.race.filter((x) => !everyone(x.club).some((p) => p.name === x.name)); if (!bad.length) return; const r = rng(stir(C.seed + C.year)), used = new Set(C.race.map((x) => x.name)); for (const x of bad) Object.assign(x, star([x.club, ...clubsOf(C.land).filter((k) => k !== C.club)], x.A, x.role, used, r)); }
export function newRace(C, r) {
  const arm = C.pos === 1, used = new Set([C.rival?.name, ...(C.peers || []).map((x) => x.name)]), clubs = clubsOf(C.land).filter((x) => x !== C.club); return (arm ? ARM : BAT).map((T) => { const { role, ...K } = T, A = { con: 60, pow: 60, eye: 60, spd: 55, glv: 60, arm: 60, vel: 65, ctl: 65, brk: 65, sta: 78, hrt: 65 }; for (const k in K) A[k] = Math.round(K[k] + (r() - 0.5) * 12); return { ...star(clubs, A, role || null, used, r), A, role: role || null, S: lineOf(arm) }; });
}
export function newRival(C, r) {
  const arm = C.pos === 1, A = { ...C.A }; for (const k in A) A[k] = clamp(A[k] + Math.round((r() - 0.5) * 10) + 3, 35, 66); const club = pick(IDS.filter((x) => x !== C.club), r), name = pick(['백도현', '윤서준', '한지후', '류강현', '서은호', '차민재', '남궁혁', '고은찬'].filter((x) => x !== C.name), r);
  return { name, club, num: 2 + Math.floor(r() * 60), A, lvl: 0, S: lineOf(arm), hist: [], role: arm ? 'start' : null };
}
// 보름 동안 모두가 경기를 치름
// side: 투타 겸업의 다른 한쪽을 셈하는 때. 먼저 키운 선수들은 한 번만 뛰어야 함
export function runRace(C, r, n = 12, side = false) {
  for (const x of C.race) add(x.S, sample({ A: x.A, pos: C.pos, lvl: 1, role: x.role, no: x.A.pow > 78 ? 4 : x.A.spd > 78 ? 1 : 3 }, n, r)); if (!side) for (const m of matesOf(C)) runMate(C, m, r, n, add); const v = C.rival; if (v.lvl && !v.P) add(v.S, sample({ A: v.A, pos: C.pos, lvl: 1, role: v.role, no: 3 }, n, r));
}
// 해가 바뀜: 라이벌도 자람
export function nextRace(C, r, side = false) {
  if (C.rival.P) { if (!side) { for (const m of matesOf(C)) turnMate(C, m); const old = C.rival, v = nextRival(C); if (v) { const q = C.Q.find((x) => x.k === 'mate' && x.d.t === 'out' && x.d.id === old.id); if (q) q.d.next = true; } } C.race = newRace(C, r); return; }
  const v = C.rival, k = C.age < 22 ? 5 : C.age < 26 ? 4 : C.age < 30 ? 2.2 : C.age < 33 ? 0.6 : -1.4; for (const a in v.A) v.A[a] = clamp(Math.round(v.A[a] + k + (r() - 0.5) * 4), 35, 95); v.lvl = 1; v.S = lineOf(C.pos === 1); C.race = newRace(C, r);
}
export const rivalWar = (C) => C.rival.P ? mateWar(C.rival) : warOf(C.rival.S, { pos: C.pos, glv: C.rival.A.glv, start: C.rival.role === 'start' });

// 다투는 부문: [상의 이름, 적는 이름, 값, 적는 법, 낮을수록 좋음, 자격]
const need = (t, g) => t * 3.1 * g;                                                      // 규정타석: 팀이 치른 경기의 3.1배
export const FIGHT = {
  bat: [['타격왕', '타율', avgOf, dot3, false, (s, n, g) => s.pa >= need(n, g)], ['홈런왕', '홈런', (s) => s.hr, (v) => v + '개'], ['타점왕', '타점', (s) => s.rbi, (v) => v + '개'], ['도루왕', '도루', (s) => s.sb, (v) => v + '개']],
  arm: [['다승왕', '승리', (s) => s.w, (v) => v + '승'], ['평균자책점왕', '평균자책점', eraOf, (v) => v.toFixed(2), true, (s, n, g) => s.o >= n * g * 2.2], ['탈삼진왕', '삼진', (s) => s.k, (v) => v + '개'], ['세이브왕', '세이브', (s) => s.sv, (v) => v + '개']],
};
// 부문 하나의 순위표. me: 내 줄, need: 규정을 아직 못 채웠는지
export function board(C, i, n = C.stop) {
  const [award, t, f, say, low, ok] = FIGHT[C.pos === 1 ? 'arm' : 'bat'][i], L = [...C.race.map((x) => ({ name: x.name, club: x.club, S: x.S })), ...matesOf(C).filter((v) => v.lvl && (v.land || null) === (C.land || null) && (v.pos === 1) === (C.pos === 1)).map((v) => ({ name: v.name, club: v.club, S: v.S, rival: true })), ...(C.rival.lvl && !C.rival.P && !C.land ? [{ name: C.rival.name, club: C.rival.club, S: C.rival.S, rival: true }] : []), { name: C.name, club: C.club, S: C.S[1], me: true }].filter((x) => (ok ? ok(x.S, n, landOf(C).avg) : f(x.S) > 0)).map((x) => ({ ...x, v: f(x.S) })).sort((a, b) => (low ? a.v - b.v : b.v - a.v)); return { award, t, L: L.map((x) => ({ ...x, say: say(x.v) })), rank: L.findIndex((x) => x.me) + 1 };
}
export const boards = (C) => [0, 1, 2, 3].map((i) => board(C, i));
export const sayLine = (s, arm) => (arm ? (s.o ? `${innOf(s.o)}이닝, 평균자책점 ${eraOf(s).toFixed(2)}, 삼진 ${s.k}개` : '아직 아래 리그에 있어요') : s.pa ? `타율 ${dot3(avgOf(s))}, 홈런 ${s.hr}개, 타점 ${s.rbi}개` : '아직 아래 리그에 있어요');
export const clubOf = (id) => CLUBS[id];
