// 커리어 모드의 셈: 한 선수를 신인 때부터 은퇴할 때까지 키운다. 화면 없이도 돌아가고, 상태(C)는 그대로 저장할 수 있는 자료다.
// 한 시즌은 144경기. 보름마다 열두 경기를 치르며, 그 가운데 한 경기를 내가 직접 뛴다.
import { rng, stir } from '../sim/base.js';
import { CLUBS, IDS, newTable, playRound, ranked, rankOf } from './league.js';
import { STORY } from './story.js';
import { jo } from './why.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), pick = (L, r) => L[Math.floor(r() * L.length)], gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(6.2832 * r());
export const STOPS = 12, GAMES = 12, WHEN = ['4월 초', '4월 말', '5월 초', '5월 말', '6월 초', '6월 말', '7월 초', '7월 말', '8월 초', '8월 말', '9월 초', '9월 말'];
export const LEAGUE = ['퓨처스리그', '1군'];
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
export const lineOf = (arm) => (arm ? { g: 0, w: 0, l: 0, sv: 0, o: 0, h: 0, hr: 0, bb: 0, k: 0, r: 0 } : { g: 0, pa: 0, ab: 0, h: 0, b2: 0, b3: 0, hr: 0, rbi: 0, r: 0, bb: 0, so: 0, sb: 0 });
const add = (a, b) => { for (const k in a) a[k] += b[k] || 0; return a; };
const dot3 = (x) => x.toFixed(3).replace(/^0/, '');
export const avgOf = (s) => (s.ab ? s.h / s.ab : 0), opsOf = (s) => (s.ab ? (s.h + s.bb) / Math.max(1, s.pa) + (s.h + s.b2 + 2 * s.b3 + 3 * s.hr) / s.ab : 0), eraOf = (s) => (s.o ? (s.r * 27) / s.o : 0);
export const innOf = (o) => `${Math.floor(o / 3)}${o % 3 ? ['', '⅓', '⅔'][o % 3] : ''}`;
export const shortLine = (s, arm) => (arm ? (s.o ? `${s.g}경기 ${innOf(s.o)}이닝, 평균자책점 ${eraOf(s).toFixed(2)}, 삼진 ${s.k}개` : '아직 기록이 없어요') : s.pa ? `${s.g}경기 타율 ${dot3(avgOf(s))}, 홈런 ${s.hr}개, 타점 ${s.rbi}개` : '아직 기록이 없어요');
export { dot3 };

