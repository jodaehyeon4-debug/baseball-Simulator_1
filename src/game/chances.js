// 내 경기에서 내 차례가 되는 장면들: 도루하는 주자 태그하기, 견제구 받기, 번트 막기, 포수가 할 일.
// 지금 경기의 주자와 아웃 수를 그대로 쓰고, 옳게 고르면 잡을 수 있는 것만 고른다. 알맞은 것이 없으면 null.
// 오래 걸릴 수 있어서 모두 조금씩 나누어 하는 제너레이터로 짬(M: Match)
import { BASE_KO } from '../sim/base.js';
import { dealWithG, newPlay, ghostG, runG, trialG, margin, isOut, outsOf, shuffle } from './deal.js';
import { jo } from './why.js';

const pick = (L, r) => L[Math.floor(r() * L.length)];
const NOT_FORCED = '꼭 뛰어야 하는 주자가 아니라서 베이스를 밟는 것만으로는 안 되고, <b>공을 쥔 글러브로 몸에 태그</b>해야 아웃이에요.';
// 고르는 데 시간을 다 써도 되도록, 공이 주자보다 얼마나 먼저 와야 하는지(초). 난이도 순서
const EARLY = [[0.55, 1.2], [0.42, 0.95], [0.34, 0.75]];

// 2루수·유격수는 2루에서, 3루수는 3루에서 포수의 공을 받아 태그함. k: 뛰는 주자가 있던 베이스
export function* tagSteal(M, k) {
  const r = M.r, p = M.pos, to = k + 1, id = 'R' + k, G = EARLY[M.level], b = BASE_KO[to], s = M.sit({ user: { F: p }, tag: M.name, wait: 0.7, choiceQ: `${b}에서 공을 받았어요. 어떻게 할까요?`, goal: `${M.now()}. 주자가 뛰면 ${jo(b, '으로/로')} 달려가요`, show_: 'steal' });
  s.tell = (P) => (isOut(P, id) ? { title: '도루를 막았어요!', v: 2.4 } : P.chose === 'step' ? { title: '밟기만 해서는 아웃이 아니에요', why: `도루하는 주자는 ${NOT_FORCED}` } : !P.log.some((e) => e.k === 'catch' && e.by === p) ? { title: `${jo(b, '이/가')} 비어 있었어요`, why: `주자가 뛰면 <b>바로 ${jo(b, '으로/로')}</b> 달려가야 포수가 던진 공을 받을 수 있어요.` } : { title: '주자가 먼저 들어갔어요', why: `공을 받자마자 <b>글러브를 베이스 앞에</b> 대야 미끄러져 들어오는 주자를 잡을 수 있어요.` });
  for (let i = 0; i < 12; i++) { s.o = { choice: true, lead: { [k]: k === 1 ? 3.0 : 4.8 }, speed: { [id]: 7.0 + r() * 1.1 } }; s.pitch = { type: pick(['four', 'four', 'slider'], r), to: [0.05 + r() * 0.2, 0.6 + r() * 0.35], steal: [k], jump: 0.24 + r() * 0.2, cover2: p }; yield; const P = yield* ghostG(s), m = margin(P, id, to); if (m > G[0] && m < G[1] && isOut(P, id)) return s; } return null;
}
// 1루수: 투수가 던진 견제구를 받아 돌아오는 주자를 태그함
export function* takePick(M) {
  const r = M.r, s = M.sit({ user: { F: 3 }, tag: M.name, wait: 0.8 + r() * 1.5, choiceQ: '견제구를 받았어요. 어떻게 할까요?', goal: `${M.now()}. 투수가 1루로 공을 던질 수 있어요`, start: (P) => P.pickoff(1) });
  s.tell = (P) => (isOut(P, 'R1') ? { title: '견제구를 받아 태그 아웃!', v: 2.4 } : P.chose === 'step' ? { title: '밟기만 해서는 아웃이 아니에요', why: `1루로 돌아오는 주자는 ${NOT_FORCED}` } : { title: '주자가 먼저 돌아왔어요', why: '견제구를 받으면 <b>망설이지 말고 바로</b> 글러브를 내려야 해요.' });
  for (let i = 0; i < 12; i++) { s.o = { choice: true, lead: { 1: 4.0 + r() * 1.6 }, wake: 0.26 + r() * 0.16 }; yield; const P = newPlay({ ...s, user: undefined }, { tape: false }); for (let j = 0; j < 40; j++) P.step(1 / 60); P.pickoff(1); yield* runG(P); const m = margin(P, 'R1', 1); if (m > EARLY[M.level][0] - 0.06 && m < 1.0 && isOut(P, 'R1')) return s; } return null;
}
// 번트 막기: 1루수, 3루수, 포수가 앞으로 달려 나와 잡음
export function* bunting(M) {
  const p = M.pos, b = M.st.bases, s = M.sit({ user: { F: p }, tag: M.name, clip: 'Swing_A', swing: 'Bunt', o: { by: p }, goal: `${M.now()}. 번트가 나올 수 있어요. 앞으로 달려 나와요` }), lead = b[1] ? 'R2' : 'R1', to = b[1] ? 3 : 2;
  s.hit = yield* dealWithG({ ...s, pitch: null }, { to: [p], kind: 'bunt', spray: { 2: [25, 65], 3: [4, 24], 5: [66, 86] }[p], slack: [-0.3, 3], tries: 14, ok: function* (t) { const P = yield* ghostG(t); return outsOf(P) > 0 && P.log.find((e) => e.k === 'catch')?.by === p; } }, M.r); if (!s.hit) return null;
  s.tell = (P) => (isOut(P, lead) ? { title: '번트를 막아 냈어요!', v: 2.6 } : outsOf(P) ? { sub: `타자는 잡고 앞 주자는 ${BASE_KO[to]}까지 갔어요. 상대가 바라던 희생번트예요` } : null); return s;
}

