// 내 경기 한 판을 처음부터 끝까지: 아웃은 반 이닝에 셋, 점수판의 합은 점수와 같고, 어느 자리에서도 멈추지 않는지
import test from 'node:test';
import { checkMatch } from './headless.js';

for (const [pos, seed, level] of [[6, 11, 1], [8, 23, 0], [3, 37, 2]]) test(`수비 번호 ${pos}번으로 뛰는 경기(난이도 ${level})`, () => checkMatch({ pos, seed, level }));
