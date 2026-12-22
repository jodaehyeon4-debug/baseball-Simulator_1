// 땅: 잔디 결·흙·마운드·분필 선·워닝트랙을 한 장의 그물과 셰이더로 그린다. 치수는 play/field.js.
import * as THREE from 'three';
import { picture } from './pic.js';
import { groundH } from '../sim/ground.js';
import { BASE, RUBBER_FRONT, MOUND_CENTER, MOUND_R, GRASS_ARC, HOME_CIRCLE, CUTOUT, PATH_HALF } from '../play/field.js';

const S2 = Math.SQRT1_2, MX = MOUND_CENTER * S2, FX = RUBBER_FRONT * S2;
export { groundH };

const HEAD = `
uniform sampler2D tGrass,tDirt,tGrass2,tDirt2,tDet,tShade,tEdge,tNoise; uniform vec3 uSel,uFog; uniform float uFogD,uWet; varying vec3 vW,vWN; varying float vVD;
float gSun, gAO, gDusk; uniform vec3 uSun,uSunC; vec3 gN;
float dArea(vec2 p){
  float arc=max(length(p-${FX.toFixed(4)})-${GRASS_ARC.toFixed(2)},max(-${PATH_HALF}-p.x,-${PATH_HALF}-p.y));
  const float lo=${PATH_HALF}, hi=${(BASE - PATH_HALF).toFixed(3)}, c=hi-4.; float g=max(max(lo-p.x,lo-p.y),max(p.x-hi,p.y-hi)); if(p.x>c&&p.y>c) g=length(p-c)-4.;
  float d=max(arc,-g); d=min(d,max(abs(p.y)-${PATH_HALF},max(-p.x,p.x-${BASE}))); d=min(d,max(abs(p.x)-${PATH_HALF},max(-p.y,p.y-${BASE})));
  d=min(d,length(p-.16)-${HOME_CIRCLE}); d=min(d,min(length(p-vec2(${BASE},0.)),min(length(p-vec2(0.,${BASE})),length(p-vec2(${BASE})))) - ${CUTOUT});
  return min(d,length(p-${MX.toFixed(4)})-${MOUND_R}); }
float band(float d,float h,float px){ return clamp((h+.5*px-abs(d))/px,0.,1.)*min(1.,2.*h/px); }
float boxl(vec2 q,vec2 h,float w,vec2 px){ vec2 a=abs(q); float x=band(a.x-h.x,w,px.x)*step(a.y,h.y+w), y=band(a.y-h.y,w,px.y)*step(a.x,h.x+w); return max(x,y); }
`;

// 화면에서 가장 넓은 것이 땅이라, 칸마다 꼭 필요한 것만 셈하도록 셰이더를 다섯 벌로 나눠 만든다(눈에 보이는 그림은 같음).
// GRASS 풀, SOIL 흙과 그 경계, EDGE 담장까지의 거리(워닝트랙과 담장 밖), LINE 분필 선과 파인 자리와 둥근 매트
const KINDS = [['GRASS'], ['SOIL'], ['GRASS', 'SOIL'], ['GRASS', 'SOIL', 'EDGE'], ['GRASS', 'SOIL', 'EDGE', 'LINE']], [G, S, GS, GSE, ALL] = [0, 1, 2, 3, 4];