// 열한 경기를 능력대로 치름. form: 요즘 컨디션(−2 ~ 2)
function sample(C, n, r) {
  const A = C.A, S = lineOf(isArm(C)), lv = C.lvl ? 62 : 47, f = C.form * 1.6 - Math.max(0, C.tired - 55) * 0.08, d = (k) => (A[k] + f - lv) / 100;
  if (isArm(C)) {
    const role = roleOf(C), ip = role === 'start' ? 15 + d('sta') * 8 : 3.4, G = Math.floor((role === 'start' ? n / 5 : n * 0.42) + r()), kp = clamp(0.19 + d('brk') * 0.17 + d('vel') * 0.13, 0.08, 0.32), bb = clamp(0.088 - d('ctl') * 0.12, 0.04, 0.16), hp = clamp(0.262 - (d('brk') + d('vel') + d('ctl')) * 0.045, 0.2, 0.34), hrp = clamp(0.023 - (d('vel') + d('ctl')) * 0.012, 0.01, 0.05);
    for (let g = 0; g < G; g++) { let o = 0, run = 0, b = 0; const lim = role === 'start' ? clamp(Math.round(ip + gauss(r) * 2.4), 6, 27) : 3; S.g++; for (let i = 0; o < lim && i < 45; i++) { const u = r(); if (u < kp) { S.k++; o++; } else if (u < kp + bb) { S.bb++; b++; } else if (u < kp + bb + hrp) { S.hr++; S.h++; run += b + 1; b = 0; } else if (u < kp + bb + hrp + hp * (1 - kp)) { S.h++; b++; if (b > 1 && r() < 0.52) { run++; b--; } } else { o++; if (b && r() < 0.13) { o++; b--; } } if (b > 3) { run++; b--; } if (o % 3 === 0 && u >= kp + bb + hrp + hp * (1 - kp)) b = 0; } S.o += o; S.r += run; const win = r(), good = run <= (role === 'start' ? 3 : 0); if (role === 'start') { if (good && win < 0.55) S.w++; else if (!good && win < 0.62) S.l++; } else if (role === 'close') { if (good && win < 0.62) S.sv++; else if (!good && win < 0.5) S.l++; } else if (win < 0.08) S.w++; else if (!good && win < 0.3) S.l++; }
    return S;
  }
  const late = C.lvl && C.trust < 45 ? 0.55 : 1, N = Math.max(1, Math.round(n * late)), so = clamp(0.18 - d('con') * 0.18 - d('eye') * 0.07, 0.08, 0.32), bb = clamp(0.09 + d('eye') * 0.13, 0.035, 0.16), hr = clamp(0.021 + d('pow') * 0.095, 0.002, 0.062), avg = clamp(0.33 + d('con') * 0.09 + d('spd') * 0.04 + d('pow') * 0.02, 0.24, 0.385);
  for (let g = 0; g < N; g++) { S.g++; const pa = late < 1 ? 3 : 4 + (r() < 0.35 ? 1 : 0); for (let i = 0; i < pa; i++) { S.pa++; const u = r(); if (u < bb) { S.bb++; if (r() < 0.3) S.r++; continue; } S.ab++; if (u < bb + so) { S.so++; continue; } if (u < bb + so + hr) { S.h++; S.hr++; S.r++; S.rbi += 1 + (r() < 0.42 ? 1 : 0) + (r() < 0.16 ? 1 : 0); continue; } if (r() < avg * 0.94) { S.h++; const v = r(); if (v < 0.17 + d('pow') * 0.1) S.b2++; else if (v < 0.19 + d('spd') * 0.06) S.b3++; if (r() < 0.3) S.r++; if (r() < 0.27) S.rbi++; if (r() < clamp(0.07 + d('spd') * 0.55, 0, 0.4)) S.sb++; } else if (r() < 0.07) S.rbi++; } } return S;
}

// 투수의 보직: 신인은 중간, 체력이 좋으면 선발, 배짱과 구속이 좋으면 마무리
export const roleOf = (C) => (C.role || 'mid');
export const ROLE_KO = { mid: '중간 투수', start: '선발 투수', close: '마무리 투수' };

// ── 시작 ──
export function newCareer({ name = '', num = '', pos = 6, left = false, type = 'con', seed = (Math.random() * 1e9) | 0 } = {}) {
  const arm = pos === 1, T = TYPES[arm ? 'arm' : 'bat'], K = T[type] || Object.values(T)[0], r = rng(stir(seed)), A = {}; r(); for (const k in K.A) A[k] = clamp(K.A[k] + Math.round(gauss(r) * 1.5), 30, 65);
  const C = { v: 1, seed, n: 0, name: name || (arm ? '한태산' : '강태산'), num: num === '' ? (arm ? 47 : 37) : +num, pos, left, type, club: 'waves', year: 1, age: 19, lvl: 0, stop: 0, A, pts: 6, trust: 42, tired: 10, form: 0, serv: 0, pay: 3300, S: [lineOf(arm), lineOf(arm)], T: [lineOf(arm), lineOf(arm)], X: { g: 0 }, perks: [], on: [], hist: [], awards: [], Q: [], seen: [], prep: null, goal: 0, goals: null, foe: null, table: null, role: arm ? 'mid' : null, post: null, done: false };
  C.table = newTable(r, C.club); C.Q.push({ k: 'hello' }); plan(C); return C;
}
const R = (C) => rng(stir(C.seed + ++C.n * 7919));                                   // 저장했다가 이어 해도 같은 셈이 나오게 번호로 뽑음

