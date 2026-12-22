// 땅: 잔디 결·흙·마운드·분필 선·워닝트랙을 한 장의 그물과 셰이더로 그린다. 치수는 play/field.js.
import * as THREE from 'three';
import { BASE, RUBBER_FRONT, MOUND_CENTER, MOUND_R, GRASS_ARC, HOME_CIRCLE, CUTOUT, PATH_HALF } from '../play/field.js';

const S2 = Math.SQRT1_2, MX = MOUND_CENTER * S2, FX = RUBBER_FRONT * S2, MOUND_H = 0.254;
const ss = (x, a, b) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// 마운드 높이(m): 투수판 둘레는 평평하고, 앞쪽은 30 cm마다 2.5 cm씩 낮아짐
export function groundH(x, y) {
  const dx = x - MX, dy = y - MX, d = Math.hypot(dx, dy); if (d >= MOUND_R) return 0;
  const f = -(dx + dy) * S2, l = (dx - dy) * S2, rf = f + (RUBBER_FRONT - MOUND_CENTER); // rf: 투수판 앞끝에서 홈 쪽으로 나아간 거리
  let h = MOUND_H; if (rf > 0.15) h -= (rf - 0.15) * 0.0833;
  const side = Math.max(Math.abs(l) - 0.76, 0), back = Math.max(-rf - 0.72, 0), q = Math.hypot(side, back); h -= q * 0.155;
  h = Math.min(h, (MOUND_R - d) * 0.23); return Math.max(0, h * ss(MOUND_R - d, -0.02, 0.35) + 0.004 * ss(MOUND_R - d, 0, 0.3));
}

