// 심화 11~16장 문제 만들기: 아래 표 → 판정 엔진으로 정답 계산 → data/courses/advanced/chNN.json.
// want(원하는 정답)와 다르면 멈춤.  실행: node tools/make_adv.mjs
import fs from 'node:fs';
import { answerFor } from '../src/app/judge.js';
import { planPlay } from '../src/play/plan.js';
import * as CH from './choreo_lib.mjs';

const rule = (fn, o) => ({ type: 'rule', fn, ...o });
const POP_SS = { speed: 24, angle: 72, spray: 62, rpm: 3200 };       // 유격수 쪽 높이 뜬 공
const LINER_2B = { speed: 34, angle: 9, spray: 30, rpm: 1200 };
const IFF = { batter_out: '인필드 플라이! 타자 아웃', not_infield_fly: '인필드 플라이 아님' };
const OS = { out: '아웃', safe: '세이프' };
const C = {};
C[11] = { title: '인필드 플라이', intro: '주자 1·2루(또는 만루)에 아웃이 0·1개일 때 내야에 높이 뜬 공은, 잡든 놓치든 타자가 아웃이에요. 수비가 일부러 공을 떨어뜨려 병살을 잡는 꾀를 막는 규칙이에요.', qs: [
  rule('infieldFly', { state: { outs: 0, bases: [1, 1, 0] }, input: { outs: 0, bases: [1, 1, 0] }, scene: { state: { outs: 0, bases: [1, 1, 0] }, hit: POP_SS, field: { by: 6, air: true } },
    labels: IFF, want: IFF.batter_out, ask: '0아웃 1·2루, 유격수 앞에 높이 뜬 공! 심판은 무엇을 선언할까요?', rule: '정의: 인필드 플라이, 5.09(a)(5)',
    explain: '0·1아웃, 1·2루, 내야수가 보통으로 잡을 수 있는 페어 뜬공 → 인필드 플라이. 공이 떠 있는 동안 심판이 손을 들어 선언해요.' }),
  rule('infieldFly', { state: { outs: 0, bases: [1, 1, 0] }, input: { outs: 0, bases: [1, 1, 0] }, scene: { state: { outs: 0, bases: [1, 1, 0] }, hit: POP_SS, field: { by: 6, air: true, drop: true } },
    labels: { batter_out: '그래도 아웃', not_infield_fly: '살아서 1루로' }, want: '그래도 아웃', ask: '방금 그 공을 유격수가 놓쳤어요! 타자는?', rule: '5.09(a)(5)',
    explain: '인필드 플라이가 선언되면 공을 놓쳐도 타자는 이미 아웃이에요. 주자들은 밀려나지 않으니 그대로 있어도 돼요.' }),
  rule('infieldFly', { state: { outs: 2, bases: [1, 1, 0] }, input: { outs: 2, bases: [1, 1, 0] }, scene: { state: { outs: 2, bases: [1, 1, 0] }, hit: POP_SS, field: { by: 6, air: true } },
    labels: IFF, want: IFF.not_infield_fly, ask: '이번엔 2아웃 1·2루에서 똑같은 뜬공. 인필드 플라이일까요?', rule: '정의: 인필드 플라이',
    explain: '2아웃이면 공을 떨어뜨려도 병살로 이득을 볼 수 없어요(어차피 1아웃만 더 잡으면 끝). 그래서 인필드 플라이가 없어요.' }),
  rule('infieldFly', { state: { outs: 0, bases: [1, 0, 1] }, input: { outs: 0, bases: [1, 0, 1] }, scene: { state: { outs: 0, bases: [1, 0, 1] }, hit: POP_SS, field: { by: 6, air: true } },
    labels: IFF, want: IFF.not_infield_fly, ask: '0아웃 1·3루에서 내야 뜬공. 인필드 플라이일까요?', rule: '정의: 인필드 플라이',
    explain: '1·3루는 2루가 비어 있어서, 공을 떨어뜨려도 포스로 두 명을 잡기 어려워요. 1·2루 또는 만루일 때만 인필드 플라이예요.' }),
  rule('infieldFly', { state: { outs: 1, bases: [1, 1, 1] }, input: { outs: 1, bases: [1, 1, 1], ball: { liner: true } }, scene: { state: { outs: 1, bases: [1, 1, 1] }, hit: LINER_2B, field: { by: 4, air: true } },
    labels: IFF, want: IFF.not_infield_fly, ask: '1아웃 만루, 2루수 쪽으로 빠르게 낮게 날아간 직선타(라이너)! 인필드 플라이일까요?', rule: '정의: 인필드 플라이(라이너 제외)',
    explain: '라이너(직선타)와 번트는 인필드 플라이가 아니에요. 높이 떠서 수비가 여유 있게 기다릴 수 있는 공에만 적용해요.' }),
  { type: 'static', ask: '인필드 플라이 규칙은 왜 생겼을까요?', options: ['타자가 공을 세게 치게 하려고', '수비가 일부러 공을 떨어뜨려 한 번에 두 명을 잡는 꾀를 막으려고', '경기를 빨리 끝내려고'],
    correct: '수비가 일부러 공을 떨어뜨려 한 번에 두 명을 잡는 꾀를 막으려고', want: '수비가 일부러 공을 떨어뜨려 한 번에 두 명을 잡는 꾀를 막으려고', rule: '정의: 인필드 플라이',
    explain: '뜬공이면 주자들은 베이스에 머물러요. 수비가 일부러 떨어뜨리면 주자들이 갑자기 밀려나 병살을 당해요. 이 불공평함을 막는 규칙이에요.' },
] };
C[12] = { title: '낫아웃·폭투·포일', intro: '세 번째 스트라이크를 포수가 못 잡으면 타자가 1루로 뛸 수 있을 때가 있어요(낫아웃). 투구가 뒤로 빠지면 주자들은 스스로 판단해 달려요.', qs: [
  { type: 'pitch', state: { balls: 1, strikes: 2, outs: 2, bases: [1, 1, 1] }, pitch: 'strike', opts: { thirdStrikeCaught: false }, show: { x: 0.0, z: 0.55, dropped: true },
    want: '타자가 1루로 뛸 수 있어요', ask: '2아웃 만루, 세 번째 스트라이크를 포수가 놓쳤어요. 1루에 주자가 있는데도…?', rule: '5.05(a)(2)',
    explain: '2아웃이면 1루에 주자가 있어도 낫아웃으로 뛸 수 있어요. 이때는 모두 밀려나니 포수가 홈을 밟기만 해도 아웃(포스)이에요.' },
  { type: 'pitch', state: { balls: 0, strikes: 2, outs: 1, bases: [1, 0, 0] }, pitch: 'strike', opts: { thirdStrikeCaught: false }, show: { x: 0.1, z: 0.6, dropped: true },
    want: '삼진 아웃', ask: '1아웃 1루에서 세 번째 스트라이크를 포수가 놓쳤어요. 타자는?', rule: '5.09(a)(3)',
    explain: '2아웃이 아니고 1루에 주자가 있으면 낫아웃이 없어요(일부러 놓쳐 병살을 잡는 꾀 방지). 그냥 삼진이에요.' },
  { type: 'pitch', state: { balls: 2, strikes: 2, outs: 0, bases: [0, 1, 0] }, pitch: 'strike', opts: { thirdStrikeCaught: false }, show: { x: -0.1, z: 0.5, dropped: true },
    want: '타자가 1루로 뛸 수 있어요', ask: '0아웃 2루(1루는 빔), 세 번째 스트라이크가 땅에 튀었어요. 타자는?', rule: '5.05(a)(2)',
    explain: '1루가 비어 있으면 아웃 수와 상관없이 낫아웃으로 뛸 수 있어요. 포수가 타자를 태그하거나 1루로 먼저 던지면 아웃.' },
  { type: 'static', ask: '포수가 보통으로 잡을 수 있었던 공을 놓쳐서 주자가 다음 루로 갔어요. 이걸 뭐라고 할까요?', options: ['폭투', '포일', '보크'],
    correct: '포일', want: '포일', rule: '정의: 포일·폭투',
    explain: '포수가 잡을 수 있었는데 놓치면 포일(포수 실수), 너무 높거나 낮아서 보통으로 못 잡는 공이면 폭투(투수 책임)예요.' },
  rule('pitchOutOfPlay', { state: { outs: 1, bases: [0, 1, 0] }, input: { state: { outs: 1, bases: [0, 1, 0] } }, answer: 'bases',
    want: '3루', ask: '1아웃 2루. 투구가 포수 뒤로 빠져 더그아웃(볼데드 지역)으로 들어갔어요. 주자는?', rule: '5.06(b)(4)(H)',
    explain: '투구가 관중석·더그아웃으로 들어가면 모든 주자에게 1베이스가 주어져요. 2루 주자는 3루로.' }),
  { type: 'static', ask: '폭투로 공이 뒤로 빠진 사이 1루 주자가 2루로 뛰었는데, 포수가 빨리 주워 던져 태그했어요. 주자는?', options: ['아웃(스스로 위험을 안고 뛴 것)', '세이프(폭투면 무조건 한 베이스)', '다시 1루로 돌아감'],
    correct: '아웃(스스로 위험을 안고 뛴 것)', want: '아웃(스스로 위험을 안고 뛴 것)', rule: '정의: 폭투, 5.06(b)',
    explain: '폭투·포일은 공이 살아 있어요(볼인플레이). 주자가 달리는 건 자유지만 태그되면 아웃이에요.' },
] };
C[13] = { title: '도루·견제·보크', intro: '주자는 투수가 던질 때 다음 루로 훔쳐 달릴 수 있어요(도루). 투수가 주자를 속이는 반칙 동작을 하면 보크로 모든 주자가 한 베이스씩 가요.', qs: [
  rule('steal', { state: { outs: 0, bases: [1, 0, 0] }, input: { tagT: 3.21, runnerT: 3.38 }, labels: OS, want: '아웃',
    ask: '1루 주자가 2루로 도루! 느린 화면에서 주자의 발과 유격수의 글러브(태그) 중 무엇이 먼저 닿는지 보세요.', rule: '5.09(b)(4)',
    explain: '도루하는 주자는 밀려나는 게 아니라서 태그해야 아웃이에요. 태그가 더 빨랐으니 아웃.' }),
  rule('steal', { state: { outs: 0, bases: [1, 0, 0] }, input: { tagT: 3.45, runnerT: 3.30 }, labels: OS, want: '세이프',
    ask: '이번엔 투수가 공을 조금 늦게 던졌어요. 다시 도루! 결과는?', rule: '정의: 도루',
    explain: '주자가 태그보다 먼저 베이스에 닿았어요. 도루 성공! 도루는 투수의 동작을 잘 읽는 게 핵심이에요.' }),
  { type: 'static', ask: '도루하는 주자를 아웃시키려면 수비는 어떻게 해야 할까요?', options: ['공을 가지고 베이스만 밟으면 돼요', '공을 든 손(글러브)으로 주자를 태그해야 해요', '공을 주자보다 먼저 홈으로 던져야 해요'],
    correct: '공을 든 손(글러브)으로 주자를 태그해야 해요', want: '공을 든 손(글러브)으로 주자를 태그해야 해요', rule: '정의: 포스 플레이·태그',
    explain: '도루는 주자가 스스로 달리는 것이라 포스가 아니에요. 그래서 꼭 태그해야 해요.' },
  rule('balk', { state: { balls: 1, strikes: 1, outs: 0, bases: [1, 0, 0] }, input: { state: { balls: 1, strikes: 1, outs: 0, bases: [1, 0, 0] } }, answer: 'bases',
    want: '2루', ask: '1루 주자가 있을 때 투수가 던지는 척하다 멈췄어요(보크)! 주자는 어디로?', rule: '6.02(a), 5.06(b)(3)(A)',
    explain: '보크면 모든 주자가 한 베이스씩 가요. 1루 주자는 2루로. 타자의 볼카운트는 그대로예요.' }),
  rule('balk', { state: { outs: 1, bases: [0, 0, 1] }, input: { state: { outs: 1, bases: [0, 0, 1] } }, answer: 'runs',
    want: '1점', ask: '3루에 주자가 있을 때 투수가 투구판을 밟은 채 공을 떨어뜨렸어요(보크). 몇 점?', rule: '6.02(a)',
    explain: '보크로 3루 주자가 홈으로 들어와 1점이에요. 그래서 3루에 주자가 있을 때 투수는 특히 조심해요.' }),
  rule('balk', { state: { balls: 2, strikes: 1, outs: 0 }, input: { state: { balls: 2, strikes: 1, outs: 0 } }, answer: 'count', pool: ['2볼 1스트라이크', '3볼 1스트라이크', '2볼 2스트라이크', '볼넷'],
    want: '3볼 1스트라이크', ask: '주자가 없을 때, 투수가 타자가 아직 준비하지 않았는데 재빨리 공을 던졌어요(퀵 피치). 2볼 1스트라이크에서 어떻게 될까요?', rule: '6.02(b)',
    explain: '주자가 없으면 보크가 아니라 반칙 투구예요. 타자가 준비하기 전에 던진 공은 볼 하나가 더해져 3볼 1스트라이크. (던지는 척하다 멈춘 것은 투구가 아니라서 볼이 아니에요.)' }),
] };
C[14] = { title: '방해: 타격방해·수비방해·주루방해', intro: '경기 중 누군가 상대를 막으면 방해예요. 포수가 타자를 막으면 타격방해, 주자가 수비를 막으면 수비방해, 수비가 주자를 막으면 주루방해!', qs: [
  rule('catcherInterference', { state: { outs: 0, bases: [1, 0, 0] }, input: { state: { outs: 0, bases: [1, 0, 0] } }, answer: 'bases',
    want: '1·2루', ask: '1루 주자가 있을 때 타자의 방망이가 스윙하다 포수 미트에 닿았어요(타격방해). 주자는?', rule: '6.01(c), 5.05(b)(3)',
    explain: '타격방해면 타자는 1루로 가요. 1루 주자는 밀려서 2루로: 1·2루.' }),
  rule('catcherInterference', { state: { outs: 1, bases: [0, 0, 1] }, input: { state: { outs: 1, bases: [0, 0, 1] } }, answer: 'bases',
    want: '1·3루', ask: '3루에만 주자가 있을 때 타격방해. 3루 주자도 홈으로 갈까요?', rule: '5.05(b)(3)',
    explain: '밀려나는 주자만 진루해요. 3루 주자는 밀리지 않으니 그대로: 1·3루.' }),
  rule('runnerHitByBall', { state: { outs: 0, bases: [0, 1, 0] }, input: {}, labels: { runner_out: '주자 아웃, 타자는 1루', play_on: '그냥 계속 플레이' },
    want: '주자 아웃, 타자는 1루', ask: '2루 주자가 3루로 달리다가, 유격수 앞으로 굴러가던 땅볼에 맞았어요.', rule: '5.09(b)(7)',
    explain: '페어 타구가 내야수를 지나기 전에 주자에게 맞으면 그 주자는 아웃, 볼데드예요. 타자는 안타로 1루에 가요.' }),
  rule('runnerHitByBall', { state: { outs: 0, bases: [0, 1, 0] }, input: { passedInfielder: true }, labels: { runner_out: '주자 아웃, 타자는 1루', play_on: '그냥 계속 플레이' },
    want: '그냥 계속 플레이', ask: '이번엔 땅볼이 유격수 옆을 빠져나간 뒤 그 뒤에 있던 주자에게 맞았어요.', rule: '5.09(b)(7) 예외',
    explain: '공이 내야수를 지나간 뒤 다른 수비수가 잡을 기회가 없었다면 주자 잘못이 아니에요. 플레이는 계속돼요.' }),
  rule('obstruction', { state: { outs: 1, bases: [0, 1, 0] }, input: { playOnRunner: true }, labels: { dead_award_one_base: '볼데드, 주자에게 한 베이스', play_on_award_judged: '플레이 계속, 끝나고 심판이 판단' },
    want: '볼데드, 주자에게 한 베이스', ask: '2루 주자를 런다운(앞뒤로 몰기) 하던 중, 공을 갖지 않은 3루수가 주자의 길을 몸으로 막았어요(주루방해).', rule: '6.01(h)(1)',
    explain: '주자에게 플레이가 이뤄지던 중 주루방해면 곧바로 볼데드, 그 주자는 적어도 한 베이스(3루)를 받아요.' }),
  rule('runnerInterference', { state: { outs: 0, bases: [1, 0, 0] }, input: { intentional: true }, labels: { runner_out: '주자 아웃(수비방해)', no_call: '아무 일 없음' },
    want: '주자 아웃(수비방해)', ask: '1루 주자가 2루로 달리다가, 땅볼을 잡으려는 2루수와 부딪혔어요.', rule: '6.01(a)(10)',
    explain: '공을 처리하려는 수비수를 막으면 수비방해: 그 주자는 아웃이에요.' }),
] };
C[15] = { title: '베이스 밟기·어필·오버런', intro: '주자는 베이스를 순서대로 밟아야 해요. 밟지 않고 지나가면 수비가 "어필"해서 아웃을 받을 수 있어요. 1루는 지나쳐 달려도 괜찮아요(오버런).', qs: [
  rule('appealMissedBase', { state: { outs: 0, bases: [0, 0, 0] }, input: { missed: true, appealed: true }, labels: OS, want: '아웃',
    ask: '2루타를 친 타자가 1루를 밟지 않고 2루로 갔어요. 수비가 공을 1루로 던져 1루를 밟으며 심판에게 알렸어요(어필).', rule: '5.09(c)(2)',
    explain: '베이스를 빠뜨리면, 수비가 공을 가지고 그 베이스를 밟거나 주자를 태그하며 어필할 때 아웃이 돼요.' }),
  rule('appealMissedBase', { state: { outs: 0, bases: [0, 0, 0] }, input: { missed: true, appealed: false }, labels: OS, want: '세이프',
    ask: '같은 상황, 그런데 수비가 눈치채지 못하고 다음 공을 던졌어요. 타자주자는?', rule: '5.09(c) 끝 문단',
    explain: '어필은 다음 투구 전에 해야 해요. 지나가면 그대로 인정돼요. 심판이 스스로 아웃을 주지는 않아요.' }),
  rule('appealMissedBase', { state: { outs: 1, bases: [0, 0, 0] }, input: { missed: true, appealed: true, returnedFirst: true }, labels: OS, want: '세이프',
    ask: '1루를 빠뜨린 주자가, 수비가 어필하기 전에 얼른 돌아가 1루를 밟았어요(공은 살아 있음).', rule: '5.09(c)(2)',
    explain: '어필 전에 돌아가 밟으면 고친 거예요. 세이프!' }),
  rule('overrunFirst', { state: { outs: 0 }, input: { taggedOffBase: true, returnedImmediately: true, attemptedSecond: false }, labels: OS, want: '세이프',
    ask: '타자가 1루를 밟고 지나쳐 달렸다가 곧바로 돌아오는데, 1루수가 태그했어요.', rule: '5.09(b)(11)',
    explain: '1루는 지나쳐 달려도 곧바로 돌아오면 태그되어도 아웃이 아니에요(오버런).' }),
  rule('overrunFirst', { state: { outs: 0 }, input: { taggedOffBase: true, returnedImmediately: false, attemptedSecond: true }, labels: OS, want: '아웃',
    ask: '이번엔 1루를 지나친 타자가 2루로 갈 듯 몸을 돌렸다가 돌아오는 중에 태그당했어요.', rule: '5.09(b)(11)',
    explain: '2루로 가려는 동작을 하면 오버런 보호가 사라져요. 베이스에서 떨어져 태그되면 아웃.' }),
  { type: 'static', ask: '홈런을 친 타자도 베이스를 꼭 밟아야 할까요?', options: ['아니요, 홈런이면 밟지 않아도 돼요', '네, 1·2·3루와 홈을 차례로 밟아야 해요', '홈만 밟으면 돼요'],
    correct: '네, 1·2·3루와 홈을 차례로 밟아야 해요', want: '네, 1·2·3루와 홈을 차례로 밟아야 해요', rule: '5.06(b)(4)(A), 5.09(c)(2)',
    explain: '홈런이라도 베이스를 빠뜨리면 어필로 아웃될 수 있어요. 그래서 타자는 천천히라도 모두 밟고 돌아와요.' },
] };
C[16] = { title: '볼데드와 안전진루권', intro: '공이 관중석·더그아웃 같은 경기장 밖으로 나가면 볼데드! 이때 심판은 규칙에 정해진 만큼 베이스를 줘요(안전진루권).', qs: [
  rule('throwOutOfPlay', { state: { outs: 0 }, input: { state: { outs: 0 }, opts: { firstPlayByInfielder: true } }, answer: 'bases',
    want: '2루', ask: '땅볼을 잡은 유격수의 1루 송구가 빗나가 관중석으로 들어갔어요. 타자는 어디까지?', rule: '5.06(b)(4)(G)',
    explain: '송구가 관중석으로 들어가면 2베이스. 내야수의 첫 플레이면 투구 당시(타자는 홈) 기준이라 2루까지예요.' }),
  rule('throwOutOfPlay', { state: { outs: 0, bases: [1, 0, 0] }, input: { state: { outs: 0, bases: [1, 0, 0] }, opts: { firstPlayByInfielder: true } }, answer: 'bases',
    want: '2·3루', ask: '1루 주자가 있을 때 같은 악송구. 주자는?', rule: '5.06(b)(4)(G)',
    explain: '투구 당시 1루 주자는 2베이스 → 3루, 타자는 2루: 2·3루.' }),
  rule('throwOutOfPlay', { state: { outs: 1 }, input: { state: { outs: 1 }, opts: { firstPlayByInfielder: false, batterRunnerReached: 2 } }, answer: 'runs',
    want: '1점', ask: '외야 안타! 타자가 2루에 닿은 뒤 외야수가 던진 공이 더그아웃으로 들어갔어요. 몇 점?', rule: '5.06(b)(4)(G)',
    explain: '내야수의 첫 플레이가 아니면 송구한 순간의 위치에서 2베이스. 2루에 있던 타자는 홈까지: 1점.' }),
  rule('spectatorInterference', { state: { outs: 0 }, input: { overField: true, wouldBeCaught: true }, labels: { batter_out: '타자 아웃', award_bases: '타자에게 베이스를 줌', no_interference: '방해 아님' },
    want: '타자 아웃', ask: '파울 지역 뜬공을 1루수가 잡으려는데, 관중이 경기장 쪽으로 손을 뻗어 공을 가로챘어요.', rule: '6.01(e)',
    explain: '관중이 경기장 안으로 들어와 공을 건드리면 관중 방해. 잡을 수 있었던 공이면 심판은 타자 아웃을 선언해요.' }),
  rule('spectatorInterference', { state: { outs: 0 }, input: { overField: false, wouldBeCaught: true }, labels: { batter_out: '타자 아웃', award_bases: '타자에게 베이스를 줌', no_interference: '방해 아님' },
    want: '방해 아님', ask: '이번엔 공이 관중석 위(담장 너머)로 넘어가서 관중이 잡았어요. 수비수가 손을 뻗었지만 놓쳤어요.', rule: '6.01(e) 원주',
    explain: '관중석 쪽으로 넘어간 공은 관중이 잡을 권리가 있어요. 방해가 아니에요(파울이면 파울, 홈런이면 홈런).' }),
  rule('intentionalWalk', { state: { outs: 1, bases: [0, 1, 0] }, input: { state: { outs: 1, bases: [0, 1, 0] } }, answer: 'bases',
    want: '1·2루', ask: '1아웃 2루, 수비 팀 감독이 심판에게 고의4구를 알렸어요. 공을 던지지 않고 어떻게 될까요?', rule: '5.05(b)(1), KBO 자동 고의4구',
    explain: '알리기만 하면 공 4개를 던지지 않아도 타자가 1루로 가요. 2루 주자는 밀리지 않으니 그대로: 1·2루.' }),
] };

