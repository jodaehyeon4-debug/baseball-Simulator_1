// 야구장: 구운 관중석·지붕·조명탑·전광판, 하늘, 낮·노을·밤의 빛. 땅은 turf.js가 맡는다.
import * as THREE from 'three';
import { makeTurf } from './turf.js';
import { picture } from './pic.js';
import { Fans } from './fans.js';
import { TONE } from './grade.js';
import { backstop } from './backstop.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rad = Math.PI / 180;
// 경기장 방위(1루 쪽 0°, 3루 쪽 90°)와 높이각 → three 방향
export const dirOf = (az, el) => V(Math.cos(el * rad) * Math.cos(az * rad), Math.sin(el * rad), -Math.cos(el * rad) * Math.sin(az * rad));

// 시간대: 해(또는 조명) 빛, 하늘·땅에서 오는 빛, 안개, 불 켜짐
export const TIMES = {
  day: { sel: [1, 0, 0], sun: '#fff0d8', sunI: 3.7, sky: [0.60, 0.80, 1.16], gnd: [0.40, 0.42, 0.24], fog: '#a9c4e2', fogD: 4200, lamp: 0.10, led: 1.15, skyGain: 1.0, env: 0.92, exp: 0.98 },
  dusk: { sel: [0, 1, 0.86], sun: '#ff9a5a', sunI: 3.2, key: '#fff0dc', keyI: 2.5, sky: [0.66, 0.60, 0.90], gnd: [0.36, 0.32, 0.20], fog: '#c79a93', fogD: 4200, lamp: 1.0, led: 1.25, skyGain: 1.0, env: 0.85, exp: 1.04 },
  night: { sel: [0, 0, 1], sun: '#f5f7ff', sunI: 0, key: '#f4f7ff', keyI: 3.1, sky: [0.56, 0.61, 0.76], gnd: [0.30, 0.31, 0.20], fog: '#10182a', fogD: 3500, lamp: 1.0, led: 1.35, skyGain: 1.0, env: 0.80, exp: 1.06 },
};

const LIGHT = `
uniform vec3 uSun,uSunC,uSky,uGnd,uFog,uSel; uniform float uFogD;
uniform vec3 uKeyC;
vec3 baked(vec3 n, vec4 lit){ float s=dot(lit.yz,uSel.xy)*max(0.,dot(n,uSun)); return (uSunC*s+uKeyC*lit.w*uSel.z+mix(uGnd,uSky,n.y*.5+.5)*lit.x)*RECIPROCAL_PI; }
vec3 haze(vec3 c,float d){ return mix(uFog,c,exp(-d/uFogD)); }`;

const VERT = `
attribute vec4 aLit; varying vec2 vUv; varying vec3 vC,vL,vP; varying float vD;
#include <common>
${LIGHT}
void main(){ vUv=uv; vP=position; vC=color; vL=baked(normalize(normal),aLit); vec4 mv=modelViewMatrix*vec4(position,1.); vD=-mv.z; gl_Position=projectionMatrix*mv; }`;

