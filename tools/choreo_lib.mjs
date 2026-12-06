// 심화 12~16장 연출 대본(src/app/choreo.js가 3D로 재생). make_adv.mjs가 문항에 붙임.
// 시각은 초. 투수 동작 'Pitch'는 시작 0.9초에 공을 놓고, 'Throw'는 0.47초에 놓음.
const B = 27.43;
const REL = 0.9, THR = 0.47;
const CONTACT = { at: [0.75, 0.55], h: 0.9 };     // 방망이에 맞는 곳(공)
const lead = (k) => (k === 1 ? [B - 0.2, 3.4] : k === 2 ? [B - 3.4, B + 0.4] : [0.6, B - 3.4]);

// 투구 한 개: t0에 시작, 포수 미트까지(to = 포수 미트 대신 다른 곳)
export function pitch(t0 = 0, { to = 2, h, dur = 0.48, swing = false, contact = false } = {}) {
  const s = [
    { t: t0, who: 1, anim: 'Pitch' },
    { t: t0, ball: { hold: 1, side: 'R' } },
  ];
  const target = h !== undefined ? { at: typeof to === 'number' ? [-0.6, -0.6] : to, h } : to;
  if (contact) {
    s.push({ t: t0 + REL, ball: { from: 1, fromSide: 'R', to: CONTACT, dur } });
    s.push({ t: t0 + REL + dur - 0.47, who: 'B', anim: 'Swing' });
    s.push({ t: t0 + REL + dur, sfx: 'crack', vol: 1 });
  } else {
    s.push({ t: t0 + REL, ball: { from: 1, fromSide: 'R', to: target, dur, catch: target === 2 ? 2 : undefined } });
    if (swing) s.push({ t: t0 + REL + dur - 0.47, who: 'B', anim: 'Swing' });
    if (target === 2) s.push({ t: t0 + REL + dur, sfx: 'pop', vol: 0.9 });
  }
  return s;
}
const T_HIT = REL + 0.48;   // pitch(0, {contact}) 의 맞는 시각

// ── 12장 ────────────────────────────────────────────
export const passedBall = () => ({          // 포일: 미트 높이로 온 공을 놓침
  cam: 'catcher', slow: [[1.15, 1.75, 0.3]],
  steps: [
    ...pitch(0, { to: [-0.6, -0.6], h: 0.75, dur: 0.48 }),
    { t: 1.0, ring: 2, text: '포수 미트를 보세요', dur: 1.2 },
    { t: 1.3, who: 2, anim: 'Field' },
    { t: 1.38, ball: { from: { at: [-0.6, -0.6], h: 0.75 }, to: 'backstop', dur: 1.8, roll: true } },
    { t: 1.6, who: 2, move: { to: [-10.2, -10.2], dur: 1.6, end: 'Field' } },
    { t: 1.5, who: 'R1', move: { to: 'b2', dur: 3.4, face: 'b2' } },
    { t: 1.75, cam: 'high' },
  ],
  reveal: { steps: [{ t: 0, ring: 2, text: '잡을 수 있었는데 놓침', ok: false, dur: 4 }] },
});
export const pitchIntoDugout = () => ({      // 투구가 더그아웃으로
  cam: 'high', slow: [[1.2, 1.7, 0.4]],
  steps: [
    ...pitch(0, { to: [0.2, 0.2], h: 0.05, dur: 0.5 }),
    { t: 1.35, who: 2, anim: 'Field' },
    { t: 1.4, ball: { from: { at: [0.2, 0.2], h: 0.05 }, to: 'dugout1', dur: 2.1, roll: true } },
    { t: 1.8, who: 2, move: { to: [10, -10], dur: 1.6, end: 'Ready' } },
    { t: 1.7, who: 'R2', move: { to: [19, B], dur: 1.2, end: 'Ready' } },
    { t: 3.5, ball: 'hide' },
    { t: 3.5, ring: 'dugout1', text: '더그아웃 안으로!', ok: false, dur: 2.5 },
  ],
  reveal: { award: true, awardAt: 0.6 },
});
export const wildPitchTagged = () => ({       // 폭투 뒤 뛰다가 태그 아웃
  cam: 'high', slow: [[4.3, 5.2, 0.3]],
  steps: [
    ...pitch(0, { to: [-1.4, -1.4], h: 2.5, dur: 0.5 }),
    { t: 1.35, who: 2, anim: 'CatchHigh' },
    { t: 1.4, ball: { from: { at: [-1.4, -1.4], h: 2.5 }, to: 'backstop', dur: 1.3, roll: true } },
    { t: 1.5, who: 'R1', move: { to: 'b2', dur: 3.9, face: 'b2', end: null } },
    { t: 4.95, who: 'R1', anim: 'Slide' },
    { t: 1.6, who: 2, move: { to: [-10.4, -10.4], dur: 1.4, end: 'Field' } },
    { t: 3.0, ball: { hold: 2, side: 'R' } },
    { t: 3.1, who: 2, face: 'b2' },
    { t: 3.15, who: 2, anim: 'Throw' },
    { t: 3.15 + THR, ball: { from: 2, fromSide: 'R', to: 6, dur: 1.0, arc: 1.2, catch: 6 } },
    { t: 1.6, who: 6, move: { to: [B - 0.9, B + 0.5], dur: 1.6, face: 'b3', end: 'Ready' } },
    { t: 4.45, who: 6, anim: 'CatchHigh' },
    { t: 4.8, who: 6, anim: 'Field' },
    { t: 4.4, ring: 'b2', text: '공? 발?', dur: 1.4 },
  ],
  reveal: { steps: [{ t: 0, who: 'U', anim: 'UmpOut' }, { t: 0.05, ring: 'b2', text: '태그 아웃!', ok: false, dur: 4 }] },
});

