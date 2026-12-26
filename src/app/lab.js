// 구종 연구실: 투구폼·그립·구종 궤적을 저배속으로 보기
import * as THREE from 'three';
import { v3, fromUV } from './stage.js';
import { simulate, sampleAt, aimWithSpin } from '../play/physics.js';
import { PITCHES, FORMS, spinVector, SLOT_TILT } from '../play/pitches.js';
import { toEngine } from './chapters.js';
import { Player as Hand } from './oldhand.js';

const S2 = Math.SQRT1_2;
const uv = (u, v) => [(u + v) * S2, (u - v) * S2];
const TARGET_Z = { four: 0.85, two: 0.62, cutter: 0.75, slider: 0.6, curve: 0.55, change: 0.55, split: 0.5,
  sweeper: 0.62, slurve: 0.55, kcurve: 0.5, fork: 0.45, palm: 0.55, knuckle: 0.7, screw: 0.55, eephus: 0.8, kick: 0.5 };
const TARGET_X = { four: 0.0, two: -0.12, cutter: 0.12, slider: 0.2, curve: 0.1, change: -0.1, split: 0.0,
  sweeper: 0.25, slurve: 0.18, kcurve: 0.06, fork: 0.0, palm: -0.08, knuckle: 0.0, screw: -0.15, eephus: 0.0, kick: -0.12 };

function line(points, color, dashed = false) {
  const g = new THREE.BufferGeometry().setFromPoints(points);
  const m = dashed ? new THREE.LineDashedMaterial({ color, dashSize: 0.18, gapSize: 0.12, transparent: true, opacity: 0.85 })
    : new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.95 });
  const l = new THREE.Line(g, m);
  if (dashed) l.computeLineDistances();
  l.frustumCulled = false;
  return l;
}

