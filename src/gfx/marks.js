// 경기장 위 안내 표시: 공이 떨어질 곳(고리), 내가 갈 곳(바닥 화살 고리), 노릴 베이스(빛기둥). 셰이더 하나로 그려 가볍다.
import * as THREE from 'three';
import { groundH } from '../sim/ground.js';

const RING = `varying vec2 vU; uniform vec3 uC; uniform float uA,uT,uK,uM;
void main(){ float r=length(vU), w=fwidth(r)*1.2; float a=0.;
 if(uM<.5){ // 떨어질 곳: 바깥 고리가 남은 시간만큼 좁아짐
  a=smoothstep(.03+w,.03,abs(r-.62)); float o=.62+.36*uK; a=max(a,.75*smoothstep(.022+w,.022,abs(r-o))*step(.001,uK)); a=max(a,.16*step(r,.62)); a=max(a,smoothstep(.055+w,.055,r)); }
 else { // 갈 곳: 네 갈래 꺾쇠가 안으로 모임
  float th=atan(vU.y,vU.x), s=abs(fract(th/6.2831853*4.+.125)-.5)*2.; float q=.80-.10*fract(uT*1.1); a=step(.42,s)*smoothstep(.055+w,.055,abs(r-q))*(.55+.45*(1.-fract(uT*1.1))); a=max(a,.13*step(r,.70)); a=max(a,.5*smoothstep(.02+w,.02,abs(r-.70))); }
 gl_FragColor=vec4(uC,a*uA*smoothstep(1.,.97,r)); 
 #include <colorspace_fragment>
}`;
const BEAM = `varying vec2 vU; varying float vF; uniform vec3 uC; uniform float uA,uT; void main(){ float h=vU.y, a=pow(1.-h,1.7)*.42+.12*smoothstep(.02,.0,abs(h-fract(uT*.6)))*(1.-h); gl_FragColor=vec4(uC,a*uA*vF*vF*1.5);
 #include <colorspace_fragment>
}`;

// 스트라이크 존: 홈플레이트 앞면에 세운 유리판 같은 틀
const ZONE = `varying vec2 vU; uniform vec3 uC; uniform float uA; uniform vec2 uS;
void main(){ vec2 m=vU*uS; float e=min(min(m.x,uS.x-m.x),min(m.y,uS.y-m.y)), w=max(fwidth(m.x),fwidth(m.y)); vec2 g=abs(fract(vU*3.+.5)-.5)*uS/3.; float a=smoothstep(.011+w,.011,e); a=max(a,.30*smoothstep(.003+w,.003,min(g.x,g.y))); a=max(a,.07); gl_FragColor=vec4(uC,a*uA);
 #include <colorspace_fragment>
}`;

// 내 발에서 갈 곳까지 땅에 깔리는 화살표 길: 가는 쪽으로 흘러감
const WAY = `varying vec2 vU; uniform vec3 uC; uniform float uA,uT,uL; void main(){ float m=vU.y*uL, c=abs(vU.x-.5)*2., v=fract((m+c*.42)/1.05-uT*2.1), w=fwidth(m)*1.3+.02; float a=smoothstep(0.,w,v)*smoothstep(.40+w,.40,v)*smoothstep(1.,.90,c); a*=smoothstep(.55,1.5,m)*smoothstep(0.,1.3,uL-m-.7); gl_FragColor=vec4(uC,a*uA);
 #include <colorspace_fragment>
}`;

