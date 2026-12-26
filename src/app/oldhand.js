// 예전 선수 모델(그립 표를 푼 손): 구종 연구실의 "그립 가까이 보기"에만 쓰고, 그때 한 번만 불러옴. 공(실밥)과 이름표도 여기에 있음
import * as THREE from 'three';
import { clone as skeletonClone } from '../../vendor/three/SkeletonUtils.js';
import { v3 } from './stage.js';
import { GRIPS } from './grips.js';
import { sfx } from './sfx.js';

const UMP_CALL = { UmpStrike: 'strike', UmpOut: 'out', UmpSafe: 'safe', UmpFoul: 'foul' };

const TEAMS = {
  home: { Jersey: 0xf1f1ec, Pants: 0xf1f1ec, TeamColor: 0x1d2d5a, Helmet: 0x1d2d5a },
  away: { Jersey: 0xb7bbc3, Pants: 0xb7bbc3, TeamColor: 0xb3202a, Helmet: 0xb3202a },
  ump: { Jersey: 0x1f2a44, Pants: 0x5f636c, TeamColor: 0x111214, Helmet: 0x111214 },
};
const GEAR = {
  fielder: ['Cap', 'CapBrim', 'Glove', 'GloveThumb', 'GloveWeb'],
  pitcher: ['Cap', 'CapBrim', 'Glove', 'GloveThumb', 'GloveWeb'],
  batter: ['Helmet', 'HelmetFlap', 'HelmetBrim', 'Bat'],
  runner: ['Helmet', 'HelmetFlap', 'HelmetBrim'],
  catcher: ['CatcherHelmet', 'CatcherMask', 'ChestProtector', 'ShinGuard.L', 'ShinGuard.R', 'Glove', 'GloveThumb', 'GloveWeb'],
  umpire: ['Cap', 'CapBrim'],
};
export const clean = (n) => n.replace(/[\[\]\.:\/\s]/g, '');   // GLTFLoader는 이름의 점(.)을 지움
const ALL_GEAR = new Set(Object.values(GEAR).flat().map(clean));
const matCache = new Map();
const DEG = Math.PI / 180;
const SWING_CONTACT = 14 / 30;   // Swing 동작에서 맞는 순간(초)
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
const _q3 = new THREE.Quaternion(), _q4 = new THREE.Quaternion(), _q5 = new THREE.Quaternion();
const smooth = (x, a, b) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
// 역할별 기본 손 모양(따로 그립을 정하지 않았을 때)
const HANDS = {
  batter: { R: 'bat', L: 'bat' }, runner: { R: 'relaxed', L: 'relaxed' }, umpire: { R: 'relaxed', L: 'relaxed' },
  fielder: { R: 'relaxed', L: 'glove' }, pitcher: { R: 'relaxed', L: 'glove' }, catcher: { R: 'relaxed', L: 'glove' },
};
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler();
let playerCount = 0;

function teamMaterial(team, base) {
  const key = team + ':' + base.name;
  if (!matCache.has(key)) {
    const m = base.clone();
    m.color = new THREE.Color(TEAMS[team][base.name]);
    matCache.set(key, m);
  }
  return matCache.get(key);
}

// 거울 면: 엔진 x=y 선(홈–2루)을 품은 세로 면 → three 좌표에서 (x, y, z) → (−z, y, −x)
export function mirrorRoot(stage) {
  if (!stage.mirror) {
    const g = new THREE.Group();
    g.name = 'LeftyMirror';
    g.matrixAutoUpdate = false;
    g.matrix.set(0, 0, -1, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1);
    stage.scene.add(g);
    stage.mirror = g;
  }
  return stage.mirror;
}

