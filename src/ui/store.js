// 이 기기에만 남는 기록: 별, 설정, 내 선수, 경기 기록. 인터넷으로 보내지 않는다.
const KEY = 'my-baseball.1';
const BASE = () => ({
  star: {}, n: {}, last: null,
  opt: { level: 1, innings: 3, len: 9, arms: null, sfx: 0.8, tune: 0.4, voice: 0.9, crowd: 0.8, talk: 0.9, look: 'auto', film: true, sky: 'auto', backs: { pitch: true, bat: true } },
  me: { name: '', num: '', left: false, pos: 6 },
  rec: { g: 0, w: 0, l: 0, t: 0, pa: 0, ab: 0, h: 0, b2: 0, hr: 0, bb: 0, so: 0, rbi: 0, run: 0, sb: 0, outs: 0, k: 0, chance: 0, miss: 0 },
  ump: { g: 0, n: 0, ok: 0 },                                                      // 심판으로 뛴 경기 수, 판정 수, 맞은 수
  one: { g: 0, w: 0, l: 0, t: 0, ab: 0, h: 0, hr: 0, run: 0, sb: 0, outs: 0, k: 0, lost: 0 },   // 나 홀로 경기: 우리 팀이 친 것과 내가 던진 것(k 잡은 삼진, lost 내준 점수)
  solo: null,                                                                      // 하다가 멈춘 나 홀로 경기
  cars: Array(9).fill(null), slot: 0,                                              // 커리어 모드의 선수 칸 아홉 개(game/career.js)와 지금 키우는 칸. car는 지금 칸의 선수(아래 slots)
  fame: { ach: {}, hall: [] },                                                     // 여러 선수가 함께 모은 업적(처음 이룬 선수의 이름)과 명예의 전당
  best: {},
  fit: {},                                                                         // 이 기기에 맞는 그림 크기
});
const mix = (a, b) => { for (const k in a) if (b && b[k] !== undefined) a[k] = a[k] && typeof a[k] === 'object' && !Array.isArray(a[k]) ? (Object.keys(a[k]).length ? mix(a[k], b[k]) : { ...b[k] }) : b[k]; return a; };
// d.car로 지금 칸의 선수를 읽고 바꿈. 칸이 하나뿐이던 때의 선수는 1번 칸으로 옮김
const slots = (d, old) => { if (old && !d.cars.some(Boolean)) { d.cars[0] = old; d.slot = 0; } while (d.cars.length < 9) d.cars.push(null); if (!(d.slot >= 0 && d.slot < 9)) d.slot = 0; return Object.defineProperty(d, 'car', { get: () => d.cars[d.slot], set: (C) => { d.cars[d.slot] = C; }, enumerable: false }); };
// 이름은 유니폼에 새길 수 있게 다섯 글자까지, 글자와 숫자만
export const cleanName = (s) => [...String(s || '').replace(/[^\p{L}\p{N} ]/gu, '').trim()].slice(0, 5).join('');
export const cleanNum = (s) => { const n = String(s ?? '').replace(/\D/g, '').slice(0, 2); return n === '' ? '' : String(+n); };

export class Store {
  constructor() { let s = null; try { s = JSON.parse(localStorage.getItem(KEY)); } catch { /* 저장을 막아 둔 기기에서는 켜져 있는 동안만 기억함 */ } this.d = slots(mix(BASE(), s), s?.car); this.d.me.name = cleanName(this.d.me.name); this.d.me.num = cleanNum(this.d.me.num); }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.d)); } catch { /* 위와 같음 */ } }
  get opt() { return this.d.opt; }
  get me() { return this.d.me; }
  get rec() { return this.d.rec; }
  set(group, o) { Object.assign(this.d[group], o); this.save(); }
  star(id) { return this.d.star[id] ?? -1; }                                          // −1: 아직 안 해 봄
  // 상황 하나를 마침. 별은 가장 잘한 것만 남김
  done(id, r) { const D = this.d, was = this.star(id); D.n[id] = (D.n[id] || 0) + 1; D.star[id] = Math.max(was, r.stars); if (r.best && !(D.best[id]?.v >= r.best)) D.best[id] = { v: r.best }; D.last = id; this.save(); return r.stars > was; }
  sum(ids) { return ids.reduce((s, id) => s + Math.max(0, this.star(id)), 0); }
  match(r) { if (r.career) return; const R = this.d.rec, m = r.my, how = { win: 'w', walkoff: 'w', lose: 'l', tie: 't' }[r.res]; if (r.solo) { const O = this.d.one, B = r.sum.bat, A = r.sum.arm; O.g++; O[how]++; O.ab += B.ab; O.h += B.h; O.hr += B.hr; O.run += B.r; O.sb += B.sb; O.outs += A.o; O.k += A.k; O.lost += A.r; this.d.solo = null; return this.save(); } if (r.ump) { const U = this.d.ump; U.g++; U.n += m.n; U.ok += m.ok; return this.save(); } R.g++; R[how]++; for (const k in m) if (k in R) R[k] += m[k]; this.save(); }
  wipe() { const o = this.d.opt, m = this.d.me; this.d = slots(BASE()); this.d.opt = o; this.d.me = m; this.save(); }
}
