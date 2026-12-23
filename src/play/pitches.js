// 구종 표 + 회전(축·회전수) 계산 — 오른손 투수 기준
// 회전 방향(틸트)은 투수 쪽에서 본 시계: 12시 = 위로 뜨는 힘(백스핀), 3시 = 투수의 오른쪽(팔 쪽)으로 휘는 힘.
// 효율 = 휘는 데 쓰이는 회전 비율(나머지는 진행 방향 축으로 도는 자이로 회전 → 휘지 않음).
export const PITCHES = {
  four:   { name: '포심 패스트볼', kmh: 146, rpm: 2300, tilt: 1.0, eff: 0.95, grip: 'four',
            how: '강한 백스핀이 공을 위로 밀어 줘서, 중력만 받을 때보다 덜 떨어져요. 타자 눈에는 "떠오르는" 것처럼 보여요.',
            gripTip: '검지와 중지를 말굽 모양 실밥에 가로로 걸고, 엄지는 아래 실밥을 받쳐요. 한 바퀴에 실밥 4개가 지나가요.' },
  two:    { name: '투심(싱커)', kmh: 143, rpm: 2150, tilt: 1.75, eff: 0.9, grip: 'two',
            how: '회전축이 기울어 있어 팔 쪽(오른손 투수면 오른손 타자 몸쪽)으로 휘면서 포심보다 더 가라앉아요.',
            gripTip: '검지와 중지를 좁은 실밥 두 줄을 따라 나란히 얹어요.' },
  cutter: { name: '커터', kmh: 139, rpm: 2400, tilt: 10.6, eff: 0.32, grip: 'cutter',
            how: '패스트볼처럼 오다가 마지막에 글러브 쪽으로 살짝 꺾여요. 회전의 상당 부분이 휘지 않는 자이로 회전이에요.',
            gripTip: '포심 그립에서 손가락을 공의 바깥쪽(글러브 쪽 반대)으로 조금 옮겨 잡아요.' },
  slider: { name: '슬라이더', kmh: 133, rpm: 2450, tilt: 9.5, eff: 0.35, grip: 'slider',
            how: '자이로 회전이 많아 위아래로는 거의 안 휘고, 글러브 쪽으로 옆으로 미끄러지듯 꺾여요.',
            gripTip: '공의 바깥쪽 1/3을 잡고, 중지를 실밥에 걸어 손목을 미식축구공 던지듯 틀어요.' },
  curve:  { name: '커브', kmh: 121, rpm: 2600, tilt: 7.2, eff: 0.72, grip: 'curve',
            how: '톱스핀이 공을 아래로 끌어당겨 크게 떨어지고, 글러브 쪽으로도 휘어요. 느려서 오래 휘어요.',
            gripTip: '중지를 실밥 한 줄에 대고 검지는 옆에 붙이거나 접어요(너클 커브). 손을 위에서 앞으로 덮듯이 놓아요.' },
  change: { name: '체인지업', kmh: 131, rpm: 1750, tilt: 2.2, eff: 0.75, grip: 'change',
            how: '팔 동작은 패스트볼과 같은데 공이 느리고 회전이 적어서, 타자가 일찍 휘두르게 만들어요. 팔 쪽으로 가라앉아요.',
            gripTip: '엄지와 검지로 동그라미(OK 모양)를 만들고, 나머지 세 손가락을 공 위에 얹어요(서클 체인지업).' },
  // 킥 체인지업: 세운 가운뎃손가락이 놓는 순간 공을 차서(kick) 회전축이 3시 쪽으로 눕는다. 떠받치는 힘이 거의 사라져 체인지업보다 17cm쯤 더 떨어짐
  kick:   { name: '킥 체인지업', kmh: 134, rpm: 1450, tilt: 2.95, eff: 0.8, grip: 'kick',
            how: '세운 가운뎃손가락이 놓는 순간 공을 톡 차서 회전축이 옆으로 누워요. 체인지업처럼 팔 쪽으로 휘면서 스플리터만큼 뚝 떨어져요. 2025년 무렵부터 유행한 새 구종이에요.',
            gripTip: '투심처럼 잡되 가운뎃손가락만 구부려 손톱 끝을 실밥에 세워요. 놓을 때 그 손가락이 마지막까지 공에 남아 옆으로 밀어 줘요.' },
  split:  { name: '스플리터', kmh: 136, rpm: 1200, tilt: 1.4, eff: 0.45, grip: 'split',
            how: '회전이 아주 적어서 위로 받쳐 주는 힘이 거의 없어요. 패스트볼처럼 오다가 홈플레이트 앞에서 뚝 떨어져요.',
            gripTip: '검지와 중지를 V자로 크게 벌려 공을 사이에 끼워요. 깊게 끼울수록 포크볼에 가까워져요.' },
  // ── 더 많은 구종(2026-11-29 추가). 수치는 Statcast 리그 평균 구속·회전수 범위 안에서 정함 ──
  sweeper: { name: '스위퍼', kmh: 132, rpm: 2600, tilt: 9.0, eff: 0.55, grip: 'sweeper',
            how: '슬라이더보다 자이로 회전이 적고 옆으로 휘는 회전이 많아서, 글러브 쪽으로 크게 쓸고 지나가요(옆으로 40cm 가까이).',
            gripTip: '슬라이더처럼 공 바깥쪽을 잡되, 손가락을 실밥 말굽 바깥으로 더 치우치고 엄지를 아래로 받쳐 손목을 옆으로 눕혀 던져요.' },
  slurve: { name: '슬러브', kmh: 125, rpm: 2450, tilt: 8.1, eff: 0.6, grip: 'slurve',
            how: '슬라이더와 커브의 중간: 옆으로도, 아래로도 함께 휘어요. 커브보다 빠르고 슬라이더보다 크게 떨어져요.',
            gripTip: '커브 그립에서 공을 조금 얕게 잡고, 중지를 실밥에 걸어 손을 옆에서 앞으로 덮듯이 놓아요.' },
  kcurve: { name: '너클 커브', kmh: 129, rpm: 2650, tilt: 6.6, eff: 0.78, grip: 'kcurve',
            how: '검지 끝을 접어 공을 눌러 주면 회전이 더 세게 걸려요. 보통 커브보다 빠르고 위에서 아래로(12시→6시) 날카롭게 떨어져요.',
            gripTip: '검지를 구부려 손톱(첫 마디)을 공에 세우고, 중지를 실밥에 대요. 엄지는 반대편 실밥 아래.' },
  fork:   { name: '포크볼', kmh: 130, rpm: 900, tilt: 1.6, eff: 0.16, grip: 'fork',
            how: '스플리터보다 손가락을 더 깊게, 더 넓게 끼워 회전이 거의 없어요. 위로 받쳐 주는 힘이 없어 홈 앞에서 크게 뚝 떨어져요.',
            gripTip: '검지와 중지를 최대한 벌려 공을 깊숙이 끼워요(공이 손가락 사이 뿌리까지). 엄지는 아래에서 받쳐요.' },
  palm:   { name: '팜볼', kmh: 118, rpm: 1350, tilt: 1.8, eff: 0.5, grip: 'palm',
            how: '공을 손바닥에 붙여 손가락 힘을 빼고 던지는 느린 공이에요. 팔 동작은 빠른데 공은 느리고 가라앉아요.',
            gripTip: '공을 손바닥 깊숙이 넣고 다섯 손가락으로 감싸듯 쥐어요. 손가락 끝으로 튕기지 않고 밀어내요.' },
  knuckle: { name: '너클볼', kmh: 108, rpm: 60, tilt: 0, eff: 0.9, grip: 'knuckle', flutter: 9,
            how: '회전이 거의 없어서(1바퀴도 안 돎) 실밥에 부딪히는 공기가 매 순간 달라져요. 공이 흔들리듯 예측할 수 없게 움직여요. 던지는 투수도, 받는 포수도 어디로 갈지 몰라요.',
            gripTip: '손가락 끝(손톱)을 공에 세워 박듯이 대고, 공을 밀어내 회전이 생기지 않게 던져요.' },
  screw:  { name: '스크루볼', kmh: 122, rpm: 2300, tilt: 4.2, eff: 0.7, grip: 'screw',
            how: '커브와 반대로 팔 쪽으로 휘며 떨어져요(오른손 투수면 오른손 타자 몸쪽). 손목을 안쪽으로 비틀어 던지기 때문에 요즘은 아주 드물어요.',
            gripTip: '커브와 비슷하게 잡지만, 공을 놓을 때 손목을 엄지 쪽(바깥)으로 비틀어 손바닥이 3루 쪽을 보게 해요.' },
  eephus: { name: '이퓨스', kmh: 85, rpm: 1200, tilt: 6.5, eff: 0.6, grip: 'four',
            how: '아주 느리고 높게 무지개처럼 던지는 공이에요. 빠른 공에 맞춰진 타자의 타이밍을 완전히 무너뜨려요. 규칙상 높이 던져도 존을 지나면 스트라이크!',
            gripTip: '포심처럼 잡고, 팔을 평소처럼 휘두르다 마지막에 힘을 빼고 공을 위로 띄워 보내요.' },
};
export const PITCH_ORDER = ['four', 'two', 'cutter', 'slider', 'sweeper', 'curve', 'kcurve', 'slurve', 'change', 'kick', 'split', 'fork', 'palm', 'screw', 'knuckle', 'eephus'];
// 연구실에서 묶어 보여 줄 갈래
export const PITCH_GROUPS = [
  ['빠른 공', ['four', 'two', 'cutter']],
  ['옆으로 휘는 공', ['slider', 'sweeper', 'slurve']],
  ['떨어지는 공', ['curve', 'kcurve', 'split', 'fork']],
  ['느린 공·특이한 공', ['change', 'kick', 'palm', 'screw', 'knuckle', 'eephus']],
];
// 구종마다 어느 갈래인지: 빠른 공, 옆으로 휘는 공, 떨어지는 공, 느린 공. 타자마다 약한 갈래가 다르고, 포수도 갈래를 섞어 가며 사인을 냄
export const KIND = Object.fromEntries(PITCH_GROUPS.flatMap(([, L], i) => L.map((t) => [t, ['fast', 'side', 'drop', 'slow'][i]])));
// 오른손 투수의 등 뒤에서 볼 때 직구보다 어느 쪽으로 휘는지 [오른쪽 +, 위 +]. 길이는 휘는 크기
export const BEND = { four: [0, 0], two: [0.45, -0.3], cutter: [-0.45, -0.1], slider: [-0.7, -0.35], sweeper: [-1, -0.25], slurve: [-0.75, -0.65], curve: [-0.5, -0.85], kcurve: [-0.22, -1], change: [0.4, -0.5], kick: [0.45, -0.85], split: [0, -0.7], fork: [0, -1], palm: [0, -0.5], screw: [0.6, -0.8] };
export const SHORT = { four: 'FF', two: 'SI', cutter: 'FC', slider: 'SL', sweeper: 'ST', curve: 'CU', kcurve: 'KC', slurve: 'SV', change: 'CH', kick: 'KK', split: 'FS', fork: 'FO', palm: 'PB', screw: 'SC', knuckle: 'KN', eephus: 'EP' };
// 공이 휘는 갈래(타자 판단·컨택 계산에서 '변화구'로 보는 것)
export const BREAKING = new Set(['slider', 'sweeper', 'slurve', 'curve', 'kcurve', 'split', 'fork', 'change', 'kick', 'palm', 'screw', 'knuckle', 'eephus']);

