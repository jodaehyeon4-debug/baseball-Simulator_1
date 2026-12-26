// 연출 대본(choreo): 규칙 장면을 "누가·언제·어디로"로 적으면 3D 장면이 됨.
// 심화 12~16장처럼 타구 계획(plan.js)으로 못 그리는 장면(보크·도루·방해·어필·오버런·볼데드)을 움직여 보여 주려고 만듦.
//
// 대본 모양(문항 JSON의 q.choreo, 규칙 영상의 cs(...)):
//   { cam, slow: [[시작, 끝, 배속]], steps: [...], reveal: { steps, at, by, award } }
//   사람: 1~9 수비, 'B' 타자, 'R1'~'R3' 주자, 'U' 주심, 'fan' 관중
//   곳:   'b0'(타석)·'b1'·'b2'·'b3'·'b4'(홈), 'mound', [x, y], 사람 이름(그 사람 발밑 / 공이면 글러브 손)
//   걸음: { t, who, anim, loop, speed }                    동작
//         { t, who, freeze: true }                          동작을 그 자리에 멈춤(보크의 '던지는 척')
//         { t, who, move: { to, dur, path, face, end } }    이동(path = 거쳐 가는 곳들), 끝나면 end 동작(기본 Idle)
//         { t, who, face: 곳 }                              바라보기
//         { t, ball: { from, to, dur, arc, roll } }         공 이동(arc = 가운데에서 더 뜨는 높이, roll = 땅에 굴러감)
//         { t, ball: { hold: 사람, side } } / { t, ball: 'hide' }
//         { t, ring: 사람|곳, color, text, dur }            "여기를 보세요" 고리(+글자)
//         { t, label: 사람, text, color } / { t, label: 사람, text: null }
//         { t, sfx: 'pop'|'crack'|'call' }
//   slow: 대본 시각 [a, b] 동안 배속(0.3 = 느리게). 장면 안에서 시간을 늘이므로 main.js는 손대지 않음.
//   reveal: 답을 고른 뒤(퀴즈) 또는 이어서(규칙 영상) 재생. by[판정] = { text, ok, ump, steps }로 판정마다 다르게,
//           award: true면 판정 엔진이 돌려준 주자 상태(ans.raw.state)대로 주자를 움직임 → 장면과 정답이 어긋날 수 없음.
import * as THREE from 'three';
import { v3 } from './stage.js';
import { BASE_POS, FIELD_POS, BATTER_SPOT, uv } from '../play/plan.js';
import { placeRunners } from './plays.js';
import { callSprite } from './tags.js';
import { Player, RELEASE, CONTACT_T } from './actors.js';
import { answerAdvanced } from './judge.js';
import { sfx } from './sfx.js';
import * as RULES from '../rules.js';
import { awardMoves } from '../play/award.js';

const TROT = 7;                     // 안전진루권으로 가는 주자 속도(m/s)
const POINTS = { mound: uv(18.4, 0), dugout1: [24.5, -13.2], dugout3: [-13.2, 24.5], stands1: [33, -17.4], backstop: [-11.5, -11.5] };

// ── 시간 늘이기: 대본 시각 ↔ 실제 시각 ─────────────────────────
function warp(slow = []) {
  const seg = [...slow].sort((a, b) => a[0] - b[0]);
  const real = (s) => { let r = s; for (const [a, b, k] of seg) if (s > a) r += (Math.min(s, b) - a) * (1 / k - 1); return r; };
  const script = (r) => {                  // real의 역함수(구간마다 직선)
    let s = 0, prevS = 0, prevR = 0;
    for (const [a, b, k] of seg) {
      const ra = prevR + (a - prevS);
      if (r <= ra) return prevS + (r - prevR);
      const rb = ra + (b - a) / k;
      if (r <= rb) return a + (r - ra) * k;
      prevS = b; prevR = rb;
    }
    s = prevS + (r - prevR);
    return s;
  };
  const rate = (s) => { for (const [a, b, k] of seg) if (s > a && s < b) return k; return 1; };
  return { real, script, rate };
}

