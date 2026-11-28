// 기본 1~4장 장면 연출. 판정은 judge.js(엔진), 공은 physics.js(물리엔진).
import * as THREE from 'three';
import { v3, fromUV } from './stage.js';
import { Player, Ball } from './actors.js';
import { simulate, sampleAt, launch, aimPitch, R as BALL_R } from '../play/physics.js';
import { MOUND_CENTER, MOUND_R } from '../play/field.js';

const S2 = Math.SQRT1_2;
const uv = (u, v) => [(u + v) * S2, (u - v) * S2];          // → 엔진 (x, y)
export const toEngine = (p) => [p.x, -p.z, p.y];          // three → 엔진
const FPS = 30;
const RELEASE = 27 / FPS;     // Pitch 동작에서 공을 놓는 순간
const CONTACT_T = 14 / FPS;   // Swing 동작에서 맞는 순간

export const POSITIONS = {   // 수비 위치(엔진 좌표)
  1: uv(18.5, 0), 2: uv(-0.85, 0), 3: [25.5, 3.6], 4: [33.5, 17.5], 5: [3.6, 25.5], 6: [17.5, 33.5],
  7: [28, 80], 8: [68, 68], 9: [80, 28],
};
// 마운드 높이(야구장 모델 blender/field_common.py와 같은 식): 투수가 흙에 묻히지 않고 마운드 위에 서게 함
const MOUND_H = 0.254;
export function moundHeight(x, y) {
  const m = MOUND_CENTER * S2, r = Math.hypot(x - m, y - m);
  return r >= MOUND_R ? 0 : MOUND_H * (1 - (r / MOUND_R) ** 2) ** 1.6;
}
const NAMES = { 1: '투수', 2: '포수', 3: '1루수', 4: '2루수', 5: '3루수', 6: '유격수', 7: '좌익수', 8: '중견수', 9: '우익수' };

// ── 출연진(한 번 만들고 다시 씀) ─────────────────────────
export class Cast {
  constructor(stage) {
    this.stage = stage;
    this.f = {};
    for (let n = 1; n <= 9; n++) {
      this.f[n] = new Player(stage, { team: 'home', role: n === 2 ? 'catcher' : n === 1 ? 'pitcher' : 'fielder', id: n });
    }
    this.batter = new Player(stage, { team: 'away', role: 'batter', id: 'B' });
    this.ump = new Player(stage, { team: 'ump', role: 'umpire', id: 'U' });
    this.ball = new Ball(stage);
    this.all = [...Object.values(this.f), this.batter, this.ump];
    // 스트라이크 존 상자
    const zg = new THREE.BoxGeometry(0.4318, 1, 0.4318);
    this.zone = new THREE.Mesh(zg, new THREE.MeshBasicMaterial({ color: 0x7fd3ff, transparent: true, opacity: 0.16, depthWrite: false }));
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(zg), new THREE.LineBasicMaterial({ color: 0xbfeaff, transparent: true, opacity: 0.9 }));
    this.zone.add(edges);
    this.zone.rotation.y = Math.PI / 4;
    this.zone.visible = false;
    stage.scene.add(this.zone);
    // 공이 지나간 자리 표시
    this.mark = new THREE.Mesh(new THREE.RingGeometry(0.03, 0.045, 24), new THREE.MeshBasicMaterial({ color: 0xffe14d, side: THREE.DoubleSide, depthTest: false }));
    this.mark.renderOrder = 12;
    this.mark.visible = false;
    stage.scene.add(this.mark);
  }
  setZone(top, bottom, show) {
    this.zone.scale.set(1, top - bottom, 1);
    this.zone.position.copy(fromUV(0.22, 0, (top + bottom) / 2));
    this.zone.visible = show;
  }
  resetLineup() {
    for (let n = 1; n <= 9; n++) {
      const p = this.f[n];
      p.show(true).setRole(n === 2 ? 'catcher' : n === 1 ? 'pitcher' : 'fielder');
      p.place(...POSITIONS[n], n === 1 ? moundHeight(...POSITIONS[1]) : 0).face(0.3, 0.3);
      p.setLabel(null);
      p.play(n === 2 ? 'CatcherSquat' : n === 1 ? 'Idle' : 'Ready', { loop: true, fade: 0 });
    }
    this.f[1].face(0, 0);
    this.f[2].face(...uv(18, 0));
    this.batter.show(true).place(...uv(0.25, -0.95)).face(...uv(0.25, 0.05));
    this.batter.play('BatStance', { loop: true, fade: 0 });
    this.ump.show(true).place(...uv(-1.75, -0.32)).face(...uv(18, 0));
    this.ump.play('UmpReady', { loop: true, fade: 0 });
    this.ball.hide();
    this.mark.visible = false;
  }
  labelAll(color) {
    for (let n = 1; n <= 9; n++) this.f[n].setLabel(`${n} ${NAMES[n]}`, color);
  }
  update(dt) { for (const p of this.all) p.update(dt); }
  // 투수 손이 공을 놓는 위치(엔진 좌표)
  releasePoint() {
    const p = this.f[1];
    p.setGrip('R', 'four', 1);
    p.pose('Pitch', RELEASE);
    const w = p.ballInHand('R').pos;
    p.play('Idle', { loop: true, fade: 0 });
    return toEngine(w);
  }
}

