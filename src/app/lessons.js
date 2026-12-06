// 장마다 문제 전에 보는 '규칙 영상' — 야구를 처음 보는 학생용.
// 3D 야구장에서 실제 장면을 보여 주며 자막(+ 원하면 목소리)으로 설명. 장면은 퀴즈와 같은 코드(CHAPTER_SCENES·plan.js)로 만듦.
import * as THREE from 'three';
import { v3 } from './stage.js';
import { CHAPTER_SCENES } from './chapters.js';
import { choreoScene } from './choreo.js';
import { BASE_POS } from '../play/plan.js';
import { sfx } from './sfx.js';
import { MEDIA } from './media.js';

const VOICE_DIR = './assets/voice/';   // 힉스필드로 녹음한 내레이션(L장_번호.mp3). 없으면 브라우저 음성으로

const ZONE = { top: 1.05, bottom: 0.5 };
const q2 = (x, z, o = {}) => (c) => CHAPTER_SCENES[2](c, { pitch: { x, z, swung: false, ...o } }, { zone: ZONE });
const q3 = (kind, o = {}) => (c) => CHAPTER_SCENES[3](c, { kind, start: { balls: 0, strikes: 0 }, ...o });
const adv = (q) => (c) => CHAPTER_SCENES[5](c, { ...q, full: true });   // 영상은 결과(볼넷 걸어가기 등)까지 이어서
const play = (spec) => adv({ type: 'play', spec });
const pitch = (state, kind, show = {}, opts = {}) => adv({ type: 'pitch', state, pitch: kind, show, opts });
const GB_SS = { speed: 36, angle: -6, spray: 68, rpm: -1000 };          // 유격수 땅볼
const FLY_CF = { speed: 38, angle: 32, spray: 45, rpm: 2200 };          // 중견수 뜬공
const DEEP_CF = { speed: 37, angle: 34, spray: 40, rpm: 2200 };
const POP_SS = { speed: 24, angle: 72, spray: 62, rpm: 3200 };          // 유격수 쪽 높이 뜬 공
const onBases = (bases, outs = 0) => adv({ type: 'rule', state: { outs, bases } });   // 주자만 놓고 보여 줌
const NAMES = { 1: '투수', 2: '포수', 3: '1루수', 4: '2루수', 5: '3루수', 6: '유격수', 7: '좌익수', 8: '중견수', 9: '우익수' };

// 주자가 홈 → 1루 → 2루 → 3루 → 홈을 한 바퀴 도는 장면
function homeRunTrot(c) {
  c.resetLineup();
  const R = c.batter;
  const pts = [BASE_POS[0], BASE_POS[1], BASE_POS[2], BASE_POS[3], BASE_POS[4]];
  const v = 9, legs = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]) / v);
  const total = legs.reduce((a, b) => a + b, 0);
  return {
    duration: total + 1.2, camera: 'high', last: 0,
    events: [{ t: 0.05, fn: () => { R.setHand('R'); R.setRole('runner'); R.play('Run', { loop: true }); } }, { t: total, fn: () => R.play('Idle', { loop: true, fade: 0.3 }) }],
    update(t) {
      let tt = Math.min(t, total), i = 0;
      while (i < legs.length - 1 && tt > legs[i]) { tt -= legs[i]; i++; }
      const k = Math.min(1, tt / legs[i]), a = pts[i], b = pts[i + 1];
      R.place(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k).face(...b);
    },
  };
}
const still = (setup) => (c) => { c.resetLineup(); setup?.(c); return { duration: 0.1, events: [], update() {} }; };
const labels = (ns) => (c) => { for (const n of ns) c.f[n].setLabel(`${n} ${NAMES[n]}`, '#ffe14d'); };

