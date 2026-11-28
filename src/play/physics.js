// 야구공 물리엔진 — 중력·공기저항·회전(마그누스), 땅에 튐·구름, 담장·파울폴·베이스·백스톱 그물
// 엔진 좌표: x=1루 쪽, y=3루 쪽, h=위(미터, 초). 공 중심 높이가 반지름(R)이면 땅에 닿은 것.
import { BASE, BASES, POLES, WALL_H, FOUL_WALL_H, wallRadius, perimeterRadius, isFair, surfaceAt } from './field.js';

export const G = 9.81;
export const R = 0.0366;
const MASS = 0.145, AREA = Math.PI * R * R, RHO = 1.2, CD = 0.35;
const KD = (0.5 * RHO * CD * AREA) / MASS;
const KM = (0.5 * RHO * AREA) / MASS;
const RPM = (2 * Math.PI) / 60;

// 땅 종류별: 반발(e), 튈 때 잃는 수평 속도 비율, 구를 때 마찰 계수
export const SURFACE = {
  grass: { e: 0.42, impact: 0.30, roll: 0.17 },
  dirt: { e: 0.48, impact: 0.20, roll: 0.12 },
  track: { e: 0.45, impact: 0.25, roll: 0.15 },
  outside: { e: 0.55, impact: 0.20, roll: 0.20 },
};

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const deg = (r) => (r * 180) / Math.PI;

function airAccel(v, spin) {
  const s = len(v);
  let a = [0, 0, -G];
  if (s > 1e-6) {
    a = add(a, mul(v, -KD * s));
    const vh = mul(v, 1 / s);
    const along = spin[0] * vh[0] + spin[1] * vh[1] + spin[2] * vh[2];
    const perp = add(spin, mul(vh, -along));              // 진행 방향 축(자이로) 성분은 휘게 하지 않음
    const w = len(perp);
    if (w > 1e-6) {
      const S = (R * w) / s;
      const cl = 1 / (2.32 + 0.4 / S);
      const dir = cross(perp, v);
      const dl = len(dir);
      if (dl > 1e-9) a = add(a, mul(dir, (KM * cl * s * s) / dl));
    }
  }
  return a;
}

/**
 * 공 한 번 굴려 보기.
 * opts: spin([wx,wy,wh] rad/s), dt, maxT, stopWhen(state)→bool(수비수가 닿음 등), sampleHz, airOnly(땅 무시)
 * 돌려줌: { samples:[{t,x,y,h}], events:{ firstLand, bounces, passedBase, hitBase, hitPole, wall, overFence, outOfPlay, settled, stopped }, end }
 */
