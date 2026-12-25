// 커리어 모드의 셈: 한 선수를 신인 때부터 은퇴할 때까지 키운다. 화면 없이도 돌아가고, 상태(C)는 그대로 저장할 수 있는 자료다.
// 한 시즌은 144경기. 보름마다 열두 경기를 치르며, 그 가운데 한 경기를 내가 직접 뛴다.
import { rng, stir } from '../sim/base.js';
import { CLUBS, clubsOf, newTable, playRound, ranked, rankOf } from './league.js';
import { STORY } from './story.js';
import { jo } from './why.js';
import { LEARN, STOPS, dual, flip, frontCard, offer, other, settleIn, winterTalk } from './front.js';
import { bank, both } from './abroad.js';
import { LAND, landOf, levelOf } from './world.js';
export { bound, dual, go, today, ways } from './front.js';
export { landOf };
import { ACH, TIER, GIFT, HALL, STAGE, bestRank, cheer, grant, honors, legacy, mark, markEnd, ranksOf, seasonWar, stageOf, careerWar } from './honor.js';
import { board, newRace, newRival, nextRace, renameRace, rivalWar, runRace } from './race.js';
import { apart, joinMates, mateCard, mateWar, matesOf, seatOf } from './mate.js';
import { add, avgOf, dot3, eraOf, innOf, lineOf, one, opsOf, sample, warOf, wrcOf } from './stats.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), pick = (L, r) => L[Math.floor(r() * L.length)], gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(6.2832 * r());
export { STOPS };
export const GAMES = 12, WHEN = ['4월 초', '4월 말', '5월 초', '5월 말', '6월 초', '6월 말', '7월 초', '7월 말', '8월 초', '8월 말', '9월 초', '9월 말'];
export const LEAGUE = ['퓨처스리그', '1군'], leagueKo = (C, lvl = C.lvl) => landOf(C).t[lvl];
export const SKILL = {
  bat: { con: ['정확', '방망이로 공을 맞힐 수 있는 자리가 넓어져요'], pow: ['힘', '타구가 더 빠르고 멀리 날아가요'], eye: ['눈', '날아오는 공이 더 천천히 보여요'], spd: ['발', '베이스 사이를 더 빨리 달려요'], glv: ['수비', '공을 쫓아가는 발이 빨라져요'], arm: ['어깨', '송구가 더 빨라져요'] },
  arm: { vel: ['구속', '공이 더 빨라져요'], ctl: ['제구', '겨눈 곳에 더 가깝게 들어가요'], brk: ['변화', '타자가 공을 더 자주 헛쳐요'], sta: ['체력', '오래 던져도 덜 지쳐요'], hrt: ['배짱', '주자가 있어도 흔들리지 않아요'] },
};
// 어떤 선수로 시작할까
export const TYPES = {
  bat: { con: { t: '교타자', s: '공을 잘 맞혀요', A: { con: 54, pow: 38, eye: 50, spd: 48, glv: 44, arm: 42 } }, pow: { t: '거포', s: '멀리 쳐요', A: { con: 41, pow: 57, eye: 43, spd: 38, glv: 42, arm: 50 } }, spd: { t: '날쌘돌이', s: '발이 빨라요', A: { con: 46, pow: 35, eye: 46, spd: 60, glv: 49, arm: 42 } }, glv: { t: '수비수', s: '수비가 좋아요', A: { con: 42, pow: 40, eye: 44, spd: 48, glv: 57, arm: 53 } } },
  arm: { vel: { t: '강속구 투수', s: '빠른 공을 던져요', A: { vel: 58, ctl: 38, brk: 43, sta: 44, hrt: 46 } }, ctl: { t: '제구파 투수', s: '원하는 곳에 던져요', A: { vel: 42, ctl: 57, brk: 47, sta: 46, hrt: 46 } }, brk: { t: '변화구 투수', s: '많이 휘어요', A: { vel: 44, ctl: 45, brk: 57, sta: 42, hrt: 44 } } },
};
// 특기: 직접 뛴 경기의 기록(C.X)이 차면 얻고, 두 개까지 골라 씀
export const PERK = {
  risp: { kind: 'bat', t: '해결사', s: '2루나 3루에 주자가 있으면 더 잘 맞혀요', k: 'rbi', n: 6, need: '타점 6개' }, first: { kind: 'bat', t: '첫 공 사냥꾼', s: '첫 번째 공을 더 세게 쳐요', k: 'h', n: 8, need: '안타 8개' }, two: { kind: 'bat', t: '끈질긴 타자', s: '투 스트라이크에서 더 잘 맞혀요', k: 'bb', n: 5, need: '볼넷 5개' },
  late: { kind: 'bat', t: '뒷심', s: '7회부터 더 세게 쳐요', k: 'late', n: 3, need: '7회 이후 안타 3개' }, base: { kind: 'bat', t: '대도', s: '도루할 때 더 빨리 뛰어요', k: 'sb', n: 3, need: '도루 3개' }, glove: { kind: 'bat', t: '거미손', s: '수비할 때 더 빨리 움직여요', k: 'outs', n: 15, need: '수비로 아웃 15개' }, laser: { kind: 'bat', t: '레이저 송구', s: '송구가 훨씬 빨라요', k: 'outs', n: 30, need: '수비로 아웃 30개' }, slug: { kind: 'bat', t: '큰 스윙', s: '공을 높이 띄우고 더 세게 쳐요', k: 'hr', n: 4, need: '홈런 4개' },
  out: { kind: 'arm', t: '결정구', s: '투 스트라이크에서 헛스윙을 더 끌어내요', k: 'k', n: 10, need: '삼진 10개' }, calm: { kind: 'arm', t: '강심장', s: '2루나 3루에 주자가 있으면 제구가 좋아져요', k: 'o', n: 24, need: '아웃 24개' }, fire: { kind: 'arm', t: '불꽃 직구', s: '모든 공이 시속 2km 빨라져요', k: 'k', n: 25, need: '삼진 25개' }, edge: { kind: 'arm', t: '면도날 제구', s: '공이 겨눈 곳에 더 정확히 가요', k: 'nobb', n: 3, need: '볼넷 없는 경기 3번' }, iron: { kind: 'arm', t: '무쇠 팔', s: '공을 많이 던져도 덜 지쳐요', k: 'g', n: 10, need: '직접 던진 경기 10번' },
};
export const isArm = (C) => C.pos === 1;
export const skills = (C) => SKILL[isArm(C) ? 'arm' : 'bat'];
export const ovr = (C) => { const A = C.A, W = isArm(C) ? { vel: 3, ctl: 3, brk: 3, sta: 1.5, hrt: 1.5 } : { con: 3, pow: 2.5, eye: 2, spd: 1.5, glv: [2, 4, 5, 6, 8].includes(C.pos) ? 2 : 1, arm: 1 }; let s = 0, n = 0; for (const k in W) { s += A[k] * W[k]; n += W[k]; } return Math.round(s / n); };
export const has = (C, p) => C.on.includes(p);

// ── 기록 ──
export { avgOf, dot3, eraOf, innOf, lineOf, opsOf };
export const shortLine = (s, arm) => (arm ? (s.o ? `${s.g}경기 ${innOf(s.o)}이닝, 평균자책점 ${eraOf(s).toFixed(2)}, 삼진 ${s.k}개` : '아직 기록이 없어요') : s.pa ? `${s.g}경기 타율 ${dot3(avgOf(s))}, 홈런 ${s.hr}개, 타점 ${s.rbi}개` : '아직 기록이 없어요');

// 투수의 보직: 신인은 중간, 체력이 좋으면 선발, 배짱과 구속이 좋으면 마무리
export const roleOf = (C) => (C.role || 'mid');
export const ROLE_KO = { mid: '중간 투수', start: '선발 투수', close: '마무리 투수' };

