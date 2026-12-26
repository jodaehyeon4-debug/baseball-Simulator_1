// 색 보정: 화면에 내보내기 직전, 야구 중계 카메라처럼 색을 한 번 다듬는다. 따로 화면을 겹쳐 그리지 않으므로 느려지지 않음
import * as THREE from 'three';

const NAME = 'vec3 CustomToneMapping( vec3 color ) { return color; }', K = THREE.ShaderChunk;
// 형광빛이 도는 초록을 눌러 마른 풀빛으로, 어두운 곳은 더 깊고 푸르게, 밝은 곳은 따뜻하게
const GRADE = `vec3 CustomToneMapping( vec3 color ) {
  vec3 c = ACESFilmicToneMapping( color ); float g = max( 0., c.g - max( c.r, c.b ) ); c += g * vec3( .10, -.20, .03 );
  vec3 p = sqrt( clamp( c, 0., 1. ) ); p = mix( p, p * p * ( 3. - 2. * p ), .30 ); c = p * p;
  return c * mix( vec3( .93, .99, 1.09 ), vec3( 1.035, 1., .95 ), smoothstep( 0., .5, dot( c, vec3( .3, .6, .1 ) ) ) );
}`;
if (K.tonemapping_pars_fragment.includes(NAME)) K.tonemapping_pars_fragment = K.tonemapping_pars_fragment.replace(NAME, GRADE);
export const TONE = K.tonemapping_pars_fragment.includes(GRADE) ? THREE.CustomToneMapping : THREE.ACESFilmicToneMapping;
