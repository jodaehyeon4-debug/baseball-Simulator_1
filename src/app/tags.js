// 야구장 위에 띄우는 글자표(이름표, 짚어 주기, 판정). 화면을 당기거나 휴대폰으로 봐도 글자 크기가 비슷하게 유지됨
import * as THREE from 'three';

const FONT = { name: '800 46px SUIT, "Noto Sans KR", sans-serif', call: '400 54px "Black Han Sans", SUIT, sans-serif' };
const EDGE = { ok: '#2fb573', no: '#e0453c', cue: '#ff8b2c' };
const BASE = Math.tan((25 * Math.PI) / 180);
export const tagFonts = () => Promise.all(Object.values(FONT).map((f) => document.fonts?.load(f, '가나다 123'))).catch(() => {});

function plate(text, { font, color, edge, size, order }) {
  const c = document.createElement('canvas'), g = c.getContext('2d'); g.font = font;
  const w = Math.ceil(g.measureText(text).width) + 64, h = 84; c.width = w; c.height = h;
  g.fillStyle = 'rgba(10,20,36,.88)'; g.fillRect(0, 0, w, h); if (edge) { g.fillStyle = edge; g.fillRect(0, 0, 12, h); }
  g.font = font; g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2 + (edge ? 5 : 0), h / 2 + 3);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, transparent: true, sizeAttenuation: false, toneMapped: false })); s.renderOrder = order;
  s.onBeforeRender = (r, scene, cam) => {
    const t = Math.tan((cam.fov * Math.PI) / 360), k = Math.min(size * (t / BASE) * Math.min(1, 0.45 + cam.aspect * 0.4), (1.8 * t * cam.aspect * h) / w);   // 좁은 화면에서는 폭을 넘지 않게
    s.scale.set((k * w) / h, k, 1); s.updateMatrixWorld();
  };
  return s;
}
export const labelSprite = (text, color = '#f6f3ea') => plate(text, { font: FONT.name, color, size: 0.036, order: 10 });
// ok: 맞음(초록) · 틀림(빨강) · null이면 "여기를 보세요"(주황)
export const callSprite = (text, ok) => plate(text, { font: FONT.call, color: '#f6f3ea', edge: ok == null ? EDGE.cue : ok ? EDGE.ok : EDGE.no, size: 0.052, order: 20 });
