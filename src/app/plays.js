// 5~10장 장면: plan.js가 짠 시간표(정답 계산과 같은 것)를 3D로 보여 줌 — 주자·수비·송구·태그.
// 판정(아웃·세이프)은 답을 고른 뒤(reveal)에만 표시해 장면이 정답을 미리 알려 주지 않게 함.
import * as THREE from 'three';
import { v3 } from './stage.js';
import { sampleAt } from '../play/physics.js';
import { planPlay, runnerAt, BASE_POS, FIELD_POS, CONTACT, uv, BATTER_SPOT } from '../play/plan.js';
import * as R from '../rules.js';
import { sfx } from './sfx.js';

const THROW_REL = 14 / 30;                // Throw 동작에서 공을 놓는 순간
const CATCH_LEAD = 0.28;                  // 잡는 동작을 이만큼 먼저 시작
const FV = { 1: 6.6, 2: 5.8, 3: 6.8, 4: 7.2, 5: 6.8, 6: 7.3, 7: 7.6, 8: 7.9, 9: 7.6 };
const lead = (k) => { const a = BASE_POS[k], b = BASE_POS[k + 1]; const d = Math.hypot(b[0] - a[0], b[1] - a[1]); return [a[0] + (b[0] - a[0]) * 3.5 / d, a[1] + (b[1] - a[1]) * 3.5 / d]; };

// 판정 표지(아웃/세이프): 답을 고른 뒤 베이스 위에 띄움
export function callSprite(text, ok) {
  const font = 'bold 46px "Pretendard","Noto Sans KR",sans-serif';
  const c = document.createElement('canvas');
  const g0 = c.getContext('2d'); g0.font = font;
  const w = Math.max(256, Math.ceil(g0.measureText(text).width) + 56);   // 긴 글(연출 대본의 짚어 주기)도 잘리지 않게
  c.width = w; c.height = 96;
  const g = c.getContext('2d');
  g.fillStyle = ok ? 'rgba(25,120,60,.92)' : 'rgba(180,40,40,.92)';
  g.beginPath(); g.roundRect(4, 8, w - 8, 80, 24); g.fill();
  g.fillStyle = '#fff'; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, w / 2, 50);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, sizeAttenuation: false }));
  s.scale.set(0.12 * w / 256, 0.045, 1); s.renderOrder = 20;
  return s;
}

// 주자 배치: 베이스에서 리드한 자리
export function placeRunners(cast, bases) {
  for (const k of [1, 2, 3]) {
    const r = cast.runners[k - 1];
    if (!bases[k - 1]) { r.show(false); continue; }
    r.setHand('R').show(true).setRole('runner');
    r.place(...lead(k)).face(...BASE_POS[k + 1]);
    r.play('Lead', { loop: true, fade: 0 });
  }
}

