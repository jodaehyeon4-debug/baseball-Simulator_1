// 앱 시작: 무대를 불러오고, 첫 화면과 경기를 오간다.
import { Stage } from '../game/stage.js';
import { Game } from '../game/game.js';
import { Input } from '../game/input.js';
import { Hud } from './hud.js';
import { ALL, deal } from '../game/sits/index.js';

const q = new URLSearchParams(location.search), canvas = document.getElementById('view'), hud = new Hud(document.getElementById('hud')), test = q.has('test');
const stage = await Stage.create({ canvas, quality: +(q.get('q') ?? 2), time: q.get('time') || 'day', preserve: test }), input = new Input(canvas), game = new Game({ stage, hud, input });
const fit = () => { stage.size(innerWidth, innerHeight, Math.min(devicePixelRatio, +(q.get('dpr') || 1.25))); hud.size(innerWidth, innerHeight); }; addEventListener('resize', fit); fit();
game.level = +(q.get('lv') ?? 1); let i = 0;
const pick = {}, open = (k, seed) => { i = (k + ALL.length) % ALL.length; game.load(deal(ALL[i], { seed, level: game.level, opt: pick[ALL[i].id] })); };
game.onAct = (a, v) => { if (a === 'opt') { const s = ALL[i], [id, n] = v.split(':'), o = s.opts.find((x) => x.id === id); (pick[s.id] ||= {})[id] = o.L[+n][0]; return open(i, game.top.seed); } if (a === 'next') open(i + 1); if (a === 'quit') open(i); };
open(Math.max(0, ALL.findIndex((s) => s.id === q.get('s'))), q.has('seed') ? +q.get('seed') : undefined);
Object.assign(window, { game, stage, hud, open, SITS: ALL });
if (!test) { let last = performance.now(); const loop = (t) => { const dt = (t - last) / 1000; last = t; game.frame(dt); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
if (test) document.body.classList.add('test'); window.ready = true;
