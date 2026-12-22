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

export class Marks {
  constructor(scene) {
    this.g = new THREE.Group(); scene.add(this.g); this.t = 0; const mk = (frag, geo, o = {}) => { const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { uC: { value: new THREE.Color('#ffb454') }, uA: { value: 0 }, uT: { value: 0 }, uK: { value: 0 }, uM: { value: o.m || 0 } }, vertexShader: 'varying vec2 vU; varying float vF; void main(){ vF=abs(normalize(normalMatrix*normal).z); vU=' + (o.beam ? 'uv' : 'uv*2.-1.') + '; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: frag, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); m.visible = false; m.renderOrder = 5; m.frustumCulled = false; this.g.add(m); m.want = 0; return m; };
    const flat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2); this.land = mk(RING, flat); this.go = mk(RING, flat, { m: 1 }); this.beams = [0, 1, 2, 3].map(() => mk(BEAM, new THREE.CylinderGeometry(0.42, 0.42, 1, 24, 1, true), { beam: true }));
  }
  put(m, x, y, r, color, a = 1) { m.want = a; m.position.set(x, groundH(x, y) + 0.03, -y); m.scale.set(r, 1, r); m.material.uniforms.uC.value.set(color); }
  landing(p, left, color = '#ffffff') { if (!p) { this.land.want = 0; return; } this.put(this.land, p[0], p[1], 1.5, color, 0.95); this.land.material.uniforms.uK.value = Math.min(1, Math.max(0, left / 2.2)); }
  goal(p, r = 0.9, color = '#ffb454') { if (!p) { this.go.want = 0; return; } this.put(this.go, p[0], p[1], r, color, 1); }
  beam(i, p, color = '#ffb454', a = 1) { const m = this.beams[i]; if (!p) { m.want = 0; return; } m.want = a; m.position.set(p[0], 1.5, -p[1]); m.scale.set(1, 3, 1); m.material.uniforms.uC.value.set(color); }
  clear() { for (const m of [this.land, this.go, ...this.beams]) m.want = 0; }
  update(dt) { this.t += dt; for (const m of [this.land, this.go, ...this.beams]) { const u = m.material.uniforms; u.uT.value = this.t; u.uA.value += (m.want - u.uA.value) * (1 - Math.exp(-dt * 10)); m.visible = u.uA.value > 0.01; } }
}
