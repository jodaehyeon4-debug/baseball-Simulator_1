// 3D 무대: 렌더러·하늘·조명·야구장·카메라 프리셋
// 좌표 변환: 엔진(x=1루 쪽, y=3루 쪽, h=높이) → three(x, h, -y)
import * as THREE from 'three';
import { OrbitControls } from '../../vendor/three/OrbitControls.js';
import { GLTFLoader } from '../../vendor/three/GLTFLoader.js';
import { mergeGeometries } from '../../vendor/three/BufferGeometryUtils.js';
import { LEVELS, pickQuality, lower, remember, FpsWatch } from './quality.js';

export const v3 = (x, y, h = 0) => new THREE.Vector3(x, h, -y);
const S2 = Math.SQRT1_2;
export const fromUV = (u, v, h = 0) => v3((u + v) * S2, (u - v) * S2, h);   // u: 홈→투수, v: 1루 쪽(+)

export class Stage {
  constructor(container) {
    this.container = container;
    const Q = pickQuality();
    this.qFixed = Q.fixed;
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: LEVELS[Q.name].antialias, powerPreference: 'high-performance' });
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.shadowMap.autoUpdate = false;               // 그림자는 정해진 간격으로만 다시 그림
    container.appendChild(r.domElement);

    const scene = this.scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0xbcd3e8, 160, 420);
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.05, 1500);
    this.controls = new OrbitControls(this.camera, r.domElement);
    this.controls.enableDamping = true;
    this.controls.enabled = false;
    // 어느 카메라에서든 끌기·휠·두 손가락으로 바로 자유 시점이 됨(지금 보던 곳에서 이어서)
    Object.assign(this.controls, { zoomToCursor: true, minDistance: 0.3, maxDistance: 320, zoomSpeed: 1.1, rotateSpeed: 0.8, panSpeed: 0.9, screenSpacePanning: true });
    const grab = () => { if (!this.controls.enabled) this.freeCamera(); };
    r.domElement.addEventListener('pointerdown', grab, { capture: true });
    r.domElement.addEventListener('wheel', grab, { capture: true, passive: true });
    r.domElement.style.touchAction = 'none';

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
    this.frameNo = 0;
    this.acc = 0;
    this.fps = new FpsWatch((fps) => this.slow(fps));
    this.blobGeo = new THREE.CircleGeometry(0.42, 20).rotateX(-Math.PI / 2);
    this.blobMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false });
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

  async load(fieldUrl, playerUrls, onProgress) {
    const loader = new GLTFLoader();
    const kinds = Object.keys(playerUrls);
    const urls = [fieldUrl, ...kinds.map((k) => playerUrls[k])];
    const got = urls.map(() => [0, 0]);
    const tell = () => { const a = got.reduce((s, g) => s + g[0], 0), b = got.reduce((s, g) => s + (g[1] || 0), 0); onProgress?.(b ? Math.min(1, a / b) : 0); };
    const [field, ...players] = await Promise.all(urls.map((u, i) => loader.loadAsync(u, (e) => { got[i] = [e.loaded, e.total || e.loaded]; tell(); })));
    this.models = Object.fromEntries(kinds.map((k, i) => [k, players[i]]));
    this.modelKind = kinds[0];
    field.scene.traverse((o) => {
      if (o.isMesh) {
        o.receiveShadow = /Ground|Mound|Plate|Base/.test(o.name);
        const m = o.material;
        if (/Lamp/.test(m?.name || '')) m.toneMapped = false;
      }
    });
    this.field = this.mergeStatic(field.scene);
    this.scene.add(this.field);
    this.tuneField();
    return this;
  }

  // 화질 단계 적용(언제든 바꿀 수 있음 — 계단 현상 줄이기(antialias)만 다음 접속부터)
  setQuality(name) {
    const L = LEVELS[name];
    this.qName = name;
    this.q = L;
    const r = this.renderer;
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, L.pixelRatio));
    const had = r.shadowMap.enabled;
    r.shadowMap.enabled = L.shadows;
    this.sun.castShadow = L.shadows;
    if (this.sun.shadow.mapSize.x !== L.shadowSize) {
      this.sun.shadow.mapSize.set(L.shadowSize, L.shadowSize);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    if (had !== L.shadows) this.scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); });
    r.shadowMap.needsUpdate = true;
    this.scene.fog.far = 420;
    if (this.field) this.tuneField();
    this.sweep(true);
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

  tuneField() {
    const an = Math.min(this.q.anisotropy, this.renderer.capabilities.getMaxAnisotropy());
    this.field.traverse((o) => { const m = o.material; if (m?.map && m.map.anisotropy !== an) { m.map.anisotropy = an; m.map.needsUpdate = true; } });
  }

  // 선수: 화면 밖이면 그리지 않기(뼈대 움직임을 감안해 경계 구를 넉넉히), 가벼운 화질은 발밑 동그란 그림자
  sweep(force = false) {
    const low = !this.q.shadows;
    this.scene.traverse((o) => {
      const pl = o.userData?.player;
      if (!pl || !o.isMesh) return;
      if (!o.userData.qCull || force) {
        if (o.isSkinnedMesh) {
          if (!o.userData.qCull) o.boundingSphere = Stage.paddedSphere(o.geometry);
        }
        o.frustumCulled = true;
        o.userData.qCull = true;
      }
      if (pl.obj && !pl.obj.userData.qMerged) this.mergeBody(pl);
      if (pl.obj && !pl.obj.userData.blob) {
        const b = new THREE.Mesh(this.blobGeo, this.blobMat);
        b.position.y = 0.012; b.renderOrder = 1; b.name = 'BlobShadow';
        pl.obj.add(b);
        pl.obj.userData.blob = b;
      }
      if (pl.obj?.userData.blob) pl.obj.userData.blob.visible = low;
    });
  }

  // 움직이지 않는 야구장 조각을 재질별로 하나로 합쳐 그리기 횟수(draw call)를 줄임 — 저사양에서 가장 큰 효과
  mergeStatic(root) {
    root.updateMatrixWorld(true);
    const groups = new Map();
    root.traverse((o) => {
      if (!o.isMesh || o.isSkinnedMesh || Array.isArray(o.material)) return;
      const g = o.geometry;
      const sig = Object.keys(g.attributes).sort().join(',') + (g.index ? ':i' : ':n');
      const key = `${o.material.uuid}|${o.receiveShadow}|${o.castShadow}|${sig}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(o);
    });
    const out = new THREE.Group();
    out.name = 'FieldMerged';
    for (const list of groups.values()) {
      const m0 = list[0];
      const geos = list.map((o) => { const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld); for (const k of Object.keys(g.morphAttributes)) delete g.morphAttributes[k]; return g; });
      const merged = list.length > 1 ? mergeGeometries(geos, false) : geos[0];
      if (!merged) { list.forEach((o) => { const c = o.clone(); c.matrixAutoUpdate = false; c.matrix.copy(o.matrixWorld); out.add(c); }); continue; }
      const mesh = new THREE.Mesh(merged, m0.material);
      mesh.name = list.map((o) => o.name).join('+').slice(0, 60);
      mesh.receiveShadow = m0.receiveShadow;
      mesh.castShadow = false;
      mesh.matrixAutoUpdate = false;
      out.add(mesh);
    }
    out.matrixAutoUpdate = false;
    return out;
  }

  // 경계 구: 묶은 자세(bind pose) 기준 + 동작으로 움직이는 거리(내딛기·슬라이딩)만큼 넉넉히.
  // (SkinnedMesh.computeBoundingSphere는 월드 위치가 두 번 더해져 원점에서 먼 선수가 사라지는 문제가 있어 쓰지 않음)
  static paddedSphere(geo) {
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    const s = geo.boundingSphere.clone();
    s.radius += 1.6;
    return s;
  }

  // 몸이 재질별로 여러 조각(draw call 여러 번)으로 나뉜 것을 색을 꼭짓점에 구워 한 조각으로 그림.
  // 원래 조각은 그대로 두고(근육 모양·클릭 판정용) 보이지만 않게 하며, 매 화면 근육 값과 보임 여부만 옮겨 줌.
  mergeBody(pl) {
    pl.obj.userData.qMerged = true;
    const groups = new Map();
    pl.obj.traverse((o) => {
      if (!o.isSkinnedMesh || !o.parent || Array.isArray(o.material)) return;
      const k = o.parent.uuid;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(o);
    });
    this.mirrors ||= [];
    this.mergeCache ||= new Map();
    for (const list of groups.values()) {
      if (list.length < 2 || list.some((o) => o.skeleton.bones[0] !== list[0].skeleton.bones[0])) continue;   // 복제 선수는 조각마다 Skeleton 객체가 달라도 뼈는 같음
      const key = list.map((o) => o.geometry.uuid + ':' + o.material.color?.getHexString()).join('|');
      let geo = this.mergeCache.get(key);
      if (!geo) {
        const geos = list.map((o) => {
          const g = o.geometry.clone();
          const n = g.attributes.position.count, col = new Float32Array(n * 3), c = o.material.color || new THREE.Color(1, 1, 1);
          for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
          g.setAttribute('color', new THREE.BufferAttribute(col, 3));
          return g;
        });
        // 조각마다 속성이 다르면(uv가 없는 조각, 근육 모양 키가 없는 옷 조각 등) 모두에게 있는 것만 남기고 합침
        const common = Object.keys(geos[0].attributes).filter((k) => geos.every((g) => g.attributes[k]));
        const morphOk = geos.every((g) => g.morphAttributes.position?.length === geos[0].morphAttributes.position?.length);
        for (const g of geos) {
          for (const k of Object.keys(g.attributes)) if (!common.includes(k)) g.deleteAttribute(k);
          if (!morphOk) g.morphAttributes = {};
        }
        geo = mergeGeometries(geos, false);
        if (!geo) continue;
        this.mergeCache.set(key, geo);
      }
      const m0 = list[0];
      this.bodyMat ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0 });
      const mesh = new THREE.SkinnedMesh(geo, this.bodyMat);
      mesh.name = 'BodyMerged';
      mesh.bind(m0.skeleton, m0.bindMatrix);
      mesh.position.copy(m0.position); mesh.quaternion.copy(m0.quaternion); mesh.scale.copy(m0.scale);
      mesh.castShadow = true;
      mesh.userData.player = pl;
      mesh.userData.qCull = true;
      mesh.boundingSphere = Stage.paddedSphere(geo);
      if (m0.morphTargetDictionary && geo.morphAttributes.position) { mesh.morphTargetDictionary = m0.morphTargetDictionary; mesh.morphTargetInfluences = m0.morphTargetInfluences.slice(); }
      m0.parent.add(mesh);
      this.hiddenMat ||= new THREE.MeshBasicMaterial({ visible: false });
      for (const o of list) { o.material = this.hiddenMat; o.castShadow = false; }
      this.mirrors.push({ src: m0, dst: mesh });
    }
  }

  resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / Math.max(h, 1);
    if (this.baseFov && !this.camTween && this.cameraName && this.cameraName !== 'free') this.camera.fov = this.fitFov(this.baseFov);
    this.camera.updateProjectionMatrix();
  }

  // 카메라 프리셋 (엔진 좌표)
  static PRESETS = {
    broadcast: { pos: () => fromUV(62, 0.9, 10.5), look: () => fromUV(0.4, 0, 1.0), fov: 15, label: '중계 화면' },
    umpire: { pos: () => fromUV(-1.7, -0.3, 1.38), look: () => fromUV(4, 0, 0.9), fov: 50, label: '주심 시점' },
    catcher: { pos: () => fromUV(-6, 0, 2.2), look: () => fromUV(18, 0, 1.2), fov: 32, label: '포수 뒤' },
    high: { pos: () => fromUV(-30, 0, 22), look: () => fromUV(30, 0, 0), fov: 50, label: '홈 뒤 높이' },
    top: { pos: () => fromUV(38, 0.01, 120), look: () => fromUV(38, 0, 0), fov: 50, label: '위에서' },
    first: { pos: () => v3(27, -11, 4.5), look: () => v3(11, 9, 1), fov: 50, label: '1루 쪽' },   // 1루 더그아웃 앞(관중석 안쪽)
    third: { pos: () => v3(-11, 27, 4.5), look: () => v3(9, 11, 1), fov: 50, label: '3루 쪽' },
    bat: { pos: () => fromUV(-4.6, 0, 2.15), look: () => fromUV(3.5, 0, 1.0), fov: 34, label: '타석(존)' },   // 더쇼 '스트라이크 존' 카메라처럼: 포수·심판 머리 위에서 존이 가운데
    lsInfield: { pos: () => fromUV(-19, 0, 20), look: () => fromUV(15, 0, -4), fov: 50, label: '내야(영상)' },   // 규칙 영상: 자막 상자 위로 홈이 보이게
    lsHigh: { pos: () => fromUV(-40, 0, 42), look: () => fromUV(38, 0, -14), fov: 52, label: '전체(영상)' },
    infield: { pos: () => fromUV(-16, 0, 15), look: () => fromUV(19, 0, 0), fov: 52, label: '내야 전체' },
    // 심화 연출 대본(choreo.js)용: 판정이 일어나는 베이스 가까이
    second: { pos: () => v3(8, 6, 9), look: () => v3(25.5, 26, 0.5), fov: 40, label: '2루 가까이' },
    line3: { pos: () => v3(17, 6, 11), look: () => v3(11, 27.4, 0.5), fov: 46, label: '2–3루 사이' },
    firstBag: { pos: () => v3(12, 13, 6.5), look: () => v3(29, -0.5, 0.8), fov: 40, label: '1루 가까이' },
    fan: { pos: () => v3(46, -6, 3.5), look: () => v3(31, -14, 1.8), fov: 38, label: '1루 관중석 쪽' },
    line1: { pos: () => v3(6, 17, 11), look: () => v3(27.4, 11, 0.5), fov: 46, label: '1–2루 사이' },
    pick: { pos: () => fromUV(-34, 0, 50), look: () => fromUV(36, 0, -8), fov: 44, label: '수비 위치 보기' },   // 1장: 9명이 모두 크게 보이게
    tour: { pos: () => fromUV(-38, 0, 30), look: () => fromUV(40, 0, 0), fov: 55, label: '야구장 전체' },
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

  freeCamera() {
    this.follow = null;
    this.cameraName = 'free';
    this.onCamera?.('free');
    this.camTween = null;
    // 회전 중심: 보던 곳. 너무 멀면(야구장 전체 보기 등) 카메라 앞 적당한 거리로 당겨 와서 돌리기 쉽게
    const look = (this.lastLook || fromUV(10, 0, 0)).clone();
    const d = look.distanceTo(this.camera.position);
    if (d > 60) look.copy(this.camera.position).add(look.sub(this.camera.position).multiplyScalar(60 / d));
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
    if (this.frameNo % 30 === 0 || (this.frameNo < 60 && this.frameNo % 5 === 0)) this.sweep();
    if (this.q.shadows && this.frameNo % this.q.shadowEvery === 0) this.renderer.shadowMap.needsUpdate = true;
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
      if (f) { this.camera.position.copy(f.pos); this.camera.lookAt(f.look); this.lastLook = f.look.clone(); if (f.fov) { this.camera.fov = this.fitFov(f.fov); this.camera.updateProjectionMatrix(); } }
    }
    if (this.controls.enabled) {
      this.controls.update();
      this.lastLook = this.controls.target.clone();
    }
    for (const fn of this.updaters) fn(dt);
    if (this.mirrors) for (const { src, dst } of this.mirrors) {
      dst.visible = src.visible;
      if (src.morphTargetInfluences) { const a = src.morphTargetInfluences, b = dst.morphTargetInfluences; for (let i = 0; i < a.length; i++) b[i] = a[i]; }
    }
    this.renderer.render(this.scene, this.camera);
  }
}
