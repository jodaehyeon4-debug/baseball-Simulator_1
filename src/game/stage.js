// 무대: 화면(WebGL)·야구장·선수·공을 불러와 한 장면으로 묶는다.
import * as THREE from 'three';
import { loadAthletes, merge } from '../gfx/athlete.js';
import { loadClips } from '../gfx/clips.js';
import { Park } from '../gfx/park.js';
import { Props } from '../gfx/props.js';
import { Cast } from '../gfx/cast.js';
import { Actor } from '../gfx/actor.js';
import { Fx } from '../gfx/fx.js';
Cast.lib = { merge };

export const FONTS = ['100px Yellowtail', '100px Graduate', '100px "Black Han Sans"', '600 40px "Barlow Condensed"', '700 40px "Barlow Condensed"', 'italic 800 40px "Barlow Condensed"'];

// 세워 든 화면에서는 위아래를 더 넓게 봐서, 좌우가 너무 좁아 옆 사람이 잘리는 일이 없게 함. 화각(fov)은 가로로 든 화면을 기준으로 적고, 여기서 한 번만 바꿈
export const widen = (aspect) => (aspect < 1 ? Math.min(1.45, aspect ** -0.5) : 1);
class Lens extends THREE.PerspectiveCamera {
  updateProjectionMatrix() { const f = this.fov, p = this.pane, k = p ? widen(this.aspect * p[2] / p[3]) / p[3] : widen(this.aspect); if (k !== 1) this.fov = 2 * THREE.MathUtils.RAD2DEG * Math.atan(Math.tan(f * THREE.MathUtils.DEG2RAD / 2) * k); super.updateProjectionMatrix(); this.fov = f; }
}

export class Stage {
  static async create({ canvas, base = 'assets/pro/', quality = 2, time = 'day', preserve = false, onProgress } = {}) {
    const S = new Stage(), step = (() => { let n = 0; return (p) => p.then((v) => { onProgress?.(++n / 5); return v; }); })(); S.quality = quality; S.base = base;
    S.r = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: preserve, powerPreference: 'high-performance', stencil: false }); S.r.shadowMap.enabled = true; S.r.shadowMap.type = THREE.PCFShadowMap; S.scene = new THREE.Scene(); S.cam = new Lens(50, 16 / 9, 0.06, 1200);
    const [, clips, park] = await Promise.all([step(loadAthletes({ base, size: quality > 1 ? 2048 : 1024, aniso: quality > 1 ? 8 : 4 })), step(loadClips(base + 'anim.bin')), step(Promise.all(FONTS.map((f) => document.fonts.load(f, '홍길동 Waves 27'))).then(() => Park.load({ base, quality, times: [time] })))]);
    S.clips = clips; S.park = park; S.scene.add(park.group); S.props = await step(Props.load({ base, park })); S.scene.add(S.props.group); await step(park.setTime(time, S.r, S.scene)); S.cast = new Cast({ scene: S.scene, clips, props: S.props }); S.fx = new Fx(S.scene); return S;
  }
  size(w, h, dpr = 1) { this.w = w; this.h = h; Actor.view.h = h * dpr; this.r.setPixelRatio(dpr); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  // 장면을 화면 옆이나 위로 밀어 둠(글이 가리는 자리를 피하려고). 화면 크기의 비율
  shift(x = 0, y = 0) { const c = this.cam; this.off = [x, y]; if (Math.abs(x) + Math.abs(y) > 0.002) c.setViewOffset(this.w, this.h, -x * this.w, -y * this.h, this.w, this.h); else if (c.view?.enabled) c.clearViewOffset(); c.updateProjectionMatrix(); }
  off = [0, 0];
  // 결과 판처럼 화면을 가리는 것이 있을 때: 남은 자리 [왼쪽, 위, 너비, 높이](비율)를 작은 화면으로 여기고, 장면 전체를 그 안에 담음. null이면 원래대로
  pane(r, dt = 0) {
    const c = this.cam; if (!r && !c.pane) return; const F = [0, 0, 1, 1], a = c.pane || F, b = r || F, e = r && dt ? 1 - Math.exp(-dt * 10) : 1, p = a.map((v, i) => (Math.abs(b[i] - v) < 0.002 ? b[i] : v + (b[i] - v) * e)); c.pane = r ? p : null; this.shift(p[0] + p[2] / 2 - 0.5, p[1] + p[3] / 2 - 0.5);
    const cut = !!r && p.every((v, i) => v === b[i]), g = this.r; g.setScissorTest(cut); if (cut) g.setScissor(p[0] * this.w, (1 - p[1] - p[3]) * this.h, p[2] * this.w, p[3] * this.h);          // 판에 가려서 안 보이는 쪽은 그리지 않음
  }
  // 가볍게: 몸을 덜 세밀하게 그리고 그림자를 두 장에 한 번만 새로 그림
  lite(v) { Actor.view.k = v ? 1.7 : 1; this.half = !!v; this.r.shadowMap.autoUpdate = !v; this.r.shadowMap.needsUpdate = true; this.park?.lite(v, this.r); }
  // 경기 중에 처음 그리느라 멈칫하지 않게, 쓸 셰이더를 미리 만들어 둠
  async warm() { const a = this.cast.on[0], hid = []; this.scene.traverse((o) => { if (!o.visible) hid.push(o); }); if (a) { a.a.hideHead(true); this.r.compile(this.scene, this.cam); a.a.hideHead(false); } await this.r.compileAsync(this.scene, this.cam); }
  // 멀리서 당겨 찍을 때는 가까운 쪽 한계를 밀어서, 옷과 살처럼 붙어 있는 면이 섞여 점이 생기지 않게 함
  near() { const c = this.cam, p = c.position; let d = this.close || 60; for (const a of this.cast?.on || []) d = Math.min(d, Math.hypot(p.x - a.x, p.z + a.y, Math.max(0, p.y - 2.2))); const n = Math.max(0.1, Math.min((d - 1.3) * 0.5, p.y * 0.6, 6)); if (Math.abs(n - c.near) > c.near * 0.15) { c.near = n; c.updateProjectionMatrix(); } }
  render() { this.near(); this.park.lens(this.cam); if (this.half && (this.tick = !this.tick)) this.r.shadowMap.needsUpdate = true; this.r.render(this.scene, this.cam); }
}
