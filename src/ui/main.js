// 앱 시작: 무대를 불러오고, 첫 화면과 경기를 오간다.
import { Stage } from '../game/stage.js';
import { Game } from '../game/game.js';
import { Input } from '../game/input.js';
import { Hud } from './hud.js';
import { INFIELD } from '../game/sits/infield.js';
import { rng } from '../sim/base.js';

const q = new URLSearchParams(location.search), canvas = document.getElementById('view'), hud = new Hud(document.getElementById('hud')), test = q.has('test');
const stage = await Stage.create({ canvas, quality: +(q.get('q') ?? 2), time: q.get('time') || 'day', preserve: test }), input = new Input(canvas), game = new Game({ stage, hud, input });
const fit = () => { stage.size(innerWidth, innerHeight, Math.min(devicePixelRatio, +(q.get('dpr') || 1.25))); hud.size(innerWidth, innerHeight); }; addEventListener('resize', fit); fit();
game.level = +(q.get('lv') ?? 1); let i = 0; const all = [...INFIELD];
export function deal(s, seed = (Math.random() * 1e9) | 0) { const r = rng(seed), d = { ...s, seed, key: s.id + seed }; return Object.assign(d, s.deal?.(d, r)); }
const open = (k, seed) => { i = (k + all.length) % all.length; const s = deal(all[i], seed); s.pitch ||= { type: 'four', to: [0.05, 0.72] }; s.hit && (s.pitch.to = [0.02, 0.7]); game.load(s); };
game.onAct = (a) => { if (a === 'next') open(i + 1); if (a === 'quit') open(i); };
open(all.findIndex((s) => s.id === q.get('s')) >= 0 ? all.findIndex((s) => s.id === q.get('s')) : 0, q.has('seed') ? +q.get('seed') : undefined);
Object.assign(window, { game, stage, hud, open });
if (!test) { let last = performance.now(); const loop = (t) => { const dt = (t - last) / 1000; last = t; game.frame(dt); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
window.ready = true;
