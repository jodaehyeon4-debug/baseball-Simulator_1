// 응원가를 소리로: 관중석의 합창과 북, 나팔을 표본 하나하나 셈해서 만든다. 녹음을 쓰지 않으므로 어떤 이름이라도 부를 수 있다.
// 한 사람의 목소리는 톱니파이고, 여러 사람을 겹친 뒤 글자마다 다른 입 모양(포먼트)으로 거른다. render는 조금씩 나누어 셈할 수 있는 제너레이터.
import { rng } from '../sim/base.js';

export const RATE = 22050;
const TAU = 2 * Math.PI, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), hz = (m) => 440 * 2 ** ((m - 69) / 12);
// 모음의 입 모양: 처음과 끝(ㅑ, ㅘ처럼 움직이는 모음). [F1, F2, F3]
const V = { a: [780, 1250, 2650], eo: [620, 1000, 2600], o: [460, 850, 2550], u: [360, 900, 2500], eu: [400, 1400, 2500], i: [310, 2250, 3000], e: [540, 1850, 2600] };
const VOW = [['a'], ['e'], ['i', 'a'], ['i', 'e'], ['eo'], ['e'], ['i', 'eo'], ['i', 'e'], ['o'], ['o', 'a'], ['o', 'e'], ['u', 'e'], ['i', 'o'], ['u'], ['u', 'eo'], ['u', 'e'], ['u', 'i'], ['i', 'u'], ['eu'], ['eu', 'i'], ['i']];
// 첫소리: 잡음의 높이, 길이(초), 세기, 목소리가 얼마나 죽는가. n: 콧소리
const g = { f: 1900, d: 0.03, a: 0.5, q: 0.1 }, d_ = { f: 3600, d: 0.025, a: 0.5, q: 0.1 }, b = { f: 900, d: 0.022, a: 0.5, q: 0.1 }, j = { f: 4300, d: 0.055, a: 0.6, q: 0.1 };
const CHO = [g, { ...g, a: 0.7 }, { n: 1, d: 0.06, f2: 1500 }, d_, { ...d_, a: 0.7 }, { l: 1, d: 0.05 }, { n: 1, d: 0.065, f2: 1000 }, b, { ...b, a: 0.7 }, { f: 6200, d: 0.085, a: 0.75, q: 0.05 }, { f: 6400, d: 0.1, a: 0.9, q: 0.05 }, { d: 0 }, j, { ...j, a: 0.8 }, { ...j, d: 0.09, a: 0.8 }, { ...g, d: 0.06, a: 0.7 }, { ...d_, d: 0.06, a: 0.7 }, { ...b, d: 0.06, a: 0.7 }, { f: 1500, d: 0.06, a: 0.45, q: 0.3 }];
const END = (x) => (!x ? null : [4, 5, 6].includes(x) ? 'n' : x === 16 || x === 10 ? 'm' : x === 21 ? 'ng' : x >= 8 && x <= 15 ? 'l' : 'k');
export const jamo = (c) => { const k = c.codePointAt(0) - 0xac00; if (k < 0 || k > 11171) return { cho: CHO[11], vow: VOW[0], end: null }; return { cho: CHO[Math.floor(k / 588)], vow: VOW[Math.floor((k % 588) / 28)], end: END(k % 28) }; };

const N = 64;                                                                      // 입 모양을 바꾸는 간격(표본)
const flat = (S) => [...S.sing.map((x) => ({ ...x, sing: true })), ...S.shout.map((x) => ({ ...x, midi: S.key + (x.k ? (x.k === x.n - 1 ? 3 : 6) : 5) }))].sort((a, q) => a.at - q.at);

