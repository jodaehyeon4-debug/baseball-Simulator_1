// 3D 무대: 렌더러·하늘·조명·야구장·카메라 프리셋
// 좌표 변환: 엔진(x=1루 쪽, y=3루 쪽, h=높이) → three(x, h, -y)
import * as THREE from 'three';
import { OrbitControls } from '../../vendor/three/OrbitControls.js';
import { GLTFLoader } from '../../vendor/three/GLTFLoader.js';

export const v3 = (x, y, h = 0) => new THREE.Vector3(x, h, -y);
const S2 = Math.SQRT1_2;
export const fromUV = (u, v, h = 0) => v3((u + v) * S2, (u - v) * S2, h);   // u: 홈→투수, v: 1루 쪽(+)

export class Stage {
  constructor(container) {
    this.container = container;
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true });
    r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(r.domElement);

    const scene = this.scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0xbcd3e8, 160, 420);
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.05, 1500);
    this.controls = new OrbitControls(this.camera, r.domElement);
    this.controls.enableDamping = true;
    this.controls.enabled = false;

    this.addSky();
    const hemi = new THREE.HemisphereLight(0xdfeeff, 0x5d6b3a, 1.1);
    scene.add(hemi);
    const sun = this.sun = new THREE.DirectionalLight(0xfff3dd, 2.6);
    sun.position.copy(v3(-40, -60, 90));
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = -35; sc.right = 35; sc.top = 35; sc.bottom = -35; sc.near = 10; sc.far = 260;
    sun.shadow.bias = -0.0004;
    sun.target.position.copy(v3(14, 14, 0));
    scene.add(sun, sun.target);

    this.clock = new THREE.Clock();
    this.updaters = new Set();
    this.camTween = null;
    window.addEventListener('resize', () => this.resize());
    this.resize();
    r.setAnimationLoop(() => this.frame());
  }

  addSky() {
    const geo = new THREE.SphereGeometry(900, 32, 16);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(0x3f78c4) }, bottom: { value: new THREE.Color(0xd9e8f5) } },
      vertexShader: 'varying vec3 vp; void main(){ vp = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vp; void main(){ float h = clamp(vp.y*1.6, 0.0, 1.0); gl_FragColor = vec4(mix(bottom, top, pow(h, 0.7)), 1.0); }',
    });
    this.scene.add(new THREE.Mesh(geo, mat));
  }

  async load(fieldUrl, playerUrls) {
    const loader = new GLTFLoader();
    const kinds = Object.keys(playerUrls);
    const [field, ...players] = await Promise.all([loader.loadAsync(fieldUrl), ...kinds.map((k) => loader.loadAsync(playerUrls[k]))]);
    this.models = Object.fromEntries(kinds.map((k, i) => [k, players[i]]));
    this.modelKind = kinds[0];
    field.scene.traverse((o) => {
      if (o.isMesh) {
        o.receiveShadow = /Ground|Mound|Plate|Base/.test(o.name);
        const m = o.material;
        if (m && m.map) { m.map.anisotropy = this.renderer.capabilities.getMaxAnisotropy(); }
        if (/Lamp/.test(m?.name || '')) m.toneMapped = false;
      }
    });
    this.scene.add(field.scene);
    this.field = field.scene;
    return this;
  }

  resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / Math.max(h, 1);
    this.camera.updateProjectionMatrix();
  }

  // 카메라 프리셋 (엔진 좌표)
  static PRESETS = {
    broadcast: { pos: () => fromUV(62, 0.9, 10.5), look: () => fromUV(0.4, 0, 1.0), fov: 15, label: '중계 화면' },
    umpire: { pos: () => fromUV(-1.7, -0.3, 1.38), look: () => fromUV(4, 0, 0.9), fov: 50, label: '주심 시점' },
    catcher: { pos: () => fromUV(-6, 0, 2.2), look: () => fromUV(18, 0, 1.2), fov: 32, label: '포수 뒤' },
    high: { pos: () => fromUV(-30, 0, 22), look: () => fromUV(30, 0, 0), fov: 50, label: '홈 뒤 높이' },
    top: { pos: () => fromUV(38, 0.01, 120), look: () => fromUV(38, 0, 0), fov: 50, label: '위에서' },
    first: { pos: () => v3(30, -26, 6), look: () => v3(12, 6, 1), fov: 45, label: '1루 쪽' },
    third: { pos: () => v3(-26, 30, 6), look: () => v3(6, 12, 1), fov: 45, label: '3루 쪽' },
    tour: { pos: () => fromUV(-38, 0, 30), look: () => fromUV(40, 0, 0), fov: 55, label: '야구장 전체' },
    side: { pos: () => fromUV(8.5, 15, 1.6), look: () => fromUV(8.5, 0, 1.2), fov: 48, label: '옆에서(공 궤적)' },
    plate: { pos: () => fromUV(-1.5, 0.5, 1.45), look: () => fromUV(10, 0, 1.0), fov: 42, label: '포수 눈높이' },
  };

  setCamera(name, { instant = false } = {}) {
    const p = Stage.PRESETS[name];
    if (!p) return;
    this.follow = null;
    this.cameraName = name;
    this.onCamera?.(name);
    this.controls.enabled = false;
    const to = { pos: p.pos(), look: p.look(), fov: p.fov };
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

  freeCamera() {
    this.follow = null;
    this.cameraName = 'free';
    this.onCamera?.('free');
    this.camTween = null;
    this.controls.target.copy(this.lastLook || fromUV(10, 0, 0));
    this.controls.enabled = true;
  }

  frame() {
    const dt = Math.min(this.clock.getDelta(), 0.05);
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
    if (this.follow) {
      const f = this.follow();
      if (f) { this.camera.position.copy(f.pos); this.camera.lookAt(f.look); this.lastLook = f.look.clone(); if (f.fov) { this.camera.fov = f.fov; this.camera.updateProjectionMatrix(); } }
    }
    if (this.controls.enabled) {
      this.controls.update();
      this.lastLook = this.controls.target.clone();
    }
    for (const fn of this.updaters) fn(dt);
    this.renderer.render(this.scene, this.camera);
  }
}
