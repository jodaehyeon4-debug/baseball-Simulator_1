// 손가락 그립 표(오른손 기준, 도 단위). 손가락마다 [1마디, 2마디, 3마디] 굽힘, spread = 옆으로 벌림(+는 새끼 쪽)
// 엄지: [[굽힘, 마주보기], ...] — 마주보기는 손바닥 쪽으로 돌아오는 정도
// Aside로 본 구종별 그립 사진 기준. 실밥 위 손가락 위치는 공 방향(ball)으로 맞춤.
export const GRIPS = {
  four: { index: [20, 40, 25], middle: [20, 40, 25], ring: [75, 85, 45], pinky: [85, 85, 45],
          spread: { index: -6, middle: 4, ring: 8, pinky: 12 }, thumb: [[40, 35], [25, 0], [20, 0]], ball: [0, 0, 0] },
  two: { index: [18, 36, 22], middle: [18, 36, 22], ring: [75, 85, 45], pinky: [85, 85, 45],
         spread: { index: -2, middle: 2, ring: 8, pinky: 12 }, thumb: [[40, 35], [25, 0], [20, 0]], ball: [0, 90, 0] },
  cutter: { index: [20, 38, 24], middle: [24, 42, 26], ring: [75, 85, 45], pinky: [85, 85, 45],
            spread: { index: -2, middle: 7, ring: 10, pinky: 14 }, thumb: [[42, 38], [25, 0], [20, 0]], ball: [0, 15, 0] },
  slider: { index: [14, 24, 14], middle: [30, 45, 30], ring: [72, 85, 45], pinky: [85, 85, 45],
            spread: { index: 0, middle: 9, ring: 12, pinky: 15 }, thumb: [[45, 40], [25, 0], [22, 0]], ball: [0, 35, 20] },
  curve: { index: [40, 70, 40], middle: [26, 42, 26], ring: [72, 85, 45], pinky: [85, 85, 45],
           spread: { index: -3, middle: 3, ring: 8, pinky: 12 }, thumb: [[48, 45], [28, 0], [25, 0]], ball: [0, 60, 30] },
  change: { index: [55, 80, 60], middle: [20, 35, 20], ring: [22, 38, 22], pinky: [32, 42, 28],
            spread: { index: -8, middle: 0, ring: 4, pinky: 8 }, thumb: [[55, 30], [32, 0], [30, 0]], ball: [0, 0, 0] },
  split: { index: [14, 28, 18], middle: [14, 28, 18], ring: [72, 85, 45], pinky: [85, 85, 45],
           spread: { index: -17, middle: 15, ring: 18, pinky: 22 }, thumb: [[40, 35], [25, 0], [20, 0]], ball: [0, 90, 0] },
  release: { index: [5, 8, 5], middle: [5, 8, 5], ring: [20, 25, 15], pinky: [25, 25, 15],
             spread: { index: -3, middle: 2, ring: 5, pinky: 8 }, thumb: [[15, 10], [10, 0], [8, 0]] },
  relaxed: { index: [15, 20, 10], middle: [18, 22, 12], ring: [22, 25, 14], pinky: [25, 28, 15],
             spread: { index: -3, middle: 0, ring: 3, pinky: 6 }, thumb: [[15, 15], [10, 0], [8, 0]] },
};
export const FINGERS = ['index', 'middle', 'ring', 'pinky'];