const MAP = `
  vec2 p=vec2(vW.x,-vW.z), fw=max(fwidth(p),vec2(1e-4)); float px=max(fw.x,fw.y), near=1.-smoothstep(9.,26.,vVD);
  vec4 n1=texture2D(tNoise,p/128.), n2=texture2D(tNoise,p/16.), n3=texture2D(tNoise,p.yx/41.);
  float big=(n1.r+n3.g)*.5-.5, mid=n2.g-.5, dirt=0., dd=9.; vec3 alb; const vec2 A=vec2(.70711), Bv=vec2(-.70711,.70711);
#ifdef EDGE
  float edge=texture2D(tEdge,(p+60.)/260.).r*16., trk=edge-(3.0+1.6*smoothstep(-2.,2.,min(p.x,p.y)))+(n3.a-.5)*.16+(n2.b-.5)*.08*near;
#else
  const float trk=99.;
#endif
#ifdef SOIL
  #ifdef GRASS
  // 흙과 잔디의 경계: 풀잎처럼 들쭉날쭉
  vec4 n4=texture2D(tNoise,p.yx/3.9); float d=dArea(p); d+=((n2.r-.5)*.10+(n4.r-.5)*.07+(n4.g-.5)*.03)*near+(n3.b-.5)*.10;
  dd=min(d,trk); float aw=max(px*.75,.02); dirt=1.-smoothstep(-aw,aw,dd);
  #else
  dirt=1.;
  #endif
#endif
#ifdef GRASS
  // ── 잔디: 깎은 결이 보는 방향에 따라 밝고 어둡게 ──
  vec2 vdir=normalize(p-vec2(cameraPosition.x,-cameraPosition.z)+1e-4); float inf=step(max(p.x,p.y),${(BASE).toFixed(2)})*step(0.,min(p.x,p.y));
  float w1=inf>.5?2.35:5.6; float qa=dot(p,inf>.5?vec2(1.,0.):Bv)/w1, qb=dot(p,inf>.5?vec2(0.,1.):A)/w1;
  float ea=max(fwidth(qa),.03), eb=max(fwidth(qb),.03); vec2 tr=abs(fract(vec2(qa,qb)*.5)-.5)*2.-.5; float sa=clamp(tr.x/(ea*2.),-1.,1.)*(1.-smoothstep(.5,1.4,ea)), sb=clamp(tr.y/(eb*2.),-1.,1.)*(1.-smoothstep(.5,1.4,eb));
  float lean=sa*dot(vdir,inf>.5?vec2(0.,1.):A)+sb*dot(vdir,inf>.5?vec2(1.,0.):Bv);
  vec3 g1=texture2D(tGrass,p/1.5).rgb, g2=texture2D(tGrass2,(mat2(.8,.6,-.6,.8)*p)/5.3).rgb; vec3 gm=vec3(.140,.265,.036);
  vec3 grass=vec3(.072,.142,.028)*mix(vec3(1.),g1/gm,.88)*mix(vec3(1.),g2/gm,.30);
  grass*=1.+.125*lean+.24*big+.10*mid*near; grass=mix(grass,vec3(.125,.135,.040),clamp(.10+big*.8,0.,.28)); grass*=mix(1.,.90,smoothstep(1.2,0.,dd)*near); alb=grass;
#endif
#ifdef SOIL
  // ── 흙 ──
  vec3 d1=texture2D(tDirt,p/1.5).rgb, d2=texture2D(tDirt2,(mat2(.28,.96,-.96,.28)*p)/6.1).rgb; vec3 dm=vec3(.448,.183,.078);
  vec3 soil=vec3(.300,.150,.080)*mix(vec3(1.),d1/dm,.92)*mix(vec3(1.),d2/dm,.45); soil*=1.+.34*big+.12*mid; float track=0.;
  #ifdef EDGE
  track=step(trk,d); soil=mix(soil,vec3(.235,.150,.102)*mix(vec3(1.),d1/dm,.9),track);
  #endif
  // 홈·마운드·베이스 둘레는 자주 물을 뿌려 진함
  float wet=uWet*(1.-track)*smoothstep(-.6,.5,n3.r-.45+big); soil*=1.-.24*wet;
  #ifdef LINE
  // 발에 파인 자리: 타석, 투수 디딤발, 베이스 앞
  float pit=0.; { vec2 q=vec2(dot(p,Bv),dot(p,A)); vec2 b=vec2(abs(q.x)-.86,q.y-.10); pit=max(pit,exp(-dot(b*vec2(2.6,1.5),b*vec2(2.6,1.5)))); vec2 m=vec2(q.x,q.y-${(RUBBER_FRONT - 1.62).toFixed(2)}); pit=max(pit,exp(-dot(m*vec2(2.4,1.7),m*vec2(2.4,1.7)))); m=vec2(q.x,q.y-${(RUBBER_FRONT - 0.22).toFixed(2)}); pit=max(pit,exp(-dot(m*vec2(2.2,5.),m*vec2(2.2,5.)))); }
  soil*=1.-.22*pit*(.55+.9*n2.a);
  #endif
  #ifdef GRASS
  alb=mix(grass,soil,dirt);
  #else
  alb=soil;
  #endif
#endif
#ifdef LINE
  // ── 분필 ──
  float lw=.038, ch=0.;
  ch=max(ch,band(p.y-lw,lw,fw.y)*step(1.66,p.x)); ch=max(ch,band(p.x-lw,lw,fw.x)*step(1.66,p.y)); // 파울선은 타석 밖에서 시작
  { vec2 q=vec2(dot(p,Bv),dot(p,A)); vec2 f2=max(fwidth(q),vec2(1e-4)); // q.x: 3루 쪽 +, q.y: 투수 쪽 +
    vec2 b=vec2(abs(q.x)-(.2159+.1524+.6096),q.y-.2159); ch=max(ch,boxl(b,vec2(.6096-lw,.9144-lw),lw,f2)*(1.-.55*pit)*smoothstep(0.,.35,n2.b+.42-.3*pit));
    // 포수석
    float cx=abs(q.x)-.5461; ch=max(ch,max(band(cx,lw,f2.x)*step(q.y,-.70)*step(-2.44,q.y),band(q.y+2.44,lw,f2.y)*step(abs(q.x),.5461+lw))*smoothstep(0.,.3,n2.b+.2)); }
  // 3피트 레인(홈과 1루 사이 뒤쪽 절반), 1·3루 코치석
  ch=max(ch,band(p.y+.9144,lw,fw.y)*step(13.716,p.x)*step(p.x,27.43)); ch=max(ch,band(p.x-13.716,lw,fw.x)*step(-.9144,p.y)*step(p.y,0.));
  { vec2 q=p-vec2(27.43-3.05,-4.57); ch=max(ch,max(band(q.y,lw,fw.y)*step(abs(q.x),3.05),band(abs(q.x)-3.05,lw,fw.x)*step(q.y,0.)*step(-1.5,q.y))); q=p.yx-vec2(27.43-3.05,-4.57); ch=max(ch,max(band(q.y,lw,fw.x)*step(abs(q.x),3.05),band(abs(q.x)-3.05,lw,fw.y)*step(q.y,0.)*step(-1.5,q.y))); }
  float inside=step(.05,edge); ch*=inside*(.80+.20*n2.g)*smoothstep(-.05,.18,n2.a*.7+n3.b*.5-.10);
  alb=mix(alb,vec3(.80,.79,.75)*mix(1.,.55+.9*dot(d1,vec3(.4)),.35*near),ch*.93);
  // 대기 타석 둥근 매트
  { vec2 q=p-vec2(7.4,-9.1); vec2 r=p.yx-vec2(7.4,-9.1); float t=min(length(q),length(r)); float home=step(length(q),length(r)); float m=1.-smoothstep(.76-px,.76+px,t); vec3 mc=mix(vec3(.24,.02,.03),vec3(.012,.035,.13),home); mc=mix(mc,vec3(.75),band(t-.66,.02,px)); alb=mix(alb,mc*(.9+.2*n2.r),m); dirt=max(dirt,m); }
#endif
#ifdef EDGE
  alb=mix(alb,vec3(.085,.105,.055)*(.8+.4*n1.g),step(edge,.06)); // 담장 밖
#endif
  diffuseColor.rgb*=alb;
  // 작은 요철
  vec4 tn=texture2D(tDet,p/1.5); vec2 nn=mix((tn.xy*2.-1.)*.85,(tn.zw*2.-1.)*1.15,dirt)*(1.-smoothstep(4.,22.,vVD)); vec3 wn=normalize(vWN); gN=normalize(wn+vec3(nn.x,0.,-nn.y));
  vec4 sh=texture2D(tShade,(p+60.)/260.); gSun=uSel.x>.5?sh.g:min(1.25,sh.a*1.39); gDusk=sh.b*uSel.y; gAO=.25+.75*sh.r;
`;

