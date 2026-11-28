// 선수(마네킹+유니폼)·공
import * as THREE from 'three';
import { v3 } from './stage.js';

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
const clean = (n) => n.replace(/[\[\]\.:\/\s]/g, '');   // GLTFLoader는 이름의 점(.)을 지움
const ALL_GEAR = new Set(Object.values(GEAR).flat().map(clean));
const matCache = new Map();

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
  constructor(stage, { team = 'home', role = 'fielder', id = '' } = {}) {
    this.stage = stage;
    this.id = id;
    const tpl = stage.playerTemplate;
    this.obj = tpl.scene.clone(true);
    this.parts = {};
    this.obj.traverse((o) => {
      if (o.name?.startsWith('P_')) this.parts[o.name.slice(2)] = o;
      if (o.isMesh) {
        o.castShadow = true;
        if (TEAMS[team][o.material.name] !== undefined) o.material = teamMaterial(team, o.material);
        o.userData.player = this;
      }
    });
    this.setRole(role);
    this.mixer = new THREE.AnimationMixer(this.obj);
    this.clips = Object.fromEntries(tpl.animations.map((a) => [a.name, a]));
    this.current = null;
    stage.scene.add(this.obj);
  }

  setRole(role) {
    this.role = role;
    const on = new Set((GEAR[role] || []).map(clean));
    for (const k of ALL_GEAR) if (this.parts[k]) this.parts[k].visible = on.has(k);
  }

  place(x, y, h = 0) { this.obj.position.copy(v3(x, y, h)); return this; }
  // 엔진 좌표의 한 점을 바라보게(모델 정면 = +Z)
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
  pose(name, t = 0) {   // 동작의 한 순간에 멈춘 자세
    this.mixer.stopAllAction();
    const a = this.mixer.clipAction(this.clips[name]);
    a.reset(); a.play(); a.paused = true; a.time = t;
    this.current = a;
    this.mixer.update(0);
  }
  update(dt) { this.mixer.update(dt); }
  bone(name) {
    const n = clean(name);
    let b = null;
    this.obj.traverse((o) => { if (!b && o.name === n) b = o; });
    return b;
  }
  worldOf(boneName) {
    this.obj.updateMatrixWorld(true);
    return this.bone(boneName).getWorldPosition(new THREE.Vector3());
  }
  setLabel(text, color) {
    if (this.label) this.obj.remove(this.label);
    if (!text) { this.label = null; return; }
    this.label = labelSprite(text, color);
    this.label.position.set(0, 2.35, 0);
    this.obj.add(this.label);
  }
}

export class Ball {
  constructor(stage) {
    const geo = new THREE.SphereGeometry(0.037, 20, 14);
    this.mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, emissive: 0x222222 }));
    this.mesh.castShadow = true;
    stage.scene.add(this.mesh);
    // 꼬리(궤적)
    this.max = 40;
    this.trailPts = [];
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.max * 3), 3));
    this.trail = new THREE.Line(tg, new THREE.LineBasicMaterial({ color: 0xfff6a8, transparent: true, opacity: 0.85 }));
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
  clearTrail() { this.trailPts = []; this.trail.visible = false; }
}