export class Player {
  constructor(stage, { team = 'home', role = 'fielder', id = '', model } = {}) {
    this.stage = stage;
    this.id = id;
    const tpl = stage.models[model || stage.modelKind];
    this.obj = skeletonClone(tpl.scene);
    this.parts = {};
    this.bones = {};
    this.morphMeshes = [];
    this.obj.traverse((o) => {
      if (o.name?.startsWith('P_')) this.parts[o.name.slice(2)] = o;
      if (o.isMesh) {
        o.castShadow = true;
        o.frustumCulled = false;
        if (TEAMS[team][o.material.name] !== undefined) o.material = teamMaterial(team, o.material);
        o.userData.player = this;
        if (o.morphTargetDictionary) this.morphMeshes.push(o);
      }
    });
    this.obj.traverse((o) => { if (!this.bones[o.name] && /^(f_|hand|forearm|upperarm|armtw|clavicle|thigh|shin|foot|hips|spine|chest|neck|head|root)/.test(o.name)) this.bones[o.name] = o; });
    // 쉬는 자세의 뼈 회전(손가락 그립·근육 각도 계산의 기준)
    this.rest = {};
    for (const [k, b] of Object.entries(this.bones)) this.rest[k] = b.quaternion.clone();
    this.fingers = { R: [], L: [] };                // [뼈, 쉬는 회전, 그립 표의 이름, 지금 손 모양]
    for (const side of ['R', 'L']) {
      for (const key of Object.keys(GRIPS.relaxed.q)) {
        const b = this.bones[`f_${key}${side}`];
        if (b) this.fingers[side].push({ b, rest: this.rest[`f_${key}${side}`], key, cur: new THREE.Quaternion(), has: false });
      }
    }
    this.life = { phase: (playerCount++ * 2.399) % (Math.PI * 2), base: new Map(), mine: new Map() };
    this.setRole(role);
    this.mixer = new THREE.AnimationMixer(this.obj);
    this.clips = Object.fromEntries(tpl.animations.map((a) => [a.name, a]));
    this.current = null;
    this.grip = { R: null, L: null };
    stage.scene.add(this.obj);
  }

  setRole(role) {
    this.role = role;
    this.hands = HANDS[role] || HANDS.fielder;
    const on = new Set((GEAR[role] || []).map(clean));
    for (const k of ALL_GEAR) if (this.parts[k]) this.parts[k].visible = on.has(k);
  }

  // 왼손잡이: 홈–투수 선을 품은 세로 면에 비친 거울 공간에 둠(동작·그립은 오른손 그대로, 보이는 것은 왼손)
  //   거울 공간 안의 좌표는 오른손 기준으로 적으면 됨(예: 오른손 타석 자리 → 왼손 타석에 보임)
  //   keep = true면 보이는 위치·모습을 그대로 두고 옮김(장면 도중 바꿀 때), 아니면 다음 place()로 자리를 잡음
  setHand(h = 'R', keep = false) {
    if ((this.hand || 'R') !== h) {
      const target = h === 'L' ? mirrorRoot(this.stage) : this.stage.scene;
      if (keep) target.attach(this.obj); else target.add(this.obj);
      this.hand = h;
    }
    if (!keep) this.obj.scale.set(1, 1, 1);
    return this;
  }
  place(x, y, h = 0) { this.obj.position.copy(v3(x, y, h)); return this; }
  face(tx, ty) {
    const p = this.obj.position, t = v3(tx, ty, 0);
    this.obj.rotation.set(0, Math.atan2(t.x - p.x, t.z - p.z), 0);
    return this;
  }
  show(v = true) { this.obj.visible = v; return this; }

  play(name, { loop = false, fade = 0.15, speed = 1, from = 0 } = {}) {
    const clip = this.clips[name];
    if (!clip) { console.warn('동작 없음', name); return; }
    if (UMP_CALL[name]) sfx.call(UMP_CALL[name]);          // 심판 동작과 함께 콜
    const a = this.mixer.clipAction(clip);
    a.reset();
    a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
    a.clampWhenFinished = true;
    a.timeScale = speed;
    a.time = from;
    if (this.current && this.current !== a && fade > 0) {
      a.play();
      this.current.crossFadeTo(a, fade, false);
    } else {
      this.mixer.stopAllAction();
      a.play();
    }
    this.current = a;
    return a;
  }
  pose(name, t = 0) {
    this.mixer.stopAllAction();
    const a = this.mixer.clipAction(this.clips[name]);
    a.reset(); a.play(); a.paused = true; a.time = t;
    this.current = a;
    this.mixer.update(0);
    this.afterPose(null);
  }
  // 손 그립: name = GRIPS 키, w = 0~1
  setGrip(side, name, w = 1) { this.grip[side] = name ? { name, w } : null; }

