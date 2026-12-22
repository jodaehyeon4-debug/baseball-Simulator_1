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

export class Stage {
  static async create({ canvas, base = 'assets/pro/', quality = 2, time = 'day', preserve = false, onProgress } = {}) {
    const S = new Stage(), step = (() => { let n = 0; return (p) => p.then((v) => { onProgress?.(++n / 5); return v; }); })(); S.quality = quality; S.base = base;
    S.r = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: preserve, powerPreference: 'high-performance', stencil: false }); S.r.shadowMap.enabled = true; S.r.shadowMap.type = THREE.PCFShadowMap; S.scene = new THREE.Scene(); S.cam = new THREE.PerspectiveCamera(50, 16 / 9, 0.06, 1200);
    const [, clips, park] = await Promise.all([step(loadAthletes({ base, size: quality > 1 ? 2048 : 1024, aniso: quality > 1 ? 8 : 4 })), step(loadClips(base + 'anim.bin')), step(Promise.all(FONTS.map((f) => document.fonts.load(f, '홍길동 Waves 27'))).then(() => Park.load({ base, quality, times: [time] })))]);
    S.clips = clips; S.park = park; S.scene.add(park.group); S.props = await step(Props.load({ base, park })); S.scene.add(S.props.group); await step(park.setTime(time, S.r, S.scene)); S.cast = new Cast({ scene: S.scene, clips, props: S.props }); S.fx = new Fx(S.scene); return S;
  }
  size(w, h, dpr = 1) { this.w = w; this.h = h; Actor.view.h = h * dpr; this.r.setPixelRatio(dpr); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  // 장면을 화면 옆이나 위로 밀어 둠(글이 가리는 자리를 피하려고). 화면 크기의 비율
  shift(x = 0, y = 0) { const c = this.cam; this.off = [x, y]; if (Math.abs(x) + Math.abs(y) > 0.002) c.setViewOffset(this.w, this.h, -x * this.w, -y * this.h, this.w, this.h); else if (c.view?.enabled) c.clearViewOffset(); c.updateProjectionMatrix(); }
  off = [0, 0];
  // 가볍게: 몸을 덜 세밀하게 그리고 그림자를 두 장에 한 번만 새로 그림
  lite(v) { Actor.view.k = v ? 1.7 : 1; this.half = !!v; this.r.shadowMap.autoUpdate = !v; this.r.shadowMap.needsUpdate = true; }
  // 경기 중에 처음 그리느라 멈칫하지 않게, 쓸 셰이더를 미리 만들어 둠
  async warm() { const a = this.cast.on[0], hid = []; this.scene.traverse((o) => { if (!o.visible) hid.push(o); }); if (a) { a.a.hideHead(true); this.r.compile(this.scene, this.cam); a.a.hideHead(false); } await this.r.compileAsync(this.scene, this.cam); }
  // 멀리서 당겨 찍을 때는 가까운 쪽 한계를 밀어서, 옷과 살처럼 붙어 있는 면이 섞여 점이 생기지 않게 함
  near() { const c = this.cam, p = c.position; let d = 60; for (const a of this.cast?.on || []) d = Math.min(d, Math.hypot(p.x - a.x, p.z + a.y, Math.max(0, p.y - 2.2))); const n = Math.max(0.1, Math.min((d - 1.3) * 0.5, p.y * 0.6, 6)); if (Math.abs(n - c.near) > c.near * 0.15) { c.near = n; c.updateProjectionMatrix(); } }
  render() { this.near(); if (this.half && (this.tick = !this.tick)) this.r.shadowMap.needsUpdate = true; this.r.render(this.scene, this.cam); }
}
