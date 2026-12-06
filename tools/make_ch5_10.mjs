// 기본 5~10장 문제 만들기: 아래 표 → 판정 엔진·플레이 시간표로 정답을 계산해 data/courses/basic/ch05~10.json에 씀.
// want(원하는 정답)와 다르면 멈춤 → 타구 값을 고쳐 다시 돌림.  실행: node tools/make_ch5_10.mjs
import fs from 'node:fs';
import { answerFor } from '../src/app/judge.js';

const play = (o) => ({ type: 'play', ...o });
const C = {};
C[5] = { title: '삼진·뜬공·땅볼 아웃', intro: '타자가 아웃되는 세 가지 길을 살펴봐요: 삼진, 뜬공이 잡힘, 땅볼을 1루로 던져 잡음.', qs: [
  { type: 'pitch', state: { balls: 1, strikes: 2 }, pitch: 'strike', ask: '2스트라이크에서 타자가 치지 않았는데, 공이 스트라이크 존을 지나 포수 글러브에 들어갔어요.', want: '삼진 아웃',
    show: { x: 0.05, z: 0.8 }, rule: '5.09(a)(2)', explain: '스트라이크가 3개가 되면 삼진 아웃이에요. 치지 않아도(루킹 삼진) 존을 지나면 스트라이크예요.' },
  play({ spec: { state: { outs: 0 }, hit: { speed: 38, angle: 32, spray: 45, rpm: 2200 }, field: { by: 8, air: true } }, answer: 'call', focus: 'B', want: '아웃',
    ask: '높이 뜬 공을 중견수가 땅에 떨어지기 전에 잡았어요. 타자는?', rule: '5.09(a)(1)', explain: '친 공을 땅에 닿기 전에 잡으면 타자는 아웃이에요(뜬공 아웃).' }),
  play({ spec: { state: { outs: 0 }, hit: { speed: 22, angle: 70, spray: -10, rpm: 3000 }, field: { by: 3, air: true } }, answer: 'call', focus: 'B', want: '아웃',
    ask: '파울 지역으로 뜬 공을 1루수가 땅에 닿기 전에 잡았어요. 파울인데도…?', rule: '5.09(a)(1)', explain: '파울 지역이라도 땅에 닿기 전에 잡으면 아웃이에요.' }),
  play({ spec: { state: { outs: 0 }, hit: { speed: 36, angle: -6, spray: 68, rpm: -1000 }, field: { by: 6 }, throws: [1] }, answer: 'call', focus: 'B', want: '아웃',
    ask: '땅볼을 유격수가 잡아 1루로 던졌어요. 타자는?', rule: '5.09(a)(10)', explain: '타자가 1루에 닿기 전에 공을 든 1루수가 베이스를 밟으면 아웃이에요.' }),
  play({ spec: { state: { outs: 0 }, hit: { speed: 4, angle: -20, spray: 80, rpm: 0 }, field: { by: 5 }, throws: [1] }, answer: 'call', focus: 'B', want: '세이프',
    ask: '아주 느린 땅볼! 3루수가 달려와 잡아 1루로 던졌어요. 타자는?', rule: '5.09(a)(10)', explain: '타자가 공보다 먼저 1루를 밟았어요. 세이프(내야안타)예요.' }),
  play({ spec: { state: { outs: 0 }, hit: { speed: 34, angle: 28, spray: 75, rpm: 2000 }, field: { by: 7, air: true, drop: true } }, answer: 'call', focus: 'B', want: '세이프',
    ask: '좌익수가 뜬공을 잡으려다 놓쳐서 공이 땅에 떨어졌어요. 타자는?', rule: '5.09(a)(1)', explain: '땅에 닿기 전에 잡지 못하면 뜬공 아웃이 아니에요. 타자는 1루까지 갔어요.' }),
  { type: 'pitch', state: { balls: 0, strikes: 2, outs: 0 }, pitch: 'strike', opts: { thirdStrikeCaught: false }, ask: '세 번째 스트라이크를 포수가 놓쳤어요(1루는 비어 있음). 어떻게 될까요?', want: '타자가 1루로 뛸 수 있어요',
    show: { x: 0.1, z: 0.6, dropped: true }, rule: '5.05(a)(2)', explain: '3번째 스트라이크를 포수가 못 잡으면, 1루가 비었거나 2아웃일 때 타자가 1루로 뛸 수 있어요(낫아웃). 1루로 공이 먼저 가면 아웃이에요.' },
  { type: 'pitch', state: { balls: 0, strikes: 2, outs: 0, bases: [1, 0, 0] }, pitch: 'strike', opts: { thirdStrikeCaught: false }, ask: '이번엔 1루에 주자가 있고 0아웃이에요. 세 번째 스트라이크를 포수가 또 놓쳤어요.', want: '삼진 아웃',
    show: { x: 0.1, z: 0.6, dropped: true }, rule: '5.09(a)(3)', explain: '1루에 주자가 있고 2아웃이 아니면 낫아웃이 없어요. 그냥 삼진 아웃이에요.' },
] };
C[6] = { title: '안타·진루·득점', intro: '타자가 살아 나가면(안타) 주자들은 앞으로 달려요. 주자가 홈을 밟으면 1점!', qs: [
  play({ spec: { state: { outs: 0, bases: [0, 1, 0] }, hit: { speed: 38, angle: 16, spray: 55, rpm: 1500 }, field: { by: 7 }, throws: [4], runners: { 2: { to: 4 }, B: 1 } }, answer: 'runs', want: '1점',
    ask: '2루 주자가 있을 때 왼쪽 외야로 안타! 2루 주자는 홈까지 달렸어요. 몇 점?', rule: '5.08(a)', explain: '주자가 공보다 먼저 홈을 밟아 1점이 났어요.' }),
  play({ spec: { state: { outs: 1, bases: [1, 1, 1] }, hit: { speed: 47, angle: 28, spray: 40, rpm: 2400 }, field: { by: 8 } }, answer: 'runs', want: '4점',
    ask: '주자가 꽉 찬 만루에서 공이 담장을 넘어갔어요(홈런)! 몇 점?', rule: '5.05(a)(5)', explain: '홈런은 타자와 모든 주자가 홈까지 돌아와요. 만루 홈런은 4점!' }),
  play({ spec: { state: { outs: 0, bases: [1, 0, 0] }, hit: { speed: 41, angle: 14, spray: 22, rpm: 1500 }, field: { by: 9 }, runners: { 1: { to: 3 }, B: 2 } }, answer: 'bases', want: '2·3루',
    ask: '1루 주자가 있을 때 오른쪽 외야 깊숙이 안타! 1루 주자는 3루까지, 타자는 2루까지 갔어요. 주자는 어디에?', rule: '5.06', explain: '주자는 공이 오기 전에 갈 수 있는 만큼 갈 수 있어요. 2루·3루에 주자가 있어요.' }),
  play({ spec: { state: { outs: 0, bases: [1, 0, 0] }, hit: { speed: 36, angle: 9, spray: 48, rpm: 1400 }, field: { by: 8 }, runners: { 1: { to: 2 }, B: 1 } }, answer: 'bases', want: '1·2루',
    ask: '1루 주자가 있을 때 가운데로 안타. 주자는 한 베이스씩 갔어요. 주자는 어디에?', rule: '5.06', explain: '1루 주자는 2루로, 타자는 1루로: 1·2루예요.' }),
  play({ spec: { state: { outs: 0, bases: [1, 0, 0] }, hit: { speed: 40, angle: 41, spray: 20, rpm: 1800 }, field: { by: 9 } }, answer: 'bases', want: '2·3루',
    ask: '1루 주자가 있을 때 공이 땅에 한 번 튄 뒤 담장을 넘어갔어요(그라운드 룰 더블). 주자는?', rule: '5.05(a)(6)', explain: '튄 공이 담장을 넘으면 타자는 2루, 주자들은 2개 베이스씩 가요. 1루 주자는 3루까지(홈은 못 가요).' }),
  play({ spec: { state: { outs: 1, bases: [1, 1, 1] }, hit: { speed: 38, angle: 9, spray: 60, rpm: 1400 }, field: { by: 7 }, runners: { 3: { to: 4 }, 2: { to: 4 }, 1: { to: 2 }, B: 1 } }, answer: 'runs', want: '2점',
    ask: '만루에서 왼쪽 외야 안타. 3루 주자와 2루 주자가 홈까지 달렸어요. 몇 점?', rule: '5.08(a)', explain: '홈을 밟은 주자 2명 = 2점이에요.' }),
  play({ spec: { state: { outs: 2, bases: [0, 0, 1] }, hit: { speed: 36, angle: -6, spray: 68, rpm: -1000 }, field: { by: 6 }, throws: [1], runners: { 3: { to: 4 } } }, answer: 'runs', want: '0점',
    ask: '2아웃 3루. 땅볼이 유격수에게 갔고 3루 주자는 홈을 밟았어요. 그런데 타자가 1루에서 아웃! 몇 점?', rule: '5.08(a)', explain: '세 번째 아웃이 "타자가 1루에 닿기 전 아웃"이면 그 사이 홈을 밟아도 점수가 안 돼요.' }),
  play({ spec: { state: { outs: 1, bases: [0, 1, 0] }, hit: { speed: 38, angle: 8, spray: 55, rpm: 1400 }, field: { by: 7 }, throws: [4], runners: { 2: { to: 4 }, B: 1 } }, answer: 'outs', want: '2아웃',
    ask: '1아웃 2루에서 안타. 2루 주자가 홈으로 달렸는데 좌익수의 송구가 먼저 와서 태그! 지금 아웃은?', rule: '5.09(b)(4)', explain: '주자가 홈에서 태그 아웃 → 1아웃에서 2아웃이 됐어요.' }),
] };
C[7] = { title: '볼넷·몸에 맞는 공', intro: '볼 4개(볼넷)나 몸에 맞는 공이면 타자는 그냥 1루로 가요. 밀려나는 주자만 한 베이스씩!', qs: [
  { type: 'pitch', state: { balls: 3, strikes: 1 }, pitch: 'ball', answer: 'bases', ask: '3볼에서 또 볼! 주자는 어디에 있을까요?', want: '1루', show: { x: 0.45, z: 0.7 }, rule: '5.05(b)(1)', explain: '볼이 4개면 볼넷: 타자는 1루로 가요.' },
  { type: 'pitch', state: { balls: 3, strikes: 0, bases: [1, 0, 0] }, pitch: 'ball', answer: 'bases', ask: '1루에 주자가 있을 때 볼넷. 주자는?', want: '1·2루', show: { x: -0.5, z: 0.9 }, rule: '5.06(b)(3)', explain: '타자가 1루로 오니 1루 주자는 밀려서 2루로 가요.' },
  { type: 'pitch', state: { balls: 3, strikes: 2, bases: [0, 1, 0] }, pitch: 'ball', answer: 'bases', ask: '2루에만 주자가 있을 때 볼넷. 2루 주자도 갈까요?', want: '1·2루', show: { x: 0.5, z: 0.6 }, rule: '5.06(b)(3)', explain: '1루가 비어 있으니 2루 주자는 밀려나지 않아요. 그대로 2루, 타자는 1루.' },
  { type: 'pitch', state: { balls: 3, strikes: 1, bases: [1, 0, 1] }, pitch: 'ball', answer: 'bases', ask: '1루·3루에 주자가 있을 때 볼넷. 주자는?', want: '만루', show: { x: 0.0, z: 1.3 }, rule: '5.06(b)(3)', explain: '1루 주자는 밀려 2루로, 3루 주자는 밀리지 않아 그대로: 만루가 돼요.' },
  { type: 'pitch', state: { balls: 3, strikes: 1, bases: [1, 1, 1] }, pitch: 'ball', answer: 'runs', ask: '만루에서 볼넷! 몇 점이 날까요?', want: '1점', show: { x: -0.45, z: 0.5 }, rule: '5.06(b)(3)', explain: '모두 한 베이스씩 밀려서 3루 주자가 홈을 밟아요: 밀어내기 1점.' },
  { type: 'hbp', hbp: { swung: false, inZone: false, triedToAvoid: true }, ask: '타자가 피하려 했는데 공이 팔에 맞았어요(존 밖, 스윙 안 함).', want: '몸에 맞는 공: 타자 1루로', show: { avoid: true }, rule: '5.05(b)(2)', explain: '피하려 했는데 맞으면 몸에 맞는 공: 타자는 1루로 가요.' },
  { type: 'hbp', hbp: { swung: true, inZone: false, triedToAvoid: true }, ask: '타자가 스윙하다가 공이 손에 맞았어요.', want: '스트라이크', show: { swing: true }, rule: '5.05(b)(2)', explain: '스윙했으면 몸에 맞아도 스트라이크예요.' },
  { type: 'hbp', hbp: { swung: false, inZone: false, triedToAvoid: false }, ask: '공이 오는데 타자가 피하지 않고 일부러 몸을 내밀었어요.', want: '볼(1루로 못 감)', show: { lean: true }, rule: '5.05(b)(2)', explain: '피하려 하지 않으면 1루로 갈 수 없고 볼이 돼요.' },
] };
C[8] = { title: '포스 아웃과 태그 아웃', intro: '뒤에서 밀려나는 주자(포스)는 베이스만 밟아도 아웃, 밀려나지 않는 주자는 몸에 태그해야 아웃!', qs: [
  play({ spec: { state: { outs: 0, bases: [1, 0, 0] }, hit: { speed: 36, angle: -6, spray: 68, rpm: -1000 }, field: { by: 6 }, throws: [2], runners: { 1: { to: 2 }, B: 1 } }, answer: 'how', focus: 1, want: '포스 아웃: 공을 가지고 베이스만 밟으면 돼요',
    ask: '1루 주자가 있을 때 땅볼. 1루 주자를 2루에서 아웃시키려면?', rule: '정의: 포스 플레이', explain: '타자가 1루로 오니 1루 주자는 꼭 2루로 가야 해요(포스). 공을 든 수비가 2루를 밟으면 아웃.' }),
  play({ spec: { state: { outs: 0, bases: [0, 1, 0] }, hit: { speed: 36, angle: -6, spray: 68, rpm: -1000 }, field: { by: 6 }, throws: [3], runners: { 2: { to: 3 }, B: 1 } }, answer: 'how', focus: 2, want: '태그 아웃: 공을 든 손(글러브)으로 주자를 건드려야 해요',
    ask: '2루에만 주자가 있을 때 땅볼. 2루 주자가 3루로 달려요. 3루에서 아웃시키려면?', rule: '정의: 태그', explain: '1루가 비어 있어서 2루 주자는 꼭 갈 필요가 없어요(포스 아님). 그래서 몸에 태그해야 해요.' }),
  play({ spec: { state: { outs: 0 }, hit: { speed: 36, angle: -6, spray: 68, rpm: -1000 }, field: { by: 6 }, throws: [1] }, answer: 'how', focus: 'B', want: '포스 아웃: 공을 가지고 베이스만 밟으면 돼요',
    ask: '땅볼을 친 타자. 1루에서 타자를 아웃시키려면?', rule: '5.09(a)(10)', explain: '타자는 꼭 1루로 가야 하니 포스: 1루를 먼저 밟으면 아웃.' }),
  play({ spec: { state: { outs: 0, bases: [1, 0, 0] }, hit: { speed: 34, angle: -5, spray: 30, rpm: -900 }, field: { by: 4 }, throws: [2], runners: { 1: { to: 2 }, B: 1 } }, answer: 'call', focus: 1, want: '아웃',
    ask: '2루수가 땅볼을 잡아 2루로 던졌고, 유격수가 공을 받고 2루를 밟았어요. 1루 주자는?', rule: '정의: 포스 아웃', explain: '포스 상황이라 주자보다 먼저 2루를 밟으면 아웃이에요.' }),
  play({ spec: { state: { outs: 0, bases: [0, 1, 0] }, hit: { speed: 18, angle: -6, spray: 35, rpm: -900 }, field: { by: 4 }, throws: [3], runners: { 2: { to: 3 }, B: 1 } }, answer: 'call', focus: 2, want: '세이프',
    ask: '2루 주자가 3루로 달려요. 2루수가 3루로 던졌지만 주자가 먼저 슬라이딩! 주자는?', rule: '정의: 태그', explain: '태그해야 하는 주자가 태그보다 먼저 베이스에 닿았으니 세이프예요.' }),
  play({ spec: { state: { outs: 0, bases: [1, 1, 0] }, hit: { speed: 36, angle: -6, spray: 75, rpm: -1000 }, field: { by: 5 }, throws: [3], runners: { 2: { to: 3 }, 1: { to: 2 }, B: 1 } }, answer: 'how', focus: 2, want: '포스 아웃: 공을 가지고 베이스만 밟으면 돼요',
    ask: '1·2루에서 땅볼. 2루 주자를 3루에서 아웃시키려면?', rule: '정의: 포스 플레이', explain: '1루 주자가 2루로 오니 2루 주자도 밀려서 3루로 가야 해요(포스). 3루만 밟으면 아웃.' }),
  play({ spec: { state: { outs: 0, bases: [0, 0, 1] }, hit: { speed: 18, angle: -6, spray: 25, rpm: -900 }, field: { by: 4 }, throws: [4], runners: { 3: { to: 4 }, B: 1 } }, answer: 'how', focus: 3, want: '태그 아웃: 공을 든 손(글러브)으로 주자를 건드려야 해요',
    ask: '3루에만 주자가 있을 때 땅볼, 3루 주자가 홈으로 달려요. 홈에서 아웃시키려면?', rule: '정의: 태그', explain: '1·2루가 비어 있으니 3루 주자는 밀려나지 않아요. 홈에서 태그해야 아웃.' }),
  play({ spec: { state: { outs: 0, bases: [0, 0, 1] }, hit: { speed: 18, angle: -6, spray: 25, rpm: -900 }, field: { by: 4 }, throws: [4], runners: { 3: { to: 4 }, B: 1 } }, answer: 'call', focus: 3, want: '세이프',
    ask: '방금 그 장면! 2루수가 홈으로 던졌어요. 3루 주자는?', rule: '정의: 태그', explain: '주자가 태그보다 먼저 홈을 밟아서 세이프, 1점!' }),
] };
C[9] = { title: '태그업', intro: '뜬공이 잡히면 주자는 원래 베이스를 다시 밟고(태그업) 나서야 다음 베이스로 달릴 수 있어요.', qs: [
  { type: 'static', ask: '뜬공이 잡혔을 때, 주자는 언제부터 다음 베이스로 달릴 수 있나요?', correct: '수비수가 공에 처음 닿은 순간부터', options: ['공이 높이 뜬 순간부터', '수비수가 공에 처음 닿은 순간부터', '수비수가 공을 다시 던진 뒤부터'],
    want: '수비수가 공에 처음 닿은 순간부터', rule: '정의: 포구(Catch) 원주', explain: '공을 완전히 잡은 순간이 아니라 수비수가 공에 처음 닿은 순간부터 출발할 수 있어요.' },
  play({ spec: { state: { outs: 1, bases: [0, 0, 1] }, hit: { speed: 37, angle: 34, spray: 40, rpm: 2200 }, field: { by: 8, air: true }, throws: [4], runners: { 3: { to: 4, go: 'catch' } } }, answer: 'runs', want: '1점',
    ask: '1아웃 3루, 깊은 뜬공이 잡혔어요. 3루 주자가 잡히는 걸 보고 3루를 밟고 출발(태그업)! 몇 점?', rule: '5.09(b)(5)', explain: '잡힌 뒤에 출발했고, 송구보다 먼저 홈을 밟아 1점(희생플라이)!' }),
  play({ spec: { state: { outs: 1, bases: [0, 0, 1] }, hit: { speed: 37, angle: 34, spray: 40, rpm: 2200 }, field: { by: 8, air: true }, throws: [3], runners: { 3: { to: 4, go: 'early' } } }, answer: 'call', focus: 3, want: '아웃',
    ask: '이번엔 3루 주자가 공이 잡히기 전에 출발해 버렸어요! 수비가 3루로 던졌어요. 주자는?', rule: '5.09(c)(1)', explain: '너무 일찍 떠났으면 원래 베이스로 돌아가야 해요. 공이 먼저 3루에 오면 아웃!' }),
  play({ spec: { state: { outs: 1, bases: [0, 0, 1] }, hit: { speed: 30, angle: 38, spray: 50, rpm: 2400 }, field: { by: 7, air: true }, throws: [4], runners: { 3: { to: 4, go: 'catch' } } }, answer: 'call', focus: 3, want: '아웃',
    ask: '얕은 뜬공을 좌익수가 잡았어요. 3루 주자가 태그업해서 홈으로! 좌익수가 홈으로 던졌어요. 주자는?', rule: '5.09(b)(4)', explain: '얕은 뜬공은 거리가 짧아서 공이 먼저 홈에 와요. 태그 아웃!' }),
  play({ spec: { state: { outs: 0, bases: [0, 1, 0] }, hit: { speed: 39, angle: 33, spray: 20, rpm: 2200 }, field: { by: 9, air: true }, runners: { 2: { to: 3, go: 'catch' } } }, answer: 'bases', want: '3루',
    ask: '2루 주자가 있을 때 오른쪽 깊은 뜬공이 잡혔어요. 2루 주자는 태그업해서 3루로! 주자는?', rule: '5.09(b)(5)', explain: '타자는 뜬공 아웃, 2루 주자는 태그업으로 3루까지: 3루에 주자.' }),
  play({ spec: { state: { outs: 1, bases: [0, 0, 1] }, hit: { speed: 34, angle: 28, spray: 75, rpm: 2000 }, field: { by: 7, air: true, drop: true }, runners: { 3: { to: 4 }, B: 1 } }, answer: 'runs', want: '1점',
    ask: '뜬공을 좌익수가 놓쳤어요! 3루 주자는 다시 밟을 필요 없이 홈으로. 몇 점?', rule: '5.09(b)(5)', explain: '공이 잡히지 않았으면 태그업할 필요가 없어요. 홈을 밟아 1점.' }),
] };
C[10] = { title: '병살과 공수 교대', intro: '한 번의 플레이로 아웃 2개를 잡으면 병살! 아웃이 3개가 되면 공격과 수비가 바뀌어요.', qs: [
  play({ spec: { state: { outs: 0, bases: [1, 0, 0] }, hit: { speed: 36, angle: -6, spray: 68, rpm: -1000 }, field: { by: 6 }, throws: [2, 1], runners: { 1: { to: 2 }, B: 1 } }, answer: 'outs', want: '2아웃',
    ask: '0아웃 1루, 유격수 땅볼 → 2루 → 1루! 지금 아웃은?', rule: '정의: 더블 플레이', explain: '2루에서 1루 주자, 1루에서 타자를 잡아 한 번에 아웃 2개(병살): 2아웃.' }),
  play({ spec: { state: { outs: 1, bases: [1, 0, 0] }, hit: { speed: 36, angle: -6, spray: 68, rpm: -1000 }, field: { by: 6 }, throws: [2, 1], runners: { 1: { to: 2 }, B: 1 } }, answer: 'outs', want: '3아웃(공수 교대)',
    ask: '1아웃 1루에서 똑같이 병살! 이제 어떻게 될까요?', rule: '5.09(e)', explain: '1아웃 + 2개 = 3아웃. 공격과 수비가 바뀌어요(공수 교대).' }),
  play({ spec: { state: { outs: 1, bases: [1, 0, 1] }, hit: { speed: 36, angle: -6, spray: 68, rpm: -1000 }, field: { by: 6 }, throws: [2, 1], runners: { 3: { to: 4 }, 1: { to: 2 }, B: 1 } }, answer: 'runs', want: '0점',
    ask: '1아웃 1·3루, 병살! 그 사이 3루 주자는 홈을 밟았어요. 몇 점?', rule: '5.08(a)', explain: '세 번째 아웃이 포스 아웃(타자 1루 아웃)이라 점수가 인정되지 않아요.' }),
  play({ spec: { state: { outs: 0, bases: [1, 0, 1] }, hit: { speed: 36, angle: -6, spray: 68, rpm: -1000 }, field: { by: 6 }, throws: [2, 1], runners: { 3: { to: 4 }, 1: { to: 2 }, B: 1 } }, answer: 'runs', want: '1점',
    ask: '0아웃 1·3루, 병살! 3루 주자는 홈을 밟았어요. 몇 점?', rule: '5.08(a)', explain: '병살로 2아웃이 됐을 뿐 3아웃이 아니니까 홈을 밟은 1점은 인정돼요.' }),
  play({ spec: { state: { outs: 0, bases: [1, 1, 0] }, hit: { speed: 36, angle: -6, spray: 68, rpm: -1000 }, field: { by: 6 }, throws: [2, 1], runners: { 2: { to: 3 }, 1: { to: 2 }, B: 1 } }, answer: 'bases', want: '3루',
    ask: '0아웃 1·2루, 병살(2루 → 1루). 2루 주자는 3루까지 갔어요. 주자는 어디에?', rule: '정의: 더블 플레이', explain: '1루 주자와 타자가 아웃, 2루 주자만 3루에 남았어요.' }),
  play({ spec: { state: { outs: 2, bases: [0, 1, 0] }, hit: { speed: 38, angle: 32, spray: 45, rpm: 2200 }, field: { by: 8, air: true } }, answer: 'outs', want: '3아웃(공수 교대)',
    ask: '2아웃 2루, 뜬공이 잡혔어요. 이제?', rule: '5.09(e)', explain: '세 번째 아웃! 공수 교대예요. 2루 주자는 다음 공격 때 다시 처음부터.' }),
  { type: 'choice', fn: 'nextBatting', input: { half: 'top', outs: 3 }, labels: { away: '원정 팀', home: '홈 팀' }, ask: '1회 초에 아웃이 3개가 됐어요. 이제 어느 팀이 공격할까요?', want: '홈 팀', rule: '5.09(e)', explain: '초가 끝나면 말: 홈 팀이 공격해요.' },
  { type: 'choice', fn: 'nextBatting', input: { half: 'bottom', outs: 3 }, labels: { away: '원정 팀', home: '홈 팀' }, ask: '1회 말에 아웃이 3개가 됐어요. 다음은?', want: '원정 팀', rule: '5.09(e)', explain: '말이 끝나면 다음 회 초: 원정 팀이 공격해요.' },
] };

let bad = 0;
for (const [n, ch] of Object.entries(C)) {
  const questions = ch.qs.map((q, i) => {
    const { want, ...rest } = q;
    const a = answerFor(+n, rest);
    const ok = a.correct === want && a.options.includes(want);
    if (!ok) bad++;
    const p = a.plan;
    const info = p ? ` catch ${p.catch.by}@${p.catch.t.toFixed(2)} ${p.throws.map((t) => `${t.to}:${t.call}(${t.tArr.toFixed(2)} vs ${isFinite(t.runnerT) ? t.runnerT.toFixed(2) : '-'})`).join(' ')} runs ${p.result.runs}` : '';
    console.log(`${ok ? 'ok ' : 'XX '} ${n}-${i + 1} ${a.correct} [${a.options.join(' / ')}]${info}`);
    return { ...rest, expect: a.correct };
  });
  fs.writeFileSync(new URL(`../data/courses/basic/ch${String(n).padStart(2, '0')}.json`, import.meta.url), JSON.stringify({ chapter: +n, title: ch.title, intro: ch.intro, questions }, null, 1));
}
if (bad) { console.error(bad, '문제가 원하는 정답과 다름'); process.exit(1); }