// ── 타순과 선발 순서: 잘 치면 9번에서 중심 타선으로, 잘 던지면 5선발에서 에이스로 ──
const LADDER = { pow: [9, 8, 7, 6, 5, 3, 4], con: [9, 8, 7, 6, 5, 2, 3], spd: [9, 8, 7, 6, 5, 2, 1] };
// 어떤 길로 오르나: 힘이 앞서면 4번, 발이 앞서면 1번, 정확하면 3번
export const wayOf = (C) => { const A = C.A; return A.pow >= A.con && A.pow >= A.spd ? 'pow' : A.spd > A.con + 3 ? 'spd' : 'con'; };
export const orderOf = (C) => (isArm(C) ? 0 : LADDER[wayOf(C)][C.rung]);
export const topOf = (C) => LADDER[wayOf(C)][6];
export const jobKo = (C) => (isArm(C) ? (C.role === 'start' ? (C.rung >= 6 ? '1선발' : `${5 - Math.floor(C.rung / 1.5)}선발`) : C.role === 'close' ? '마무리 투수' : C.rung >= 4 ? '이기는 경기의 중간 투수' : '중간 투수') : `${orderOf(C)}번 타자`);
// 다음 칸까지 얼마나 왔나(0~1). 최근 성적(hot)과 종합 능력, 감독의 믿음을 합침
const goalRung = (C) => clamp(1.6 + C.hot * 3.2 + (ovr(C) - (C.lvl ? levelOf(C) : levelOf(C) + 2)) * 0.16 + (C.trust - 50) * 0.03, 0, 6.4);
export const nextRung = (C) => clamp((goalRung(C) - C.rung + 0.3) / 0.9, 0, 1);
function climb(C) {
  const g = goalRung(C), was = jobKo(C), from = C.rung; if (g - C.rung >= 0.6 && C.rung < 6) C.rung++; else if (C.rung - g >= 1.2 && C.rung > 0) C.rung--; const now = jobKo(C); if (C.lvl && !isArm(C)) { const n = orderOf(C); if (n === 4) C.F.no4 = 1; if (n === 1) C.F.no1 = 1; if (n === 5 || n === 3 || n === 4) C.F.mid = 1; } if (C.lvl && isArm(C)) { if (C.role === 'start') { C.F.start = 1; if (C.rung >= 6) C.F.ace = 1; } if (C.role === 'close') C.F.close = 1; }
  return now === was ? null : { from: was, to: now, up: C.rung > from };
}

// ── 시작 ──
export function newCareer({ name = '', num = '', pos = 6, left = false, type = 'con', seed = (Math.random() * 1e9) | 0, gift = 0, club = 'waves', mates = [], rival = null } = {}) {
  const arm = pos === 1, T = TYPES[arm ? 'arm' : 'bat'], K = T[type] || Object.values(T)[0], r = rng(stir(seed)), A = {}; r(); for (const k in K.A) A[k] = clamp(K.A[k] + Math.round(gauss(r) * 1.5), 30, 65);
  const C = { v: 1, seed, n: 0, name: name || (arm ? '한태산' : '강태산'), num: num === '' ? (arm ? 47 : 37) : +num, pos, left, type, v2: 1, club, year: 1, age: 19, lvl: 0, stop: 0, A, pts: 6, trust: 42, tired: 10, form: 0, serv: 0, pay: 3300, S: [lineOf(arm), lineOf(arm)], T: [lineOf(arm), lineOf(arm)], X: { g: 0 }, perks: [], on: [], hist: [], awards: [], Q: [], seen: [], prep: null, goal: 0, goals: null, foe: null, table: null, role: arm ? 'mid' : null, post: null, done: false };
  joinMates(C, mates, rival); fill(C, r); C.pts += gift; C.table = newTable(r, C.club); C.Q.push({ k: 'hello' }, ...(C.rival.P ? [{ k: 'mate', d: { t: 'hello', id: C.rival.id } }] : []), offer(C, { kind: 'join', club: C.club, pay: C.pay, bonus: 4000 + Math.floor(r() * 14) * 1000 })); plan(C); return C;
}
// 전에 저장한 선수에게도 새로 생긴 칸을 채워 줌
export function fill(C, r = rng(stir(C.seed + 77))) {
  C.F ||= {}; C.ach ||= {}; C.title ??= null; C.fans ??= C.year > 1 || C.stop ? Math.round(300 + C.T[1].g * 60 + C.S[1].g * 40 + C.awards.length * 4000) : 120; C.hot ??= 0; C.rung ??= C.lvl ? 1 : 2; C.streak ??= 0; C.money ??= C.pay * Math.min(3, C.hist.length); if (C.fa && !C.faAt) C.faAt = C.serv + 4 * STOPS; C.F.ovr = Math.max(C.F.ovr || 0, ovr(C)); if (!C.rival) { C.rival = newRival(C, r); if (C.year > 1) C.rival.lvl = 1; } if (!C.race) { C.race = newRace(C, r); for (let i = 0; i < C.stop; i++) runRace(C, r); } renameRace(C); for (const h of C.hist) h.war ??= warOf(h.S[1], { pos: C.pos, glv: C.A.glv, start: C.role === 'start' }); return C;
}
export const R = (C) => rng(stir(C.seed + ++C.n * 7919));                                   // 저장했다가 이어 해도 같은 셈이 나오게 번호로 뽑음

// 이번 상대: 몇 번째 선발이 나오나, 라이벌이 그 팀에 있으면 어느 자리에 서나
export function faceOff(C) {
  const turn = (C.year + C.stop + (C.post ? 1 + C.post.r : 0)) % 5, m = matesOf(C).find((x) => !x.out && x.club === C.foe && x.lvl === C.lvl); if (m) return { turn, guest: { ...seatOf(m), rival: m === C.rival } };                 // 먼저 키운 선수가 그 팀에 있으면 그 선수
  const v = C.rival, u = (k) => clamp((v.A[k] - 60) / 32, -1.2, 1.2), arm = isArm(C), on = v && !v.P && v.club === C.foe && v.lvl === C.lvl; return { turn, guest: on ? { i: C.pos - 1, name: v.name, num: v.num, ...(arm ? { arm: { form: 'Pitch_B', kmh: Math.round((v.A.vel - 62) * 0.16), arms: ['four', 'slider', 'split', 'curve'], left: false, say: '나와 같은 해에 데뷔한 라이벌이에요' } } : { bat: { pow: u('pow'), eye: u('con'), spd: u('spd'), weak: 'drop', left: false, say: '나와 같은 해에 데뷔한 라이벌이에요' } }) } : null };
}

