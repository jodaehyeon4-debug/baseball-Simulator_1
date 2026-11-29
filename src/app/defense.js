// 타구가 나간 뒤 수비 움직임: 공을 쫓는 선수 1명 + 베이스 커버·뒤 받치기 + (페어면) 잡아서 1루로 던지기
// 판정에 쓰는 공 궤적은 그대로 둠: 쫓는 선수는 판정이 정해진 뒤(베이스를 지나거나 처음 닿은 뒤)에만 공을 잡음.
import * as THREE from 'three';
import { v3 } from './stage.js';
import { sampleAt } from '../play/physics.js';
import { moundHeight } from './chapters.js';

const SPEED = { 1: 6.6, 2: 5.8, 3: 6.8, 4: 7.2, 5: 6.8, 6: 7.3, 7: 7.6, 8: 7.9, 9: 7.6 };   // 달리기 빠르기(m/s)
const REACT = 0.32;                               // 타구를 보고 출발하기까지(초)
const BASE = { '1B': [27.0, 0.7], '2B': [26.7, 26.7], '3B': [0.7, 27.0], HOME: [0, 0] };
const THROW_REL = 14 / 30;                        // Throw 동작에서 공을 놓는 순간

/**
 * cast: 출연진, tr: 타구 궤적(엔진 좌표), tHit: 장면 시간에서 타구가 시작된 시각
 * opt.fair: 페어인가(파울이면 잡아도 던지지 않음), opt.tDecide: 판정이 정해지는 타구 시각(이전에는 공을 건드리지 않음)
 *     opt.skip: 움직이지 않을 선수 번호들
 * 돌려줌: { events, update(t), end } — end: 수비 동작이 끝나는 장면 시각
 */