// 관중(필요할 때 한 번만 만듦)
function extra(cast, key) {
  cast.extras = cast.extras || {};
  if (!cast.extras[key]) { cast.extras[key] = new Player(cast.stage, { team: 'away', role: 'fielder', id: key }); cast.all.push(cast.extras[key]); }   // all: 동작(mixer)도 함께 돌림
  return cast.extras[key];
}

export function actorOf(cast, who) {
  if (typeof who === 'number' || /^[1-9]$/.test(who)) return cast.f[+who];
  if (who === 'B') return cast.batter;
  if (who === 'U') return cast.ump;
  if (/^R[123]$/.test(who)) return cast.runners[+who[1] - 1];
  if (who === 'fan') return extra(cast, 'fan');
  return null;
}

// 곳 → 엔진 (x, y)
function spot(cast, ref) {
  if (Array.isArray(ref)) return ref;
  if (typeof ref === 'string' && /^b[0-4]$/.test(ref)) return BASE_POS[+ref[1]];
  if (POINTS[ref]) return POINTS[ref];
  const a = actorOf(cast, ref);
  if (a) { const p = a.obj.getWorldPosition(new THREE.Vector3()); return [p.x, -p.z]; }
  throw new Error('곳을 모름: ' + ref);
}
// 공이 있는 곳(사람이면 손) → three 좌표
function ballSpot(cast, ref, side = 'L') {
  if (typeof ref === 'object' && !Array.isArray(ref) && ref.at) { const [x, y] = spot(cast, ref.at); return v3(x, y, ref.h ?? 0.04); }
  const a = typeof ref === 'string' && !/^b[0-4]$/.test(ref) && !POINTS[ref] ? actorOf(cast, ref) : (typeof ref === 'number' ? cast.f[ref] : null);
  if (a) return a.worldOf(`hand.${side}`);
  const [x, y] = spot(cast, ref);
  return v3(x, y, 0.04);
}

// 바닥 고리(+글자). 고리는 한 벌을 만들어 다시 씀(저사양 기기 배려)
function ringPool(cast) {
  if (cast.cueRings) return cast.cueRings;
  const geo = new THREE.RingGeometry(0.62, 0.86, 40).rotateX(-Math.PI / 2);
  cast.cueRings = Array.from({ length: 4 }, () => {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffe14d, transparent: true, opacity: 0.95, depthWrite: false, depthTest: false }));
    m.renderOrder = 15; m.visible = false; cast.stage.scene.add(m);
    return m;
  });
  return cast.cueRings;
}
export function clearCues(cast) {
  for (const r of cast.cueRings || []) { r.visible = false; r.userData = {}; }
  for (const s of cast.cueTexts || []) { cast.stage.scene.remove(s); s.material.map?.dispose(); s.material.dispose(); }
  if (cast.cueTexts) cast.cueTexts.length = 0;
}

// 대본의 시각은 "던지기 시작하고 0.9초 뒤에 공을 놓는다"로 적혀 있음. 실제 투수의 투구 동작은 그보다 길어서,
// 투구가 시작된 뒤의 걸음을 모두 그만큼 늦추고, 스윙은 다리를 들어 내딛는 것부터 보이게 앞당겨 시작함(맞는 순간은 그대로)
const LATER = RELEASE - 27 / 30, EARLY = CONTACT_T - 14 / 30;
export function stretch(c) {
  const at = Math.min(...(c.steps || []).filter((s) => s.anim === 'Pitch').map((s) => s.t)); if (!isFinite(at)) return c;
  const move = (t) => (t > at ? t + LATER : t);
  const steps = c.steps.map((s) => { const t = move(s.t); return s.anim === 'Swing' ? { ...s, t: t - EARLY, lead: CONTACT_T, fade: 0.2 } : { ...s, t }; });
  return { ...c, steps, slow: (c.slow || []).map(([a, b, k]) => [move(a), move(b), k]) };
}