// ── 다음 경기: 상대와 고를 수 있는 두 목표 ──
export const GOAL = {
  h1: ['안타 1개 치기', 4, (m) => m.h >= 1], on2: ['두 번 넘게 살아 나가기', 6, (m) => m.h + m.bb >= 2], h2: ['안타 2개 치기', 8, (m) => m.h >= 2], xb: ['2루타보다 긴 안타 치기', 8, (m) => m.b2 + m.b3 + m.hr >= 1], hr: ['홈런 치기', 12, (m) => m.hr >= 1], rbi: ['타점 올리기', 6, (m) => m.rbi >= 1], run: ['홈 밟기', 5, (m) => m.r >= 1], nok: ['삼진 당하지 않기', 5, (m) => !m.so && m.pa > 0], bb: ['볼넷 골라 나가기', 5, (m) => m.bb >= 1], sb: ['도루 성공하기', 9, (m) => m.sb >= 1], out: ['수비로 아웃 2개 잡기', 5, (m) => m.outs >= 2],
  z: ['점수 주지 않기', 8, (m) => !m.r && m.o > 0], k1: ['삼진 1개 잡기', 4, (m) => m.k >= 1], k3: ['삼진 3개 잡기', 9, (m) => m.k >= 3], nb: ['볼넷 주지 않기', 6, (m) => !m.bb && m.o > 0], two: ['두 점보다 적게 주기', 5, (m) => m.r < 2 && m.o > 0],
};
export function plan(C) {
  apart(C);
  const r = R(C), foes = clubsOf(C.land).filter((x) => x !== C.club && x !== C.foe); C.foe = pick(foes, r); C.prep = null; goalsFor(C, r); C.kit = Math.floor(r() * 4); if (C.two) C.two.goals = null;
}
// 다음 경기의 두 목표: 쉬운 것 하나와 어려운 것 하나
export function goalsFor(C, r) {
  C.goal = 0; if (C.post) { C.goals = isArm(C) ? ['k1', 'z'] : ['h1', 'rbi']; return; } const arm = isArm(C), E = arm ? ['k1', 'two', 'nb'] : ['h1', 'run', 'nok', 'bb', 'out'], H = arm ? ['z', 'k3'] : ['h2', 'xb', 'rbi', 'on2', ...(C.A.spd > 55 ? ['sb'] : []), ...(C.A.pow > 60 ? ['hr'] : [])]; C.goals = [pick(E, r), pick(H, r)];
}
export const PREP = { train: ['특별 훈련', '훈련 점수를 3점 더 받지만 몸이 지쳐요'], study: ['전력 분석', '상대를 미리 살펴서 공이 더 잘 보여요'], rest: ['푹 쉬기', '지친 몸이 풀려요'] }, PREP_ARM = { ...PREP, study: ['전력 분석', '상대 타자의 약점을 미리 알아 둬요'] };
export const tiredKo = (t) => (t < 30 ? '가벼워요' : t < 55 ? '괜찮아요' : t < 78 ? '무거워요' : '많이 지쳤어요');
export const formKo = (f) => (f >= 1.2 ? '아주 좋아요' : f >= 0.4 ? '좋아요' : f > -0.4 ? '보통이에요' : f > -1.2 ? '조금 나빠요' : '나빠요');

// 능력 하나를 1 올리는 데 드는 훈련 점수
export const costOf = (v) => (v >= 99 ? Infinity : v < 50 ? 1 : v < 60 ? 2 : v < 65 ? 4 : v < 70 ? 6 : v < 75 ? 11 : v < 80 ? 18 : v < 90 ? 32 : 55);
export function train(C, k) { const c = costOf(C.A[k] ?? 99); if (C.pts < c) return false; C.pts -= c; C.A[k]++; return true; }
// 남은 점수를 싸게 올릴 수 있는 능력부터 골고루 씀
export function spend(C) { for (;;) { const k = Object.keys(C.A).sort((a, b) => costOf(C.A[a]) - costOf(C.A[b]) || C.A[a] - C.A[b])[0]; if (!train(C, k)) return; } }
export function equip(C, p) { if (!C.perks.includes(p)) return false; if (C.on.includes(p)) C.on = C.on.filter((x) => x !== p); else { C.on.push(p); if (C.on.length > 2) C.on.shift(); } return true; }

// ── 경기에서 쓰는 능력(경기 엔진의 숫자로 바꿈) ──
export function powers(C) {
  const A = C.A, sw = C.sw ? (C.sw.n >= LEARN ? 1 : -1) : 0, w = Math.max(0, C.tired - 55) / 45, st = C.prep === 'study', f = C.form, H = landOf(C).hard[C.lvl];     // H: 바다 건너 리그의 어려움. 공은 더 빠르고, 맞힐 자리는 좁고, 타자는 덜 속음
  if (isArm(C)) return { kmh: (A.vel - 60) * 0.26 - 3 * w + (has(C, 'fire') ? 2 : 0), loose: clamp(1.45 - (A.ctl - 30) * 0.0125 + 0.25 * w, 0.6, 1.6) * (has(C, 'edge') ? 0.85 : 1), skill: -(A.brk - 58) * 0.007 - (st ? 0.06 : 0) - 0.02 * f, sta: 0.7 + (A.sta - 40) * 0.016 + (has(C, 'iron') ? 0.35 : 0), hrt: (A.hrt - 60) / 100, foe: (C.lvl ? 0 : -0.16) + 0.3 * H, might: 2.4 * H };
  return { wide: clamp(0.94 + (A.con - 60) * 0.0042 + (st ? 0.07 : 0) + 0.02 * f - 0.1 * w + (C.lvl ? 0 : 0.08) - 0.13 * H + (sw > 0 ? 0.04 : sw * 0.05), 0.62, 1.25), power: (A.pow - 60) * 0.068 - 0.8 * w, see: clamp(1.1 - (A.eye - 40) * 0.0058, 0.72, 1.15) * (1 + 0.07 * H) * (sw > 0 ? 0.95 : 1), run: 7.15 + (A.spd - 30) * 0.0235 - 0.2 * w, v: clamp(0.93 + (A.glv - 40) * 0.0035, 0.9, 1.14) * (has(C, 'glove') ? 1.06 : 1) * (C.fit ? 1 - 0.012 * C.fit : 1), arm: clamp(0.9 + (A.arm - 40) * 0.0042, 0.86, 1.16) * (has(C, 'laser') ? 1.07 : 1), kmh: C.land ? -4 * (1 - C.lvl) : C.lvl ? Math.min(3, C.year * 0.4) : -5, hard: H };
}