export function simulate(p0, v0, opts = {}) {
  const dt = opts.dt ?? 1 / 240;
  const maxT = opts.maxT ?? 15;
  const sampleEvery = 1 / (opts.sampleHz ?? 120);
  let p = [...p0], v = [...v0], spin = opts.spin ? [...opts.spin] : [0, 0, 0];
  let t = 0, nextSample = 0, rolling = false, landed = false;
  let turn = (spin[2] || 0) * 0.004;               // 옆회전(세로축) → 땅에서 휘는 정도(rad/s)
  const samples = [];
  const ev = { bounces: [] };
  const passed = { '1B': false, '3B': false };
  const push = () => samples.push({ t, x: p[0], y: p[1], h: p[2] });
  push();

  while (t < maxT) {
    const prev = [...p];
    if (!rolling) {
      const a = airAccel(v, spin);
      v = add(v, mul(a, dt));
      p = add(p, mul(v, dt));
      spin = mul(spin, 1 - 0.02 * dt);            // 회전은 천천히 줄어듦
    } else {
      const surf = SURFACE[surfaceAt(p[0], p[1])];
      const sp = Math.hypot(v[0], v[1]);
      const dec = surf.roll * G * dt + KD * sp * sp * dt;
      if (sp <= dec || sp < 0.05) {
        v = [0, 0, 0];
        ev.settled = { t, x: p[0], y: p[1] };
        break;
      }
      const k = (sp - dec) / sp;
      const c = Math.cos(turn * dt), sn = Math.sin(turn * dt);
      v = [(v[0] * c - v[1] * sn) * k, (v[0] * sn + v[1] * c) * k, 0];
      turn *= 1 - 1.2 * dt;                        // 휘는 힘은 점점 줄어듦
      p = add(p, mul(v, dt));
      p[2] = R;
    }
    t += dt;

    if (!opts.airOnly) {
      // 땅
      if (!rolling && p[2] <= R && v[2] < 0) {
        const kind = surfaceAt(p[0], p[1]);
        const surf = SURFACE[kind];
        p[2] = R;
        if (!landed) { landed = true; ev.firstLand = { t, x: p[0], y: p[1], surface: kind }; }
        if (-v[2] > 1.0) {
          ev.bounces.push({ t, x: p[0], y: p[1], surface: kind, speed: -v[2] });
          // 튈 때 옆회전만큼 방향이 꺾임
          const kick = turn * 0.08, c = Math.cos(kick), sn = Math.sin(kick);
          const vx = v[0] * c - v[1] * sn, vy = v[0] * sn + v[1] * c;
          v = [vx * (1 - surf.impact), vy * (1 - surf.impact), -v[2] * surf.e];
          spin = mul(spin, 0.5);
        } else {
          rolling = true;
          v[2] = 0;
          spin = [0, 0, 0];
        }
      }
      // 1·3루를 지남(땅에 한 번 닿은 뒤) — 지날 때 페어/파울 쪽
      if (landed) {
        if (!passed['1B'] && prev[0] < BASE && p[0] >= BASE && Math.abs(p[1]) < 6) {
          passed['1B'] = true;
          ev.passedBase = ev.passedBase || { base: '1B', side: p[1] >= 0 ? 'fair' : 'foul', t };
        }
        if (!passed['3B'] && prev[1] < BASE && p[1] >= BASE && Math.abs(p[0]) < 6) {
          passed['3B'] = true;
          ev.passedBase = ev.passedBase || { base: '3B', side: p[0] >= 0 ? 'fair' : 'foul', t };
        }
      }
      // 베이스에 맞음(1·3루, 높이 7.6cm)
      if (!ev.hitBase && p[2] < 0.076 + R) {
        for (const name of ['1B', '3B']) {
          const b = BASES[name];
          if (Math.abs(p[0] - b.x) < 0.19 + R && Math.abs(p[1] - b.y) < 0.19 + R) {
            ev.hitBase = { base: name, t, x: p[0], y: p[1] };
            const sp = Math.hypot(v[0], v[1]);
            const ang = Math.atan2(v[1], v[0]) + (name === '1B' ? 0.35 : -0.35);   // 바깥쪽으로 꺾임
            v = [Math.cos(ang) * sp * 0.75, Math.sin(ang) * sp * 0.75, Math.max(v[2], 0) + 1.2];
            rolling = false;
            p[2] = 0.076 + R + 0.001;
          }
        }
      }
      // 파울 폴
      for (const pole of POLES) {
        if (Math.hypot(p[0] - pole.x, p[1] - pole.y) < pole.r + R && p[2] < pole.h) {
          ev.hitPole = { t, x: p[0], y: p[1], h: p[2] };
          break;
        }
      }
      if (ev.hitPole) break;
      // 담장·관중석·그물
      const r = Math.hypot(p[0], p[1]);
      const fair = isFair(p[0], p[1]);
      const th = deg(Math.atan2(p[1], p[0]));
      if (fair && r >= wallRadius(th) - R) {
        if (p[2] < WALL_H) {
          const n = [p[0] / r, p[1] / r];
          const vn = v[0] * n[0] + v[1] * n[1];
          if (vn > 0) {
            v = [(v[0] - vn * n[0]) * 0.7 - vn * n[0] * 0.35, (v[1] - vn * n[1]) * 0.7 - vn * n[1] * 0.35, v[2] * 0.8];
            rolling = false;
            ev.wall = ev.wall || { t, x: p[0], y: p[1], h: p[2] };
          }
        } else {
          ev.overFence = { t, x: p[0], y: p[1], fair: true, bounced: landed };
          break;
        }
      } else if (!fair) {
        const P = perimeterRadius(p[0], p[1]);
        if (r >= P - R) {
          const behindHome = p[0] < 7 && p[1] < 7 && r < 20;
          const netTop = behindHome ? 11 : FOUL_WALL_H;
          if (p[2] < netTop) {
            const n = [p[0] / r, p[1] / r];
            const vn = v[0] * n[0] + v[1] * n[1];
            if (vn > 0) {
              const e = behindHome && p[2] > FOUL_WALL_H ? 0.1 : 0.3;     // 그물은 힘을 잘 빨아들임
              v = [(v[0] - vn * n[0]) * 0.6 - vn * n[0] * e, (v[1] - vn * n[1]) * 0.6 - vn * n[1] * e, v[2] * 0.6];
              rolling = false;
              ev.wall = ev.wall || { t, x: p[0], y: p[1], h: p[2], foul: true };
            }
          } else {
            ev.outOfPlay = { t, x: p[0], y: p[1] };
            break;
          }
        }
      }
    }

    const state = { t, p, v, rolling, landed };
    if (opts.stopWhen && opts.stopWhen(state)) { ev.stopped = { t, x: p[0], y: p[1], h: p[2] }; break; }
    if (opts.untilU !== undefined && (p[0] + p[1]) / Math.SQRT2 <= opts.untilU) break;
    if (t >= nextSample) { push(); nextSample += sampleEvery; }
  }
  push();
  return { samples, events: ev, end: { t, x: p[0], y: p[1], h: p[2] } };
}

