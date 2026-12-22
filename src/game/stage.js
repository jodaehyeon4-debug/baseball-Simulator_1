// 무대: 화면(WebGL)·야구장·선수·공을 불러와 한 장면으로 묶는다.
import * as THREE from 'three';
import { loadAthletes, merge } from '../gfx/athlete.js';
import { loadClips } from '../gfx/clips.js';
import { Park } from '../gfx/park.js';
import { Props } from '../gfx/props.js';
import { Cast } from '../gfx/cast.js';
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
  size(w, h, dpr = 1) { this.w = w; this.h = h; this.r.setPixelRatio(dpr); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  render() { this.r.render(this.scene, this.cam); }
}