// ── 보름이 지남. m: 내가 직접 뛴 경기의 기록(없으면 그 경기도 셈으로), win: 그 경기의 결과 ──
export function advance(C, m = null, win = null, x = {}) {
  if (m) met(C, win);   const r = R(C), arm = isArm(C), GN = landOf(C).games(C.stop), out = { lvl: C.lvl, n: GN, t: leagueKo(C), L: [], pts: 0, goal: null, m, win }, G = GOAL[C.goals[C.goal]], S = C.S[C.lvl]; let form = C.form * 0.45;
  if (m) { add(S, { ...m, g: 1 }); out.goal = G[2](m); if (out.goal) out.pts += G[1]; for (const k of ['h', 'hr', 'rbi', 'bb', 'sb', 'outs', 'late', 'k', 'o']) if (m[k]) C.X[k] = (C.X[k] || 0) + m[k]; C.X.g++; if (arm && m.o && !m.bb) C.X.nobb = (C.X.nobb || 0) + 1; form += arm ? clamp(0.9 - m.r * 0.7 + m.k * 0.25, -1.5, 1.6) : clamp((m.h * 0.8 + m.bb * 0.4 + m.hr * 0.6 + m.rbi * 0.2) - 0.7, -0.9, 1.7); out.pts += 2; } else form += gauss(r) * 0.5;
  C.form = clamp(form, -2, 2); const lap = { hits: C.streak, end: 0 }, hot = (L) => { if (arm) return; if (L.h) { C.streak++; if (C.lvl) C.F.stMax = Math.max(C.F.stMax || 0, C.streak); } else if (L.ab) { lap.end = Math.max(lap.end, C.streak); C.streak = 0; } }; if (m) hot(m); const rest = sample({ ...C, A: skillNow(C), no: orderOf(C) || 5, lv: levelOf(C) }, m ? GN - 1 : GN, r, hot); add(S, rest); runRace(C, r, GN); out.rest = rest; const q1 = quality(rest, arm, C.lvl), side = dual(C) ? other(C, () => halfWeek(C, r)) : null, q = side ? Math.max(q1, side.q) : q1; if (side) out.two = side.rest; settleIn(C);
  out.pts += 2 + (q > 0.6 ? 2 : q > 0 ? 1 : 0) + (C.prep === 'train' ? 3 : 0) + (C.age < 23 ? 1 : 0) + (side ? 3 : 0); C.pts += out.pts; C.tired = clamp(C.tired + { train: 20, study: 9, rest: -32 }[C.prep || 'study'] + (side ? 4 : 0) + (r() - 0.5) * 6, 0, 100);
  const t0 = C.trust; C.trust = clamp(C.trust + (m ? (out.goal ? 7 : -1) + (win === true ? 2 : 0) + Math.min(6, (x.clu || 0) * 3) : 0) + q * 7 + (50 - C.trust) * 0.05, 0, 100); out.trust = (Math.round(C.trust - t0) || 0);
  C.hot = clamp(C.hot * 0.6 + q * 0.4 + (m ? clamp((form - C.form * 0.45) * 0.12, -0.08, 0.22) + (out.goal ? 0.05 : 0) : 0), -1, 1.2); if (m) direct(C, m, win, x, out.goal); C.F.ovr = Math.max(C.F.ovr || 0, ovr(C));
  out.fans = cheer(C, 60 + Math.min(C.fans * 0.008, 700) + (q > 0 ? Math.min(C.fans * 0.03, 3500) : Math.min(C.fans * 0.02, 2500)) * q + (m ? (m.h || 0) * 40 + (m.hr || 0) * 250 + (m.k || 0) * 40 + (x.walk ? 1500 : 0) + (x.clu || 0) * 300 : 0));
  playRound(C.table, r, m ? GN - 1 : GN, C.club, C.lvl ? (ovr(C) - levelOf(C) + 2) * 0.0012 : 0); if (m) { const x = C.table.find((y) => y.id === C.club), y = C.table.find((z) => z.id === C.foe); if (win === null) { x.t++; if (y) y.t++; } else { x[win ? 'w' : 'l']++; if (y) y[win ? 'l' : 'w']++; } for (const z of C.table) if (z !== x && z !== y) z[r() < 0.5 ? 'w' : 'l']++; }
  if (C.lvl && !C.land) C.serv++; C.Q.push({ k: 'week', d: { ...out, foe: C.foe, when: WHEN[C.stop] } }); perksNow(C); C.stop++; const job = climb(C); if (job) { out.job = job; const P = (C.peak ||= [2, 1]); if (job.up && C.rung > P[C.lvl]) { P[C.lvl] = C.rung; job.news = true; C.Q.push({ k: 'job', d: { ...job, no: orderOf(C) } }); } }
  if (C.tired > 82 && r() < 0.35 && C.stop < STOPS) { C.tired = 35; C.Q.push({ k: 'hurt' }); C.hurt = true; }
  moves(C, r); laurels(C, out); if (C.stop >= STOPS) { season(C, r); return out; } if (C.stop === 6 && C.lvl && quality(C.S[1], arm, 1) > 0.4 && C.S[1].g > (arm ? 10 : 45)) { C.awards.push({ y: C.year, t: landOf(C).pre + '올스타' }); C.pts += 6; C.Q.push({ k: 'star' }); laurels(C); }
  if (C.lvl && (C.stop === 9 || C.stop === 11)) { const n = [0, 1, 2, 3].map((i) => board(C, i)).filter((b) => b.rank && b.rank < 4 && b.L.length > 3).sort((a, b) => a.rank - b.rank)[0]; if (n) C.Q.push({ k: 'chase', d: { t: n.t, award: n.award, rank: n.rank, me: n.L[n.rank - 1].say, foe: (n.rank === 1 ? n.L[1] : n.L[0]).name, his: (n.rank === 1 ? n.L[1] : n.L[0]).say, left: STOPS - C.stop } }); }
  const L = STORY.filter((s) => !C.seen.includes(s.id) && (s.land ? s.land.includes(C.land) : !(C.land && s.kr)) && (!s.when || s.when(C, arm))); if (L.length && r() < 0.42) { const s = pick(L, r); C.seen.push(s.id); C.Q.push({ k: 'story', id: s.id }); } plan(C); return out;
}
// 스위치 타격을 익히는 동안은 덜 맞고, 다 익히면 더 맞음. 새 자리에서는 수비가 서툶
const skillNow = (C) => (C.sw || C.fit ? { ...C.A, con: (C.A.con || 0) + (C.sw ? (C.sw.n >= LEARN ? 3 : -4) : 0), glv: (C.A.glv || 0) - (C.fit || 0) } : C.A);
// 투타 겸업에서 오늘 보지 않는 한쪽도 보름을 치름(지금은 그쪽으로 바꾼 상태)
function halfWeek(C, r) {
  const arm = isArm(C), rest = sample({ ...C, A: skillNow(C), no: orderOf(C) || 5, lv: levelOf(C) }, landOf(C).games(C.stop), r, arm ? null : (L) => { C.streak = L.h ? C.streak + 1 : L.ab ? 0 : C.streak; if (C.lvl) C.F.stMax = Math.max(C.F.stMax || 0, C.streak); }), q = quality(rest, arm, C.lvl); add(C.S[C.lvl], rest); runRace(C, r, landOf(C).games(C.stop), true); C.hot = clamp(C.hot * 0.6 + q * 0.4, -1, 1.2); climb(C); duty(C); C.F.ovr = Math.max(C.F.ovr || 0, ovr(C)); return { rest, q };
}
// 먼저 키운 선수가 있는 팀과 맞붙은 결과
function met(C, win) { const g = win === null ? null : faceOff(C).guest, v = g?.mine && matesOf(C).find((x) => x.id === g.id); if (v) v.vs[win ? 0 : 1]++; }
// 직접 뛴 경기에서만 쌓이는 것들
function direct(C, m, win, x, goal) { const arm = isArm(C); mark(C.F, m, arm, x); markEnd(C.F, m, arm, { start: C.role === 'start' }); if (goal) { C.F.goal = (C.F.goal || 0) + 1; C.F.row = (C.F.row || 0) + 1; C.F.rowMax = Math.max(C.F.rowMax || 0, C.F.row); } else C.F.row = 0; }
// 새 업적과 명성의 단계를 알림으로 보냄. 한꺼번에 여러 개면 한 장에 모음
export function laurels(C, out = null) {
  const L = honors(C); if (L.length) { grant(C, L); const more = honors(C); grant(C, more); L.push(...more); C.Q.push({ k: 'ach', L: L.map((a) => a.id) }); if (out) out.ach = L.map((a) => a.id); } const s = stageOf(C.fans); if (s > (C.stage || 0)) { C.stage = s; C.pts += 2 + s; C.Q.push({ k: 'fame', s }); }
  if (C.lvl) { const b = bestRank(C), was = C.best_ || 31; for (const n of [1, 3, 10, 30]) if (b <= n && was > n) { const x = ranksOf(C).filter((q) => q.v).sort((p, q) => p.rank - q.rank)[0]; C.Q.push({ k: 'climb', d: { t: x.t, v: x.v, rank: x.rank, next: x.next } }); break; } C.best_ = Math.min(b, was); }
}
export const wear = (C, id) => { if (C.ach[id] && ACH[id]?.title) C.title = C.title === id ? null : id; };
// 그만큼의 기록이 그 무대에서 얼마나 잘한 것인가(0: 보통, 1: 아주 잘함)
export function quality(s, arm, lvl) { return arm ? (s.o ? clamp((4.6 - eraOf(s)) / 3, -1, 1.2) : 0) : s.pa ? clamp((opsOf(s) - 0.745) / 0.22, -1, 1.2) : 0; }
function perksNow(C) { for (const p in PERK) if (PERK[p].kind === (isArm(C) ? 'arm' : 'bat') && !C.perks.includes(p) && (C.X[PERK[p].k] || 0) >= PERK[p].n) { C.perks.push(p); if (C.on.length < 2) C.on.push(p); C.Q.push({ k: 'perk', p }); } }
// 1군으로 올라가거나 퓨처스리그로 내려감. 9월에는 1군에 등록할 수 있는 선수가 다섯 명 늘어서 올라가기 쉬움
function moves(C, r) {
  const sep = C.stop >= 10 && !C.land, up = levelOf(C, 1) - 62, now = Math.max(ovr(C), dual(C) ? other(C, ovr) : 0); if (!C.lvl && C.stop < STOPS && (C.trust >= (sep ? 50 : 66) && now >= 47 + up || now >= 60 + up)) { C.lvl = 1; C.trust = 48; C.rung = Math.min(C.rung, 1); C.hot *= 0.4; C.Q.push({ k: 'up', first: !C.deb, sep }); if (C.deb) C.F.back = 1; C.deb = true; }
  else if (C.lvl && C.trust < 22 && now < 66 + up) { C.lvl = 0; C.trust = 45; C.rung = 4; C.hot = 0.2; C.Q.push({ k: 'down' }); }
  duty(C);
}
// 투수의 보직이 바뀔 만큼 자랐나
function duty(C) {
  if (isArm(C) && C.lvl) { const want = C.A.sta >= 60 && C.A.ctl >= 55 ? 'start' : C.A.hrt >= 64 && C.A.vel >= 60 ? 'close' : C.role; if (want !== C.role && C.role === 'mid') { C.role = want; C.rung = 1; C.peak = [6, 1]; C.hot *= 0.5; C.Q.push({ k: 'role', role: want }); } }
}