// ── 투구 장면 만들기(2·3장 공용) ───────────────────────────
function pitchScene(cast, { x, z, bounced = false, speed = 36, swing = false, afterContact = null, bunt = false }) {
  const from = cast.releasePoint();
  const [tx, ty] = uv(0.22, x);
  let traj, aimSpin = null;
  if (bounced) {
    const [gx, gy] = uv(2.2, x * 0.8);
    const aim = aimPitch(from, [gx, gy, BALL_R], speed * 0.85, 1200);
    traj = simulate(from, aim.v0, { spin: aim.spin, stopWhen: (s) => (s.p[0] + s.p[1]) * S2 <= -0.85, maxT: 3 });
  } else {
    const aim = aimPitch(from, [tx, ty, z], speed);
    aimSpin = aim.spin;
    traj = simulate(from, aim.v0, { spin: aim.spin, airOnly: true, untilU: -0.85, maxT: 3 });
  }
  // 홈플레이트를 지나는 시각
  const cross = traj.samples.find((s) => (s.x + s.y) * S2 <= 0.22) || traj.samples[traj.samples.length - 1];
  const tCross = RELEASE + cross.t;
  const events = [
    { t: 0, fn: () => { cast.f[1].setGrip('R', 'four', 1); cast.f[1].play('Pitch', { fade: 0.1 }); } },
    { t: RELEASE, fn: () => { cast.f[1].setGrip('R', 'release', 1); cast.ball.spin = aimSpin; } },
  ];
  if (bunt) events.push({ t: 0.25, fn: () => cast.batter.play('Bunt', { fade: 0.25 }) });
  if (swing) events.push({ t: Math.max(0.05, tCross - CONTACT_T), fn: () => cast.batter.play('Swing', { fade: 0.08 }) });
  let after = null;
  if (afterContact) {
    after = afterContact(tCross, cross);
  }
  const end = after ? after.end : RELEASE + traj.end.t + 0.8;
  return {
    duration: end,
    events,
    tCross,
    cross,
    last: 0,
    update(t) {
      if (t < RELEASE) {
        const h = cast.f[1].ballInHand('R');
        cast.ball.set(h.pos, { trail: false }); cast.ball.setQuat(h.quat);
        return;
      }
      if (after && t >= tCross) { after.update(t); return; }
      const s = sampleAt(traj, t - RELEASE);
      cast.ball.set(v3(s.x, s.y, s.h));
      cast.ball.rotate(Math.max(0, t - RELEASE - this.last)); this.last = t - RELEASE;
    },
  };
}

