// 나 홀로 경기와 커리어 모드의 투수 바꾸는 차례, 선수를 한마디로 적는 말. 선수들은 players.js에 있음
// 타자의 솜씨: pow 힘, eye 맞히는 솜씨, spd 발(−1 ~ 1), weak 약한 갈래(play/pitches.js의 KIND), left 왼손 타자
export const PEN = [10, 11, 12];                                                  // 구원 투수가 나오는 차례
// 상대 선발 투수의 구종은 경기마다 다름
export const STARTER = [['four', 'slider', 'curve', 'change'], ['four', 'cutter', 'split', 'kcurve'], ['two', 'slider', 'screw', 'change'], ['four', 'sweeper', 'fork', 'palm']];
// 상대가 투수를 바꾸는 때: 회마다 누가 던지나. 연장전은 마지막 투수가 이어서 던짐
export const PLAN = { 3: [0, 11, 12], 5: [0, 0, 10, 11, 12], 9: [0, 0, 0, 0, 0, 10, 11, 12, 12] };

const SHOW = [['pow', '힘이 세요'], ['spd', '발이 빨라요'], ['eye', '공을 잘 맞혀요']];
// 그 타자를 한마디로: 가장 두드러진 것
export const traitOf = (b) => { if (b.say) return b.say; const [k, t] = [...SHOW].sort((x, y) => b[y[0]] - b[x[0]])[0]; return b[k] >= 0.4 ? t : b.spd <= -0.8 ? '발이 느려요' : '두루 잘해요'; };
