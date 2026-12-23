// 왜 그렇게 되었는지 아이가 읽을 말로 풀어 준다. 플레이에서 실제로 일어난 일(기록)만 근거로 쓴다.
import { NAME, BASE_KO } from '../sim/base.js';

const last = (w) => { const c = w.charCodeAt(w.length - 1); return c >= 0xac00 && c <= 0xd7a3 ? (c - 0xac00) % 28 : /[013678lmnr]$/i.test(w) ? 1 : 0; };
// 조사 붙이기: jo('주자', '이/가'), jo('홈', '으로/로')
export const jo = (w, p) => { const [a, b] = p.split('/'), f = last(w); return w + (p === '으로/로' ? (f && f !== 8 ? a : b) : f ? a : b); };
export const who = (id) => (id === 'B' ? '타자 주자' : NAME[id]);
const gap = (r) => Math.abs(r.footT - r.ballT).toFixed(2);

export function outWhy(P, e) {
  const n = who(e.who), b = BASE_KO[e.base], r = P.races.find((x) => x.who === e.who && x.out);
  if (e.how === 'fly') return `뜬공을 땅에 닿기 전에 잡아서 <b>타자가 바로 아웃</b>이에요.`;
  if (e.how === 'infield_fly') return `인필드 플라이가 선언되어 공을 잡든 놓치든 <b>타자는 이미 아웃</b>이에요.`;
  if (e.how === 'strikeout') return `스트라이크가 세 개가 되어 <b>삼진 아웃</b>이에요.`;
  if (e.how === 'batter_before_first') return `타자 주자의 발보다 공이 ${r ? gap(r) + '초 ' : ''}먼저 1루에 왔어요. 타자는 1루로 반드시 가야 하니까 <b>1루를 밟고 공만 받으면</b> 아웃이에요.`;
  if (e.how === 'force') return `${jo(n, '은/는')} 뒤에서 오는 주자에게 자리를 내주려고 <b>반드시 ${jo(b, '으로/로')} 가야</b> 했어요. 그래서 몸에 태그하지 않고 ${jo(b, '을/를')} 밟기만 해도 아웃이에요.`;
  if (e.how === 'retouch') return `뜬공이 잡히면 주자는 원래 있던 ${jo(b || '베이스', '으로/로')} 돌아가야 해요. ${jo(n, '이/가')} 돌아오기 전에 공이 먼저 도착해서 <b>아웃</b>이에요.`;
  if (e.how === 'tag' && e.who === 'B' && e.base > 1) return `타자 주자는 1루까지만 꼭 가면 돼요. ${b}부터는 스스로 더 뛴 것이라서 베이스를 밟는 것으로는 안 되고, <b>공을 쥔 글러브로 몸에 태그해야</b> 아웃이에요.`;
  if (e.how === 'tag') return `${jo(n, '은/는')} 꼭 뛰어야 하는 주자가 아니었어요. 이럴 때는 베이스를 밟는 것으로는 안 되고, <b>공을 쥔 글러브로 몸에 태그해야</b> 아웃이에요.`;
  if (e.how === 'hit_by_ball') return `${jo(n, '이/가')} 수비수보다 먼저 타구에 맞았어요. 주자가 타구에 맞으면 <b>그 주자는 아웃</b>이에요.`;
  return '';
}
export function safeWhy(P, who_, base) {
  const r = P.races.find((x) => x.who === who_ && x.base === base && !x.out); if (!r) return ''; const n = who(who_), b = BASE_KO[base];
  if (r.ballT && r.ballT > r.footT) return `${n}의 발이 ${r.tag ? '태그' : '공'}보다 ${gap(r)}초 먼저 ${b}에 닿아서 세이프예요.`; if (r.ballT && !r.forced) return `공은 먼저 왔지만 ${jo(n, '은/는')} 태그해야 아웃이 되는 주자예요. 베이스만 밟아서는 아웃이 아니에요.`; return `${jo(n, '이/가')} 공보다 먼저 ${b}에 들어가서 세이프예요.`;
}
export const outsWhy = (P) => P.log.filter((e) => e.k === 'out').map((e) => outWhy(P, e)).filter(Boolean);