/** 플레이 장면: pitchScene의 afterContact로 씀(tc = 맞는 순간의 장면 시각) */
export function playAfterContact(cast, plan, tc, marks) {
  const events = [];
  const at = (t, fn) => events.push({ t: tc + t, fn });
  const c = plan.catch;
  const F = cast.f;
  // ── 수비: 잡는 선수 ─────────────────────────────────
  const moves = {};                                   // 번호 → {from, to, t0, t1}
  const mv = (n, to, t0, speed) => {
    const p = F[n].obj.position, from = [p.x, -p.z];
    const d = Math.hypot(to[0] - from[0], to[1] - from[1]);
    moves[n] = { from, to, t0, t1: t0 + d / speed };
  };
  if (c.by) {
    const reach = Math.hypot(c.x - FIELD_POS[c.by][0], c.y - FIELD_POS[c.by][1]) / FV[c.by];
    mv(c.by, [c.x, c.y], Math.max(0.3, c.t - reach - 0.05), FV[c.by]);
    if (!c.none) at(c.t - CATCH_LEAD, () => F[c.by].play(c.air && c.h > 1.4 ? 'CatchHigh' : 'Field', { fade: 0.08 }));
    if (!c.none) at(c.t, () => sfx.pop(c.air ? 0.8 : 0.5));
  }
  // 받는 선수: 베이스로 먼저 가 있음
  for (const th of plan.throws) {
    const off = th.to === 4 ? [-0.6, -0.6] : th.to === 1 ? [0.0, 0.8] : th.to === 3 ? [0.8, 0.0] : [-0.8, -0.8];
    const bp = BASE_POS[th.to];
    if (!moves[th.rec]) mv(th.rec, [bp[0] + off[0], bp[1] + off[1]], 0.3, FV[th.rec] * 1.05);
    at(th.tRel - THROW_REL, () => { const p = F[th.from]; p.face(...th.toPos); p.play('Throw', { fade: 0.06 }); });
    at(th.tArr - CATCH_LEAD, () => { const p = F[th.rec]; p.face(...th.fromPos); p.play('CatchHigh', { fade: 0.08 }); });
    at(th.tArr, () => sfx.pop(0.7));
    if (th.kind === 'tag' && th.who !== null) at(th.tArr + 0.02, () => F[th.rec].play('Field', { fade: 0.06 }));
  }
  // ── 주자 ───────────────────────────────────────────
  const players = { B: cast.batter, 1: cast.runners[0], 2: cast.runners[1], 3: cast.runners[2] };
  const rstate = {};
  for (const [k, r] of Object.entries(plan.runners)) {
    rstate[k] = { running: false, slid: false, done: false };
    if (k === 'B' && r.to > 0) at(0.3, () => { cast.batter.setHand('R', true); cast.batter.obj.scale.set(1, 1, 1); cast.batter.setRole('runner'); });
    // 접전이면 미끄러져 들어감
    const th = plan.throws.find((x) => String(x.who) === k && x.kind !== 'retouch');
    if (th && isFinite(th.runnerT) && Math.abs(th.runnerT - th.tArr) < 0.6 && th.to !== 1) at(th.runnerT - 0.45, () => { rstate[k].slid = true; players[k].play('Slide', { fade: 0.06 }); });
  }
  // ── 공 ─────────────────────────────────────────────
  const hand = (n, side = 'L') => F[n].worldOf(`hand.${side}`);
  const tmp = new THREE.Vector3();
  const calls = [];
  return {
    events,
    end: tc + plan.end,
    calls,
    update(t) {
      const tt = t - tc;
      // 수비 이동
      for (const [n, m] of Object.entries(moves)) {
        const p = F[n];
        const k = Math.min(1, Math.max(0, (tt - m.t0) / Math.max(0.01, m.t1 - m.t0)));
        p.obj.position.copy(v3(m.from[0] + (m.to[0] - m.from[0]) * k, m.from[1] + (m.to[1] - m.from[1]) * k, 0));
        if (k > 0 && k < 1) {
          if (!m.run) { m.run = true; p.play('Run', { loop: true, fade: 0.12 }); }
          p.face(...m.to);
        } else if (k >= 1 && m.run && !m.stop) {
          m.stop = true;
          if (+n !== c.by || c.none) { p.face(0, 0); p.play('Ready', { loop: true, fade: 0.2 }); }
        }
      }
      // 주자 이동
      for (const [k, r] of Object.entries(plan.runners)) {
        const P = players[k], s = rstate[k];
        if (k === 'B' && r.to === 0) continue;
        const st = runnerAt(r, tt);
        P.obj.position.copy(v3(st.pos[0], st.pos[1], 0));
        if (st.moving) {
          if (!s.running && !s.slid) { s.running = true; P.play('Run', { loop: true, fade: 0.1 }); }
          if (!s.slid) P.obj.rotation.set(0, Math.atan2(st.dir[0], -st.dir[1]) , 0);
        } else if (s.running && !s.done && tt > r.ts[0] + 0.2) {
          s.done = true; s.running = false;
          if (!s.slid) P.play(r.out !== undefined && tt >= r.out ? 'Idle' : 'Idle', { loop: true, fade: 0.25 });
        }
      }
      // 공
      if (tt < c.t || (c.none && tt < plan.tr.end.t)) {
        const s = sampleAt(plan.tr, Math.max(0, tt));
        if (c.none && s.h < -1) { cast.ball.hide(); return; }
        cast.ball.set(v3(s.x, s.y, s.h));
        return;
      }
      if (c.none) { cast.ball.hide(); return; }
      let holder = c.by;
      for (const th of plan.throws) {
        if (tt < th.tRel) break;
        if (tt < th.tArr) {
          // 송구: 던진 손에서 베이스 위 가슴 높이까지 위에서 보면 곧은 선, 옆에서 보면 중력만큼 살짝 포물선
          if (!th.a) { th.a = F[th.from].worldOf('hand.R'); th.b = v3(th.toPos[0], th.toPos[1], 1.3); cast.ball.clearTrail(); }
          const T = th.tArr - th.tRel, u = (tt - th.tRel) / T;
          tmp.lerpVectors(th.a, th.b, u); tmp.y += 0.5 * 9.81 * T * T * u * (1 - u);
          cast.ball.set(tmp);
          return;
        }
        holder = th.rec;
      }
      cast.ball.set(hand(holder, holder === c.by && plan.throws.length && tt > plan.throws[0].tRel - THROW_REL ? 'R' : 'L'), { trail: false });
    },
    // 답을 고른 뒤: 판정 표지·심판 동작
    reveal() {
      for (const th of plan.throws) {
        if (th.who === null) continue;
        const s = callSprite(th.call === 'out' ? '아웃!' : '세이프!', th.call !== 'out');
        const bp = BASE_POS[th.to];
        s.position.copy(v3(bp[0], bp[1], 2.6));
        cast.stage.scene.add(s); marks.push(s);
      }
      if (plan.caught) {
        const s = callSprite('뜬공 아웃!', false);
        s.position.copy(v3(c.x, c.y, 3)); cast.stage.scene.add(s); marks.push(s);
      }
      const last = plan.throws[plan.throws.length - 1];
      cast.ump.play(plan.caught || last?.call === 'out' ? 'UmpOut' : last ? 'UmpSafe' : 'UmpReady', { fade: 0.15 });
      if (plan.result.runs > 0) {
        const s = callSprite(`${plan.result.runs}점!`, true);
        s.position.copy(v3(0, 0, 3.2)); cast.stage.scene.add(s); marks.push(s);
      }
    },
  };
}

