// 커리어 모드에서 내가 먼저 키운 선수들: 새로 키우는 선수와 같은 해에 데뷔한 것으로 치고, 라이벌이 되어 같은 리그에서 뛴다.
// 그 선수가 몇 년차에 어느 구단에서 어떤 능력으로 얼마나 잘했는지(P)를 해마다 따라가고, 아직 뛰지 않은 해는 자라던 빠르기대로 내다본다.
import { CLUBS, clubsOf } from './league.js';
import { TYPES, newCareer, ovr } from './career.js';
import { levelOf } from './world.js';
import { eraOf, fipOf, lineOf, opsOf, sample, warOf } from './stats.js';
import { rng, stir } from '../sim/base.js';
import { jo } from './why.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), sum = (L) => L.reduce((s, x) => s + x, 0);
const FADE = { arm: ['vel', 'sta', 'brk'], bat: ['spd', 'pow', 'glv', 'arm'] }, SKILL = { arm: ['vel', 'brk', 'ctl'], bat: ['con', 'pow', 'eye'] }, kind = (pos) => (pos === 1 ? 'arm' : 'bat');
const DEBUT = 18, OLD = 33, LAST = 40;                                                      // y년차의 나이는 18 + y. 서른셋부터 몸이 줄고(career.js의 winter), 마흔까지 뜀
const lost = (y) => { let n = 0; for (let a = OLD; a <= DEBUT + y; a++) n += a - 31; return n; };      // y년차까지 나이 때문에 줄어든 능력
export const ovrOf = (A, pos) => ovr({ A, pos });

