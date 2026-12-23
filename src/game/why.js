// 왜 그렇게 되었는지 아이가 읽을 말로 풀어 준다. 플레이에서 실제로 일어난 일(기록)만 근거로 쓴다.
import { NAME, BASE_KO } from '../sim/base.js';

const last = (w) => { const c = w.charCodeAt(w.length - 1); return c >= 0xac00 && c <= 0xd7a3 ? (c - 0xac00) % 28 : /[013678lmnr]$/i.test(w) ? 1 : 0; };
// 조사 붙이기: jo('주자', '이/가'), jo('홈', '으로/로')
export const jo = (w, p) => { const [a, b] = p.split('/'), f = last(w); return w + (p === '으로/로' ? (f && f !== 8 ? a : b) : f ? a : b); };
export const who = (id) => (id === 'B' ? '타자 주자' : NAME[id]);
const gap = (r) => Math.abs(r.footT - r.ballT).toFixed(2);

// 타자를 살려 준 수비 실책: 떨어뜨린 공, 또는 내야수의 빗나간 송구. 실책으로 살아 나가면 안타로 적지 않음
export function errorOf(P) {
  const d = P.log.find((e) => e.k === 'drop'), w = P.o.wild?.did && P.o.wild.by < 7 ? P.o.wild : null;
  return !P.batted || P.runner('B')?.out || !d && !w ? null : d ? { by: d.by ?? P.primary, how: 'drop' } : { by: w.by, how: 'wild' };
}
// 어떤 아웃인지: 이름과 짧은 까닭
export function outKind(P, e) {
  const n = who(e.who), b = BASE_KO[e.base]; return e.how === 'tag' ? { t: '태그 아웃', s: `글러브로 ${n}의 몸을 태그했어요` } : e.how === 'force' ? { t: '포스 아웃', s: `${jo(n, '은/는')} 꼭 뛰어야 해서 ${jo(b, '을/를')} 밟으면 아웃` } : e.how === 'batter_before_first' ? { t: '포스 아웃', s: '타자보다 공이 먼저 1루에 왔어요' } : e.how === 'retouch' ? { t: '아웃', s: `뜬공이 잡혔는데 ${jo(n, '이/가')} 돌아오지 못했어요` } : e.how === 'fly' ? { t: '뜬공 아웃', s: '땅에 닿기 전에 잡았어요' } : e.how === 'hit_by_ball' ? { t: '아웃', s: `${jo(n, '이/가')} 타구에 맞았어요` } : { t: '아웃', s: n + ' 아웃' };
}
export function outWhy(P, e) {
  const n = who(e.who), b = BASE_KO[e.base], r = P.races.find((x) => x.who === e.who && x.out);
  if (e.how === 'fly') return `뜬공을 땅에 닿기 전에 잡아서 <b>타자가 바로 아웃</b>이에요.`;
  if (e.how === 'infield_fly') return `인필드 플라이가 선언되어 공을 잡든 놓치든 <b>타자는 이미 아웃</b>이에요.`;
  if (e.how === 'strikeout') return `스트라이크가 세 개가 되어 <b>삼진 아웃</b>이에요.`;
  if (e.how === 'batter_before_first') return `타자 주자의 발보다 공이 ${r ? gap(r) + '초 ' : ''}먼저 1루에 왔어요. 타자는 1루로 반드시 가야 하니까 <b>1루를 밟고 공만 받으면</b> 아웃이에요.`;
  if (e.how === 'force') return `${jo(n, '은/는')} 뒤에서 오는 주자에게 자리를 내주려고 <b>반드시 ${jo(b, '으로/로')} 가야</b> 했어요. 그래서 몸에 태그하지 않고 ${jo(b, '을/를')} 밟기만 해도 아웃이에요.`;
  if (e.how === 'retouch') return `뜬공이 잡히면 주자는 원래 있던 ${jo(b || '베이스', '으로/로')} 돌아가야 해요. ${jo(n, '이/가')} 돌아오기 전에 공이 먼저 도착해서 <b>아웃</b>이에요.`;
  if (e.how === 'tag' && e.forced) return `${jo(n, '은/는')} ${jo(b || BASE_KO[1], '으로/로')} 꼭 가야 하는 주자여서 베이스를 밟아도 아웃이지만, 닿기 전에 <b>공을 쥔 글러브로 몸을 태그해도</b> 아웃이에요.`;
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
