// 아주 잘 맞은 타구의 컷씬: 맞는 순간을 코앞에서 느리게, 타구를 바라보는 타자, 날아가는 공, 담장을 넘는 순간을 차례로 보여 준다.
// 경기의 셈은 그대로 두고 시간의 빠르기와 카메라만 바꾼다. 그래서 언제 건너뛰어도 경기는 이어진다.
import * as THREE from 'three';
import { uv } from '../sim/base.js';
import { clamp } from '../sim/body.js';
import { sampleAt } from '../play/physics.js';
import { perimeterRadius } from '../play/field.js';

const at = (tr, s) => { const q = sampleAt(tr, clamp(s, 0, tr.end.t)); return [q.x, q.y, q.h]; }, mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), ease = (k) => k * k * (3 - 2 * k);
// 떨어지지 않고 담장을 넘는 때(홈런). 아니면 null
const over = (E) => { const X = E.overFence || E.hitPole; return X && !(E.firstLand && E.firstLand.t < X.t) ? X : null; };
// 컷씬을 보여 줄 만한 타구인가: 홈런, 담장까지 가는 타구, 시속 155km가 넘고 외야로 곧게 뻗는 공. 돌려줌: 'hr' | 'gap' | null
export function worth(P, h) {
  const E = P.hitTr?.events; if (!E || P.bunt) return null; if (over(E)) return 'hr'; const L = E.firstLand, w = E.wall, out = L && (L.x < 0 || L.y < 0); if (out || E.outOfPlay && !L) return null;
  const d = L ? Math.hypot(L.x, L.y) : 0; return h.angle >= 8 && h.angle <= 38 && (h.speed >= 45 && d >= 84 || h.speed >= 42 && (d >= 100 || w)) ? 'gap' : null;
}