// ── 땅을 칸으로 나누기 ──
// dArea와 같은 셈: 흙까지의 거리(안쪽은 음수)
const max = Math.max, min = Math.min, abs = Math.abs, len = Math.hypot;
export function dirtDist(x, y) {
  const lo = PATH_HALF, hi = BASE - PATH_HALF, c = hi - 4, arc = max(len(x - FX, y - FX) - GRASS_ARC, -lo - x, -lo - y), g = x > c && y > c ? len(x - c, y - c) - 4 : max(lo - x, lo - y, x - hi, y - hi);
  return min(max(arc, -g), max(abs(y) - lo, -x, x - BASE), max(abs(x) - lo, -y, y - BASE), len(x - 0.16, y - 0.16) - HOME_CIRCLE, len(x - BASE, y) - CUTOUT, len(x, y - BASE) - CUTOUT, len(x - BASE, y - BASE) - CUTOUT, len(x - MX, y - MX) - MOUND_R);
}
// 선과 매트가 있는 곳까지의 거리. 1루 쪽과 3루 쪽이 같은 모양이라 한쪽만 적음: [x0, y0, x1, y1] 네모
const LINES = [[1.6, 0, 98, 0.08], [13.6, -1, 27.5, 0], [21.2, -6.2, 27.6, -4.5], [6.5, -10, 8.3, -8.2]], box = ([a, b, c, d], x, y) => len(max(a - x, x - c, 0), max(b - y, y - d, 0));
const lineDist = (x, y) => LINES.reduce((m, b) => min(m, box(b, x, y), box(b, y, x)), min(len(x - 0.3, y - 0.3) - 4.2, len(x - MX, y - MX) - 3));
// 칸(한가운데 x, y, 반지름 r)에 필요한 셰이더. 풀은 흙에서 1.2m까지 조금 어둡고, 경계는 0.2m쯤 들쭉날쭉하므로 그만큼 넉넉하게 봄
const kindOf = (x, y, r, edge) => { if (lineDist(x, y) < r + 0.7) return ALL; const e = edge(x, y, r), d = dirtDist(x, y); return e - r < 6 ? GSE : d - r > 1.36 ? G : d + r < -0.5 ? S : GS; };