const FRAG = (body, head = '') => `
varying vec2 vUv; varying vec3 vC,vL,vP; varying float vD; uniform sampler2D tMap,tNoise; uniform float uLamp,uLed,uT,uSoft;
#include <common>
${LIGHT}
${head}
void main(){ vec3 col; float al=1.;
${body}
 gl_FragColor=vec4(haze(col,vD),al);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

const BODY = {
  solid: `
  vec3 c=vC; float d=smoothstep(60.,8.,vD);
  vec3 a=abs(vP); vec2 q=vUv*1.7; float nz=texture2D(tNoise,q*.31).r*.6+texture2D(tNoise,q*1.9).g*.4;
  if(vUv.y>7.9){ // 푹신한 벽: 판마다 부풀고 이음선은 어둡게
    float f=fract(vUv.x),e=min(f,1.-f)*2.4,v=(vUv.y-8.)/.24; c*=mix(1.,.45+.55*smoothstep(0.,.035,e),smoothstep(140.,20.,vD));
    c*=.90+.16*smoothstep(0.,.5,e)*(1.-.35*abs(v-.55)); c*=.94+.12*nz; }
  else c*=mix(1.,.86+.28*nz,.75);
  col=c*vL;`,
  seat: `
  vec4 t=texture2D(tMap,vUv,uSoft*smoothstep(12.,24.,vD)); float a=(t.a-.5)/max(fwidth(t.a),.0001)+.5; if(a<.02) discard; al=clamp(a,0.,1.);
  float id=floor(vUv.x*32.); col=mix(vC*t.rgb*1.25,t.rgb,step(.94,min(t.r,min(t.g,t.b)))*0.)*vL*(.92+.16*fract(sin(id*12.99+floor(vUv.x)*7.1)*437.5));`,
  ads: `
  vec4 t=texture2D(tMap,vUv); if(t.a<.5) discard; col=t.rgb*vL;`,
  // 홈 뒤 담장의 전광 광고판: 스스로 빛나고, 테두리는 어두움
  board: `
  vec2 e=min(fract(vUv*vec2(6.,2.)),1.-fract(vUv*vec2(6.,2.)))*vec2(7.3,1.); float rim=smoothstep(.03,.05,min(e.x,e.y)); vec3 t=texture2D(tMap,vUv).rgb; col=mix(vec3(.012,.016,.024),t*(vL*.30+uLed*.24),rim);`,
  net: `
  vec2 g=vUv/.045, w=fwidth(g)*.5+.0001; vec2 l=abs(fract(g)-.5); float th=.045; vec2 cv=clamp((l-(.5-th)+w)/(2.*w),0.,1.)*min(vec2(1.),th*2./(2.*w)+step(w,vec2(th)));
  al=min(.9,cv.x+cv.y-cv.x*cv.y); al=max(al,.0); al*=.85; col=vC*(vL*1.1+.02);`,
  lamp: `
  vec2 g=vec2(vUv.x,vUv.y*3.6); vec2 f=fract(g)-.5; float r=length(f*vec2(1.,.95)); float on=smoothstep(.44,.30,r);
  col=mix(vec3(.10,.11,.13)*vL*2.,mix(vec3(.55,.60,.66)*vL,vec3(9.,9.4,10.),uLamp*uLamp),on);`,
  ribbon: `
  vec2 u=vec2(fract(vUv.x*7.-uT*.012),vUv.y); vec3 t=texture2D(tMap,u).rgb; vec2 g=vec2(vUv.x*168./.045,vUv.y*1.02/.045); vec2 w=fwidth(g); float dot_=mix(1.,smoothstep(.5,.30,length(fract(g)-.5))*1.7,clamp(1.2-max(w.x,w.y)*2.,0.,1.));
  col=t*uLed*1.3*dot_+.012*vL;`,
  screen: `
  vec3 t=texture2D(tMap,vUv).rgb; vec2 g=vUv*vec2(31.2,12.8)/.05; vec2 w=fwidth(g); float dot_=mix(1.,smoothstep(.55,.30,length(fract(g)-.5))*1.6,clamp(1.2-max(w.x,w.y)*2.,0.,1.));
  col=t*uLed*1.25*dot_+.010*vL;`,
};

// 하늘: 가로 = 방위 0~360°, 세로 = 높이각 −6 + 96·t^1.55. 그림의 어디를 볼지는 점마다 미리 셈해 두고, 화면의 점마다 다시 셈하지 않음
const SKYV = 'varying vec2 vUv; void main(){ vUv=uv; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }';
const SKYF = `varying vec2 vUv; uniform sampler2D tMap; uniform float uGain;
#include <common>
void main(){ gl_FragColor=vec4(texture2D(tMap,vUv).rgb*uGain,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
function dome(C = 72, R = 48) {
  const P = [], T = [], I = [], g = new THREE.BufferGeometry(); for (let r = -1; r <= R; r++) for (let c = 0; c <= C; c++) { const t = Math.max(0, r / R), e = (r < 0 ? -90 : 96 * t ** 1.55 - 6) * rad, u = c / C - 0.5, a = u * 2 * Math.PI; P.push(Math.cos(e) * Math.cos(a), Math.sin(e), -Math.cos(e) * Math.sin(a)); T.push(u, t); if (r < R && c < C) { const k = (r + 1) * (C + 1) + c, m = k + C + 1; I.push(k, m, k + 1, k + 1, m, m + 1); } }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); return g;
}

const loadTex = (url, o = {}) => new Promise((ok, no) => new THREE.TextureLoader().load(url, (t) => {
  t.colorSpace = o.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace; if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; if (o.repeatX) t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = o.aniso || 1; if (o.nomip) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; } t.needsUpdate = true; ok(t);
}, undefined, () => no(new Error('못 읽음: ' + url))));
export { loadTex };