// ── 포수 ──
function* stealing(M) {
  const r = M.r, s = M.sit({ user: { F: 2, mask: true }, tag: '포수', wait: 0.6, goal: `${M.now()}. 주자가 뛰면 공을 받자마자 2루로 던져요` }), V = [[7.2, 7.6], [7.5, 7.85], [7.7, 8.1]][M.level];
  s.o = { lead: { 1: 3.0 }, speed: { R1: V[0] + r() * (V[1] - V[0]) } }; s.pitch = { type: 'four', to: [(r() - 0.4) * 0.4, 0.62 + r() * 0.4], steal: [1], jump: 0.42 }; yield;
  s.tell = (P) => { const got = P.log.find((x) => ['mitt', 'block', 'passed'].includes(x.k)); return isOut(P, 'R1') ? { title: '도루를 막았어요!', v: 2.8 } : got?.k === 'passed' ? { title: '공을 빠뜨려서 도루를 내줬어요', why: '마음이 급하면 공을 놓치기 쉬워요. <b>먼저 공을 잡고,</b> 그다음에 던져요.' } : P.log.some((x) => x.k === 'throw' && x.by === 2) ? { title: '주자가 더 빨랐어요', why: '공을 받으면 <b>바로 2루를 골라</b> 던져야 뛰는 주자를 잡을 수 있어요.' } : { title: '2루로 던지지 못했어요', why: '도루는 포수가 던지지 않으면 <b>그냥 성공</b>해요. 주자가 뛰면 2루를 골라요.' }; }; return s;
}
// 홈으로 달려오는 주자를 태그함. id: 'R2'(안타에 홈까지), 'R3'(뜬공이 잡힌 뒤 홈으로)
function* homeTag(M, id) {
  const r = M.r, fly = id === 'R3', s = M.sit({ user: { F: 2 }, tag: '포수', choiceQ: '홈에서 공을 받았어요. 어떻게 할까요?', goal: `${M.now()}. ${fly ? '뜬공이 잡히면 3루 주자가 홈으로 뛸 수 있어요' : '안타가 나오면 2루 주자가 홈까지 올 수 있어요'}`, o: { choice: true, prefer: { [id]: 3 }, ...(fly ? { brave: { R3: true } } : { send: { R2: 4 } }), speed: { [id]: fly ? 7.4 : 7.2 } } }), G = EARLY[M.level];
  s.hit = yield* dealWithG(s, { to: shuffle([7, 8, 9], r), kind: fly ? pick(['fly', 'shallow'], r) : 'single', slack: fly ? [0, 3] : [-0.4, 9], tries: 9, ok: function* (t) { const P = yield* trialG({ ...t, user: undefined }), m = margin(P, id, 4); return isOut(P, id) && m > G[0] && m < 1.6; } }, r); if (!s.hit) return null;
  s.tell = (P) => { const o = isOut(P, id), n = fly ? '3루 주자' : '2루 주자'; return o ? { title: '홈에서 태그 아웃! 점수를 막았어요', v: 3.2 } : P.chose === 'step' ? { title: '홈을 밟기만 해서는 아웃이 아니에요', why: `공은 먼저 왔지만 ${jo(n, '은/는')} ${NOT_FORCED}` } : outsOf(P) ? null : { title: '주자가 먼저 들어왔어요', why: '홈에서 공을 받으면 <b>바로 태그</b>해야 해요.' }; }; return s;
}
// 만루에서 땅볼: 홈을 밟고 1루로
function* homeForce(M) {
  const r = M.r, s = M.sit({ user: { F: 2 }, tag: '포수', choiceQ: '홈에서 공을 받았어요. 어떻게 할까요?', goal: `${M.now()}. 만루에서는 홈을 밟고 공만 받아도 아웃이에요`, o: { choice: true, prefer: { R3: 2 } } });
  s.hit = yield* dealWithG(s, { to: shuffle([1, 3, 5], r), kind: 'ground', tries: 9, ok: function* (t) { const P = yield* trialG({ ...t, user: undefined }), q = P.races.find((e) => e.who === 'R3' && e.out && e.base === 4); return q && q.footT - q.ballT > EARLY[M.level][0] && (M.st.outs === 2 || outsOf(P) >= 2); } }, r); if (!s.hit) return null;
  s.tell = (P) => (outsOf(P) >= 2 ? { title: '홈 아웃, 1루 아웃!', v: 3.6 } : isOut(P, 'R3') ? { title: '홈을 밟아서 점수를 막았어요', v: 2.4, why: P.chose === 'tag' ? '만루에서는 3루 주자가 밀려서 와요. <b>홈을 밟기만 해도 아웃</b>이라서 태그하지 않아도 돼요. 남는 시간에 1루로 던지면 두 명을 잡을 수 있어요.' : '' } : { title: '3루 주자가 들어왔어요', why: '만루에서는 <b>홈을 밟고 공을 받기만 해도</b> 3루 주자가 아웃이에요. 서둘러 골라요.' }); return s;
}
// 빗맞아서 홈 바로 앞에 떨어진 공: 주워서 1루로
function* topped(M) {
  const r = M.r, s = M.sit({ user: { F: 2 }, tag: '포수', o: { by: 2 }, goal: `${M.now()}. 공이 홈 앞에 떨어지면 뛰어나가 주워요` });
  s.hit = yield* dealWithG({ ...s, pitch: null }, { to: [2], kind: 'bunt', speed: [6, 8.6], spray: [18, 72], slack: [-0.3, 3], tries: 12, ok: function* (t) { const P = yield* ghostG(t); return outsOf(P) > 0 && P.log.find((e) => e.k === 'catch')?.by === 2; } }, r); if (!s.hit) return null;
  s.tell = (P) => (outsOf(P) ? null : { title: '타자가 1루에서 살았어요', why: '홈 앞에 떨어진 공은 포수가 가장 가까워요. <b>마스크를 쓴 채 바로 뛰어나가</b> 주워서 1루로 던져요.' }); return s;
}
function* foulPop(M) {
  const r = M.r, s = M.sit({ user: { F: 2 }, tag: '포수', goal: `${M.now()}. 공이 뜨면 떨어질 곳으로 달려가요`, o: { by: 2 } }); for (let i = 0; i < 30; i++) { const sd = r() < 0.5 ? 1 : -1; s.hit = { speed: 24 + r() * 5, angle: 76 + r() * 7, spray: 45 + sd * (75 + r() * 70), rpm: 2400 }; yield; const P = yield* trialG({ ...s, user: undefined }); if (P.log.some((e) => e.k === 'catch' && e.by === 2 && e.air) && P.fair === 'foul') { s.tell = (Q) => { const c = Q.log.find((e) => e.k === 'catch' && e.air); return c?.by === 2 ? { title: '파울 뜬공을 잡아서 아웃!', v: 2 } : c ? { title: '동료가 파울 뜬공을 잡았어요' } : { title: '공이 떨어져서 파울이 되었어요', why: '파울 지역으로 뜬 공도 <b>땅에 닿기 전에 잡으면</b> 타자는 아웃이에요. 끝까지 따라가요.' }; }; return s; } } return null;
}
// 헛스윙 세 번째 스트라이크가 땅에 튀는 공
function* dropped(M) {
  const r = M.r, s = M.sit({ user: { F: 2, mask: true }, tag: '포수', wait: 0.6, goal: '투 스트라이크예요. 땅에 튀는 공을 막을 준비를 해요', o: { speed: { B: 7.3 } } }); s.state = { ...s.state, balls: pick([0, 1, 2], r), strikes: 2 }; s.pitch = { type: 'fork', to: [(r() - 0.5) * 0.2, 0.0], swing: { clip: s.clip, miss: true } }; yield;
  s.tell = (P) => (isOut(P, 'B') ? { title: P.d3 ? '떨어뜨린 공을 주워서 아웃!' : '삼진 아웃!', v: 2 } : { title: '타자가 1루에서 살았어요', why: '세 번째 스트라이크를 포수가 바로 잡지 못하면 <b>타자가 1루로 뛸 수 있어요.</b> 막은 공을 얼른 주워 1루로 던져요.' }); return s;
}
// 포수에게 생길 일을 지금 주자에 맞게 고름
export function* catching(M) {
  const b = M.st.bases, o = M.st.outs, r = M.r, L = [[foulPop, 0.45], [topped, 0.8]]; if (b[0] && b[1] && b[2]) L.push([homeForce, 2.2]); else if (b[1]) L.push([(m) => homeTag(m, 'R2'), 1.8]); if (b[2] && o < 2) L.push([(m) => homeTag(m, 'R3'), 1.8]); if (o < 2 && (b[0] || b[1]) && !b[2]) L.push([bunting, 0.9]); if (!b[0] || o === 2) L.push([dropped, 0.5]);
  while (L.length) { let w = r() * L.reduce((s, x) => s + x[1], 0), i = 0; while (i < L.length - 1 && (w -= L[i][1]) > 0) i++; const s = yield* L[i][0](M); if (s) return s; L.splice(i, 1); } return null;
}
// 타자가 치기 전에 생기는 일: 도루와 견제. 자리마다 다름
export function* before(M) {
  const b = M.st.bases, r = M.r, p = M.pos, one = b[0] && !b[1]; if (p === 2 && one && r() < 0.42) return yield* stealing(M); if ((p === 4 || p === 6) && one && r() < 0.34) return yield* tagSteal(M, 1); if (p === 5 && b[1] && !b[2] && r() < 0.26) return yield* tagSteal(M, 2); if (p === 3 && one && r() < 0.34) return yield* takePick(M); return null;
}