export function defensePlay(cast, tr, tHit, opt = {}) {
  const fair = opt.fair !== false;
  const tDecide = opt.tDecide ?? 0;
  const skip = new Set(opt.skip || []);
  const S = tr.samples;
  const dead = !!(tr.events.overFence || tr.events.outOfPlay || tr.events.hitPole);
  const startPos = (n) => { const p = cast.f[n].obj.position; return [p.x, -p.z]; };
  // ── 공을 쫓을 선수: 판정 뒤에 가장 빨리 공에 닿는 선수 ─────────────
  let best = null;
  for (let n = 1; n <= 9; n++) {
    if (skip.has(n) || !cast.f[n].obj.visible) continue;
    const [x0, y0] = startPos(n);
    for (const s of S) {
      if (s.t < tDecide + 0.2 || s.h > 2.3) continue;
      const need = REACT + Math.hypot(s.x - x0, s.y - y0) / SPEED[n];
      if (need <= s.t) { if (!best || s.t < best.t) best = { n, t: s.t, x: s.x, y: s.y, h: s.h }; break; }
    }
  }
  const last = S[S.length - 1];
  if (!best) {                                     // 아무도 제때 못 닿음: 공이 멈춘(나간) 곳 쪽으로 가장 가까운 선수가 감
    let bd = 1e9;
    for (let n = 1; n <= 9; n++) {
      if (skip.has(n) || !cast.f[n].obj.visible) continue;
      const [x0, y0] = startPos(n), d = Math.hypot(last.x - x0, last.y - y0);
      if (d < bd) { bd = d; best = { n, t: REACT + d / SPEED[n], x: last.x, y: last.y, h: last.h, late: true }; }
    }
  }
  const chaser = best?.n;
  const leftSide = last.y > last.x;               // 3루 쪽 타구
  const outfield = Math.hypot(last.x, last.y) > 42;
  // ── 각자 갈 곳 ────────────────────────────────────────────
  const plan = {};
  const go = (n, x, y, speed = SPEED[n], delay = REACT) => { if (!skip.has(n) && n !== chaser && cast.f[n].obj.visible) plan[n] = { to: [x, y], speed, delay }; };
  if (fair && !dead) {
    if (chaser === 3) go(1, ...BASE['1B']); else go(3, ...BASE['1B']);
    if (leftSide) { go(4, ...BASE['2B']); if (chaser !== 5) go(5, ...BASE['3B'], 4); }
    else { go(6, ...BASE['2B']); if (chaser !== 3 && chaser !== 1) go(1, 21, 6, 5); go(5, ...BASE['3B'], 4); }
    if (chaser !== 2) go(2, 16, -5, 5.2, 0.5);    // 포수: 1루 뒤를 받치러
    if (outfield) {                               // 옆 외야수가 뒤를 받침
      const [bx, by] = [best.x, best.y], r = Math.hypot(bx, by) || 1;
      for (const n of [7, 8, 9]) if (n !== chaser) {
        const [x0, y0] = startPos(n);
        if (Math.hypot(bx - x0, by - y0) < 45) go(n, bx + (bx / r) * 7 + (x0 - bx) * 0.25, by + (by / r) * 7 + (y0 - by) * 0.25, SPEED[n] * 0.85);
      }
    }
  } else if (!dead) {                              // 파울: 가까운 선수 몇 명만 공 쪽으로 몇 걸음
    for (let n = 1; n <= 9; n++) if (n !== chaser) {
      const [x0, y0] = startPos(n), d = Math.hypot(last.x - x0, last.y - y0);
      if (d < 30) go(n, x0 + (last.x - x0) * 0.25, y0 + (last.y - y0) * 0.25, 4);
    }
  }
  // 쫓는 선수: 만날 곳까지(넘어간 공이면 담장 앞에서 멈춤)
  let meet = null;
  if (best) {
    let [mx, my] = [best.x, best.y];
    if (dead) { const r = Math.hypot(mx, my) || 1; mx -= (mx / r) * 2.5; my -= (my / r) * 2.5; }
    meet = { x: mx, y: my, t: best.t, pick: !dead && !best.late, air: best.h > 1.0 };
    plan[chaser] = { to: [mx, my], speed: SPEED[chaser], delay: REACT, chase: true };
  }
  // ── 1루로 던지기(페어·잡았을 때) ───────────────────────────
  const events = [];
  const coverer = chaser === 3 ? 1 : 3;
  let throwT = null, throwFrom = null, throwTo = null, flight = 0;
  if (meet?.pick) {
    events.push({ t: tHit + meet.t - 0.28, fn: () => cast.f[chaser].play(meet.air ? 'CatchHigh' : 'Field', { fade: 0.1 }) });
    if (fair && !dead && cast.f[coverer].obj.visible) {
      throwT = tHit + meet.t + 0.45;
      throwTo = BASE['1B'];
      flight = Math.max(0.35, Math.hypot(meet.x - throwTo[0], meet.y - throwTo[1]) / 31);
      events.push({ t: throwT, fn: () => { const p = cast.f[chaser]; p.face(...throwTo); p.play('Throw', { fade: 0.08 }); } });
      events.push({ t: throwT + THROW_REL + flight - 0.3, fn: () => { cast.f[coverer].face(meet.x, meet.y); cast.f[coverer].play('CatchHigh', { fade: 0.1 }); } });
    }
  }
  const end = tHit + (meet ? meet.t : 0) + (throwT ? 0.45 + THROW_REL + flight + 0.6 : 0.8);
  // ── 매 화면 ──────────────────────────────────────────────
  const st = {};
  for (const [n, p] of Object.entries(plan)) {
    const pl = cast.f[n];
    const o = pl.obj.position;
    st[n] = { from: [o.x, -o.z], running: false, arrived: false, ...p };
  }
  const tmp = new THREE.Vector3();
  return {
    events,
    end,
    chaser,
    update(t) {
      const tt = t - tHit;
      for (const [n, s] of Object.entries(st)) {
        const pl = cast.f[n];
        const dist = Math.hypot(s.to[0] - s.from[0], s.to[1] - s.from[1]);
        const k = dist < 1e-3 ? 1 : Math.min(1, Math.max(0, (tt - s.delay) * s.speed / dist));
        const x = s.from[0] + (s.to[0] - s.from[0]) * k, y = s.from[1] + (s.to[1] - s.from[1]) * k;
        pl.obj.position.copy(v3(x, y, +n === 1 ? moundHeight(x, y) : 0));
        if (k > 0 && k < 1) {
          if (!s.running) { s.running = true; pl.play('Run', { loop: true, fade: 0.15, speed: s.speed / 7 }); }
          pl.face(s.to[0], s.to[1]);
        } else if (k >= 1 && !s.arrived && s.running) {
          s.arrived = true;
          if (!(s.chase && meet?.pick)) {
            const look = s.chase ? [last.x, last.y] : meet ? [meet.x, meet.y] : [last.x, last.y];
            pl.face(...look);
            pl.play('Ready', { loop: true, fade: 0.2 });
          }
        }
      }
      // 공: 잡은 뒤에는 손에, 던진 뒤에는 1루로
      if (meet?.pick && tt >= meet.t) {
        const P = cast.f[chaser];
        if (throwT && t >= throwT + THROW_REL) {
          const u = Math.min(1, (t - throwT - THROW_REL) / flight);
          if (!P.userData_rel) { P.userData_rel = P.worldOf('hand.R'); cast.ball.clearTrail(); }
          const a = P.userData_rel;
          const b = v3(throwTo[0], throwTo[1], 1.3);
          tmp.lerpVectors(a, b, u); tmp.y += 0.5 * 9.81 * flight * flight * u * (1 - u);   // 위에서 보면 곧은 선 + 중력 포물선
          if (u >= 1) tmp.copy(cast.f[coverer].worldOf('hand.L'));
          cast.ball.set(tmp, { trail: u < 1 });
          return true;
        }
        P.userData_rel = null;
        const h = P.worldOf(throwT && t > throwT ? 'hand.R' : 'hand.L');
        cast.ball.set(h, { trail: false });
        return true;                               // 공 위치를 이 함수가 정함
      }
      return false;
    },
  };
}

