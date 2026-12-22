// 재질: 피부(빛 번짐)·유니폼과 장비(팀 색 물들이기, 이름·번호 붙이기)
import * as THREE from 'three';

const C = (h) => new THREE.Color(h);
// 이름·번호 그림(1024×512) 안의 자리: 앞판, 등판, 모자, 소매
const RECTS = 'const vec4 RC[5]=vec4[5](vec4(0.),vec4(0.,.5,.5,.5),vec4(.5,0.,.5,1.),vec4(0.,.21875,.1875,.28125),vec4(.1875,.125,.1875,.375));';

const vHead = `
attribute vec3 aDec; attribute vec4 aTag;
varying vec2 vDq; varying float vLimb; flat varying float vReg; flat varying float vTag; uniform float uFlip;`;
const vMain = `vReg=aDec.z; vTag=aTag.x; vLimb=aTag.y/255.; vDq=vec2(uFlip>.5?1.-aDec.x:aDec.x,aDec.y);`;

const normalPart = `
#ifdef USE_NORMALMAP_TANGENTSPACE
  vec3 mapN=vec3(tn.xy*2.-1.,0.); mapN.xy*=normalScale; mapN.z=sqrt(max(0.,1.-dot(mapN.xy,mapN.xy)));
  EXTRA_N
  normal=normalize(tbn*mapN);
#endif`;

function patch(mat, o) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, o.uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + vHead).replace('#include <uv_vertex>', '#include <uv_vertex>\n' + vMain);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\n' + o.head)
      .replace('#include <map_fragment>', o.map)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(rgh*roughness,.04,1.);')
      .replace('#include <normal_fragment_maps>', normalPart.replace('EXTRA_N', o.extraN || ''))
      .replace('#include <lights_physical_pars_fragment>', o.lights || '#include <lights_physical_pars_fragment>');
    if (o.after) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', o.after + '\n#include <opaque_fragment>');
  };
  mat.customProgramCacheKey = () => o.key;
  return mat;
}

const cloth = (() => { // 유니폼 짜임(그물눈) 결: 작은 타일 노멀
  let t = null;
  return () => {
    if (t) return t;
    const n = 64, d = new Uint8Array(n * n * 4), h = (x, y) => { const u = (x / n) * 8, v = (y / n) * 8, a = Math.sin(Math.PI * 2 * (u + 0.5 * Math.floor(v % 2))), b = Math.sin(Math.PI * 2 * v); return 0.5 * a * a * 0.6 + b * b * 0.5; };
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const gx = h(x + 1, y) - h(x - 1, y), gy = h(x, y + 1) - h(x, y - 1), o = (y * n + x) * 4; d[o] = 128 - gx * 150; d[o + 1] = 128 - gy * 150; d[o + 2] = 255; d[o + 3] = 255; }
    t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
  };
})();

// 1인칭: 눈에 너무 가까이 온 내 팔과 장비는 점점이 비쳐 보이게 해서 앞을 가리지 않게 함
// uFade: 내 몸 가까이로 카메라가 지나갈 때 몸을 점점이 지움. uFp: 1인칭에서 눈에 너무 가까운 팔을 지움
const NEAR = 'float ign=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); if(ign>=uFade) discard; if(uFp>.5){ float nd=length(vViewPosition); if(nd<.25&&ign>smoothstep(.13,.25,nd)) discard; }';
export function kitMaterial(tex, look, fine) {
  const u = { uMain: { value: C(look.main) }, uAcc: { value: C(look.accent) }, uJer: { value: C(look.jersey) }, uPan: { value: C(look.pants) }, uDecal: { value: look.decal || null }, uFlip: { value: look.flip ? 1 : 0 }, uDirt: { value: 0 }, uFp: { value: 0 }, uFade: { value: 1.1 }, uWeave: { value: cloth() } };
  const m = new THREE.MeshStandardMaterial({ map: tex.c, normalMap: tex.n, roughness: 1, metalness: 0, envMapIntensity: 1 });
  m.userData.u = u;
  return patch(m, {
    key: 'kit' + (fine ? 1 : 0), uniforms: u,
    head: `uniform vec3 uMain,uAcc,uJer,uPan; uniform sampler2D uDecal,uWeave; uniform float uDirt,uFp,uFade; varying float vLimb; varying vec2 vDq; flat varying float vReg; flat varying float vTag;
${RECTS}`,
    map: `
  ${NEAR}
  if(uFp>.5&&vTag>.5&&vLimb<(vTag>1.5?.74:.55)) discard; // 1인칭에서는 팔다리만 남기고 몸통은 매끈하게 자름
  vec4 tc=texture2D(map,vMapUv), tn=texture2D(normalMap,vNormalMapUv);
  vec3 alb=tc.rgb; float rgh=tn.b;
  float wear=vTag>.5?1.:0.;
  alb*=vTag>1.5?uPan:(vTag>.5?uJer:vec3(1.));
  float sh=dot(tc.rgb,vec3(.33));
  // 물들일 곳은 옷감 색 대신 팀 색
  alb=mix(alb,uMain*(vTag>.5?tc.rgb*1.06:tc.rgb),tc.a); alb=mix(alb,uAcc*tc.rgb,tn.a);
  vec4 rc=RC[int(vReg+.5)]; vec2 dq=clamp(vDq,0.,1.);
  vec4 dc=texture2D(uDecal,rc.xy+dq*rc.zw); float dk=(vReg>.5&&all(equal(dq,vDq)))?1.:0.;
  alb=mix(alb,vec3(0.),dc.a*dk)+dc.rgb*sh*1.06*dk; rgh=mix(rgh,.62,dc.a*dk);
  diffuseColor.rgb*=alb; if(uFp>.5&&!gl_FrontFacing) diffuseColor.rgb*=.3;`,
    extraN: fine ? `if(vTag>.5){ float df=1.-smoothstep(2.5,7.,length(vViewPosition)); if(df>0.) mapN.xy+=(texture2D(uWeave,vNormalMapUv*190.).xy*2.-1.)*.30*df*(1.-dc.a*dk); }` : '',
    after: 'if(vTag>.5){ float fz=pow(1.-saturate(dot(geometryNormal,geometryViewDir)),4.); outgoingLight+=diffuseColor.rgb*reflectedLight.indirectDiffuse*fz*.35/max(diffuseColor.rgb,vec3(.05)); }',
  });
}