export class Marks {
  constructor(scene) {
    this.g = new THREE.Group(); scene.add(this.g); this.t = 0; const mk = (frag, geo, o = {}) => { const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { uC: { value: new THREE.Color('#ffb454') }, uA: { value: 0 }, uT: { value: 0 }, uK: { value: 0 }, uM: { value: o.m || 0 } }, vertexShader: 'varying vec2 vU; varying float vF; void main(){ vF=abs(normalize(normalMatrix*normal).z); vU=' + (o.beam ? 'uv' : 'uv*2.-1.') + '; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: frag, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); m.visible = false; m.renderOrder = 5; m.frustumCulled = false; this.g.add(m); m.want = 0; return m; };
    const flat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2); this.land = mk(RING, flat); this.go = mk(RING, flat, { m: 1 }); this.beams = [0, 1, 2, 3].map(() => mk(BEAM, new THREE.CylinderGeometry(0.42, 0.42, 1, 24, 1, true), { beam: true }));
    this.wayM = mk(WAY, new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), { beam: true }); this.wayM.material.uniforms.uL = { value: 1 }; this.dot = mk(RING, flat); this.zoneM = mk(ZONE, new THREE.PlaneGeometry(1, 1), { beam: true }); this.zoneM.material.uniforms.uS = { value: new THREE.Vector2(0.505, 0.62) }; this.zoneM.material.depthTest = false; this.zoneM.renderOrder = 8; this.zoneM.rotation.y = -Math.PI / 4; // 판의 가로가 1루↔3루 쪽
    const wall = (z) => { const m = mk(RING, new THREE.PlaneGeometry(2, 2)); m.rotation.y = -Math.PI / 4; m.material.depthTest = false; m.renderOrder = z; return m; }; this.aimM = wall(10); this.meetM = wall(9); this.mitM = wall(9);
    this.all = [this.land, this.go, this.wayM, this.dot, this.zoneM, this.aimM, this.meetM, this.mitM, ...this.beams];
    // 공이 지나온 길: 뒤로 갈수록 흐린 공 여러 개
    this.tr = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0366, 14, 10), new THREE.ShaderMaterial({ uniforms: { uC: { value: new THREE.Color('#fff') }, uA: { value: 0 } }, vertexShader: 'attribute float aK; varying float vK,vN; void main(){ vK=aK; vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.); vN=abs(normalize(normalMatrix*mat3(instanceMatrix)*normal).z); gl_Position=projectionMatrix*p; }', fragmentShader: 'varying float vK,vN; uniform vec3 uC; uniform float uA; void main(){ gl_FragColor=vec4(uC,uA*vK*(1.15-vN*.75));\n#include <colorspace_fragment>\n}', transparent: true, depthWrite: false, depthTest: false, toneMapped: false }), 40); this.tr.geometry.setAttribute('aK', new THREE.InstancedBufferAttribute(new Float32Array(40), 1)); this.tr.visible = false; this.tr.frustumCulled = false; this.tr.renderOrder = 7; this.g.add(this.tr); this.tr.want = 0;
    this.hit = new THREE.Mesh(new THREE.SphereGeometry(0.0366, 20, 14), new THREE.MeshBasicMaterial({ color: '#fff', depthTest: false, transparent: true, toneMapped: false })); this.hit.renderOrder = 9; this.hit.visible = false; this.g.add(this.hit);
  }
  put(m, x, y, r, color, a = 1) { m.want = a; m.position.set(x, groundH(x, y) + 0.03, -y); m.scale.set(r, 1, r); m.material.uniforms.uC.value.set(color); }
  landing(p, left, color = '#ffffff') { if (!p) { this.land.want = 0; return; } this.put(this.land, p[0], p[1], 1.5, color, 0.95); this.land.material.uniforms.uK.value = Math.min(1, Math.max(0, left / 2.2)); }
  goal(p, r = 0.9, color = '#ffb454') { if (!p) { this.go.want = 0; return; } this.put(this.go, p[0], p[1], r, color, 1); }
  // 발밑에서 갈 곳까지의 길. a·b: 경기장 자리
  way(a, b, k = 0.8, color = '#ffb454') { const m = this.wayM, L = a && b ? Math.hypot(b[0] - a[0], b[1] - a[1]) : 0; if (L < 1.7) { m.want = 0; return; } const x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2; m.want = k; m.position.set(x, Math.max(groundH(x, y), groundH(...a)) + 0.035, -y); m.scale.set(0.62, 1, L); m.rotation.y = Math.atan2(-(b[0] - a[0]), b[1] - a[1]); m.material.uniforms.uL.value = L; m.material.uniforms.uC.value.set(color); }
  beam(i, p, color = '#ffb454', a = 1) { const m = this.beams[i]; if (!p) { m.want = 0; return; } m.want = a; m.position.set(p[0], 1.5, -p[1]); m.scale.set(1, 3, 1); m.material.uniforms.uC.value.set(color); }
  // 땅에 찍힌 자리(낙구점)
  spot(p, r = 0.5, color = '#ffffff') { if (!p) { this.dot.want = 0; return; } this.put(this.dot, p[0], p[1], r, color, 1); this.dot.material.uniforms.uK.value = 0; }
  // 스트라이크 존(홈플레이트 가운데, 공이 온 곳을 재는 자리와 같은 면). z: { bottom, top }, a: 진하기
  // u: 홈플레이트에서 투수 쪽으로 얼마나 앞에 세울지(m)
  zone(z, a = 0.9, color = '#ffffff', u = 0.30, v = 0) { const m = this.zoneM; if (!z) { m.want = 0; return; } const S2 = Math.SQRT1_2, w = 0.4318, h = z.top - z.bottom; m.want = a; m.position.set((u + v) * S2, (z.top + z.bottom) / 2, -(u - v) * S2); m.scale.set(w, h, 1); m.material.uniforms.uS.value.set(w, h); m.material.uniforms.uC.value.set(color); }
  // 존과 나란한 면 위의 고리: 'aim'(내가 겨눈 곳)·'meet'(공이 지날 곳, left: 남은 시간에 맞춰 좁아짐 0~1)·'mit'(미트)
  ring(k, p, r = 0.07, color = '#ff8b2c', a = 1, left = 0) { const m = this[k + 'M']; if (!p) { m.want = 0; return; } const [u, v, h] = p, S2 = Math.SQRT1_2; m.want = a; m.position.set((u + v) * S2, h, -(u - v) * S2); m.scale.set(r / 0.62, r / 0.62, 1); m.material.uniforms.uC.value.set(color); m.material.uniforms.uK.value = left; }
  // 공이 지나온 길. pts: [[x, y, h], …] 앞이 투수 쪽
  trail(pts, color = '#ffffff', last = '#ff8b2c') { if (!pts) { this.tr.want = 0; this.hit.visible = false; return; } const M = new THREE.Matrix4(), k = this.tr.geometry.attributes.aK, n = Math.min(40, pts.length); for (let i = 0; i < n; i++) { const p = pts[pts.length - n + i]; M.makeTranslation(p[0], p[2], -p[1]); this.tr.setMatrixAt(i, M); k.array[i] = 0.12 + 0.55 * (i / n) ** 1.6; } k.needsUpdate = true; this.tr.count = n; this.tr.instanceMatrix.needsUpdate = true; this.tr.material.uniforms.uC.value.set(color); this.tr.want = 1; const e = pts[pts.length - 1]; this.hit.position.set(e[0], e[2], -e[1]); this.hit.material.color.set(last); this.hit.visible = !!last; }
  clear() { for (const m of this.all) m.want = 0; this.trail(null); }
  update(dt) { this.t += dt; { const u = this.tr.material.uniforms.uA; u.value += (this.tr.want - u.value) * (1 - Math.exp(-dt * 12)); this.tr.visible = u.value > 0.01; } for (const m of this.all) { const u = m.material.uniforms; u.uT.value = this.t; u.uA.value += (m.want - u.uA.value) * (1 - Math.exp(-dt * 10)); m.visible = u.uA.value > 0.01; } }
}
