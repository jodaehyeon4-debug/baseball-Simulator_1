// 3D 무대: 게임과 같은 야구장·빛·하늘(gfx/park.js)을 규칙 교실의 카메라와 묶음
// 좌표 변환: 엔진(x=1루 쪽, y=3루 쪽, h=높이) → three(x, h, -y)
import * as THREE from 'three';
import { OrbitControls } from '../../vendor/three/OrbitControls.js';
import { GLTFLoader } from '../../vendor/three/GLTFLoader.js';
import { loadAthletes, merge } from '../gfx/athlete.js';
import { loadClips } from '../gfx/clips.js';
import { Park } from '../gfx/park.js';
import { Props } from '../gfx/props.js';
import { Cast as Troupe } from '../gfx/cast.js';
import { Actor } from '../gfx/actor.js';
import { Fx } from '../gfx/fx.js';
import { FONTS } from '../game/stage.js';
import { LEVELS, pickQuality, lower, remember, FpsWatch } from './quality.js';
Troupe.lib = { merge };

export const v3 = (x, y, h = 0) => new THREE.Vector3(x, h, -y);
const S2 = Math.SQRT1_2;
export const fromUV = (u, v, h = 0) => v3((u + v) * S2, (u - v) * S2, h);   // u: 홈→투수, v: 1루 쪽(+)

export class Stage {
  constructor(container) {
    this.container = container;
    const Q = pickQuality();
    this.qFixed = Q.fixed;
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: LEVELS[Q.name].antialias, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.shadowMap.autoUpdate = false;               // 그림자는 정해진 간격으로만 다시 그림
    container.appendChild(r.domElement);

    const scene = this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 1200);
    this.controls = new OrbitControls(this.camera, r.domElement);
    this.controls.enableDamping = true;
    this.controls.enabled = false;
    // 어느 카메라에서든 끌기·휠·두 손가락으로 바로 자유 시점이 됨(지금 보던 곳에서 이어서)
    Object.assign(this.controls, { zoomToCursor: true, minDistance: 0.3, maxDistance: 320, zoomSpeed: 1.1, rotateSpeed: 0.8, panSpeed: 0.9, screenSpacePanning: true });
    const grab = () => { if (!this.controls.enabled) this.freeCamera(); };
    r.domElement.addEventListener('pointerdown', grab, { capture: true });
    r.domElement.addEventListener('wheel', grab, { capture: true, passive: true });
    r.domElement.style.touchAction = 'none';