// ── 13장 ────────────────────────────────────────────
// 도루: 엔진 문항의 tagT(태그)·runnerT(도착)를 그대로 장면 시각으로 씀 → 장면과 정답이 같은 숫자에서 나옴
export function steal(tagT, runnerT) {
  const t0 = tagT - 3.21;                    // 투수가 늦게 던지면 모든 것이 그만큼 늦어짐
  const tCatch = t0 + REL + 0.48, tThrow = tCatch + 0.12, tArr = tagT - 0.16;
  return {
    cam: 'second', slow: [[Math.min(tagT, runnerT) - 0.55, Math.max(tagT, runnerT) + 0.25, 0.22]],
    steps: [
      ...pitch(t0, { to: 2 }),
      { t: Math.max(0, t0 - 0.1) + 0.15, who: 'R1', move: { to: 'b2', dur: runnerT - (Math.max(0, t0 - 0.1) + 0.15), face: 'b2', end: null } },
      { t: runnerT - 0.42, who: 'R1', anim: 'Slide' },
      { t: 0.6, who: 6, move: { to: [B - 1.0, B + 0.6], dur: Math.max(1.4, tArr - 1.2), face: [0, 0], end: 'Ready' } },
      { t: tThrow - 0.1, who: 2, anim: 'Throw' },
      { t: tThrow - 0.1 + THR, ball: { from: 2, fromSide: 'R', to: 6, dur: tArr - (tThrow - 0.1 + THR), arc: 0.8, catch: 6 } },
      { t: tArr - 0.28, who: 6, anim: 'CatchHigh' },
      { t: tagT - 0.12, who: 6, anim: 'Field' },
      { t: tagT - 0.12, who: 6, face: 'R1' },
      { t: Math.min(tagT, runnerT) - 0.5, ring: 'b2', text: '발? 글러브?', dur: 1.6 },
    ],
    reveal: {
      at: 'b2',
      by: {
        out: { text: '아웃!', ok: false, ump: 'UmpOut', steps: [{ t: 0.4, label: 6, text: '태그가 먼저', color: '#ff8a80' }] },
        safe: { text: '세이프!', ok: true, ump: 'UmpSafe', steps: [{ t: 0.4, label: 'R1', text: '발이 먼저', color: '#7CFC9A' }] },
      },
    },
  };
}
// 보크: 던지는 동작을 시작했다 멈춤(drop = 공을 떨어뜨림)
export function balk({ drop = false } = {}) {
  const steps = [
    { t: 0, ball: { hold: 1, side: 'R' } },
    { t: 0.2, ring: 1, text: '투수를 보세요', dur: 1.6 },
    { t: 0.6, who: 1, anim: 'Pitch' },
  ];
  if (drop) {
    steps.push({ t: 0.95, who: 1, freeze: true });
    steps.push({ t: 1.0, ball: { from: 1, fromSide: 'R', to: { at: [13.6, 12.6], h: 0.04 }, dur: 0.38 } });
    steps.push({ t: 1.38, ball: { from: { at: [13.6, 12.6], h: 0.04 }, to: { at: [12.4, 13.9], h: 0.04 }, dur: 0.9, roll: true } });
    steps.push({ t: 1.3, sfx: 'pop', vol: 0.3 });
  } else {
    steps.push({ t: 0.98, who: 1, freeze: true });                       // 던지는 척하다 멈춤
    steps.push({ t: 1.2, who: 'R1', move: { to: [B - 1.2, 1.2], dur: 0.7, face: 'b2', end: 'Lead' } });
  }
  return {
    cam: 'infield', slow: [[0.7, 1.5, 0.4]], tail: 1.0,
    steps,
    reveal: { steps: [{ t: 0, ring: 'mound', text: '보크!', ok: false, dur: 4 }], award: true, awardAt: 0.8 },
  };
}
// 주자가 없을 때의 반칙 투구: 타자가 준비하기 전에 던짐(퀵 피치) → 볼 (6.02(b)). 던지다 멈춘 것은 투구가 아니라 볼이 아님
export const illegalPitch = () => ({
  cam: 'broadcast', slow: [[0.3, 1.6, 0.5]], tail: 1.0,
  steps: [
    { t: 0, who: 'B', anim: 'Idle', loop: true }, { t: 0, who: 'B', face: 'b3' },
    { t: 0.1, ring: 'B', text: '타자가 준비됐나요?', dur: 1.8 },
    ...pitch(0.2, { to: 2 }),
  ],
  reveal: { steps: [{ t: 0, ring: 'mound', text: '반칙 투구: 볼 +1', ok: false, dur: 4 }] },
});