export const LESSONS = {
  1: [
    { say: '야구는 두 팀이 번갈아 가며 공격과 수비를 하는 경기예요.', cam: 'tour', scene: still() },
    { say: '수비 팀은 9명이에요. 야구장 곳곳에 서고, 자리마다 이름과 번호가 있어요.', cam: 'pick', scene: still((c) => c.labelAll('#ffffff')) },
    { say: '가운데 흙더미(마운드) 위의 투수(1번)가 공을 던지고, 홈플레이트 뒤에 앉은 포수(2번)가 받아요.', cam: 'catcher', scene: q2(0, 0.8) },
    { say: '내야(흙이 깔린 안쪽)에는 1루수(3번), 2루수(4번), 3루수(5번), 유격수(6번)가 있어요.', cam: 'infield', scene: still(labels([3, 4, 5, 6])) },
    { say: '외야(뒤쪽 넓은 잔디)에는 좌익수(7번), 중견수(8번), 우익수(9번)가 있어요.', cam: 'high', scene: still(labels([7, 8, 9])) },
    { say: '공격 팀은 한 명씩 타석에 서서 공을 쳐요. 1루 → 2루 → 3루를 지나 홈으로 돌아오면 1점!', cam: 'high', scene: homeRunTrot },
    { say: '공격 팀이 아웃을 3개 당하면 공격과 수비가 바뀌어요. 두 팀이 한 번씩 공격하면 한 회(이닝)가 끝나요.', cam: 'tour', scene: still() },
    { say: '회의 앞쪽(초)에는 원정 팀이, 뒤쪽(말)에는 홈 팀이 공격해요. 보통 9회까지 하고 점수가 많은 팀이 이겨요.', cam: 'tour', scene: still() },
  ],
  2: [
    { say: '투수가 던진 공이 좋은 공인지 나쁜 공인지는 심판이 정해요. 그 기준이 스트라이크 존이에요.', cam: 'umpire', scene: still((c) => c.setZone(ZONE.top, ZONE.bottom, true)) },
    { say: '스트라이크 존은 홈플레이트 위, 타자의 무릎부터 가슴 아래쯤까지 있는 보이지 않는 상자예요.', cam: 'catcher', scene: still((c) => c.setZone(ZONE.top, ZONE.bottom, true)) },
    { say: '공이 이 상자를 지나가면 스트라이크! 타자가 치지 않아도 스트라이크예요.', cam: 'umpire', scene: q2(0.0, 0.8), hold: 1 },
    { say: '상자 밖으로 지나가고 타자가 치지 않으면 볼이에요.', cam: 'umpire', scene: q2(0.05, 1.25), hold: 1 },
    { say: '공의 일부만 상자에 걸쳐도 스트라이크예요.', cam: 'umpire', scene: q2(-0.24, 0.75), hold: 1 },
    { say: '땅에 먼저 튄 공은 상자를 지나도 볼이에요.', cam: 'umpire', scene: q2(0.0, 0.6, { bounced: true }), hold: 1 },
    { say: '타자가 휘둘렀는데 못 맞히면(헛스윙) 공이 어디로 오든 스트라이크예요.', cam: 'catcher', scene: q2(0.45, 0.5, { swung: true }), hold: 1 },
  ],
  3: [
    { say: '볼과 스트라이크를 세는 것을 볼카운트라고 해요. 전광판의 B는 볼, S는 스트라이크예요.', cam: 'catcher', scene: still() },
    { say: '스트라이크가 3개가 되면 삼진 아웃! 타자는 들어가요.', cam: 'catcher', scene: q3('strike'), hold: 1 },
    { say: '볼이 4개가 되면 볼넷! 타자는 걸어서 1루로 가요.', cam: 'catcher', scene: q3('ball'), hold: 1 },
    { say: '친 공이 옆이나 뒤로 가는 파울은 스트라이크로 세요. 하지만 이미 2스트라이크면 파울을 쳐도 그대로예요.', cam: 'broadcast', scene: q3('foul'), hold: 1 },
    { say: '번트(살짝 대어 굴리기)가 파울이 되면 2스트라이크에서도 스트라이크 → 삼진이에요.', cam: 'broadcast', scene: q3('foul_bunt'), hold: 1 },
    { say: '방망이를 스치고 포수 미트에 바로 잡힌 공(파울팁)은 스트라이크예요.', cam: 'catcher', scene: q3('foul_tip'), hold: 1 },
  ],
  4: [
    { say: '홈에서 1루와 3루를 지나 쭉 뻗은 흰 선이 파울 라인이에요. 선 안쪽이 페어, 바깥이 파울 지역이에요.', cam: 'high', scene: still() },
    { say: '파울 라인 위는 페어예요. 선을 밟은 공은 안쪽이라고 생각하면 돼요.', cam: 'first', scene: still() },
    { from: [4, 0], say: '베이스를 지나 멀리 날아간 공은 처음 떨어진 곳이 안쪽이면 페어예요.', cam: 'high', hold: 0.5 },
    { from: [4, 1], say: '처음 떨어진 곳이 바깥이면 파울이에요.', cam: 'high', hold: 0.5 },
    { from: [4, 4], say: '내야(1루·3루 베이스 앞)에 떨어진 공은 떨어진 곳이 아니라, 멈춘 곳이나 수비가 처음 닿은 곳으로 정해요.', cam: 'first', hold: 0.5 },
    { from: [4, 5], say: '1루나 3루 베이스 위를 지날 때 안쪽이었다면, 그 뒤에 바깥으로 나가도 페어예요.', cam: 'first', hold: 0.5 },
    { from: [4, 2], say: '노란 기둥(파울 폴)에 맞으면 이름과 달리 페어, 홈런이에요!', cam: 'high', hold: 0.5 },
  ],
  5: [
    { say: '타자가 아웃되는 대표적인 길은 세 가지예요. 첫째, 스트라이크 3개 = 삼진.', cam: 'catcher', scene: pitch({ balls: 1, strikes: 2 }, 'strike', { x: 0.05, z: 0.8 }), hold: 1 },
    { say: '둘째, 친 공이 땅에 닿기 전에 수비가 잡으면 뜬공 아웃이에요. 파울 지역에서 잡아도 아웃!', cam: 'high', scene: play({ state: { outs: 0 }, hit: FLY_CF, field: { by: 8, air: true } }), hold: 0.5 },
    { say: '셋째, 땅볼을 잡아 1루로 던져서, 타자보다 공이 먼저 1루에 가면 아웃이에요.', cam: 'infield', scene: play({ state: { outs: 0 }, hit: GB_SS, field: { by: 6 }, throws: [1] }), hold: 0.5 },
    { say: '타자가 공보다 먼저 1루를 밟으면 세이프! 살아서 1루에 남아요.', cam: 'infield', scene: play({ state: { outs: 0 }, hit: { speed: 4, angle: -20, spray: 80, rpm: 0 }, field: { by: 5 }, throws: [1] }), hold: 0.5 },
    { say: '뜬공을 잡으려다 땅에 떨어뜨리면 뜬공 아웃이 아니에요.', cam: 'high', scene: play({ state: { outs: 0 }, hit: { speed: 34, angle: 28, spray: 75, rpm: 2000 }, field: { by: 7, air: true, drop: true } }), hold: 0.5 },
  ],
  6: [
    { say: '공을 쳐서 수비가 잡기 전에 베이스까지 살아 나가면 안타예요.', cam: 'high', scene: play({ state: { outs: 0 }, hit: { speed: 36, angle: 9, spray: 48, rpm: 1400 }, field: { by: 8 } }), hold: 0.5 },
    { say: '안타가 나오면 베이스에 있던 주자들도 앞으로 달려요. 주자가 홈을 밟으면 1점!', cam: 'high', scene: play({ state: { outs: 0, bases: [0, 1, 0] }, hit: { speed: 38, angle: 16, spray: 55, rpm: 1500 }, field: { by: 7 }, throws: [4], runners: { 2: { to: 4 }, B: 1 } }), hold: 0.5 },
    { say: '공이 날아가 담장을 넘으면 홈런! 타자와 모든 주자가 홈까지 돌아와 점수가 돼요.', cam: 'high', scene: play({ state: { outs: 1, bases: [1, 0, 0] }, hit: { speed: 47, angle: 28, spray: 40, rpm: 2400 }, field: { by: 8 } }), hold: 0.5 },
    { say: '한 베이스에는 주자가 한 명만 있을 수 있어요. 그래서 뒤에서 주자가 오면 앞 주자가 밀려나요.', cam: 'high', scene: play({ state: { outs: 0, bases: [1, 0, 0] }, hit: { speed: 36, angle: 9, spray: 48, rpm: 1400 }, field: { by: 8 }, runners: { 1: { to: 2 }, B: 1 } }), hold: 0.5 },
  ],
  7: [
    { say: '볼이 4개가 되면 볼넷(포볼): 타자는 그냥 1루로 걸어가요.', cam: 'high', scene: pitch({ balls: 3, strikes: 1 }, 'ball', { x: 0.45, z: 0.7 }), hold: 0.5 },
    { say: '1루에 주자가 있으면 타자가 오니까 1루 주자는 밀려서 2루로 가요.', cam: 'high', scene: pitch({ balls: 3, strikes: 0, bases: [1, 0, 0] }, 'ball', { x: -0.5, z: 0.9 }), hold: 0.5 },
    { say: '하지만 1루가 비어 있으면 2루·3루 주자는 밀려나지 않아서 그대로 있어요.', cam: 'high', scene: pitch({ balls: 3, strikes: 2, bases: [0, 1, 0] }, 'ball', { x: 0.5, z: 0.6 }), hold: 0.5 },
    { say: '투수의 공이 타자 몸에 맞아도(피하려고 했다면) 1루로 가요. 몸에 맞는 공이에요.', cam: 'catcher', scene: adv({ type: 'hbp', hbp: { swung: false, inZone: false, triedToAvoid: true }, show: { avoid: true } }), hold: 0.5 },
    { say: '단, 휘두르다 맞았거나 일부러 몸을 내밀면 1루로 갈 수 없어요.', cam: 'catcher', scene: adv({ type: 'hbp', hbp: { swung: true, inZone: false, triedToAvoid: true }, show: { swing: true } }), hold: 0.5 },
  ],
  8: [
    { say: '주자를 아웃시키는 방법은 두 가지예요: 베이스를 밟는 포스 아웃, 주자 몸에 공을 대는 태그 아웃.', cam: 'infield', scene: still() },
    { say: '1루에 주자가 있을 때 땅볼이 나오면, 타자가 1루로 오니까 1루 주자는 꼭 2루로 가야 해요. 이게 포스(밀려남)!', cam: 'infield', scene: play({ state: { outs: 0, bases: [1, 0, 0] }, hit: { speed: 34, angle: -5, spray: 30, rpm: -900 }, field: { by: 4 }, throws: [2], runners: { 1: { to: 2 }, B: 1 } }), hold: 0.5 },
    { say: '포스 상황에서는 공을 가진 수비가 주자보다 먼저 베이스를 밟기만 하면 아웃이에요.', cam: 'infield', scene: still() },
    { say: '2루에만 주자가 있으면 2루 주자는 꼭 갈 필요가 없어요. 이럴 때는 공을 든 글러브로 주자 몸을 건드려야(태그) 아웃!', cam: 'infield', scene: play({ state: { outs: 0, bases: [0, 1, 0] }, hit: { speed: 36, angle: -6, spray: 68, rpm: -1000 }, field: { by: 6 }, throws: [3], runners: { 2: { to: 3 }, B: 1 } }), hold: 0.5 },
    { say: '정리: 뒤에서 밀려나는 주자 = 베이스 밟기, 밀려나지 않는 주자 = 몸에 태그.', cam: 'infield', scene: still() },
  ],
  9: [
    { say: '뜬공이 잡히면 주자는 원래 있던 베이스를 다시 밟아야(태그업) 다음 베이스로 갈 수 있어요.', cam: 'high', scene: still((c) => { c.runners[2].show(true).place(0.3, 27.2); }) },
    { say: '그래서 3루 주자는 3루에 서서 기다렸다가, 수비가 공에 닿는 순간 출발해요.', cam: 'high', scene: play({ state: { outs: 1, bases: [0, 0, 1] }, hit: DEEP_CF, field: { by: 8, air: true }, throws: [4], runners: { 3: { to: 4, go: 'catch' } } }), hold: 0.5 },
    { say: '공이 잡히기 전에 너무 일찍 출발하면, 다시 돌아가야 해요. 그 전에 공이 베이스에 오면 아웃!', cam: 'high', scene: play({ state: { outs: 1, bases: [0, 0, 1] }, hit: DEEP_CF, field: { by: 8, air: true }, throws: [3], runners: { 3: { to: 4, go: 'early' } } }), hold: 0.5 },
    { say: '뜬공이 땅에 떨어졌으면(못 잡았으면) 다시 밟을 필요 없이 그냥 달리면 돼요.', cam: 'high', scene: play({ state: { outs: 1, bases: [0, 0, 1] }, hit: { speed: 34, angle: 28, spray: 75, rpm: 2000 }, field: { by: 7, air: true, drop: true }, runners: { 3: { to: 4 }, B: 1 } }), hold: 0.5 },
  ],
  10: [
    { say: '한 번의 플레이로 아웃 2개를 잡는 것을 병살(더블 플레이)이라고 해요.', cam: 'infield', scene: still((c) => { c.runners[0].show(true).place(28.5, 1.5); }) },
    { say: '1루 주자가 있을 때 땅볼! 2루를 밟아 1루 주자를, 1루로 던져 타자를 잡아요. 한 번에 2아웃!', cam: 'infield', scene: play({ state: { outs: 0, bases: [1, 0, 0] }, hit: GB_SS, field: { by: 6 }, throws: [2, 1], runners: { 1: { to: 2 }, B: 1 } }), hold: 0.5 },
    { say: '아웃이 3개가 되면 공수 교대: 공격하던 팀이 수비로, 수비하던 팀이 공격으로 바뀌어요. 베이스에 있던 주자도 모두 들어가요.', cam: 'tour', scene: still() },
    { say: '세 번째 아웃이 포스 아웃이면, 그 사이 홈을 밟았어도 점수가 안 돼요. 꼭 기억해요!', cam: 'infield', scene: play({ state: { outs: 1, bases: [1, 0, 1] }, hit: GB_SS, field: { by: 6 }, throws: [2, 1], runners: { 3: { to: 4 }, 1: { to: 2 }, B: 1 } }), hold: 0.5 },
  ],
  // ── 심화 과정 ──
  11: [
    { say: '주자가 1·2루나 만루이고 아웃이 0개나 1개일 때, 내야에 높이 뜬 공은 특별해요.', cam: 'infield', scene: onBases([1, 1, 0]) },
    { say: '심판은 공이 떠 있는 동안 손을 들어 인필드 플라이를 선언해요. 이 순간 타자는 아웃!', cam: 'infield', scene: play({ state: { outs: 0, bases: [1, 1, 0] }, hit: POP_SS, field: { by: 6, air: true } }), hold: 0.5 },
    { say: '수비가 공을 놓쳐도 타자는 그대로 아웃이에요. 주자들은 밀려나지 않으니 베이스에 머물러도 돼요.', cam: 'infield', scene: play({ state: { outs: 0, bases: [1, 1, 0] }, hit: POP_SS, field: { by: 6, air: true, drop: true } }), hold: 0.5 },
    { say: '왜 이런 규칙이 있을까요? 수비가 일부러 공을 떨어뜨리면, 베이스에 머물던 주자들이 갑자기 밀려나 한 번에 두 명이 잡혀요. 이 꾀를 막는 거예요.', cam: 'infield', scene: onBases([1, 1, 0]) },
    { say: '2아웃일 때, 1·3루일 때, 라이너나 번트일 때는 인필드 플라이가 아니에요.', cam: 'infield', scene: onBases([1, 0, 1]) },
  ],
  // 12~16장: 퀴즈 문항의 연출 대본(choreo)을 판정 결과까지 이어서 보여 줌 — fromQ(장, 문항 번호)
  12: [
    { say: '세 번째 스트라이크를 포수가 놓치면, 1루가 비었거나 2아웃일 때 타자가 1루로 뛸 수 있어요. 이걸 낫아웃이라고 해요.', cam: 'broadcast', scene: pitch({ balls: 0, strikes: 2, outs: 0 }, 'strike', { x: 0.1, z: 0.6, dropped: true }, { thirdStrikeCaught: false }), hold: 0.5 },
    { say: '1루에 주자가 있고 아웃이 2개가 아니면 낫아웃이 없어요. 그냥 삼진이에요.', cam: 'catcher', scene: pitch({ balls: 0, strikes: 2, outs: 1, bases: [1, 0, 0] }, 'strike', { x: 0.1, z: 0.6, dropped: true }, { thirdStrikeCaught: false }), hold: 0.5 },
    { say: '투구가 너무 빗나가 포수가 못 잡으면 폭투, 잡을 수 있었는데 놓치면 포일이에요.', from: [12, 3], hold: 0.3 },
    { say: '공이 뒤로 빠진 사이 주자는 달릴 수 있지만, 태그되면 아웃이에요. 공이 더그아웃이나 관중석으로 들어가면 모두 한 베이스씩 가요.', from: [12, 4], hold: 0.3 },
  ],
  13: [
    { say: '주자는 투수가 공을 던질 때 다음 베이스로 달릴 수 있어요. 이걸 도루라고 해요.', from: [13, 1], hold: 0.3 },
    { say: '도루하는 주자는 밀려나는 게 아니라서, 수비가 공을 든 글러브로 태그해야 아웃이에요.', from: [13, 0], hold: 0.3 },
    { say: '투수가 주자를 속이려고 던지는 척하다 멈추거나, 투구판을 밟고 공을 떨어뜨리면 보크예요.', from: [13, 3], hold: 0.3 },
    { say: '보크가 되면 모든 주자가 한 베이스씩 가요. 3루 주자는 홈으로 들어와 1점! 주자가 없을 때 타자가 준비하기 전에 던지면(반칙 투구) 볼 하나가 더해져요.', from: [13, 4], hold: 0.3 },
  ],
  14: [
    { say: '타자가 스윙하는데 방망이가 포수 미트에 닿으면 타격방해예요. 타자는 1루로 가고, 밀려나는 주자만 한 베이스씩 가요.', from: [14, 0], hold: 0.3 },
    { say: '주자가 공을 잡으려는 수비수를 막으면 수비방해, 그 주자는 아웃이에요. 굴러가는 타구에 주자가 맞아도 아웃이에요.', from: [14, 2], hold: 0.3 },
    { say: '반대로 공을 갖지 않은 수비수가 주자의 길을 막으면 주루방해예요. 심판은 주자에게 베이스를 줘요.', from: [14, 4], hold: 0.3 },
    { say: '정리해 볼까요? 막은 쪽이 손해를 봐요. 공격이 막으면 아웃, 수비가 막으면 베이스!', cam: 'tour', scene: still() },
  ],
  15: [
    { say: '주자는 1루, 2루, 3루, 홈을 차례로 밟아야 해요. 홈런을 쳐도 마찬가지예요.', from: [15, 5], hold: 0.2 },
    { say: '베이스를 밟지 않고 지나가면, 수비가 공을 가지고 그 베이스를 밟으며 심판에게 알려요. 이걸 어필이라고 하고, 그 주자는 아웃이에요.', from: [15, 0], hold: 0.3 },
    { say: '어필은 다음 공을 던지기 전에 해야 해요. 심판이 스스로 아웃을 주지는 않아요.', from: [15, 1], hold: 0.3 },
    { say: '1루는 지나쳐 달려도 괜찮아요. 곧바로 돌아오면 태그돼도 아웃이 아니에요. 하지만 2루로 갈 듯 몸을 돌리면 아웃될 수 있어요.', from: [15, 3], hold: 0.3 },
  ],
  16: [
    { say: '공이 관중석이나 더그아웃처럼 경기장 밖으로 나가면 볼데드! 플레이가 멈춰요.', from: [16, 0], hold: 0.3 },
    { say: '송구가 관중석으로 들어가면 모든 주자에게 2베이스를 줘요. 내야수의 첫 송구면 투구할 때 있던 곳에서 세어요.', from: [16, 1], hold: 0.3 },
    { say: '관중이 경기장 안으로 손을 뻗어 공을 건드리면 관중 방해예요. 잡을 수 있던 뜬공이면 타자는 아웃!', from: [16, 3], hold: 0.3 },
    { say: '수비 팀이 알리기만 하면 공을 던지지 않고 타자를 1루로 보낼 수 있어요. 자동 고의4구예요.', from: [16, 5], hold: 0.3 },
  ],
};