    this.clock = new THREE.Clock();
    this.frameNo = 0;
    this.acc = 0;
    this.fps = new FpsWatch((fps) => this.slow(fps));
    this.setQuality(Q.name);
    if (new URLSearchParams(location.search).has('fps')) {
      this.fpsBox = Object.assign(document.createElement('div'), { style: 'position:absolute;left:6px;bottom:6px;z-index:9;font:12px monospace;color:#fff;background:#0008;padding:2px 6px;border-radius:4px;pointer-events:none' });
      container.appendChild(this.fpsBox);
      window.__stage = this;            // 점검용
    }
    this.updaters = new Set();
    this.camTween = null;
    window.addEventListener('resize', () => this.resize());
    this.resize();
    r.setAnimationLoop(() => this.frame());
  }

  // 야구장과 선수·동작을 불러옴
  async load(onProgress) {
    const base = './assets/pro/', fine = this.qName === 'high' ? 2 : 1; let n = 0;
    const step = (p) => p.then((v) => { onProgress?.(++n / 5); return v; });
    const [, clips, park] = await Promise.all([
      step(loadAthletes({ base, size: fine > 1 ? 2048 : 1024, aniso: fine > 1 ? 8 : 4 })), step(loadClips(base + 'anim.bin')),
      step(Promise.all(FONTS.map((f) => document.fonts.load(f, '홍길동 Waves 27'))).then(() => Park.load({ base, quality: fine, times: ['day'] }))),
    ]);
    this.park = park; this.scene.add(park.group); this.fine = fine;
    park.net.visible = false;                       // 뒤쪽 카메라 앞을 가리는 뒷그물은 그리지 않음
    this.props = await step(Props.load({ base, park })); this.scene.add(this.props.group); this.props.ball.visible = false;
    await step(park.setTime('day', this.renderer, this.scene));
    this.troupe = new Troupe({ scene: this.scene, clips, props: this.props });
    this.fx = new Fx(this.scene);
    // 관중 방해 장면(심화 6장)에 나오는 관중의 자리를 비워 둠
    const at = park.fans.mesh.geometry.attributes.aAt; for (let i = 0; i < at.count; i++) for (const [x, y] of [[30.4, -16.4], [31.4, -16.3]]) if (Math.hypot(at.getX(i) - x, at.getZ(i) + y) < 0.75) at.setY(i, -50);
    this.setQuality(this.qName);
    return this;
  }
  // 그립을 가까이 볼 때만 쓰는 손 모델(그립 표가 이 손에 맞춰져 있음)
  async loadHand() {
    this.models ||= { human: await new GLTFLoader().loadAsync('./assets/player_human.glb') }; this.modelKind = 'human';
  }

  // 화질 단계 적용(언제든 바꿀 수 있음 — 계단 현상 줄이기(antialias)만 다음 접속부터)
  setQuality(name) {
    const L = LEVELS[name];
    this.qName = name;
    this.q = L;
    const r = this.renderer;
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, L.pixelRatio));
    r.shadowMap.needsUpdate = true;
    Actor.view.k = name === 'low' ? 1.7 : 1;
    this.park?.lite(name === 'low', r);
    if (this.container.clientWidth) this.resize();
  }

  // 느리면 한 단계 낮추고 다음 접속에도 기억
  slow(fps) {
    if (this.qFixed || this.qName === 'low') return;
    const next = lower(this.qName);
    console.info(`[화질] ${fps.toFixed(0)}fps → ${LEVELS[next].label}`);
    this.setQuality(next);
    remember(next);
  }

  // 글 판이 화면의 아래쪽이나 왼쪽을 크게 덮을 때, 장면이 남은 자리에 온전히 들어오게 함(덮인 길이 px)
  lens(w, h) {
    const H = Math.max(1, h - this.pad), W = Math.max(1, w - this.padL); this.camera.aspect = W / H;
    if (this.pad > 1 || this.padL > 1) this.camera.setViewOffset(W, H, -this.padL, 0, w, h); else this.camera.clearViewOffset();
  }
  cover(bottom, left = 0) { this.padTo = bottom; this.padLTo = left; }

  resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    this.renderer.setSize(w, h);
    Actor.view.h = h * this.renderer.getPixelRatio();
    this.pad = Math.min(this.padTo || 0, h * 0.45); this.padL = this.padLTo || 0; this.lens(w, h);
    if (this.baseFov && !this.camTween && this.cameraName && this.cameraName !== 'free') this.camera.fov = this.fitFov(this.baseFov);
    this.camera.updateProjectionMatrix();
  }

  // 카메라 프리셋 (엔진 좌표)
  static PRESETS = {
    broadcast: { pos: () => fromUV(74, -9.5, 9), look: () => fromUV(3.5, -0.35, 1.0), fov: 7.4, label: '중계 화면' },
    umpire: { pos: () => fromUV(-2.05, -0.30, 1.86), look: () => fromUV(4, 0.05, 0.62), fov: 50, label: '주심 시점' },
    catcher: { pos: () => fromUV(-6, 0, 2.2), look: () => fromUV(18, 0, 1.2), fov: 32, label: '포수 뒤' },
    high: { pos: () => fromUV(-30, 0, 22), look: () => fromUV(30, 0, 0), fov: 50, label: '홈 뒤 높이' },
    top: { pos: () => fromUV(43.5, 0, 125), look: () => fromUV(44, 0, 0), fov: 48, label: '위에서' },
    first: { pos: () => v3(27, -11, 4.5), look: () => v3(11, 9, 1), fov: 50, label: '1루 쪽' },   // 1루 더그아웃 앞(관중석 안쪽)
    third: { pos: () => v3(-11, 27, 4.5), look: () => v3(9, 11, 1), fov: 50, label: '3루 쪽' },
    bat: { pos: () => fromUV(-4.6, 0, 2.15), look: () => fromUV(3.5, 0, 1.0), fov: 34, label: '타석(존)' },   // 더쇼 '스트라이크 존' 카메라처럼: 포수·심판 머리 위에서 존이 가운데
    lsInfield: { pos: () => fromUV(-19, 0, 20), look: () => fromUV(15, 0, -4), fov: 50, label: '내야(영상)' },   // 규칙 영상: 자막 상자 위로 홈이 보이게
    lsHigh: { pos: () => fromUV(-23, 0, 31), look: () => fromUV(34, 0, -14), fov: 70, label: '전체(영상)' },
    infield: { pos: () => fromUV(-16, 0, 15), look: () => fromUV(17, 0, 0), fov: 45, label: '내야 전체' },
    // 심화 연출 대본(choreo.js)용: 판정이 일어나는 베이스 가까이
    second: { pos: () => v3(8, 6, 9), look: () => v3(27.2, 24.6, 0.9), fov: 27, label: '2루 가까이' },
    line3: { pos: () => v3(17, 6, 11), look: () => v3(12, 27.4, 0.5), fov: 40, label: '2–3루 사이' },
    firstBag: { pos: () => v3(12, 13, 6.5), look: () => v3(28, 0, 0.8), fov: 33, label: '1루 가까이' },
    fan: { pos: () => v3(36.6, -7.6, 3.2), look: () => v3(30.4, -14.4, 2.7), fov: 36, label: '1루 관중석 쪽' },
    line1: { pos: () => v3(6, 17, 11), look: () => v3(27.4, 12, 0.5), fov: 40, label: '1–2루 사이' },
    pick: { pos: () => fromUV(-34, 0, 50), look: () => fromUV(36, 0, -8), fov: 44, label: '수비 위치 보기' },   // 1장: 9명이 모두 크게 보이게
    tour: { pos: () => fromUV(-23, 0, 25), look: () => fromUV(34, 0, 0), fov: 62, label: '야구장 전체' },
    side: { pos: () => fromUV(8.5, 15, 1.6), look: () => fromUV(8.5, 0, 1.2), fov: 48, label: '옆에서(공 궤적)' },
    plate: { pos: () => fromUV(-1.25, 0, 1.2), look: () => fromUV(10, 0, 1.15), fov: 46, label: '포수 눈높이' },   // 포수 자리(연구실에서는 포수를 숨김)
    eye: { pos: () => Stage.eye.pos.clone(), look: () => Stage.eye.look.clone(), fov: 60, label: '내 자리' },   // 선수 되어 보기: 그때그때 정하는 선수 눈높이
  };
  static eye = { pos: fromUV(-16, 0, 15), look: fromUV(19, 0, 0) };

  // 세로 화면(휴대폰)에서는 같은 세로 화각이면 옆이 너무 좁아져 타자 등만 보인다 → 가로 화각을 정사각 화면만큼은 지키게 넓힘
  fitFov(v) {
    const a = this.camera.aspect || 1;
    if (a >= 1) return v;
    const t = Math.tan((v * Math.PI) / 360) / a;
    return Math.min(78, (Math.atan(t) * 360) / Math.PI);
  }

  setCamera(name, { instant = false } = {}) {
    const p = Stage.PRESETS[name];
    if (!p) return;
    this.follow = null;
    this.cameraName = name;
    this.onCamera?.(name);
    this.controls.enabled = false;
    this.baseFov = p.fov;
    const to = { pos: p.pos(), look: p.look(), fov: this.fitFov(p.fov) };
    if (instant || !this.lastLook) {
      this.camera.position.copy(to.pos);
      this.camera.fov = to.fov;
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(to.look);
      this.lastLook = to.look.clone();
      this.camTween = null;
      return;
    }
    this.camTween = { t: 0, dur: 0.9, from: { pos: this.camera.position.clone(), look: this.lastLook.clone(), fov: this.camera.fov }, to };
  }

  // 중계 카메라처럼, 넓은 화면에서는 공이 가는 쪽으로 고개를 조금 돌리고 살짝 당겨 봄
  chase(dt) {
    const p = Stage.PRESETS[this.cameraName], K = CHASE[this.cameraName]; if (!p || !K || this.camTween || this.follow || this.controls.enabled) { this.lead = null; return; }
    const q = this.ballAt?.(), on = q && this.ballSpeed > 1.5, L = (this.lead ||= { d: new THREE.Vector3(), z: 0 }), look = p.look(), e = 1 - Math.exp(-dt * 2.4);
    TO.set(0, 0, 0); if (on) TO.copy(v3(...q)).sub(look).multiplyScalar(K).clampLength(0, 14); else if (q) TO.copy(L.d); L.d.lerp(TO, e); L.z += ((q ? 1 : 0) - L.z) * e;
    this.lastLook = look.add(L.d); this.camera.lookAt(this.lastLook); const f = this.fitFov(p.fov) * (1 - 0.10 * L.z); if (Math.abs(f - this.camera.fov) > 0.01) { this.camera.fov = f; this.camera.updateProjectionMatrix(); }
  }

  freeCamera() {
    this.follow = null;
    this.cameraName = 'free';
    this.onCamera?.('free');
    this.camTween = null;
    // 회전 중심: 보던 곳. 너무 멀면(야구장 전체 보기 등) 카메라 앞 적당한 거리로 당겨 와서 돌리기 쉽게
    const look = (this.lastLook || fromUV(10, 0, 0)).clone();
    const d = look.distanceTo(this.camera.position);
    if (d > 60) look.lerp(this.camera.position, 1 - 60 / d);
    this.controls.target.copy(look);
    this.controls.enabled = true;
  }

  frame() {
    const raw = this.clock.getDelta();
    // 가벼운 화질: 초당 30장으로 고르게(남는 힘을 아껴 끊김 줄이기)
    if (this.q.fpsCap) {
      this.acc += raw;
      if (this.acc < 1 / this.q.fpsCap - 0.004) return;
    } else this.acc = raw;
    const dt = Math.min(this.acc, 0.05);
    this.acc = 0;
    this.frameNo++;
    if (!this.qFixed) this.fps.tick(dt, this.qName === 'high' ? 50 : 40);
    if (this.fpsBox && this.frameNo % 15 === 0) this.fpsBox.textContent = `${(1 / Math.max(dt, 1e-3)).toFixed(0)}fps · ${this.q.label} · ${this.renderer.info.render.calls}회 그림`;
    if (this.q.shadows && this.frameNo % this.q.shadowEvery === 0) this.renderer.shadowMap.needsUpdate = true;
    const pad = Math.min(this.padTo || 0, this.container.clientHeight * 0.45), left = this.padLTo || 0;
    if (Math.abs(pad - this.pad) > 1 || Math.abs(left - this.padL) > 1) {
      const k = 1 - Math.exp(-dt * 8), to = (a, b) => (Math.abs(b - a) < 2 ? b : a + (b - a) * k);
      this.pad = to(this.pad, pad); this.padL = to(this.padL, left); this.lens(this.container.clientWidth, this.container.clientHeight);
      if (this.baseFov && !this.camTween && this.cameraName !== 'free') { this.camera.fov = this.fitFov(this.baseFov); this.camera.updateProjectionMatrix(); }
    }
    if (this.camTween) {
      const c = this.camTween;
      c.t += dt;
      const k = Math.min(c.t / c.dur, 1);
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      this.camera.position.lerpVectors(c.from.pos, c.to.pos, e);
      const look = c.from.look.clone().lerp(c.to.look, e);
      this.camera.fov = c.from.fov + (c.to.fov - c.from.fov) * e;
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(look);
      this.lastLook = look;
      if (k >= 1) this.camTween = null;
    }
    this.chase(dt);
    if (this.follow) {
      const f = this.follow();
      if (f) { this.camera.position.copy(f.pos); this.camera.lookAt(f.look); this.lastLook = f.look.clone(); if (f.fov) { this.camera.fov = this.fitFov(f.fov); this.camera.updateProjectionMatrix(); } }
    }
    if (this.controls.enabled) {
      this.controls.update();
      this.lastLook = this.controls.target.clone();
    }
    for (const fn of this.updaters) fn(dt);
    this.light(dt);
    this.onDraw?.(this.camera, h_(this));
    this.park?.lens(this.camera); this.renderer.render(this.scene, this.camera);
  }

  // 그림자를 볼 곳과, 카메라에서 가장 가까운 면까지의 거리를 맞춤
  light(dt) {
    const P = this.park; if (!P || !this.troupe) return;
    P.update(dt);
    const c = this.camera, p = c.position, d = c.getWorldDirection(DIR), down = -d.y, hit = down > 0.02 ? Math.min(p.y / down, 90) : 90, wide = p.y > 6, far = this.lastLook && !wide ? Math.min(hit, p.distanceTo(this.lastLook)) : hit;
    SPOT.copy(p).addScaledVector(d, far).setY(0); P.follow(SPOT, wide ? Math.min(40, Math.max(18, p.y * 1.1)) : c.fov < 25 ? 8 : 12);
    let near = 60; for (const a of this.troupe.pool.values()) if (a.visible) near = Math.min(near, Math.hypot(p.x - a.x, p.z + a.y, Math.max(0, p.y - 2.2)));
    if (this.closeUp) near = 1.2; near = Math.max(0.04, Math.min((near - 1.3) * 0.5, p.y * 0.6, 6)); if (this.closeUp) near = 0.04;
    if (Math.abs(near - c.near) > c.near * 0.15) { c.near = near; c.updateProjectionMatrix(); }
  }
}
const DIR = new THREE.Vector3(), SPOT = new THREE.Vector3(), TO = new THREE.Vector3(), h_ = (S) => Math.max(1, S.container.clientHeight - S.pad);
const CHASE = { infield: 0.22, lsInfield: 0.16, high: 0.30, lsHigh: 0.22, second: 0.10, line3: 0.12, line1: 0.12, firstBag: 0.08, first: 0.3, third: 0.3 };   // 공 쪽으로 얼마나 따라갈지