  update(dt) {
    this.mixer.update(dt);
    this.afterPose(dt);
  }
  // dt = null이면 바로 그 모양으로(정지 자세), 숫자면 부드럽게 옮겨 감
  afterPose(dt) {
    for (const side of ['R', 'L']) {
      const g = this.grip[side];
      this.applyGrip(side, GRIPS[g ? g.name : this.hands[side]] || GRIPS.relaxed, g ? g.w : 1, dt);
    }
    this.breathe();
    this.driveMuscles();
    this.aimBat();
  }
  // 스윙 때 방망이 끝이 실제 공 쪽을 지나가게: 맞는 순간(14프레임) 앞뒤로만 손목 각을 살짝 보정
  //   batAim = 공이 홈을 지나는 점(월드). 동작 자체는 그대로 두고 방망이(손에 붙은 메시)만 돌림
  aimBat() {
    const bat = this.parts.Bat;
    if (!bat) return;
    if (!this.batBase) {
      this.batBase = { q: bat.quaternion.clone(), p: bat.position.clone() };
      bat.geometry.computeBoundingBox();
      const bb = bat.geometry.boundingBox, sz = bb.getSize(new THREE.Vector3()), c = bb.getCenter(new THREE.Vector3());
      const ax = sz.x > sz.y && sz.x > sz.z ? 'x' : sz.y > sz.z ? 'y' : 'z';
      this.batEnds = [c.clone(), c.clone()]; this.batEnds[0][ax] = bb.min[ax]; this.batEnds[1][ax] = bb.max[ax];
    }
    bat.quaternion.copy(this.batBase.q); bat.position.copy(this.batBase.p);
    const a = this.current;
    if (!this.batAim || !bat.visible || !a || a.getClip().name !== 'Swing') return;
    const w = Math.exp(-(((a.time - SWING_CONTACT) / 0.09) ** 2));
    if (w < 0.02) return;
    this.obj.updateMatrixWorld(true);
    const hand = this.worldOf('hand.R');
    const e0 = bat.localToWorld(_v.copy(this.batEnds[0])), e1 = bat.localToWorld(_v2.copy(this.batEnds[1]));
    const tip = e0.distanceTo(hand) > e1.distanceTo(hand) ? e0 : e1;
    const cur = _v3.copy(tip).sub(hand).normalize();
    const want = this.batAim.clone().sub(hand).normalize();
    const ang = cur.angleTo(want), cap = 32 * DEG;                    // 너무 먼 공(땅에 박히는 공 등)은 30°쯤까지만 따라감
    const dq = _q4.setFromUnitVectors(cur, want).slerp(_q5.identity(), 1 - w * Math.min(1, cap / Math.max(ang, 1e-3)));
    // 손을 축으로 돌림: 새 월드 자세 = dq·지금, 새 위치 = 손 + dq·(지금 위치 − 손)
    const q = bat.getWorldQuaternion(_q3), pos = bat.getWorldPosition(new THREE.Vector3());
    const newPos = pos.sub(hand).applyQuaternion(dq).add(hand);
    const newQ = dq.multiply(q);
    bat.position.copy(bat.parent.worldToLocal(newPos));
    bat.quaternion.copy(bat.parent.getWorldQuaternion(_q5).invert().multiply(newQ));
  }

