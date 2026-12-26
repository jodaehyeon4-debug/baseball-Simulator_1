// 규칙 교실의 선수: 게임과 같은 선수 모델과 동작(gfx/actor.js)을, 장면 코드가 쓰는 예전 이름(place·face·play·worldOf)으로 다룸
// obj는 "이 사람이 있어야 할 자리와 방향"만 적는 빈 마디이고, 화면의 몸은 매 화면 그 자리를 사람답게 따라간다.
import * as THREE from 'three';
import { v3 } from './stage.js';
import { MOVE, anchor, wrap, yawOf } from '../sim/body.js';
import { nameOf } from '../game/roster.js';
import { uv } from '../play/plan.js';
import { mirrorRoot, Ball } from './oldhand.js';
import { labelSprite } from './tags.js';
import { sfx } from './sfx.js';

export { mirrorRoot, Ball };
export const RELEASE = MOVE.Pitch_A.release;       // 투구 동작에서 공을 놓는 순간(초)
export const CONTACT_T = 1.0;                      // 스윙을 시작해서 맞기까지(다리를 들어 내딛는 것부터)
const LATE = 14 / 30;                              // 단추를 누른 뒤 맞기까지(타자가 되어 보기, 연출 대본)
const UMP_CALL = { UmpStrike: 'strike', UmpOut: 'out', UmpSafe: 'safe', UmpFoul: 'foul' };
const OUTFIT = { fielder: 'fielder', pitcher: 'pitcher', catcher: 'catcher', batter: 'batter', runner: 'runner', umpire: 'plateump' };
// 서 있는 자세
const STAND = { Idle: 'Idle', Ready: 'Ready', Lead: 'Lead', CatcherSquat: 'CatchSet', UmpReady: 'UmpSet', BatStance: 'Stance_A', Run: null };
// 한 번 하는 동작: 새 동작 이름, 시작하는 초, 끝난 뒤 서 있는 자세(없으면 마지막 모습으로 멈춤)
const ACT = {
  Pitch: ['Pitch_A', 0, 'Ready'], PitchOver: ['Pitch_Over', 0, 'Ready'], PitchSide: ['Pitch_Side', 0, 'Ready'], PitchSub: ['Pitch_Sub', 0, 'Ready'], PitchWindup: ['Pitch_B', 0, 'Ready'],
  Throw: ['Throw', 0, 'Idle'], Field: ['Field', 0.02, 'Ready'], CatchHigh: ['CatchHigh', 0.06, 'Idle'], Receive: ['Receive', 0, 'Idle'], TagLow: ['TagLow', 0.2, 'Idle'],
  Slide: ['Slide', 0, null], Bunt: ['Bunt', 0.1, null], UmpStrike: ['UmpStrike', 0.2, 'UmpSet'], UmpOut: ['UmpOut', 0.1, 'Idle'], UmpSafe: ['UmpSafe', 0.05, 'Idle'], UmpFoul: ['UmpFoul', 0, 'Idle'], UmpFair: ['UmpFair', 0, 'Idle'], UmpInfieldFly: ['UmpInfieldFly', 0, 'Idle'],
};
const PROXY = new THREE.CylinderGeometry(0.45, 0.45, 1.9, 8).translate(0, 0.95, 0), HIDDEN = new THREE.MeshBasicMaterial({ visible: false });
const V = new THREE.Vector3(), W = new THREE.Vector3(), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const PLATE = uv(0.3, 0);                          // 방망이와 공이 만나는 곳
let made = 0;

export class Player {
  constructor(stage, { team = 'home', role = 'fielder', id = '' } = {}) {
    this.stage = stage; this.id = id; this.role = role; this.team = team;
    const n = made++, i = team === 'ump' ? 0 : typeof id === 'number' ? id - 1 : id === 'B' ? 3 : /^R[123]$/.test(id) ? +id[1] + 4 : 9;
    this.a = stage.troupe.actor('C' + n, team, OUTFIT[role], i);
    this.name = team === 'ump' ? '' : nameOf(team, i);
    this.obj = new THREE.Group(); this.obj.userData.player = this;
    const hit = new THREE.Mesh(PROXY, HIDDEN); hit.userData.player = this; this.obj.add(hit);      // 누르기 판정용(보이지 않음)
    stage.scene.add(this.obj);
    this.b = { left: false, n: 0, act: null, base: 'Idle', outBlend: 0.3, x: 0, y: 0, h: 0, yaw: 0, vx: 0, vy: 0, up: null };
    this.off = [0, 0]; this.fresh = true; this.now = null; this.hand = 'R'; this.current = null;
    this.a.look(() => this.gaze());
  }

