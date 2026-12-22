// 상황 모음: 역할마다 어떤 상황이 있는지, 상황 하나를 실제 판으로 까는 법.
import { INFIELD } from './infield.js';
import { OUTFIELD } from './outfield.js';
import { UMPIRE } from './umpire.js';
import { RUNNER } from './runner.js';
import { BATTER } from './batter.js';
import { PITCHER } from './pitcher.js';
import { CATCHER } from './catcher.js';
import { PRACTICE } from './practice.js';
import { rng } from '../../sim/base.js';

export const ALL = [...INFIELD, ...OUTFIELD, ...RUNNER, ...UMPIRE, ...BATTER, ...PITCHER, ...CATCHER, ...PRACTICE];
export const byId = (id) => ALL.find((s) => s.id === id);
// 상황 → 바로 할 수 있는 판. 여러 번 이어 하는 상황은 list에 판마다 다른 것을 담음
export function deal(s, { seed = (Math.random() * 1e9) | 0, level = 1, opt } = {}) {
  if (s.opts) s = { ...s, opt: Object.fromEntries(s.opts.map((o) => { const v = opt?.[o.id]; return [o.id, o.L.some(([k]) => k === v) ? v : o.v]; })) }; const r = rng(seed), d = { ...s, seed, key: s.id + seed, pitch: s.pitch || { type: 'four', to: [0.02, 0.7] } }; if (s.askFor) d.o = { ...d.o, askFor: s.askFor };
  if (s.rounds) { d.list = s.rounds(d, r, level).map((x, i) => ({ state: d.state, ...x, seed: seed + i, key: d.key + '-' + i, o: { ...d.o, ...x.o }, pitch: x.pitch || d.pitch })); if (d.list[0].state) d.state = d.list[0].state; } else Object.assign(d, s.deal?.(d, r));
  return d;
}