// ── 대본 → 실행 가능한 걸음 목록 ─────────────────────────────
function runner(cast, steps, base = 0) {
  const live = steps.map((s) => ({ ...s, t: s.t + base }));
  const moves = [];            // 진행 중인 이동
  const flights = [];          // 공 이동
  let hold = null;             // 공을 든 사람
  const rings = [];
  let fired = 0;
  live.sort((a, b) => a.t - b.t);
  const fire = (s) => {
    const A = s.who !== undefined ? actorOf(cast, s.who) : null;
    if (s.anim && A) {
      if (A === cast.batter && s.anim === 'Run') { A.setHand('R', true); A.obj.scale.set(1, 1, 1); A.setRole('runner'); }
      A.play(s.anim, { loop: !!s.loop, fade: s.fade ?? 0.12, speed: s.speed ?? 1, lead: s.lead });
    }
    if (s.freeze && A?.current) A.current.paused = true;
    if (s.show !== undefined && A) A.show(s.show);
    if (s.place && A) A.place(...spot(cast, s.place), s.h || 0);
    if (s.face !== undefined && A && !s.move) A.face(...spot(cast, s.face));
    if (s.move && A) {
      if (A === cast.batter) { A.setHand('R', true); A.obj.scale.set(1, 1, 1); A.setRole('runner'); }   // 왼손 타자(거울 공간)도 보이는 자리 그대로 꺼냄
      const p = A.obj.position, from = [p.x, -p.z];
      const pts = [from, ...(s.move.path || []).map((r) => spot(cast, r)), spot(cast, s.move.to)];
      const lens = pts.slice(1).map((q, i) => Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]));
      const total = lens.reduce((a, b) => a + b, 0) || 0.01;
      const dur = s.move.dur ?? total / (s.move.speed ?? 7);
      const squat = A === cast.f[2] && total < 1.2 && !s.move.anim;      // 포수가 한 걸음 안에서 자리를 옮길 때는 일어서지 않음
      A.low = squat; if (!s.anim && !squat) A.play(s.move.anim || 'Run', { loop: true, fade: 0.1, speed: s.move.animSpeed ?? 1 });
      for (const o of moves) if (o.A === A) o.done = true;          // 같은 사람의 앞 이동은 끝냄
      moves.push({ A, pts, lens, total, t0: s.t, t1: s.t + dur, face: s.move.face, end: 'end' in s.move ? s.move.end : 'Idle', done: false });
    }
    if (s.ball === 'hide') { hold = null; flights.length = 0; cast.ball.hide(); }
    else if (s.ball?.hold !== undefined) { hold = { who: s.ball.hold, side: s.ball.side || 'L' }; flights.length = 0; }
    else if (s.ball) {
      const b = s.ball;
      const a = ballSpot(cast, b.from ?? (hold ? hold.who : 'b0'), b.fromSide || (hold ? 'R' : 'L'));
      hold = null; cast.ball.clearTrail();
      flights.length = 0;
      flights.push({ a, to: b.to, toSide: b.side || 'L', t0: s.t, t1: s.t + (b.dur || 0.6), arc: b.arc ?? 0, roll: !!b.roll, keep: b.keep, thenHold: b.catch });
    }
    if (s.ring !== undefined) {
      const pool = ringPool(cast), r = pool.find((m) => !m.visible) || pool[0];
      r.material.color.set(s.color || 0xffe14d);
      r.userData = { ref: s.ring, until: s.dur ? s.t + s.dur : Infinity, scale: s.size || 1, h: s.h || 0 };
      r.visible = true;
      rings.push(r);
      if (s.text) {
        const sp = callSprite(s.text, s.ok ?? null);
        const [x, y] = spot(cast, s.ring);
        sp.position.copy(v3(x, y, s.textH ?? 2.9));
        cast.stage.scene.add(sp);
        (cast.cueTexts = cast.cueTexts || []).push(sp);
        r.userData.text = sp;
      }
    }
    if (s.label !== undefined) actorOf(cast, s.label)?.setLabel(s.text, s.color || '#ffe14d');
    if (s.sfx) sfx[s.sfx]?.(s.vol ?? 0.8);
    if (s.cam) cast.stage.setCamera(s.cam);       // 장면 도중 카메라 바꾸기(공·주자가 화면 밖으로 나가지 않게)
  };
  const tmp = new THREE.Vector3();
  return {
    end: Math.max(0, ...live.map((s) => s.t + (s.move ? (s.move.dur ?? 2) : 0) + (s.ball?.dur || 0))),
    tick(t) {
      while (fired < live.length && live[fired].t <= t) fire(live[fired++]);
      for (const m of moves) {
        if (m.done) continue;
        const k = Math.min(1, Math.max(0, (t - m.t0) / Math.max(0.01, m.t1 - m.t0)));
        let d = k * m.total, i = 0;
        while (i < m.lens.length - 1 && d > m.lens[i]) { d -= m.lens[i]; i++; }
        const a = m.pts[i], b = m.pts[i + 1], u = m.lens[i] ? d / m.lens[i] : 1;
        m.A.obj.position.copy(v3(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, 0));
        if (k < 1) m.A.face(...(m.face ? spot(cast, m.face) : b));
        else { m.done = true; if (m.face) m.A.face(...spot(cast, m.face)); if (m.end) m.A.play(m.end, { loop: m.end === 'Idle' || m.end === 'Ready' || m.end === 'Lead', fade: 0.2 }); }
      }
      const f = flights[0];
      if (f && t >= f.t0) {
        const u = Math.min(1, (t - f.t0) / Math.max(0.01, f.t1 - f.t0));
        const b = ballSpot(cast, f.to, f.toSide);
        if (f.roll) { b.y = 0.04; }
        tmp.lerpVectors(f.a, b, u);
        if (f.roll) tmp.y = 0.04 + Math.abs(Math.sin(u * Math.PI * 3)) * 0.12 * (1 - u);
        else tmp.y += 4 * f.arc * u * (1 - u);
        cast.ball.set(tmp);
        if (u >= 1) { flights.length = 0; if (f.thenHold !== undefined) hold = { who: f.thenHold, side: 'L' }; }
      } else if (hold) {
        const A = actorOf(cast, hold.who);
        if (A) cast.ball.set(A.worldOf(`hand.${hold.side}`), { trail: false });
      }
      for (const r of rings) {
        if (!r.visible) continue;
        if (t > r.userData.until) { r.visible = false; if (r.userData.text) r.userData.text.visible = false; continue; }
        const [x, y] = spot(cast, r.userData.ref);
        const who = typeof r.userData.ref === 'string' || typeof r.userData.ref === 'number' ? actorOf(cast, r.userData.ref) : null;
        r.position.copy(v3(x, y, (who ? who.obj.getWorldPosition(tmp).y : r.userData.h) + 0.05));   // h: 관중석처럼 땅보다 높은 곳   // 관중석 위 사람은 그 높이에
        r.scale.setScalar(r.userData.scale * (1 + 0.12 * Math.sin(t * 6)));
      }
    },
  };
}

