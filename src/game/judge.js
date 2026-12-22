// 채점: 내가 한 일과 결과를 같은 상황에서 컴퓨터가 둔 결과(모범)와 견줘 별을 준다.
import { ghost, outsOf } from './deal.js';
import { outWhy, safeWhy, jo } from './why.js';
import { BASE_KO, NAME } from '../sim/base.js';

const N = ['', '원', '투', '쓰리'];
// 타자만 잡고 앞 주자는 살려 보냈나
export const onlyB = (P) => P.retired.length === 1 && P.retired[0] === 'B' && P.R.some((r) => r.k);
export const outOf = (P, id) => P.retired.includes(id);
export const firstCatch = (P) => P.log.find((e) => e.k === 'catch')?.by;
// 수비: say = { dp, best, ok, wrong, slow, none, miss } 가운데 있는 것만 바꿔 씀
export function judgeField(P, g, { say = {}, want } = {}) {
  const s = g.sit, me = s.user.F, made = outsOf(P), runs = P.result?.runs || 0, G = (g.ghost ||= {})[s.key] || (g.ghost = { [s.key]: ghost(s) })[s.key], gm = outsOf(G), gr = G.result?.runs || 0, got = P.log.some((e) => e.k === 'catch' && e.by === me), pick = P.lastPick, outs = P.log.filter((e) => e.k === 'out'), mine = P.log.find((e) => e.k === 'throw' && e.by === me); const touch = (f) => (typeof f === 'function' ? f(P, { made, runs, pick, G }) : f);
  let k, stars; const turn = pick && pick.m === null && mine && outs.find((e) => e.t > mine.t && e.base && e.base !== pick.k); // 잡을 주자가 없는 베이스로 던졌는데 동료가 다른 베이스로 다시 던져 잡음
  if (turn && made < 2) { k = 'detour'; stars = 2; } else if (made >= Math.max(1, gm) && runs <= gr) { k = made >= 2 ? 'dp' : 'best'; stars = 3; } else if (made > 0) { k = 'ok'; stars = runs > gr ? 1 : 2; } else if (!got && P.primary === me) { k = 'miss'; stars = 0; } else if (pick && pick.m !== null && pick.m > -0.1) { k = 'late'; stars = 1; } else if (pick && pick.m === null) { k = 'wrong'; stars = 0; } else { k = pick ? 'late' : 'none'; stars = 0; }
  const race = [...P.races].reverse().find((r) => r.ballT && r.footT), ex = outs.map((e) => outWhy(P, e)), title = { dp: made >= 3 ? '트리플 플레이!' : '한 번에 두 명을 잡았어요', best: '제대로 잡았어요', ok: '아웃은 잡았어요', late: '한 발 늦었어요', wrong: '그 베이스에는 잡을 주자가 없었어요', detour: '돌아서 잡았어요', none: '던질 곳을 고르지 못했어요', miss: '공을 놓쳤어요' }[k];
  const base = pick ? BASE_KO[pick.k] : ''; let why = ex[ex.length - 1] || ''; if (made >= 2 && ex.length >= 2) why = ex[0] + ' ' + ex[1].replace(/^타자 주자의/, '이어서 타자 주자의'); if (k === 'late') { const r = P.races.find((x) => !x.out && x.base === pick?.k); why = r ? safeWhy(P, r.who, r.base) : `${jo(base, '으로/로')} 던졌지만 주자가 먼저 들어갔어요.`; } if (k === 'detour') why = `${jo(base, '으로/로')} 던졌지만 그쪽으로 달려오는 주자가 없었어요. 동료가 ${jo(BASE_KO[turn.base], '으로/로')} 다시 던져서 겨우 잡았어요. <b>처음부터 ${jo(BASE_KO[turn.base], '으로/로')}</b> 던지면 훨씬 빨라요.`; if (k === 'wrong') why = `${jo(base, '으로/로')} 던졌지만 그쪽으로 달려오는 주자가 없었어요.`; if (k === 'none') why = '공을 잡고 있는 동안 주자들이 모두 베이스에 들어갔어요. 공이 오기 전에 던질 곳을 미리 생각해 두면 늦지 않아요.'; if (k === 'miss') why = '공이 오는 길 앞에 먼저 가 있으면 글러브가 저절로 따라가요. 흰 고리나 주황 표시가 있는 곳으로 달려가 보세요.';
  return { ok: stars >= 2, stars, k, title: touch(say[k]?.title) || title, why: touch(say[k]?.why) || why, race: race && { who: race.who, base: race.base }, made, runs, better: stars < 3 && gm > made ? { outs: gm } : null, want, N, name: NAME[me], mine: !!mine };
}