export const noiseTex = (() => { let t = null; return () => {
  if (t) return t; const n = 256, d = new Uint8Array(n * n * 4); let s = 12345; for (let i = 0; i < d.length; i++) { s = (s * 1664525 + 1013904223) >>> 0; d[i] = s >>> 24; }
  t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; }; })();

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const canTex = (c, o = {}) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = o.aniso || 4; if (o.repeatX) t.wrapS = THREE.RepeatWrapping; if (o.nomip) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; } return t; };

// 담장 광고(가상 상표)와 거리 숫자
// far: 바다 건너 리그이면 'mlb'나 'npb'. 영어 간판으로 바꾸고, 메이저리그는 거리를 피트로 적음
function adsTexture(k = 1, far = null) {
  const W = 4096 * k, H = 512 * k, [c, g] = canvas(W, H), pw = W / 6, ph = H / 2; g.textAlign = 'center'; g.textBaseline = 'middle';
  const sq = pw / (7.3 * ph); // 실제 판은 7.3:1
  const F = (s, w = '') => `${w} ${s * k}px "Black Han Sans", SUIT, sans-serif`;
  const pan = [
    ['#0c2a6b', (x) => { g.fillStyle = '#ffe9a8'; g.beginPath(); g.arc(-560, 0, 74, 0, 7); g.fill(); g.fillStyle = '#0c2a6b'; g.beginPath(); g.arc(-526, -14, 64, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = '150px "Black Han Sans"'; g.fillText('달빛우유', 40, 8); g.font = '46px SUIT, sans-serif'; g.fillStyle = '#b9ccff'; g.fillText('아침마다 한 잔', 560, 34); }],
    ['#0f1114', () => { g.fillStyle = '#fff'; g.font = 'italic 900 150px "Barlow Condensed", "SUIT"'; g.fillText('MIRU SPORTS', -60, 8); g.fillStyle = '#e4572e'; g.beginPath(); g.moveTo(-700, 62); g.lineTo(-560, -62); g.lineTo(-510, -62); g.lineTo(-650, 62); g.fill(); g.beginPath(); g.moveTo(-620, 62); g.lineTo(-480, -62); g.lineTo(-430, -62); g.lineTo(-570, 62); g.fill(); }],
    ['#e9f6fb', () => { g.fillStyle = '#1690b8'; g.beginPath(); g.moveTo(-760, 128); g.lineTo(-610, -52); g.lineTo(-520, 40); g.lineTo(-440, -30); g.lineTo(-310, 128); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-610, -52); g.lineTo(-655, 2); g.lineTo(-622, -8); g.lineTo(-600, 14); g.lineTo(-568, -10); g.fill(); g.fillStyle = '#0b5f86'; g.font = '140px "Black Han Sans"'; g.fillText('지리산 샘물', 170, 8); }],
    ['#ffd21f', () => { g.fillStyle = '#151515'; g.font = '156px "Black Han Sans"'; g.fillText('번개분식', 60, 8); g.fillStyle = '#d9221c'; g.beginPath(); g.moveTo(-470, -104); g.lineTo(-590, 22); g.lineTo(-516, 22); g.lineTo(-560, 104); g.lineTo(-420, -26); g.lineTo(-496, -26); g.closePath(); g.fill(); g.fillStyle = '#151515'; g.font = '700 48px SUIT, sans-serif'; g.fillText('떡볶이 · 김밥', 620, 36); }],
    ['#0f5132', () => { g.fillStyle = '#f7f3e3'; g.font = '140px "Black Han Sans"'; g.fillText('푸른숲 서점', 90, 8); g.beginPath(); g.moveTo(-600, -66); g.quadraticCurveTo(-540, -88, -480, -62); g.quadraticCurveTo(-420, -88, -360, -66); g.lineTo(-360, 66); g.quadraticCurveTo(-420, 46, -480, 74); g.quadraticCurveTo(-540, 46, -600, 66); g.closePath(); g.fill(); g.strokeStyle = '#0f5132'; g.lineWidth = 7; g.beginPath(); g.moveTo(-480, -62); g.lineTo(-480, 74); g.stroke(); }],
    ['#c8202f', () => { g.fillStyle = '#fff'; g.font = '146px "Black Han Sans"'; g.fillText('꿈나무 문구', 60, 8); g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 34 : 78, a = (i * Math.PI) / 5 - Math.PI / 2; g.lineTo(-540 + r * Math.cos(a), 4 + r * Math.sin(a)); } g.fill(); }],
  ];
  const logo = (t, bg, ink, dot, sub) => [bg, () => { g.fillStyle = dot; g.beginPath(); g.arc(-640, 0, 62, 0, 7); g.fill(); g.fillStyle = bg; g.beginPath(); g.arc(-640, 0, 30, 0, 7); g.fill(); g.fillStyle = ink; g.font = 'italic 900 148px "Barlow Condensed", SUIT, sans-serif'; g.fillText(t, 20, 8); g.font = '700 46px "Barlow Condensed", SUIT, sans-serif'; g.fillStyle = dot; g.fillText(sub, 610, 40); }];
  if (far) pan.splice(0, 6, logo('HARBOR AIR', '#0b2c5f', '#ffffff', '#7cc4ff', 'FLY HOME'), logo('BIG OAK COLA', '#b3141f', '#ffffff', '#ffd45e', 'ICE COLD'), logo('NORTHWIND', '#101418', '#ffffff', '#35c2a0', 'MOBILE'), logo('SUNNY FARMS', '#f6c22b', '#16331f', '#1f7a3a', 'FRESH'), logo('PIER 9 TOOLS', '#e8e4d8', '#22262b', '#d9541e', 'SINCE 1952'), logo('BLUE HERON', '#12506b', '#ffffff', '#f4a63a', 'BANK'));
  pan.forEach(([bg, f], i) => { g.save(); g.beginPath(); g.rect(i * pw, 0, pw, ph); g.clip(); g.fillStyle = bg; g.fillRect(i * pw, 0, pw, ph); g.translate((i + 0.5) * pw, ph / 2); g.scale(sq * k, k); g.strokeStyle = 'rgba(255,255,255,.16)'; f(); g.restore(); });
  (far === 'mlb' ? ['322', '394', '400', '394', '322'] : ['98', '120', '122', '120', '98']).forEach((s, i) => { g.save(); g.translate((i + 0.5) * pw, ph * 1.5); g.scale((pw / ph) / 2.15, 1); g.scale(k, k); g.font = '176px Graduate, serif'; g.lineJoin = 'round'; g.strokeStyle = '#0c2a20'; g.lineWidth = 22; g.strokeText(s, 0, 10); g.fillStyle = '#fff'; g.fillText(s, 0, 10); g.restore(); });
  return canTex(c, { aniso: 8 });
}