// 입 모양의 흐름: 64표본마다 [F1, F2, F3, 목소리 세기, 콧소리, 잡음 세기, 잡음 높이, 음높이]
function track(S, len, spb, sr) {
  const n = Math.ceil(len / N), T = Array.from({ length: 8 }, () => new Float32Array(n)), L = flat(S); for (let i = 0; i < n; i++) { T[0][i] = 600; T[1][i] = 1200; T[2][i] = 2600; T[6][i] = 3000; T[7][i] = S.key; }
  L.forEach((x, q) => {
    const J = jamo(x.s), C = J.cho, t0 = x.at * spb, next = L[q + 1], t1 = Math.min(t0 + x.len * spb, next ? next.at * spb : Infinity), dur = t1 - t0, i0 = Math.round((t0 * sr) / N), i1 = Math.round((t1 * sr) / N), A = V[J.vow[0]], B = V[J.vow[1] || J.vow[0]], fin = J.end ? (J.end === 'k' ? 0.07 : clamp(dur * 0.3, 0.07, 0.22)) : 0;
    for (let i = i0; i < i1 && i < n; i++) {
      const t = Math.max(0, (i * N) / sr - t0), rest = dur - t, w = J.vow[1] ? clamp((t - C.d) / 0.09, 0, 1) : 1; let f = [0, 1, 2].map((k) => A[k] + (B[k] - A[k]) * w), a = Math.min(1, 0.35 + t / 0.05) * clamp(rest / 0.045, 0, 1), nas = 0, z = 0;
      if (t < C.d) { if (C.n) { f = [280, C.f2, 2300]; a *= 0.55; nas = 1; } else if (C.l) { f = [370, 1300, 2500]; a *= 0.6; } else { a *= C.q; z = C.a * Math.sqrt(Math.max(0, Math.sin((Math.PI * (t + 0.004)) / (C.d + 0.008)))); } }
      if (fin && rest < fin) { if (J.end === 'k') a = 0; else if (J.end === 'l') { f = [360, 1150, 2700]; a *= 0.7; } else { f = [280, { n: 1550, m: 1000, ng: 1900 }[J.end], 2350]; a *= 0.6; nas = 1; } }
      if (!x.sing) a *= 1.15; T[0][i] = f[0]; T[1][i] = f[1]; T[2][i] = f[2]; T[3][i] = a; T[4][i] = nas; T[5][i] = z; T[6][i] = C.f || 3000; T[7][i] = x.midi - (x.sing ? 0 : 3.5 * clamp(t / Math.max(dur, 0.1), 0, 1) * (x.k === x.n - 1 ? 1 : 0.2));
    }
    if (C.f && !C.n && t0 > 0.03) for (let i = Math.max(0, i0 - Math.round((0.03 * sr) / N)); i < i0; i++) T[3][i] *= 0.15;       // 터지는 소리 앞의 짧은 닫힘
  });
  for (const k of [0, 1, 2, 3, 7]) { const x = T[k], c = k === 7 ? 0.10 : k === 3 ? 0.30 : 0.18; let y = x[0]; for (let i = 0; i < n; i++) x[i] = y += (x[i] - y) * c * (k === 7 ? 1.6 : 1); }
  return T;
}
// 합창 한 무리. o: { up 몇 반음 위, k 입 크기, n 사람 수, gain, late 늦게 따라오는 만큼(초) }
function* choir(out, T, o, r, sr) {
  const len = out.length, dt = 1 / sr, P = Array.from({ length: o.n }, () => ({ p: r(), det: 2 ** (((r() + r() - 1) * 0.42) / 12), wob: r() * TAU, wf: 4.6 + r() * 1.6, late: Math.floor((r() * 0.05 * sr) / N), g: 0.6 + r() * 0.5, f: 0, a: 0 })), z = new Float32Array(8), nz = new Float32Array(2); let seed = Math.floor(r() * 2 ** 31) || 1;
  const G = [1, 0.62, 0.34], Q = [7, 9, 9], late = Math.floor(((o.late || 0) * sr) / N), m = T[0].length, K = new Float32Array(3), R = new Float32Array(3); let kn = 0, br = 0;
  for (let c = 0; c * N < len; c++) {
    const at = (k, back = 0) => T[k][(((c - late - back) % m) + m) % m], t = c * N * dt; for (let k = 0; k < 3; k++) { K[k] = Math.tan(Math.PI * Math.min(0.45, at(k) * o.k * dt)); R[k] = 1 / (at(4) && k ? 4 : Q[k]); } const na = at(5), nK = Math.tan(Math.PI * Math.min(0.45, at(6) * dt)), nasal = at(4) ? 0.35 : 1;
    for (const p of P) { p.f = hz(at(7, p.late) + o.up) * p.det * (1 + 0.007 * Math.sin(p.wob + p.wf * t * TAU)) * dt; p.a = at(3, p.late) * p.g; } const va = at(3);
    for (let i = c * N, e = Math.min(len, i + N); i < e; i++) {
      let x = 0; for (let q = 0; q < P.length; q++) { const p = P[q], f = p.f; let u = (p.p += f); if (u >= 1) u = p.p -= 1; let s = 2 * u - 1; if (u < f) { const w = 1 - u / f; s += w * w; } else if (u > 1 - f) { const w = 1 - (1 - u) / f; s -= w * w; } x += s * p.a; }
      seed = (seed * 48271) % 2147483647; const w = seed / 1073741824 - 1; x = x / P.length + w * va * 0.07; let y = 0;
      for (let k = 0; k < 3; k++) { const a = K[k], q = R[k], h = (x - (q + a) * z[k * 2] - z[k * 2 + 1]) / (1 + a * (a + q)), bp = a * h + z[k * 2]; z[k * 2] = a * h + bp; const lp = a * bp + z[k * 2 + 1]; z[k * 2 + 1] = a * bp + lp; y += bp * G[k] * (k ? nasal : 1); }
      kn += (na - kn) * 0.02; if (kn > 0.001) { const h = (w - (0.8 + nK) * nz[0] - nz[1]) / (1 + nK * (nK + 0.8)), bp = nK * h + nz[0]; nz[0] = nK * h + bp; const lp = nK * bp + nz[1]; nz[1] = nK * bp + lp; y += bp * kn * 0.35; }
      br += (y - br) * 0.72; out[i] += br * o.gain;
    }
    if (c % 48 === 47) yield;
  }
}
// ── 북과 박수, 나팔 ──
function drum(k, r, sr) {
  const T = { bass: 0.42, tom: 0.3, snare: 0.2, clap: 0.14, crash: 1.5 }[k], n = Math.floor(T * sr), x = new Float32Array(n), w = () => r() * 2 - 1;
  if (k === 'bass' || k === 'tom') { const f = k === 'bass' ? 62 : 118; let p = 0, l = 0; for (let i = 0; i < n; i++) { const t = i / sr; p += (f * (1 + 1.4 * Math.exp(-t / 0.018))) / sr; l += (w() - l) * 0.25; x[i] = Math.tanh(1.6 * Math.sin(TAU * p) * Math.exp(-t / (k === 'bass' ? 0.11 : 0.075))) + l * 0.8 * Math.exp(-t / 0.008); } }
  else if (k === 'snare') { let h = 0; for (let i = 0; i < n; i++) { const t = i / sr, q = w(); h += (q - h) * 0.5; x[i] = (q - h) * 0.9 * Math.exp(-t / 0.05) + 0.5 * Math.sin(TAU * 190 * t) * Math.exp(-t / 0.03); } }
  else if (k === 'clap') { for (let c = 0; c < 26; c++) { const at = Math.floor(Math.abs(r() + r() - 1) * 0.045 * sr), f = Math.tan((Math.PI * (900 + r() * 1700)) / sr), g_ = 0.12 + r() * 0.2; let a = 0, q = 0; for (let i = 0; at + i < n; i++) { const e = Math.exp(-i / sr / 0.005); if (e < 0.002) break; const h = (w() * e - (0.7 + f) * a - q) / (1 + f * (f + 0.7)), bp = f * h + a; a = f * h + bp; q += 2 * f * bp; x[at + i] += bp * g_ * 2.2; } } }
  else { let h = 0; for (let i = 0; i < n; i++) { const t = i / sr, q = w(); h += (q - h) * 0.6; x[i] = (q - h) * Math.exp(-t / 0.38) * Math.min(1, t / 0.002); } }
  return x;
}
function brass(out, at, len, midi, gain, sr, o = {}) {
  const n = Math.floor((len + 0.09) * sr), i0 = Math.floor(at * sr), L = out.length, f0 = hz(midi) / sr, p = [0.1, 0.45, 0.8], d = [0.997, 1, 1.0034]; let l = 0, l2 = 0;
  for (let i = 0; i < n; i++) { const t = i / sr, e = Math.min(1, t / 0.025) * (0.72 + 0.28 * Math.exp(-t / 0.12)) * clamp((len + 0.09 - t) / 0.09, 0, 1); let x = 0; for (let k = 0; k < 3; k++) { const f = f0 * d[k] * (1 - 0.03 * Math.exp(-t / 0.018)); let u = (p[k] += f); if (u >= 1) u = p[k] -= 1; let s = 2 * u - 1; if (u < f) { const w = 1 - u / f; s += w * w; } else if (u > 1 - f) { const w = 1 - (1 - u) / f; s -= w * w; } x += s; } const c = clamp(TAU * f0 * (o.dark ? 2.2 : 2.2 + 5 * e), 0, 0.8); l += (x / 3 - l) * c; l2 += (l - l2) * c; out[(i0 + i) % L] += l2 * e * gain; }
}

