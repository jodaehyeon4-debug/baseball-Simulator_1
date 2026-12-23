// 야구공 물리엔진 — 중력·공기저항·회전(마그누스), 땅에 튐·구름, 담장·파울폴·베이스·백스톱 그물
// 엔진 좌표: x=1루 쪽, y=3루 쪽, h=위(미터, 초). 공 중심 높이가 반지름(R)이면 땅에 닿은 것.
import { BASE, BASES, POLES, WALL_H, FOUL_WALL_H, wallRadius, perimeterRadius, isFair, surfaceAt } from './field.js';

export const G = 9.81;
export const R = 0.0366;
const MASS = 0.145, AREA = Math.PI * R * R, RHO = 1.2, CD = 0.35;
const KD = (0.5 * RHO * CD * AREA) / MASS;
const KM = (0.5 * RHO * AREA) / MASS;
const RPM = (2 * Math.PI) / 60;

// 땅 종류별: 반발(e), 튈 때 마찰(mu, 회전 반영), impact(참고용 옛 값), 구를 때 마찰 계수
export const SURFACE = {
  grass: { e: 0.42, impact: 0.30, mu: 0.50, roll: 0.25 },
  dirt: { e: 0.48, impact: 0.20, mu: 0.38, roll: 0.12 },
  track: { e: 0.45, impact: 0.25, mu: 0.44, roll: 0.18 },
  outside: { e: 0.55, impact: 0.20, mu: 0.36, roll: 0.20 },
};

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const deg = (r) => (r * 180) / Math.PI;

// 공기 가속도(스칼라 계산 — 매 걸음 배열을 만들지 않아 저사양 기기에서도 빠름). out 배열에 써 넣음.
function airAccelInto(out, vx, vy, vz, wx, wy, wz) {
  let ax = 0, ay = 0, az = -G;
  const s = Math.sqrt(vx * vx + vy * vy + vz * vz);
  if (s > 1e-6) {
    const kd = -KD * s;
    ax += vx * kd; ay += vy * kd; az += vz * kd;
    const ix = vx / s, iy = vy / s, iz = vz / s;
    const along = wx * ix + wy * iy + wz * iz;
    const px = wx - ix * along, py = wy - iy * along, pz = wz - iz * along;   // 진행 방향 축(자이로) 성분은 휘게 하지 않음
    const w = Math.sqrt(px * px + py * py + pz * pz);
    if (w > 1e-6) {
      const S = (R * w) / s;
      const cl = 1 / (2.32 + 0.4 / S);
      const dx = py * vz - pz * vy, dy = pz * vx - px * vz, dz = px * vy - py * vx;
      const dl = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (dl > 1e-9) { const k = (KM * cl * s * s) / dl; ax += dx * k; ay += dy * k; az += dz * k; }
    }
  }
  out[0] = ax; out[1] = ay; out[2] = az;
}
function airAccel(v, spin) { const o = [0, 0, 0]; airAccelInto(o, v[0], v[1], v[2], spin[0], spin[1], spin[2]); return o; }
export { airAccel };

/**
 * 공 한 번 굴려 보기.
 * opts: spin([wx,wy,wh] rad/s), dt, maxT, stopWhen(state)→bool(수비수가 닿음 등), sampleHz, airOnly(땅 무시), untilU
 * 돌려줌: { samples:[{t,x,y,h}], events:{ firstLand, bounces, passedBase, hitBase, hitPole, wall, overFence, outOfPlay, settled, stopped }, end }
 * 적분: 공중은 반암시적 오일러(속도 먼저), 땅에 닿는 순간은 걸음 안에서 정확한 시각으로 되돌려 계산.
 * 튐: 반발(e) + 마찰 충격(회전 반영 — 역회전 공은 덜 나가고, 앞회전 공은 미끄러지듯 나감).
 */