export function skinMaterial(tex, look, fine) {
  const u = {
    uTone: { value: C(look.tone || '#ffffff') }, uFlip: { value: 0 }, uFp: { value: 0 }, uFade: { value: 1.1 }, uSleeve: { value: look.sleeve ?? 0 }, uGlove: { value: look.batGloves ? 0.715 : 2 }, uBand: { value: new THREE.Vector2(...(look.band || [2, 2])) },
    uUnder: { value: C(look.under || look.main) }, uGc: { value: C(look.gloveMain || look.main) }, uGd: { value: C(look.gloveDark || '#16181c') }, uBc: { value: C(look.bandColor || look.accent) },
  };
  const m = new THREE.MeshStandardMaterial({ map: tex.c, normalMap: tex.n, roughness: 1, metalness: 0, envMapIntensity: 1 });
  m.userData.u = u;
  const L = THREE.ShaderChunk.lights_physical_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;', `
	float ndl = dot( geometryNormal, directLight.direction ); vec3 wr = vec3(.42,.17,.10)*sssK;
	vec3 irrS = saturate((ndl+wr)/((1.+wr)*(1.+wr))) * directLight.color; vec3 irradiance = dotNL * directLight.color;`)
    .replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );', 'reflectedLight.directDiffuse += irrS * BRDF_Lambert( material.diffuseColor );');
  return patch(m, {
    key: 'skin' + (fine ? 1 : 0), uniforms: u, lights: L,
    head: `uniform vec3 uTone,uUnder,uGc,uGd,uBc; uniform float uSleeve,uGlove,uFp,uFade; uniform vec2 uBand; varying vec2 vDq; flat varying float vReg; flat varying float vTag; float sssK=1.;`,
    map: `
  ${NEAR}
  vec4 tc=texture2D(map,vMapUv), tn=texture2D(normalMap,vNormalMapUv);
  vec3 alb=tc.rgb*uTone; float rgh=tn.b, t=tc.a; sssK=tn.a; float flatN=0.;
  float sh=clamp(dot(tc.rgb,vec3(.4,.4,.2))*2.6,.25,1.15);
  float hand=smoothstep(uGlove-.0015,uGlove+.0015,t), slv=t>.05?1.-smoothstep(uSleeve-.0015,uSleeve+.0015,t):0., bnd=smoothstep(uBand.x-.0015,uBand.x+.0015,t)*(1.-smoothstep(uBand.y-.0015,uBand.y+.0015,t));
  float und=t<.05?smoothstep(.014,.030,t):0.;
  if(t<.01) sssK*=1.; else if(hand<.5) sssK=1.;
  alb=mix(alb,uUnder*sh,max(slv,und)); alb=mix(alb,uBc*sh,bnd); alb=mix(alb,mix(uGd,uGc,tn.a)*sh,hand);
  float cv=max(max(slv,und),max(bnd,hand)); rgh=mix(rgh,mix(.88,.55,hand),cv); flatN=cv*(1.-hand*.5); sssK*=1.-cv;
  diffuseColor.rgb*=alb;`,
    extraN: 'mapN.xy*=1.-flatN*.7;',
  });
}