// 관중석 앞 띠 전광판. 맞붙는 두 팀이 바뀌면 다시 그림
class Ribbon {
  constructor() { [this.c, this.g] = canvas(2048, 88); this.tex = canTex(this.c, { repeatX: true, aniso: 8 }); this.draw('KIA 타이거즈', '삼성 라이온즈'); }
  draw(home, away, far = null) {
    const key = home + away + far; if (this.key === key) return; this.key = key; const g = this.g, gr = g.createLinearGradient(0, 0, 0, 88); gr.addColorStop(0, '#0a1f4f'); gr.addColorStop(1, '#123a86'); g.fillStyle = gr; g.fillRect(0, 0, 2048, 88);
    g.textBaseline = 'middle'; g.font = '56px "Black Han Sans", sans-serif'; g.fillStyle = '#ffffff'; const a = g.measureText(home).width, v = g.measureText('VS').width; g.fillText(home, 60, 47); g.fillStyle = '#ff8a4c'; g.fillText('VS', 88 + a, 47); g.fillStyle = '#ffffff'; g.fillText(away, 116 + a + v, 47);
    g.fillStyle = '#ffd84d'; g.fillText({ mlb: 'LET’S PLAY BALL', npb: 'PLAY BALL, NIPPON' }[far] || '안전하고 즐거운 야구장', 1130, 47); g.fillStyle = '#e4572e'; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(1750 + i * 30, 70); g.lineTo(1770 + i * 30, 18); g.lineTo(1784 + i * 30, 18); g.lineTo(1764 + i * 30, 70); g.fill(); }
    this.tex.needsUpdate = true;
  }
}