// 구장 오르간: 배음이 고른 소리가 살짝 떨림
function organ(out, at, len, midi, gain, sr) { const n = Math.floor((len + 0.05) * sr), i0 = Math.floor(at * sr), f = hz(midi) / sr, H = [[1, 1], [2, 0.7], [3, 0.35], [4, 0.4], [6, 0.16], [8, 0.14]].filter(([k]) => f * k < 0.45); for (let i = 0; i < n; i++) { const t = i / sr, e = Math.min(1, t / 0.006) * clamp((len + 0.05 - t) / 0.05, 0, 1), w = f * i + 0.0009 * hz(midi) / 40 * Math.sin(TAU * 6.2 * t); let x = 0; for (const [k, a] of H) x += a * Math.sin(TAU * k * w); out[(i0 + i) % out.length] += x * e * gain; } }

// 노래 한 바퀴(끝과 처음이 이어짐)를 만듦. 돌려줌: { data, sr, spb }
export function* render(S, { sr = RATE, people = 9 } = {}) {
  const spb = 60 / S.bpm, len = Math.round(S.beats * spb * sr), dry = new Float32Array(len), band = new Float32Array(len), r = rng(S.key * 977 + S.bpm), T = track(S, len, spb, sr); yield;
  if (!S.tune) { yield* choir(dry, T, { up: 0, k: 1, n: people, gain: 0.95 }, r, sr); yield* choir(dry, T, { up: 12, k: 1.18, n: Math.max(4, people - 3), gain: 0.62, late: 0.012 }, r, sr); yield* choir(dry, T, { up: 0, k: 1.07, n: Math.max(3, people >> 1), gain: 0.5, late: 0.034 }, r, sr); } else for (const x of S.tune) { organ(band, x.at * spb, x.len * spb, x.midi, x.low ? 0.05 : 0.13, sr); yield; }
  const D = {}; for (const h of S.hits) { const x = (D[h.k] ||= drum(h.k, r, sr)), i0 = Math.round(h.at * spb * sr), g_ = h.g * { bass: 0.85, tom: 0.5, snare: 0.3, clap: 0.55, crash: 0.16 }[h.k]; for (let i = 0; i < x.length; i++) band[(i0 + i) % len] += x[i] * g_; } yield;
  for (const x of S.sing) brass(band, x.at * spb, x.len * spb * 0.92, x.midi + 12, 0.17, sr); yield; for (const c of S.chords) for (let q = 0; q < 4; q += S.mood === 'grand' ? 2 : 1) { brass(band, (c.at + q) * spb, spb * (S.mood === 'grand' ? 1.7 : 0.55), c.root - (q % 2 ? 5 : 12) - (c.root > 63 ? 12 : 0), 0.34, sr, { dark: true }); if (q % 2) for (const m of c.notes) brass(band, (c.at + q) * spb, spb * 0.4, m, 0.07, sr); } yield;
  // 넓은 관중석이라 소리가 조금씩 늦게 겹쳐 들림
  let pd = 0, pb = 0; const rms = (x) => { let s = 0; for (let i = 0; i < len; i++) s += x[i] * x[i]; return Math.sqrt(s / len) || 1; }, kd = 0.17 / rms(dry), kb = 0.10 / rms(band), out = new Float32Array(len), tap = [[0, 1], [0.019, 0.5], [0.033, 0.42], [0.058, 0.3], [0.091, 0.2]].map(([t, a]) => [Math.round(t * sr), a]); let pk = 0;
  for (let i = 0; i < len; i++) { let v = 0; for (const [n, a] of tap) v += dry[(i - n + len) % len] * a; const x = v * kd * 0.62 + band[i] * kb + band[(i - tap[2][0] + len) % len] * kb * 0.25; pd += (x - pd) * 0.8; pb += (pd - pb) * 0.012; out[i] = Math.tanh((pd - pb) * 1.5); pk = Math.max(pk, Math.abs(out[i])); } for (let i = 0; i < len; i++) out[i] *= 0.92 / pk;
  return { data: out, sr, spb };
}
export const renderAll = (S, o) => { const G = render(S, o); let x; do x = G.next(); while (!x.done); return x.value; };
