// 홈 바로 뒤 담장에 붙은 광고판. 투수 쪽에서 던지는 장면을 볼 때 화면 한가운데에 오는 자리라, 빈 담장으로 두지 않는다.
import * as THREE from 'three';

// 왼쪽부터 놓을 광고(담장 그림의 몇째 칸). 공이 묻히지 않게 가운데는 어두운 판
// 홈에서 담장 안쪽 면까지의 거리. 홈 바로 뒤(0°)에서 옆으로 5°마다 잰 값이고 양쪽이 같음
const WALL = [14.32, 14.09, 13.98, 13.97, 13.85, 13.69, 13.63, 13.67, 13.68, 13.79, 13.79], wall = (d) => { const k = Math.min(9, Math.floor(d / 5)); return WALL[k] + (WALL[k + 1] - WALL[k]) * (d / 5 - k); };
const ORDER = [3, 5, 0, 1, 4, 2], H = 0.92, W = H * 7.3, LOW = 0.27, OUT = 0.07;
export function backstop(map, u, vert, frag) {
  // 1루 쪽에서 3루 쪽으로, 담장을 따라 잰 거리마다의 자리
  const L = []; let s = 0; for (let a = -90; a >= -180; a -= 0.5) { const t = (a * Math.PI) / 180, c = Math.cos(t), y = Math.sin(t), r = wall(Math.abs(a + 135)) - OUT, q = [r * c, r * y]; if (L.length) s += Math.hypot(q[0] - L.at(-1)[0], q[1] - L.at(-1)[1]); L.push([...q, s]); }
  const mid = s / 2, at = (d) => { let i = 1; while (i < L.length - 1 && L[i][2] < d) i++; const [a, b] = [L[i - 1], L[i]], k = (d - a[2]) / (b[2] - a[2]); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, b[0] - a[0], b[1] - a[1]]; };
  const P = [], N = [], T = [], C = [], A = [], I = [], n = 8; ORDER.forEach((v, j) => { for (let i = 0; i <= n; i++) { const [x, y, dx, dy] = at(mid + (j - ORDER.length / 2 + i / n) * W), l = Math.hypot(dx, dy); for (const up of [0, 1]) { P.push(x, LOW + up * H, -y); N.push(-dy / l * -1, 0, -dx / l * -1); T.push((v + i / n) / 6, 0.5 + up * 0.5); C.push(1, 1, 1); A.push(0.62, 0, 0, 0.8); } if (i < n) { const k = P.length / 3 - 2; I.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); } } });
  const g = new THREE.BufferGeometry(), set = (k, a, o) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, o)); set('position', P, 3); set('normal', N, 3); set('uv', T, 2); set('color', C, 3); set('aLit', A, 4); g.setIndex(I);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, vertexColors: true, side: THREE.DoubleSide, uniforms: { ...u, tMap: map, tNoise: { value: null } } })); m.name = 'park-boards'; m.matrixAutoUpdate = false; return m;
}
