// 출연진: 시뮬레이터(sim/play.js)의 몸마다 선수 모델을 붙여 그대로 따라 움직이게 하고, 공·글러브·시선을 맞춘다.
import * as THREE from 'three';
import { Actor } from './actor.js';
import { TEAMS } from './teams.js';
import { MOVE } from './moveinfo.js';
import { B, BAG } from '../sim/base.js';
import { nameOf, numOf, sizeOf } from '../game/roster.js';
import { toneOf } from '../game/players.js';

const TONE = ['#ffffff', '#f3ddcb', '#e2bfa4', '#fff4ea', '#ecd0b8'];
const OUT = { 1: 'pitcher', 2: 'catcher', 3: 'first' };

export class Cast {
  constructor({ scene, clips, props, decal = 1 }) { this.scene = scene; this.clips = clips; this.props = props; this.pool = new Map(); this.on = []; this.q = new THREE.Quaternion(); this.v = new THREE.Vector3(); this.me = null; this.bats = []; }
  // 자리(slot)마다 선수 모델 하나를 두고, 누가 서는지에 따라 옷만 갈아입힘. i: 명단의 번호
  actor(slot, team, outfit, i) {
    const h = (i * 7 + (team === 'home' ? 0 : 5)) % 11, big = team === 'ump' ? null : sizeOf(team, i), look = { team: TEAMS[team], name: team === 'ump' ? '' : nameOf(team, i), num: team === 'ump' ? [12, 34, 5, 41][i] : numOf(team, i), tone: TONE[big === null ? (i * 3 + (team === 'away' ? 1 : 0)) % 5 : toneOf(nameOf(team, i))], scale: big === null ? 0.975 + h * 0.0055 : 1.003 + 0.034 * Math.max(-1, Math.min(1, big)), sleeve: i % 3 === 1 ? 0.6 : 0 }, who = [team, i, look.name, look.num, look.team.mark || ''].join(':');                      // 이름이나 등번호를 바꾸면 같은 선수라도 옷을 다시 입힘
    let a = this.pool.get(slot); if (!a) { a = new Actor({ clips: this.clips, outfit, face: +slot.slice(1) % 2, ...look }); a.who = who; this.pool.set(slot, a); this.scene.add(a.root); a.show(false); } else if (a.who !== who) { a.dress(look); a.who = who; } return a;
  }
  // o: { order: 타자의 번호, cast: { B, R1, R2, R3 } 명단의 번호 }
  bind(play, o = {}) {
    for (const a of this.on) { a.show(false); a.a.hideHead(false); a.a.fade(1); a.look(null); a.glove(null); } this.on = []; this.play = play; this.map = new Map(); this.o = o; const def = play.state.half === 'top' ? 'home' : 'away', off = def === 'home' ? 'away' : 'home'; this.def = def; this.off = off;
    for (const n in play.F) this.attach(play.F[n], this.actor('F' + n, def, OUT[n] || 'fielder', n === '1' ? o.cast?.P ?? 0 : +n - 1), { kind: 'F', no: +n });
    const ord = o.order ?? 3; for (const r of play.R) this.attach(r.b, this.actor('R' + r.k, off, r.id === 'B' ? 'batter' : 'runner', o.cast?.[r.id] ?? (ord + 9 - r.k) % 9), { kind: 'R', r });
    for (const k in play.U) this.attach(play.U[k], this.actor('U' + k, 'ump', play.U[k].outfit, +k), { kind: 'U', k: +k }); this.clearBats(); return this;
  }
  attach(b, a, info) { if (a.held) a.held.visible = false; this.map.set(b, a); this.on.push(a); a.info = info; a.show(true); a.body = null; a.seen = -1; a.gr = null; a.stop(0); a.first = true; if (info.r) a.a.setOutfit(info.r.id === 'B' && info.r.box ? 'batter' : 'runner'); if (info.kind === 'F' || info.kind === 'U') a.look(() => this.ballP); else a.look(() => this.gaze(a)); return a; }
  // 주자의 눈: 달리면서도 어깨 너머로 공과 수비수를 자꾸 살피고, 베이스가 가까우면 베이스를, 다음 베이스로 가는 길이면 주루 코치를 봄
  gaze(a) {
    const b = a.body, r = a.info?.r, q = this.ballP; if (!b || b.speed < 3 || !r) return q; const s = Math.min(...[[b.y, b.x], [B - b.x, B + b.y], [B - b.y, 3 * B - b.x], [b.x, 4 * B - b.y]].map(([off, at], i, L) => (L.every((q) => Math.abs(off) <= Math.abs(q[0]) + 0.01) ? at : 1e3))), k = Math.min(4, Math.floor(s / B) + 1), left = k * B - s, t = this.play.t + (r.k || 0) * 0.55, bag = BAG[Math.min(4, k)]; if (left < 5.5 || b.act) return [bag[0], bag[1], 0.2];
    const y = Math.atan2(q[0] - b.x, -(q[1] - b.y)) - b.yaw, off = Math.abs(Math.atan2(Math.sin(y), Math.cos(y))); if (t % 1.25 < 0.7) return off < 2.5 ? q : k > 2 ? [-3, B + 1, 1.7] : [B + 1, -3, 1.7]; return left > 9 && k > 1 && t % 2.5 > 1.25 ? (k < 4 ? [-3, B + 1, 1.7] : [bag[0], bag[1], 1]) : [bag[0], bag[1], 0.6];
  }
  of(tag) { for (const [b, a] of this.map) if (b.tag === tag) return a; return null; }
  setMe(tag) { for (const a of this.on) { a.a.fade(1); a.clear = 1; } if (this.me) { this.me.a.hideHead(false); this.me.a.fade(1); this.me.lodBias = 0; this.me.fp = null; } this.me = tag ? this.of(tag) : null; if (this.me) { this.me.a.hideHead(true); this.me.lodBias = -99; this.me.look(null); this.me.fp = { w: 0, yaw: this.me.yaw, on: true }; } return this.me; }
  clearBats() { for (const b of this.bats) b.m.visible = false; }
  dropBat(a, at) { // 놓은 방망이가 바닥에 떨어짐
    let b = this.bats.find((x) => !x.m.visible); if (!b) { const src = new Actor({ clips: this.clips, outfit: 'batter', team: TEAMS.home }); b = { m: this.batMesh(src) }; src.dispose(); this.bats.push(b); this.scene.add(b.m); } b.m.visible = true; b.t = 0; const p = a.spot('hand_r', [0, 0.08, 0.03]); b.p = [p[0], p[1], p[2]]; b.v = [a.body.vx * 0.5 - 0.4, a.body.vy * 0.5 + 0.2, 0.6]; b.r = [0.4, a.yaw + 0.6, 0.2]; b.w = [2.2, 3.0, 1.0];
  }
  batMesh(act) { // 선수 모델 속 방망이를 떼어 냄
    const D = act.a.def, g = this.props.batGeo ||= (() => { const { merge } = Cast.lib, m = merge(['bat'], 0, 0), c = new THREE.BufferGeometry(), P = m.attributes.position, h = D.head, i = D.ix.hand_r, q = new THREE.Quaternion().fromArray(D.rest, i * 4).invert(), pos = new Float32Array(P.count * 3), N = m.attributes.normal, nor = new Float32Array(P.count * 3), v = new THREE.Vector3(); for (let k = 0; k < P.count; k++) { v.fromBufferAttribute(P, k).sub(this.v.fromArray(h, i * 3)).applyQuaternion(q); v.toArray(pos, k * 3); v.set(N.getX(k), N.getY(k), N.getZ(k)).applyQuaternion(q).toArray(nor, k * 3); } c.setAttribute('position', new THREE.BufferAttribute(pos, 3)); c.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); c.setAttribute('uv', m.attributes.uv); c.setIndex(m.index); c.computeBoundingBox(); const bb = c.boundingBox, s = bb.getSize(new THREE.Vector3()), ct = bb.getCenter(new THREE.Vector3()); c.translate(-ct.x, -ct.y, -ct.z); { // 손잡이 끝에서 머리 끝까지의 축
        const Q = c.attributes.position, ax = s.x > s.y ? (s.x > s.z ? 0 : 2) : s.y > s.z ? 1 : 2, L = s.getComponent(ax), e = [0, 1].map(() => ({ c: new THREE.Vector3(), n: 0, r: 0 })); for (let k = 0; k < Q.count; k++) { const a = Q.getComponent(k, ax), j = a > L * 0.44 ? 1 : a < -L * 0.44 ? 0 : -1; if (j < 0) continue; e[j].c.add(v.fromBufferAttribute(Q, k)); e[j].n++; } for (const x of e) x.c.divideScalar(x.n || 1); for (let k = 0; k < Q.count; k++) { const a = Q.getComponent(k, ax), j = a > L * 0.3 ? 1 : a < -L * 0.3 ? 0 : -1; if (j >= 0) { v.fromBufferAttribute(Q, k); v.setComponent(ax, 0); const o = e[j].c.clone(); o.setComponent(ax, 0); e[j].r = Math.max(e[j].r, v.distanceTo(o)); } }
        const [knob, head] = e[0].r < e[1].r ? [e[0].c, e[1].c] : [e[1].c, e[0].c]; c.userData0 = { knob, dir: head.clone().sub(knob).normalize() }; }
      c.userData = { ...c.userData0, axis: s.x > s.y ? (s.x > s.z ? 'x' : 'z') : s.y > s.z ? 'y' : 'z' }; return c; })();
    const M = act.a.mats.gear, m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: M.map, roughness: 0.45 })); m.castShadow = true; return m;
  }
  // 번트: 두 손을 잇는 선에 방망이를 눕혀 놓음
  holdBat(a, on) {
    let h = a.held; if (!on) { if (h) h.visible = false; return; } if (!h) { const src = new Actor({ clips: this.clips, outfit: 'batter', team: TEAMS.home }); h = a.held = this.batMesh(src); src.dispose(); this.scene.add(h); }
    const L = a.spot('hand_l', [0, 0.082, 0.03]), R = a.spot('hand_r', [0, 0.082, 0.03]), D = this.v.set(R[0] - L[0], R[2] - L[2], -(R[1] - L[1])).normalize(), U = h.geometry.userData, k = U.knob.clone(); h.visible = true; h.quaternion.setFromUnitVectors(U.dir, D); k.applyQuaternion(h.quaternion); h.position.set(L[0], L[2], -L[1]).addScaledVector(D, -0.065).sub(k);
  }
  bat(dt) { for (const b of this.bats) { if (!b.m.visible || b.rest) continue; b.t += dt; b.v[2] -= 9.8 * dt; for (let k = 0; k < 3; k++) { b.p[k] += b.v[k] * dt; b.r[k] += b.w[k] * dt; } if (b.p[2] < 0.035) { b.p[2] = 0.035; b.v[2] = Math.abs(b.v[2]) > 0.7 ? -b.v[2] * 0.28 : 0; b.v[0] *= 0.6; b.v[1] *= 0.6; b.w = b.w.map((w) => w * 0.45); } b.m.position.set(b.p[0], b.p[2], -b.p[1]); const lie = Math.min(1, b.t / 0.5), ax = b.m.geometry.userData.axis; b.m.rotation.set(0, b.r[1], 0); if (ax === 'y') b.m.rotateZ(Math.PI / 2 * lie); else if (ax === 'z') b.m.rotateX(0.5 * (1 - lie)); else b.m.rotateZ(0.5 * (1 - lie)); } }

  // 공의 자리(three 좌표가 아니라 경기장 좌표)
  ballPos() {
    const P = this.play, b = P.ball, c = P.F?.[2], G = c?.mine && c.grab; if (G?.pitch && b.pitched) { const q = P.ballAt(), a = this.map.get(c), k = Math.max(0, Math.min(1, (P.t - G.t + 0.09) / 0.09)), e = k * k * (3 - 2 * k); if (!e || !a?.body) return q; const s = a.pocket(); return q.map((v, i) => v + (s[i] - v) * e); } if (b.mode !== 'held') return P.ballAt(); const f = P.holder, a = this.map.get(f); if (!a || !a.body) return P.ballAt(); const A = a.act, n = A?.name || '';
    const hand = n.startsWith('Throw') || (n.startsWith('Field') && A.t > 0.45) || (n.startsWith('Pitch') && A.t > (MOVE[n].knee || 0.5) + 0.12) || (n === 'CatchHigh' && A.t > 0.62) || (n === 'Receive' && A.t > 0.5); return hand ? a.handBall() : a.pocket();
  }
  sync(dt, cam) {
    const P = this.play; if (!P) return; this.ballP = this.ballP || P.ballAt();
    for (const [b, a] of this.map) {
      const bunt = b.act?.name === 'Bunt' && b.outfit === 'batter', fit = bunt ? 'runner' : b.outfit; if (a.info.r && fit && a.a.outfit !== fit) { if (a.a.outfit === 'batter' && !bunt && a.body && dt > 0) this.dropBat(a, b.p); a.a.setOutfit(fit); }
      a.follow(b, dt); const g = b.mine && b.show ? null : b.grab; if (g && a.gr !== g && g.t - P.t < 0.30) { a.gr = g; a.glove(g.q, { lead: Math.max(0.05, g.t - P.t), hold: 0.05, out: 0.28, max: g.run ? 0.95 : 0.5 }); }
      if (b.show && !g) { if (!a.reach?.keep) { a.glove(() => a.showAt, { lead: 0.25, hold: 1e9, max: 0.55 }); a.reach.keep = true; a.showAt = [...b.show]; } const k = 1 - Math.exp(-dt * 26); a.showAt.forEach((v, i) => { a.showAt[i] = v + (b.show[i] - v) * k; }); } else if (a.reach?.keep) { a.reach.keep = false; a.reach.hold = Math.max(0, a.reach.t); }   // 포수가 미트를 대고 있을 때
      a.update(dt, cam); if (bunt || a.held?.visible) { if (!bunt && b.outfit !== 'batter' && dt > 0) this.dropBat(a, b.p); this.holdBat(a, bunt); }
    }
    this.ballP = this.ballPos(); const m = this.props.ball, p = this.ballP; m.position.set(p[0], p[2], -p[1]); m.visible = P.ball.mode !== 'gone' && !(P.ball.mode === 'held' && this.map.get(P.holder)?.clear < 0.4);       // 비쳐 보이는 사람이 쥔 공은 함께 감춤
    if (P.ball.mode === 'live' && dt > 0) { const s = P.ball.spin || [40, 60, 10], w = Math.hypot(...s), k = P.ball.pitched || P.ball.thrown ? 1 : 0.6; this.q.setFromAxisAngle(this.v.set(s[0] / w, s[2] / w, -s[1] / w), Math.min(w * dt * k, 1.1)); m.quaternion.premultiply(this.q); } this.bat(dt);
  }
}
