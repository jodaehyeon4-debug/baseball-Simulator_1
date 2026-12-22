// 동작 묶음(BBAN) 쓰기: src/gfx/clips.js가 읽는 형식. 이미 있는 묶음(모션 캡처)을 합칠 수 있음
import fs from 'node:fs';
export function read(path) {
  const b = fs.readFileSync(path), hl = b.readUInt32LE(4), h = JSON.parse(b.subarray(8, 8 + hl).toString('utf8')), base = 8 + hl, nb = h.bones.length, out = {};
  for (const [name, c] of Object.entries(h.clips)) {
    const { n, t, q, p, dur, ...meta } = c, ab = (o, len) => b.buffer.slice(b.byteOffset + base + o, b.byteOffset + base + o + len);
    out[name] = { ...meta, T: new Float32Array(ab(t, n * 4)), Q: new Int16Array(ab(q, n * nb * 8)), P: new Float32Array(ab(p, n * 12)) };
  }
  return { bones: h.bones, parent: h.parent, clips: out };
}
export function write(path, bones, parent, clips) {
  const parts = []; let o = 0; const put = (a) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - (b.length % 4)) % 4, at = o; parts.push(b, Buffer.alloc(pad)); o += b.length + pad; return at; };
  const head = { bones, parent, clips: {} };
  for (const [name, c] of Object.entries(clips)) { const { T, Q, P, ...meta } = c; head.clips[name] = { ...meta, n: T.length, dur: +(T.at(-1) - T[0]).toFixed(5), t: put(T), q: put(Q), p: put(P) }; }
  let h = Buffer.from(JSON.stringify(head)); h = Buffer.concat([h, Buffer.alloc((4 - (h.length % 4)) % 4, 32)]);
  const L = Buffer.alloc(4); L.writeUInt32LE(h.length); const all = Buffer.concat([Buffer.from('BBAN'), L, h, ...parts]); fs.writeFileSync(path, all); return all.length;
}
export function quant(c, meta = {}) { const nb4 = c.q[0].length, Q = new Int16Array(c.t.length * nb4), P = new Float32Array(c.t.length * 3); c.q.forEach((q, i) => { for (let k = 0; k < nb4; k++) Q[i * nb4 + k] = Math.round(Math.max(-1, Math.min(1, q[k])) * 32767); P.set(c.p[i], i * 3); }); return { ...meta, T: Float32Array.from(c.t), Q, P }; }