export function simulate(p0, v0, opts = {}) {
  const dt = opts.dt ?? 1 / 240;
  const maxT = opts.maxT ?? 15;
  const sampleEvery = 1 / (opts.sampleHz ?? 120);
  const airOnly = !!opts.airOnly, stopWhen = opts.stopWhen, untilU = opts.untilU;
  let px = p0[0], py = p0[1], pz = p0[2], vx = v0[0], vy = v0[1], vz = v0[2];
  const sp0 = opts.spin || [0, 0, 0];
  let wx = sp0[0], wy = sp0[1], wz = sp0[2];
  let t = 0, nextSample = 0, landed = false;
  let rolling = !airOnly && pz <= R + 1e-6 && Math.abs(vz) < 0.5;   // 땅 위에서 굴러가며 시작
  if (rolling) { pz = R; vz = 0; }
  let turn = wz * 0.004;                            // 옆회전(세로축) → 땅에서 휘는 정도(rad/s)
  const spinKeep = 1 - 0.02 * dt;                   // 회전은 천천히 줄어듦
  const samples = [];
  const ev = { bounces: [] };
  let passed1 = false, passed3 = false;
  if (rolling) { landed = true; ev.firstLand = { t: 0, x: px, y: py, surface: surfaceAt(px, py) }; }
  const a = [0, 0, 0];
  // 너클볼 흔들림: 회전이 거의 없는 공은 실밥이 공기를 받는 방향이 바뀌며 옆·위아래로 흔들림.
  // 진짜 난기류는 계산하지 않고, 씨앗(seed)으로 정한 몇 가지 주파수의 합으로 흉내 냄(같은 씨앗 → 같은 길).
  const fl = opts.flutter;
  let flw = null;
  if (fl && fl.amp) {
    let s = (fl.seed >>> 0) || 7;
    const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
    flw = [0, 1].map(() => [0, 1, 2].map(() => ({ f: 2 * Math.PI * (2 + rnd() * 5), p: rnd() * 2 * Math.PI, a: 0.4 + rnd() * 0.6 })));
  }
  let rollSurf = null, sx = 1e9, sy = 1e9, stuck = 0;
  const push = () => samples.push({ t, x: px, y: py, h: pz });
  const state = { t: 0, p: [0, 0, 0], v: [0, 0, 0], rolling: false, landed: false };
  push();

  while (t < maxT) {
    const qx = px, qy = py, qz = pz;
    let step = dt;
    if (!rolling) {
      airAccelInto(a, vx, vy, vz, wx, wy, wz);
      if (flw && !landed) {                              // 땅에 닿은 뒤로는 흔들리지 않음
        const sh = Math.hypot(vx, vy) || 1;
        const lx = -vy / sh, ly = vx / sh;            // 진행 방향의 옆(수평)
        let side = 0, upd = 0;
        for (const w of flw[0]) side += w.a * Math.sin(w.f * t + w.p);
        for (const w of flw[1]) upd += w.a * Math.sin(w.f * t + w.p);
        const k = fl.amp / 1.6;
        a[0] += lx * side * k; a[1] += ly * side * k; a[2] += upd * k;
      }
      vx += a[0] * dt; vy += a[1] * dt; vz += a[2] * dt;
      px += vx * dt; py += vy * dt; pz += vz * dt;
      wx *= spinKeep; wy *= spinKeep; wz *= spinKeep;
    } else {
      if ((px - sx) * (px - sx) + (py - sy) * (py - sy) > 0.04) { rollSurf = SURFACE[surfaceAt(px, py)]; sx = px; sy = py; }   // 20cm마다 땅 종류 다시 봄
      const surf = rollSurf;
      const sp = Math.sqrt(vx * vx + vy * vy);
      const dec = surf.roll * G * dt + KD * sp * sp * dt;
      if (sp <= dec || sp < 0.05) {
        vx = vy = vz = 0;
        ev.settled = { t, x: px, y: py };
        break;
      }
      const k = (sp - dec) / sp;
      if (turn !== 0) {
        const c = Math.cos(turn * dt), sn = Math.sin(turn * dt);
        const nx = (vx * c - vy * sn) * k, ny = (vx * sn + vy * c) * k;
        vx = nx; vy = ny;
        turn *= 1 - 1.2 * dt;                      // 휘는 힘은 점점 줄어듦
        if (Math.abs(turn) < 1e-4) turn = 0;
      } else { vx *= k; vy *= k; }
      vz = 0;
      px += vx * dt; py += vy * dt; pz = R;
    }

    if (!airOnly) {
      // 땅: 걸음 안에서 닿은 순간으로 되돌림
      if (!rolling && pz <= R && vz < 0) {
        const f = qz - pz > 1e-9 ? Math.min(1, Math.max(0, (qz - R) / (qz - pz))) : 1;
        px = qx + (px - qx) * f; py = qy + (py - qy) * f; pz = R;
        step = dt * f;
        const kind = surfaceAt(px, py);
        const surf = SURFACE[kind];
        if (!landed) { landed = true; ev.firstLand = { t: t + step, x: px, y: py, surface: kind }; }
        if (-vz > 1.0) {
          ev.bounces.push({ t: t + step, x: px, y: py, surface: kind, speed: -vz });
          // 튈 때 옆회전만큼 방향이 꺾임
          const kick = turn * 0.08, c = Math.cos(kick), sn = Math.sin(kick);
          let tx = vx * c - vy * sn, ty = vx * sn + vy * c;
          // 마찰 충격: 닿는 점의 미끄러짐 속도 u = v + ω×(0,0,-R)
          const ux = tx - R * wy, uy = ty + R * wx;
          const u = Math.sqrt(ux * ux + uy * uy);
          if (u > 1e-6) {
            const j = Math.min(surf.mu * (1 + surf.e) * -vz, (2 / 7) * u);   // 굴러가기 시작하면 더 깎지 않음
            const dvx = -j * ux / u, dvy = -j * uy / u;
            tx += dvx; ty += dvy;
            wx += (5 / (2 * R)) * dvy; wy += (5 / (2 * R)) * -dvx;          // 고체 공(I=2/5·mR²)
          }
          vx = tx; vy = ty; vz = -vz * surf.e;
        } else {
          // 미끄러지다 구르기 시작: 닿는 점 미끄러짐의 2/7을 잃음(고체 공)
          const ux = vx - R * wy, uy = vy + R * wx, u = Math.sqrt(ux * ux + uy * uy);
          if (u > 1e-6) { vx -= (2 / 7) * ux; vy -= (2 / 7) * uy; }
          rolling = true;
          vz = 0;
          wx = wy = wz = 0;
        }
      }
      // 1·3루를 지남(땅에 한 번 닿은 뒤) — 지날 때 페어/파울 쪽
      if (landed) {
        if (!passed1 && qx < BASE && px >= BASE && Math.abs(py) < 6) {
          passed1 = true;
          ev.passedBase = ev.passedBase || { base: '1B', side: py >= 0 ? 'fair' : 'foul', t: t + step };
        }
        if (!passed3 && qy < BASE && py >= BASE && Math.abs(px) < 6) {
          passed3 = true;
          ev.passedBase = ev.passedBase || { base: '3B', side: px >= 0 ? 'fair' : 'foul', t: t + step };
        }
      }
      // 베이스에 맞음(1·3루, 높이 7.6cm)
      if (!ev.hitBase && pz < 0.076 + R) {
        for (const name of ['1B', '3B']) {
          const b = BASES[name];
          if (Math.abs(px - b.x) < 0.19 + R && Math.abs(py - b.y) < 0.19 + R) {
            ev.hitBase = { base: name, t: t + step, x: px, y: py };
            const sp = Math.sqrt(vx * vx + vy * vy);
            const ang = Math.atan2(vy, vx) + (name === '1B' ? 0.35 : -0.35);   // 바깥쪽으로 꺾임
            vx = Math.cos(ang) * sp * 0.75; vy = Math.sin(ang) * sp * 0.75; vz = Math.max(vz, 0) + 1.2;
            rolling = false;
            pz = 0.076 + R + 0.001;
          }
        }
      }
      // 파울 폴
      let pole = false;
      for (const P of POLES) {
        if (Math.hypot(px - P.x, py - P.y) < P.r + R && pz < P.h) { ev.hitPole = { t: t + step, x: px, y: py, h: pz }; pole = true; break; }
      }
      if (pole) break;
      // 담장·관중석·그물 (가장 가까운 그물이 14m — 그 안쪽은 건너뜀)
      const r2 = px * px + py * py;
      if (r2 > 182) {
        const r = Math.sqrt(r2);
        const fair = isFair(px, py);
        if (fair) {
          if (r >= wallRadius(deg(Math.atan2(py, px))) - R) {
            if (pz < WALL_H) {
              const nx = px / r, ny = py / r;
              const vn = vx * nx + vy * ny;
              if (vn > 0) {
                vx = (vx - vn * nx) * 0.7 - vn * nx * 0.35; vy = (vy - vn * ny) * 0.7 - vn * ny * 0.35; vz *= 0.8;
                rolling = false;
                ev.wall = ev.wall || { t: t + step, x: px, y: py, h: pz };
              }
            } else {
              ev.overFence = { t: t + step, x: px, y: py, fair: true, bounced: landed };
              t += step;
              break;
            }
          }
        } else {
          const P = perimeterRadius(px, py);
          if (r >= P - R) {
            const behindHome = px < 7 && py < 7 && r < 20;
            const netTop = behindHome ? 11 : FOUL_WALL_H;
            if (pz < netTop) {
              const nx = px / r, ny = py / r;
              const vn = vx * nx + vy * ny;
              if (vn > 0) {
                const e = behindHome && pz > FOUL_WALL_H ? 0.1 : 0.3;     // 그물은 힘을 잘 빨아들임
                vx = (vx - vn * nx) * 0.6 - vn * nx * e; vy = (vy - vn * ny) * 0.6 - vn * ny * e; vz *= 0.6;
                rolling = false;
                ev.wall = ev.wall || { t: t + step, x: px, y: py, h: pz, foul: true };
              }
            } else {
              ev.outOfPlay = { t: t + step, x: px, y: py };
              t += step;
              break;
            }
          }
        }
      }
    }
    t += step;
    // 벽 밑에 끼어 시간이 흐르지 않는 공은 그 자리에 멈춘 것으로 봄(끝없이 돌지 않게)
    if (step > 0) stuck = 0;
    else if (++stuck > 12) { vx = vy = vz = 0; ev.settled = { t, x: px, y: py }; break; }

    if (stopWhen) {
      state.t = t; state.p[0] = px; state.p[1] = py; state.p[2] = pz; state.v[0] = vx; state.v[1] = vy; state.v[2] = vz;
      state.rolling = rolling; state.landed = landed;
      if (stopWhen(state)) { ev.stopped = { t, x: px, y: py, h: pz }; break; }
    }
    if (untilU !== undefined && (px + py) / Math.SQRT2 <= untilU) break;
    if (t >= nextSample) { push(); nextSample += sampleEvery; }
  }
  push();
  return { samples, events: ev, end: { t, x: px, y: py, h: pz, v: [vx, vy, vz], w: [wx, wy, wz] } };   // v·w: 끝난 순간의 속도와 회전(담장을 넘은 공을 이어 날릴 때 씀)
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
