// 안전진루권 장면용: 처음 주자(+타자)를 앞에서부터 결과 베이스(득점은 홈=4)에 차례로 맞춤.
// 주자는 서로 앞지르지 않으므로 앞 주자 → 가장 앞 베이스. 판정 엔진의 결과 상태만으로 움직임을 정해 장면과 정답이 어긋나지 않게 함.
// 반환: [{ who: 'R3'|'R2'|'R1'|'B', from, to }] (움직이지 않는 주자는 뺌). 아웃이 섞여 맞출 수 없으면 null.
export function awardMoves(startBases, resultBases, runs) {
  const from = [3, 2, 1].filter((k) => startBases[k - 1]);
  const dest = [...Array(runs).fill(4), ...[3, 2, 1].filter((k) => resultBases[k - 1])];
  if (dest.length === from.length + 1) from.push(0);          // 타자도 나감
  if (dest.length !== from.length) return null;
  if (from.some((k, i) => dest[i] < k)) return null;         // 뒤로 가는 주자는 없음
  return from.map((k, i) => ({ who: k === 0 ? 'B' : `R${k}`, from: k, to: dest[i] })).filter((m) => m.to !== m.from);
}