// ── 다음 경기: 상대와 고를 수 있는 두 목표 ──
export const GOAL = {
  h1: ['안타 1개 치기', 4, (m) => m.h >= 1], on2: ['두 번 넘게 살아 나가기', 6, (m) => m.h + m.bb >= 2], h2: ['안타 2개 치기', 8, (m) => m.h >= 2], xb: ['2루타보다 긴 안타 치기', 8, (m) => m.b2 + m.b3 + m.hr >= 1], hr: ['홈런 치기', 12, (m) => m.hr >= 1], rbi: ['타점 올리기', 6, (m) => m.rbi >= 1], run: ['홈 밟기', 5, (m) => m.r >= 1], nok: ['삼진 당하지 않기', 5, (m) => !m.so && m.pa > 0], bb: ['볼넷 골라 나가기', 5, (m) => m.bb >= 1], sb: ['도루 성공하기', 9, (m) => m.sb >= 1], out: ['수비로 아웃 2개 잡기', 5, (m) => m.outs >= 2],
  z: ['점수 주지 않기', 8, (m) => !m.r && m.o > 0], k1: ['삼진 1개 잡기', 4, (m) => m.k >= 1], k3: ['삼진 3개 잡기', 9, (m) => m.k >= 3], nb: ['볼넷 주지 않기', 6, (m) => !m.bb && m.o > 0], two: ['두 점보다 적게 주기', 5, (m) => m.r < 2 && m.o > 0],
};
function plan(C) {
  const r = R(C), foes = IDS.filter((x) => x !== C.club && x !== C.foe); C.foe = pick(foes, r); C.prep = null; C.goal = 0; const arm = isArm(C), E = arm ? ['k1', 'two', 'nb'] : ['h1', 'run', 'nok', 'bb', 'out'], H = arm ? ['z', 'k3'] : ['h2', 'xb', 'rbi', 'on2', ...(C.A.spd > 55 ? ['sb'] : []), ...(C.A.pow > 60 ? ['hr'] : [])]; C.goals = [pick(E, r), pick(H, r)]; C.kit = Math.floor(r() * 4);
}
export const PREP = { train: ['특별 훈련', '훈련 점수를 3점 더 받지만 몸이 지쳐요'], study: ['전력 분석', '상대를 미리 살펴서 공이 더 잘 보여요'], rest: ['푹 쉬기', '지친 몸이 풀려요'] }, PREP_ARM = { ...PREP, study: ['전력 분석', '상대 타자의 약점을 미리 알아 둬요'] };
export const tiredKo = (t) => (t < 30 ? '가벼워요' : t < 55 ? '괜찮아요' : t < 78 ? '무거워요' : '많이 지쳤어요');
export const formKo = (f) => (f >= 1.2 ? '아주 좋아요' : f >= 0.4 ? '좋아요' : f > -0.4 ? '보통이에요' : f > -1.2 ? '조금 나빠요' : '나빠요');

// 능력 하나를 1 올리는 데 드는 훈련 점수
export const costOf = (v) => (v >= 99 ? Infinity : v < 50 ? 1 : v < 60 ? 2 : v < 70 ? 4 : v < 80 ? 6 : v < 90 ? 10 : 15);
export function train(C, k) { const c = costOf(C.A[k] ?? 99); if (C.pts < c) return false; C.pts -= c; C.A[k]++; return true; }
// 남은 점수를 싸게 올릴 수 있는 능력부터 골고루 씀
export function spend(C) { for (;;) { const k = Object.keys(C.A).sort((a, b) => costOf(C.A[a]) - costOf(C.A[b]) || C.A[a] - C.A[b])[0]; if (!train(C, k)) return; } }
export function equip(C, p) { if (!C.perks.includes(p)) return false; if (C.on.includes(p)) C.on = C.on.filter((x) => x !== p); else { C.on.push(p); if (C.on.length > 2) C.on.shift(); } return true; }

// ── 경기에서 쓰는 능력(경기 엔진의 숫자로 바꿈) ──
export function powers(C) {
  const A = C.A, w = Math.max(0, C.tired - 55) / 45, st = C.prep === 'study', f = C.form; if (isArm(C)) return { kmh: (A.vel - 60) * 0.26 - 3 * w + (has(C, 'fire') ? 2 : 0), loose: clamp(1.45 - (A.ctl - 30) * 0.0125 + 0.25 * w, 0.6, 1.6) * (has(C, 'edge') ? 0.85 : 1), skill: -(A.brk - 58) * 0.007 - (st ? 0.06 : 0) - 0.02 * f, sta: 0.7 + (A.sta - 40) * 0.016 + (has(C, 'iron') ? 0.35 : 0), hrt: (A.hrt - 60) / 100, foe: C.lvl ? 0 : -0.16 };
  return { wide: clamp(0.94 + (A.con - 60) * 0.0042 + (st ? 0.07 : 0) + 0.02 * f - 0.1 * w + (C.lvl ? 0 : 0.08), 0.72, 1.25), power: (A.pow - 60) * 0.068 - 0.8 * w, see: clamp(1.1 - (A.eye - 40) * 0.0058, 0.72, 1.15), run: 7.15 + (A.spd - 30) * 0.0235 - 0.2 * w, v: clamp(0.93 + (A.glv - 40) * 0.0035, 0.9, 1.14) * (has(C, 'glove') ? 1.06 : 1), arm: clamp(0.9 + (A.arm - 40) * 0.0042, 0.86, 1.16) * (has(C, 'laser') ? 1.07 : 1), kmh: C.lvl ? Math.min(3, C.year * 0.4) : -5 };
}