// ── 영상 재생기 ─────────────────────────────────────────
export class LessonPlayer {
  constructor({ stage, cast, startScene, play, loadQuestion, onShot, onEnd }) {
    Object.assign(this, { stage, cast, startScene, play, loadQuestion, onShot, onEnd });
    this.voice = null;
    this.sound = (() => { try { return localStorage.getItem('bbsim.voice') !== 'off'; } catch { return true; } })();
    if (window.speechSynthesis) {
      const pick = () => { this.voice = speechSynthesis.getVoices().find((v) => /ko/i.test(v.lang)) || null; };
      pick(); speechSynthesis.onvoiceschanged = pick;
    }
    stage.updaters.add((dt) => this.tick(dt));
  }
  get canSpeak() { return true; }                        // 녹음 파일이 있으니 늘 말할 수 있음(없으면 브라우저 음성)
  setSound(on) { this.sound = on; try { localStorage.setItem('bbsim.voice', on ? 'on' : 'off'); } catch { /* 무시 */ } if (!on) this.hush(); }
  hush() { window.speechSynthesis?.cancel(); if (this.audio) { this.audio.onended = this.audio.onerror = null; this.audio.pause(); this.audio = null; } }
  async start(n) { this.n = n; this.shots = LESSONS[n] || []; this.i = -1; this.paused = false; this.active = true; sfx.quietCalls = true; this.preload(n, 0); await this.go(0); }
  stop() { this.active = false; this.hush(); this.play.running = false; sfx.quietCalls = false; }
  preload(n, i) { if (i < (LESSONS[n] || []).length && MEDIA.voice.has(`L${n}_${i}`)) { const a = new Audio(); a.preload = 'auto'; a.src = `${VOICE_DIR}L${n}_${i}.mp3`; } }
  speakTTS(text) {
    if (!window.speechSynthesis || !this.voice) { this.spoken = true; return; }
    const u = new SpeechSynthesisUtterance(text);
    u.voice = this.voice; u.lang = 'ko-KR'; u.rate = 1.0;
    u.onend = () => { this.spoken = true; };
    u.onerror = () => { this.spoken = true; };
    speechSynthesis.speak(u);
  }
  async go(i) {
    const tok = this.tok = (this.tok || 0) + 1;    // 문항을 불러오는 동안 tick이 go를 또 부르지 않게
    this.loading = true;
    this.hush();
    if (i < 0) i = 0;
    if (i >= this.shots.length) { this.loading = false; this.active = false; this.onEnd?.(); return; }
    this.i = i;
    this.active = true; this.paused = false;        // 끝난 뒤 '이전'·멈춤 중 '다음'을 눌러도 다시 자동 진행
    const sh = this.shots[i];
    let sc;
    if (sh.from) {
      const q = await this.loadQuestion(...sh.from);
      if (tok !== this.tok || !this.active) { if (tok === this.tok) this.loading = false; return; }
      // 연출 대본이 있는 문항은 판정 결과(아웃·세이프·안전진루)까지 이어서 보여 줌
      sc = q.choreo ? choreoScene(this.cast, q, { full: true }) : CHAPTER_SCENES[sh.from[0]](this.cast, { ...q, full: true });
    }
    else sc = sh.scene(this.cast);
    this.sc = sc;
    const cam = sh.cam || sc.camera || 'broadcast';
    this.stage.setCamera({ infield: 'lsInfield', high: 'lsHigh' }[cam] || cam);
    this.t = 0; this.spoken = !this.sound || !this.canSpeak;
    this.minT = Math.max(2.5, sh.say.length * 0.085);           // 자막을 읽을 시간(글자 수로)
    this.startScene(sc, null);
    this.held = 0;
    this.holdFor = sh.hold || 0;
    if (!this.spoken && !MEDIA.voice.has(`L${this.n}_${i}`)) this.speakTTS(sh.say);   // 녹음이 없는 줄은 브라우저 음성
    else if (!this.spoken) {
      const a = new Audio(`${VOICE_DIR}L${this.n}_${i}.mp3`);
      this.audio = a;
      a.onended = () => { this.spoken = true; };
      a.onerror = () => { if (this.audio === a) { this.audio = null; this.speakTTS(sh.say); } };
      a.play().catch(() => { if (this.audio === a) { this.audio = null; this.speakTTS(sh.say); } });
      this.preload(this.n, i + 1);
    }
    this.loading = false;
    this.onShot?.(i, this.shots.length, sh.say);
  }
  tick(dt) {
    if (!this.active || this.paused || this.loading) return;
    this.t += dt;
    // 다음 장면으로: 자막 읽을 시간·목소리·장면이 모두 끝나면
    const done = !this.play.running || this.play.scene !== this.sc;
    if (done) this.held += dt;
    // 목소리 끝 신호가 안 와도(오디오 멈춤·iOS가 말하기를 무시) 자막 시간 + 8초 뒤에는 넘어감
    if (!this.spoken && this.t > this.minT + 8 && !(this.audio && !this.audio.paused && this.audio.currentTime > 0) && !window.speechSynthesis?.speaking) this.spoken = true;
    if (this.t >= this.minT && this.spoken && done && this.held >= this.holdFor) {
      this.go(this.i + 1);
    }
  }
  pause(p) {
    this.paused = p;
    this.play.running = !p && this.play.scene && this.play.t < (this.play.scene.duration || 0);
    if (this.audio) { if (p) this.audio.pause(); else this.audio.play().catch(() => {}); }
    else if (p) window.speechSynthesis?.pause(); else window.speechSynthesis?.resume();
  }
}
