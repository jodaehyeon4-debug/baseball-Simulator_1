// 투수와 포수로 뛰는 경기 한 판씩
import test from 'node:test';
import { checkMatch } from './headless.js';

for (const [pos, seed, level] of [[1, 11, 1], [2, 23, 1]]) test(`수비 번호 ${pos}번으로 뛰는 경기(난이도 ${level})`, () => checkMatch({ pos, seed, level }));