export class Cutscene {
  // mine: 내가 친 공. 맞은 투수 쪽에서 볼 때는 짧게 보여 줌
  constructor(g, kind, h, { mine = true, brief = false } = {}) {
    const P = this.P = g.play, tr = this.tr = P.hitTr, X = over(tr.events), L = P.batter.b.left ? -1 : 1, b = P.batter.b, tall = g.S.cam.aspect < 1 ? 1.5 : 1; Object.assign(this, { g, kind, h, mine, X, t: 0, i: -1, u: 0 });
    const c = at(tr, 0), v = at(tr, 0.2), vl = Math.hypot(v[0] - c[0], v[1] - c[1]) || 1, dir = [(v[0] - c[0]) / vl, (v[1] - c[1]) / vl], T = X ? X.t : 9, tb = () => P.t - P.hitT; this.c = c; this.dir_ = dir;
    // 맞는 순간: 홈플레이트 앞 낮은 곳에서 방망이와 공을 올려다봄
    const A = { v: 0.045, d: mine ? 0.85 : 0.6, roll: -0.12 * L, cam: (k) => ({ p: mix([...uv(2.5, 1.75 * L), 0.62], [...uv(2.0, 1.25 * L), 0.7], ease(k)), l: mix(c, [...uv(0.15, -0.45 * L), 1.12], 0.42), f: 44 * tall }) };
    // 타자: 방망이를 끝까지 돌리고 타구를 바라봄
    const B = { v: X ? 0.62 : 0.5, d: X ? 1.35 : 0.6, roll: 0.05 * L, cam: (k) => ({ p: mix([...uv(3.5, 0.75 * L), 0.75], [...uv(3.0, 0.2 * L), 0.95], k), l: [b.x, b.y, 1.24], f: 40 * tall, k: 9 }) };
    // 공: 뒤에서 쫓아가며 담장까지
    const near = X ? 0.62 : 0, C = { v: X ? 1.45 : 1, until: () => tb() > T - near, d: X ? 9 : 1.0, cam: () => { const q = at(tr, tb()), r = 3.3 * tall, p = [q[0] - dir[0] * r - dir[1] * 0.35, q[1] - dir[1] * r + dir[0] * 0.35, Math.max(1.2, q[2] + 0.62)]; return { p, l: [p[0] + dir[0] * 10, p[1] + dir[1] * 10, p[2] - 1.9], f: 54, k: 60 }; } };
    C.zoom = 1.7; C.close = 2.6;
    this.S = [A]; if (brief) return; if (mine) this.S.push(B); this.S.push(C);
    // 담장: 담장 위에서 날아오는 공을 마주 보다가, 옆을 스쳐 관중석으로 떨어지는 공을 고개를 돌려 따라감
    if (X) { const D = Math.hypot(X.x, X.y), n = [X.x / D, X.y / D], s = X.x > X.y ? 1 : -1, w = perimeterRadius(X.x, X.y) - 1.5, p = [n[0] * w - n[1] * 4.2 * s, n[1] * w + n[0] * 4.2 * s, Math.max(5, at(tr, T)[2] + 5)]; this.S.push({ v: 0.42, zoom: 1.8, close: 2.6, until: () => tb() > T + 0.62, d: 4, cam: () => { const q = g.S.cast.ballP || at(tr, tb()); const far = Math.hypot(q[0] - p[0], q[1] - p[1]), low = tb() < T ? 0.24 : 0.1; return { p, l: [q[0], q[1], q[2] - far * low], f: 60 * (tall > 1 ? 1.15 : 1), k: 26 }; } }); }
  }
  get shot() { return this.S[this.i]; }
  get pace() { return this.shot.v; }
  start() { const g = this.g, a = g.me; g.dir.orb = null; g.dir.ow = 0; g.net(false); if (a) { a.a.hideHead(false); a.a.fade(1); if (a.fp) a.fp.on = false; } g.hud.film?.({ kmh: Math.round(this.h.speed * 3.6), angle: Math.round(this.h.angle), mine: this.mine, hr: this.kind === 'hr' }); this.next(); burst(g.S.scene, this.c, this); }
  next() { this.i++; this.u = 0; this.g.dir.cut = true; this.g.S.fx.zoom = this.shot?.zoom || 1; this.g.S.close = this.shot?.close || 0; if (this.shot) this.g.hud.filmShot?.(this.i); return !!this.shot; }
  // 한 프레임. 끝났으면 false
  tick(dt) { const s = this.shot, P = this.P; this.t += dt; this.u += dt; this.flash?.(this.t); if (this.g.play !== P || P.phase === 'over' || this.t > 13) return false; if (P.dead === 'home_run' && !this.far) { const c = P.ball.tr?.past?.carry; if (c) { this.far = Math.round(c); this.g.hud.filmFar?.(this.far); } } return this.u >= s.d || s.until?.() ? this.next() : true; }
  camera(dt) { const g = this.g, s = this.shot, cam = g.S.cam, o = s.cam(clamp(this.u / s.d, 0, 1)); g.dir.set(cam, o.p, o.l, o.f, dt, o.k || 12); const w = s.v < 0.1 ? Math.exp(-this.u * 7) * 0.02 : 0; cam.rotateZ((s.roll || 0) + Math.sin(this.t * 90) * w); g.thin(true); }
  end() { this.flash?.(9); const g = this.g; g.S.fx.zoom = 1; g.S.close = 0; g.hud.film?.(null); g.thin(false); if (g.me) g.net(true); g.full = null; g.over_.reset('all'); g.eye.fresh = true; }
}

// 맞은 자리에서 터지는 빛: 퍼지는 고리와 빛살. 한 장만 만들어 두고 다시 씀
let M = null;
function burst(scene, p, cs) {
  M ||= new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { t: { value: 0 } }, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, toneMapped: false, vertexShader: 'varying vec2 u; void main(){ u=position.xy; vec4 v=modelViewMatrix*vec4(0.,0.,0.,1.); v.xy+=u*.95; gl_Position=projectionMatrix*v; }',
    fragmentShader: `varying vec2 u; uniform float t; void main(){ float r=length(u), a=atan(u.y,u.x), k=1.-pow(1.-t,3.); float ring=smoothstep(.10,0.,abs(r-k*.85))*(1.-t)*.55; float ray=pow(abs(sin(a*5.+1.3)*sin(a*3.+.4)*cos(a*8.)),2.2)*smoothstep(.15+k*.85,.05,r)*smoothstep(k*.55-.1,k*.55+.12,r)*(1.-t)*2.4; float core=smoothstep(.26,0.,r)*pow(1.-t,3.); float s=ring+ray+core; gl_FragColor=vec4(vec3(1.,.9,.72)*s,s); }` }));
  M.renderOrder = 9; M.frustumCulled = false; M.position.set(p[0], p[2], -p[1]); M.visible = true; scene.add(M); cs.flash = (t) => { const k = t / 0.5; M.visible = k < 1; M.material.uniforms.t.value = Math.min(1, k); };
}
