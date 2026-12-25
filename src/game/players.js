// 열 구단의 선수들. 이름, 등번호, 기록은 2026시즌 KBO 리그의 실제 것이다(학습용. 상업 배포 안 함). 구단의 로고와 마크, 실제 구장은 쓰지 않는다.
// 한 구단은 야수 아홉(포수부터 지명타자까지), 구원 투수 셋, 선발 투수 다섯. 선발은 만날 때마다 차례로 바뀐다.
import { stir } from '../sim/base.js';
import { FAR, SQUADS } from './world.js';

// 야수: '등번호 이름 타율 홈런 도루 타석 삼진 [L]'(포수, 1루수, 2루수, 3루수, 유격수, 좌익수, 중견수, 우익수, 지명타자 차례. 도루가 다섯 개보다 적거나 모르는 값은 0),
// 투수: '등번호 이름 평균자책점 이닝 폼 빠르기 구종,구종,구종,구종 [L]'. L은 왼손(양손 타자도 L로 적음)
// 기록은 2026시즌의 것(mykbostats.com). 투수의 폼, 빠르기, 구종은 게임에 있는 것 가운데 비슷하게 고른 것이라 실제와 다를 수 있음
const SQUAD = {
  waves: { // KIA
    bat: ['25 한준수 .281 7 0 390 61 L', '26 카스트로 .327 21 0 431 63 L', '3 김선빈 .285 1 0 538 50', '5 김도영 .308 45 11 593 103', '30 하주석 .249 4 0 248 63 L', '15 박재현 .293 19 21 556 108 L', '27 김호령 .267 13 17 581 156', '47 나성범 .303 31 0 581 158 L', '1 박정우 .292 0 0 157 29 L'],
    pen: ['51 전상현 2.33 46 C 1 four,slider,split,curve', '0 곽도규 2.81 32 Side 1 two,slurve,change,slider L', '65 성영탁 3.47 57 Over 1 two,cutter,slider,curve'],
    start: ['40 네일 3.49 183 A 2 two,sweeper,cutter,change', '33 올러 3.13 178 Over 4 four,slurve,change,two', '54 양현종 4.19 124 C -2 four,change,slider,curve L', '41 황동하 5.03 93 B 0 four,slider,split,curve', '63 시라카와 4.75 83 C 1 four,curve,split,slider'],
  },
  wolves: { // 삼성
    bat: ['47 강민호 .267 13 0 344 77', '0 디아즈 .305 26 0 625 98 L', '16 류지혁 .280 5 29 531 78 L', '61 전병우 .238 12 0 409 104', '7 이재현 .222 17 0 304 45', '5 구자욱 .371 15 6 497 71 L', '58 김지찬 .315 0 22 530 44 L', '39 김성윤 .300 6 19 493 49 L', '34 최형우 .301 18 0 574 108 L'],
    pen: ['28 이승민 2.65 68 C -2 four,change,slider,curve L', '55 배찬승 2.25 44 C 3 four,slider,curve,change L', '62 김재윤 3.22 64 Over 1 four,slider,split,fork'],
    start: ['75 후라도 3.54 150 A 1 two,change,cutter,curve', '18 원태인 4.52 145 C 0 four,change,slider,curve', '59 페덱 2.95 76 Over 2 four,change,cutter,curve', '20 최원태 4.68 125 A 1 two,change,slider,curve', '42 양창섭 5.00 93 B 0 two,slider,curve,change'],
  },
  knights: { // LG
    bat: ['27 박동원 .225 14 0 420 97', '23 오스틴 .331 41 5 640 95', '4 신민재 .251 0 12 458 61 L', '2 문보경 .258 10 0 428 83 L', '10 오지환 .242 14 0 452 93 L', '55 송찬의 .274 16 0 434 100', '17 박해민 .288 5 42 591 68 L', '51 홍창기 .239 0 0 518 108 L', '56 문정빈 .277 19 0 330 98'],
    pen: ['20 우강훈 5.30 52 Side 3 two,slider,change,curve', '50 장현식 4.02 53 Over 2 four,slider,fork,change', '29 손주영 3.22 50 C 2 four,slider,curve,split L'],
    start: ['1 임찬규 4.46 169 B -4 four,change,curve,slider', '30 톨허스트 4.24 163 Over 3 four,split,cutter,curve', '68 웰스 4.11 96 C 0 four,slider,change,curve L', '59 카라스코 4.05 60 A 0 two,change,slider,curve', '13 송승기 5.53 70 C 0 four,change,slider,curve L'],
  },
  cranes: { // KT
    bat: ['45 한승택 .234 3 0 365 83', '10 김현수 .286 14 0 622 70 L', '7 김상수 .282 1 0 489 60', '13 허경민 .330 4 0 396 34', '52 권동진 .268 3 0 261 77 L', '34 힐리어드 .304 44 10 639 175 L', '3 최원준 .356 9 28 676 86 L', '23 안현민 .298 14 5 417 90', '22 장성우 .203 12 0 269 66'],
    pen: ['12 우규민 3.35 40 Side -4 two,curve,change,slider', '41 손동현 3.57 63 A 1 four,fork,slider,curve', '60 박영현 2.48 61 Over 4 four,change,slider,split'],
    start: ['1 고영표 3.28 172 Sub -4 two,change,curve,slider', '30 소형준 3.15 131 A 0 two,cutter,change,curve', '43 로건 3.59 92 C 0 four,slider,change,curve L', '47 오원석 5.58 100 B 0 four,slider,change,curve L', '19 배제성 2.92 77 Over 1 four,slider,change,curve'],
  },
  otters: { // 두산
    bat: ['25 양의지 .249 23 0 537 61', '23 강승호 .272 9 8 281 70', '52 박준순 .302 16 0 413 82', '62 안재석 .278 11 5 451 70 L', '7 박찬호 .283 5 33 607 78', '2 김민석 .310 5 0 519 85 L', '31 정수빈 .253 7 20 536 79 L', '51 조수행 .323 0 19 224 29 L', '36 세베리노 .289 7 0 176 41 L'],
    pen: ['16 김정우 2.28 59 C 2 four,slider,split,curve', '63 김택연 2.54 56 Over 4 four,slider,split,curve', '50 이영하 3.18 68 A 2 four,slider,split,curve'],
    start: ['47 곽빈 2.24 161 Over 5 four,slider,curve,change', '48 벤자민 2.31 132 C 0 four,slider,cutter,curve L', '39 로그 4.25 165 A 0 two,sweeper,cutter,change L', '68 최민석 3.20 146 A 0 two,sweeper,cutter,split', '28 최승용 6.47 114 B 0 four,slider,curve,split L'],
  },
  falcons: { // 한화
    bat: ['59 허인서 .283 20 0 460 129', '25 김태연 .269 13 0 452 82', '5 이도윤 .263 2 0 401 59 L', '8 노시환 .283 29 0 571 147', '7 심우준 .264 7 23 447 73', '51 문현빈 .297 15 11 589 75 L', '41 최인호 .325 5 0 218 29 L', '30 페라자 .289 20 10 558 104 L', '50 강백호 .285 34 0 570 121 L'],
    pen: ['18 이상규 5.19 59 A 1 four,slider,curve,change', '57 조동욱 4.31 56 C 0 four,change,slider,curve L', '27 이민우 4.74 57 Over 1 two,cutter,split,curve'],
    start: ['99 류현진 3.88 134 C -2 four,change,cutter,curve L', '24 화이트 3.98 138 Over 3 four,cutter,sweeper,change', '19 왕옌청 3.97 133 A 1 four,slider,curve,change L', '29 황준서 5.51 63 B -1 four,split,curve,slider L', '61 정우주 8.02 46 Over 5 four,slider,curve,change'],
  },
  climbers: { // NC
    bat: ['25 김형준 .251 17 0 408 132', '50 블레인 .254 10 0 264 63', '2 박민우 .320 7 50 561 72 L', '44 김휘집 .279 14 6 351 67', '7 김주원 .280 18 30 590 79 L', '55 이우성 .294 7 0 446 67', '14 최정원 .262 0 25 256 48 L', '37 박건우 .301 20 9 500 80', '23 천재환 .300 8 8 333 60'],
    pen: ['61 배재환 4.93 49 C 1 four,slider,change,curve', '40 이준혁 2.78 35 A 1 four,slider,change,split', '57 전사민 5.43 63 Over 2 two,slider,fork,curve'],
    start: ['59 구창모 4.03 163 Over -1 four,slider,split,curve L', '3 라일리 2.69 133 Over 5 four,kcurve,slider,split', '11 토다 5.03 145 C 0 four,split,slider,curve', '66 테일러 4.78 124 A 3 two,sweeper,cutter,split', '39 클레빈저 3.74 21 B 2 four,slider,change,curve'],
  },
  storms: { // 키움
    bat: ['12 김건희 .268 8 0 410 103', '34 데이비슨 .297 28 0 523 128', '14 서건창 .308 3 0 450 49 L', '10 김웅빈 .253 9 0 323 78 L', '00 권혁빈 .226 0 0 326 78', '22 히우라 .272 13 0 313 93', '17 임병욱 .246 11 0 289 93 L', '43 박찬혁 .237 12 0 356 90', '9 안치홍 .259 9 0 454 65'],
    pen: ['40 박진형 4.10 37 C -1 four,fork,slider,curve', '94 박정훈 5.71 58 A 2 two,slider,change,curve L', '48 유토 5.19 50 Over 2 four,split,slider,cutter'],
    start: ['41 안우진 3.54 112 Over 6 four,slider,curve,change', '54 알칸타라 3.87 155 A 3 four,split,slider,change', '50 하영민 4.37 134 C 0 four,cutter,split,curve', '18 박준현 5.75 87 Over 5 four,slider,curve,change', '61 배동현 6.28 81 B 0 four,slider,change,curve'],
  },
  sailors: { // 롯데
    bat: ['28 손성빈 .267 8 0 385 67', '51 나승엽 .287 8 0 437 63 L', '2 고승민 .288 16 0 493 95 L', '25 한동희 .306 25 0 461 82', '13 전민재 .278 9 13 520 105', '29 레이예스 .363 18 0 636 65 L', '0 황성빈 .289 0 55 506 70 L', '91 윤동희 .231 5 0 308 83', '8 전준우 .221 3 0 259 36'],
    pen: ['36 박정민 3.66 59 C 2 four,change,slider,split', '34 김원중 4.91 58 Over 2 four,fork,curve,slider', '56 최준용 3.71 60 Over 3 four,change,slider,curve'],
    start: ['31 로드리게스 4.28 159 A 3 four,sweeper,cutter,change', '23 비슬리 4.96 147 Over 3 four,sweeper,split,cutter', '21 박세웅 4.64 147 C 0 four,slider,fork,curve', '15 김진욱 4.12 144 Over 0 four,slider,curve,change L', '43 나균안 4.27 149 B 0 four,split,cutter,curve'],
  },
  anchors: { // SSG
    bat: ['20 조형우 .268 8 0 379 65', '47 전의산 .248 13 0 332 110 L', '3 정준재 .274 1 19 0 0 L', '14 최정 .306 20 0 305 66', '2 박성한 .330 5 5 627 84 L', '27 에레디아 .283 18 0 497 78', '54 최지훈 .250 13 21 578 90 L', '35 한유섬 .213 3 0 207 47 L', '32 김재환 .217 24 0 527 155 L'],
    pen: ['92 이로운 5.61 69 A 2 four,change,slider,curve', '42 문승원 3.45 62 B 0 two,slider,change,curve', '19 조병현 2.33 54 Over 4 four,fork,curve,slider'],
    start: ['33 아빌라 1.44 93 C 2 four,change,curve,slider', '39 김건우 6.38 132 A 0 four,change,slider,curve L', '40 김민준 3.56 91 Over 1 four,split,slider,curve', '30 최민준 4.91 102 B -1 four,curve,cutter,change', '23 타케다 7.41 98 C 0 four,kcurve,slider,split'],
  },
};
const code = (s) => [...s].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 1e9, 7), part = (s, k) => (stir(code(s) + k * 977) >>> 0) % 1000 / 1000;      // 이름에서 늘 같은 0~1을 뽑음
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), WEAK = ['fast', 'slow', 'drop', 'side'], number = (s) => (s === '00' ? s : +s);
// 기록을 게임의 솜씨로: 힘은 홈런이 나온 비율, 맞히는 솜씨는 타율과 삼진이 적은 정도, 발은 도루의 비율에서. 타석이 적으면 보통 선수 쪽으로 당김
// 리그마다 평균이 달라서 그 리그의 평균과 견준 다음, 리그의 수준만큼 더함. [타율, 홈런 비율, 삼진 비율, 힘, 맞히기, 발]
const BASE = { kbo: [0.268, 0.021, 0.18, 0, 0, 0], npb: [0.25, 0.018, 0.185, 0.2, 0.35, 0.15], mlb: [0.247, 0.029, 0.215, 0.6, 0.45, 0.3] };
function hitter(s, i, land = 'kbo') {
  const [num, name, avg, hr, sb, pa, so, l] = s.split(' '), n = +pa || 400, [A0, H0, K0, up, see, run] = BASE[land], a = (+avg * n + A0 * 100) / (n + 100), h = (+hr + 2.2) / (n + 100), k = +so ? (+so + K0 * 100) / (n + 100) : K0, v = (+sb / n) * 600, slow = i === 0 || i === 1 || i === 8;
  const pow = clamp((h - H0) / 0.026, -0.9, 1.2) + up, eye = clamp(((a - A0) / 0.045) * 0.6 + ((K0 - k) / 0.07) * 0.35, -1, 1) + see, spd = clamp(v ? (v - 7) / 24 : slow ? -0.7 : -0.3, -1, 1) + run;
  return { name, num: number(num), size: clamp(pow * 0.7 - spd * 0.3 + part(name, 4) * 0.5 - 0.1, -1, 1), bat: { pow, eye, spd, weak: WEAK[Math.floor(part(name, 1) * 4)], left: l === 'L', say: `2026년 타율 ${avg}, ${+sb > 15 && +hr < 20 ? `도루 ${sb}개` : `홈런 ${hr}개`}` } };
}
function hurler(s, start) {
  const [num, name, era, inn, form, kmh, arms, l] = s.split(' '), v = +kmh; return { name, num: number(num), size: part(name, 4) * 1.4 - 0.2, arm: { form: 'Pitch_' + form, kmh: v, lim: start ? 95 : v > 2 ? 30 : 42, left: l === 'L' || undefined, arms: arms.split(','), say: `2026년 평균자책점 ${era}, ${inn}이닝` } };
}
// 타순: 발과 맞히는 솜씨가 좋은 선수가 앞, 힘센 선수가 가운데
function orderOf(bats) {
  const L = Object.keys(bats).map(Number), take = (f) => { const i = L.sort((a, b) => f(bats[b]) - f(bats[a]) || a - b)[0]; L.splice(0, 1); return i; }, one = take((b) => b.spd * 1.1 + b.eye * 0.7), two = take((b) => b.eye + b.spd * 0.4), four = take((b) => b.pow + b.eye * 0.2), three = take((b) => b.pow + b.eye), five = take((b) => b.pow); return [one, two, three, four, five, ...L.sort((a, b) => bats[b].pow + bats[b].eye - bats[a].pow - bats[a].eye || a - b)];
}
const memo = {};
// 한 구단의 선수단. turn: 몇 번째로 만나나(선발 투수가 다섯 명 가운데 바뀜). 번호 i는 roster.js와 같음
export function squadOf(id, turn = 0) {
  const S = SQUAD[id] || SQUADS[id], n = ((turn % S.start.length) + S.start.length) % S.start.length; if (memo[id + n]) return memo[id + n];
  const B = S.bat.map((s, i) => hitter(s, i, FAR[id]?.land)), P = [hurler(S.start[n], true), ...S.pen.map((s) => hurler(s))], bats = {}; B.forEach((b, i) => { bats[i + 1] = b.bat; }); bats[0] = { pow: -0.8, eye: -0.8, spd: 0, weak: 'slow', left: false };
  const { 0: _, ...nine } = bats, all = [P[0], ...B, ...P.slice(1)]; return (memo[id + n] = { list: all.map(({ name, num }) => ({ name, num })), bats, order: orderOf(nine), staff: { 0: P[0].arm, 10: P[1].arm, 11: P[2].arm, 12: P[3].arm }, size: all.map((x) => x.size) });
}
// 그 구단의 모든 선수: { name, i(명단의 번호), turn(선발이면 몇째) }
export const everyone = (id) => { const L = squadOf(id).list.map((x, i) => ({ ...x, i, turn: 0 })); for (let t = 1; t < (SQUAD[id] || SQUADS[id]).start.length; t++) L.push({ ...squadOf(id, t).list[0], i: 0, turn: t }); return L; };
// 타석에 서는 모습은 선수마다 정해져 있음
export const swingOf = (name) => { const u = part(name, 9); return u < 0.3 ? 'Swing_A' : u < 0.58 ? 'Swing_B' : u < 0.86 ? 'Swing_C' : 'Swing_Low'; };
export const toneOf = (name) => Math.floor(part(name, 6) * 5);