// ── 보름이 지남. m: 내가 직접 뛴 경기의 기록(없으면 그 경기도 셈으로), win: 그 경기의 결과 ──
export function advance(C, m = null, win = null) {
  const r = R(C), arm = isArm(C), out = { lvl: C.lvl, L: [], pts: 0, goal: null, m, win }, G = GOAL[C.goals[C.goal]], S = C.S[C.lvl]; let form = C.form * 0.45;
  if (m) { add(S, { ...m, g: 1 }); out.goal = G[2](m); if (out.goal) out.pts += G[1]; for (const k of ['h', 'hr', 'rbi', 'bb', 'sb', 'outs', 'late', 'k', 'o']) if (m[k]) C.X[k] = (C.X[k] || 0) + m[k]; C.X.g++; if (arm && m.o && !m.bb) C.X.nobb = (C.X.nobb || 0) + 1; form += arm ? clamp(0.9 - m.r * 0.7 + m.k * 0.25, -1.5, 1.6) : clamp((m.h * 0.8 + m.bb * 0.4 + m.hr * 0.6 + m.rbi * 0.2) - 0.7, -0.9, 1.7); out.pts += 2; } else form += gauss(r) * 0.5;
  C.form = clamp(form, -2, 2); const rest = sample(C, m ? GAMES - 1 : GAMES, r); add(S, rest); out.rest = rest; const q = quality(rest, arm, C.lvl);
  out.pts += 3 + (q > 0.6 ? 2 : q > 0 ? 1 : 0) + (C.prep === 'train' ? 3 : 0) + (C.age < 23 ? 1 : 0); C.pts += out.pts; C.tired = clamp(C.tired + { train: 20, study: 9, rest: -32 }[C.prep || 'study'] + (r() - 0.5) * 6, 0, 100);
  const t0 = C.trust; C.trust = clamp(C.trust + (m ? (out.goal ? 7 : -1) + (win === true ? 2 : 0) : 0) + q * 7 + (50 - C.trust) * 0.05, 0, 100); out.trust = Math.round(C.trust - t0);
  playRound(C.table, r, m ? GAMES - 1 : GAMES, C.club, C.lvl ? (ovr(C) - 60) * 0.0012 : 0); if (m) { const x = C.table.find((y) => y.id === C.club), y = C.table.find((z) => z.id === C.foe); if (win === null) { x.t++; y.t++; } else { (win ? x : y).w++; (win ? y : x).l++; } for (const z of C.table) if (z !== x && z !== y) z[r() < 0.5 ? 'w' : 'l']++; }
  if (C.lvl) C.serv++; C.Q.push({ k: 'week', d: { ...out, foe: C.foe, when: WHEN[C.stop] } }); perksNow(C); C.stop++;
  if (C.tired > 82 && r() < 0.35 && C.stop < STOPS) { C.tired = 35; C.Q.push({ k: 'hurt' }); C.hurt = true; }
  moves(C, r); if (C.stop >= STOPS) { season(C, r); return out; } if (C.stop === 6 && C.lvl && quality(C.S[1], arm, 1) > 0.4 && C.S[1].g > (arm ? 10 : 45)) { C.awards.push({ y: C.year, t: '올스타' }); C.pts += 6; C.Q.push({ k: 'star' }); }
  const L = STORY.filter((s) => !C.seen.includes(s.id) && (!s.when || s.when(C, arm))); if (L.length && r() < 0.42) { const s = pick(L, r); C.seen.push(s.id); C.Q.push({ k: 'story', id: s.id }); } plan(C); return out;
}
// 그만큼의 기록이 그 무대에서 얼마나 잘한 것인가(0: 보통, 1: 아주 잘함)
export function quality(s, arm, lvl) { return arm ? (s.o ? clamp((4.6 - eraOf(s)) / 3, -1, 1.2) : 0) : s.pa ? clamp((opsOf(s) - 0.745) / 0.22, -1, 1.2) : 0; }
function perksNow(C) { for (const p in PERK) if (PERK[p].kind === (isArm(C) ? 'arm' : 'bat') && !C.perks.includes(p) && (C.X[PERK[p].k] || 0) >= PERK[p].n) { C.perks.push(p); if (C.on.length < 2) C.on.push(p); C.Q.push({ k: 'perk', p }); } }
// 1군으로 올라가거나 퓨처스리그로 내려감. 9월에는 1군에 등록할 수 있는 선수가 다섯 명 늘어서 올라가기 쉬움
function moves(C, r) {
  const sep = C.stop >= 10; if (!C.lvl && C.stop < STOPS && (C.trust >= (sep ? 50 : 66) && ovr(C) >= 47 || ovr(C) >= 60)) { C.lvl = 1; C.trust = 48; C.Q.push({ k: 'up', first: !C.deb, sep }); C.deb = true; }
  else if (C.lvl && C.trust < 22 && ovr(C) < 66) { C.lvl = 0; C.trust = 45; C.Q.push({ k: 'down' }); }
  if (isArm(C) && C.lvl) { const want = C.A.sta >= 60 && C.A.ctl >= 55 ? 'start' : C.A.hrt >= 64 && C.A.vel >= 60 ? 'close' : C.role; if (want !== C.role && C.role === 'mid') { C.role = want; C.Q.push({ k: 'role', role: want }); } }
}

