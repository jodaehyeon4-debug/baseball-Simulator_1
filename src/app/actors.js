// 선수(살 붙인 사람 몸 또는 마네킹)·공(실밥)
import * as THREE from 'three';
import { clone as skeletonClone } from '../../vendor/three/SkeletonUtils.js';
import { v3 } from './stage.js';
import { GRIPS, FINGERS } from './grips.js';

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
const smooth = (x, a, b) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };

function teamMaterial(team, base) {
  const key = team + ':' + base.name;
  if (!matCache.has(key)) {
    const m = base.clone();
    m.color = new THREE.Color(TEAMS[team][base.name]);
    matCache.set(key, m);
  }
  return matCache.get(key);
}

function labelSprite(text, color = '#ffffff') {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 96;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(15,25,20,0.78)';
  g.beginPath(); g.roundRect(4, 8, 248, 80, 26); g.fill();
  g.fillStyle = color;
  g.font = 'bold 44px "Pretendard","Noto Sans KR","Malgun Gothic",sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 128, 50);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.scale.set(1.6, 0.6, 1);
  s.renderOrder = 10;
  return s;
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
    this.obj.traverse((o) => { if (!this.bones[o.name] && /^(f_|hand|forearm|upperarm|thigh|shin|foot|hips|spine|chest|neck|head|root)/.test(o.name)) this.bones[o.name] = o; });
    this.setRole(role);
    this.mixer = new THREE.AnimationMixer(this.obj);
    this.clips = Object.fromEntries(tpl.animations.map((a) => [a.name, a]));
    this.current = null;
    this.grip = { R: null, L: null };
    stage.scene.add(this.obj);
  }

  setRole(role) {
    this.role = role;
    const on = new Set((GEAR[role] || []).map(clean));
    for (const k of ALL_GEAR) if (this.parts[k]) this.parts[k].visible = on.has(k);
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
    this.afterPose();
  }
  // 손 그립: name = GRIPS 키, w = 0~1
  setGrip(side, name, w = 1) { this.grip[side] = name ? { name, w } : null; }

  update(dt) {
    this.mixer.update(dt);
    this.afterPose();
  }
  afterPose() {
    for (const side of ['R', 'L']) {
      const g = this.grip[side];
      this.applyGrip(side, g ? GRIPS[g.name] : GRIPS.relaxed, g ? g.w : 1);
    }
    this.driveMuscles();
  }
  applyGrip(side, grip, w) {
    if (!grip) return;
    const sg = side === 'R' ? -1 : 1;               // 손바닥 쪽으로 굽힘(오른손 -Z, 왼손 +Z)
    const q = new THREE.Quaternion(), e = new THREE.Euler();
    const set = (name, curl, spread = 0, oppose = 0) => {
      const b = this.bones[`f_${name}${side}`];
      if (!b) return;
      e.set((spread + oppose * (side === 'R' ? 1 : -1)) * DEG, 0, sg * curl * DEG, 'YXZ');
      q.setFromEuler(e);
      b.quaternion.slerp(q, w);
    };
    for (const f of FINGERS) grip[f].forEach((c, k) => set(`${f}${k + 1}`, c, k === 0 ? grip.spread[f] : 0));
    grip.thumb.forEach(([c, o], k) => set(`thumb${k + 1}`, c, 0, o));
  }
  // 근육 보정 모양: 관절 각도 → 모양 세기
  driveMuscles() {
    if (!this.morphMeshes.length) return;
    const ang = (n) => { const b = this.bones[n]; return b ? 2 * Math.acos(Math.min(1, Math.abs(b.quaternion.w))) / DEG : 0; };
    const vals = {};
    for (const s of ['L', 'R']) {
      const elbow = ang(`forearm${s}`), raise = ang(`upperarm${s}`), knee = ang(`shin${s}`), hip = ang(`thigh${s}`);
      const grip = this.grip[s] ? this.grip[s].w : 0.2;
      vals[`Biceps.${s}`] = smooth(elbow, 25, 115);
      vals[`ElbowFix.${s}`] = smooth(elbow, 40, 140);
      vals[`Triceps.${s}`] = smooth(raise, 50, 140) * (1 - smooth(elbow, 20, 90));
      vals[`Delt.${s}`] = smooth(raise, 45, 140);
      vals[`Forearm.${s}`] = grip;
      vals[`KneeFix.${s}`] = smooth(knee, 35, 130);
      vals[`Quads.${s}`] = smooth(knee, 10, 55) * (1 - smooth(knee, 100, 150));
      vals[`Calf.${s}`] = smooth(knee, 5, 45) * 0.8 + smooth(hip, 20, 60) * 0.2;
    }
    vals.Glutes = Math.max(smooth(ang('thighL'), 25, 95), smooth(ang('thighR'), 25, 95));
    vals.Pecs = Math.max(smooth(ang('upperarmL'), 40, 120), smooth(ang('upperarmR'), 40, 120)) * 0.6;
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
  tipOf(side, finger) {
    const b3 = this.bone(`f_${finger}3.${side}`), b2 = this.bone(`f_${finger}2.${side}`);
    const p3 = b3.getWorldPosition(new THREE.Vector3()), p2 = b2.getWorldPosition(new THREE.Vector3());
    return p3.clone().add(p3.clone().sub(p2).multiplyScalar(0.85));
  }
  // 그립으로 쥔 공의 위치·방향
  ballInHand(side = 'R') {
    this.obj.updateMatrixWorld(true);
    const tips = ['index', 'middle', 'thumb'].map((f) => this.tipOf(side, f));
    const c = tips.reduce((a, b) => a.add(b), new THREE.Vector3()).multiplyScalar(1 / 3);
    const palm = this.bone(`hand.${side}`).getWorldPosition(new THREE.Vector3())
      .lerp(this.bone(`f_middle1.${side}`).getWorldPosition(new THREE.Vector3()), 0.75);
    const out = c.clone().sub(palm).normalize();
    const pos = c.add(out.multiplyScalar(0.022));
    const q = this.bone(`hand.${side}`).getWorldQuaternion(new THREE.Quaternion());
    const gb = GRIPS[this.grip[side]?.name]?.ball || [0, 0, 0];
    q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(gb[0] * DEG, gb[1] * DEG, gb[2] * DEG)));
    return { pos, quat: q };
  }
  setLabel(text, color) {
    if (this.label) this.obj.remove(this.label);
    if (!text) { this.label = null; return; }
    this.label = labelSprite(text, color);
    this.label.position.set(0, 2.35, 0);
    this.obj.add(this.label);
  }
}