export const FORMS = {
  three: { name: '스리쿼터', clip: 'Pitch', release: 27 / 30, kmh: 0 },
  over: { name: '오버핸드', clip: 'PitchOver', release: 27 / 30, kmh: 1 },
  side: { name: '사이드암', clip: 'PitchSide', release: 27 / 30, kmh: -3 },
  sub: { name: '언더핸드(잠수함)', clip: 'PitchSub', release: 27 / 30, kmh: -8 },
  windup: { name: '와인드업(스리쿼터)', clip: 'PitchWindup', release: 43 / 30, kmh: 1 },
};

const RPM = (2 * Math.PI) / 60;
const norm = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// 공의 진행 방향(dir, 엔진 좌표)에 맞춘 회전 벡터(rad/s)
// 사이드암·언더핸드는 팔 각도만큼 휘는 방향이 투수 쪽으로 기울어짐(slotTilt, 시 단위)
export function spinVector(type, dir, slotTilt = 0) {
  const p = PITCHES[type];
  const v = norm(dir);
  const up = norm([-v[0] * v[2], -v[1] * v[2], 1 - v[2] * v[2]]);   // 진행 방향에 수직인 '위'
  const right = norm(cross(v, up));                                    // 투수 쪽에서 본 오른쪽
  const th = ((p.tilt + slotTilt) / 12) * 2 * Math.PI;
  const m = [0, 1, 2].map((i) => Math.cos(th) * up[i] + Math.sin(th) * right[i]);   // 휘는 방향
  const trans = norm(cross(v, m));
  const w = p.rpm * RPM;
  const gyro = Math.sqrt(Math.max(0, 1 - p.eff * p.eff));
  return [0, 1, 2].map((i) => trans[i] * w * p.eff + v[i] * w * gyro);
}
export const SLOT_TILT = { three: 0, over: -0.4, side: 0.9, sub: 1.6, windup: 0 };