// ── 장 정의 ────────────────────────────────────────────
export const CHAPTER_SCENES = {
  1: (cast, q) => {
    cast.resetLineup();
    cast.batter.show(false);
    return { duration: 0.1, events: [], update() {}, camera: q.type === 'pick' ? 'tour' : 'tour', pick: q.type === 'pick' };
  },

  2: (cast, q, data) => {
    cast.resetLineup();
    for (const n of [3, 4, 5, 6, 7, 8, 9]) cast.f[n].show(false);
    cast.setZone(data.zone.top, data.zone.bottom, true);
    const p = q.pitch;
    const sc = pitchScene(cast, { x: p.x, z: p.z, bounced: p.bounced, swing: p.swung });
    const showMark = () => {
      cast.mark.position.copy(v3(sc.cross.x, sc.cross.y, sc.cross.h));
      cast.mark.lookAt(cast.stage.camera.position);
      cast.mark.visible = true;
    };
    sc.events.push({ t: sc.tCross + 0.05, fn: showMark });
    sc.camera = 'umpire';
    sc.reveal = (ans) => { if (ans.correct === '스트라이크') cast.ump.play('UmpStrike', { fade: 0.15 }); };
    return sc;
  },

  3: (cast, q) => {
    cast.resetLineup();
    for (const n of [7, 8, 9]) cast.f[n].show(false);
    cast.setZone(1.05, 0.5, false);
    const k = q.kind;
    let opt;
    if (k === 'ball') opt = { x: 0.42, z: 0.72 };
    else if (k === 'strike') opt = q.swing ? { x: 0.25, z: 0.55, swing: true } : { x: 0.05, z: 0.85 };
    else if (k === 'foul') {
      opt = { x: 0.1, z: 0.9, swing: true, afterContact: (tc, c) => {
        const L = launch({ speed: 24, angle: 52, spray: 158, rpm: 2500, from: [c.x, c.y, c.h] });
        const tr = simulate(L.p0, L.v0, { spin: L.spin, maxT: 6 });
        return { end: tc + Math.min(tr.end.t, 3.5) + 0.5, update: (t) => { const s = sampleAt(tr, t - tc); cast.ball.set(v3(s.x, s.y, s.h)); } };
      } };
    } else if (k === 'foul_bunt') {
      opt = { x: 0.0, z: 0.85, bunt: true, afterContact: (tc, c) => {
        const L = launch({ speed: 7, angle: -12, spray: 104, rpm: 0, from: [c.x, c.y, c.h] });
        const tr = simulate(L.p0, L.v0, { spin: L.spin, maxT: 5 });
        return { end: tc + Math.min(tr.end.t, 3) + 0.4, update: (t) => { const s = sampleAt(tr, t - tc); cast.ball.set(v3(s.x, s.y, s.h)); } };
      } };
    } else if (k === 'foul_tip') {
      opt = { x: 0.05, z: 0.95, swing: true, afterContact: (tc, c) => {
        const L = launch({ speed: 30, angle: 6, spray: 225, rpm: 0, from: [c.x, c.y, c.h] });
        const tr = simulate(L.p0, L.v0, { airOnly: true, untilU: -0.85, maxT: 1 });
        return { end: tc + tr.end.t + 0.8, update: (t) => { const s = sampleAt(tr, t - tc); cast.ball.set(v3(s.x, s.y, s.h)); } };
      } };
    }
    const sc = pitchScene(cast, opt);
    sc.camera = 'broadcast';
    sc.reveal = (ans) => {
      if (ans.correct === '삼진 아웃') cast.ump.play('UmpStrike', { fade: 0.15 });
      else if (k === 'foul' || k === 'foul_bunt') cast.ump.play('UmpFoul', { fade: 0.15 });
    };
    return sc;
  },

  4: (cast, q) => {
    cast.resetLineup();
    cast.setZone(1, 0.5, false);
    const sim = q.sim;
    const L = launch(sim);
    const opts = { spin: L.spin };
    if (sim.touchX) opts.stopWhen = (s) => s.landed && s.p[0] >= sim.touchX;
    const tr = simulate(L.p0, L.v0, opts);
    const tHit = 0.55;
    const events = [{ t: tHit - CONTACT_T, fn: () => cast.batter.play('Swing', { fade: 0.08 }) },
      { t: tHit + 0.3, fn: () => { cast.batter.setRole('runner'); cast.batter.play('Run', { loop: true }); } }];
    // 1루수가 공을 건드리는 장면
    if (sim.touchX && tr.events.stopped) {
      const st = tr.events.stopped;
      const f3 = cast.f[3];
      events.push({ t: 0.01, fn: () => { f3.place(st.x + 1.5, st.y - 1.2).face(st.x, st.y); } });
      events.push({ t: tHit + st.t - 0.35, fn: () => f3.play('Field', { fade: 0.1 }) });
    }
    const far = Math.hypot(tr.end.x, tr.end.y) > 45 || tr.events.hitPole;
    const runFrom = cast.batter.obj.position.clone();
    const runDir = v3(27.43, 0, 0).sub(runFrom).normalize();
    return {
      duration: tHit + Math.min(tr.end.t, 7) + 0.6,
      events,
      camera: far ? 'high' : 'first',
      update(t) {
        if (t < tHit) { cast.ball.hide(); return; }
        const s = sampleAt(tr, t - tHit);
        cast.ball.set(v3(s.x, s.y, s.h));
        const run = Math.max(0, t - tHit - 0.3) * 7.5;
        if (run > 0) cast.batter.obj.position.copy(runFrom.clone().addScaledVector(runDir, Math.min(run, 27)));
        cast.batter.obj.rotation.y = Math.atan2(runDir.x, runDir.z);
      },
      reveal: (ans) => {
        const u = cast.ump;
        if (ans.correct === '페어') {
          const e = tr.events.settled || tr.events.firstLand || tr.events.stopped || { x: 40, y: 40 };
          u.face(e.x >= 0 && e.y >= 0 ? e.x : 30, e.x >= 0 && e.y >= 0 ? e.y : 30);
          u.play('UmpFair', { fade: 0.15 });
        } else {
          u.play('UmpFoul', { fade: 0.15 });
        }
      },
      traj: tr,
    };
  },
};