  applyGrip(side, grip, w, dt) {
    if (!grip) return;
    const k = dt == null ? 1 : 1 - Math.exp(-dt / 0.045);     // 손가락이 새 모양으로 옮겨 가는 빠르기(약 0.05초)
    for (const f of this.fingers[side]) {
      const q = grip.q[f.key];
      if (side === 'R') _q.set(q[0], q[1], q[2], q[3]); else _q.set(q[0], -q[1], -q[2], q[3]);   // 왼손은 거울상
      if (w < 1) _q.slerp(_q2.identity(), 1 - w);
      if (!f.has || k >= 1) { f.cur.copy(_q); f.has = true; } else f.cur.slerp(_q, k);
      f.b.quaternion.copy(f.rest).multiply(f.cur);
    }
  }
  // 숨쉬기·무게 이동: 멈춰 있는 자세에서도 몸이 살아 있게(동작 위에 아주 작게 얹음)
  breathe() {
    const L = this.life, t = performance.now() / 1000;
    const br = Math.sin(t * (2 * Math.PI / 3.7) + L.phase), sway = Math.sin(t * (2 * Math.PI / 6.9) + L.phase * 1.7);
    L.breath = br * 0.5 + 0.5;
    const add = (name, x, y, z) => {
      const b = this.bones[name];
      if (!b) return;
      let base = L.base.get(name), mine = L.mine.get(name);
      if (!base) { base = new THREE.Quaternion(); mine = new THREE.Quaternion(); L.base.set(name, base); L.mine.set(name, mine); mine.set(9, 9, 9, 9); }
      if (!b.quaternion.equals(mine)) base.copy(b.quaternion);      // 동작이 새 값을 썼을 때만 기준을 바꿈(쌓이지 않게)
      b.quaternion.copy(base).multiply(_q.setFromEuler(_e.set(x * DEG, y * DEG, z * DEG)));
      mine.copy(b.quaternion);
    };
    add('spine', -0.5 * br, 0, 0.35 * sway);
    add('chest', -0.9 * br, 0, 0.25 * sway);
    add('neck', 1.1 * br, 0, -0.4 * sway);
    add('clavicleL', 0.9 * br, 0, 0);
    add('clavicleR', 0.9 * br, 0, 0);
  }
  // 근육 보정 모양: 관절 각도 → 모양 세기
  driveMuscles() {
    if (!this.morphMeshes.length) return;
    // 쉬는 자세에서 얼마나 돌았는가(도)
    const ang = (n) => {
      const b = this.bones[n];
      if (!b) return 0;
      return 2 * Math.acos(Math.min(1, Math.abs(_q.copy(this.rest[n]).invert().multiply(b.quaternion).w))) / DEG;
    };
    const fold = (a, full) => Math.min(1.15, (1 - Math.cos(a * DEG / 2)) / (1 - Math.cos(full * DEG / 2)));   // 관절 보정은 접힌 만큼(135°에서 1)
    const vals = {};
    for (const s of ['L', 'R']) {
      const elbow = ang(`forearm${s}`), raise = ang(`upperarm${s}`), knee = ang(`shin${s}`), hip = ang(`thigh${s}`);
      const g = this.grip[s];
      const squeeze = g ? g.w * (g.name === 'release' ? 0.35 : 1) : (this.hands[s] === 'bat' ? 0.8 : 0.15);
      vals[`Biceps.${s}`] = smooth(elbow, 25, 115);
      vals[`ElbowFix.${s}`] = fold(elbow, 135);
      vals[`Triceps.${s}`] = smooth(raise, 50, 140) * (1 - smooth(elbow, 20, 90));
      vals[`Delt.${s}`] = fold(raise, 110);
      vals[`Forearm.${s}`] = squeeze;
      vals[`KneeFix.${s}`] = fold(knee, 135);
      vals[`Quads.${s}`] = smooth(knee, 10, 55) * (1 - smooth(knee, 100, 150));
      vals[`Calf.${s}`] = smooth(knee, 5, 45) * 0.8 + smooth(hip, 20, 60) * 0.2;
    }
    vals.Glutes = Math.max(smooth(ang('thighL'), 25, 95), smooth(ang('thighR'), 25, 95));
    vals.Pecs = Math.max(smooth(ang('upperarmL'), 40, 120), smooth(ang('upperarmR'), 40, 120)) * 0.6;
    vals.Breath = this.life.breath ?? 0.5;
    for (const m of this.morphMeshes) {
      const dict = m.morphTargetDictionary;
      for (const [k, v] of Object.entries(vals)) {
        const i = dict[k];
        if (i !== undefined) m.morphTargetInfluences[i] = v;
      }
    }
  }
  bone(name) { return this.bones[clean(name)] || null; }
  worldOf(boneName) {
    this.obj.updateMatrixWorld(true);
    return this.bone(boneName).getWorldPosition(new THREE.Vector3());
  }
  // 그립으로 쥔 공의 위치·방향: 그립 표에 적힌 손뼈 기준 값(손가락이 공 표면에 닿도록 Blender에서 풀어 둔 것)
  ballInHand(side = 'R') {
    this.obj.updateMatrixWorld(true);
    const hand = this.bone(`hand.${side}`);
    const g = GRIPS[this.grip[side]?.name];
    const ref = g?.ball ? g : GRIPS[this.lastBallGrip] || GRIPS.four;
    if (g?.ball) this.lastBallGrip = this.grip[side].name;
    const m = side === 'R' ? 1 : -1;
    const pos = hand.localToWorld(new THREE.Vector3(ref.ball[0] * m, ref.ball[1], ref.ball[2]));
    const q = hand.getWorldQuaternion(new THREE.Quaternion());
    const b = ref.ballQ;
    q.multiply(_q.set(b[0], b[1] * m, b[2] * m, b[3]));
    return { pos, quat: q };
  }
}

