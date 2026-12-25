// 앱 시작: 야구장을 불러오고 첫 화면을 연다.
import { Stage } from '../game/stage.js';
import { Game } from '../game/game.js';
import { Input } from '../game/input.js';
import { ALL, deal } from '../game/sits/index.js';
import { Match } from '../game/match.js';
import { UmpMatch } from '../game/umpmatch.js';
import { SoloMatch } from '../game/solo.js';
import { Hud } from './hud.js';
import { Store } from './store.js';
import { App } from './app.js';
import { Sound } from '../game/sound.js';
import { Cheer } from '../game/cheer.js';
import { Talk } from '../game/talk.js';
import { Pace, rungsFor } from '../game/pace.js';

const q = new URLSearchParams(location.search), $ = (id) => document.getElementById(id), test = q.has('test'), load = $('load'), canvas = $('view');
// 불러온 만큼 주자가 베이스를 돎
const step = (v) => { load.querySelector('.q').style.strokeDashoffset = 100 - v * 100; load.querySelectorAll('rect').forEach((e, i) => e.classList.toggle('on', v >= (i + 1) / 4 - 0.01)); };
const fail = (e) => { console.error(e); load.querySelector('p').innerHTML = '야구장을 열지 못했어요<small>인터넷이 연결되어 있는지 확인하고 새로 고침을 해 주세요.<br>그래도 안 되면 다른 기기에서 열어 보세요.</small>'; };

async function start() {
  const store = new Store(), look = store.opt.look, quality = q.has('q') ? +q.get('q') : look === 'high' ? 2 : 1;
  const stage = await Stage.create({ canvas, quality, time: q.get('time') || 'day', preserve: test, onProgress: step }), hud = new Hud($('hud')), input = new Input(canvas), sound = new Sound(), game = new Game({ stage, hud, input, sound }); sound.cheer = game.cheer = new Cheer({ sound, fans: stage.park.fans, hud }); sound.talk = game.talk = new Talk({ sound, hud });
  const app = new App({ root: $('menu'), game, hud, store, sound, stage }), fix = q.has('dpr') ? +q.get('dpr') : 0; let scale = fix || 1, pace = null;
  const fit = () => { stage.size(innerWidth, innerHeight, scale); hud.size(innerWidth, innerHeight); }; addEventListener('resize', fit);
  hud.touch(input.touch); addEventListener('pointerdown', (e) => hud.touch(input.touch = e.pointerType !== 'mouse'), true);          // 손가락으로 만지는 기기에서는 자판 표시를 숨기고 손가락 안내를 보여 줌
  // 화면 설정: 기기에 맞는 그림 크기를 스스로 찾고, 찾은 것을 다음에도 씀
  const tune = (look) => { if (fix) return fit(); const f = store.d.fit, L = rungsFor(look, devicePixelRatio || 1); pace = new Pace({ rungs: L, at: f?.look === look ? f.i : 0, set: (r, i) => { scale = r.s; stage.lite(r.lite); fit(); if (pace) { store.d.fit = { look, i }; store.save(); } } }); }; tune(look); app.onLook = (v) => { if (v !== app.look0) { app.look0 = v; tune(v); } }; app.look0 = look; if (q.has('lv')) game.level = +q.get('lv');
  // 주소로 바로 들어가기: ?s=상황 이름, ?match=수비 번호(0은 심판), ?solo=이닝 수
  const seed = q.has('seed') ? +q.get('seed') : undefined; if (q.has('solo')) { app.scr = 'home'; app.solo(new SoloMatch({ innings: +q.get('solo') || 9, me: store.me.pos, level: game.level, seed })); } else if (q.has('match')) { app.run = { match: true, from: { s: 'home', a: {} } }; app.enter(); app.run.ump = q.get('match') === '0'; game.startMatch(app.run.ump ? new UmpMatch({ level: game.level, seed }) : new Match({ pos: +q.get('match') || 6, level: game.level, seed })); } else if (q.has('s')) { const s = ALL.find((x) => x.id === q.get('s')) || ALL[0]; app.scr = 'home'; app.run = { id: s.id, L: [s.id], from: { s: 'home', a: {} } }; app.enter(); game.load(deal(s, { seed, level: game.level })); } else app.show(q.get('go') || 'home');
  const t0 = performance.now(); await stage.warm(); if (test) window.warmMs = performance.now() - t0;
  if (test) { Object.assign(window, { game, stage, hud, app, store, sound, SITS: ALL }); document.body.classList.add('test'); load.remove(); window.ready = true; return; }
  let last = performance.now(); const loop = (t) => { requestAnimationFrame(loop); const dt = (t - last) / 1000; last = t; try { app.frame(dt); } catch (e) { app.trouble(e); } if (!document.hidden) pace?.frame(dt); }; requestAnimationFrame(loop); requestAnimationFrame(() => requestAnimationFrame(() => { load.classList.add('done'); setTimeout(() => load.remove(), 600); }));
}
start().catch(fail);