// ── 걸어온 길: 해마다의 능력(A), 성적이 능력보다 얼마나 좋았나(e), 1군에 올라간 때(up: 0 처음부터, 1 못 올라감) ──
export function trace(C) {
  const war = (H) => sum((H || []).map((h) => h.war || 0)), T = C.two, side = T && war(T.hist) > war(C.hist) ? T : null, X = side ? { ...C, pos: T.pos, A: T.A, S: T.S, hist: T.hist, role: T.role } : C, k = kind(X.pos), now = X.hist.at(-1)?.y === C.year || C.done ? 0 : C.year, last = now || X.hist.at(-1)?.y || 1;
  const first = !side && TYPES[k][C.type] ? newCareer({ pos: X.pos, type: C.type, seed: C.seed }).A : null, young = (key) => (first?.[key] ?? Math.min(X.A[key], 46));
  // 해마다의 능력을 적어 두기 전에 키운 선수는 처음과 지금을 이어서 되짚음. 싼 점수로 크는 처음에 더 빨리 자람
  const back = (y) => { const A = {}, f = clamp((y - 0.5) / last, 0, 1) ** 0.65; for (const key in X.A) { const cut = FADE[k].includes(key), top = X.A[key] + (cut ? lost(last) : 0); A[key] = Math.round(clamp(young(key) + (Math.min(top, 99) - young(key)) * f - (cut ? lost(y) : 0), 30, 99)); } return A; };
  const step = (y, S, A, club, land, job, part) => {
    const top = S[1].g, all = S[0].g + top, lvl = top && (top >= S[0].g || !S[0].g) ? 1 : top > 20 ? 1 : 0, s = S[lvl], role = X.pos === 1 ? roleBy(s) || job || 'mid' : null, up = all ? (part < 1 && !top ? (ovrOf(A, X.pos) >= 52 ? 0.6 : 1) : clamp(1 - top / all, 0, 1)) : ovrOf(A, X.pos) >= 55 ? 0.4 : 1; return { y, age: DEBUT + y, club, land: land || null, A, role, up: top || !all || part < 1 ? +up.toFixed(2) : 1, e: edge(s, A, X.pos, lvl, land, role, C.seed + y), w: +warOf(S[1], { pos: X.pos, glv: A.glv ?? 60, start: role === 'start' }).toFixed(1), ...(part < 1 ? { part: +part.toFixed(2) } : {}) };
  };
  const P = X.hist.map((h) => step(h.y, h.S, h.A || back(h.y), h.club, h.land, null, 1)); if (now) P.push(step(now, X.S, { ...X.A }, C.club, C.land, X.role, C.stop / 12));
  return { id: C.seed, key: `${C.n}/${C.year}/${C.stop}/${C.done ? 1 : 0}`, name: C.name, num: C.num, left: !!C.left, pos: X.pos, type: C.type, end: C.done ? last : null, P, war: +war(X.hist).toFixed(1) };
}
const roleBy = (s) => (!s.g || s.k === undefined ? null : s.sv >= 5 && s.o / s.g < 6 ? 'close' : s.o / s.g >= 9 ? 'start' : 'mid');
// 같은 능력의 선수가 보통 내는 성적과 실제 성적의 차이를 능력 점수로 바꿈. 조금 뛴 해의 성적은 덜 믿음
function edge(s, A, pos, lvl, land, role, seed) {
  const arm = pos === 1, n = arm ? s.o * 1.4 : s.pa; if (n < 40) return 0; const ra = (x) => (eraOf(x) + fipOf(x)) / 2, m = sample({ A, pos, lvl, lv: levelOf({ land }, lvl), role, no: 4 }, arm ? 900 : 500, rng(stir(seed)));
  return +clamp((arm ? (ra(m) - ra(s)) / 0.07 : (opsOf(s) - opsOf(m)) / 0.0085) * (n / (n + 400)), -8, 12).toFixed(1);
}
// 아직 뛰지 않은 해를 내다봄: 나이에 맞게 자라되, 그 선수가 자라던 빠르기를 따름
function ahead(m, y) {
  const L = m.P.at(-1), B = m.P.at(-3) || m.P[0], k = kind(m.pos), n = L.y - B.y, was = n ? (ovrOf(L.A, m.pos) - ovrOf(B.A, m.pos)) / n : 0, norm = sum(Array.from({ length: n }, (_, i) => grow(B.age + i))) / (n || 1), pace = n && norm > 0.5 ? clamp(was / norm, 0.6, 1.5) : 1, A = { ...L.A }, rest = 1 - (L.part ?? 1);
  for (let a = L.age; a < DEBUT + y; a++) { const g = grow(a) * pace * (a === L.age && L.part !== undefined ? 1 + rest * 0.5 : 1); for (const q in A) A[q] = clamp(A[q] + g * clamp((94 - A[q]) / 28, 0.12, 1.2) - (a + 1 >= OLD && FADE[k].includes(q) ? (a + 1 - 31) * 0.75 : 0), 30, 99); }
  const o = ovrOf(A, m.pos), up = L.up < 1 ? L.up * 0.3 : o >= 60 ? 0.1 : o >= 53 ? 0.5 : 1; return { y, age: DEBUT + y, club: L.club, land: L.land, A, role: m.pos === 1 ? (L.role === 'mid' && o >= 60 ? 'start' : L.role) : null, up: +up.toFixed(2), e: L.e * 0.7 ** (y - L.y), guess: true };
}
const grow = (age) => (age < 22 ? 4.5 : age < 26 ? 3 : age < 30 ? 1.6 : age < OLD ? 0.4 : 0);
// 그 선수의 y년차. 은퇴한 뒤라면 null
export const yearOf = (m, y) => (m.end ? y > m.end : DEBUT + y > LAST) ? null : m.P.find((p) => p.y === y && (p.part ?? 1) >= 0.5) || (m.P.at(-1).y < y || m.P.at(-1).y === y ? ahead(m, y) : m.P.findLast?.((p) => p.y < y) || m.P[0]);

