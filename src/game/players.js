// 열 구단의 선수들. 이름은 모두 지어낸 것이고, 구단마다 빛깔이 다르다(거포가 많은 팀, 발 빠른 팀, 옆으로 던지는 투수가 많은 팀 …).
// 한 구단은 야수 아홉(포수부터 지명타자까지), 구원 투수 셋, 선발 투수 다섯. 선발은 만날 때마다 차례로 바뀐다.
import { stir } from '../sim/base.js';
import { born } from './roster.js';
import { BATS, LINEUP, STAFF } from './squad.js';

// 야수: '등번호 이름 갈래 약한 공 [L]', 투수: '등번호 이름 폼 빠르기 구종,구종,구종,구종 [L]'. L은 왼손
const SQUAD = {
  knights: { // 담장을 넘기는 타자가 줄줄이
    bat: ['22 마준석 노 side', '29 카스티요 거 slow L', '4 여찬 발 fast', '35 봉태건 거 drop', '7 원도하 만 slow', '31 탁병관 공 drop L', '8 표은성 교 side L', '24 국현빈 중 fast', '52 피정호 노 slow'],
    pen: ['19 맹주원 Side 0 two,slider,change,sweeper', '58 연규학 C 1 four,curve,change,slider L', '1 길승우 Over 4 four,fork,slider,cutter'],
    start: ['47 할로웨이 Over 3 four,cutter,kcurve,change', '34 서도겸 C 0 four,slider,curve,split', '20 키팅 A 1 two,change,slider,curve L', '61 어재민 Side -2 two,sweeper,screw,change', '17 모종화 B -3 four,palm,curve,slider'],
  },
  cranes: { // 나가면 뛰는 팀
    bat: ['2 추민재 수 drop', '44 갈현수 중 slow', '3 배해솔 발 fast L', '5 공필규 교 side', '13 사공진 만 drop', '9 문가람 발 side L', '18 제갈윤 발 slow', '25 벨트란 거 drop', '33 곽두영 노 fast'],
    pen: ['64 경보성 C 0 four,sweeper,change,two', '48 목진서 A -1 four,slurve,change,cutter L', '21 노을찬 Over 3 four,split,slider,kcurve'],
    start: ['11 미야타 C 0 four,fork,slider,curve', '37 웹스터 B 2 four,sweeper,kick,cutter L', '28 채규현 A 0 two,slider,curve,change', '56 하준 Over 1 four,kcurve,split,slider', '40 금동주 Side -1 two,screw,slider,curve'],
  },
  otters: { // 좀처럼 헛스윙하지 않는 팀
    bat: ['12 석가온 교 drop', '36 방우식 노 fast', '6 도재하 교 side L', '16 오르테가 중 drop', '32 빈찬호 수 slow', '51 임하늘 교 slow L', '14 진솔 발 side', '23 한결 중 side', '50 육종택 거 drop L'],
    pen: ['46 태인우 Sub -2 two,slider,curve,change', '63 복준영 C 0 four,cutter,curve,change L', '29 하야세 Over 2 four,fork,slider,split'],
    start: ['1 윈터스 C 2 two,sweeper,change,cutter', '45 편도준 A 0 four,slider,change,curve L', '38 염세찬 B 0 four,curve,split,slider', '67 반재겸 Side 0 two,slider,screw,change', '54 호태윤 C -1 four,slurve,palm,cutter'],
  },
  falcons: { // 빠른 공을 던지는 젊은 투수들
    bat: ['32 류시온 신 drop', '30 나대훈 거 side L', '8 고은결 신 slow', '17 주하람 중 slow', '5 정이안 만 fast', '55 브릭스 공 side', '7 설민후 발 drop', '26 조이현 신 fast L', '43 문기웅 노 drop'],
    pen: ['60 서라온 Over 4 four,slider,split,curve', '15 권아준 C 3 four,sweeper,change,cutter L', '99 남궁률 Over 6 four,cutter,fork,kcurve'],
    start: ['31 그레이엄 Over 4 four,kcurve,slider,change', '18 강이든 B 5 four,slider,curve,change', '42 델가도 C 3 four,change,sweeper,two L', '65 유한별 A 3 four,cutter,kick,curve L', '53 소지안 C 2 four,split,slider,curve'],
  },
  climbers: { // 크게 휘두르는 팀. 맞으면 넘어감
    bat: ['42 장국진 거 slow', '51 몬테로 공 side', '14 백산 신 drop', '25 우경탁 공 slow L', '6 변지우 수 side', '48 황보석 중 drop', '3 엄도율 발 fast L', '9 천대윤 거 side', '44 하태국 공 drop L'],
    pen: ['57 옥진태 Side 1 two,sweeper,slider,change', '39 빙현우 A 0 four,curve,cutter,change L', '22 장호걸 Over 5 four,split,slider,fork'],
    start: ['34 로즈웰 A 1 two,cutter,change,slider', '13 기태준 C 1 four,slider,split,curve', '49 린위천 B 0 four,change,screw,curve L', '66 심마루 Over -1 four,kcurve,palm,slider', '27 용해광 Side 0 two,sweeper,change,curve'],
  },
  storms: { // 왼손 타자가 늘어선 팀
    bat: ['20 부영찬 노 slow', '35 좌승범 거 drop L', '5 고바름 교 fast L', '19 양태수 중 side L', '11 현이준 발 slow L', '37 캘러핸 중 fast L', '2 강바다 발 side L', '28 문도혁 공 drop', '10 송기철 노 side L'],
    pen: ['62 고창해 Sub -1 two,curve,screw,slider', '45 변하루 C 1 four,slider,change,curve L', '30 진용호 Over 3 four,fork,cutter,slider'],
    start: ['21 산토로 B 2 four,curve,change,slider', '59 좌현민 A 1 four,slurve,change,cutter L', '47 구로사와 Side 0 two,sweeper,split,slider', '16 홍두산 Over 2 four,kcurve,slider,change', '68 오한라 C -2 four,palm,curve,two'],
  },
  sailors: { // 오래 뛴 선수들과 느린 공, 흔들리는 공
    bat: ['26 황만복 노 drop', '45 최강산 거 fast', '1 안정무 교 slow', '33 피게로아 중 side', '13 손일범 수 fast', '29 함지환 교 drop L', '53 어윤섭 발 slow', '8 김한섬 중 slow L', '41 노태근 노 side'],
    pen: ['50 지승백 A -4 knuckle,four,slurve,change', '36 은성재 C -1 four,screw,curve,slider L', '12 동방혁 Over 3 four,split,cutter,kcurve'],
    start: ['24 콜먼 C 0 two,cutter,change,curve', '38 조학구 B -5 four,palm,curve,eephus', '14 사에키 A 0 four,fork,slider,curve', '61 라경수 C -2 two,change,slider,screw L', '57 맹기태 Over 1 four,kcurve,slider,split'],
  },
  anchors: { // 옆과 아래에서 던지는 투수들
    bat: ['23 육상현 수 drop', '40 홀브룩 거 side L', '15 감우진 교 drop', '4 인태오 수 slow', '10 선우찬 만 side L', '31 단경호 중 slow', '6 이해준 발 drop', '49 성재호 중 fast', '39 팽규태 거 slow'],
    pen: ['17 위승민 Sub 0 two,slider,screw,curve', '54 차은열 Side 0 two,sweeper,change,slider L', '30 제현성 Over 4 four,slider,fork,split'],
    start: ['43 살세도 Side 2 two,sweeper,change,cutter', '19 전무결 Sub 0 two,curve,change,slider', '28 베르나르도 C 1 four,change,slider,curve L', '60 조은강 Side 0 two,slider,split,screw', '35 명재훈 B 1 four,curve,cutter,change'],
  },
  // 처음 두 팀은 야수와 첫 선발, 구원 투수를 roster.js와 squad.js에서 가져옴
  waves: { start: ['41 맥코이 Over 3 four,slider,kcurve,change', '48 백건호 C 0 four,slider,change,curve L', '18 신동하 A 0 two,cutter,split,curve', '26 유태겸 Side -1 two,sweeper,change,screw'] },
  wolves: { start: ['40 바스케스 A 2 two,sweeper,change,cutter', '18 탁현도 B 1 four,curve,split,slider', '33 맹도영 C 0 four,slider,change,screw L', '44 도진명 Sub -1 two,slider,curve,change'] },
};
// 갈래: 힘, 맞히는 솜씨, 발(−1 ~ 1), 큰 몸(−1 ~ 1), 한마디
const KINDS = {
  거: [1, -0.2, -0.6, 1, '담장을 넘기는 힘이 있어요'], 공: [1.1, -0.8, -0.2, 0.8, '크게 휘둘러요'], 교: [-0.2, 0.85, 0.1, -0.3, '좀처럼 헛스윙하지 않아요'], 발: [-0.6, 0.3, 1, -0.8, '나가면 바로 뛰어요'], 중: [0.5, 0.4, 0, 0.2, '빈 곳으로 강하게 쳐요'],
  만: [0.6, 0.6, 0.6, 0.2, '힘도 발도 모두 갖췄어요'], 수: [-0.7, -0.3, 0.3, -0.5, '글러브로 이름난 선수예요'], 노: [0.3, 0.5, -0.9, 0.5, '경험이 많고 침착해요'], 신: [0.05, -0.2, 0.6, -0.1, '겁 없이 휘두르는 신인이에요'],
};
const code = (s) => [...s].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 1e9, 7), part = (s, k) => (stir(code(s) + k * 977) >>> 0) % 1000 / 1000;      // 이름에서 늘 같은 0~1을 뽑음
const SAY = [['Sub', '땅에 닿을 듯 낮게 던져요'], ['Side', '옆으로 던져서 공이 많이 휘어요']], ARM_SAY = { knuckle: '흔들리는 너클볼을 던져요', eephus: '아주 느린 공으로 때를 빼앗아요', fork: '뚝 떨어지는 포크볼을 던져요', palm: '느린 팜볼로 때를 빼앗아요', kick: '킥 체인지업을 던져요', sweeper: '옆으로 크게 휘는 스위퍼를 던져요', split: '스플리터가 갑자기 떨어져요', kcurve: '너클커브가 크게 떨어져요' };
const hitter = (s) => { const [num, name, k, weak, l] = s.split(' '), [p, e, v, size, say] = KINDS[k], j = (n) => (part(name, n) - 0.5) * 0.3; return { name, num: +num, size: size + j(4), bat: { pow: p + j(1), eye: e + j(2), spd: Math.max(-1, Math.min(1, v + j(3))), weak, left: l === 'L', say } }; };
function hurler(s, start) {
  const [num, name, form, kmh, arms, l] = s.split(' '), A = arms.split(','), v = +kmh, say = SAY.find(([f]) => f === form)?.[1] || (v > 3 ? '아주 빠른 공을 던져요' : A.map((t) => ARM_SAY[t]).find(Boolean)) || (l ? '왼손으로 던져서 휘는 쪽이 반대예요' : '여러 공을 골고루 던져요');
  return { name, num: +num, size: part(name, 4) * 2 - 0.6, arm: { form: 'Pitch_' + form, kmh: v, lim: start ? 95 : v > 2 ? 30 : 42, left: l === 'L' || undefined, arms: A, say } };
}
// 타순: 발과 맞히는 솜씨가 좋은 선수가 앞, 힘센 선수가 가운데
function orderOf(bats) {
  const L = Object.keys(bats).map(Number), take = (f) => { const i = L.sort((a, b) => f(bats[b]) - f(bats[a]) || a - b)[0]; L.splice(0, 1); return i; }, one = take((b) => b.spd * 1.1 + b.eye * 0.7), two = take((b) => b.eye + b.spd * 0.4), four = take((b) => b.pow + b.eye * 0.2), three = take((b) => b.pow + b.eye), five = take((b) => b.pow); return [one, two, three, four, five, ...L.sort((a, b) => bats[b].pow + bats[b].eye - bats[a].pow - bats[a].eye || a - b)];
}
const memo = {};
// 한 구단의 선수단. turn: 몇 번째로 만나나(선발 투수가 다섯 명 가운데 바뀜). 번호 i는 roster.js와 같음
export function squadOf(id, turn = 0) {
  const n = ((turn % 5) + 5) % 5; if (memo[id + n]) return memo[id + n]; const S = SQUAD[id], side = { waves: 'home', wolves: 'away' }[id]; let Q;
  if (side) { Q = { list: Array.from({ length: 13 }, (_, i) => born(side, i, true)), bats: BATS[side], order: LINEUP[side], staff: { ...STAFF[side] }, size: null }; if (n) { const p = hurler(S.start[n - 1], true); Q.list[0] = { name: p.name, num: p.num }; Q.staff[0] = p.arm; } }
  else { const B = S.bat.map(hitter), P = [hurler(S.start[n], true), ...S.pen.map((s) => hurler(s))], bats = {}; B.forEach((b, i) => { bats[i + 1] = b.bat; }); bats[0] = { pow: -0.8, eye: -0.8, spd: 0, weak: 'slow', left: false }; const { 0: _, ...nine } = bats, all = [P[0], ...B, ...P.slice(1)]; Q = { list: all.map(({ name, num }) => ({ name, num })), bats, order: orderOf(nine), staff: { 0: P[0].arm, 10: P[1].arm, 11: P[2].arm, 12: P[3].arm }, size: all.map((x) => x.size) }; }
  return (memo[id + n] = Q);
}
// 그 구단의 모든 선수: { name, i(명단의 번호), turn(선발이면 몇째) }
export const everyone = (id) => { const L = squadOf(id).list.map((x, i) => ({ ...x, i, turn: 0 })); for (let t = 1; t < 5; t++) L.push({ ...squadOf(id, t).list[0], i: 0, turn: t }); return L; };
// 타석에 서는 모습은 선수마다 정해져 있음
export const swingOf = (name) => { const u = part(name, 9); return u < 0.3 ? 'Swing_A' : u < 0.58 ? 'Swing_B' : u < 0.86 ? 'Swing_C' : 'Swing_Low'; };
export const toneOf = (name) => Math.floor(part(name, 6) * 5);
