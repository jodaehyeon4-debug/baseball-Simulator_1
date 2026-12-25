// 커리어 모드의 기록 계산: 타율부터 wRC+와 WAR까지, 그리고 능력대로 경기를 셈하는 함수.
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(6.2832 * r());

export const lineOf = (arm) => (arm ? { g: 0, w: 0, l: 0, sv: 0, o: 0, h: 0, hr: 0, bb: 0, k: 0, r: 0 } : { g: 0, pa: 0, ab: 0, h: 0, b2: 0, b3: 0, hr: 0, rbi: 0, r: 0, bb: 0, so: 0, sb: 0 });
export const add = (a, b) => { for (const k in a) a[k] += b[k] || 0; return a; };
export const plus = (a, b) => add({ ...a }, b);
export const dot3 = (x) => x.toFixed(3).replace(/^0/, '');
export const avgOf = (s) => (s.ab ? s.h / s.ab : 0), obpOf = (s) => (s.pa ? (s.h + s.bb) / s.pa : 0), slgOf = (s) => (s.ab ? (s.h + s.b2 + 2 * s.b3 + 3 * s.hr) / s.ab : 0), opsOf = (s) => obpOf(s) + slgOf(s);
export const eraOf = (s) => (s.o ? (s.r * 27) / s.o : 0), whipOf = (s) => (s.o ? ((s.h + s.bb) * 3) / s.o : 0);
export const innOf = (o) => `${Math.floor(o / 3) || (o % 3 ? '' : 0)}${['', '⅓', '⅔'][o % 3]}`;

// 리그 평균: [퓨처스리그, 1군]. 평균인 선수를 많이 뛰게 해서 잰 값(test/honor.test.js가 확인)
export const LG = { woba: [0.318, 0.318], rpa: 0.118, scale: 1.2, ra: [4.5, 4.5], fip: [3.6, 3.6], rpw: 10 };
// 출루하는 방법마다 점수에 보탠 만큼 무게를 다르게 둔 출루율
export const wobaOf = (s) => (s.pa ? (0.69 * s.bb + 0.88 * (s.h - s.b2 - s.b3 - s.hr) + 1.25 * s.b2 + 1.59 * s.b3 + 2.05 * s.hr) / s.pa : 0);
// wRC+: 한 타석마다 만든 점수를 리그 평균과 견줌. 100이 평균이고 150이면 평균보다 50% 더 만든 것
export const wrcOf = (s, lvl = 1) => (s.pa ? Math.max(0, Math.round((((wobaOf(s) - LG.woba[lvl]) / LG.scale + LG.rpa) / LG.rpa) * 100)) : 0);
// FIP: 삼진, 볼넷, 홈런만으로 셈한 평균자책점. 수비수의 도움을 뺀 투수의 힘
export const fipOf = (s) => (s.o ? Math.max(0, ((13 * s.hr + 3 * s.bb - 2 * s.k) * 3) / s.o + LG.fip[1]) : 0);
// 수비가 어려운 자리일수록 더 쳐 줌(144경기에 몇 점)
const POSV = { 2: 9, 3: -9, 4: 2, 5: 2, 6: 6, 7: -6, 8: 2, 9: -6 };
// WAR: 언제든 데려올 수 있는 후보 선수 대신 내가 뛰어서 팀이 더 얻은 승리. glv: 수비 능력
export function warOf(s, { pos = 6, glv = 60, lvl = 1, start = false } = {}) {
  if (pos === 1) { if (!s.o) return 0; const inn = s.o / 3; return ((LG.ra[lvl] - (fipOf(s) * 0.5 + eraOf(s) * 0.5)) / 9 * inn) / LG.rpw + (start ? 0.11 : 0.05) * inn / 9; }
  if (!s.pa) return 0; const season = s.pa / 620; return ((wobaOf(s) - LG.woba[lvl]) / LG.scale * s.pa + s.sb * 0.18 + ((glv - 60) * 0.45 + (POSV[pos] || 0) + 20) * season) / LG.rpw;
}
export const one = (x) => (Math.abs(x) < 0.05 ? 0 : x).toFixed(1);