// 큰 칸부터 시작해 섞인 곳만 네 조각으로 나눔. 마운드는 볼록하므로 촘촘하게. 이웃한 칸의 점을 빠짐없이 이어 틈이 생기지 않음
export function patches(edge) {
  const U = 0.16, X0 = -60, N = 2048, L = [], P = [], I = KINDS.map(() => []), at = new Map(), key = (i, j) => i * 4096 + j, pos = (i) => X0 + i * U;
  const cut = (i, j, n) => {
    const h = (n * U) / 2, x = pos(i) + h, y = pos(j) + h, r = h * Math.SQRT2, hill = len(max(abs(x - MX) - h, 0), max(abs(y - MX) - h, 0)) < MOUND_R + 0.02, k = kindOf(x, y, r, edge);
    if (n === 1 || !hill && (k === G || n <= (k === GSE ? 32 : 16))) return [[i, j, n, k]]; const m = n / 2, R = [cut(i, j, m), cut(i + m, j, m), cut(i, j + m, m), cut(i + m, j + m, m)];
    return !hill && R.every((q) => q.length === 1 && q[0][3] === R[0][0][3]) ? [[i, j, n, R[0][0][3]]] : R.flat();
  };
  const dot = (i, j) => { const k = key(i, j); let v = at.get(k); if (v === undefined) { at.set(k, (v = P.length / 2)); P.push(pos(i), pos(j)); } return v; }, on = new Set();
  for (const c of cut(0, 0, N)) { const [i, j, n] = c; if (pos(i) >= 200 || pos(j) >= 200) continue; L.push(c); on.add(key(i, j)).add(key(i + n, j)).add(key(i, j + n)).add(key(i + n, j + n)); }
  const side = (i, j, u, v, o) => { o.push(dot(i, j)); (function mid(i, j, u, v) { const a = u / 2, b = v / 2; if (Math.max(abs(u), abs(v)) < 2 || !on.has(key(i + a, j + b))) return; mid(i, j, a, b); o.push(dot(i + a, j + b)); mid(i + a, j + b, a, b); })(i, j, u, v); };
  for (const [i, j, n, k] of L) { const o = []; side(i, j, n, 0, o); side(i + n, j, 0, n, o); side(i + n, j + n, -n, 0, o); side(i, j + n, 0, -n, o); if (o.length === 4) I[k].push(o[0], o[1], o[2], o[0], o[2], o[3]); else { const c = dot(i + n / 2, j + n / 2); o.forEach((v, q) => I[k].push(c, v, o[(q + 1) % o.length])); } }
  return { P, I };
}
function mesh3(edge) {
  const { P: Q, I } = patches(edge), n = Q.length / 2, P = new Float32Array(n * 3), N = new Float32Array(n * 3), e = 0.05, g = new THREE.BufferGeometry();
  for (let k = 0; k < n; k++) { const x = Q[k * 2], y = Q[k * 2 + 1], gx = (groundH(x + e, y) - groundH(x - e, y)) / (2 * e), gy = (groundH(x, y + e) - groundH(x, y - e)) / (2 * e), l = len(gx, 1, gy); P.set([x, groundH(x, y), -y], k * 3); N.set([-gx / l, 1 / l, gy / l], k * 3); }
  let a = 0; I.forEach((L, k) => { if (L.length) g.addGroup(a, L.length, k); a += L.length; }); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setIndex(I.flat()); return g;
}
// 담장까지의 거리 그림(edge.png)에서 칸 안의 가장 작은 값을 어림함(16m에서 멈춘 값)
function edgeReader(t) {
  const c = document.createElement('canvas'), W = (c.width = t.image.width), H = (c.height = t.image.height), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(t.image, 0, 0); const D = g.getImageData(0, 0, W, H).data;
  const at = (x, y) => D[(min(H - 1, max(0, Math.floor(((y + 60) / 260) * H))) * W + min(W - 1, max(0, Math.floor(((x + 60) / 260) * W)))) * 4] / 15.94;
  return (x, y, r) => { let m = at(x, y); if (m > 15.8) { const h = r * 0.7071; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) m = min(m, at(x + i * h, y + j * h)); return m > 15.8 ? 16 + r / 2 : m; } return m; };
}