// ── 시즌이 끝남: 순위, 상, 가을야구 ──
export function rookie(C) { const p = C.T[1]; if (C.land) return C.landed?.[C.land] === C.year; return C.year <= 6 && !C.awards.some((a) => a.t === '신인상') && (isArm(C) ? p.o < 90 : p.pa < 60); }   // 1군에서 아직 60타석(투수는 30이닝)을 채우지 않은 다섯 해 안의 선수
// 이번 시즌에 받을 상
function prizes(C, r) {
  const arm = isArm(C), s = C.S[1], q = quality(s, arm, 1), W = [], L = landOf(C), full = arm ? s.o >= (C.role === 'start' ? 300 : 120) : s.pa >= Math.floor(L.avg * STOPS * 3.1), u = () => r();     // 446타석: 144경기의 규정타석
  if (rookie(C) && (arm ? s.o >= 90 && eraOf(s) < 4.0 : s.pa >= 200 && opsOf(s) > 0.75)) W.push('신인상');
  for (let i = 0; i < 4; i++) { const b = board(C, i, STOPS); if (b.rank === 1 && (arm || full || i)) W.push(b.award); }                                // 개인 타이틀은 순위표에서 맨 위에 있어야 받음
  if (!arm && full && opsOf(s) > 0.84 + u() * 0.07) W.push(L.best[0]); if (arm && full && eraOf(s) < (C.land ? 2.4 : 2.7) + u() * 0.4 && s.o > (C.land ? 400 : 150)) W.push(L.best[1]);
  if (W.filter((x) => x !== '신인상').length >= 2 && q > 0.85 && u() < 0.75) W.push('최우수 선수'); return W.map((t) => L.pre + t);
}
function season(C, r) {
  const arm = isArm(C), s = C.S[1], rank = rankOf(C.table, C.club), W = prizes(C, r), give = (W) => { for (const t of W) C.awards.push({ y: C.year, t }); }; give(W); const two = C.two ? other(C, () => { const w = !C.two.off ? prizes(C, r).filter((t) => !t.endsWith('신인상') && !(t.endsWith('최우수 선수') && W.includes(t))) : [], war = seasonWar(C); if (C.rival.lvl && !C.rival.P) C.rival.hist.push({ y: C.year, S: { ...C.rival.S }, war: rivalWar(C) }); C.hist.push({ y: C.year, age: C.age, club: C.club, ...(C.land ? { land: C.land } : {}), rank, A: { ...C.A }, S: C.S.map((x) => ({ ...x })), W: w, war, job: C.lvl ? jobKo(C) : null }); return { w, war, S: { ...C.S[1] } }; }) : null; if (two) { give(two.w); W.push(...two.w); } C.pts += W.length * 3; cheer(C, W.length * (3000 + Math.min(C.fans * 0.04, 6000)) + (C.lvl ? (11 - rank) * 200 : 0)); const wr = seasonWar(C), rw = rivalWar(C), duel = C.rival.lvl && (!C.land || C.rival.P) && s.g > (arm ? 15 : 60) ? wr > rw : null; if (duel) C.F.rv = (C.F.rv || 0) + 1; if (duel !== null && C.rival.P) C.rival.duel[duel ? 0 : 1]++; for (const v of C.peers || []) if (v.lvl) v.hist.push({ y: C.year, S: { ...v.S }, war: mateWar(v), land: v.land }); if (C.age >= 36 && wr >= 3) C.F.old = 1; if (C.rival.lvl) C.rival.hist.push({ y: C.year, S: { ...C.rival.S }, war: rw, ...(C.rival.land ? { land: C.rival.land } : {}) });
  C.rank = rank; C.Q.push({ k: 'season', d: { rank, W, war: wr, t: landOf(C).t, group: C.land ? CLUBS[C.club].group : '', two: two && (two.war || two.S.g) ? { war: two.war, S: two.S } : null, S: C.S.map((x) => ({ ...x })), top: ranked(C.table).slice(0, 5).map((x) => x.id) } }); if (duel !== null) C.Q.push({ k: 'rival', d: { win: duel, war: wr, his: rw, S: { ...C.rival.S }, id: C.rival.id } });
  C.hist.push({ y: C.year, age: C.age, club: C.club, ...(C.land ? { land: C.land } : {}), rank, A: { ...C.A }, S: C.S.map((x) => ({ ...x })), W, war: wr, job: C.lvl ? jobKo(C) : null }); const st = startOf(C, rank); C.post = C.lvl && st !== null ? { r: st, foe: null } : null;
  laurels(C); if (C.post) foePost(C); else winter(C);
}
export const stepKo = (C, r) => landOf(C).post[r];
// 가을야구를 어느 단계부터 시작하나: KBO는 5위까지, 일본은 3위까지, 메이저리그는 지구 1위와 승률이 높은 2위, 3위(와일드카드)
function startOf(C, rank) { if (!C.land) return rank > 5 ? null : [3, 2, 1, 0, 0][rank - 1]; if (C.land === 'npb') return rank > 3 ? null : rank === 1 ? 2 : 1; const x = C.table.find((y) => y.id === C.club); return rank === 1 ? 1 : rank < 4 && x.w / (x.w + x.l) > 0.525 ? 0 : null; }
function foePost(C) { if (C.land) { const mine = CLUBS[C.club].group, last = C.post.r === 3, L = last ? clubsOf(C.land).filter((x) => CLUBS[x].group !== mine) : ranked(C.table).map((x) => x.id).filter((x) => x !== C.club), i = last ? (C.seed + C.year) % L.length : C.land === 'npb' ? (C.post.r === 1 ? 1 : 0) : [1, 2, 0][C.post.r]; C.foe = L[i]; C.prep = null; goalsFor(C); if (C.two) C.two.goals = null; return; } const L = ranked(C.table).map((x) => x.id), rank = C.rank, me = C.post.r, q = [rank === 4 ? 4 : 3, 2, 1, 0][me], f = L[q] === C.club ? L[q + 1] : L[q]; C.foe = f; C.prep = null; goalsFor(C); if (C.two) C.two.goals = null; }
// 가을야구 한 단계가 끝남
export function postDone(C, m, win, x = {}) {
  if (m) met(C, win);   const r = R(C); if (m) { const g = GOAL[C.goals[C.goal]], got = g[2](m); if (got) C.pts += g[1]; direct(C, m, win, x, got); cheer(C, 2000 + Math.min(C.fans * 0.03, 6000)); C.pts += 3; C.X.g++; for (const k of ['h', 'hr', 'rbi', 'bb', 'sb', 'outs', 'late', 'k', 'o']) if (m[k]) C.X[k] = (C.X[k] || 0) + m[k]; } if (win === null) win = r() < 0.5; const k = C.post.r; if (win && k === 3) { C.awards.push({ y: C.year, t: stepKo(C, 3) + ' 우승' }); C.pts += 10; const good = m && (isArm(C) ? !m.r && m.o >= 3 : m.h + m.hr >= 2); if (good) C.awards.push({ y: C.year, t: stepKo(C, 3) + ' 최우수 선수' }); cheer(C, 12000 + Math.min(C.fans * 0.08, 20000)); C.Q.push({ k: 'champ', good: !!good, ...(C.land ? { land: C.land } : {}), t: stepKo(C, 3) }); C.post = null; perksNow(C); laurels(C); winter(C); return; }
  C.Q.push({ k: 'post', r: k, win }); laurels(C); if (!win) { C.post = null; winter(C); return; } C.post.r++; foePost(C); perksNow(C);
}
export function postSim(C) { const r = R(C); postDone(C, null, r() < 0.5 + (ovr(C) - levelOf(C, 1)) * 0.003); }