// 능력대로 n경기를 치름. X: { lv 리그의 수준, A 능력, pos, lvl, form, tired, trust, role, no 타순 }. each(한 경기의 기록): 경기마다 불림
export function sample(X, n, r, each) {
  const A = X.A, arm = X.pos === 1, S = lineOf(arm), lv = X.lv ?? (X.lvl ? 62 : 47), f = (X.form || 0) * 1.6 - Math.max(0, (X.tired || 0) - 55) * 0.08, d = (k) => (A[k] + f - lv) / 100;
  if (arm) {
    const role = X.role || 'mid', ip = role === 'start' ? 15 + d('sta') * 8 : 3.4, G = Math.floor((role === 'start' ? n / 5 : n * 0.42) + r()), kp = clamp(0.19 + d('brk') * 0.17 + d('vel') * 0.13, 0.08, 0.32), bb = clamp(0.088 - d('ctl') * 0.12, 0.04, 0.16), hp = clamp(0.262 - (d('brk') + d('vel') + d('ctl')) * 0.045, 0.2, 0.34), hrp = clamp(0.023 - (d('vel') + d('ctl')) * 0.012, 0.01, 0.05);
    for (let g = 0; g < G; g++) {
      const L = lineOf(true), lim = role === 'start' ? clamp(Math.round(ip + gauss(r) * 2.4), 6, 27) : 3; let b = 0; L.g = 1;
      for (let i = 0; L.o < lim && i < 45; i++) { const u = r(); if (u < kp) { L.k++; L.o++; } else if (u < kp + bb) { L.bb++; b++; } else if (u < kp + bb + hrp) { L.hr++; L.h++; L.r += b + 1; b = 0; } else if (u < kp + bb + hrp + hp * (1 - kp)) { L.h++; b++; if (b > 1 && r() < 0.52) { L.r++; b--; } } else { L.o++; if (b && r() < 0.13) { L.o++; b--; } } if (b > 3) { L.r++; b--; } if (L.o % 3 === 0 && u >= kp + bb + hrp + hp * (1 - kp)) b = 0; }
      const win = r(), good = L.r <= (role === 'start' ? 3 : 0); if (role === 'start') { if (good && win < 0.55) L.w++; else if (!good && win < 0.62) L.l++; } else if (role === 'close') { if (good && win < 0.62) L.sv++; else if (!good && win < 0.5) L.l++; } else if (win < 0.08) L.w++; else if (!good && win < 0.3) L.l++; add(S, L); each?.(L);
    } return S;
  }
  const late = X.lvl && (X.trust ?? 60) < 45 ? 0.55 : 1, N = Math.max(1, Math.round(n * late)), so = clamp(0.18 - d('con') * 0.18 - d('eye') * 0.07, 0.08, 0.32), bb = clamp(0.09 + d('eye') * 0.13, 0.035, 0.16), hr = clamp(0.021 + d('pow') * 0.095, 0.002, 0.062), avg = clamp(0.33 + d('con') * 0.09 + d('spd') * 0.04 + d('pow') * 0.02, 0.24, 0.385), no = X.no || 5;
  for (let g = 0; g < N; g++) {
    const L = lineOf(false), pa = late < 1 ? 3 : Math.floor(4.85 - 0.1 * no + r()); L.g = 1;
    for (let i = 0; i < pa; i++) { L.pa++; const u = r(); if (u < bb) { L.bb++; if (r() < 0.3) L.r++; continue; } L.ab++; if (u < bb + so) { L.so++; continue; } if (u < bb + so + hr) { L.h++; L.hr++; L.r++; L.rbi += 1 + (r() < 0.42 ? 1 : 0) + (r() < 0.16 ? 1 : 0); continue; } if (r() < avg * 0.94) { L.h++; const v = r(); if (v < 0.17 + d('pow') * 0.1) L.b2++; else if (v < 0.19 + d('spd') * 0.06) L.b3++; if (r() < (no < 3 ? 0.35 : 0.28)) L.r++; if (r() < (no > 2 && no < 6 ? 0.34 : 0.24)) L.rbi++; if (r() < clamp(0.07 + d('spd') * 0.55, 0, 0.4)) L.sb++; } else if (r() < 0.07) L.rbi++; }
    add(S, L); each?.(L);
  } return S;
}