export class Lab {
  constructor(stage, cast) {
    this.stage = stage;
    this.cast = cast;
    this.group = new THREE.Group();
    stage.scene.add(this.group);
    // 회전축 화살표
    this.axis = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 0.14, 0x39d0ff, 0.035, 0.022);
    this.axis.visible = false;
    stage.scene.add(this.axis);
    this.hold = null;
    stage.updaters.add((dt) => { if (this.hold) { this.hold.update(dt); this.followHand(); } });
  }
  clear() {
    while (this.group.children.length) this.group.remove(this.group.children[0]);
    this.axis.visible = false;
    this.hold = null;
    this.model?.show(false); this.stage.closeUp = false;
  }

  // 한 번 던지는 장면
  scene({ type = 'four', form = 'three', camera = 'plate', hand = 'R' }) {
    const { cast, stage } = this;
    this.clear();
    this.hold = null;
    cast.hands.pitcher = hand;
    cast.resetLineup();
    for (const n of [3, 4, 5, 6, 7, 8, 9]) cast.f[n].show(false);
    cast.batter.show(false);
    cast.ump.show(false);
    cast.setZone(1.05, 0.5, true);
    const P = cast.f[1];
    const F = FORMS[form], K = PITCHES[type];
    // 공을 놓는 순간의 손 위치(그립을 쥔 채)
    P.setGrip('R', K.grip, 1);
    P.pose(F.clip, F.release);
    const rel = P.ballInHand('R');
    const from = toEngine(rel.pos);
    P.play('Idle', { loop: true, fade: 0 });
    const speed = (K.kmh + F.kmh) / 3.6;
    const lefty = hand === 'L';
    const [tx, ty] = uv(0.22, TARGET_X[type] * (lefty ? -1 : 1));
    const tilt = SLOT_TILT[form] || 0;
    // 왼손 투수: 회전도 거울상(엔진 x↔y를 바꾸고 회전 벡터는 부호를 뒤집음 — 회전은 축 벡터라서)
    const spinFn = lefty ? (d) => { const w = spinVector(type, [d[1], d[0], d[2]], tilt); return [-w[1], -w[0], -w[2]]; } : (d) => spinVector(type, d, tilt);
    const aim = aimWithSpin(from, [tx, ty, TARGET_Z[type]], speed, spinFn);
    const flutter = K.flutter ? { amp: K.flutter, seed: (this.throwN = (this.throwN || 0) + 1) * 7919 } : null;   // 너클볼: 던질 때마다 다르게 흔들림
    const tr = simulate(from, aim.v0, { spin: aim.spin, airOnly: true, untilU: -0.85, maxT: 3, flutter });
    const ghost = simulate(from, aim.v0, { airOnly: true, untilU: -0.85, maxT: 3 });
    // 무회전 비교선(점선)과 실제 궤적(연한 노랑, 지나간 만큼)
    const ghostLine = line(ghost.samples.map((s) => v3(s.x, s.y, s.h)), 0xb0b8c0, true);
    this.group.add(ghostLine);
    const plateIdx = (traj) => traj.samples.find((s) => (s.x + s.y) * S2 <= 0.22) || traj.samples.at(-1);
    const pReal = plateIdx(tr), pGhost = plateIdx(ghost);
    const vBreak = (pReal.h - pGhost.h) * 100;
    const hBreak = ((pReal.x - pReal.y) - (pGhost.x - pGhost.y)) * S2 * 100 * (lefty ? -1 : 1);   // +는 글러브 쪽(오른손 투수는 1루 쪽, 왼손 투수는 3루 쪽)
    // 홈플레이트에서의 두 지점 표시
    const dot = (p, c) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.8 })); m.position.copy(v3(p.x, p.y, p.h)); this.group.add(m); };
    dot(pGhost, 0xb0b8c0);
    const realMark = () => dot(pReal, 0xffd23f);
    const tRel = F.release;
    const ball = cast.ball;
    ball.trailMat.color.set(0xffd23f);
    ball.max = 400;
    let lastSim = 0;
    const events = [
      { t: 0, fn: () => { P.setGrip('R', K.grip, 1); P.play(F.clip, { fade: 0.1 }); } },
      { t: tRel, fn: () => { P.setGrip('R', 'release', 1); ball.spin = aim.spin; ball.clearTrail(); } },
      { t: tRel + tr.end.t, fn: realMark },
    ];
    const self = this;
    const sc = {
      duration: tRel + tr.end.t + 0.9,
      events,
      camera,
      info: { type, form, hand, speed: K.kmh + F.kmh, rpm: K.rpm, tilt: K.tilt + tilt, eff: K.eff, vBreak, hBreak, T: tr.end.t },
      update(t) {
        if (t < tRel) {
          const h = P.ballInHand('R');
          ball.set(h.pos, { trail: false });
          ball.setQuat(h.quat);
          lastSim = 0;
          self.axis.visible = false;
          return;
        }
        const st = Math.min(t - tRel, tr.end.t);
        const s = sampleAt(tr, st);
        ball.set(v3(s.x, s.y, s.h));
        ball.rotate(st - lastSim);
        lastSim = st;
        if (self.showAxis) {
          const w = new THREE.Vector3(aim.spin[0], aim.spin[2], -aim.spin[1]).normalize();
          self.axis.position.copy(ball.mesh.position);
          self.axis.setDirection(w);
          self.axis.visible = true;
        }
      },
    };
    // 카메라: 공 따라가기 / 손 가까이
    sc.followModes = {
      ball: () => {
        if (!ball.mesh.visible) return null;
        const p = ball.mesh.position;
        const back = v3(...uv(1, 0), 0).normalize();     // 투수 쪽
        return { pos: p.clone().add(back.multiplyScalar(0.9)).add(new THREE.Vector3(0.12, 0.12, 0)), look: p.clone(), fov: 40 };
      },
      hand: () => {
        const h = P.ballInHand('R').pos;
        const out = h.clone().sub(P.worldOf('chest')).setY(0).normalize();   // 몸 바깥쪽에서 손을 봄
        return { pos: h.clone().add(out.multiplyScalar(0.5)).add(new THREE.Vector3(0, 0.1, 0)), look: h, fov: 38 };
      },
    };
    return sc;
  }

  // 그립만 가까이 보기: 투수가 손을 앞으로 내밀어 공 쥔 손을 보여 줌(그립 사진처럼 손끝 쪽에서 봄)
  async gripView(type) {
    await this.stage.loadHand();
    const P = (this.model ||= new Hand(this.stage, { team: 'home', role: 'pitcher', id: 'hand' })), p = this.cast.f[1].obj.position;
    this.clear();
    this.cast.f[1].show(false); P.show(true); P.obj.position.copy(p); P.obj.rotation.copy(this.cast.f[1].obj.rotation);
    this.stage.closeUp = true;
    this.cast.ball.clearTrail();
    P.setGrip('R', PITCHES[type].grip, 1);
    P.pose('GripShow', 0);
    this.hold = P;
    const h = this.followHand();
    const wrist = P.worldOf('hand.R'), elbow = P.worldOf('forearm.R');
    const fwd = wrist.clone().sub(elbow).setY(0).normalize();
    const side = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const cam = h.pos.clone().add(fwd.multiplyScalar(0.30)).add(side.multiplyScalar(0.10)).add(new THREE.Vector3(0, 0.20, 0));
    return { target: h.pos, cam };
  }
  // 쥐고 있는 동안 공이 손을 따라가게 함(숨쉬기로 손이 조금씩 움직임)
  followHand() {
    const h = this.hold.ballInHand('R');
    this.cast.ball.set(h.pos, { trail: false });
    this.cast.ball.setQuat(h.quat);
    return h;
  }
}