// 전광판: 이닝별 점수, 볼·스트라이크·아웃, 투수·타자
export class Board {
  constructor() { [this.c, this.g] = canvas(1248, 512); this.tex = canTex(this.c, { aniso: 8 }); this.draw({}); }
  draw({ inning = 1, top = true, score = [0, 0], lines = [[], []], hits = [0, 0], b = 0, s = 0, o = 0, bases = [0, 0, 0], pitcher = '', batter = '', msg = '', teams = ['삼성', 'KIA'], colors = ['#0d4a94', '#b3122a'] } = {}) {
    const g = this.g, W = 1248, H = 512; g.fillStyle = '#05080f'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#0c1b3a'; g.fillRect(12, 12, W - 24, 208); g.textBaseline = 'middle'; g.textAlign = 'center';
    g.fillStyle = '#8fb1ff'; g.font = '600 34px "Barlow Condensed", SUIT, sans-serif'; const X = (i) => 330 + i * 72;
    for (let i = 0; i < 9; i++) g.fillText(i + 1, X(i), 42); g.fillStyle = '#ffd84d'; ['R', 'H'].forEach((t, i) => g.fillText(t, 1010 + i * 96, 42));
    [0, 1].forEach((k) => { const y = 98 + k * 74; g.fillStyle = colors[k]; g.fillRect(26, y - 31, 226, 62); g.fillStyle = '#fff'; g.font = `${Math.min(44, 208 / [...teams[k]].length)}px "Black Han Sans", sans-serif`; g.fillText(teams[k], 139, y + 3);
      g.font = '600 52px "Barlow Condensed", sans-serif'; for (let i = 0; i < 9; i++) { const v = lines[k][i]; if (v === undefined) continue; const now = i + 1 === inning && (k === 0) === top; g.fillStyle = now ? '#ffd84d' : '#fff'; g.fillText(v, X(i), y + 2); }
      g.fillStyle = '#ffd84d'; g.font = '700 60px "Barlow Condensed", sans-serif'; g.fillText(score[k], 1010, y + 2); g.fillStyle = '#fff'; g.fillText(hits[k], 1106, y + 2); });
    // 아래: 투수·타자 이름, BSO, 주자
    g.fillStyle = '#0a1226'; g.fillRect(12, 232, W - 24, 268);
    if (msg) { g.fillStyle = '#ffd84d'; const n = [...msg].length; g.font = `${Math.min(170, 1080 / Math.max(3, n))}px "Black Han Sans", sans-serif`; g.fillText(msg, W / 2, 372); this.tex.needsUpdate = true; return; }
    g.textAlign = 'left'; g.font = '36px SUIT, sans-serif'; g.fillStyle = '#8fb1ff'; g.fillText('투수', 44, 288); g.fillText('타자', 44, 408); g.fillStyle = '#fff'; g.font = '74px "Black Han Sans", sans-serif'; g.fillText(pitcher, 130, 292); g.fillText(batter, 130, 412);
    [['B', b, 3, '#35d06a'], ['S', s, 2, '#ffd21f'], ['O', o, 2, '#ff4a3d']].forEach(([t, v, n, col], i) => { const y = 284 + i * 80; g.fillStyle = '#dfe7ff'; g.font = '700 66px "Barlow Condensed", sans-serif'; g.fillText(t, 640, y + 3); for (let k = 0; k < n; k++) { g.beginPath(); g.arc(728 + k * 74, y, 27, 0, 7); g.fillStyle = k < v ? col : '#1a2440'; g.fill(); } });
    [[1100, 330, bases[0]], [1030, 262, bases[1]], [960, 330, bases[2]]].forEach(([x, y, on]) => { g.save(); g.translate(x + 10, y + 34); g.rotate(Math.PI / 4); g.fillStyle = on ? '#ffd84d' : '#1a2440'; g.fillRect(-36, -36, 72, 72); g.restore(); });
    g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = '700 48px "Barlow Condensed", SUIT, sans-serif'; g.fillText(`${inning}회${top ? '초' : '말'}`, 1040, 464);
    this.tex.needsUpdate = true;
  }
}