// ── 시즌이 끝남: 순위, 상, 가을야구 ──
export function rookie(C) { const p = C.T[1]; return C.year <= 6 && !C.awards.some((a) => a.t === '신인상') && (isArm(C) ? p.o < 90 : p.pa < 60); }   // 1군에서 아직 60타석(투수는 30이닝)을 채우지 않은 다섯 해 안의 선수
function season(C, r) {
  const arm = isArm(C), s = C.S[1], q = quality(s, arm, 1), W = [], rank = rankOf(C.table, C.club), full = arm ? s.o >= (C.role === 'start' ? 300 : 120) : s.pa >= 446, u = () => r();     // 446타석: 144경기의 규정타석
  if (rookie(C) && (arm ? s.o >= 90 && eraOf(s) < 4.0 : s.pa >= 200 && opsOf(s) > 0.75)) W.push('신인상');
  if (!arm && full) { if (avgOf(s) > 0.335 + u() * 0.02) W.push('타격왕'); if (s.hr > 31 + u() * 8) W.push('홈런왕'); if (s.rbi > 108 + u() * 14) W.push('타점왕'); if (s.sb > 40 + u() * 10) W.push('도루왕'); if (opsOf(s) > 0.84 + u() * 0.07) W.push('골든글러브'); }
  if (arm) { if (C.role === 'start' && s.w > 14 + u() * 3) W.push('다승왕'); if (full && C.role === 'start' && eraOf(s) < 2.6 + u() * 0.4) W.push('평균자책점왕'); if (s.k > 165 + u() * 25) W.push('탈삼진왕'); if (s.sv > 31 + u() * 6) W.push('세이브왕'); if (full && eraOf(s) < 2.7 + u() * 0.4 && s.o > 150) W.push('골든글러브'); }
  if (W.filter((x) => x !== '신인상').length >= 2 && q > 0.85 && u() < 0.75) W.push('최우수 선수'); for (const t of W) C.awards.push({ y: C.year, t }); C.pts += W.length * 6;
  C.rank = rank; C.Q.push({ k: 'season', d: { rank, W, S: C.S.map((x) => ({ ...x })), top: ranked(C.table).slice(0, 5).map((x) => x.id) } });
  C.hist.push({ y: C.year, age: C.age, club: C.club, rank, S: C.S.map((x) => ({ ...x })), W }); C.post = C.lvl && rank <= 5 ? { r: rank === 1 ? 3 : rank === 2 ? 2 : rank === 3 ? 1 : 0, foe: null } : null;
  if (C.post) foePost(C); else winter(C);
}
export const POST = ['와일드카드 결정전', '준플레이오프', '플레이오프', '한국시리즈'];
function foePost(C) { const L = ranked(C.table).map((x) => x.id), rank = C.rank, me = C.post.r, q = [rank === 4 ? 4 : 3, 2, 1, 0][me], f = L[q] === C.club ? L[q + 1] : L[q]; C.foe = f; C.prep = null; C.goals = isArm(C) ? ['k1', 'z'] : ['h1', 'rbi']; C.goal = 0; }
// 가을야구 한 단계가 끝남
export function postDone(C, m, win) {
  const r = R(C); if (m) { const g = GOAL[C.goals[C.goal]]; if (g[2](m)) C.pts += g[1]; C.pts += 3; C.X.g++; for (const k of ['h', 'hr', 'rbi', 'bb', 'sb', 'outs', 'late', 'k', 'o']) if (m[k]) C.X[k] = (C.X[k] || 0) + m[k]; } if (win === null) win = r() < 0.5; const k = C.post.r; if (win && k === 3) { C.awards.push({ y: C.year, t: '한국시리즈 우승' }); C.pts += 10; const good = m && (isArm(C) ? !m.r && m.o >= 3 : m.h + m.hr >= 2); if (good) C.awards.push({ y: C.year, t: '한국시리즈 최우수 선수' }); C.Q.push({ k: 'champ', good: !!good }); C.post = null; perksNow(C); winter(C); return; }
  C.Q.push({ k: 'post', r: k, win }); if (!win) { C.post = null; winter(C); return; } C.post.r++; foePost(C); perksNow(C);
}
export function postSim(C) { const r = R(C); postDone(C, null, r() < 0.5 + (ovr(C) - 62) * 0.003); }