const HEAD = `
uniform sampler2D tGrass,tDirt,tDet,tShade,tEdge,tNoise; uniform vec3 uSel,uFog; uniform float uFogD,uWet; varying vec3 vW,vWN; varying float vVD;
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

const MAP = `
  vec2 p=vec2(vW.x,-vW.z), fw=max(fwidth(p),vec2(1e-4)); float px=max(fw.x,fw.y), near=1.-smoothstep(9.,26.,vVD);
  vec4 n1=texture2D(tNoise,p/128.), n2=texture2D(tNoise,p/16.), n3=texture2D(tNoise,p.yx/41.);
  float big=(n1.r+n3.g)*.5-.5, mid=n2.g-.5;
  float edge=texture2D(tEdge,(p+60.)/260.).r*16.; float fair=step(0.,min(p.x,p.y));
  // 흙과 잔디의 경계: 풀잎처럼 들쭉날쭉
  float d=dArea(p); d+=(n2.r-.5)*.13*near+(n3.b-.5)*.10; float trk=edge-(3.0+1.6*smoothstep(-2.,2.,min(p.x,p.y)))+(n3.a-.5)*.16+(n2.b-.5)*.08*near;
  float dd=min(d,trk), aw=max(px*.75,.02); float dirt=1.-smoothstep(-aw,aw,dd);
  // ── 잔디: 깎은 결이 보는 방향에 따라 밝고 어둡게 ──
  vec2 vdir=normalize(p-vec2(cameraPosition.x,-cameraPosition.z)+1e-4); float inf=step(max(p.x,p.y),${(BASE).toFixed(2)})*step(0.,min(p.x,p.y));
  vec2 A=vec2(.70711), Bv=vec2(-.70711,.70711); float w1=inf>.5?2.35:5.6; float qa=dot(p,inf>.5?vec2(1.,0.):Bv)/w1, qb=dot(p,inf>.5?vec2(0.,1.):A)/w1;
  float ea=max(fwidth(qa),.03), eb=max(fwidth(qb),.03); vec2 tr=abs(fract(vec2(qa,qb)*.5)-.5)*2.-.5; float sa=clamp(tr.x/(ea*2.),-1.,1.)*(1.-smoothstep(.5,1.4,ea)), sb=clamp(tr.y/(eb*2.),-1.,1.)*(1.-smoothstep(.5,1.4,eb));
  float lean=sa*dot(vdir,inf>.5?vec2(0.,1.):A)+sb*dot(vdir,inf>.5?vec2(1.,0.):Bv);
  vec3 g1=texture2D(tGrass,p/1.5).rgb, g2=texture2D(tGrass,(mat2(.8,.6,-.6,.8)*p)/5.3).rgb; vec3 gm=vec3(.140,.265,.036);
  vec3 grass=vec3(.072,.142,.028)*mix(vec3(1.),g1/gm,.88)*mix(vec3(1.),g2/gm,.30);
  grass*=1.+.125*lean+.24*big+.10*mid*near; grass=mix(grass,vec3(.125,.135,.040),clamp(.10+big*.8,0.,.28)); grass*=mix(1.,.90,smoothstep(1.2,0.,dd)*near);
  // ── 흙 ──
  vec3 d1=texture2D(tDirt,p/1.5).rgb, d2=texture2D(tDirt,(mat2(.28,.96,-.96,.28)*p)/6.1).rgb; vec3 dm=vec3(.448,.183,.078);
  vec3 soil=vec3(.300,.150,.080)*mix(vec3(1.),d1/dm,.92)*mix(vec3(1.),d2/dm,.45); soil*=1.+.34*big+.12*mid;
  float track=step(trk,d); soil=mix(soil,vec3(.235,.150,.102)*mix(vec3(1.),d1/dm,.9),track);
  // 홈·마운드·베이스 둘레는 자주 물을 뿌려 진함
  float wet=uWet*(1.-track)*smoothstep(-.6,.5,n3.r-.45+big); soil*=1.-.24*wet;
  // 발에 파인 자리: 타석, 투수 디딤발, 베이스 앞
  float hm=length(p-.10); float pit=0.; { vec2 q=vec2(dot(p,Bv),dot(p,A)); vec2 b=vec2(abs(q.x)-.86,q.y-.10); pit=max(pit,exp(-dot(b*vec2(2.6,1.5),b*vec2(2.6,1.5)))); vec2 m=vec2(q.x,q.y-${(RUBBER_FRONT - 1.62).toFixed(2)}); pit=max(pit,exp(-dot(m*vec2(2.4,1.7),m*vec2(2.4,1.7)))); m=vec2(q.x,q.y-${(RUBBER_FRONT - 0.22).toFixed(2)}); pit=max(pit,exp(-dot(m*vec2(2.2,5.),m*vec2(2.2,5.)))); }
  soil*=1.-.22*pit*(.55+.9*n2.a);
  // ── 분필 ──
  float lw=.038, ch=0.; vec2 hp=p; float o=.6+.4*n2.r;
  ch=max(ch,band(p.y-lw,lw,fw.y)*step(1.66,p.x)); ch=max(ch,band(p.x-lw,lw,fw.x)*step(1.66,p.y)); // 파울선은 타석 밖에서 시작
  { vec2 q=vec2(dot(p,Bv),dot(p,A)); vec2 f2=max(fwidth(q),vec2(1e-4)); // q.x: 3루 쪽 +, q.y: 투수 쪽 +
    vec2 b=vec2(abs(q.x)-(.2159+.1524+.6096),q.y-.2159); ch=max(ch,boxl(b,vec2(.6096-lw,.9144-lw),lw,f2)*(1.-.55*pit)*smoothstep(0.,.35,n2.b+.42-.3*pit));
    // 포수석
    float cx=abs(q.x)-.5461; ch=max(ch,max(band(cx,lw,f2.x)*step(q.y,-.70)*step(-2.44,q.y),band(q.y+2.44,lw,f2.y)*step(abs(q.x),.5461+lw))*smoothstep(0.,.3,n2.b+.2)); }
  // 3피트 레인(홈과 1루 사이 뒤쪽 절반), 1·3루 코치석
  ch=max(ch,band(p.y+.9144,lw,fw.y)*step(13.716,p.x)*step(p.x,27.43)); ch=max(ch,band(p.x-13.716,lw,fw.x)*step(-.9144,p.y)*step(p.y,0.));
  { vec2 q=p-vec2(27.43-3.05,-4.57); ch=max(ch,max(band(q.y,lw,fw.y)*step(abs(q.x),3.05),band(abs(q.x)-3.05,lw,fw.x)*step(q.y,0.)*step(-1.5,q.y))); q=p.yx-vec2(27.43-3.05,-4.57); ch=max(ch,max(band(q.y,lw,fw.x)*step(abs(q.x),3.05),band(abs(q.x)-3.05,lw,fw.y)*step(q.y,0.)*step(-1.5,q.y))); }
  float inside=step(.05,edge); ch*=inside*(.80+.20*n2.g)*smoothstep(-.05,.18,n2.a*.7+n3.b*.5-.10);
  vec3 alb=mix(grass,soil,dirt); alb=mix(alb,vec3(.80,.79,.75)*mix(1.,.55+.9*dot(d1,vec3(.4)),.35*near),ch*.93);
  // 대기 타석 둥근 매트
  { vec2 q=p-vec2(7.4,-9.1); vec2 r=p.yx-vec2(7.4,-9.1); float t=min(length(q),length(r)); float home=step(length(q),length(r)); float m=1.-smoothstep(.76-px,.76+px,t); vec3 mc=mix(vec3(.24,.02,.03),vec3(.012,.035,.13),home); mc=mix(mc,vec3(.75),band(t-.66,.02,px)); alb=mix(alb,mc*(.9+.2*n2.r),m); dirt=max(dirt,m); }
  alb=mix(alb,vec3(.085,.105,.055)*(.8+.4*n1.g),step(edge,.06)); // 담장 밖
  diffuseColor.rgb*=alb;
  // 작은 요철
  vec4 tn=texture2D(tDet,p/1.5); vec2 nn=mix((tn.xy*2.-1.)*.85,(tn.zw*2.-1.)*1.15,dirt)*(1.-smoothstep(4.,22.,vVD)); vec3 wn=normalize(vWN); gN=normalize(wn+vec3(nn.x,0.,-nn.y));
  vec4 sh=texture2D(tShade,(p+60.)/260.); gSun=uSel.x>.5?sh.g:min(1.25,sh.a*1.39); gDusk=sh.b*uSel.y; gAO=.25+.75*sh.r;
