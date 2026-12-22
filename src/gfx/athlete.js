// 선수 한 명: 살·유니폼·장비 세 덩어리(드로우콜 3개)를 뼈대 하나로 움직인다.
import * as THREE from 'three';
import { RigDef, Pose, Solver, FlatSkeleton } from './rig.js';
import { kitMaterial, skinMaterial } from './look.js';

let DATA = null;
export const data = () => DATA;

async function image(url) {
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
  return createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: 'flipY' });
}

export async function loadAthletes({ base = 'assets/pro/', size = 2048, aniso = 4 } = {}) {
  const [buf, ...im] = await Promise.all([
    fetch(base + 'player.bin').then((r) => r.arrayBuffer()),
    ...['skin', 'uniform', 'gear'].flatMap((k) => ['c', 'n'].map((c) => image(`${base}${k}_${c}_${size}.webp`))),
  ]);
  const hl = new DataView(buf).getUint32(4, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, hl)));
  const tex = (b, srgb) => { const t = new THREE.Texture(b); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = aniso; t.needsUpdate = true; return t; };
  DATA = {
    buf, base: 8 + hl, head, def: new RigDef(head.bones), cache: new Map(),
    tex: { skin: { c: tex(im[0], true), n: tex(im[1]) }, uniform: { c: tex(im[2], true), n: tex(im[3]) }, gear: { c: tex(im[4], true), n: tex(im[5]) } },
  };
  return DATA;
}

const ss = (x, a, b) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const HANDL = ['hand_l', 'thumb1_l', 'thumb2_l', 'thumb3_l', 'index1_l', 'index2_l', 'index3_l', 'middle1_l', 'middle2_l', 'middle3_l', 'ring1_l', 'ring2_l', 'ring3_l', 'pinky1_l', 'pinky2_l', 'pinky3_l'];

