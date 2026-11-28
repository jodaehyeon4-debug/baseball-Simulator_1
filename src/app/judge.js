// 문항 → 정답(엔진으로 계산). 화면 코드와 Node 테스트가 함께 씀.
import * as R from '../rules.js';

const toBases = (b) => b.map(Boolean);
const toState = (st = {}) => R.newGame({ ...st, ...(st.bases ? { bases: toBases(st.bases) } : {}) });
const matches = (obj, m) => Object.entries(m).every(([k, v]) => JSON.stringify(obj[k]) === JSON.stringify(v));

export const countLabel = (b, s) => `${b}볼 ${s}스트라이크`;

export function answerFor(chapter, q, data = {}) {
  switch (chapter) {
    case 1: {
      if (q.type === 'pick') return { correct: q.pos, label: R.POSITIONS[q.pos] };
      if (q.fn === 'battingTeam') {
        const t = R.battingTeam(q.input);
        return { correct: q.labels[t], options: Object.values(q.labels) };
      }
      const st = R.endHalfIfNeeded(toState(q.input.state));
      const hit = q.options.find((o) => matches(st, o.match));
      return { correct: hit ? hit.label : null, options: q.options.map((o) => o.label) };
    }
    case 2: {
      const call = R.callPitch({ ...q.pitch, zone: data.zone, contact: 'none' });
      return { correct: call === 'strike' ? '스트라이크' : '볼', options: ['스트라이크', '볼'] };
    }
    case 3: {
      const s0 = R.newGame({ balls: q.start.balls, strikes: q.start.strikes });
      const r = R.applyPitch(s0, q.kind);
      const label = r.result === 'strikeout' ? '삼진 아웃' : r.result === 'walk' ? '볼넷(타자 1루로)'
        : countLabel(r.state.balls, r.state.strikes);
      // 보기: 정답 + 비슷한 오답
      const { balls: b, strikes: s } = q.start;
      const cand = new Set([label, countLabel(b, s), countLabel(Math.min(b + 1, 3), s), countLabel(b, Math.min(s + 1, 2)), '삼진 아웃', '볼넷(타자 1루로)']);
      const options = [...cand].filter((x) => x !== label).slice(0, 3);
      options.splice(Math.floor((b + s) % 4), 0, label);
      return { correct: label, options, result: r };
    }
    case 4: {
      const ff = R.fairFoul(q.ball);
      return { correct: ff === 'fair' ? '페어' : '파울', options: ['페어', '파울'], raw: ff };
    }
  }
  return { correct: null };
}