// ── 14장 ────────────────────────────────────────────
export const catcherInterference = () => ({
  cam: 'catcher', slow: [[0.95, 1.6, 0.25]], tail: 0.8,
  steps: [
    ...pitch(0, { to: 2, swing: true }),
    { t: 0.9, who: 2, move: { to: [-0.32, -0.32], dur: 0.35, face: 'mound', end: null } },
    { t: 1.05, ring: 'b0', text: '방망이와 미트', dur: 1.3 },
    { t: 1.22, sfx: 'pop', vol: 0.6 },
  ],
  reveal: { cam: 'high', steps: [{ t: 0, ring: 2, text: '타격방해!', ok: false, dur: 3.5 }], award: true, awardAt: 0.8 },
});
// 주자가 땅볼에 맞음. passed = 내야수(유격수)를 지난 뒤
export function runnerHit({ passed = false } = {}) {
  const hitAt = passed ? [19.6, B] : [17.6, B];
  const tHit = passed ? T_HIT + 1.15 : T_HIT + 0.95;
  const steps = [
    ...(passed ? [{ t: 0, who: 6, place: [11.6, 17.8] }, { t: 0, who: 6, face: 'b0' }, { t: 0, who: 6, anim: 'Ready', loop: true }] : []),
    ...pitch(0, { contact: true }),
    { t: T_HIT + 0.02, who: 'R2', move: { to: hitAt, dur: tHit - T_HIT - 0.02, face: 'b3', end: 'Idle' } },
    { t: T_HIT + 0.4, who: 'B', move: { to: 'b1', dur: 4.2, end: 'Idle' } },
    { t: T_HIT, ball: { from: CONTACT, to: { at: hitAt, h: 0.25 }, dur: tHit - T_HIT, roll: true } },
    { t: tHit, ball: { from: { at: hitAt, h: 0.25 }, to: { at: [hitAt[0] - 2.5, B + 3], h: 0.04 }, dur: 0.8, roll: true } },
    { t: tHit - 0.45, ring: 'R2', text: '공이 어디로?', dur: 1.5 },
  ];
  if (passed) steps.push({ t: T_HIT + 0.45, who: 6, anim: 'Field' });
  else steps.push({ t: T_HIT + 0.2, who: 6, move: { to: [18.2, 30.2], dur: 1.1, face: 'b0', end: 'Ready' } });
  return {
    cam: 'line3', slow: [[tHit - 0.5, tHit + 0.3, 0.3]], tail: 0.8,
    steps,
    reveal: {
      at: 'R2',
      by: {
        runner_out: { text: '주자 아웃!', ok: false, ump: 'UmpOut', steps: [{ t: 0.3, label: 6, text: '내야수 앞에서 맞음', color: '#ff8a80' }] },
        play_on: { text: '플레이 계속!', ok: true, steps: [{ t: 0.3, label: 6, text: '이미 지나간 공', color: '#7CFC9A' }] },
      },
    },
  };
}
export const obstruction = () => ({           // 런다운 중 공 없는 3루수가 길을 막음
  cam: 'line3', slow: [[2.3, 3.2, 0.35]], tail: 0.8, batter: false,
  steps: [
    { t: 0, who: 'R2', place: [15, B] }, { t: 0, who: 'R2', face: 'b3' },
    { t: 0, who: 5, place: [5, B - 0.6] }, { t: 0, who: 5, face: 'b2' },
    { t: 0, who: 6, place: [24.5, B + 0.6] }, { t: 0, who: 6, face: 'b3' },
    { t: 0, ball: { hold: 5, side: 'R' } },
    { t: 0.1, who: 'R2', move: { to: [10, B], dur: 0.9, face: 'b3', end: null } },
    { t: 0.6, who: 5, anim: 'Throw' },
    { t: 0.6 + THR, ball: { from: 5, fromSide: 'R', to: 6, dur: 0.75, arc: 0.6, catch: 6 } },
    { t: 1.1, who: 'R2', move: { to: [7.2, B], dur: 1.7, face: 'b3', end: 'Idle' } },
    { t: 1.2, who: 5, move: { to: [6.4, B + 0.1], dur: 0.9, face: 'b2', end: 'Ready' } },
    { t: 1.8, ring: 5, text: '공을 가진 사람은?', dur: 1.6 },
    { t: 2.6, sfx: 'pop', vol: 0.3 },
  ],
  reveal: { at: 'R2', by: { dead_award_one_base: { text: '주루방해! 3루로', ok: true, ump: 'UmpSafe', steps: [{ t: 0.8, who: 'R2', move: { to: 'b3', dur: 1.4, animSpeed: 0.7 } }] } } },
});
export const runnerInterference = () => ({     // 주자가 땅볼을 잡으려는 2루수와 부딪힘
  cam: 'line1', slow: [[T_HIT + 0.7, T_HIT + 1.3, 0.3]], tail: 0.8,
  steps: [
    ...pitch(0, { contact: true }),
    { t: T_HIT + 0.05, who: 4, move: { to: [29.4, 11.5], dur: 0.95, face: 'b0', end: null } },
    { t: T_HIT + 0.8, who: 4, anim: 'Field' },
    { t: T_HIT - 0.1, who: 'R1', move: { to: [28.9, 11.6], path: [[B + 0.3, 7]], dur: 1.15, end: 'Idle' } },
    { t: T_HIT, ball: { from: CONTACT, to: { at: [29.6, 11.2], h: 0.1 }, dur: 1.1, roll: true } },
    { t: T_HIT + 1.1, ball: { from: { at: [29.6, 11.2], h: 0.1 }, to: { at: [42, 22], h: 0.04 }, dur: 1.4, roll: true } },
    { t: T_HIT + 1.05, sfx: 'pop', vol: 0.4 },
    { t: T_HIT + 0.5, ring: 4, text: '공을 잡으려는 2루수', dur: 1.5 },
    { t: T_HIT + 0.4, who: 'B', move: { to: 'b1', dur: 4.0, end: 'Idle' } },
  ],
  reveal: { at: 'R1' },
});

