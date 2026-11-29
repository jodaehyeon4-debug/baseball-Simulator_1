// 힉스필드로 만든 음성·그림 목록(assets/media.json). 목록에 있는 파일만 불러서, 없는 파일 요청(404)을 만들지 않음
export const MEDIA = { voice: new Set(), art: new Set() };
export const mediaReady = fetch('./assets/media.json')
  .then((r) => (r.ok ? r.json() : {}))
  .then((m) => { for (const k of m.voice || []) MEDIA.voice.add(k); for (const k of m.art || []) MEDIA.art.add(k); })
  .catch(() => {});
