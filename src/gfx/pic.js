// 그림 한 장을 있는 그대로 읽는다: 알파를 색에 곱하지 않고, 색을 바꾸지 않고, 위아래를 뒤집어 둔다(셰이더의 v가 아래에서 위로 가므로).
// 오래된 사파리(17 전)는 createImageBitmap의 선택 값을 몰라서 그림이 거꾸로 서므로 <img>로 읽고 뒤집기는 그래픽 카드에 올릴 때 한다.
import * as THREE from 'three';

const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent, ver = +(ua.match(/(?:iPhone|iPad|CPU) OS (\d+)_/)?.[1] || (/^((?!chrome|android).)*safari/i.test(ua) && ua.match(/Version\/(\d+)/)?.[1]) || 99);
const plain = typeof createImageBitmap === 'undefined' || ver < 17;

export async function picture(url, { flip = true, srgb = false, repeat = false, aniso = 1, nomip = false } = {}) {
  let t;
  if (plain) t = await new THREE.TextureLoader().loadAsync(url).catch(() => { throw new Error('못 읽음: ' + url); }), (t.flipY = flip);
  else { const r = await fetch(url); if (!r.ok) throw new Error('못 읽음: ' + url + ' ' + r.status); t = new THREE.Texture(await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: flip ? 'flipY' : 'none' })); t.flipY = false; }
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = aniso; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; if (nomip) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; } t.needsUpdate = true; return t;
}