// ── 15장 ────────────────────────────────────────────
// 2루타: 타자가 1루 안쪽을 밟지 않고 지나감. mode: 'appeal' | 'nextPitch' | 'return'
export function missedFirst(mode) {
  const run = mode === 'return'
    ? [{ t: T_HIT + 0.5, who: 'B', move: { to: [B + 1.2, 6.5], path: [[26.2, 1.5]], dur: 4.2, face: 'b2', end: 'Idle' } },
       { t: 6.6, who: 'B', move: { to: 'b1', dur: 1.1, end: 'Idle' } }]
    : [{ t: T_HIT + 0.5, who: 'B', move: { to: 'b2', path: [[26.2, 1.5]], dur: 7.0, end: 'Idle' } }];
  const steps = [
    ...pitch(0, { contact: true }),
    { t: T_HIT, ball: { from: CONTACT, to: { at: [58, 30], h: 0.3 }, dur: 2.6, arc: 10 } },
    { t: T_HIT + 2.6, ball: { from: { at: [58, 30], h: 0.3 }, to: { at: [64, 36], h: 0.04 }, dur: 1.0, roll: true, catch: 9 } },
    { t: T_HIT + 0.3, who: 9, move: { to: [64, 36], dur: 3.2, end: 'Field' } },
    ...run,
    { t: 4.85, ring: 'b1', text: '발이 1루에?', dur: 1.5 },
  ];
  const slow = [[5.0, 5.75, 0.3]];               // 타자가 1루 옆을 지나는 때(약 5.4초)
  if (mode === 'appeal' || mode === 'return') {
    const tT = mode === 'return' ? 8.0 : 5.6;
    steps.push({ t: tT - 0.1, who: 9, face: 'b1' }, { t: tT, who: 9, anim: 'Throw' },
      { t: tT + THR, ball: { from: 9, fromSide: 'R', to: 3, dur: 1.5, arc: 3, catch: 3 } },
      { t: tT + 0.2, who: 3, move: { to: [B + 0.3, 0.9], dur: 1.2, face: [50, 30], end: 'Ready' } },
      { t: tT + THR + 1.3, who: 3, anim: 'CatchHigh' },
      { t: tT + THR + 1.7, who: 3, move: { to: [B, 0.1], dur: 0.4, end: 'Ready' } },
      { t: tT + THR + 2.1, ring: 'b1', text: '공을 들고 1루를 밟음', dur: 2.2 });
  } else {
    steps.push({ t: 5.6, who: 9, face: 'mound' }, { t: 5.6, who: 9, anim: 'Throw' },
      { t: 5.6 + THR, ball: { from: 9, fromSide: 'R', to: 1, dur: 2.2, arc: 4, catch: 1 } },
      { t: 9.6, ring: 1, text: '다음 공을 던짐', dur: 2 },
      ...pitch(9.8, { to: 2 }));
  }
  return { cam: 'high', slow, tail: 0.8, steps, reveal: { at: 'B', by: { out: { text: '어필 아웃!', ok: false, ump: 'UmpOut' }, safe: { text: '세이프!', ok: true, ump: 'UmpSafe' } } } };
}
// 1루 오버런. turn = 2루로 갈 듯 몸을 돌림
export function overrun({ turn = false } = {}) {
  const tTag = 6.1;
  const back = turn
    ? [{ t: 4.0, who: 'B', move: { to: [30.6, 2.8], dur: 0.9, face: 'b2', end: 'Ready' } },
       { t: 5.0, who: 'B', move: { to: [29.0, 1.2], dur: 1.0, face: 'b1', end: 'Idle' } }]
    : [{ t: 4.0, who: 'B', move: { to: [32.4, -1.6], dur: 0.8, face: 'b1', end: 'Idle' } },
       { t: 5.0, who: 'B', move: { to: [29.6, -0.7], dur: 1.0, face: 'b1', end: 'Idle' } }];
  return {
    cam: 'firstBag', slow: [[turn ? 3.9 : 4.4, tTag + 0.3, 0.45]], tail: 0.8,
    steps: [
      ...pitch(0, { contact: true }),
      { t: T_HIT, ball: { from: CONTACT, to: 6, dur: 0.95, roll: true, catch: 6 } },
      { t: T_HIT + 0.1, who: 6, move: { to: [16.2, 30.6], dur: 0.7, face: 'b0', end: null } },
      { t: T_HIT + 0.55, who: 6, anim: 'Field' },
      { t: T_HIT + 1.1, who: 6, face: 'b1' }, { t: T_HIT + 1.15, who: 6, anim: 'Throw' },
      { t: T_HIT + 1.15 + THR, ball: { from: 6, fromSide: 'R', to: 3, dur: 1.15, arc: 0.6, catch: 3 } },
      { t: T_HIT + 0.2, who: 3, move: { to: [B - 0.4, 0.6], dur: 0.8, face: 'b2', end: 'Ready' } },
      { t: T_HIT + 2.5, who: 3, anim: 'CatchHigh' },
      { t: T_HIT + 0.4, who: 'B', move: { to: [32.6, -0.4], path: ['b1'], dur: 2.3, end: null } },
      ...back,
      { t: tTag - 0.6, who: 3, move: { to: turn ? [29.4, 1.9] : [29.5, 0.2], dur: 0.5, face: 'B', end: null } },
      { t: tTag - 0.1, who: 3, anim: 'Field' },
      { t: turn ? 4.0 : 4.6, ring: 'B', text: '어느 쪽으로 돌아요?', dur: 1.6 },
    ],
    reveal: { at: 'B', by: { out: { text: '아웃!', ok: false, ump: 'UmpOut', steps: [{ t: 0.3, label: 'B', text: '2루 쪽으로 돌았음', color: '#ff8a80' }] }, safe: { text: '세이프!', ok: true, ump: 'UmpSafe', steps: [{ t: 0.3, label: 'B', text: '곧바로 돌아옴', color: '#7CFC9A' }] } } },
  };
}
export const homeRunTrot = () => ({
  cam: 'high', tail: 0.6,
  steps: [
    { t: 0, who: 'B', move: { to: 'b4', path: ['b1', 'b2', 'b3'], dur: 12, animSpeed: 0.8 } },
    { t: 2.3, ring: 'b1', text: '1루', dur: 1.5 }, { t: 5.3, ring: 'b2', text: '2루', dur: 1.5 },
    { t: 8.3, ring: 'b3', text: '3루', dur: 1.5 }, { t: 11.3, ring: 'b4', text: '홈', dur: 1.5 },
  ],
});