  setRole(role) {
    if (this.role === 'batter' && role === 'runner' && this.obj.visible && !this.fresh) this.drop = true;
    this.role = role; const o = this.id === 3 && role === 'fielder' ? 'first' : OUTFIT[role] || 'fielder';
    if (this.a.a.outfit !== o && !(this.drop && o === 'runner')) this.a.a.setOutfit(o);
    return this;
  }
  // 왼손잡이: 홈–투수 선에 비친 거울 공간에 자리를 적음(오른손 기준 좌표). keep이면 보이는 자리는 그대로
  setHand(h = 'R', keep = false) {
    if (this.hand !== h) { const target = h === 'L' ? mirrorRoot(this.stage) : this.stage.scene; if (keep) target.attach(this.obj); else target.add(this.obj); this.hand = h; if (!keep) this.fresh = true; }
    if (!keep) this.obj.scale.set(1, 1, 1);
    return this;
  }
  place(x, y, h = 0) { this.obj.position.copy(v3(x, y, h)); return this; }
  face(tx, ty) { const p = this.obj.position, t = v3(tx, ty, 0); this.obj.rotation.set(0, Math.atan2(t.x - p.x, t.z - p.z), 0); return this; }
  show(v = true) { if (v && !this.obj.visible) this.fresh = true; this.obj.visible = v; if (!v) this.a.show(false); return this; }

  // 있어야 할 자리(거울 공간이면 비친 자리)
  target() {
    this.obj.updateWorldMatrix(true, false); const m = this.obj.matrixWorld; V.setFromMatrixPosition(m); W.set(m.elements[8], 0, m.elements[10]);
    return { x: V.x, y: -V.z, h: V.y, yaw: yawOf(W.x, -W.z) };
  }
  at(p, yaw) { const s = this.a.a.scale, fx = Math.sin(yaw), fy = -Math.cos(yaw), l = p[0] * s * (this.b.left ? -1 : 1), f = p[1] * s; return [fx * f - fy * l, fy * f + fx * l]; }
  shift(p, k = 1) { this.off[0] += p[0] * k; this.off[1] += p[1] * k; }

  play(name, { loop = false, fade = 0.15, speed = 1, lead } = {}) {
    const b = this.b, T = this.target(); if (UMP_CALL[name]) sfx.call(UMP_CALL[name]); this.aim = null;
    if (fade === 0) { this.fresh = true; this.off = [0, 0]; }
    if (this.role === 'batter' && this.drop) this.drop = false;
    b.left = this.hand === 'L';
    if (name in STAND) {
      const was = b.act?.name; if (STAND[name]) b.base = name === 'Ready' && this.id >= 7 ? 'ReadyOF' : name === 'Idle' && this.role === 'batter' ? 'Rest' : STAND[name];
      if (was === 'Slide' && name !== 'Run') { this.start('SlideUp', 0, 'Idle', 0.25); return this.current; }
      if (b.act) this.end(clamp(fade, 0.2, 0.35)); if (name === 'BatStance') this.stance(T, 'A'); this.current = this.grip_(null); return this.current;
    }
    if (name === 'Swing' || name === 'Load') {
      const c = this.batAim ? toField(this.batAim) : [...PLATE, 0.85], clip = c[2] < 0.66 ? 'Swing_Low' : 'Swing_A', m = MOVE[clip], from = m.contact - (name === 'Load' ? CONTACT_T : lead ?? LATE);
      if (!(b.act?.name === clip && b.act.t >= from - 0.02)) this.start(clip, from, null, Math.max(fade, 0.12)); b.act.stop = name === 'Load' ? m.contact - LATE : 0; b.act.halt = name === 'Load';
      if (this.batAim) { const q = this.at(m.bat, T.yaw), home = [T.x + this.off[0] + q[0], T.y + this.off[1] + q[1]], d = [c[0] - home[0], c[1] - home[1]], l = Math.hypot(...d), k = Math.min(1, 0.4 / (l || 1)); this.aim = { d: d.map((v) => v * k), t: 0, T: 0.3 }; }
      return this.current;
    }
    const A = ACT[name] || (MOVE[name] ? [name, 0, 'Idle'] : null); if (!A) { console.warn('동작 없음', name); return null; }
    this.start(A[0], A[1], A[2], Math.max(fade, 0.1), speed); return this.current;
  }
  start(clip, from, then, blend, rate = 1) {
    const b = this.b; if (b.act) this.shift(this.at(anchor(b.act.name, b.act.t), this.yaw ?? b.yaw)); if (b.act) this.shift(this.at(anchor(clip, from), this.yaw ?? b.yaw), -1);
    b.act = { name: clip, t: from, rate, blend, mirror: false, then }; b.n++; this.current = this.grip_(b.act);
  }
  end(blend = 0.3) { const b = this.b, A = b.act; if (!A) return; this.shift(this.at(anchor(A.name, A.t), b.yaw)); b.act = null; b.n++; b.outBlend = blend; }
  grip_(act) { return act ? { get paused() { return !!act.halt_; }, set paused(v) { act.halt_ = v; } } : { paused: false }; }
  // 타석에 서는 자리: 방망이 가운데가 홈플레이트 위에 오도록
  stance(T, c) { const q = this.at(MOVE['Swing_' + c].bat, T.yaw); this.off = [PLATE[0] - q[0] - T.x, PLATE[1] - q[1] - T.y]; }
  pose(name, t = 0) { this.play(name, { fade: 0 }); if (this.b.act) { this.b.act.t = t; this.b.act.halt_ = true; } this.fresh = true; this.update(0); }
  setGrip() {}                                      // 손가락은 동작 자료에 들어 있음(그립은 구종 연구실의 '그립 가까이 보기'에서)