export class Park {
  constructor() { this.group = new THREE.Group(); this.group.name = 'park'; this.time = null; this.env = {}; this.u = { uSun: { value: V(0, 1, 0) }, uSunC: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uGnd: { value: new THREE.Color() }, uFog: { value: new THREE.Color() }, uSel: { value: V(1, 0, 0) }, uKeyC: { value: new THREE.Color() }, uFogD: { value: 1200 }, uLamp: { value: 0 }, uLed: { value: 1 }, uT: { value: 0 }, uSoft: { value: 0 } }; }

  static async load({ base = 'assets/pro/', quality = 2, times = ['day'] } = {}) {
    const P = new Park(), A = quality > 1 ? 8 : 4; P.base = base; P.quality = quality;
    const [buf, seat, sky0, turf] = await Promise.all([
      fetch(base + 'park.bin').then((r) => { if (!r.ok) throw new Error('park.bin ' + r.status); return r.arrayBuffer(); }), picture(base + 'seat.webp', { srgb: true, repeat: true, aniso: A }),
      P.skyTex(times[0]), makeTurf({ base, quality, u: P.u }),
    ]);
    const hl = new DataView(buf).getUint32(4, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, hl))), off = 8 + hl; P.head = H; P.board = new Board(); P.ribbon_ = new Ribbon();
    const maps = { seat, ads: adsTexture(quality > 0 ? 1 : 0.5), ribbon: P.ribbon_.tex, screen: P.board.tex };
    for (const [k, m] of Object.entries(H.mats)) {
      const g = new THREE.BufferGeometry(), p = new Int16Array(buf, off + m.pos, m.nv * 3), n = new Int8Array(buf, off + m.nor, m.nv * 4), c = new Uint8Array(buf, off + m.col, m.nv * 3), S = H.scale, pos = new Float32Array(m.nv * 3), nor = new Float32Array(m.nv * 3), col = new Float32Array(m.nv * 3), C = new THREE.Color();
      for (let i = 0; i < m.nv; i++) { pos[i * 3] = p[i * 3] * S; pos[i * 3 + 1] = p[i * 3 + 2] * S; pos[i * 3 + 2] = -p[i * 3 + 1] * S; nor[i * 3] = n[i * 4] / 127; nor[i * 3 + 1] = n[i * 4 + 2] / 127; nor[i * 3 + 2] = -n[i * 4 + 1] / 127; C.setRGB(c[i * 3] / 255, c[i * 3 + 1] / 255, c[i * 3 + 2] / 255, THREE.SRGBColorSpace); col[i * 3] = C.r; col[i * 3 + 1] = C.g; col[i * 3 + 2] = C.b; }
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(buf, off + m.uv, m.nv * 2), 2)); g.setAttribute('aLit', new THREE.BufferAttribute(new Uint8Array(buf, off + m.lit, m.nv * 4), 4, true)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(buf, off + m.idx, m.ni), 1));
      const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG(BODY[k]), vertexColors: true, side: k === 'solid' || k === 'screen' ? THREE.FrontSide : THREE.DoubleSide, uniforms: { ...P.u, tMap: { value: maps[k] || null }, tNoise: { value: noiseTex() } }, transparent: k === 'net', depthWrite: k !== 'net' });
      if (k === 'seat') mat.alphaToCoverage = true; if (k === 'ads') { mat.polygonOffset = true; mat.polygonOffsetFactor = -2; mat.polygonOffsetUnits = -8; }
      const o = new THREE.Mesh(g, mat); o.name = 'park-' + k; o.matrixAutoUpdate = false; if (k === 'net') o.renderOrder = 5; P.group.add(o); P[k] = o;
    }
    // 뒷그물의 기둥과 줄은 그물에 딸려 함께 숨겨지게 떼어 냄(중계 카메라 앞을 가리지 않게)
    { const g = P.solid.geometry, ix = g.index.array, c = new Uint8Array(buf, off + H.mats.solid.col, H.mats.solid.nv * 3), A1 = [], B1 = []; for (let i = 0; i < ix.length; i += 3) { const v = ix[i] * 3; (c[v] === 0x3a && c[v + 1] === 0x40 && c[v + 2] === 0x48 ? B1 : A1).push(ix[i], ix[i + 1], ix[i + 2]); } g.setIndex(new THREE.BufferAttribute(new Uint32Array(A1), 1)); const h = new THREE.BufferGeometry(); for (const k in g.attributes) h.setAttribute(k, g.attributes[k]); h.setIndex(B1); const o = new THREE.Mesh(h, P.solid.material); o.name = 'park-post'; o.matrixAutoUpdate = false; P.net.add(o); }
    P.group.add((P.boards = backstop(P.ads.material.uniforms.tMap, P.u, VERT, FRAG(BODY.board)))); P.fans = new Fans(P.seat, P.u, LIGHT, { quality }); P.group.add(P.fans.mesh); P.turf = turf; P.group.add(turf.group);
    // 하늘
    P.sky = new THREE.Mesh(dome(), new THREE.ShaderMaterial({ vertexShader: SKYV, fragmentShader: SKYF, side: THREE.DoubleSide, depthWrite: false, depthFunc: THREE.LessEqualDepth, uniforms: { tMap: { value: sky0 }, uGain: { value: 1 } } })); P.sky.frustumCulled = false; P.sky.renderOrder = 2; P.group.add(P.sky);
    // 불빛 번짐
    P.glow = new THREE.Group(); { const [c, g] = canvas(128, 128), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.08, 'rgba(240,246,255,.75)'); gr.addColorStop(0.28, 'rgba(200,220,255,.22)'); gr.addColorStop(1, 'rgba(160,190,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); const t = canTex(c); for (const [x, y, h] of H.towers) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.8, fog: false })); s.position.set(x, h + 2.4, -y); s.scale.set(30, 24, 1); s.renderOrder = 6; P.glow.add(s); } } P.group.add(P.glow);
    // 빛: 그림자를 드리우는 빛 하나 + 반구
    P.sun = new THREE.DirectionalLight('#fff', 3); P.sun.castShadow = quality > 0; P.sun.shadow.mapSize.setScalar(quality > 1 ? 2048 : 1024); P.sun.shadow.bias = -0.0003; P.sun.shadow.normalBias = 0.014; P.sun.shadow.radius = 2.2; P.group.add(P.sun, P.sun.target);
    P.hemi = new THREE.HemisphereLight('#fff', '#444', 0); P.group.add(P.hemi);
    return P;
  }
  skyTex(t) { this.skies ||= {}; return (this.skies[t] ||= loadTex(this.base + `sky_${t}.webp`, { repeatX: true, aniso: 2 })); }

  // 시간대 바꾸기. scene.environment(비치는 빛)도 새로 만듦
  async setTime(name, renderer, scene) {
    this.next = name; const T = TIMES[name], u = this.u, d = dirOf(...this.head.suns[name]), kd = T.key ? dirOf(...this.head.suns.night) : d, tex = await this.skyTex(name); if (this.next !== name) return this; this.time = name; this.T = T;
    u.uSun.value.copy(d); u.uSunC.value.set(T.sun).multiplyScalar(T.sunI); u.uKeyC.value.set(T.key || '#000').multiplyScalar(T.keyI || 0); u.uSky.value.setRGB(...T.sky).multiplyScalar(Math.PI * 0.72); u.uGnd.value.setRGB(...T.gnd).multiplyScalar(Math.PI * 0.72); u.uFog.value.set(T.fog); u.uSel.value.set(...T.sel); u.uFogD.value = T.fogD; u.uLamp.value = T.lamp; u.uLed.value = T.led;
    this.sky.material.uniforms.tMap.value = tex; this.sky.material.uniforms.uGain.value = T.skyGain; this.glow.visible = T.lamp > 0.5; this.sun.color.set(T.key || T.sun); this.sun.intensity = T.key ? T.keyI : T.sunI; this.sunDir = kd; this.follow(this.focus || V(0, 0, 0), this.span || 12);
    if (renderer) { renderer.toneMapping = TONE; renderer.toneMappingExposure = T.exp; if (scene) { scene.environment = this.env[name] ||= this.makeEnv(renderer, tex, T, d); scene.environmentIntensity = T.env; } }
    return this;
  }
  makeEnv(renderer, tex, T, d) {
    const s = new THREE.Scene(), sky = this.sky.clone(); sky.material = this.sky.material.clone(); sky.material.uniforms.tMap.value = tex; sky.material.uniforms.uGain.value = 1; s.add(sky);
    // 하늘 그림은 어두운 편이라 색 보정으로 밝기를 맞춤: 반구 빛과 같은 크기의 껍질을 덧씌움
    const g = new THREE.SphereGeometry(40, 32, 20), n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const y = g.attributes.position.getY(i) / 40, k = THREE.MathUtils.smoothstep(y, -0.05, 0.05), up = Math.max(0, y); for (let j = 0; j < 3; j++) c[i * 3 + j] = T.gnd[j] * 0.72 * (1 - k) + T.sky[j] * 0.72 * k * (1.12 - 0.3 * up); } g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    s.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }))); sky.visible = false;
    if (T.lamp > 0.5) for (const [x, y, h] of this.head.towers) { const p = V(x, h, -y).normalize().multiplyScalar(30), m = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.8), new THREE.MeshBasicMaterial({ color: new THREE.Color(26, 27, 29), side: THREE.DoubleSide })); m.position.copy(p); m.lookAt(0, 0, 0); s.add(m); }
    else { const m = new THREE.Mesh(new THREE.SphereGeometry(1.4, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(T.sun).multiplyScalar(30) })); m.position.copy(d).multiplyScalar(30); s.add(m); }
    // 관중석 띠가 비침
    const st = new THREE.Mesh(new THREE.CylinderGeometry(26, 26, 9, 24, 1, true, -Math.PI * 0.15, Math.PI * 1.1), new THREE.MeshBasicMaterial({ color: new THREE.Color(...T.sky).multiplyScalar(0.28), side: THREE.BackSide })); st.position.y = 3; s.add(st);
    const pm = new THREE.PMREMGenerator(renderer), tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; const t = pm.fromScene(s, 0.03).texture; renderer.toneMapping = tm; pm.dispose(); return t;
  }
  // 그림자를 볼 곳(three 좌표)과 넓이(m)
  follow(p, span = 12) {
    this.focus = p.clone ? p.clone() : V(...p); this.span = span; const c = this.sun.shadow.camera, m = this.sun.shadow.mapSize.x, tx = (span * 2) / m;
    if (c.right !== span) { c.left = -span; c.right = span; c.top = span; c.bottom = -span; c.near = 1; c.far = 90; c.updateProjectionMatrix(); }
    // 그림자 칸에 맞춰 옮겨 떨림을 막음
    const d = this.sunDir || V(0, 1, 0), r = V(0, 1, 0).cross(d).normalize(), up = V().crossVectors(d, r), q = this.focus, a = Math.round(q.dot(r) / tx) * tx, b = Math.round(q.dot(up) / tx) * tx, e = q.dot(d); this.sun.target.position.copy(r.clone().multiplyScalar(a).addScaledVector(up, b).addScaledVector(d, e)); this.sun.position.copy(this.sun.target.position).addScaledVector(d, 45); this.sun.target.updateMatrixWorld();
  }
  // 가볍게: 비스듬히 멀어지는 땅과 의자의 무늬를 읽는 횟수를 줄임(올려 둔 그림은 그대로 두고 읽는 법만 바꿈)
  lite(v, r) {
    this.fans?.lite(v); const gl = r.getContext(), x = gl.getExtension('EXT_texture_filter_anisotropic'), n = v ? 2 : this.quality > 1 ? 8 : 4; if (!x) return;
    for (const t of [...this.turf.sharp, this.seat.material.uniforms.tMap.value]) { t.anisotropy = n; const w = r.properties.get(t).__webglTexture; if (w) { r.state.bindTexture(gl.TEXTURE_2D, w); gl.texParameterf(gl.TEXTURE_2D, x.TEXTURE_MAX_ANISOTROPY_EXT, n); } }
  }
  // 맞붙는 두 구단의 색과 이름을 관중과 띠 전광판에 옮김
  clubs(home, away) {
    const far = home.land || null; this.ribbon_?.draw(home.name, away.name, far); if (this.ads && (this.far_ || null) !== far) { this.far_ = far; const u = this.ads.material.uniforms.tMap, k = this.quality > 0 ? 1 : 0.5; u.value.dispose(); u.value = adsTexture(k, far); }
    this.fans?.colors(home.c, away.c);
  }
  // 멀리서 당겨 찍을수록 뒤쪽 관중석의 초점이 흐려짐(중계 카메라처럼). 화각이 넓으면 또렷함
  lens(cam) { this.u.uSoft.value = Math.max(0, Math.min(1.6, (cam.projectionMatrix.elements[5] - 2.1) * 0.72)); }
  update(dt) { this.u.uT.value += dt; this.fans?.update(dt); }
}
