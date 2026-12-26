// 관중: 의자마다 한 명씩 앉힘. 한 사람은 늘 카메라를 보는 그림 한 장이고, 자세와 흔들림은 그래픽 카드가 정하므로 만 명이 넘어도 가볍다.
// 응원하는 마음(uFan)은 구단마다 따로: x 일어선 사람의 비율, y 박자(한 박에 1), z 박수 치는 사람의 비율, w 머리를 감싼 사람의 비율
import * as THREE from 'three';

const LOOKS = 8, POSES = 6, CW = 120, CH = 240, W_M = 1.2, H_M = 2.4, PX = CH / H_M;
const SEAT = 13.2 / 28 / 14.4, HALF = SEAT / 2;                                      // 의자 띠의 무늬 한 바퀴(14.4 m)에 의자 스물여덟 개
const hash = (n) => { let t = (n + 0x6d2b79f5) | 0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// ── 사람 그림 ──
const SKIN = ['#e8b997', '#d9a27c', '#f0c6a6', '#cf9468'], HAIR = ['#17130f', '#2a1d14', '#0f0f12', '#3a2618'];
const LOOK = [ // hair: 짧은 0, 긴 1, 모자 2, 묶은 3. size: 키
  { hair: 2, size: 1, girl: 0 }, { hair: 0, size: 1.03, girl: 0 }, { hair: 1, size: 0.95, girl: 1 }, { hair: 3, size: 0.93, girl: 1 }, { hair: 2, size: 0.8, girl: 0, kid: 1 }, { hair: 0, size: 0.98, girl: 0, glasses: 1 }, { hair: 1, size: 0.97, girl: 1, cap: 1 }, { hair: 2, size: 1.05, girl: 0 },
];
// 자세마다 어깨에서 손까지: [팔꿈치, 손] (m, 어깨에서 잰 것. x는 바깥쪽)
const POSE = [
  { sit: 1, arm: [[0.05, 0.25], [-0.07, 0.38]] }, { sit: 1, arm: [[0.06, 0.22], [-0.13, 0.13]] }, { arm: [[0.17, -0.20], [0.15, -0.50]], up: 1 }, { arm: [[0.16, -0.20], [0.10, -0.50]], arm2: [[0.09, 0.24], [0.02, 0.06]], up: 1 }, { arm: [[0.07, 0.21], [-0.12, 0.05]] }, { sit: 1, low: 0.05, arm: [[0.17, 0.03], [-0.03, -0.17]] },
];
function person(g, m, L, i, p) {
  const P = POSE[p], k = L.size * PX, X = CW / 2, skin = SKIN[i % 4], hair = HAIR[(i * 3 + 1) % 4], hip = P.sit ? 0.50 : 0.92, sh = (P.sit ? 0.98 : 1.40) - (P.low || 0), head = sh + 0.225, y = (h) => CH - h * k, wide = L.girl ? 0.165 : L.kid ? 0.16 : 0.195;
  const line = (c, w, pts, on = g) => { on.strokeStyle = c; on.lineWidth = w * k; on.lineCap = on.lineJoin = 'round'; on.beginPath(); pts.forEach(([a, b], j) => (j ? on.lineTo(X + a * k, y(b)) : on.moveTo(X + a * k, y(b)))); on.stroke(); }, both = (c, w, pts) => { line(c, w, pts); if (m) line('#fff', w, pts, m); };
  const hide = (w, pts) => m && line('#000', w, pts, m);                              // 옷 위로 지나가는 맨살은 옷 색을 받지 않음
  const pants = ['#2b3342', '#3b3f46', '#4a5c7a', '#1f2126', '#6d6656', '#30415e', '#22262e', '#454b57'][i];
  if (P.sit) { for (const s of [-1, 1]) { line(pants, 0.15, [[0.08 * s, hip], [0.115 * s, hip - 0.04]]); line(pants, 0.115, [[0.115 * s, hip - 0.05], [0.12 * s, 0.10]]); line('#e9e9e6', 0.08, [[0.12 * s, 0.045], [0.13 * s, 0.04]]); } }
  else for (const s of [-1, 1]) { line(pants, 0.145, [[0.075 * s, hip], [0.095 * s, 0.50]]); line(pants, 0.115, [[0.095 * s, 0.50], [0.11 * s, 0.10]]); line('#e9e9e6', 0.08, [[0.115 * s, 0.045], [0.13 * s, 0.04]]); }
  // 뒤로 늘어진 머리카락
  if (L.hair === 1) line(hair, 0.215, [[0, head + 0.01], [0, sh - 0.05]]); if (L.hair === 3) line(hair, 0.09, [[0.10, head + 0.06], [0.16, head - 0.06], [0.15, sh]]);
  // 몸통: 어깨가 넓고 허리가 좁은 셔츠
  const body = (on, c) => { on.fillStyle = c; on.beginPath(); on.moveTo(X - (wide + 0.02) * k, y(sh - 0.03)); on.quadraticCurveTo(X - wide * 0.75 * k, y(sh + 0.05), X - 0.05 * k, y(sh + 0.06)); on.lineTo(X + 0.05 * k, y(sh + 0.06)); on.quadraticCurveTo(X + wide * 0.75 * k, y(sh + 0.05), X + (wide + 0.02) * k, y(sh - 0.03)); on.lineTo(X + (wide - 0.015) * k, y(hip - 0.03)); on.quadraticCurveTo(X, y(hip - 0.07), X - (wide - 0.015) * k, y(hip - 0.03)); on.closePath(); on.fill(); };
  const gr = g.createLinearGradient(X - wide * k, 0, X + wide * k, 0); gr.addColorStop(0, '#8e8e8e'); gr.addColorStop(0.28, '#e2e2e2'); gr.addColorStop(0.6, '#f4f4f4'); gr.addColorStop(1, '#9a9a9a'); body(g, gr); if (m) body(m, '#fff');
  // 단추줄과 가슴 글씨 자리, 허리의 주름
  if (i % 2 === 0) { line('rgba(0,0,0,.22)', 0.012, [[0, sh + 0.02], [0, hip]]); line('rgba(255,255,255,.95)', 0.032, [[-0.10, sh - 0.14], [0.10, sh - 0.12]]); hide(0.032, [[-0.10, sh - 0.14], [0.10, sh - 0.12]]); } line('rgba(0,0,0,.16)', 0.03, [[-wide * 0.5, hip + 0.06], [wide * 0.2, hip + 0.03]]);
  // 목과 얼굴
  line(skin, 0.085, [[0, sh + 0.02], [0, head - 0.05]]); hide(0.085, [[0, sh + 0.03], [0, head]]); line('rgba(60,25,10,.25)', 0.07, [[0, sh + 0.075], [0, sh + 0.08]]);
  const oval = (c, x, h, a, b) => { g.fillStyle = c; g.beginPath(); g.ellipse(X + x * k, y(h), a * k, b * k, 0, 0, 7); g.fill(); }; const fg = g.createLinearGradient(X - 0.1 * k, 0, X + 0.1 * k, 0); fg.addColorStop(0, '#b98362'); fg.addColorStop(0.35, skin); fg.addColorStop(1, skin); if (!P.up || L.hair !== 1) oval(hair, 0, head + 0.012, 0.102, 0.128); oval(fg, 0, head - 0.012, 0.084, 0.108);
  for (const s of [-1, 1]) { oval('rgba(30,18,12,.8)', 0.034 * s, head + 0.006, 0.012, 0.009); } if (P.up) oval('#5a1f1c', 0, head - 0.062, 0.026, 0.022); else line('rgba(120,50,40,.7)', 0.01, [[-0.02, head - 0.062], [0.02, head - 0.062]]);
  if (L.glasses) for (const s of [-1, 1]) { g.strokeStyle = '#1a1a1d'; g.lineWidth = 0.012 * k; g.beginPath(); g.arc(X + 0.035 * s * k, y(head + 0.005), 0.027 * k, 0, 7); g.stroke(); }
  if (L.hair === 2 || L.cap) { const cap = (on, c) => { on.fillStyle = c; on.beginPath(); on.ellipse(X, y(head + 0.045), 0.106 * k, 0.092 * k, 0, Math.PI, 0); on.closePath(); on.fill(); on.beginPath(); on.ellipse(X, y(head + 0.045), 0.112 * k, 0.026 * k, 0, 0, 7); on.fill(); }; cap(g, '#c4c4c4'); if (m) cap(m, '#fff'); line('rgba(0,0,0,.35)', 0.012, [[-0.09, head + 0.028], [0.09, head + 0.028]]); }
  else { g.fillStyle = hair; g.beginPath(); g.ellipse(X, y(head + 0.045), 0.102 * k, 0.092 * k, 0, Math.PI, 0); g.quadraticCurveTo(X + 0.05 * k, y(head + 0.075), X, y(head + 0.05)); g.quadraticCurveTo(X - 0.06 * k, y(head + 0.07), X - 0.102 * k, y(head + 0.045)); g.fill(); }
  // 팔: 소매는 옷 색, 아래는 맨살. 손에는 응원 막대
  for (const s of [-1, 1]) {
    const A = s > 0 && P.arm2 ? P.arm2 : P.arm, S = [(wide - 0.005) * s, sh - 0.025], E = [S[0] + A[0][0] * s, sh - A[0][1]], H = [S[0] + A[1][0] * s, sh - A[1][1]]; const mid = [S[0] + (E[0] - S[0]) * 0.72, S[1] + (E[1] - S[1]) * 0.72];
    if (i % 3 !== 1 && (P.up || p === 4 || p === 1)) { const up = P.up && !(s > 0 && P.arm2), T = up ? [H[0] + 0.05 * s, H[1] + 0.42] : [H[0] + 0.10 * s, H[1] + 0.34]; both('#dcdcdc', 0.075, [[H[0], H[1] - 0.04], T]); line('rgba(255,255,255,.7)', 0.018, [[H[0] - 0.015, H[1]], [T[0] - 0.015, T[1]]]); }
    line(skin, 0.068, [E, H]); hide(0.068, [E, H]); both(s > 0 ? '#b5b5b5' : '#d2d2d2', 0.105, [S, mid]); line(skin, 0.072, [mid, E]); hide(0.072, [mid, E]); oval(skin, H[0], H[1], 0.042, 0.045); if (m) { m.fillStyle = '#000'; m.beginPath(); m.ellipse(X + H[0] * k, y(H[1]), 0.042 * k, 0.045 * k, 0, 0, 7); m.fill(); }
  }
}
// 왼쪽 반은 그림, 오른쪽 반은 옷 색을 입힐 자리
export function fanSheet(k = 1) {
  const W = LOOKS * CW * k, H = POSES * CH * k, c = document.createElement('canvas'), g = c.getContext('2d'); c.width = W * 2; c.height = H; const mc = document.createElement('canvas'), m = mc.getContext('2d'); mc.width = W; mc.height = H;
  for (const x of [g, m]) x.scale(k, k); for (let p = 0; p < POSES; p++) for (let i = 0; i < LOOKS; i++) for (const x of [0]) { for (const q of [g, m]) { q.save(); q.beginPath(); q.rect(i * CW, p * CH, CW, CH); q.clip(); q.translate(i * CW + x, p * CH); } person(g, m, LOOK[i], i, p); g.restore(); m.restore(); }
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#000'; g.fillRect(W, 0, W, H); g.drawImage(mc, W, 0); return c;
}

const VERT = (LIGHT) => `
attribute vec3 aAt; attribute vec4 aRnd, aLit; attribute vec3 aWho; varying vec2 vUv; varying vec3 vL, vTint; varying float vD, vB; uniform float uSoft; uniform vec4 uFan[2]; uniform vec3 uTeam[4]; uniform float uT;
#include <common>
${LIGHT}
void main(){
  vec4 M = aWho.x < .5 ? uFan[0] : uFan[1]; float beat = M.y + aRnd.y * .16, on = step(fract(beat), .5), up = step(aRnd.x, M.x), sad = step(aRnd.w, M.w), clap = step(aRnd.z, M.z);
  float f = sad > .5 ? 5. : up > .5 ? (on > .5 ? (aRnd.z < .55 ? 2. : 3.) : 4.) : clap * on;
  vec3 d = cameraPosition - aAt; vec2 q = f < 1.5 || f > 4.5 ? vec2(.76, .61) : f > 3.5 ? vec2(.76, .83) : vec2(1.), P = position.xy * q; float ux = .5 + P.x, uy = P.y;  // 앉은 사람은 그림의 빈 데를 빼고 작게 그림
  vec2 r = normalize(vec2(d.z, -d.x) + 1e-5); float flip = aWho.z;
  float sway = sin(uT * (.5 + aRnd.y) + aRnd.x * 40.) * .02 + up * sin(beat * 3.1416) * .05, hop = up * abs(sin(beat * 3.1416)) * .10;
  vec3 p = aAt; p.xz += r * (P.x * ${W_M.toFixed(2)} + sway * P.y); p.y += P.y * ${H_M.toFixed(2)} + hop - .02;
  p.xz += normalize(d.xz) * .12; vUv = vec2(((flip > 0. ? ux : 1. - ux) * .96 + .02 + aWho.y) / ${LOOKS}. * .5, 1. - (f + 1. - uy * .985 - .005) / ${POSES}.);
  float t = aRnd.w * 7. + aRnd.y; t = fract(t); vTint = t < .62 ? uTeam[int(aWho.x) * 2] : t < .78 ? uTeam[int(aWho.x) * 2 + 1] : t < .86 ? vec3(.86, .87, .88) : t < .92 ? vec3(.05, .06, .09) : t < .96 ? vec3(.42, .52, .62) : vec3(.72, .52, .16);
  vTint = mix(vTint, vec3(dot(vTint, vec3(.3, .6, .1))), .10 + aRnd.x * .16) * (.72 + aRnd.y * .30); vL = baked(normalize(vec3(d.x, length(d.xz) * .9, d.z)), aLit) * 1.08; vec4 mv = modelViewMatrix * vec4(p, 1.); vD = -mv.z; vB = uSoft * smoothstep(12., 24., vD); gl_Position = projectionMatrix * mv; }`;
const FRAG = (LIGHT) => `
varying vec2 vUv; varying vec3 vL, vTint; varying float vD, vB; uniform sampler2D tMap;
#include <common>
${LIGHT}
void main(){ vec4 t = texture2D(tMap, vUv, vB); t.rgb /= max(t.a, .2) * step(.001, vB) + step(vB, .001); float a = clamp((t.a - .5) / max(fwidth(t.a), .0001) + .5, 0., 1.); if (a < .08) discard; float m = smoothstep(.05, .45, texture2D(tMap, vUv + vec2(.5, 0.)).r);
  gl_FragColor = vec4(haze(mix(t.rgb, t.rgb * vTint, m) * vL * (1. - .34 * vB), vD), a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

export class Fans {
  // seat: 의자 메시(위치, 무늬 좌표, 구운 빛), u: 야구장의 빛, LIGHT: 빛을 셈하는 셰이더 조각
  constructor(seat, u, LIGHT, { quality = 2 } = {}) {
    const g = seat.geometry, P = g.attributes.position.array, T = g.attributes.uv.array, L = g.attributes.aLit.array, I = g.index.array, S = []; let n = 0;
    for (let i = 0; i < I.length; i += 3) {
      const V = [I[i], I[i + 1], I[i + 2]], low = V.filter((v) => T[v * 2 + 1] < 0.5); if (low.length !== 2) continue; const top = V.find((v) => T[v * 2 + 1] >= 0.5); let [a, b] = low; if (T[a * 2] > T[b * 2]) [a, b] = [b, a]; const u0 = T[a * 2], u1 = T[b * 2]; if (u1 - u0 < 1e-5) continue;
      for (let c = Math.floor(u0); c <= Math.floor(u1); c++) for (let j = 0; j < 28; j++) {
        const at = c + HALF + SEAT * j; if (at < u0 || at >= u1) continue; const k = (at - u0) / (u1 - u0), q = (o) => P[a * 3 + o] + (P[b * 3 + o] - P[a * 3 + o]) * k, x = q(0), y = q(1), z = q(2), id = ++n, az = Math.atan2(-z, x) * 57.3, out = Math.hypot(x, z) > 95 && az > 2 && az < 88, up = y > 11;
        // 일행끼리 모여 앉음: 몇 자리씩 묶어서 채우고 비움
        const near = hash(Math.floor(id / 4) * 31 + 5) * 0.6 + hash(id * 17 + 3) * 0.4; if (near > (out ? 0.60 : up ? 0.57 : 0.69)) continue;
        const home = out ? az < 48 : az < 40 || az < -90, team = hash(id * 7 + 1) < 0.08 ? home : !home;      // 1루 쪽과 오른쪽 외야는 우리 팀, 3루 쪽은 상대 팀
        S.push([x, y, z, +team, [0, 1, 2, 3].map((o) => (L[a * 4 + o] + L[top * 4 + o]) / 2), id]);
      }
    }
    // 뒤섞어 두면 앞에서부터 몇 명만 그려도 고르게 빔
    S.sort((a, b) => hash(a[5] * 13 + 7) - hash(b[5] * 13 + 7)); const N = (this.n = S.length), at = new Float32Array(N * 3), rnd = new Uint8Array(N * 4), lit = new Uint8Array(N * 4), who = new Float32Array(N * 3);
    S.forEach((s, i) => { at.set(s.slice(0, 3), i * 3); lit.set(s[4], i * 4); for (let o = 0; o < 4; o++) rnd[i * 4 + o] = hash(s[5] * 101 + o * 977) * 255; who[i * 3] = s[3]; who[i * 3 + 1] = Math.floor(hash(s[5] * 53 + 11) * LOOKS); who[i * 3 + 2] = hash(s[5] * 71) < 0.5 ? 1 : -1; });
    const q = new THREE.InstancedBufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); q.setIndex([0, 1, 2, 0, 2, 3]); const A = (k, a, o, norm) => q.setAttribute(k, new THREE.InstancedBufferAttribute(a, o, norm)); A('aAt', at, 3); A('aRnd', rnd, 4, true); A('aLit', lit, 4, true); A('aWho', who, 3); q.instanceCount = N;
    const tex = new THREE.CanvasTexture(fanSheet(quality > 1 ? 1 : 0.6)); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 2; this.fan = [new THREE.Vector4(), new THREE.Vector4()]; this.team = [0, 1, 2, 3].map(() => new THREE.Color('#fff'));
    const mat = new THREE.ShaderMaterial({ vertexShader: VERT(LIGHT), fragmentShader: FRAG(LIGHT), uniforms: { ...u, tMap: { value: tex }, uFan: { value: this.fan }, uTeam: { value: this.team } }, side: THREE.DoubleSide }); mat.alphaToCoverage = true;
    this.mesh = new THREE.Mesh(q, mat); this.mesh.name = 'fans'; this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mode = [this.calm(), this.calm()]; this.share = 1; this.colors('#c8102e', '#1f5fbf');
  }
  calm() { return { up: 0.02, clap: 0.06, sad: 0, rate: 1.3 }; }
  // 두 구단의 색
  colors(home, away) { const c = new THREE.Color(), H = [home, away]; for (let i = 0; i < 2; i++) { this.team[i * 2].set(H[i]); c.set(H[i]).lerp(new THREE.Color('#ffffff'), 0.82); this.team[i * 2 + 1].copy(c); } }
  show(v) { this.mesh.visible = v; }
  lite(v) { this.share = v ? 0.55 : 1; this.mesh.geometry.instanceCount = Math.round(this.n * this.share); }
  // t: 0 우리 팀 관중, 1 상대 팀 관중. o: up 일어선 비율, clap 박수, sad 탄식, rate 한 초에 몇 박, for 몇 초 동안(뒤에는 잠잠해짐)
  set(t, o) { this.mode[t] = { ...this.calm(), ...o, left: o.for ?? Infinity }; }
  // beat: 응원가의 박자에 맞출 때의 지금 박(없으면 저마다의 빠르기)
  update(dt) {
    for (let t = 0; t < 2; t++) { const m = this.mode[t], f = this.fan[t], e = (v, k) => 1 - Math.exp(-dt * k); if ((m.left -= dt) <= 0) this.mode[t] = m.next || this.calm(); f.x += (m.up - f.x) * e(0, m.up > f.x ? 5 : 1.6); f.z += (m.clap - f.z) * e(0, 4); f.w += (m.sad - f.w) * e(0, m.sad > f.w ? 7 : 2); const b = m.beat?.(); if (b !== undefined && b !== null) f.y = b % 4096; else f.y = (f.y + dt * m.rate) % 4096; }
  }
}
