// 응원가 짓기: 선수의 이름, 등번호, 구단, 잘하는 것을 넣어 노랫말을 쓰고, 씨앗 하나로 가락과 장단을 정한다.
// 같은 선수는 늘 같은 노래가 나온다. 실제 구단의 응원가는 쓰지 않고, 가락은 모두 여기서 새로 짓는다. 소리는 choir.js가 만든다.
import { rng, stir } from '../sim/base.js';

const pick = (L, r) => L[Math.floor(r() * L.length)], clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const seedOf = (s) => [...String(s)].reduce((h, c) => stir(h * 31 + c.codePointAt(0)), 7) >>> 0;

// ── 한글을 소리 내는 대로 ──
const D1 = ['영', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'];
export const numKo = (n) => { n = Math.max(0, Math.floor(+n || 0)) % 100; const t = Math.floor(n / 10), o = n % 10; return !t ? D1[o] : `${t > 1 ? D1[t] : ''}십${o ? D1[o] : ''}`; };
const ABC = { A: '에이', B: '비', C: '씨', D: '디', E: '이', F: '에프', G: '지', H: '에이치', I: '아이', J: '제이', K: '케이', L: '엘', M: '엠', N: '엔', O: '오', P: '피', Q: '큐', R: '알', S: '에스', T: '티', U: '유', V: '브이', W: '더블유', X: '엑스', Y: '와이', Z: '지' }, SAID = { KIA: '기아' };
// 구단이나 이름을 한글 소리로. 한글이 아닌 글자는 글자 이름으로 읽음
export const readKo = (s) => SAID[s] || [...String(s).toUpperCase()].map((c) => (/[가-힣]/.test(c) ? c : ABC[c] || (/\d/.test(c) ? D1[+c] : ''))).join('');
// 받침 있는 성은 부르기 좋게 그대로 두고, 이름이 없으면 등번호로 부름
export const callOf = (name, num) => { const s = readKo(name).slice(0, 5); return s || `${numKo(num)}번`.replace(/^영번$/, '영번'); };

// ── 노랫말 ── [화면에 보이는 말, 소리 나는 대로]. 한 토막은 네 박
const W = (t, s = t) => [t, s.replace(/ /g, '')];
const SAY = {
  power: { a: [[W('담장 너머로'), W('날려 버려라')], [W('저 하늘 높이'), W('쏘아 올려라')], [W('힘껏 휘둘러'), W('멀리 날려라')], [W('구름 위까지'), W('띄워 보내라')]], b: [[W('오늘도 한 방', '오늘도한방'), W('부탁해')], [W('우리의 거포'), W('나가신다')], [W('승리를 향해'), W('넘겨라')]], cry: W('홈런') },
  speed: { a: [[W('바람을 갈라'), W('달려 나가라')], [W('그라운드를'), W('뒤흔들어라', '뒤흔드러라')], [W('번개보다도'), W('빠르게 뛰어', '빠르게뛰어')], [W('막을 수 없어', '마글쑤업써'), W('질주하여라')]], b: [[W('베이스마다'), W('훔쳐라')], [W('홈까지 단숨에', '홈까지단수메'), W('달려라')], [W('누구보다 더'), W('빠르게')]], cry: W('안타') },
  hit: { a: [[W('시원하게 쳐', '시원하게쳐'), W('갈라 버려라')], [W('방망이를 들어', '방망이를드러'), W('때려 내어라')], [W('어디로든지'), W('날카롭게 쳐')], [W('빈 곳을 찾아', '빈고슬차자'), W('뚫어 버려라', '뚜러버려라')]], b: [[W('안타 하나만'), W('쳐 다오', '쳐다오')], [W('우리의 희망', '우리에히망'), W('나가신다')], [W('승리를 향해'), W('날려라')]], cry: W('안타') },
  arm: { a: [[W('미트 한가운데'), W('꽂아 넣어라', '꼬자너어라')], [W('아무도 못 쳐', '아무도못쳐'), W('힘차게 던져')], [W('방망이를 다', '방망이를다'), W('돌려세워라')], [W('마운드 위의', '마운드위에'), W('주인공이다')]], b: [[W('삼진 하나 더', '삼진하나더'), W('잡아라', '자바라')], [W('승리를 향해'), W('던져라')], [W('끝까지 우리', '끄까지우리'), W('함께해')]], cry: W('삼진') },
};
export const KINDS = Object.keys(SAY);
// 첫 소절: 노래마다 다르게 엶. n 이름, c 구단(없을 수도 있음), num 등번호. 셋째 칸(o 함성, n 등번호)은 셋째 소절에서 되풀이하지 않을 것
const OPEN = [
  (n) => [n, n], (n) => [n, W('힘을 내라', '히믈내라')], (n) => [n, W('가자 가자')], (n) => [n, W('등장이다')], (n, c, num) => [num, n, 'n'], (n, c, num, oh) => [oh, n, 'o'],
  (n) => [W('모두 일어나라', '모두이러나라'), n], (n) => [W('다 같이 외쳐라', '다가치외쳐라'), n], (n) => [W('이름을 불러라', '이르믈불러라'), n], (n) => [W('들리는가 이 함성'), n], (n) => [W('심장이 뛴다'), n], (n) => [W('이 순간을 위해', '이순가늘위해'), n], (n) => [W('기다려 온 순간'), n],
  (n, c) => c && [W(`최강 ${c[0]}`, `최강${c[1]}`), n], (n, c) => c && [W(`승리의 ${c[0]}`, `승리에${c[1]}`), n],
], OPEN_BY = { power: [W('담장이 떨린다'), W('큰 거 한 방'), W('하늘을 봐라')], speed: [W('바람이 분다', '바라미분다'), W('흙먼지 날린다', '흥먼지날린다'), W('눈 깜짝할 사이', '눈깜짜칼싸이')], hit: [W('방망이가 운다'), W('치면 안타다'), W('찬스가 왔다', '찬스가왇따')], arm: [W('마운드에 섰다', '마운드에섣따'), W('불꽃을 던진다', '불꼬츨던진다'), W('숨죽여 봐라', '숨주겨봐라')] };
function opening(who, nm, club, num, oh, r) { const c = club && club.length < 5 ? [who.club, club] : null, L = [...OPEN.map((f) => f(nm, c, num, oh)).filter(Boolean), ...(OPEN_BY[who.kind] || OPEN_BY.hit).flatMap((w) => [[w, nm], [w, nm]])]; return pick(L, r); }
// 박자 나누기: 음절 수마다 네 박을 나누는 여러 가지 방법 [시작, 길이]
const BEAT = {
  1: [[[0, 2.6]]], 2: [[[0, 1], [1, 2]], [[0, 1.5], [1.5, 1.5]]], 3: [[[0, 1], [1, 1], [2, 1.5]], [[0, 0.5], [0.5, 1], [1.5, 2]], [[0, 1.5], [1.5, 0.5], [2, 1.5]]], 4: [[[0, 1], [1, 0.5], [1.5, 0.5], [2, 1.5]], [[0, 0.5], [0.5, 0.5], [1, 1], [2, 1.5]], [[0, 0.75], [0.75, 0.75], [1.5, 0.5], [2, 1.5]]],
  5: [[[0, 0.5], [0.5, 0.5], [1, 0.5], [1.5, 0.5], [2, 1.6]], [[0, 1], [1, 0.5], [1.5, 0.5], [2, 0.5], [2.5, 1.2]], [[0, 0.75], [0.75, 0.25], [1, 0.5], [1.5, 0.5], [2, 1.6]]], 6: [[[0, 0.5], [0.5, 0.5], [1, 0.5], [1.5, 0.5], [2, 0.5], [2.5, 1.2]]], 7: [[[0, 0.5], [0.5, 0.5], [1, 0.5], [1.5, 0.25], [1.75, 0.25], [2, 0.5], [2.5, 1.2]]],
};
const beatOf = (n, r) => { if (BEAT[n]) return pick(BEAT[n], r); const d = 3 / n; return Array.from({ length: n }, (_, i) => [i * d, i === n - 1 ? 3.6 - i * d : d]); };

// ── 가락 ──
const MAJ = [0, 2, 4, 5, 7, 9, 11], deg = (d) => MAJ[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7);
const CHORDS = [[0, 4, 5, 3, 0, 4, 3, 0], [0, 0, 3, 4, 0, 5, 4, 0], [5, 3, 0, 4, 5, 3, 4, 0], [0, 3, 4, 0, 5, 3, 4, 0], [0, 5, 3, 4, 0, 3, 4, 0]];
const RISE = [[0, 1, 2, 1, 2, 3, 2], [0, 0, 1, 2, 2, 1, 2], [2, 1, 0, 1, 2, 2, 1], [0, 2, 1, 2, 3, 2, 2], [2, 2, 1, 0, 1, 2, 1], [0, -1, 0, 1, 2, 1, 0]];
const near = (d, root) => { let b = d, e = 9; for (let k = d - 3; k <= d + 3; k++) if ([0, 2, 4].includes((((k - root) % 7) + 7) % 7) && Math.abs(k - d) < e) { e = Math.abs(k - d); b = k; } return b; };
export const MOODS = [['fun', '신나게'], ['bold', '힘차게'], ['grand', '웅장하게']];

// who: { name, num, club(짧은 구단 이름), kind: power·speed·hit·arm }, seed: 다시 만들 때마다 바뀌는 수, mood: 빠르기와 북 장단
export function compose(who, seed = 0, mood = null) {
  const name = callOf(who.name, who.num), club = readKo(who.club || ''), r = rng(seedOf(`${name}/${who.num}/${club}/${who.kind}`) + seed * 7919), S = SAY[who.kind] || SAY.hit; for (let i = 0; i < 4; i++) r(); mood ||= pick(MOODS, r)[0];
  const [a1, a2] = pick(S.a, r), [b1, b2] = pick(S.b, r), nm = [who.name && /[가-힣A-Za-z]/.test(who.name) ? who.name : name, name], num = W(`${+who.num || 0}번 타자`, `${numKo(who.num)}번타자`), no = who.kind === 'arm' ? W(`${+who.num || 0}번 투수`, `${numKo(who.num)}번투수`) : num, oh = pick([W('오오오오오'), W('워어어어어'), W('랄라 랄랄라', '랄라랄랄라')], r);
  const r0 = rng(seedOf(`open/${name}/${who.num}/${who.kind}`) + seed * 7919); for (let i = 0; i < 4; i++) r0(); const [o1, o2, dup] = opening(who, nm, club, no, oh, r0), third = r() < 0.55, L = [[o1, o2], [a1, a2], dup === 'o' || dup !== 'n' && third ? [no, nm] : [oh, nm], [b1, b2]];
  const bpm = { fun: 144, bold: 134, grand: 118 }[mood] + Math.floor(r() * 7) - 3, key = 57 + Math.floor(r() * 5), C = pick(CHORDS, r), M1 = pick(RISE, r), M2 = pick(RISE.filter((x) => x !== M1), r), sing = [], words = [], rhythm = {}; let d = 0;
  L.forEach((line, i) => line.forEach(([t, s], h) => {
    const bar = i * 2 + h, at = bar * 4, root = C[bar], syl = [...s], n = syl.length, B = (rhythm[`${n}/${i % 2 ? h : 0}`] ||= beatOf(n, r)), M = i % 2 ? M2 : M1, base = near((i === 2 ? 4 : i === 3 ? 2 : 1) + (h ? 1 : 0), root); words.push({ at, t, n });
    syl.forEach((c, j) => { let k = base + M[j % 7] - M[0]; if (j === n - 1 || Number.isInteger(B[j][0]) && B[j][0] % 2 === 0) k = near(k, root); if (Math.abs(k - d) > 4 && j) k = d + Math.sign(k - d) * 2; if (bar === 7 && j === n - 1) k = [0, 7].reduce((a, b) => (Math.abs(b - d) < Math.abs(a - d) ? b : a)); if (bar === 3 && j === n - 1) k = near(k, C[3]); d = clamp(k, -3, 8); sing.push({ at: at + B[j][0], len: B[j][1], midi: key + deg(d), s: c }); });
  }));
  // 뒤풀이: 이름을 외치고 박수
  const cry = S.cry, T0 = 32, shout = []; const yell = (at, [t, s], step) => { words.push({ at, t: t + '!', n: s.length }); [...s].forEach((c, j) => shout.push({ at: at + j * step, len: j === s.length - 1 ? 0.95 : step, s: c, k: j, n: s.length })); };
  const st = name.length > 3 ? 2 / name.length : 0.5; yell(T0, nm, st); yell(T0 + 4, nm, st); yell(T0 + 8, cry, 0.5); yell(T0 + 10, cry, 0.5); yell(T0 + 12, nm, st);
  // 북과 박수
  const hits = [], hit = (k, at, g = 1) => hits.push({ k, at, g }), big = mood === 'grand';
  for (let b = 0; b < 8; b++) { const t = b * 4; if (big) { hit('bass', t); hit('bass', t + 2, 0.8); hit('snare', t + 1, 0.5); hit('snare', t + 3, 0.6); hit('clap', t + 2, 0.7); if (b % 4 === 3) for (let i = 0; i < 4; i++) hit('tom', t + 3 + i * 0.25, 0.6 + i * 0.1); } else { hit('bass', t); hit('bass', t + 2); if (mood === 'fun') hit('bass', t + 2.5, 0.7); hit('snare', t + 1, 0.8); hit('snare', t + 3, 0.8); hit('clap', t + 1); hit('clap', t + 3); if (mood === 'bold') { hit('clap', t + 3.5, 0.8); hit('bass', t + 1.5, 0.6); } if (b % 4 === 3) { hit('tom', t + 3, 0.7); hit('tom', t + 3.5, 0.9); } } }
  hit('crash', 0, 0.8); hit('crash', 16, 0.6); hit('crash', T0, 0.8); const jjak = [2, 2.5, 3]; for (const b of [0, 4, 12]) { hit('bass', T0 + b); hit('bass', T0 + b + 1, 0.8); for (const j of jjak) { hit('clap', T0 + b + j, 1.2); hit('tom', T0 + b + j, 0.7); } } for (const b of [8, 10]) { hit('bass', T0 + b); hit('clap', T0 + b + 1, 1.1); hit('clap', T0 + b + 1.5, 1.1); hit('tom', T0 + b + 1, 0.8); }
  return { name, bpm, key, mood, beats: 48, sing, shout, words, hits, chords: C.map((c, i) => ({ at: i * 4, root: key + deg(c), notes: [0, 2, 4].map((x) => key + deg(c + x)) })), lyric: [...L.map((l) => l.map((x) => x[0]).join(' ')), `${nm[0]}! ${cry[0]}! ${cry[0]}! ${nm[0]}!`] };
}
// 메이저리그 구장의 오르간: 관중이 함께 노래하는 대신 짧은 오르간 가락과 박수가 나온다. 가락은 여기서 새로 지은 것
export function riff(seed = 0) {
  const r = rng(seedOf('organ') + seed * 7919); for (let i = 0; i < 4; i++) r(); const key = 60 + Math.floor(r() * 5), C = pick([[0, 3, 4, 0], [0, 5, 3, 4], [0, 4, 5, 3]], r), M = pick([[0, 2, 4, 7], [4, 2, 4, 7], [0, 4, 2, 7], [7, 4, 2, 4]], r), B = pick([[0, 0.5, 1, 1.5], [0, 0.75, 1, 1.5], [0, 0.5, 1.5, 2]], r), tune = [], hits = [];
  C.forEach((c, i) => { const t = i * 8; for (const q of [0, 4]) { M.forEach((m, j) => tune.push({ at: t + q + B[j], len: j === 3 ? 0.9 : 0.4, midi: key + deg(c + m + (q ? 1 : 0)) })); for (const m of [0, 2, 4]) tune.push({ at: t + q, len: 1.8, midi: key - 12 + deg(c + m), low: true }); } for (const b of [2.5, 3, 3.5, 6.5, 7, 7.5]) hits.push({ k: 'clap', at: t + b, g: 1 }); hits.push({ k: 'bass', at: t, g: 0.5 }, { k: 'bass', at: t + 4, g: 0.5 }); });
  return { name: '', bpm: 112 + Math.floor(r() * 16), key, mood: 'organ', beats: 32, sing: [], shout: [], words: [], hits, chords: [], tune, lyric: [] };
}
// 지금 부르는 토막(박 → 화면 글)
export const wordAt = (S, beat) => { const b = ((beat % S.beats) + S.beats) % S.beats; let w = S.words[0]; for (const x of S.words) if (x.at <= b + 0.05) w = x; return w; };