// ── 새 선수와 같은 리그에서 뛰는 모습 ──
export const makeMate = (C) => ({ ...trace(C), club: null, alt: null, land: null, A: null, lvl: 0, role: null, S: null, hist: [], vs: [0, 0], duel: [0, 0], out: false });
export const matesOf = (C) => [C.rival, ...(C.peers || [])].filter((v) => v?.P);
// 같은 구단이면 맞붙을 수 없으므로 그 선수가 다른 구단에서 뜀
export function apart(C) { for (const v of matesOf(C)) if (v.club && v.club === C.club) { const L = clubsOf(v.land).filter((x) => x !== C.club); if (!L.includes(v.alt)) v.alt = L[Math.abs(stir(v.id + C.year)) % L.length]; v.club = v.alt; } }
// 해가 바뀌면 그 선수도 다음 해의 모습으로
export function turnMate(C, v) {
  const p = yearOf(v, C.year), r = rng(stir(v.id + C.seed + C.year * 131)), was = v.land; v.S = lineOf(v.pos === 1); if (!p) { const first = !v.out; v.out = true; v.lvl = 0; if (first && C.year > 1) C.Q.push({ k: 'mate', d: { t: 'out', id: v.id } }); return; }
  v.A = {}; for (const q in p.A) v.A[q] = Math.round(clamp(p.A[q] + (SKILL[kind(v.pos)].includes(q) ? p.e : 0) + (r() - 0.5) * 3, 30, 99)); v.role = p.role; v.up = p.up; v.lvl = p.up <= 0.02 ? 1 : 0; v.land = p.land; v.club = p.club; apart(C);
  if (v.lvl) v.deb = true; if (C.year > 1 && (v.land || null) !== (was || null)) C.Q.push({ k: 'mate', d: { t: v.land ? 'sea' : 'home', id: v.id } });
}
// 보름이 지나는 동안: 1군에 올라갈 때가 되면 올라가고, 1군이면 경기를 치름
export function runMate(C, v, r, n, add) {
  if (v.out) return; if (!v.lvl && (C.stop + 1) / 12 > v.up && v.up < 1) { v.lvl = 1; if (!v.deb) { v.deb = true; C.Q.push({ k: 'mate', d: { t: 'up', id: v.id, first: !C.deb } }); } } if (v.lvl) add(v.S, sample({ A: v.A, pos: v.pos, lvl: 1, lv: levelOf({ land: v.land }, 1), role: v.role, no: 3 }, n, r));
}
export const mateWar = (v) => (v.S && v.A ? warOf(v.S, { pos: v.pos, glv: v.A.glv ?? 60, start: v.role === 'start' }) : 0);
// 앞서 키운 선수를 더 키웠으면 새로 뛴 해를 옮겨 적음. 지웠거나 처음부터 다시 키우면 그때까지의 모습이 남음
export function syncMates(C, cars) { let n = 0; for (const v of matesOf(C)) { const X = cars.find((x) => x && x !== C && x.seed === v.id); if (!X || v.key === `${X.n}/${X.year}/${X.stop}/${X.done ? 1 : 0}`) continue; const { P, key, name, num, end, war, pos } = trace(X); if (kind(pos) !== kind(v.pos)) continue; Object.assign(v, { P, key, name, num, war, pos, end: v.out ? v.end : end }); n++; } return n; }
// 조금이라도 키운 선수만 라이벌이 될 수 있음
export const grown = (C) => !!C && (C.year > 1 || C.stop > 0);
// 누가 라이벌인가: 고른 선수, 없으면 같은 일(타자, 투수)을 하는 선수 가운데 가장 잘한 선수
export function chooseMate(L, pos, id) { return L.find((v) => v.id === id) || [...L].sort((a, b) => (kind(b.pos) === kind(pos)) - (kind(a.pos) === kind(pos)) || b.war - a.war || b.P.length - a.P.length)[0] || null; }
export function joinMates(C, cars, id) {
  const L = cars.filter((x) => grown(x)).map(makeMate), v = chooseMate(L, C.pos, id); if (!v) return; C.rival = v; C.peers = L.filter((x) => x !== v); for (const x of L) turnMate(C, x);
}
// 라이벌이 은퇴하면 아직 뛰는 다른 선수가 새 라이벌이 됨
export function nextRival(C) { if (!C.rival?.P || !C.rival.out) return null; const v = chooseMate((C.peers || []).filter((x) => !x.out), C.pos); if (!v) return null; C.peers = [...C.peers.filter((x) => x !== v), C.rival]; C.rival = v; return v; }
// 맞붙었을 때 상대 팀에서 서는 자리(career.js의 faceOff). 구원 투수는 그 투수가 나올 차례에 마운드에 오름
export function seatOf(v) {
  const u = (q) => clamp((v.A[q] - 60) / 32, -1.2, 1.2), o = { id: v.id, name: v.name, num: v.num, mine: true }, say = '내가 먼저 키운 선수예요'; if (v.pos > 1) return { ...o, i: v.pos - 1, bat: { pow: u('pow'), eye: u('con'), spd: u('spd'), weak: 'drop', left: v.left, say } };
  return { ...o, i: { start: 0, close: 12 }[v.role] ?? 11, arm: { form: 'Pitch_B', kmh: Math.round((v.A.vel - 62) * 0.16), arms: { vel: ['four', 'slider', 'split', 'curve'], ctl: ['two', 'cutter', 'change', 'curve'], brk: ['four', 'sweeper', 'fork', 'kcurve'] }[v.type] || ['four', 'slider', 'split', 'curve'], left: false, say } };
}

