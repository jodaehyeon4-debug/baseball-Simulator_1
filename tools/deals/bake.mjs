// 상황마다 미리 깔아 둔 판을 만든다: 웨일북에서 타구를 고르느라 멈칫하지 않게.
//   node tools/deals/bake.mjs [벌 수=12] [일꾼 수=4] [상황 id …]
// 늘 옳게 고르는 손(test/headless.js의 playAce)으로 끝까지 해 보아 별 셋이 나오는 판만 남긴다. 경기 엔진이나 상황을 고치면 다시 돌릴 것(test/deals.test.js가 어긋난 판을 찾아냄).
import { fork } from 'node:child_process'; import { readFileSync, writeFileSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
import { ALL, byId, deal, makeGame, playAce } from '../../test/headless.js'; import { needsBake, byLevel, rawDeal } from '../../src/game/sits/index.js'; import { THINK } from '../../src/game/roles/think.js';

const OUT = fileURLToPath(new URL('../../src/game/deals.js', import.meta.url)), trim = (o) => JSON.parse(JSON.stringify(o, (k, v) => (typeof v === 'number' ? +v.toFixed(5) : v)));
function make(id, lv, k) { // k번째 후보. 옳게 골랐을 때 별 셋이 아니면 버림
  const s = byId(id), seed = 1000 + lv * 5000 + k * 7, raw = rawDeal(s, seed, lv); if (!raw || (s.rounds ? raw.length < 3 || raw.some((x) => !x || 'hit' in x && !x.hit) : 'hit' in raw && !raw.hit)) return null;
  const e = { s: seed, v: trim(raw) }; for (const l of byLevel(s) ? [lv] : [0, 1, 2]) for (const f of [0.1, 0.8]) { const o = playAce(makeGame({ level: l }), deal(s, { level: l, set: e }), { think: Math.max(0.3, f * THINK[l]) }); if (!o.done || o.res.stars !== 3) return null; } return e;
}
if (process.argv[2] === 'worker') { process.on('message', ([id, lv, k]) => { let e = null; try { e = make(id, lv, k); } catch (x) { console.error(id, x.message); } process.send([id, lv, k, e]); }); process.send('ready'); }
else {
  const [,, n = 12, w = 4, ...ids] = process.argv, old = ids.length ? JSON.parse(readFileSync(OUT, 'utf8').match(/JSON\.parse\('(.*)'\)/s)[1]) : {}, L = ALL.filter((s) => needsBake(s) && (!ids.length || ids.includes(s.id))), J = L.flatMap((s) => (byLevel(s) ? [0, 1, 2] : [0]).map((lv) => ({ id: s.id, lv, got: [], k: 0, out: 0 }))), T0 = Date.now(), tries = +n * 5;
  const next = () => J.filter((j) => j.got.length + j.out < +n && j.k < tries).sort((a, b) => a.out - b.out || a.k - b.k)[0], done = () => {
    for (const s of L) old[s.id] = (byLevel(s) ? [0, 1, 2] : [0]).map((lv) => J.find((j) => j.id === s.id && j.lv === lv).got.sort((a, b) => a.s - b.s)); writeFileSync(OUT, `// 미리 깔아 둔 판. tools/deals/bake.mjs가 만듦(손으로 고치지 말 것). { 상황: [난이도별 [{ s: 씨앗, v: 판 }]] }\nexport const DEALS = JSON.parse('${JSON.stringify(old).replaceAll('\\', '\\\\').replaceAll("'", "\\'")}');\n`);
    for (const j of J) if (j.got.length < +n) console.log('모자람', j.id, j.lv, j.got.length + '/' + n, '시도', j.k); console.log('끝', J.length, '묶음', ((Date.now() - T0) / 1000).toFixed(0) + '초', (readFileSync(OUT).length / 1024).toFixed(0) + 'KB'); process.exit(0); };
  let busy = 0; for (let i = 0; i < +w; i++) { const c = fork(fileURLToPath(import.meta.url), ['worker'], { execArgv: process.execArgv }), give = () => { const j = next(); if (!j) { if (!busy) done(); return setTimeout(give, 200); } j.out++; busy++; c.send([j.id, j.lv, j.k++]); }; c.on('message', (m) => { if (m !== 'ready') { const j = J.find((x) => x.id === m[0] && x.lv === m[1]); j.out--; busy--; if (m[3] && j.got.length < +n) { j.got.push(m[3]); if (j.got.length === +n) console.log(j.id, j.lv, '다 됨. 시도', j.k); } } give(); }); }
}
