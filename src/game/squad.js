// 나 홀로 경기에 나오는 두 팀의 선수들: 타순과 타자의 특징, 투수마다 다른 폼과 구종. 번호는 명단(roster.js)과 같음
// pow 힘, eye 맞히는 솜씨, spd 발(−1 ~ 1), weak 약한 갈래(play/pitches.js의 KIND), left 왼손 타자
const bat = (pow, eye, spd, weak, left = false) => ({ pow, eye, spd, weak, left });
export const BATS = {
  home: { 0: bat(0.8, 0, 0, 'slow'), 1: bat(0.2, -0.5, -0.8, 'side'), 2: bat(1, 0, -0.6, 'slow', true), 3: bat(-0.5, 0.8, 0.5, 'fast'), 4: bat(0.6, 0, 0, 'drop', true), 5: bat(-0.2, 0.4, 0.8, 'side'), 6: bat(0.3, 0.3, 0.2, 'drop'), 7: bat(-0.4, 0.7, 1, 'slow', true), 8: bat(0.5, -0.3, 0.3, 'side'), 9: bat(0.9, 0.3, -1, 'drop') },
  away: { 0: bat(0, 0, 0, 'slow'), 1: bat(0.1, -0.4, -0.9, 'drop'), 2: bat(1, 0.1, -0.7, 'drop', true), 3: bat(-0.6, 0.7, 0.7, 'fast'), 4: bat(0.7, -0.2, -0.1, 'side', true), 5: bat(-0.3, 0.2, 0.6, 'slow'), 6: bat(0.4, 0.4, 0.1, 'side'), 7: bat(-0.3, 0.8, 1, 'fast', true), 8: bat(0.4, -0.5, 0.4, 'slow'), 9: bat(1, 0.2, -1, 'side', true) },
};
// 타순. 투수 대신 지명타자(9)가 침
export const LINEUP = { home: [7, 3, 5, 2, 9, 4, 6, 8, 1], away: [7, 3, 6, 2, 9, 4, 8, 5, 1] };

// form 폼, kmh 빠르기의 차이, lim 이만큼 던지면 지침(공의 수), left 왼손, say 한마디
export const STAFF = {
  home: {
    0: { form: 'Pitch_A', kmh: 0, lim: 95, say: '오래 던질 수 있어요' },
    10: { form: 'Pitch_Side', kmh: 1, lim: 42, say: '옆으로 던져서 공이 많이 휘어요' },
    11: { form: 'Pitch_C', kmh: 0, lim: 42, left: true, say: '왼손으로 던져서 휘는 쪽이 반대예요' },
    12: { form: 'Pitch_Over', kmh: 4, lim: 30, say: '가장 빠른 공을 던져요' },
  },
  away: {
    0: { form: 'Pitch_C', kmh: 0, lim: 95, say: '여러 공을 골고루 던져요' },
    10: { form: 'Pitch_Side', kmh: 1, lim: 42, arms: ['two', 'sweeper', 'change', 'slider'], say: '옆으로 던져서 공이 많이 휘어요' },
    11: { form: 'Pitch_A', kmh: 0, lim: 42, arms: ['knuckle', 'four', 'slurve'], say: '흔들리는 너클볼을 던져요' },
    12: { form: 'Pitch_Over', kmh: 3, lim: 30, arms: ['four', 'fork', 'kick', 'kcurve'], say: '빠른 공과 뚝 떨어지는 공을 던져요' },
  },
};
export const PEN = [10, 11, 12];                                                  // 구원 투수가 나오는 차례
// 상대 선발 투수의 구종은 경기마다 다름
export const STARTER = [['four', 'slider', 'curve', 'change'], ['four', 'cutter', 'split', 'kcurve'], ['two', 'slider', 'screw', 'change'], ['four', 'sweeper', 'fork', 'palm']];
// 상대가 투수를 바꾸는 때: 회마다 누가 던지나. 연장전은 마지막 투수가 이어서 던짐
export const PLAN = { 3: [0, 11, 12], 5: [0, 0, 10, 11, 12], 9: [0, 0, 0, 0, 0, 10, 11, 12, 12] };

const SHOW = [['pow', '힘이 세요'], ['spd', '발이 빨라요'], ['eye', '공을 잘 맞혀요']];
// 그 타자를 한마디로: 가장 두드러진 것
export const traitOf = (b) => { if (b.say) return b.say; const [k, t] = [...SHOW].sort((x, y) => b[y[0]] - b[x[0]])[0]; return b[k] >= 0.4 ? t : b.spd <= -0.8 ? '발이 느려요' : '두루 잘해요'; };
