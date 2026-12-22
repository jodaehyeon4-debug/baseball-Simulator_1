// 동작 묶음(anim.bin) 읽기와 표본 뽑기
import { Pose } from './rig.js';

export class Clip {
  constructor(name, meta, t, q, p, nb) { Object.assign(this, meta); this.name = name; this.t = t; this.q = q; this.p = p; this.nb = nb; this.k = 0; this.ev = meta.ev || {}; }
  // 시각 s의 자세 → out(Pose)
  sample(s, out) {
    const { t, q, p, nb } = this, n = t.length;
    if (this.loop) { s %= this.dur; if (s < 0) s += this.dur; } else s = Math.max(0, Math.min(this.dur, s));
    let k = this.k; if (k > n - 2 || t[k] > s) k = 0;
    while (k < n - 2 && t[k + 1] <= s) k++;
    this.k = k;
    const f = t[k + 1] > t[k] ? (s - t[k]) / (t[k + 1] - t[k]) : 0, a = k * nb * 4, b = (k + 1) * nb * 4, o = out.q;
    for (let i = 0; i < nb * 4; i += 4) {
      const ax = q[a + i], ay = q[a + i + 1], az = q[a + i + 2], aw = q[a + i + 3];
      let bx = q[b + i], by = q[b + i + 1], bz = q[b + i + 2], bw = q[b + i + 3];
      const g = ax * bx + ay * by + az * bz + aw * bw < 0 ? -f : f, h = 1 - f;
      const x = ax * h + bx * g, y = ay * h + by * g, z = az * h + bz * g, w = aw * h + bw * g, l = 1 / Math.hypot(x, y, z, w);
      o[i] = x * l; o[i + 1] = y * l; o[i + 2] = z * l; o[i + 3] = w * l;
    }
    const j = k * 3;
    for (let i = 0; i < 3; i++) out.p[i] = p[j + i] + (p[j + 3 + i] - p[j + i]) * f;
    return out;
  }
}

export async function loadClips(url) {
  const buf = await (await fetch(url)).arrayBuffer(), hl = new DataView(buf).getUint32(4, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, hl))), base = 8 + hl, nb = head.bones.length, out = {};
  for (const [name, c] of Object.entries(head.clips)) {
    const t = new Float32Array(buf, base + c.t, c.n), qi = new Int16Array(buf, base + c.q, c.n * nb * 4), p = new Float32Array(buf, base + c.p, c.n * 3);
    out[name] = new Clip(name, c, t, qi, p, nb);
  }
  return out;
}
export { Pose };