// 부품 이름들 → 하나로 합친 지오메트리. 이름 끝에 '>'가 붙으면 오른쪽으로 뒤집은 짝
function merge(names, lod, face, opt = {}) {
  const key = names.join() + '|' + lod + '|' + face + '|' + (opt.hideHand ? 1 : 0) + (opt.tuck ? 'c' : '') + (opt.fp ? 'f' : '');
  if (DATA.cache.has(key)) return DATA.cache.get(key);
  const { buf, base, head, def } = DATA;
  const L = names.map((n) => { const m = n.endsWith('>'), k = m ? n.slice(0, -1) : n; return { k, m, e: head.parts[k].lod[lod] }; });
  const nv = L.reduce((s, x) => s + x.e.nv, 0), ni = L.reduce((s, x) => s + x.e.ni, 0);
  const P = new Float32Array(nv * 3), N = new Int8Array(nv * 4), U = new Uint16Array(nv * 2), J = new Uint8Array(nv * 4), W = new Uint8Array(nv * 4), D = new Float32Array(nv * 3), T = new Uint8Array(nv * 4), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  const morphs = {}; let v = 0, q = 0;
  const hideSet = new Set(HANDL.map((n) => def.ix[n])), hh = def.ix.hand_l, limb = def.names.map((n) => /arm|fore|hand|wrist|thigh|shin|knee|foot|toe/.test(n));
  for (const { k, m, e } of L) {
    const p = new Int16Array(buf, base + e.pos, e.nv * 3), n = new Int8Array(buf, base + e.nor, e.nv * 3), u = new Uint16Array(buf, base + e.uv, e.nv * 2), ji = new Uint8Array(buf, base + e.ji, e.nv * 4), jw = new Uint8Array(buf, base + e.jw, e.nv * 4), ix = new Uint16Array(buf, base + e.idx, e.ni);
    const s = m ? -1 : 1, S = 2.2 / 32767;
    const tag = k === 'jersey' ? 1 : k === 'pants' ? 2 : 0;
    for (let i = 0; i < e.nv; i++) {
      const o = v + i;
      P[o * 3] = p[i * 3] * S * s; P[o * 3 + 1] = p[i * 3 + 1] * S; P[o * 3 + 2] = p[i * 3 + 2] * S;
      N[o * 4] = n[i * 3] * s; N[o * 4 + 1] = n[i * 3 + 1]; N[o * 4 + 2] = n[i * 3 + 2];
      T[o * 4] = tag;
      // 가슴 보호대 밑의 윗옷은 안으로 눌러 뚫고 나오지 않게
      if (opt.tuck && tag === 1) { const x = P[o * 3], y = P[o * 3 + 1], z = P[o * 3 + 2], k = ss(y, 0.0, -0.05) * ss(Math.abs(x), 0.23, 0.17) * ss(z, 1.00, 1.05) * ss(z, 1.50, 1.45) * 0.030; P[o * 3] -= (N[o * 4] / 127) * k; P[o * 3 + 1] -= (N[o * 4 + 1] / 127) * k; P[o * 3 + 2] -= (N[o * 4 + 2] / 127) * k; }
      for (let c = 0; c < 4; c++) { J[o * 4 + c] = m ? def.pair[ji[i * 4 + c]] : ji[i * 4 + c]; W[o * 4 + c] = jw[i * 4 + c]; }
    }
    U.set(u, v * 2);
    if (e.reg) { const r = new Uint8Array(buf, base + e.reg, e.nv), d = new Int16Array(buf, base + e.dq, e.nv * 2); for (let i = 0; i < e.nv; i++) { D[(v + i) * 3] = d[i * 2] / 4096; D[(v + i) * 3 + 1] = d[i * 2 + 1] / 4096; D[(v + i) * 3 + 2] = r[i]; } }
    if (e.morph) for (const [name, off] of Object.entries(e.morph)) {
      const a = new Int16Array(buf, base + off, e.nv * 3), K = 0.06 / 32767;
      if (name.startsWith('face')) { if (+name.slice(4) === face) for (let i = 0; i < e.nv * 3; i++) P[v * 3 + i] += a[i] * K; continue; }
      const M = (morphs[name] ||= new Float32Array(nv * 3)); for (let i = 0; i < e.nv * 3; i++) M[v * 3 + i] = a[i] * K;
    }
    // 글러브 속 손은 그리지 않음
    let skip = null;
    if (opt.hideHand && k === 'arm_l') {
      const h = def.head, r = def.rest, o = new THREE.Vector3(), Q = new THREE.Quaternion(r[hh * 4], r[hh * 4 + 1], r[hh * 4 + 2], r[hh * 4 + 3]).invert();
      skip = new Uint8Array(e.nv);
      const back = Q.clone().invert(); // 글러브 뒤쪽 구멍으로 끊긴 손목이 보이지 않게, 자른 자리 너머의 점은 가운데로 모아 둥글게 막음
      for (let i = 0; i < e.nv; i++) if (hideSet.has(J[(v + i) * 4])) { o.set(P[(v + i) * 3] - h[hh * 3], P[(v + i) * 3 + 1] - h[hh * 3 + 1], P[(v + i) * 3 + 2] - h[hh * 3 + 2]).applyQuaternion(Q); if (o.y > 0.052) { skip[i] = 1; o.y = 0.082; o.x *= 0.15; o.z *= 0.15; o.applyQuaternion(back); for (let c = 0; c < 3; c++) P[(v + i) * 3 + c] = o.getComponent(c) + h[hh * 3 + c]; } }
    }
    // 1인칭: 눈앞을 가리는 몸통은 빼고 팔과 다리만 남김
    if (opt.fp && (k === 'jersey' || k === 'pants')) { skip = new Uint8Array(e.nv); for (let i = 0; i < e.nv; i++) { let w = 0; for (let c = 0; c < 4; c++) if (limb[J[(v + i) * 4 + c]]) w += W[(v + i) * 4 + c]; T[(v + i) * 4 + 1] = Math.min(255, w); if (w < 90) skip[i] = 1; } }
    for (let i = 0; i < e.ni; i += 3) {
      const a = ix[i], b = ix[i + 1], c = ix[i + 2];
      if (skip && skip[a] && skip[b] && skip[c]) continue;
      I[q++] = a + v; I[q++] = (m ? c : b) + v; I[q++] = (m ? b : c) + v;
    }
    v += e.nv;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true));
  g.setAttribute('uv', new THREE.BufferAttribute(U, 2, true));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(J, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4, true));
  g.setAttribute('aDec', new THREE.BufferAttribute(D, 3));
  g.setAttribute('aTag', new THREE.BufferAttribute(T, 4));
  g.setIndex(new THREE.BufferAttribute(I.subarray(0, q), 1));
  const mk = Object.keys(morphs);
  if (mk.length) { g.morphAttributes.position = mk.map((k) => { const a = new THREE.BufferAttribute(morphs[k], 3); a.name = k; return a; }); g.morphTargetsRelative = true; }
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0.95), 2.2);
  DATA.cache.set(key, g);
  return g;
}

