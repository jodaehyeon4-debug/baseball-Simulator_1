// 효과음과 심판 콜
// - 방망이 소리·미트 소리는 파일 없이 Web Audio로 그때그때 합성(가볍고, 웨일북에서도 바로 됨)
// - 심판 콜("스트라이크!" 등)은 힉스필드로 만든 짧은 음성 파일(assets/voice/call_*.mp3)
import { MEDIA, mediaReady } from './media.js';
const KEY = 'bbsim.sfx';
let ctx = null, master = null, noiseBuf = null, callBus = null, reverb = null;
const buffers = {};            // 이름 → AudioBuffer
const CALLS = ['strike', 'ball', 'foul', 'out', 'safe', 'strikeout', 'walk', 'homerun', 'playball'];
const VOICE_DIR = './assets/voice/';

export const sfx = {
  on: (() => { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } })(),
  quietCalls: false,           // 규칙 영상 내레이션 중에는 심판 콜을 끔(말이 겹치지 않게)
  setOn(v) { this.on = v; try { localStorage.setItem(KEY, v ? 'on' : 'off'); } catch { /* 무시 */ } },
  crack(power = 1) { if (ready()) crack(power); },
  pop(power = 1) { if (ready()) pop(power); },
  call(name) {
    if (!this.on || this.quietCalls || !ready()) return;
    const b = buffers[name];
    if (!b) return;
    const s = ctx.createBufferSource(); s.buffer = b;
    // 심판 콜: 압축으로 크고 단단하게 + 야구장 울림(짧은 잔향)을 조금
    const g = ctx.createGain(); g.gain.value = 1.4;
    s.connect(g).connect(callBus);
    const wet = ctx.createGain(); wet.gain.value = 0.22;
    g.connect(wet).connect(reverb);
    s.start();
  },
};

function ready() {
  if (!sfx.on || !ctx) return false;
  if (ctx.state === 'suspended') ctx.resume();
  return true;
}

// 첫 클릭·터치 때 오디오를 깨움(브라우저 자동 재생 규칙)
function unlock() {
  if (ctx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0.8; master.connect(ctx.destination);
  callBus = ctx.createDynamicsCompressor();
  callBus.threshold.value = -24; callBus.knee.value = 6; callBus.ratio.value = 6; callBus.attack.value = 0.003; callBus.release.value = 0.15;
  const makeup = ctx.createGain(); makeup.gain.value = 1.6;
  callBus.connect(makeup).connect(ctx.destination);
  reverb = ctx.createConvolver();
  const len = Math.floor(ctx.sampleRate * 1.1), ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
  reverb.buffer = ir; reverb.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  mediaReady.then(() => { for (const c of CALLS) {
    if (!MEDIA.voice.has('call_' + c)) continue;
    fetch(`${VOICE_DIR}call_${c}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject()))
      .then((a) => ctx.decodeAudioData(a)).then((b) => { buffers[c] = b; }).catch(() => {});
  } });
}
if (typeof window !== 'undefined') {
  for (const ev of ['pointerdown', 'keydown', 'touchstart']) window.addEventListener(ev, unlock, { once: false, passive: true });
}

function noise(t, dur, { type = 'bandpass', freq = 2000, q = 1, gain = 1, decay = dur } = {}) {
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + decay);
  s.connect(f).connect(g).connect(master);
  s.start(t, Math.random() * 0.3, dur);
}
function tone(t, f0, f1, dur, gain, type = 'sine') {
  const o = ctx.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.02);
}

// 나무 방망이 '딱': 아주 짧은 고음 잡음 + 나무 울림 두 개
function crack(p) {
  const t = ctx.currentTime;
  const k = Math.min(1.2, Math.max(0.35, p));
  noise(t, 0.05, { type: 'highpass', freq: 1800, gain: 0.9 * k, decay: 0.04 });
  noise(t, 0.12, { type: 'bandpass', freq: 1100, q: 6, gain: 0.7 * k, decay: 0.1 });
  tone(t, 820, 640, 0.09, 0.35 * k, 'triangle');
  tone(t, 1650, 1400, 0.05, 0.18 * k, 'triangle');
}
// 가죽 미트 '퍽': 낮은 쿵 + 짧은 잡음
function pop(p) {
  const t = ctx.currentTime;
  const k = Math.min(1.2, Math.max(0.3, p));
  noise(t, 0.07, { type: 'lowpass', freq: 900, gain: 1.0 * k, decay: 0.06 });
  tone(t, 180, 90, 0.08, 0.6 * k);
}