// ── 소식 ──
export function mateCard(C, q) {
  if (q.k !== 'mate') return null; const d = q.d, v = matesOf(C).find((x) => x.id === d.id), ok = (t = '확인') => [[t, () => {}]]; if (!v) return { h: '소식', p: '', L: ok() }; const big = v === C.rival, tag = big ? `라이벌 ${v.name}` : '내가 키운 선수의 소식', who = `<b>${v.name}</b> 선수`, club = v.club ? CLUBS[v.club].name : '', more = (C.peers || []).length;
  if (d.t === 'hello') return { tag: '함께 지명된 선수', h: `라이벌은 ${jo(v.name, '이에요/예요')}`, p: `내가 먼저 키운 ${jo(who, '이/가')} <b>${jo(club, '으로/로')}</b> 같은 해에 데뷔해요. 그때 쌓은 능력과 성적 그대로 해마다 자라요.${more ? ` 다른 ${more}명도 리그 어딘가에서 뛰고 있어요.` : ''} 이번에는 내가 상대편이에요.`, good: true, L: ok('넘어서기') };
  if (d.t === 'up') return { tag, h: d.first ? `${jo(v.name, '이/가')} 먼저 1군에 올라갔어요` : `${jo(v.name, '이/가')} 1군에 올라왔어요`, p: d.first ? `${jo(club, '이/가')} ${jo(who, '을/를')} 1군으로 불렀어요. 뉴스에 그 이름이 나와요. 나도 곧 따라가요.` : `${jo(club, '이/가')} ${jo(who, '을/를')} 1군으로 불렀어요. 이제 같은 무대에서 만나요.`, L: ok() };
  if (d.t === 'sea') return { tag, h: `${jo(v.name, '이/가')} 바다를 건너요`, p: `${jo(who, '이/가')} <b>${jo(club, '으로/로')}</b> 가요. 공항에서 기자가 물었어요. “기다리는 선수가 있나요?” 그 선수가 내 이름을 말했어요.`, L: ok() };
  if (d.t === 'home') return { tag, h: `${jo(v.name, '이/가')} 돌아왔어요`, p: `${jo(who, '이/가')} 해외 생활을 마치고 <b>${jo(club, '으로/로')}</b> 왔어요. 다시 같은 리그에서 만나요.`, L: ok() };
  const n = C.rival, w = sum(v.hist.map((h) => h.war)).toFixed(1); return { tag: big || d.next ? `라이벌 ${v.name}` : tag, h: `${jo(v.name, '이/가')} 은퇴했어요`, p: `${jo(who, '이/가')} WAR ${w}를 남기고 글러브를 벗었어요.${d.next && n !== v ? ` 이제 <b>${n.name}</b> 선수가 새 라이벌이에요.` : ''}`, L: ok() };
}