// 야구공: 흰 공 + 빨간 실밥 — 회전이 눈에 보이게
function seamCurve() {
  const pts = [];
  const a = 0.75, b = 0.25, c = Math.sqrt(4 * a * b);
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
    const stitches = new THREE.Group();
    const stitchMat = new THREE.LineBasicMaterial({ color: 0xb01822 });
    for (let i = 0; i < 108; i++) {
      const t = i / 108, p = curve.getPointAt(t), tan = curve.getTangentAt(t);
      const side = new THREE.Vector3().crossVectors(tan, p.clone().normalize()).normalize().multiplyScalar(0.0028);
      for (const sgn of [1, -1]) {
        const g = new THREE.BufferGeometry().setFromPoints([p.clone().add(side.clone().multiplyScalar(sgn * 0.4)), p.clone().add(side.clone().multiplyScalar(sgn * 1.4)).add(tan.clone().multiplyScalar(0.0012))]);
        stitches.add(new THREE.Line(g, stitchMat));
      }
    }
    this.mesh.add(body, seam, stitches);
    stage.scene.add(this.mesh);
    this.spin = null;
    this.max = 90;
    this.trailPts = [];
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.max * 3), 3));
    this.trailMat = new THREE.LineBasicMaterial({ color: 0xfff6a8, transparent: true, opacity: 0.85 });
    this.trail = new THREE.Line(tg, this.trailMat);
    this.trail.frustumCulled = false;
    stage.scene.add(this.trail);
    this.hide();
  }
  hide() { this.mesh.visible = false; this.trail.visible = false; this.trailPts = []; }
  set(pos, { trail = true } = {}) {
    this.mesh.visible = true;
    this.mesh.position.copy(pos);
    if (trail) {
      this.trailPts.push(pos.clone());
      if (this.trailPts.length > this.max) this.trailPts.shift();
      const arr = this.trail.geometry.attributes.position.array;
      this.trailPts.forEach((p, i) => { arr[i * 3] = p.x; arr[i * 3 + 1] = p.y; arr[i * 3 + 2] = p.z; });
      this.trail.geometry.setDrawRange(0, this.trailPts.length);
      this.trail.geometry.attributes.position.needsUpdate = true;
      this.trail.visible = this.trailPts.length > 1;
    }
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
