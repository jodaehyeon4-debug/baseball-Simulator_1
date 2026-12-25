// 중계석이 읽을 토막을 뽑음: node tools/sound/voice.mjs > 토막.json   → python3 tools/sound/voice.py 토막.json 모델폴더 나올파일.bin
import { pieces } from '../../src/game/lines.js';
import { CLUBS, IDS, rosterOf } from '../../src/game/league.js';
import { readKo } from '../../src/game/song.js';

const names = new Set(['강태산', '한태산']); for (const id of IDS) for (let t = 0; t < 5; t++) for (const p of rosterOf(id, t)) names.add(p.name);
const NUM = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구', '십', '십일', '십이'], clubs = IDS.map((id) => CLUBS[id].short);
// 숫자와 영어 구단 이름은 소리 나는 대로 적어 줌
const say = (t) => (/^\d+번 타자$/.test(t) ? `${NUM[parseInt(t)]}번 타자,` : /^\d+회[초말]$/.test(t) ? `${NUM[parseInt(t)]} 회${t.at(-1)},` : clubs.includes(t) ? readKo(t) + ',' : names.has(t) ? t + '.' : t);
console.log(JSON.stringify(pieces({ names: [...names], clubs }).map(([who, t]) => ({ who, t, say: say(t), name: names.has(t) }))));