// ── 16장 ────────────────────────────────────────────
// 내야 땅볼 뒤 1루 악송구가 관중석으로. outfield = 외야수의 송구(타자는 2루에 닿은 뒤)
export function throwIntoStands({ withR1 = false } = {}) {
  const tThrow = T_HIT + 1.15;
  const steps = [
    ...pitch(0, { contact: true }),
    { t: T_HIT, ball: { from: CONTACT, to: 6, dur: 0.95, roll: true, catch: 6 } },
    { t: T_HIT + 0.1, who: 6, move: { to: [16.2, 30.6], dur: 0.7, face: 'b0', end: null } },
    { t: T_HIT + 0.55, who: 6, anim: 'Field' },
    { t: tThrow - 0.05, who: 6, face: 'b1' }, { t: tThrow, who: 6, anim: 'Throw' },
    { t: tThrow + THR, ball: { from: 6, fromSide: 'R', to: { at: [33.5, -16.8], h: 2.4 }, dur: 1.5, arc: 2.2 } },
    { t: tThrow + THR + 1.5, ball: 'hide' },
    { t: T_HIT + 0.2, who: 3, move: { to: [B - 0.4, 0.6], dur: 0.8, face: 'b2', end: 'Ready' } },
    { t: tThrow + THR + 0.9, who: 3, anim: 'CatchHigh' },
    { t: T_HIT + 0.4, who: 'B', move: { to: [20, 0], dur: 2.9, end: 'Ready' } },
    { t: tThrow + THR + 1.5, ring: 'stands1', text: '관중석 안으로!', ok: false, dur: 2.5 },
    { t: tThrow + 0.1, cam: 'firstBag' },
  ];
  if (withR1) steps.push({ t: T_HIT + 0.05, who: 'R1', move: { to: [B, 18], dur: 2.6, face: 'b2', end: 'Ready' } });
  return { cam: 'infield', slow: [[tThrow + THR + 0.6, tThrow + THR + 1.6, 0.4]], tail: 0.8, steps, reveal: { cam: 'high', award: true, awardAt: 0.9 } };
}
export const outfieldThrowIntoDugout = () => ({
  cam: 'high', tail: 0.8, slow: [[7.6, 8.8, 0.45]],
  steps: [
    ...pitch(0, { contact: true }),
    { t: T_HIT, ball: { from: CONTACT, to: { at: [26, 62], h: 0.3 }, dur: 1.9, arc: 4 } },
    { t: T_HIT + 1.9, ball: { from: { at: [26, 62], h: 0.3 }, to: { at: [24, 68], h: 0.04 }, dur: 0.9, roll: true, catch: 7 } },
    { t: T_HIT + 0.3, who: 7, move: { to: [24, 68], dur: 2.5, end: 'Field' } },
    { t: T_HIT + 0.4, who: 'B', move: { to: 'b2', path: ['b1'], dur: 6.2, end: 'Idle' } },
    { t: 7.4, who: 7, face: 'dugout3' }, { t: 7.5, who: 7, anim: 'Throw' },
    { t: 7.5 + THR, ball: { from: 7, fromSide: 'R', to: { at: [-16.6, 16.2], h: 1.0 }, dur: 2.1, arc: 5 } },
    { t: 7.5 + THR + 2.1, ball: 'hide' },
    { t: 7.4, ring: 'B', text: '타자는 지금 2루', dur: 2 },
    { t: 9.9, ring: 'dugout3', text: '더그아웃 안으로!', ok: false, dur: 2.5 },
  ],
  reveal: { award: true, awardAt: 0.8, awardFrom: { B: 2 } },
});
// 파울 뜬공을 관중이 가로챔. overField = 관중이 경기장 쪽으로 손을 뻗음
export function fanCatch({ overField = true } = {}) {
  // 4번: 관중이 담장 앞으로 몸을 내밀어 경기장 위에서 잡음 / 5번: 관중석 안쪽(담장 너머)에서 잡음
  const fanAt = overField ? [31.4, -14.75] : [33.4, -17.6];
  const fanH = overField ? 1.5 : 2.3;
  const fielderTo = overField ? [30.6, -13.2] : [31.6, -14.2];
  const tLand = T_HIT + 3.6;
  return {
    cam: 'fan', slow: [[tLand - 0.7, tLand + 0.2, 0.3]], tail: 0.8,
    steps: [
      { t: 0, who: 'fan', show: true }, { t: 0, who: 'fan', place: fanAt, h: fanH }, { t: 0, who: 'fan', face: 'b1' },
      { t: 0, who: 'fan', anim: 'Idle', loop: true }, { t: 0, label: 'fan', text: '관중', color: '#ffffff' },
      ...pitch(0, { contact: true }),
      { t: T_HIT, ball: { from: CONTACT, to: 'fan', dur: tLand - T_HIT, arc: 17, catch: 'fan' } },
      { t: T_HIT + 0.3, who: 3, move: { to: fielderTo, dur: 2.8, face: 'fan', end: null } },
      { t: tLand - 0.9, ring: overField ? [31.3, -14.65] : [33.2, -17.3], h: overField ? 1.4 : 2.3, dur: 2.4, color: 0xffffff },   // 잡는 자리(답은 말하지 않음)
      { t: tLand - 0.35, who: 3, anim: 'CatchHigh' },
      { t: tLand - 0.4, who: 'fan', anim: 'CatchHigh' },
      { t: tLand - 0.9, ring: 'fan', text: '공은 어디 위에?', dur: 1.8 },
    ],
    reveal: {
      at: 'fan',
      by: {
        batter_out: { text: '관중 방해: 타자 아웃', ok: false, ump: 'UmpOut' },
        no_interference: { text: '방해 아님', ok: true },
      },
    },
  };
}
export const intentionalWalk = () => ({
  cam: 'high', tail: 1.0,
  steps: [
    { t: 0.3, ring: 'U', text: '고의4구를 알렸어요', dur: 2.2 },
    { t: 0.6, who: 2, anim: 'Ready', loop: true },
  ],
  reveal: { award: true, awardAt: 0.4 },
});