// 볼넷·몸에 맞는 공 뒤: 타자는 1루로, 밀려나는 주자만 한 베이스씩 천천히
export function walkAfter(cast, state, tStart) {
  const r = R.awardForced(state);
  const moves = [];
  moves.push({ P: cast.batter, from: uv(...BATTER_SPOT), to: BASE_POS[1], t0: 0.8 });
  const b = state.bases;
  if (b[0]) { moves.push({ P: cast.runners[0], from: lead(1), to: BASE_POS[2], t0: 0.6 }); if (b[1]) { moves.push({ P: cast.runners[1], from: lead(2), to: BASE_POS[3], t0: 0.6 }); if (b[2]) moves.push({ P: cast.runners[2], from: lead(3), to: [0, 0], t0: 0.6 }); } }
  const v = 4.2;                                       // 걸어서(천천히 뛰어) 감
  for (const m of moves) m.t1 = m.t0 + Math.hypot(m.to[0] - m.from[0], m.to[1] - m.from[1]) / v;
  const events = moves.map((m) => ({ t: tStart + m.t0, fn: () => { if (m.P === cast.batter) { cast.batter.setHand('R', true); cast.batter.obj.scale.set(1, 1, 1); cast.batter.setRole('runner'); } m.P.play('Run', { loop: true, fade: 0.15, speed: 0.6 }); } }));
  return {
    events,
    end: tStart + Math.max(...moves.map((m) => m.t1)) + 0.5,
    runs: r.runs,
    update(t) {
      for (const m of moves) {
        const k = Math.min(1, Math.max(0, (t - tStart - m.t0) / (m.t1 - m.t0)));
        if (k <= 0) continue;
        m.P.obj.position.copy(v3(m.from[0] + (m.to[0] - m.from[0]) * k, m.from[1] + (m.to[1] - m.from[1]) * k, 0));
        m.P.face(...m.to);
        if (k >= 1 && !m.stop) { m.stop = true; m.P.play('Idle', { loop: true, fade: 0.3 }); }
      }
    },
  };
}

export { planPlay, CONTACT };