// ── 겨울: 나이를 먹고, 연봉이 정해지고, 여덟 시즌을 채우면 구단을 고를 수 있음 ──
function winter(C) {
  const r = R(C), arm = isArm(C), s = C.S[1], q_ = quality(s, arm, 1), full_ = arm ? s.o / (C.role === 'start' ? 420 : 170) : s.pa / 560, was = C.pay, side = C.two ? other(C, () => { const a = isArm(C), t = C.S[1], v = { q: quality(t, a, 1), full: a ? t.o / (C.role === 'start' ? 420 : 170) : t.pa / 560 }; for (const i of [0, 1]) bank(C, i, C.S[i]); C.S = [lineOf(a), lineOf(a)]; C.hot *= 0.6; return v; }) : null, main = !side || q_ * full_ >= side.q * side.full, full = main ? full_ : side.full, q = (main ? q_ : side.q) + (side ? Math.max(0, main ? side.q * Math.min(1, side.full) : q_ * Math.min(1, full_)) * 0.5 : 0); for (const i of [0, 1]) bank(C, i, C.S[i]); C.money += was; C.last = ranked(C.table).map((x) => x.id);
  if (!C.land && (!C.deal || C.year + 1 >= C.deal.end)) C.pay = Math.round(clamp(C.lvl || full > 0.2 ? C.pay * (1 + clamp(q * 0.9 + 0.12, -0.25, 1.3) * clamp(full, 0.15, 1)) + (q > 0.3 ? 2500 * full * q : 0) : C.pay, 3300, 300000) / 100) * 100; C.year++; C.age++; C.S = [lineOf(arm), lineOf(arm)]; C.stop = 0; C.tired = 8; C.form = 0; C.hot *= 0.6; nextRace(C, r); other(C, () => nextRace(C, r, true)); C.trust = clamp(C.trust, 40, 60); C.pts += 6; C.table = newTable(r, C.club); C.Q.push({ k: 'winter', was, pay: C.pay, bound: C.deal && C.year < C.deal.end ? C.deal.end - C.year : 0, talk: C.age < 41 && !(C.deal && C.year < C.deal.end) && (C.pay > 3300 || was > 3300 || C.serv >= (C.faAt ?? 8 * STOPS)) });
  if (C.age >= 33) { const L = arm ? ['vel', 'sta', 'brk'] : ['spd', 'pow', 'glv', 'arm'], d = C.age - 31; for (const k of L) C.A[k] = Math.max(30, C.A[k] - d); other(C, () => { for (const k of isArm(C) ? ['vel', 'sta', 'brk'] : ['spd', 'pow', 'glv', 'arm']) C.A[k] = Math.max(30, C.A[k] - d); }); C.Q.push({ k: 'old', d }); }
  if (C.age >= 41) return retire(C); laurels(C); plan(C); winterTalk(C, was, C.pay);
}
export const canRetire = (C) => C.year > 8 && !C.stop && !C.post;
export function retire(C) { const n = C.awards.length, t = C.T[1], great = isArm(C) ? t.k >= 1200 || t.w >= 110 || t.sv >= 200 : t.h >= 1700 || t.hr >= 250; C.done = true; C.score = legacy(C); C.fame = C.score >= HALL; laurels(C); if (C.fame) C.Q.push({ k: 'hall', v: C.score }); C.Q.push({ k: 'bye', num: great || C.awards.filter((a) => a.t.endsWith('최우수 선수') && !a.t.includes('시리즈')).length >= 2 }); return n; }