function awardSteps(cast, start, ans, t0, already = {}) {
  const st = ans?.raw?.state || ans?.result?.state;
  if (!st) return [];
  const before = RULES.newGame({ ...start, bases: (start.bases || [0, 0, 0]).map(Boolean) });
  const runs = (st.score.away + st.score.home) - (before.score.away + before.score.home);
  const mv = awardMoves(before.bases, st.bases, runs);
  if (!mv) return [];
  return mv.map((m) => {
    const now = already[m.who] ?? m.from;        // 장면 중에 이미 간 베이스(예: 송구 때 타자는 2루에)
    const path = []; for (let k = now + 1; k < m.to; k++) path.push('b' + k);
    const dur = Math.max(1, (m.to - now) * RULES.BASE_DIST / TROT);
    return { t: t0, who: m.who, move: { to: 'b' + m.to, path, dur, animSpeed: 0.75 } };
  });
}

const DEFAULT_CALL = {
  out: { text: '아웃!', ok: false, ump: 'UmpOut' }, safe: { text: '세이프!', ok: true, ump: 'UmpSafe' },
  runner_out: { text: '주자 아웃!', ok: false, ump: 'UmpOut' }, batter_out: { text: '타자 아웃!', ok: false, ump: 'UmpOut' },
};

/** q.choreo가 있는 문항 → 장면. full = 판정 뒤 장면까지 이어서(규칙 영상) */
export function choreoScene(cast, q, { full = false } = {}) {
  const c = stretch(q.choreo);
  cast.resetLineup();                          // 고리·글자·관중도 여기서 치움(chapters.js)
  cast.setZone(1.05, 0.5, false);
  if (c.hideFielders) for (const n of c.hideFielders) cast.f[n].show(false);
  const start = q.state || {};
  placeRunners(cast, (start.bases || [0, 0, 0]).map(Boolean));
  if (c.batter === false) cast.batter.show(false);
  const w = warp(c.slow);
  const main = runner(cast, c.steps || []);
  const tail = c.tail ?? 0.6;
  const scriptEnd = Math.max(main.end, ...(c.steps || []).map((s) => s.t)) + tail;
  let rev = null;
  const revealAt = (ans, t0) => {
    const R = c.reveal || {};
    const key = typeof ans?.raw === 'string' ? ans.raw : ans?.raw?.call;
    const by = { ...DEFAULT_CALL, ...(R.by || {}) }[key] || {};
    const steps = [...(R.steps || []), ...(by.steps || [])].map((s) => ({ ...s }));
    if (R.cam) steps.unshift({ t: 0, cam: R.cam });   // 결과(진루) 장면은 더 넓게
    if (by.ump || R.ump) steps.push({ t: 0, who: 'U', anim: by.ump || R.ump });
    if (by.text && (R.at !== undefined)) steps.push({ t: 0.05, ring: R.at, color: by.ok ? 0x5be38a : 0xff6b6b, text: by.text, ok: by.ok });
    if (R.award) steps.push(...awardSteps(cast, start, ans, R.awardAt ?? 0.5, R.awardFrom));
    return runner(cast, steps, t0);
  };
  const sc = {
    camera: c.cam || 'infield',
    events: [],
    duration: w.real(scriptEnd),
    update(t) {
      const s = w.script(t);
      cast.slowK = w.rate(s);                      // 느린 구간에서는 선수 동작도 같은 배속으로
      main.tick(s);
      rev?.tick(s);
    },
    // 퀴즈: 답을 고른 뒤 장면이 끝난 자리에서 결과를 이어 재생(장면 시간은 끝났으므로 따로 시계를 돌림)
    reveal(ans) {
      if (rev) return;
      rev = revealAt(ans, 0);
      const gen = cast.gen;
      let t = 0;
      const fn = (dt) => {
        if (cast.gen !== gen) { cast.stage.updaters.delete(fn); return; }
        t += dt * (cast.rate ?? 1); rev.tick(t);
        if (t > rev.end + 3) cast.stage.updaters.delete(fn);
      };
      cast.stage.updaters.add(fn);
    },
  };
  if (full) {                                  // 규칙 영상: 판정까지 한 번에(정답은 엔진으로 계산)
    const ans = answerAdvanced({ ...q, type: q.type === 'choreo' ? 'static' : q.type });
    rev = revealAt(ans, scriptEnd);
    sc.duration = w.real(scriptEnd) + Math.max(0, rev.end - scriptEnd) + 1.2;
    sc.reveal = null;
  }
  return sc;
}

export { POINTS };