// 한 순간의 위치(재생용 보간)
export function sampleAt(traj, t) {
  const s = traj.samples;
  if (t <= s[0].t) return s[0];
  if (t >= s[s.length - 1].t) return s[s.length - 1];
  let lo = 0, hi = s.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (s[m].t <= t) lo = m; else hi = m; }
  const k = (t - s[lo].t) / (s[hi].t - s[lo].t || 1);
  return { t, x: s[lo].x + (s[hi].x - s[lo].x) * k, y: s[lo].y + (s[hi].y - s[lo].y) * k, h: s[lo].h + (s[hi].h - s[lo].h) * k };
}

// 친 공 띄우기: 속도(m/s), 발사각(도), 방향(도: 0=1루 라인, 45=가운데, 90=3루 라인), 회전(rpm, +는 백스핀)
export const CONTACT = [0.42, 0.42, 0.9];
export function launch({ speed, angle, spray, rpm = 1800, from = CONTACT, sideSpin = 0 }) {
  const a = (angle * Math.PI) / 180, s = (spray * Math.PI) / 180;
  const d = [Math.cos(s), Math.sin(s), 0];
  const v = [d[0] * Math.cos(a) * speed, d[1] * Math.cos(a) * speed, Math.sin(a) * speed];
  const back = cross(d, [0, 0, 1]);                     // 백스핀 축
  const spin = add(mul(back, rpm * RPM), [0, 0, sideSpin * RPM]);
  return { p0: [...from], v0: v, spin };
}

// 투구: 출발점에서 목표점(홈플레이트 위 지점)에 닿는 처음 속도 찾기(공기저항·회전 포함 반복 계산)
export function aimPitch(from, to, speed, rpmBack = 2200) {
  const dist = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  let T = dist / speed;
  let v0 = [(to[0] - from[0]) / T, (to[1] - from[1]) / T, (to[2] - from[2]) / T + 0.5 * G * T];
  const dir = [to[0] - from[0], to[1] - from[1], 0];
  const dl = Math.hypot(dir[0], dir[1]);
  const spin = mul(cross([dir[0] / dl, dir[1] / dl, 0], [0, 0, 1]), rpmBack * RPM);
  const uTarget = (to[0] + to[1]) / Math.SQRT2;
  let traj;
  for (let i = 0; i < 6; i++) {
    traj = simulate(from, v0, { spin, airOnly: true, untilU: uTarget, maxT: 3 });
    const e = traj.end;
    const err = [to[0] - e.x, to[1] - e.y, to[2] - e.h];
    T = traj.end.t;
    v0 = add(v0, mul(err, 1 / T));
  }
  return { v0, spin, T };
}

// 시뮬레이션 사건 → 판정 엔진(fairFoul) 입력
export function fairFoulInput(events, extra = {}) {
  const b = {};
  if (events.hitPole) b.hitPole = true;
  if (events.overFence) b.overFence = [events.overFence.x, events.overFence.y];
  if (events.firstLand) b.firstLand = [events.firstLand.x, events.firstLand.y];
  if (events.hitBase) b.hitBase = true;
  if (events.passedBase) b.passedBase = events.passedBase.side;
  if (events.stopped && extra.touched) b.touchedAt = [events.stopped.x, events.stopped.y];
  if (events.settled) b.settled = [events.settled.x, events.settled.y];
  else if (events.wall && !b.settled) b.settled = [events.wall.x, events.wall.y];
  return b;
}

// 구종 회전으로 조준: spinFn(진행방향) → 회전 벡터. 같은 처음 속도로 회전 없이 던진 궤적(ghost)도 함께 돌려줌.
export function aimWithSpin(from, to, speed, spinFn) {
  const dist = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  let T = dist / speed;
  let v0 = [(to[0] - from[0]) / T, (to[1] - from[1]) / T, (to[2] - from[2]) / T + 0.5 * G * T];
  const uTarget = (to[0] + to[1]) / Math.SQRT2;
  let spin = spinFn(v0), traj;
  for (let i = 0; i < 7; i++) {
    spin = spinFn(v0);
    traj = simulate(from, v0, { spin, airOnly: true, untilU: uTarget, maxT: 3 });
    const e = traj.end;
    T = e.t;
    v0 = add(v0, mul([to[0] - e.x, to[1] - e.y, to[2] - e.h], 1 / T));
  }
  return { v0, spin, T };
}