// ── 알림: 화면에 차례로 보여 줄 글. { h 제목, p 글, L 고를 것 [글, 하는 일] } ──
export const won = (v) => (v >= 10000 ? `${Math.floor(v / 10000)}억${v % 10000 ? ` ${(v % 10000).toLocaleString()}만` : ''} 원` : `${v.toLocaleString()}만 원`);
const sumLine = (m, arm) => (arm ? `${innOf(m.o)}이닝 ${m.r}점, 삼진 ${m.k}개, 볼넷 ${m.bb}개` : `${m.ab}타수 ${m.h}안타${m.hr ? `, 홈런 ${m.hr}개` : ''}${m.rbi ? `, 타점 ${m.rbi}개` : ''}${m.bb ? `, 볼넷 ${m.bb}개` : ''}${m.sb ? `, 도루 ${m.sb}개` : ''}`);
export function card(C) {
  const q = C.Q[0], arm = isArm(C), club = CLUBS[C.club], N = C.name; if (!q) return null; const ok = (t = '확인') => [[t, () => {}]];
  const f = frontCard(C, q) || mateCard(C, q); if (f) return f;
  if (q.k === 'hello') return { h: '신인 선수가 되었어요', p: `<b>${club.name}</b>에 뽑혔어요. 처음에는 젊은 선수들이 뛰는 <b>퓨처스리그</b>에서 시작해요. 감독의 믿음을 얻으면 1군으로 올라가요. 보름마다 한 경기를 직접 뛰고, 받은 훈련 점수로 능력을 키워요.`, L: ok('시작하기') };
  if (q.k === 'week') { const d = q.d, m = d.m; return { tag: `${d.when} · ${d.t || LEAGUE[d.lvl]}`, h: m ? (d.goal ? '목표를 이뤘어요!' : '목표는 다음 기회에') : `${{ 11: '열한', 13: '열세', 14: '열네' }[d.n] || '열두'} 경기가 지나갔어요`, p: `${m ? `${CLUBS[d.foe].short}전: <b>${sumLine(m, arm)}</b><br>` : ''}${m ? '나머지 경기' : '이번 보름'}: ${arm ? `${d.rest.g}경기 ${innOf(d.rest.o)}이닝 ${d.rest.r}점, 삼진 ${d.rest.k}개` : `${d.rest.g}경기 ${d.rest.ab}타수 ${d.rest.h}안타, 홈런 ${d.rest.hr}개`}${d.two ? `<br>${arm ? '타자' : '투수'}로는: ${arm ? `${d.two.ab}타수 ${d.two.h}안타, 홈런 ${d.two.hr}개` : `${d.two.g}경기 ${innOf(d.two.o)}이닝 ${d.two.r}점, 삼진 ${d.two.k}개`}` : ''}`, chips: [['훈련 점수', '+' + d.pts], ['감독의 믿음', (d.trust >= 0 ? '+' : '−') + Math.abs(d.trust)], ['새로운 팬', `+${(d.fans || 0).toLocaleString()}명`], ...(!arm && C.streak >= 6 ? [['연속 안타', `${C.streak}경기째`]] : []), ...(d.job && !d.job.news ? [['다음 경기부터', d.job.to]] : [])], good: d.goal, L: ok() }; }
  if (q.k === 'up' && C.land) return { tag: '전화가 왔어요', h: `${leagueKo(C, 1)}로 올라가요!`.replace('군로', '군으로'), p: '“내일부터 위에서 뛴다. 비행기 표는 끊어 놨어.” 아래 리그에서 버틴 날들이 헛되지 않았어요. 이곳의 공은 더 빠르고, 실수는 바로 점수가 돼요.', good: true, L: ok('올라가기') };
  if (q.k === 'up') return { tag: '전화가 왔어요', h: q.first ? '1군으로 올라가요!' : '다시 1군이에요!', p: q.sep ? '9월부터는 1군에 등록할 수 있는 선수가 다섯 명 늘어요. 감독이 <b>' + N + '</b> 선수를 불렀어요. 1군 투수의 공은 더 빨라요.' : `감독이 말했어요. “준비됐지? 짐 싸서 올라와.” 1군은 공도 빠르고 수비도 좋아요. 그래도 여기까지 온 까닭이 있어요.`, good: true, L: ok('올라가기') };
  if (q.k === 'job') { const d = q.d, no = d.no, big = !arm && [1, 3, 4, 5].includes(no) || arm && d.to === '1선발'; return { tag: '감독의 결정', h: `이제 ${d.to}예요!`, p: arm ? (d.to === '1선발' ? '팀에서 가장 믿는 투수가 1선발이에요. 사람들은 이런 투수를 <b>에이스</b>라고 불러요. 중요한 경기는 이제 내 어깨에 달렸어요.' : `${d.from}에서 한 걸음 올라왔어요. 잘 던질수록 더 중요한 자리를 맡아요.`) : no === 4 ? '4번은 주자가 가장 많이 모이는 자리예요. 팀에서 가장 멀리 치는 타자에게 맡겨요. 상대 투수가 가장 두려워하는 이름이 되었어요.' : no === 1 ? '1번은 경기의 문을 여는 타자예요. 가장 많이 타석에 서고, 살아 나가서 상대를 흔들어요.' : no === 2 ? '2번은 1번이 만든 기회를 이어 주는 자리예요. 요즘은 가장 잘 치는 타자를 2번에 두는 팀도 많아요.' : no === 3 ? '3번부터 5번까지를 <b>중심 타선</b>이라고 불러요. 1회에 반드시 타석에 서는 자리예요.' : no === 5 ? '3번부터 5번까지를 <b>중심 타선</b>이라고 불러요. 이제 주자를 불러들이는 일은 내 몫이에요.' : `${d.from}에서 올라왔어요. 앞 타순일수록 타석에 더 자주 서요. 계속 잘 치면 ${topOf(C)}번까지 갈 수 있어요.`, big, good: true, L: ok('좋아요') }; }
  if (q.k === 'chase') { const d = q.d; return { tag: `${d.t} 경쟁`, h: d.rank === 1 ? `지금 ${d.t} 1위예요!` : `${d.t} ${d.rank}위, 앞이 보여요`, p: `내 기록은 <b>${d.me}</b>이고 ${d.rank === 1 ? '바로 뒤의' : '맨 앞의'} ${d.foe} 선수는 <b>${d.his}</b>예요. 시즌은 ${d.left * GAMES}경기 남았어요. 끝까지 1위를 지킨 선수가 <b>${d.award}</b>이 돼요.`, good: d.rank === 1, L: ok('끝까지 가 보기') }; }
  if (q.k === 'ach') { const L = q.L.map((id) => ACH[id]), hi = [...L].sort((a, b) => b.tier - a.tier)[0], T = L.filter((a) => a.title); return { tag: L.length > 1 ? `업적 ${L.length}개를 이뤘어요` : '업적을 이뤘어요', h: hi.t, p: L.length > 1 ? '' : `${hi.s}.`, medals: L.map((a) => a.id), chips: [['훈련 점수', '+' + L.reduce((s, a) => s + GIFT[a.tier], 0)], ...T.map((a) => ['새 칭호', a.title])], big: hi.tier >= 3, tier: hi.tier, good: true, L: T.length && C.title !== T.at(-1).id ? [['확인', () => {}], ...T.sort((a, b) => b.tier - a.tier).slice(0, 2).map((a) => [`칭호 ‘${a.title}’ 달기`, () => { C.title = a.id; }])] : ok() }; }
  if (q.k === 'fame') return { tag: `팬 ${C.fans.toLocaleString()}명`, h: STAGE[q.s][1], p: ['', '연습장 앞에 이름을 부르는 사람이 생겼어요. 이제 시작이에요.', '중계방송이 내 이름을 말하기 시작했어요. 가게 주인이 알아보고 음료수를 하나 더 줬어요.', '경기장에 내 등번호를 단 사람이 보여요. 응원가도 생겼어요.', '구단 달력의 첫 장이 내 사진이에요. 상대 팀 팬들도 내 이름을 알아요.', '다른 도시의 경기장에서도 박수를 받아요. 올스타 투표지에서 내 이름을 찾기가 쉬워졌어요.', '내가 나오는 날은 표가 먼저 팔려요. 아이들이 내 폼을 따라 해요.', '야구를 모르는 사람도 내 이름은 알아요. 아이들은 나를 보고 야구를 시작해요.'][q.s], chips: [['훈련 점수', '+' + (2 + q.s)]], big: q.s >= 4, tier: q.s >= 6 ? 4 : q.s >= 4 ? 3 : 0, good: true, L: ok() };
  if (q.k === 'down' && C.land) return { tag: '감독의 결정', h: `${jo(leagueKo(C, 0), '으로/로')} 내려가요`, p: '감독이 말했어요. “여기 공에 익숙해질 시간이 필요해.” 바다를 건넌 많은 선수가 같은 길을 지나갔어요. 다시 믿음을 얻으면 올라갈 수 있어요.', L: ok() };
  if (q.k === 'climb') { const d = q.d; return { tag: 'KBO 통산 기록과 견주면', h: d.rank === 1 ? `통산 ${d.t} 역대 1위!` : `통산 ${d.t} 역대 ${d.rank}위`, p: d.rank === 1 ? `${d.v.toLocaleString()}개. 이 숫자보다 앞에 있는 사람은 아무도 없어요. 이제부터 내가 치는 하나하나가 새 기록이에요.`.replace('치는', arm ? '던지는' : '치는').replace('개.', d.t === '승리' ? '승.' : '개.') : `지금까지 ${d.v.toLocaleString()}${d.t === '승리' ? '승' : '개'}예요.${d.next ? ` 바로 앞에는 ${d.next.name} 선수의 <b>${d.next.v.toLocaleString()}${d.t === '승리' ? '승' : '개'}</b>가 있어요.` : ''} 실제 KBO 선수들의 기록 사이에 내 이름이 적혔어요.`, big: d.rank <= 10, tier: d.rank === 1 ? 4 : 3, good: true, L: ok() }; }
  if (q.k === 'rival') { const d = q.d, v = matesOf(C).find((x) => x.id === d.id) || C.rival, arm = d.S.o !== undefined; return { tag: `라이벌 ${v.name}`, h: d.win ? '올해는 내가 앞섰어요!' : '올해는 라이벌이 앞섰어요', p: `${CLUBS[v.club].short} ${v.name}: ${arm ? `${innOf(d.S.o)}이닝, 평균자책점 ${eraOf(d.S).toFixed(2)}` : `타율 ${dot3(avgOf(d.S))}, 홈런 ${d.S.hr}개`}. ${d.win ? '시즌이 끝나고 짧은 문자가 왔어요. “내년에는 안 져.”' : v.P ? '내가 키운 선수라서 얼마나 잘하는지 누구보다 잘 알아요. 내년에는 따라잡아요.' : '같은 해에 데뷔한 그 선수가 먼저 저만치 갔어요. 내년에는 따라잡아요.'}`, chips: [['내 WAR', one(d.war)], ['라이벌 WAR', one(d.his)]], good: d.win, L: ok() }; }
  if (q.k === 'hall') return { tag: '명예의 전당', h: `${N}, 전당에 오르다`, p: `은퇴한 선수 가운데 아주 적은 사람만 이곳에 이름을 남겨요. 우승도, 상도, 하루하루의 타석도 모두 모여서 <b>${q.v}점</b>이 되었어요. 앞으로 태어날 아이들도 이 이름을 읽을 거예요.`.replace('타석', arm ? '공 하나' : '타석'), big: true, tier: 4, good: true, L: ok('이름 남기기') };
  if (q.k === 'down') return { tag: '감독의 결정', h: '퓨처스리그로 내려가요', p: '감독이 말했어요. “경기에 자주 나가면서 감을 찾고 와.” 1군과 퓨처스리그를 오가는 선수는 많아요. 다시 믿음을 얻으면 올라갈 수 있어요.', L: ok() };
  if (q.k === 'role') return { tag: '투수 코치', h: `${jo(ROLE_KO[q.role], '이/가')} 되었어요`, p: q.role === 'start' ? '선발 투수는 경기를 시작해서 다섯 회 넘게 던져요. 며칠을 쉬고 나오는 대신 오래 버텨야 해요.' : '마무리 투수는 이기고 있는 경기의 마지막 회를 맡아요. 세 점 안쪽으로 앞선 경기를 지키면 <b>세이브</b>가 올라가요.', good: true, L: ok() };
  if (q.k === 'hurt') return { tag: '트레이너', h: '허벅지가 뭉쳤어요', p: '몸이 많이 지친 채로 뛰어서 근육이 놀랐어요. 며칠 쉬면서 몸을 풀었어요. 몸이 무거우면 <b>푹 쉬기</b>를 골라요.', L: ok() };
  if (q.k === 'star') return { tag: '7월', h: '올스타로 뽑혔어요!', p: '시즌 중간에 열리는 올스타전은 팬들이 좋아하는 선수들이 모이는 경기예요. 훈련 점수 6점을 받았어요.', good: true, L: ok() };
  if (q.k === 'perk') { const p = PERK[q.p]; return { tag: '새 특기', h: p.t, p: `${p.s}. ${jo(p.need, '을/를')} 채워서 얻었어요. 특기는 두 개까지 골라 쓸 수 있어요.`, good: true, L: ok() }; }
  if (q.k === 'story') { const s = STORY.find((x) => x.id === q.id), p = typeof s.p === 'function' ? s.p(C, club) : s.p; return { tag: s.tag, h: s.h, p, L: s.L.map((x) => [x.t, () => { x.do(C); C.Q.splice(1, 0, { k: 'said', id: s.id, i: s.L.indexOf(x) }); }, x.s]) }; }
  if (q.k === 'said') { const s = STORY.find((x) => x.id === q.id), x = s.L[q.i]; return { tag: s.tag, h: x.h, p: x.p, L: ok() }; }
  if (q.k === 'season') { const d = q.d, s = d.S[1], z = d.S[0]; return { tag: `${C.hist.at(-1)?.y || C.year}년차 시즌 끝`, h: `${club.short}, ${d.group ? `${d.group} ` : ''}${d.rank}위`, p: [[s, d.t?.[1] || '1군'], [z, d.t?.[0] || '퓨처스리그']].filter(([x]) => (arm ? x.o : x.pa)).map(([x, t]) => `${t} ${shortLine(x, arm)}`).join('<br>') + (d.two ? `<br>${arm ? '타자' : '투수'}로 ${shortLine(d.two.S, !arm)}` : ''), chips: [...(d.two ? [['투타 합계 WAR', one((d.war ?? 0) + d.two.war)]] : []), ...(d.S[1].g ? [[d.two ? (arm ? '투수 WAR' : '타자 WAR') : 'WAR', one(d.war ?? 0)], ...(arm ? [] : [['wRC+', wrcOf(d.S[1])]])] : []), ...d.W.map((w) => ['수상', w])], good: d.W.length > 0, L: ok() }; }
  if (q.k === 'post') return { tag: stepKo(C, q.r), h: q.win ? '이겼어요! 다음 단계로 가요' : '여기서 가을야구가 끝났어요', p: q.win ? `${jo(stepKo(C, q.r + 1), '이/가')} 기다려요. 위로 갈수록 더 강한 팀을 만나요.` : C.land ? '여기까지 온 팀은 몇 안 돼요. 내년에 다시 도전해요.' : '정규시즌 5위 안에 들어야 나올 수 있는 무대예요. 내년에 다시 도전해요.', good: q.win, L: ok() };
  if (q.k === 'champ') return { tag: q.t || '한국시리즈', h: q.land === 'mlb' ? '월드시리즈 우승!' : '우승했어요!', big: !!q.land, tier: 4, p: `마운드 위로 모두가 달려 나와요. <b>${club.name}</b>의 이름이 역사에 남았어요.${q.good ? ' 최우수 선수로도 뽑혔어요!' : ''}`, good: true, L: ok() };
  if (q.k === 'winter') return { tag: '겨울', h: `${C.year}년차를 준비해요`, p: `${q.bound ? `계약대로 연봉은 <b>${C.land ? both(q.pay, C.land) : won(q.pay)}</b>이고, ${q.bound}년이 남았어요.` : C.land ? '계약한 기간을 모두 뛰었어요.' : q.talk ? '구단이 연봉 이야기를 하자고 불렀어요.' : `연봉이 <b>${won(q.pay)}</b>${q.pay > q.was ? '으로 올랐어요' : q.pay < q.was ? '으로 내렸어요' : '으로 정해졌어요'}.`} 이제 ${C.age}살이에요. 훈련 점수 6점을 받고 봄 훈련을 시작해요.`, L: ok() };
  if (q.k === 'old') return { tag: '트레이너', h: '몸이 예전 같지 않아요', p: `나이가 들면 힘과 발은 조금씩 줄어요. 대신 경험이 쌓여요. ${arm ? '구속과 체력과 변화가' : '발과 힘과 수비와 어깨가'} ${q.d}씩 내려갔어요.`, L: ok() };
  if (q.k === 'bye') { const t = C.T[1]; return { tag: '은퇴식', h: `고마워요, ${N} 선수`, p: `${C.year - 1}번의 시즌을 뛰었어요. ${arm ? `1군 ${t.g}경기, ${t.w}승 ${t.sv}세이브, 삼진 ${t.k}개` : `1군 ${t.g}경기, 안타 ${t.h}개, 홈런 ${t.hr}개`}를 남겼어요.${farLine(C)}${C.two?.T[1].g ? ` ${arm ? '타자' : '투수'}로는 ${shortLine(C.two.T[1], !arm)}예요.` : ''}${q.num ? ` 구단은 등번호 <b>${C.num}번</b>을 영구결번으로 정했어요. 앞으로 아무도 이 번호를 달지 않아요.` : ''}`, good: true, L: ok() }; }
  return { h: '', p: '', L: ok() };
}
// 바다 건너에서 남긴 기록 한 줄
const farLine = (C) => Object.entries(C.Z || {}).filter(([, x]) => x.g).map(([k, x]) => ` ${LAND[k].name}에서는 ${isArm(C) ? `${x.g}경기, ${x.w}승, 삼진 ${x.k}개` : `${x.g}경기, 안타 ${x.h}개, 홈런 ${x.hr}개`}예요.`).join('');
export function answer(C, i) { const c = card(C); if (!c) return; c.L[i]?.[1](); C.Q.shift(); }