// 야구공: 흰 공 + 빨간 실밥 — 회전이 눈에 보이게
function seamCurve() {
  const pts = [];
  const a = 0.69, b = 0.31, c = Math.sqrt(4 * a * b);   // 좁은 실밥 간격 약 28mm(실제 공과 비슷, blender/solve_grips.py와 같은 식)
  for (let i = 0; i <= 200; i++) {
    const t = (i / 200) * Math.PI * 2;
    const p = new THREE.Vector3(a * Math.cos(t) + b * Math.cos(3 * t), a * Math.sin(t) - b * Math.sin(3 * t), c * Math.sin(2 * t));
    pts.push(p.normalize().multiplyScalar(0.0372));
  }
  return new THREE.CatmullRomCurve3(pts, true);
}

export class Ball {
  constructor(stage) {
    this.mesh = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.0366, 28, 20), new THREE.MeshStandardMaterial({ color: 0xf8f6ee, roughness: 0.55 }));
    body.castShadow = true;
    const curve = seamCurve();
    const seam = new THREE.Mesh(new THREE.TubeGeometry(curve, 200, 0.0016, 6, true), new THREE.MeshStandardMaterial({ color: 0xc8202a, roughness: 0.6 }));
    // 실밥 108땀(양쪽 216개 선)을 선분 하나로 합침: 그리기 216번 → 1번(웨일북 배려), 모양은 같음
    const pts = [];
    for (let i = 0; i < 108; i++) {
      const t = i / 108, p = curve.getPointAt(t), tan = curve.getTangentAt(t);
      const side = new THREE.Vector3().crossVectors(tan, p.clone().normalize()).normalize().multiplyScalar(0.0028);
      for (const sgn of [1, -1]) {
        pts.push(p.clone().add(side.clone().multiplyScalar(sgn * 0.4)), p.clone().add(side.clone().multiplyScalar(sgn * 1.4)).add(tan.clone().multiplyScalar(0.0012)));
      }
    }
    const stitches = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xb01822 }));
    this.mesh.add(body, seam, stitches);
    stage.scene.add(this.mesh);
    this.spin = null;
    this.max = 90;
    this.trailPts = [];
    // 지나온 길: 멀리서도 보이게 화면에서 늘 비슷한 굵기의 띠로 그리고, 오래된 쪽은 옅어짐
    this.trailMat = new THREE.MeshBasicMaterial({ color: 0xfff6a8, transparent: true, opacity: 0.9, vertexColors: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    this.trail = new THREE.Mesh(new THREE.BufferGeometry(), this.trailMat); this.trail.frustumCulled = false; this.trail.renderOrder = 4; stage.scene.add(this.trail);
    // 공이 너무 작게 보이면 흰 점을 덧그려 어디 있는지 알 수 있게 함
    const c = document.createElement('canvas'), g = (c.width = c.height = 64, c.getContext('2d')); g.beginPath(); g.arc(32, 32, 20, 0, 7); g.fillStyle = '#ffffff'; g.fill(); g.lineWidth = 6; g.strokeStyle = 'rgba(16,24,40,.85)'; g.stroke();
    this.dot = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, sizeAttenuation: false, depthWrite: false, toneMapped: false })); this.dot.renderOrder = 9; this.dot.visible = false; stage.scene.add(this.dot);
    stage.onDraw = (cam, h) => this.draw(cam, h);
    this.hide();
  }
  hide() { this.mesh.visible = this.trail.visible = this.dot.visible = false; this.trailPts = []; }
  set(pos, { trail = true } = {}) {
    this.mesh.visible = true;
    this.mesh.position.copy(pos);
    if (trail) {
      this.trailPts.push(pos.clone());
      if (this.trailPts.length > this.max) this.trailPts.shift();
    }
  }
  draw(cam, h) {
    const m = this.mesh, px = (2 * Math.tan((cam.fov * Math.PI) / 360)) / h, P = this.trailPts, n = P.length;      // px: 1m 앞에서 화면 한 점의 크기
    const far = m.position.distanceTo(cam.position), size = 0.0732 / (px * far); this.dot.visible = m.visible && size < 9;
    if (this.dot.visible) { this.dot.position.copy(m.position); this.dot.scale.setScalar(15 * px); }
    this.trail.visible = m.visible && n > 1; if (!this.trail.visible) return;
    const G = this.trail.geometry; if (!G.attributes.position || G.attributes.position.count < this.max * 2) {
      G.dispose(); G.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.max * 6), 3)); G.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.max * 8), 4)); const ix = []; for (let i = 0; i < this.max - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); G.setIndex(ix);
    }
    const A = G.attributes.position, C = G.attributes.color;
    for (let i = 0; i < n; i++) { const p = P[i]; _v.subVectors(P[Math.min(n - 1, i + 1)], P[Math.max(0, i - 1)]); _v2.subVectors(cam.position, p); const d = _v2.length(), k = i / (n - 1), w = Math.max(0.012, 1.7 * px * d); _v3.crossVectors(_v, _v2).normalize().multiplyScalar(w * (0.35 + 0.65 * k)); A.setXYZ(i * 2, p.x + _v3.x, p.y + _v3.y, p.z + _v3.z); A.setXYZ(i * 2 + 1, p.x - _v3.x, p.y - _v3.y, p.z - _v3.z); for (const j of [0, 1]) C.setXYZW(i * 2 + j, 1, 1, 1, 0.15 + 0.85 * k); }
    A.needsUpdate = C.needsUpdate = true; G.setDrawRange(0, (n - 1) * 6);
  }
  setQuat(q) { this.mesh.quaternion.copy(q); }
  rotate(dtSim) {
    if (!this.spin || !dtSim) return;
    const w = new THREE.Vector3(this.spin[0], this.spin[2], -this.spin[1]);   // 엔진 → three
    const mag = w.length();
    if (mag < 1e-6) return;
    this.mesh.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(w.normalize(), mag * dtSim));
  }
  clearTrail() { this.trailPts = []; this.trail.visible = false; }
}