// 역할별 차림
export const OUTFIT = {
  fielder: { gear: ['cap', 'glove', 'shoe', 'shoe>'], hideHand: true },
  pitcher: { gear: ['cap', 'glove', 'shoe', 'shoe>'], hideHand: true },
  first: { gear: ['cap', 'first', 'shoe', 'shoe>'], hideHand: true },
  catcher: { gear: ['chelmet', 'mitt', 'chest', 'leg', 'leg>', 'shoe', 'shoe>'], hideHand: true },
  batter: { gear: ['helmet', 'elbow', 'shin', 'bat', 'shoe', 'shoe>'], batGloves: true },
  runner: { gear: ['helmet', 'elbow', 'shoe', 'shoe>'], batGloves: true },
  bare: { gear: ['cap', 'shoe', 'shoe>'] },
  umpire: { gear: ['ucap', 'shoe', 'shoe>'], umpire: true },
  plateump: { gear: ['ucap', 'umask', 'shoe', 'shoe>'], umpire: true },
};

export class Athlete {
  constructor({ outfit = 'fielder', team = {}, face = 0, left = false, scale = 1, fine = true, tone = '#ffffff', sleeve = 0, decal = null, shadow = true } = {}) {
    const D = DATA; this.def = D.def; this.left = left; this.face = face; this.outfit = outfit; this.fine = fine;
    this.root = new THREE.Group(); // 땅 위의 자리와 방향(+Z가 앞)
    this.rig = new THREE.Group(); this.rig.rotation.x = -Math.PI / 2; this.root.add(this.rig);
    this.scale = scale; this.rig.scale.set(left ? -scale : scale, scale, scale);
    this.pose = new Pose(D.def); this.solver = new Solver(D.def); this.skel = new FlatSkeleton(this.solver);
    const O = OUTFIT[outfit];
    const look = { main: '#1c2f6b', accent: '#e8622a', jersey: '#ffffff', pants: '#ffffff', ...team, flip: left, decal, tone, sleeve, batGloves: O.batGloves };
    this.mats = { skin: skinMaterial(D.tex.skin, look, fine), uniform: kitMaterial(D.tex.uniform, look, fine), gear: kitMaterial(D.tex.gear, look, fine) };
    this.mesh = {};
    for (const k of ['skin', 'uniform', 'gear']) {
      const m = new THREE.SkinnedMesh(new THREE.BufferGeometry(), this.mats[k]);
      m.bindMode = THREE.DetachedBindMode; m.bindMatrix.identity(); m.bindMatrixInverse.identity(); m.skeleton = this.skel;
      m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0.95), 2.2); m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = true;
      this.mesh[k] = m; this.rig.add(m);
    }
    this.lod = -1; this.setLOD(0); this.solve();
  }
  dress({ team = {}, tone = '#ffffff', sleeve = 0, scale = this.scale, face = this.face, decal = null }) {
    const set = (u, c) => u.value.set(c); for (const k of ['uniform', 'gear']) { const u = this.mats[k].userData.u; set(u.uMain, team.main); set(u.uAcc, team.accent); set(u.uJer, team.jersey); set(u.uPan, team.pants); u.uDecal.value = decal; }
    const s = this.mats.skin.userData.u; set(s.uTone, tone); set(s.uUnder, team.main); set(s.uGc, team.main); set(s.uBc, team.accent); s.uSleeve.value = sleeve;
    this.scale = scale; this.rig.scale.set(this.left ? -scale : scale, scale, scale); if (face !== this.face) { this.face = face; const l = this.lod; this.lod = -1; this.setLOD(l); }
  }
  setOutfit(o) { this.outfit = o; const l = this.lod; this.lod = -1; this.setLOD(l); this.mats.skin.userData.u.uGlove.value = OUTFIT[o].batGloves ? 0.715 : 2; }
  setLeft(l) { this.left = l; this.rig.scale.x = l ? -this.scale : this.scale; for (const k of ['uniform', 'gear']) this.mats[k].userData.u.uFlip.value = l ? 1 : 0; }
  setLOD(l) {
    if (l === this.lod) return; this.lod = l;
    const O = OUTFIT[this.outfit], fp = this.noHead;
    this.mesh.skin.geometry = merge(this.noHead ? ['arm_l', 'arm_r'] : ['head', 'arm_l', 'arm_r'], l, this.face, { hideHand: O.hideHand });
    this.mesh.uniform.geometry = merge(fp ? ['jersey', 'pants', 'socks'] : l > 1 ? ['jersey', 'pants', 'belt'] : ['jersey', 'pants', 'belt', 'socks'], l, 0, { tuck: O.gear.includes('chest'), fp });
    this.mesh.gear.geometry = merge(this.noHead ? O.gear.filter((n) => !/cap|helmet|umask|chest/.test(n)) : O.gear, l, 0);
    this.mesh.skin.updateMorphTargets();
  }
  // 1인칭: 내 머리(와 모자·마스크)는 그리지 않음
  fade(v) { v = v >= 1 ? 1.1 : v; if (v === this.fadeV) return; this.fadeV = v; for (const k in this.mats) this.mats[k].userData.u.uFade.value = v; }
  hideHead(v) {
    if (!!this.noHead === v) return; this.noHead = v; const l = this.lod; this.lod = -1; this.setLOD(l); for (const k in this.mesh) this.mesh[k].castShadow = !v; const M = this.mats.uniform; for (const k in this.mats) this.mats[k].userData.u.uFp.value = v ? 1 : 0; M.side = v ? THREE.DoubleSide : THREE.FrontSide; M.needsUpdate = true;
    // 그림자는 온전한 몸으로 드리움
    if (v && !this.shade) { SHADE ||= new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); this.shade = ['skin', 'uniform', 'gear'].map(() => { const m = new THREE.SkinnedMesh(new THREE.BufferGeometry(), SHADE); m.bindMode = THREE.DetachedBindMode; m.bindMatrix.identity(); m.bindMatrixInverse.identity(); m.skeleton = this.skel; m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0.95), 2.2); m.frustumCulled = false; m.castShadow = true; return m; }); }
    if (!this.shade) return; if (!v) { for (const m of this.shade) m.removeFromParent(); return; } const O = OUTFIT[this.outfit]; [merge(['head', 'arm_l', 'arm_r'], 2, this.face, { hideHand: O.hideHand }), merge(['jersey', 'pants', 'belt'], 2, 0), merge(O.gear, 2, 0)].forEach((g, i) => { this.shade[i].geometry = g; this.shade[i].updateMorphTargets(); this.rig.add(this.shade[i]); });
  }
  morph(name, w) { const d = this.mesh.skin.morphTargetDictionary, i = d ? d[name] : undefined; if (i !== undefined) this.mesh.skin.morphTargetInfluences[i] = w; }
  // 자세를 풀어 화면에 반영
  solve() { this.solver.fk(this.pose); return this; }
  commit() { this.solver.upload(); }
  // 뼈의 세계 좌표
  bone(name, out = new THREE.Vector3()) { this.solver.pos(this.def.ix[name], out); return this.rig.localToWorld(out); }
  bonePoint(name, x, y, z, out = new THREE.Vector3()) { const i = this.def.ix[name]; this.solver.quat(i, Q); out.set(x, y, z).applyQuaternion(Q).add(this.solver.pos(i, tmp)); return this.rig.localToWorld(out); }
  boneQuat(name, out = new THREE.Quaternion()) { this.solver.quat(this.def.ix[name], out); this.rig.getWorldQuaternion(Q); return out.premultiply(Q); }
  dispose() { for (const m of Object.values(this.mats)) m.dispose(); this.skel.dispose(); this.root.removeFromParent(); }
}
const Q = new THREE.Quaternion(), tmp = new THREE.Vector3(); let SHADE = null;
export { Pose, merge };
