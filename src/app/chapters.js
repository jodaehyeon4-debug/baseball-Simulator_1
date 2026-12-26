// 기본 1~4장 장면 연출. 판정은 judge.js(엔진), 공은 physics.js(물리엔진).
import * as THREE from 'three';
import { v3, fromUV } from './stage.js';
import { Player, Ball, RELEASE, CONTACT_T } from './actors.js';
import { simulate, sampleAt, launch, aimPitch, R as BALL_R } from '../play/physics.js';
import { MOUND_CENTER, MOUND_R } from '../play/field.js';
import { defensePlay } from './defense.js';
import * as RULES from '../rules.js';
import { planPlay, BATTER_SPOT } from '../play/plan.js';
import { playAfterContact, placeRunners, walkAfter } from './plays.js';
import { sfx } from './sfx.js';
import { choreoScene, clearCues } from './choreo.js';

const S2 = Math.SQRT1_2;
const uv = (u, v) => [(u + v) * S2, (u - v) * S2];          // → 엔진 (x, y)
export const toEngine = (p) => [p.x, -p.z, p.y];          // three → 엔진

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
    this.runners = [1, 2, 3].map((k) => new Player(stage, { team: 'away', role: 'runner', id: 'R' + k }).show(false));   // 1·2·3루 주자
    this.callMarks = [];                            // 판정 표지(답을 고른 뒤 띄움)
    this.ump = new Player(stage, { team: 'ump', role: 'umpire', id: 'U' });
    this.ball = new Ball(stage);
    stage.ballAt = () => { const m = this.ball.mesh; return m.visible ? [m.position.x, -m.position.z, m.position.y] : null; };
    this.all = [...Object.values(this.f), this.batter, this.ump, ...this.runners];
    this.hands = { pitcher: 'R', batter: 'R' };     // 투수 우완/좌완, 타자 우타/좌타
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
    this.gen = (this.gen || 0) + 1;                // 장면이 바뀐 횟수(지난 장면의 '판정 뒤' 재생을 멈추는 데 씀)
    clearCues(this);
    for (const e of Object.values(this.extras || {})) e.show(false);
    for (const p of this.all) p.setLabel(null);    // 판정 뒤 붙인 이름표(예: '발이 먼저')가 다음 문제로 새지 않게
    this.slowK = 1;
    for (let n = 1; n <= 9; n++) {
      const p = this.f[n];
      p.setHand(n === 1 ? this.hands.pitcher : 'R');
      p.show(true).setRole(n === 2 ? 'catcher' : n === 1 ? 'pitcher' : 'fielder');
      p.place(...POSITIONS[n], n === 1 ? moundHeight(...POSITIONS[1]) : 0).face(0.3, 0.3);
      p.setLabel(null);
      p.play(n === 2 ? 'CatcherSquat' : n === 1 ? 'Idle' : 'Ready', { loop: true, fade: 0 });
    }
    this.f[1].face(0, 0);
    this.f[2].face(...uv(18, 0));
    this.batter.setHand(this.hands.batter);
    this.batter.setRole('batter');                         // 앞 장면에서 주자가 됐으면 헬멧·방망이를 다시
    this.batter.show(true).place(...uv(...BATTER_SPOT)).face(...uv(BATTER_SPOT[0], 0.05));
    this.batter.batAim = null;
    this.batter.play('BatStance', { loop: true, fade: 0 });
    this.f[2].low = false;
    this.ump.show(true).place(...uv(-1.75, -0.32)).face(...uv(18, 0));
    this.ump.play('UmpReady', { loop: true, fade: 0 });
    this.ball.hide();
    this.mark.visible = false;
    if (this.marks) for (const m of Object.values(this.marks)) m.visible = false;
    for (const r of this.runners) r.show(false);
    for (const m of this.callMarks) { this.stage.scene.remove(m); m.material?.map?.dispose(); m.material?.dispose(); }   // 판정 글자 그림도 GPU에서 내림
    this.callMarks.length = 0;
  }
  // 1장 고르기 표식: 선수 발밑의 큰 고리 + 머리 위 '?' (멀리 있는 외야수도 누르기 쉽게 고리를 크게)
  showPickMarks(on) {
    if (!this.marks) {
      this.marks = {};
      const ringGeo = new THREE.RingGeometry(0.75, 1, 40).rotateX(-Math.PI / 2);
      const fillGeo = new THREE.CircleGeometry(0.75, 40).rotateX(-Math.PI / 2);
      for (let n = 1; n <= 9; n++) {
        const g = new THREE.Group();
        const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false }));
        const fill = new THREE.Mesh(fillGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.18, depthWrite: false }));
        ring.renderOrder = fill.renderOrder = 3;
        g.add(ring, fill);
        g.userData.pickN = n;
        ring.userData.pickN = fill.userData.pickN = n;
        g.ring = ring; g.fill = fill;
        this.stage.scene.add(g);
        this.marks[n] = g;
      }
    }
    for (let n = 1; n <= 9; n++) {
      const m = this.marks[n], p = this.f[n].obj.position;
      const far = Math.hypot(p.x, p.z) > 45;
      m.position.set(p.x, p.y + 0.03, p.z);
      m.scale.setScalar(far ? 2.4 : 1.5);
      m.ring.material.color.set(0xffffff); m.fill.material.color.set(0xffffff);
      m.visible = on;
      this.f[n].setLabel(on ? '?' : null, '#ffe14d');
      if (on && this.f[n].label) this.f[n].label.scale.set(0.055, 0.0206, 1);
    }
  }
  pickMark(n, color) {
    const m = this.marks?.[n];
    if (!m) return;
    m.ring.material.color.set(color); m.fill.material.color.set(color);
  }
  labelAll(color) {
    for (let n = 1; n <= 9; n++) this.f[n].setLabel(`${n} ${NAMES[n]}`, color);
  }
  update(dt) {
    const d = dt * (this.slowK ?? 1), m = this.ball.mesh; if (d > 0) { this.stage.ballSpeed = this.ballWas ? this.ballWas.distanceTo(m.position) / d : 0; (this.ballWas ||= m.position.clone()).copy(m.position); }
    this.stage.troupe.bat(d);
    if (this.stage.cameraName === 'catcher') this.ump.obj.visible = !!this.ump.b.act;      // 포수 뒤에서 볼 때 심판이 홈플레이트를 가리지 않게, 판정할 때만 보임
    for (const p of this.all) p.update(d);     // slowK: 연출 대본의 느린 구간
  }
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
  if (swing) events.push({ t: tCross - CONTACT_T, fn: () => { cast.batter.batAim = v3(cross.x, cross.y, cross.h); cast.batter.play('Swing', { fade: 0.2, lead: CONTACT_T }); } });
  // 소리: 맞으면 '딱', 아니면 포수 미트 '퍽'(땅에 튄 공은 소리 없이)
  if (afterContact) events.push({ t: tCross, fn: () => sfx.crack(bunt ? 0.4 : 1) });
  else if (!bounced) events.push({ t: tCross + 0.03, fn: () => sfx.pop(1) });
  let after = null;
  if (afterContact) {
    after = afterContact(tCross, cross);
    if (after.events) events.push(...after.events);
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

// 타구 + 수비 움직임(공 위치는 수비가 잡기 전까지 궤적대로)
function withDefense(cast, tr, tc, { fair, tDecide = 0, end, skip }) {
  const d = defensePlay(cast, tr, tc, { fair, tDecide, skip });
  return {
    events: d.events,
    end: Math.max(end, Math.min(d.end, end + 2.2)),
    update: (t) => {
      if (d.update(t)) return;
      const s = sampleAt(tr, t - tc);
      cast.ball.set(v3(s.x, s.y, s.h));
    },
  };
}
// 판정이 정해지는 타구 시각: 이때까지 수비는 공을 건드리지 않음
function decideTime(ev) {
  if (ev.passedBase) return ev.passedBase.t;
  if (ev.hitBase) return ev.hitBase.t;
  if (ev.firstLand && Math.hypot(ev.firstLand.x, ev.firstLand.y) > 38) return ev.firstLand.t;
  if (ev.settled) return ev.settled.t;
  return ev.firstLand ? ev.firstLand.t + 0.6 : 0;
}

// ── 장 정의 ────────────────────────────────────────────
// 판정 결과 장면(seg = { events: [{t, fn}], update(t), end }, 시각은 결과 시작부터)
//   퀴즈: 답을 고른 뒤(reveal) 따로 시계를 돌려 재생 — 장면이 정답을 미리 보여 주지 않게
//   규칙 영상(full): 장면 끝에 이어 붙여 한 번에 보여 줌
export function afterAnswer(cast, sc, seg, { full = false, camera = null } = {}) {
  const evs = [...seg.events].sort((a, b) => a.t - b.t);
  if (full) {
    const base = sc.duration, up = sc.update.bind(sc);
    sc.events.push(...evs.map((e) => ({ t: base + e.t, fn: e.fn })));
    if (camera) sc.events.push({ t: base, fn: () => cast.stage.setCamera(camera) });
    sc.update = (t) => { up(Math.min(t, base)); if (t >= base) seg.update(t - base); };
    sc.duration = base + seg.end;
    return sc;
  }
  const prev = sc.reveal;
  sc.reveal = (ans) => {
    prev?.(ans);
    if (camera) cast.stage.setCamera(camera);
    const gen = cast.gen;
    let t = 0, k = 0;
    const fn = (dt) => {
      if (cast.gen !== gen) { cast.stage.updaters.delete(fn); return; }   // 다른 장면으로 넘어감
      t += dt * (cast.rate ?? 1);
      while (k < evs.length && evs[k].t <= t) evs[k++].fn();
      seg.update(t);
      if (t > seg.end + 1) cast.stage.updaters.delete(fn);
    };
    cast.stage.updaters.add(fn);
  };
  return sc;
}

// ── 5~10장 공통 장면 ─────────────────────────────────────
function advScene(cast, q) {
  cast.resetLineup();
  cast.setZone(1.05, 0.5, false);
  const st = RULES.newGame({ ...(q.state || q.spec?.state || {}), bases: ((q.state || q.spec?.state || {}).bases || [0, 0, 0]).map(Boolean) });
  placeRunners(cast, st.bases);
  const lefty = cast.hands.batter === 'L' ? -1 : 1;
  if (q.type === 'play') {
    const plan = planPlay(q.spec);
    let ctl = null;
    const sc = pitchScene(cast, { x: 0, z: 0.85, swing: true, afterContact: (tc) => (ctl = playAfterContact(cast, plan, tc, cast.callMarks)) });
    const far = Math.hypot(plan.catch.x, plan.catch.y) > 45 || plan.overFence;
    sc.camera = far ? 'high' : 'infield';
    sc.reveal = () => ctl?.reveal();
    return sc;
  }
  if (q.type === 'pitch') {
    const sh = q.show || {};
    const sc = pitchScene(cast, { x: (sh.x ?? 0) * lefty, z: sh.z ?? 0.8, bounced: !!sh.dropped });
    sc.camera = 'catcher';
    const r = RULES.applyPitch(st, q.pitch, q.opts || {});
    if (r.result === 'dropped_third_strike') sc.events.push({ t: sc.tCross + 0.3, fn: () => cast.f[2].play('Field', { fade: 0.1 }) });
    sc.reveal = (ans) => { if (r.result === 'strikeout') cast.ump.play('UmpStrike', { fade: 0.15 }); };
    // 결과(볼넷 걸어가기·낫아웃 질주)는 답을 고른 뒤에: 장면이 정답을 먼저 보여 주지 않게
    if (r.result === 'walk') afterAnswer(cast, sc, walkAfter(cast, st, 0.4), { full: q.full, camera: 'high' });
    else if (r.result === 'dropped_third_strike') {
      const from = cast.batter.obj.position.clone(), to = v3(27.43, 0, 0), t0 = 0.3;
      afterAnswer(cast, sc, {
        events: [{ t: t0, fn: () => { cast.batter.setHand('R', true); cast.batter.obj.scale.set(1, 1, 1); cast.batter.setRole('runner'); cast.batter.play('Run', { loop: true }); } }],
        update: (t) => { if (t > t0) { const k = Math.min(1, (t - t0) * 7.3 / from.distanceTo(to)); cast.batter.obj.position.lerpVectors(from, to, k); cast.batter.obj.lookAt(to.x, 0, to.z); } },
        end: t0 + 4.2,
      }, { full: q.full, camera: 'broadcast' });
    }
    return sc;
  }
  if (q.type === 'hbp') {
    const sh = q.show || {};
    const sc = pitchScene(cast, { x: -0.72 * lefty, z: 1.0, swing: !!sh.swing });
    sc.camera = 'catcher';
    const B = cast.batter;
    if (sh.avoid) sc.events.push({ t: sc.tCross - 0.22, fn: () => { B.play('Ready', { fade: 0.12 }); } });
    const base = B.obj.rotation.y;
    const up = sc.update.bind(sc);
    sc.update = (t) => {
      up(t);
      if (sh.avoid) { const k = Math.min(1, Math.max(0, (t - (sc.tCross - 0.22)) / 0.2)); B.obj.rotation.y = base - k * 2.1; }
      if (sh.lean) { const k = Math.min(1, Math.max(0, (t - (sc.tCross - 0.3)) / 0.25)); B.obj.position.copy(v3(...uv(BATTER_SPOT[0], BATTER_SPOT[1] + 0.18 * k))); }
    };
    if (RULES.judgeHitByPitch(q.hbp) === 'hbp') afterAnswer(cast, sc, walkAfter(cast, st, 0.5), { full: q.full, camera: 'high' });
    return sc;
  }
  // 연출 대본이 있으면 그것으로(심화 12~16장: 보크·도루·방해·어필·오버런·볼데드)
  if (q.choreo) return choreoScene(cast, q);
  // 심화 판정 문제: 장면(타구 계획)이 있으면 그 장면을 보여 주고, 없으면 주자만 놓고 내야를 보여 줌
  if (q.type === 'rule' && q.scene) return advScene(cast, { type: 'play', spec: q.scene });
  if (q.type === 'rule' || (q.type === 'static' && q.state)) return { duration: 0.1, events: [], update() {}, camera: 'infield' };
  // 고르기만 하는 문제(공수 교대 등)
  return { duration: 0.1, events: [], update() {}, camera: 'tour' };
}

export const CHAPTER_SCENES = {
  5: advScene, 6: advScene, 7: advScene, 8: advScene, 9: advScene, 10: advScene,
  11: advScene, 12: advScene, 13: advScene, 14: advScene, 15: advScene, 16: advScene,
  1: (cast, q) => {
    cast.resetLineup();
    cast.batter.show(false);
    const pick = q.type === 'pick';
    cast.showPickMarks(pick);
    if (!pick) cast.labelAll();                     // 고르기 문제가 아니면 이름표를 모두 보여 줌
    return { duration: 0.1, events: [], update() {}, camera: pick ? 'pick' : 'tour', pick };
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
        return withDefense(cast, tr, tc, { fair: false, end: tc + Math.min(tr.end.t, 3.5) + 0.5 });
      } };
    } else if (k === 'foul_bunt') {
      opt = { x: 0.0, z: 0.85, bunt: true, afterContact: (tc, c) => {
        const L = launch({ speed: 7, angle: -12, spray: 104, rpm: 0, from: [c.x, c.y, c.h] });
        const tr = simulate(L.p0, L.v0, { spin: L.spin, maxT: 5 });
        return withDefense(cast, tr, tc, { fair: false, tDecide: tr.end.t, end: tc + Math.min(tr.end.t, 3) + 0.4 });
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
    const tHit = CONTACT_T + 0.15;
    const events = [{ t: tHit - CONTACT_T, fn: () => cast.batter.play('Swing', { fade: 0.2, lead: CONTACT_T }) },
      { t: tHit + 0.3, fn: () => { cast.batter.setRole('runner'); cast.batter.play('Run', { loop: true }); } }];
    // 1루수가 공을 건드리는 장면
    if (sim.touchX && tr.events.stopped) {
      const st = tr.events.stopped;
      const f3 = cast.f[3];
      events.push({ t: 0.01, fn: () => { f3.place(st.x + 1.5, st.y - 1.2).face(st.x, st.y); } });
      events.push({ t: tHit + st.t - 0.35, fn: () => f3.play('Field', { fade: 0.1 }) });
    }
    const far = Math.hypot(tr.end.x, tr.end.y) > 45 || tr.events.hitPole;
    const ff = RULES.fairFoul(q.ball) === 'fair';
    const def = sim.touchX ? null : defensePlay(cast, tr, tHit, { fair: ff, tDecide: decideTime(tr.events) });
    if (def) events.push(...def.events);
    let runFrom = null, runDir = null;
    events.push({ t: tHit + 0.3, fn: () => {
      cast.batter.setHand('R', true);               // 주자는 왼손 타자여도 1루로 뜀
      runFrom = cast.batter.obj.position.clone();
      runDir = v3(27.43, 0, 0).sub(runFrom).normalize();
    } });
    const base = tHit + Math.min(tr.end.t, 7) + 0.6;
    return {
      duration: def ? Math.max(base, Math.min(def.end, base + 2.2)) : base,
      events,
      camera: far ? 'high' : 'first',
      update(t) {
        if (t < tHit) { cast.ball.hide(); return; }
        if (!(def && def.update(t))) {
          const s = sampleAt(tr, t - tHit);
          cast.ball.set(v3(s.x, s.y, s.h));
        }
        if (runFrom) {
          const run = Math.max(0, t - tHit - 0.3) * 7.5;
          cast.batter.obj.position.copy(runFrom.clone().addScaledVector(runDir, Math.min(run, 27.2)));
          cast.batter.obj.rotation.set(0, Math.atan2(runDir.x, runDir.z), 0);
        }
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
