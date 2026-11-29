// 화질 단계 — 웨일북(저사양 크롬북급)에서도 부드럽게 돌도록
// 주소에 ?q=low|mid|high 로 고정할 수 있고, 없으면 기기를 보고 고른 뒤 실제 초당 화면 수(fps)를 재서 자동으로 낮춤.
const KEY = 'bbsim.quality';

export const LEVELS = {
  high: { pixelRatio: 2, antialias: true, shadows: true, shadowSize: 2048, shadowEvery: 1, fpsCap: 0, anisotropy: 8, label: '높음' },
  mid: { pixelRatio: 1.5, antialias: true, shadows: true, shadowSize: 2048, shadowEvery: 2, fpsCap: 0, anisotropy: 8, label: '보통' },
  // 가볍게도 화질 하한을 지킴: 화면 해상도 그대로(1배), 계단 현상 없애기·그림자 유지 — 그림자는 3장마다 다시 그리고 초당 30장으로 고르게
  low: { pixelRatio: 1, antialias: true, shadows: true, shadowSize: 1024, shadowEvery: 3, fpsCap: 30, anisotropy: 4, label: '가볍게' },
};
const ORDER = ['high', 'mid', 'low'];

function stored() { try { return localStorage.getItem(KEY); } catch { return null; } }
export function remember(name) { try { localStorage.setItem(KEY, name); } catch { /* 저장 안 돼도 괜찮음 */ } }

export function pickQuality() {
  const q = new URLSearchParams(location.search).get('q');
  if (LEVELS[q]) return { name: q, fixed: true };
  const s = stored();
  if (LEVELS[s]) return { name: s, fixed: false };
  const ua = navigator.userAgent || '';
  const cores = navigator.hardwareConcurrency || 4;
  const mem = navigator.deviceMemory || 4;
  const touchSmall = Math.min(screen.width, screen.height) < 500;
  let name = 'high';
  if (/CrOS|Whale|Android/.test(ua) || cores <= 4 || mem <= 4) name = 'mid';
  if (cores <= 2 || mem <= 2 || touchSmall) name = 'low';
  return { name, fixed: false };
}

export const lower = (name) => ORDER[Math.min(ORDER.indexOf(name) + 1, ORDER.length - 1)];

// 초당 화면 수 재기: 3초 동안 평균이 기준보다 낮으면 onSlow 호출(한 단계 낮춤)
export class FpsWatch {
  constructor(onSlow) { this.onSlow = onSlow; this.reset(); }
  reset() { this.t = 0; this.n = 0; this.skip = 1.5; }
  tick(dt, target) {
    if (this.skip > 0) { this.skip -= dt; return; }          // 처음 불러온 직후는 건너뜀
    this.t += dt; this.n++;
    if (this.t >= 3) {
      const fps = this.n / this.t;
      this.last = fps;
      if (fps < target) this.onSlow(fps);
      this.reset();
      this.skip = 0;
    }
  }
}