// ── 겨울: 나이를 먹고, 연봉이 정해지고, 여덟 시즌을 채우면 구단을 고를 수 있음 ──
const FA = 8 * STOPS;
function winter(C) {
  const r = R(C), arm = isArm(C), s = C.S[1], q = quality(s, arm, 1), full = arm ? s.o / (C.role === 'start' ? 420 : 170) : s.pa / 560, was = C.pay; for (const i of [0, 1]) add(C.T[i], C.S[i]);
  C.pay = Math.round(clamp(C.lvl || full > 0.2 ? C.pay * (1 + clamp(q * 0.9 + 0.12, -0.25, 1.3) * clamp(full, 0.15, 1)) + (q > 0.3 ? 2500 * full * q : 0) : C.pay, 3300, 300000) / 100) * 100; C.year++; C.age++; C.S = [lineOf(arm), lineOf(arm)]; C.stop = 0; C.tired = 8; C.form = 0; C.trust = clamp(C.trust, 40, 60); C.pts += 6; C.table = newTable(r, C.club); C.Q.push({ k: 'winter', was, pay: C.pay });
  if (C.age >= 34) { const L = arm ? ['vel', 'sta'] : ['spd', 'pow', 'glv'], d = 1 + Math.floor((C.age - 32) / 2); for (const k of L) C.A[k] = Math.max(30, C.A[k] - d); C.Q.push({ k: 'old', d }); }
  if (C.serv >= FA && !C.fa) { C.fa = true; const L = IDS.filter((x) => x !== C.club), o = []; while (o.length < 2) { const x = pick(L, r); if (!o.includes(x)) o.push(x); } const base = Math.max(C.pay, 8000) * (1.6 + q); C.Q.push({ k: 'fa', o: [{ id: C.club, pay: Math.round(base / 1000) * 1000 }, ...o.map((id, i) => ({ id, pay: Math.round((base * (1.15 + i * 0.2 + r() * 0.15)) / 1000) * 1000 }))] }); }
  if (C.age >= 41) return retire(C); plan(C);
}
export const canRetire = (C) => C.year > 8 && !C.stop && !C.post;
export function sign(C, o) { const was = C.club; C.pay = o.pay; if (o.id !== was) { C.club = o.id; C.table = newTable(R(C), o.id); C.trust = 50; plan(C); } }
export function retire(C) { const n = C.awards.length, t = C.T[1], great = isArm(C) ? t.k >= 1200 || t.w >= 110 || t.sv >= 200 : t.h >= 1700 || t.hr >= 250; C.done = true; C.Q.push({ k: 'bye', num: great || C.awards.filter((a) => a.t === '최우수 선수').length >= 2 }); return n; }

