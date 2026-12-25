// 중계석이 읽을 토막을 뽑음: node tools/sound/voice.mjs [far] > 토막.json(far: 바다 건너 리그의 것, talk2.bin)   → python3 tools/sound/voice.py 토막.json 모델폴더 나올파일.bin
import { pieces } from '../../src/game/lines.js';
import { CLUBS, IDS, rosterOf } from '../../src/game/league.js';
import { FARS } from '../../src/game/world.js';
import { readKo } from '../../src/game/song.js';

const far = process.argv[2] === 'far', ids = far ? FARS : IDS, bats = new Set(far ? [] : ['강태산', '한태산']), names = new Set(far ? [] : ['강태산', '한태산']); for (const id of ids) for (let t = 0; t < 5; t++) rosterOf(id, t).forEach((p, i) => { names.add(p.name); if (i > 0 && i < 10) bats.add(p.name); });
const NUM = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구', '십', '십일', '십이'], clubs = ids.map((id) => CLUBS[id].short);
// 숫자와 영어 구단 이름은 소리 나는 대로 적어 줌
const say = (t) => (/^\d+번 타자$/.test(t) ? `${NUM[parseInt(t)]}번 타자,` : /^\d+회[초말]$/.test(t) ? `${NUM[parseInt(t)]} 회${t.at(-1)},` : clubs.includes(t) ? readKo(t) + ',' : names.has(t) ? t + '.' : t);
// 말마다 얼마나 외칠까(0 차분하게, 1 신나게, 2 목청껏). long: 끝을 길게 끌어 적은 것
const level = (who, t) => (!t.includes('!') ? 0 : who === 'c' && !names.has(t.slice(0, -1)) && /홈런|끝내기|역전|넘어갔|넘겼|큽니다|네 점|만루/.test(t) ? 2 : 1), long = (t) => t.replace(/홈런!/g, '홈러언!').replace(/넘어갔습니다!/g, '넘어갔습니다아!').replace(/안타!/g, '안타아!').replace(/끝내기!/g, '끝내기이!');
console.log(JSON.stringify(pieces({ names: [...names], bats: [...bats], clubs, far }).map(([who, t]) => { const lv = level(who, t); return { who, t, say: say(t), lv, ...(lv ? { long: long(say(t)) } : {}) }; })));