`;

// 가운데가 촘촘한 그물: 마운드만 볼록하고 나머지는 평평
function grid() {
  const L = [-60, -30, -14, -4, 0, 4, 8]; for (let v = MX - MOUND_R - 0.1; v < MX + MOUND_R + 0.15; v += 0.16) L.push(v); L.push(18, 24, 30, 45, 65, 90, 120, 150, 200);
  const n = L.length, P = new Float32Array(n * n * 3), N = new Float32Array(n * n * 3), I = []; let k = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++, k++) { const x = L[i], y = L[j], h = groundH(x, y), e = 0.05; P[k * 3] = x; P[k * 3 + 1] = h; P[k * 3 + 2] = -y; const gx = (groundH(x + e, y) - groundH(x - e, y)) / (2 * e), gy = (groundH(x, y + e) - groundH(x, y - e)) / (2 * e), l = Math.hypot(gx, 1, gy); N[k * 3] = -gx / l; N[k * 3 + 1] = 1 / l; N[k * 3 + 2] = gy / l; if (i < n - 1 && j < n - 1) { const a = k, b = k + 1, c = k + n, d = k + n + 1; I.push(a, b, d, a, d, c); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setIndex(I); return g;
}

export async function makeTurf({ base, quality = 2, u }) {
  const { loadTex, dataTex, noiseTex } = await import('./park.js'), A = quality > 1 ? 8 : quality ? 4 : 2;
  const [tGrass, tDirt, tDet, tShade, tEdge] = await Promise.all([loadTex(base + 'grass.webp', { repeat: true, aniso: A }), loadTex(base + 'dirt.webp', { repeat: true, aniso: A }), dataTex(base + 'ground_n.webp', { repeat: true, aniso: A }), dataTex(base + 'shade.webp', { nomip: true, flip: false }), dataTex(base + 'edge.png', { nomip: true, flip: false })]);
  const U = { tGrass: { value: tGrass }, tDirt: { value: tDirt }, tDet: { value: tDet }, tShade: { value: tShade }, tEdge: { value: tEdge }, tNoise: { value: noiseTex() }, uSel: u.uSel, uFog: u.uFog, uFogD: u.uFogD, uWet: { value: 0.8 }, uSkyL: u.uSky, uGndL: u.uGnd, uSun: u.uSun, uSunC: u.uSunC };
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW,vWN; varying float vVD;').replace('#include <project_vertex>', '#include <project_vertex>\n vW=(modelMatrix*vec4(transformed,1.)).xyz; vWN=normal; vVD=-mvPosition.z;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSkyL,uGndL;' + HEAD).replace('#include <map_fragment>', MAP)
      .replace('#include <normal_fragment_begin>', 'float faceDirection=1.; vec3 normal=normalize((viewMatrix*vec4(gN,0.)).xyz); vec3 nonPerturbedNormal=normal;')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.directDiffuse*=gSun; if(uSel.y>.5) reflectedLight.directDiffuse+=diffuseColor.rgb*RECIPROCAL_PI*uSunC*gDusk*max(0.,dot(gN,uSun)); reflectedLight.indirectDiffuse+=diffuseColor.rgb*RECIPROCAL_PI*mix(uGndL,uSkyL,gN.y*.5+.5)*gAO;')
      .replace('#include <opaque_fragment>', 'outgoingLight=mix(uFog,outgoingLight,exp(-vVD/uFogD));\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'turf1';
  const mesh = new THREE.Mesh(grid(), m); mesh.receiveShadow = true; mesh.name = 'turf'; mesh.matrixAutoUpdate = false; const group = new THREE.Group(); group.add(mesh);
  return { group, mesh, U, groundH };
}