// ── 알림: 화면에 차례로 보여 줄 글. { h 제목, p 글, L 고를 것 [글, 하는 일] } ──
export const won = (v) => (v >= 10000 ? `${Math.floor(v / 10000)}억${v % 10000 ? ` ${(v % 10000).toLocaleString()}만` : ''} 원` : `${v.toLocaleString()}만 원`);
const sumLine = (m, arm) => (arm ? `${innOf(m.o)}이닝 ${m.r}점, 삼진 ${m.k}개, 볼넷 ${m.bb}개` : `${m.ab}타수 ${m.h}안타${m.hr ? `, 홈런 ${m.hr}개` : ''}${m.rbi ? `, 타점 ${m.rbi}개` : ''}${m.bb ? `, 볼넷 ${m.bb}개` : ''}${m.sb ? `, 도루 ${m.sb}개` : ''}`);
export function card(C) {
  const q = C.Q[0], arm = isArm(C), club = CLUBS[C.club], N = C.name; if (!q) return null; const ok = (t = '확인') => [[t, () => {}]];
  if (q.k === 'hello') return { h: '신인 선수가 되었어요', p: `<b>${club.name}</b>에 뽑혔어요. 처음에는 젊은 선수들이 뛰는 <b>퓨처스리그</b>에서 시작해요. 감독의 믿음을 얻으면 1군으로 올라가요. 보름마다 한 경기를 직접 뛰고, 받은 훈련 점수로 능력을 키워요.`, L: ok('시작하기') };
  if (q.k === 'week') { const d = q.d, m = d.m; return { tag: `${d.when} · ${LEAGUE[d.lvl]}`, h: m ? (d.goal ? '목표를 이뤘어요!' : '목표는 다음 기회에') : '열두 경기가 지나갔어요', p: `${m ? `${CLUBS[d.foe].short}전: <b>${sumLine(m, arm)}</b><br>` : ''}${m ? '나머지 경기' : '이번 보름'}: ${arm ? `${d.rest.g}경기 ${innOf(d.rest.o)}이닝 ${d.rest.r}점, 삼진 ${d.rest.k}개` : `${d.rest.g}경기 ${d.rest.ab}타수 ${d.rest.h}안타, 홈런 ${d.rest.hr}개`}`, chips: [['훈련 점수', '+' + d.pts], ['감독의 믿음', (d.trust >= 0 ? '+' : '−') + Math.abs(d.trust)]], good: d.goal, L: ok() }; }
  if (q.k === 'up') return { tag: '전화가 왔어요', h: q.first ? '1군으로 올라가요!' : '다시 1군이에요!', p: q.sep ? '9월부터는 1군에 등록할 수 있는 선수가 다섯 명 늘어요. 감독이 <b>' + N + '</b> 선수를 불렀어요. 1군 투수의 공은 더 빨라요.' : `감독이 말했어요. “준비됐지? 짐 싸서 올라와.” 1군은 공도 빠르고 수비도 좋아요. 그래도 여기까지 온 까닭이 있어요.`, good: true, L: ok('올라가기') };
  if (q.k === 'down') return { tag: '감독의 결정', h: '퓨처스리그로 내려가요', p: '감독이 말했어요. “경기에 자주 나가면서 감을 찾고 와.” 1군과 퓨처스리그를 오가는 선수는 많아요. 다시 믿음을 얻으면 올라갈 수 있어요.', L: ok() };
  if (q.k === 'role') return { tag: '투수 코치', h: `${jo(ROLE_KO[q.role], '이/가')} 되었어요`, p: q.role === 'start' ? '선발 투수는 경기를 시작해서 다섯 회 넘게 던져요. 며칠을 쉬고 나오는 대신 오래 버텨야 해요.' : '마무리 투수는 이기고 있는 경기의 마지막 회를 맡아요. 세 점 안쪽으로 앞선 경기를 지키면 <b>세이브</b>가 올라가요.', good: true, L: ok() };
  if (q.k === 'hurt') return { tag: '트레이너', h: '허벅지가 뭉쳤어요', p: '몸이 많이 지친 채로 뛰어서 근육이 놀랐어요. 며칠 쉬면서 몸을 풀었어요. 몸이 무거우면 <b>푹 쉬기</b>를 골라요.', L: ok() };
  if (q.k === 'star') return { tag: '7월', h: '올스타로 뽑혔어요!', p: '시즌 중간에 열리는 올스타전은 팬들이 좋아하는 선수들이 모이는 경기예요. 훈련 점수 6점을 받았어요.', good: true, L: ok() };
  if (q.k === 'perk') { const p = PERK[q.p]; return { tag: '새 특기', h: p.t, p: `${p.s}. ${jo(p.need, '을/를')} 채워서 얻었어요. 특기는 두 개까지 골라 쓸 수 있어요.`, good: true, L: ok() }; }
  if (q.k === 'story') { const s = STORY.find((x) => x.id === q.id), p = typeof s.p === 'function' ? s.p(C, club) : s.p; return { tag: s.tag, h: s.h, p, L: s.L.map((x) => [x.t, () => { x.do(C); C.Q.splice(1, 0, { k: 'said', id: s.id, i: s.L.indexOf(x) }); }, x.s]) }; }
  if (q.k === 'said') { const s = STORY.find((x) => x.id === q.id), x = s.L[q.i]; return { tag: s.tag, h: x.h, p: x.p, L: ok() }; }
  if (q.k === 'season') { const d = q.d, s = d.S[1], z = d.S[0]; return { tag: `${C.hist.at(-1)?.y || C.year}년차 시즌 끝`, h: `${club.short}, ${d.rank}위`, p: [[s, '1군'], [z, '퓨처스리그']].filter(([x]) => (arm ? x.o : x.pa)).map(([x, t]) => `${t} ${shortLine(x, arm)}`).join('<br>'), chips: d.W.map((w) => ['수상', w]), good: d.W.length > 0, L: ok() }; }
  if (q.k === 'post') return { tag: POST[q.r], h: q.win ? '이겼어요! 다음 단계로 가요' : '여기서 가을야구가 끝났어요', p: q.win ? `${jo(POST[q.r + 1], '이/가')} 기다려요. 위로 갈수록 더 강한 팀을 만나요.` : '정규시즌 5위 안에 들어야 나올 수 있는 무대예요. 내년에 다시 도전해요.', good: q.win, L: ok() };
  if (q.k === 'champ') return { tag: '한국시리즈', h: '우승했어요!', p: `마운드 위로 모두가 달려 나와요. <b>${club.name}</b>의 이름이 역사에 남았어요.${q.good ? ' 최우수 선수로도 뽑혔어요!' : ''}`, good: true, L: ok() };
  if (q.k === 'winter') return { tag: '겨울', h: `${C.year}년차를 준비해요`, p: `연봉이 <b>${won(q.pay)}</b>${q.pay > q.was ? '으로 올랐어요' : q.pay < q.was ? '으로 내렸어요' : '으로 정해졌어요'}. 이제 ${C.age}살이에요. 훈련 점수 6점을 받고 봄 훈련을 시작해요.`, L: ok() };
  if (q.k === 'old') return { tag: '트레이너', h: '몸이 예전 같지 않아요', p: `나이가 들면 힘과 발은 조금씩 줄어요. 대신 경험이 쌓여요. ${arm ? '구속과 체력이' : '발과 힘과 수비가'} ${q.d}씩 내려갔어요.`, L: ok() };
  if (q.k === 'fa') return { tag: '자유계약선수(FA)', h: '구단을 고를 수 있어요', p: '1군에서 여덟 시즌을 채운 선수는 어느 구단과도 계약할 수 있어요. 이것을 <b>FA</b>라고 해요. 어디에서 뛸까요?', L: q.o.map((o) => [`${CLUBS[o.id].name}`, () => sign(C, o), `1년에 ${won(o.pay)}${o.id === C.club ? ', 지금 구단' : ''}`]) };
  if (q.k === 'bye') { const t = C.T[1]; return { tag: '은퇴식', h: `고마워요, ${N} 선수`, p: `${C.year - 1}번의 시즌을 뛰었어요. ${arm ? `1군 ${t.g}경기, ${t.w}승 ${t.sv}세이브, 삼진 ${t.k}개` : `1군 ${t.g}경기, 안타 ${t.h}개, 홈런 ${t.hr}개`}를 남겼어요.${q.num ? ` 구단은 등번호 <b>${C.num}번</b>을 영구결번으로 정했어요. 앞으로 아무도 이 번호를 달지 않아요.` : ''}`, good: true, L: ok() }; }
  return { h: '', p: '', L: ok() };
}
export function answer(C, i) { const c = card(C); if (!c) return; c.L[i]?.[1](); C.Q.shift(); }