// 넓은 얼룩으로 한 번 더 겹치는 그림: 같은 그림을 작게 줄여 가볍게 읽음
function small(t, n = 512) { const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.translate(0, t.flipY ? 0 : n); g.scale(1, t.flipY ? 1 : -1); g.drawImage(t.image, 0, 0, n, n); const k = new THREE.CanvasTexture(c); k.colorSpace = t.colorSpace; k.wrapS = k.wrapT = THREE.RepeatWrapping; return k; }

export async function makeTurf({ base, quality = 2, u }) {
  const { loadTex, noiseTex } = await import('./park.js'), A = quality > 1 ? 8 : quality ? 4 : 2;
  const [tGrass, tDirt, tDet, tShade, tEdge] = await Promise.all([loadTex(base + 'grass.webp', { repeat: true, aniso: A }), loadTex(base + 'dirt.webp', { repeat: true, aniso: A }), picture(base + 'ground_n.webp', { repeat: true, aniso: A }), picture(base + 'shade.webp', { nomip: true, flip: false }), picture(base + 'edge.png', { nomip: true, flip: false })]);
  const U = { tGrass: { value: tGrass }, tDirt: { value: tDirt }, tGrass2: { value: small(tGrass) }, tDirt2: { value: small(tDirt) }, tDet: { value: tDet }, tShade: { value: tShade }, tEdge: { value: tEdge }, tNoise: { value: noiseTex() }, uSel: u.uSel, uFog: u.uFog, uFogD: u.uFogD, uWet: { value: 0.8 }, uSkyL: u.uSky, uGndL: u.uGnd, uSun: u.uSun, uSunC: u.uSunC };
  const make = (kind) => { const m = new THREE.MeshLambertMaterial({ color: 0xffffff }); m.defines = Object.fromEntries(kind.map((k) => [k, 1])); m.customProgramCacheKey = () => 'turf2' + kind.join(); m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW,vWN; varying float vVD;').replace('#include <project_vertex>', '#include <project_vertex>\n vW=(modelMatrix*vec4(transformed,1.)).xyz; vWN=normal; vVD=-mvPosition.z;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSkyL,uGndL;' + HEAD).replace('#include <map_fragment>', MAP)
      .replace('#include <normal_fragment_begin>', 'float faceDirection=1.; vec3 normal=normalize((viewMatrix*vec4(gN,0.)).xyz); vec3 nonPerturbedNormal=normal;')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.directDiffuse*=gSun; if(uSel.y>.5) reflectedLight.directDiffuse+=diffuseColor.rgb*RECIPROCAL_PI*uSunC*gDusk*max(0.,dot(gN,uSun)); reflectedLight.indirectDiffuse+=diffuseColor.rgb*RECIPROCAL_PI*mix(uGndL,uSkyL,gN.y*.5+.5)*gAO;')
      .replace('#include <opaque_fragment>', 'outgoingLight=mix(uFog,outgoingLight,exp(-vVD/uFogD));\n#include <opaque_fragment>');
  }; return m; };
  const mesh = new THREE.Mesh(mesh3(edgeReader(tEdge)), KINDS.map(make)); mesh.receiveShadow = true; mesh.name = 'turf'; mesh.matrixAutoUpdate = false; const group = new THREE.Group(); group.add(mesh);
  return { group, mesh, U, groundH, sharp: [tGrass, tDirt, tDet] };
}
