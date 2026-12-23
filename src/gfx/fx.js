// 경기장 효과: 공이 튈 때와 발이 땅을 찰 때의 흙먼지, 미끄러질 때의 흙보라, 날아가는 공의 꼬리와 그림자.
// 실시간으로도 다시 보기로도 쓰이므로 '지금 몸과 공이 어떤가'만 보고 스스로 만들어 낸다.
import * as THREE from 'three';
import { surfaceAt } from '../play/field.js';
import { groundH } from '../sim/ground.js';

const N = 150, K = 12, V = () => new THREE.Vector3(), a = V(), b = V(), c = V();
const DUST = `varying vec2 vU; varying float vA,vS; varying vec3 vC; float h(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
void main(){ float r=length(vU), w=n(vU*2.1+vS*17.)*.6+n(vU*5.+vS*9.)*.4; float a=smoothstep(1.,.15,r+(w-.5)*.75)*vA; if(a<.004) discard; gl_FragColor=vec4(vC*(.86+.28*w),a);
 #include <colorspace_fragment>
}`;
const COL = { dirt: [0.62, 0.44, 0.31], track: [0.60, 0.43, 0.31], grass: [0.60, 0.62, 0.45], chalk: [0.96, 0.95, 0.92] };

export class Fx {
  constructor(scene) {
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2); g.index = q.index; g.setAttribute('position', q.attributes.position); this.P = new Float32Array(N * 3); this.V = new Float32Array(N * 3); this.A = new Float32Array(N * 4).fill(-99); this.C = new Float32Array(N * 4);
    const at = (n, arr, s) => { const x = new THREE.InstancedBufferAttribute(arr, s); x.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, x); return x; }; this.at = [at('iP', this.P, 3), at('iV', this.V, 3), at('iA', this.A, 4), at('iC', this.C, 4)]; g.instanceCount = N;
    this.u = { uT: { value: 0 }, uL: { value: 1 } }; const m = new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, toneMapped: false, fragmentShader: DUST, vertexShader: `attribute vec3 iP,iV; attribute vec4 iA,iC; uniform float uT,uL; varying vec2 vU; varying float vA,vS; varying vec3 vC;
      void main(){ float t=(uT-iA.x)/iA.y; vU=position.xy; vS=iC.a; vC=iC.rgb*uL; if(t<0.||t>1.){ gl_Position=vec4(2.,2.,2.,1.); vA=0.; return; } float e=1.-exp(-3.2*t); vec3 p=iP+iV*iA.y*e*.55; p.y+=-.25*t*t*iA.y; p.y=max(p.y,.02); float s=mix(iA.z,iA.w,sqrt(t)); vA=(1.-t)*(1.-t)*min(1.,t*14.)*.62; float r=iC.a*6.28; vec2 o=mat2(cos(r),-sin(r),sin(r),cos(r))*position.xy*s; vec4 v=modelViewMatrix*vec4(p,1.); v.xy+=o; gl_Position=projectionMatrix*v; }` });
    this.dust = new THREE.Mesh(g, m); this.dust.frustumCulled = false; this.dust.renderOrder = 4; scene.add(this.dust); this.i = 0; this.t = 0;
    // 공 꼬리
    const tg = new THREE.BufferGeometry(); this.tp = new Float32Array(K * 6); const ta = new Float32Array(K * 2), ix = []; for (let i = 0; i < K; i++) { ta[i * 2] = ta[i * 2 + 1] = (1 - i / (K - 1)) ** 1.5; if (i < K - 1) { const o = i * 2; ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } } tg.setAttribute('position', new THREE.BufferAttribute(this.tp, 3).setUsage(THREE.DynamicDrawUsage)); tg.setAttribute('aA', new THREE.BufferAttribute(ta, 1)); tg.setIndex(ix);
    this.tail = new THREE.Mesh(tg, new THREE.ShaderMaterial({ uniforms: { uA: { value: 0.5 } }, vertexShader: 'attribute float aA; varying float v; void main(){ v=aA; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }', fragmentShader: 'varying float v; uniform float uA; void main(){ gl_FragColor=vec4(1.,1.,1.,v*uA); }', transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); this.tail.frustumCulled = false; this.tail.renderOrder = 6; this.tail.visible = false; scene.add(this.tail);
    // 공 그림자(멀리 있어도 보이게)
    this.sh = new THREE.Mesh(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: { uA: { value: 0 } }, vertexShader: 'varying vec2 v; void main(){ v=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 v; uniform float uA; void main(){ gl_FragColor=vec4(.02,.03,.02,uA*smoothstep(1.,.2,length(v))); }', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); this.sh.renderOrder = 3; scene.add(this.sh); this.steps = new Map();
  }
  // p: 경기장 [x, y, h]. dir: 날아가는 쪽 [x, y, 위]
  puff(p, { n = 6, dir = [0, 0, 0.6], spread = 0.7, size = [0.05, 0.32], life = 0.7, kind } = {}) {
    const col = COL[kind || surfaceAt(p[0], p[1])] || COL.dirt; for (let i = 0; i < n; i++) { const k = this.i = (this.i + 1) % N, r = Math.random; this.P.set([p[0] + (r() - 0.5) * size[0], (p[2] || 0) + 0.02, -p[1] + (r() - 0.5) * size[0]], k * 3); this.V.set([dir[0] + (r() - 0.5) * spread * 2, Math.max(0.1, dir[2] + (r() - 0.3) * spread), -dir[1] + (r() - 0.5) * spread * 2], k * 3); this.A.set([this.t, life * (0.7 + r() * 0.6), size[0] * (0.7 + r() * 0.6), size[1] * (0.65 + r() * 0.7)], k * 4); this.C.set([...col, r()], k * 4); } this.dirty = true;
  }
  clear() { this.A.fill(-99); this.dirty = true; this.tail.visible = false; this.tr = null; }
  update(dt, cast, cam) {
    const P = cast.play; this.t += dt; this.u.uT.value = this.t; if (!P) return; const B = P.ball, live = B.mode === 'live', p = cast.ballP; if (!p) return;
    // 공: 튄 자리의 먼지
    if (live && B.tr) { const E = B.tr.events, s = P.t - B.t0; if (this.tr !== B.tr) { this.tr = B.tr; this.s0 = s; } for (const e of E.bounces || []) if (e.t > this.s0 && e.t <= s && e.speed > 1.2) { const k = Math.min(1, e.speed / 9), v = sample(B.tr, e.t), line = Math.min(Math.abs(e.x), Math.abs(e.y)) < 0.09 && Math.hypot(e.x, e.y) > 2; this.puff([e.x, e.y, groundH(e.x, e.y)], { n: 3 + Math.round(k * 6), dir: [v[0] * 0.07, v[1] * 0.07, 0.5 + k * 0.9], spread: 0.35 + k * 0.5, size: [0.05, 0.16 + 0.34 * k], life: 0.45 + k * 0.45, kind: line ? 'chalk' : undefined }); } this.s0 = s; } else this.tr = null;
    // 공: 꼬리와 크기(멀어도 눈에 띄게)
    const m = cast.props.ball, f = Math.tan((cam.fov * Math.PI) / 360) * 2, d = cam.position.distanceTo(m.position), k = Math.max(1, Math.min(live ? 9 : 1.7, (0.0031 * f * d) / 0.0366)) * (this.zoom || 1); m.scale.setScalar(k);
    const sp = live && B.tr ? Math.hypot(...sample(B.tr, P.t - B.t0)) : 0; this.tail.visible = live && sp > 7 && d > 0.8; if (this.tail.visible) { const T = Math.min(0.085, 3.0 / sp), w0 = 0.0366 * k * 0.92, R = B.tr; for (let i = 0; i < K; i++) { const s = Math.max(0, P.t - B.t0 - (T * i) / (K - 1)), q = at(R, s), v = sample(R, s); a.set(q[0], q[2], -q[1]); b.set(v[0], v[2], -v[1]); c.subVectors(cam.position, a).cross(b).normalize().multiplyScalar(w0 * (1 - (i / (K - 1)) * 0.75)); this.tp.set([a.x + c.x, a.y + c.y, a.z + c.z, a.x - c.x, a.y - c.y, a.z - c.z], i * 6); } this.tail.geometry.attributes.position.needsUpdate = true; this.tail.material.uniforms.uA.value = 0.2 + Math.min(0.3, sp / 130); }
    const gh = groundH(p[0], p[1]), h = Math.max(0, p[2] - gh); this.sh.visible = live && h > 0.12; if (this.sh.visible) { const r = (0.05 + Math.min(0.34, h * 0.012)) * Math.max(1, k * 0.7); this.sh.position.set(p[0], gh + 0.012, -p[1]); this.sh.scale.set(r, 1, r); this.sh.material.uniforms.uA.value = 0.55 * Math.max(0.25, 1 - h / 45); }
    // 몸: 달릴 때 차는 흙, 미끄러질 때의 흙보라
    if (dt > 0) for (const [o, x] of cast.map) {
      const near = Math.hypot(cam.position.x - o.x, cam.position.z + o.y); if (near > 34) continue; const n = o.act?.name || '', v = Math.hypot(o.vx, o.vy); let S = this.steps.get(o); if (!S) this.steps.set(o, (S = { ph: 0, t: 0 }));
      if ((n.startsWith('Slide') && n !== 'SlideUp' && v > 1.2 && (n !== 'SlideHead' || o.act.t > 0.3)) || (n === 'Dive' && o.act.t > 0.42 && v > 1)) { S.t += dt; const step = 0.028; while (S.t > step) { S.t -= step; const u = v || 1, back = n === 'Dive' ? 0.9 : n === 'SlideHead' ? 0.95 : -0.35; this.puff([o.x + (o.vx / u) * back + (Math.random() - 0.5) * 0.4, o.y + (o.vy / u) * back + (Math.random() - 0.5) * 0.4, 0.02], { n: 1, dir: [o.vx * 0.22, o.vy * 0.22, 0.75], spread: 0.55, size: [0.13, 0.62], life: 0.95 }); } }
      else if (v > 4.6 && !n.startsWith('Slide') && near < 24) { const ph = x.phase, hit = (S.ph < 0.5 && ph >= 0.5) || (S.ph > 0.8 && ph < 0.3); S.ph = ph; if (hit && surfaceAt(o.x, o.y) !== 'grass') this.puff([o.x, o.y, 0.02], { n: 2, dir: [-o.vx * 0.12, -o.vy * 0.12, 0.45], spread: 0.3, size: [0.04, 0.2], life: 0.42 }); }
    }
    if (this.dirty) { for (const x of this.at) x.needsUpdate = true; this.dirty = false; }
  }
}
import { sampleAt } from '../play/physics.js';
const at = (tr, s) => { const q = sampleAt(tr, s); return [q.x, q.y, q.h]; };
const sample = (tr, s) => { const p = at(tr, s), q = at(tr, s + 0.02); return [(q[0] - p[0]) / 0.02, (q[1] - p[1]) / 0.02, (q[2] - p[2]) / 0.02]; };