  update(dt = 0) {
    const a = this.a, b = this.b, T = this.target(), was = this.was; if (!this.obj.visible) { a.show(false); this.was = null; this.fresh = true; return; }
    if (!a.visible) a.show(true);
    const dx = was ? T.x - was.x : 0, dy = was ? T.y - was.y : 0, d = Math.hypot(dx, dy); if (!was || d > Math.max(0.9, 16 * dt)) this.fresh = true;
    if (this.fresh) { this.fresh = false; if (!(this.role === 'batter' && /^Stance|^Swing|^Bunt/.test(b.act?.name || b.base))) this.off = [0, 0]; else if (!b.act) this.stance(T, 'A'); b.vx = b.vy = 0; b.yaw = T.yaw; b.n++; a.first = true; a.place(T.x, T.y, T.yaw); }
    else if (dt > 0) {
      const k = 1 - Math.exp(-dt * 14); b.vx += (dx / dt - b.vx) * k; b.vy += (dy / dt - b.vy) * k; if (this.low) b.vx = b.vy = 0; const v = Math.hypot(b.vx, b.vy);
      if (v > 0.8) { const e = Math.exp(-dt * 2.6); this.off = this.off.map((q) => q * e); }
      const w = wrap(T.yaw - b.yaw); b.yaw = wrap(b.yaw + clamp(w * Math.min(1, dt * 14), -13 * dt, 13 * dt));
    }
    this.was = T; this.yaw = b.yaw;
    if (this.aim && dt > 0) { const A = this.aim, s = (t) => { t = clamp(t / A.T, 0, 1); return t * t * (3 - 2 * t); }, g = s(A.t + dt) - s(A.t); A.t += dt; this.shift(A.d, g); if (A.t >= A.T) this.aim = null; }
    const A = b.act; if (A && !A.halt_) { A.t += dt * A.rate; if (A.halt && A.t > A.stop) A.t = A.stop; const dur = MOVE[A.name].dur; if (A.t >= dur) { if (A.then) { b.base = this.id >= 7 && A.then === 'Ready' ? 'ReadyOF' : A.then; this.end(0.35); } else A.t = dur; } }
    if (this.drop && (!A || A.t >= MOVE[A.name].dur - 0.05 || !/^Swing/.test(A.name))) { this.drop = false; b.act && this.end(0.25); a.body = b; this.stage.troupe.dropBat(a); a.a.setOutfit('runner'); }
    b.x = T.x + this.off[0]; b.y = T.y + this.off[1]; b.h = T.h; this.catching(); a.follow(b, dt); a.update(dt, this.stage.camera);
    const bunt = A?.name === 'Bunt' && this.role === 'batter'; if (bunt || a.held?.visible) { if (bunt !== (a.a.outfit === 'runner') && this.role === 'batter') a.a.setOutfit(bunt ? 'runner' : 'batter'); this.stage.troupe.holdBat(a, bunt); }
  }
  // 공이 가까이 오면 글러브를 공 쪽으로 내밂
  catching() {
    const q = this.stage.ballAt?.(), a = this.a, b = this.b; if (!q || this.role === 'batter' || this.role === 'runner' || this.role === 'umpire' || a.reach) return;
    const g = a.pocket(), d = Math.hypot(q[0] - g[0], q[1] - g[1], q[2] - g[2]), m = b.act && MOVE[b.act.name], near = b.act ? m.catch !== undefined && Math.abs(b.act.t - m.catch) < 0.14 && d > 0.04 && d < 1.6 : this.role === 'catcher' && d > 0.08 && d < 4.5 && this.stage.ballSpeed > 12;
    if (near) a.glove(() => this.stage.ballAt() || q, { lead: 0.11, hold: 0.10, out: 0.3, max: 0.6 });
  }
  gaze() { const q = this.stage.ballAt?.(); return q && Math.hypot(q[0] - this.b.x, q[1] - this.b.y) > 0.7 ? q : this.role === 'umpire' || this.role === 'catcher' || this.role === 'batter' ? [13, 13, 1.6] : null; }

  setLabel(text, color) {
    if (this.label) { this.obj.remove(this.label); this.label.material.map?.dispose(); this.label.material.dispose(); }   // 글자 그림을 GPU에서 내림
    if (!text) { this.label = null; return; }
    this.label = labelSprite(text, color); this.label.position.set(0, 2.35, 0); this.obj.add(this.label);
  }
  // 몸의 한 곳(three 좌표)
  worldOf(name) {
    const a = this.a, p = name === 'hand.L' ? a.pocket() : name === 'hand.R' ? a.handBall() : null; if (p) return v3(...p);
    return a.a.bone(name === 'chest' ? 'chest' : 'fore_r', new THREE.Vector3());
  }
  ballInHand() { return { pos: v3(...this.a.handBall()), quat: this.a.a.boneQuat('hand_r') }; }
}
const toField = (p) => [p.x, -p.z, p.y];
