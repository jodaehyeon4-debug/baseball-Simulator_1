// 소품: 베이스·홈플레이트·투수판·공·떨어지는 지점 표시. 좌표는 경기장(x = 1루 쪽, y = 3루 쪽).
import * as THREE from 'three';
import { BASE, RUBBER_FRONT } from '../play/field.js';
import { loadTex, noiseTex } from './park.js';
import { picture } from './pic.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), S2 = Math.SQRT1_2;
export const BAG = 0.4572;          // 베이스 한 변(2024년 KBO 확대 베이스 18인치)
export const BALL_R = 0.0366;
// 베이스 가운데 자리: 1·3루는 페어 지역 안쪽 모서리에 맞추고 2루는 네모의 꼭짓점이 가운데
export const BAGS = { '1B': [BASE - BAG / 2, BAG / 2], '2B': [BASE, BASE], '3B': [BAG / 2, BASE - BAG / 2] };

// 모서리가 둥글고 위가 살짝 부푼 네모 상자
function pillow(w, h, r, dome, n = 14) {
  const g = new THREE.BufferGeometry(), P = [], I = [], m = n + 1, hw = w / 2;
  const ease = (t) => { const a = Math.abs(t); return Math.sign(t) * (1 - Math.pow(1 - a, 1.7)); };
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const u = ease((i / n) * 2 - 1), v = ease((j / n) * 2 - 1); let x = u * hw, z = v * hw; const cx = Math.max(Math.abs(x) - (hw - r), 0), cz = Math.max(Math.abs(z) - (hw - r), 0), q = Math.hypot(cx, cz); if (q > r) { const k = r / q; x = Math.sign(x) * (hw - r + cx * k); z = Math.sign(z) * (hw - r + cz * k); }
    const e = Math.min(r, Math.max(0, Math.min(r, Math.max(cx, cz, q))));
    const y = h - (r * 0.55 - Math.sqrt(Math.max(0, r * r - e * e)) * 0.55) + dome * (1 - u * u) * (1 - v * v); P.push(x, y, z); }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * m + i; I.push(a, a + m, a + 1, a + 1, a + m, a + m + 1); }
  // 옆면
  const ring = []; for (let i = 0; i < n; i++) ring.push(i); for (let j = 0; j < n; j++) ring.push(j * m + n); for (let i = n; i > 0; i--) ring.push(n * m + i); for (let j = n; j > 0; j--) ring.push(j * m);
  const s0 = P.length / 3; for (const k of ring) P.push(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]); for (const k of ring) P.push(P[k * 3] * 1.004, -0.01, P[k * 3 + 2] * 1.004); const R = ring.length; for (let i = 0; i < R; i++) { const a = s0 + i, b = s0 + ((i + 1) % R); I.push(a, b, a + R, b, b + R, a + R); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}

function plateGeo() { // 앞(투수 쪽)이 넓은 오각형, 가장자리는 비스듬히 깎임
  const w = 0.2159, s = 0.2159, b = 0.012, h = 0.012; // 뾰족한 끝이 (0,0), 투수 쪽이 +t
  const O = [[0, 0], [w, w], [w, w + s], [-w, w + s], [-w, w]], I = [[0, b * 1.4], [w - b, w + b * 0.4], [w - b, w + s - b], [-w + b, w + s - b], [-w + b, w + b * 0.4]], P = [], N = [], C = [], Q = [];
  const tri = (a, b_, c, col) => { const u = V(...b_).sub(V(...a)), v = V(...c).sub(V(...a)), n = u.cross(v).normalize(); if (n.y < 0) { [b_, c] = [c, b_]; n.negate(); } for (const p of [a, b_, c]) { P.push(...p); N.push(n.x, n.y, n.z); C.push(...col); } };
  const at = ([l, t], y) => [l * S2 + t * S2, y, -(-l * S2 + t * S2)]; // l: 1루 쪽, t: 투수 쪽 → three
  for (let k = 1; k < 4; k++) tri(at(I[0], h), at(I[k], h), at(I[k + 1], h), [0.86, 0.86, 0.84]);
  for (let k = 0; k < 5; k++) { const n = (k + 1) % 5; tri(at(O[k], 0.001), at(O[n], 0.001), at(I[n], h), [0.03, 0.03, 0.035]); tri(at(O[k], 0.001), at(I[n], h), at(I[k], h), [0.03, 0.03, 0.035]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); return g;
}

// 흰 고무·천: 흙이 묻은 자국을 셰이더로
function white(dirt = 0.5, o = {}) {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.72, vertexColors: !!o.vc });
  m.onBeforeCompile = (s) => {
    s.uniforms.tNoise = { value: noiseTex() }; s.uniforms.uDirt = { value: dirt };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO,vNo;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vO=position; vNo=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO,vNo; uniform sampler2D tNoise; uniform float uDirt;').replace('#include <color_fragment>', `#include <color_fragment>
      vec2 q=abs(vNo.y)>.5?vO.xz:vec2(vO.x-vO.z,vO.y*1.6+.7); float a=texture2D(tNoise,q*.05+.31).r, b=texture2D(tNoise,q*.17+.1).g, c=texture2D(tNoise,q*.9).b, e=texture2D(tNoise,vec2(q.x*.25+q.y*.1,q.y*1.4)).a; float k=smoothstep(.95-.55*uDirt,1.25-.35*uDirt,a*.5+b*.35+c*.18+e*.22+.10*(1.-abs(vNo.y)));
      float low=1.-smoothstep(.0,.05,vO.y); k=max(k,low*uDirt*.55); diffuseColor.rgb*=mix(vec3(${o.vc ? '1.' : '.84,.835,.81'}),vec3(.46,.27,.17),k*.85); `);
  };
  m.customProgramCacheKey = () => 'white' + (o.vc ? 1 : 0); return m;
}

export class Props {
  static async load({ base = 'assets/pro/', park }) {
    const P = new Props(); P.group = new THREE.Group(); P.park = park; const gH = park.turf.groundH;
    const bag = pillow(BAG, 0.085, 0.028, 0.012), mat = white(0.45);
    P.bags = {}; for (const [k, [x, y]] of Object.entries(BAGS)) { const m = new THREE.Mesh(bag, mat); m.position.set(x, 0, -y); m.castShadow = m.receiveShadow = true; P.bags[k] = m; P.group.add(m); }
    P.plate = new THREE.Mesh(plateGeo(), white(0.5, { vc: true })); P.plate.receiveShadow = true; P.plate.position.y = 0.002; P.group.add(P.plate);
    const rb = new THREE.Mesh(new THREE.BoxGeometry(0.6096, 0.03, 0.1524), white(0.55)), c = (RUBBER_FRONT + 0.0762) * S2; rb.position.set(c, gH(c, c) - 0.004, -c); rb.rotation.y = -Math.PI / 4; rb.receiveShadow = rb.castShadow = true; P.rubber = rb; P.group.add(rb);
    const [bc, bn] = await Promise.all([loadTex(base + 'ball_c.webp', { repeatX: true, aniso: 4 }), picture(base + 'ball_n.webp', { repeat: true, aniso: 4 })]);
    P.ballGeo = new THREE.SphereGeometry(BALL_R, 40, 28); P.ballMat = new THREE.MeshStandardMaterial({ map: bc, normalMap: bn, roughness: 0.58, envMapIntensity: 1 }); P.ballMat.normalScale.set(1, 1);
    P.ball = P.newBall(); P.group.add(P.ball); return P;
  }
  newBall() { const m = new THREE.Mesh(this.ballGeo, this.ballMat); m.castShadow = true; m.receiveShadow = false; return m; }
}