// 연출 대본(심화 12~16장): 문항 순서대로. null = 원래 장면(투구 장면 등)
const CHOREO = {
  12: [null, null, null, CH.passedBall(), CH.pitchIntoDugout(), CH.wildPitchTagged()],
  13: [CH.steal(3.21, 3.38), CH.steal(3.45, 3.30), { ...CH.steal(3.21, 3.38), reveal: { steps: [{ t: 0, ring: 6, text: '공을 든 글러브로 태그!', ok: false, dur: 4 }, { t: 0.1, who: 'U', anim: 'UmpOut' }] } }, CH.balk(), CH.balk({ drop: true }), CH.illegalPitch()],
  14: [CH.catcherInterference(), CH.catcherInterference(), CH.runnerHit(), CH.runnerHit({ passed: true }), CH.obstruction(), CH.runnerInterference()],
  15: [CH.missedFirst('appeal'), CH.missedFirst('nextPitch'), CH.missedFirst('return'), CH.overrun(), CH.overrun({ turn: true }), CH.homeRunTrot()],
  16: [CH.throwIntoStands(), CH.throwIntoStands({ withR1: true }), CH.outfieldThrowIntoDugout(), CH.fanCatch(), CH.fanCatch({ overField: false }), CH.intentionalWalk()],
};
// 도루 문항은 대본의 시각을 판정 입력에서 가져오므로, 둘이 같은지 확인
for (const [i, q] of C[13].qs.entries()) if (q.fn === 'steal') CHOREO[13][i] = CH.steal(q.input.tagT, q.input.runnerT);
// static 문항(장면이 없던 것)에도 주자 상태를 넣어 대본이 주자를 세움
const STATIC_STATE = { 12: { 3: { outs: 0, bases: [1, 0, 0] }, 5: { outs: 0, bases: [1, 0, 0] } }, 13: { 2: { outs: 0, bases: [1, 0, 0] } }, 15: { 5: { outs: 0 } } };

let bad = 0;
for (const [n, ch] of Object.entries(C)) {
  const questions = ch.qs.map((q, i) => {
    const { want, ...rest } = q;
    const ch = CHOREO[n]?.[i];
    if (ch) rest.choreo = ch;
    const ss = STATIC_STATE[n]?.[i];
    if (ss && !rest.state) rest.state = ss;
    if (rest.scene) planPlay(rest.scene);           // 장면이 계산되는지 미리 확인
    const a = answerFor(+n, rest);
    const ok = a.correct === want && a.options.includes(want);
    if (!ok) bad++;
    console.log(`${ok ? 'ok ' : 'XX '} ${n}-${i + 1} ${a.correct} [${a.options.join(' / ')}]`);
    return { ...rest, expect: a.correct };
  });
  fs.writeFileSync(new URL(`../data/courses/advanced/ch${n}.json`, import.meta.url), JSON.stringify({ chapter: +n, course: 'advanced', title: ch.title, intro: ch.intro, questions }, null, 1));
}
if (bad) { console.error(bad, '문제가 원하는 정답과 다름'); process.exit(1); }
