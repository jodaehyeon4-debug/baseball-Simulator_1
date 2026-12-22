"""경기 소리 만들기: 방망이, 글러브, 발, 흙, 오르간. 물리 모형으로 합성한 소리에 CC0 녹음(Kenney 등)을 얇게 겹쳐 만든다.

python3 make.py 녹음폴더 나올파일.bin [미리듣기폴더]
나오는 파일: 'SND1' + 머리 길이(uint32) + JSON{이름: [시작, 길이]} + mp3 조각들
"""
import json, os, struct, subprocess, sys, tempfile
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt, resample_poly

SR = 48000
R = np.random.default_rng(7)
src, out = sys.argv[1], sys.argv[2]
S = {}

def n_(t): return int(round(t * SR))
def T(d): return np.arange(n_(d)) / SR
def band(x, lo=None, hi=None, order=2):
    if lo and hi: s = butter(order, [lo, hi], 'band', fs=SR, output='sos')
    elif lo: s = butter(order, lo, 'high', fs=SR, output='sos')
    else: s = butter(order, hi, 'low', fs=SR, output='sos')
    return sosfilt(s, x)
def noise(d): return R.standard_normal(n_(d))
def env(d, a, decay, hold=0.0):
    """a초 만에 올라가 hold초 머물고, decay초마다 −60dB로 줄어드는 모양"""
    t = T(d); e = np.minimum(1, t / max(a, 1e-5)); return e * np.where(t < a + hold, 1, np.exp(-6.9 * (t - a - hold) / decay))
def mode(d, f, amp, t60, ph=0.0, glide=0.0): t = T(d); return amp * np.sin(2 * np.pi * (f * t + glide * f * (np.exp(-t / 0.02) * -0.02 + 0.02)) + ph) * np.exp(-6.9 * t / t60) * np.minimum(1, t / 0.0004)
def rec(name, a=0, b=None, gain=1.0, pitch=1.0, fade=0.01):
    """녹음에서 가장 센 순간부터 잘라 옴"""
    sr, x = wavfile.read(os.path.join(src, name + '.wav')); x = x.astype(float) / 32768; e = np.convolve(x ** 2, np.ones(96) / 96, 'same'); i = np.argmax(e > e.max() * 0.08); x = x[max(0, i - n_(0.001)):]
    if pitch != 1: x = resample_poly(x, 100, int(round(100 * pitch)))
    x = x[n_(a):n_(b) if b else None]; k = min(len(x), n_(fade)); x[-k:] *= np.linspace(1, 0, k); return x / (np.abs(x).max() + 1e-9) * gain
def mix(d, *L):
    y = np.zeros(n_(d))
    for x, at in [(l if isinstance(l, tuple) else (l, 0)) for l in L]:
        i = n_(at); k = min(len(x), len(y) - i)
        if k > 0: y[i:i + k] += x[:k]
    return y
def drive(x, k): return np.tanh(x * k) / np.tanh(k)
def put(name, x, peak=0.9, fade=0.012):
    x = band(x, 28); k = min(len(x), n_(fade)); x[-k:] *= np.linspace(1, 0, k) ** 2; S[name] = x / (np.abs(x).max() + 1e-9) * peak

# ── 방망이: 나무 방망이가 휘며 떠는 소리(170, 560, 1130Hz …)와 공이 눌렸다 튀는 1ms짜리 충격 ──
def crack(d, sweet, bright, seed):
    r = np.random.default_rng(seed); j = lambda s=0.03: 1 + r.uniform(-s, s)
    F = [(171, 0.9 * (1 - sweet) + 0.10, 0.20), (565, 0.85 * (1 - sweet) + 0.20, 0.13), (1135, 0.75, 0.085), (1820, 0.95 * bright, 0.060), (2580, 0.80 * bright, 0.046), (3420, 0.55 * bright, 0.036), (4500, 0.34 * bright, 0.026)]
    y = sum(mode(d, f * j(), a, t60 * j(0.12), r.uniform(0, 6.28)) for f, a, t60 in F); t = T(d); pulse = np.sin(np.pi * np.minimum(t / 0.0011, 1)).clip(0) ** 1.5; click = band(noise(d), 1400, 9000) * env(d, 0.0003, 0.016) * 0.9 * bright; body = band(noise(d), 700, 3400) * env(d, 0.0004, 0.045) * 0.55
    y = y * 0.42 + band(pulse, None, 7000) * 1.5 + click + body; return drive(y, 1.6 + bright)
chop = lambda p, g: rec('chop', 0, 0.14, g, p)
for i, p in enumerate([1.02, 0.94, 1.10]): put(f'bat{i}', mix(0.34, crack(0.34, 0.94, 1.0, 11 + i) * 0.9, chop(p, 0.75), rec(f'impact_wood_light_00{i}', 0, 0.12, 0.22, 1.25), (crack(0.2, 0.95, 0.4, 31 + i) * 0.20, 0.0062)), 0.98)
for i, p in enumerate([0.78, 0.86]): put(f'dull{i}', mix(0.34, crack(0.34, 0.20, 0.42, 51 + i) * 0.8, rec(f'impact_wood_medium_00{i}', 0, 0.2, 0.75, 1.15), chop(p, 0.30)), 0.85)
for i in range(2): put(f'tip{i}', mix(0.12, crack(0.12, 0.9, 1.0, 71 + i) * 0.35, band(noise(0.12), 2200, 9000) * env(0.12, 0.0002, 0.020) * 0.8, rec('impact_wood_light_002', 0, 0.06, 0.25, 1.7 + 0.2 * i)), 0.5)
for i in range(2): put(f'bunt{i}', mix(0.20, crack(0.20, 0.55, 0.35, 81 + i) * 0.55, rec(f'impact_wood_light_00{i + 1}', 0, 0.16, 0.7, 1.05 + 0.1 * i), rec('impact_punch_medium_000', 0, 0.08, 0.2, 1.4)), 0.6)
for i in range(2): put(f'drop{i}', mix(0.62, rec(f'impact_wood_light_00{i}', 0, 0.2, 0.7, 1.0), (rec(f'impact_wood_light_00{i + 1}', 0, 0.2, 0.45, 1.12), 0.105), (rec('impact_wood_light_000', 0, 0.16, 0.25, 1.2), 0.19), (rec('impact_wood_light_001', 0, 0.14, 0.13, 1.25), 0.25)), 0.45)

# ── 글러브: 가죽을 때리는 날카로운 소리와 손바닥 속 공기 주머니의 울림 ──
def pop(d, snap, deep, seed, tail=1.0):
    r = np.random.default_rng(seed); j = lambda s=0.05: 1 + r.uniform(-s, s); nz = r.standard_normal(n_(d)); t = T(d); y = band(nz, 900, 4800) * env(d, 0.0003, 0.028 * tail) * snap + band(nz, 380, 1500) * env(d, 0.0005, 0.060 * tail) * 1.0
    y += mode(d, 470 * j(), 0.65, 0.075 * tail) + mode(d, 890 * j(), 0.50 * snap, 0.050 * tail) + mode(d, 185 * j(), 0.7 * deep, 0.085, glide=0.6) + mode(d, 96 * j(), 0.55 * deep, 0.11, glide=0.8); return drive(y * 0.62, 1.8)
for i in range(3): put(f'mitt{i}', mix(0.36, pop(0.30, 1.25, 1.0, 101 + i, 1.15), rec(f'impact_punch_medium_00{i}', 0, 0.16, 0.42, 1.25), rec(f'footstep_concrete_00{i}', 0, 0.05, 0.30, 0.9), (rec('dropLeather', 0, 0.2, 0.10, 1.2), 0.07)), 0.95)
for i in range(3): put(f'glove{i}', mix(0.26, pop(0.22, 0.95, 0.55, 121 + i, 0.85), rec(f'impact_punch_medium_00{i}', 0, 0.12, 0.26, 1.6), (rec('handleSmallLeather', 0, 0.16, 0.08), 0.05)), 0.72)
for i in range(2): put(f'pick{i}', mix(0.30, pop(0.20, 0.45, 0.5, 131 + i, 0.8) * 0.7, band(noise(0.22), 700, 5200) * env(0.22, 0.012, 0.13) * 0.20, (rec('handleSmallLeather2', 0, 0.2, 0.10), 0.04)), 0.55)
for i in range(2): put(f'pad{i}', mix(0.30, pop(0.24, 0.25, 1.2, 141 + i, 0.9) * 0.6, rec(f'impact_soft_heavy_00{i}', 0, 0.2, 0.5, 1.5), rec(f'cloth{i + 1}', 0, 0.18, 0.2)), 0.6)                         # 몸이나 보호대에 맞음, 태그

# ── 바람 가르는 소리 ──
def whoosh(d, f0, f1, peak, width, seed, q=0.55):
    r = np.random.default_rng(seed); t = T(d); u = (t - peak) / width; e = np.exp(-u * u * np.where(u < 0, 1.0, 1.9)); f = f0 + (f1 - f0) * e; x = r.standard_normal(len(t)); y = np.zeros(len(t)); lo = bp = 0.0
    for i in range(len(t)): g = 2 * np.sin(np.pi * min(f[i], 7000) / SR); lo += g * bp; hp = x[i] - lo - q * bp; bp += g * hp; y[i] = bp
    flut = 1 + 0.28 * band(r.standard_normal(len(t)), None, 34, 1) * 14; return y * e * np.clip(flut, 0.3, 1.8)
for i in range(2): put(f'swing{i}', whoosh(0.34, 180, 1050 + 120 * i, 0.165, 0.062, 151 + i) + 0.35 * whoosh(0.34, 500, 2600, 0.168, 0.045, 161 + i), 0.62)
for i in range(2): put(f'arm{i}', whoosh(0.28, 260, 1500, 0.13, 0.055, 171 + i), 0.36)
put('hiss', whoosh(0.46, 900, 5200, 0.24, 0.075, 181, 0.8) + 0.5 * whoosh(0.46, 1600, 7000, 0.245, 0.05, 182, 0.9), 0.40)                               # 공이 바로 옆을 지나갈 때

# ── 발과 흙 ──
def grit(d, lo, hi, rate, seed, dec): # 모래알이 부딪히는 소리: 드문드문 터지는 아주 짧은 잡음
    r = np.random.default_rng(seed); y = np.zeros(n_(d)); k = r.poisson(rate * d)
    for at, a in zip(r.uniform(0, 1, k) ** 1.7 * d, r.exponential(1, k)): i = n_(at); m = min(n_(r.uniform(0.0015, 0.006)), len(y) - i); y[i:i + m] += a * r.standard_normal(m) * np.linspace(1, 0, m) ** 2 * np.exp(-at / dec)
    return band(y, lo, hi)
for i in range(4): put(f'dirt{i}', mix(0.24, mode(0.12, 105 + 9 * i, 0.55, 0.075, glide=0.7), grit(0.2, 900, 6500, 900, 201 + i, 0.045) * 0.42, band(noise(0.1), 250, 1400) * env(0.1, 0.002, 0.05) * 0.32, rec(f'footstep_snow_00{i}', 0, 0.16, 0.28, 1.35), (rec(f'footstep_carpet_00{i}', 0, 0.1, 0.22, 1.1), 0.045)), 0.5)
for i in range(4): put(f'grass{i}', mix(0.22, mode(0.12, 88 + 7 * i, 0.42, 0.075, glide=0.6), band(noise(0.16), 1600, 7500) * env(0.16, 0.010, 0.085) * 0.16, rec(f'footstep_grass_00{i}', 0, 0.15, 0.42, 1.0), rec(f'footstep_carpet_00{i}', 0, 0.12, 0.30, 0.95)), 0.42)
for i in range(2): put(f'bag{i}', mix(0.24, mode(0.2, 124 + 12 * i, 0.8, 0.10, glide=0.8), band(noise(0.1), 300, 2200) * env(0.1, 0.001, 0.035) * 0.45, rec(f'impact_soft_medium_00{i}', 0, 0.14, 0.5, 1.2), rec(f'footstep_carpet_00{i + 1}', 0, 0.1, 0.3, 1.25)), 0.62)
def scrape(d, seed, wet=0.0):
    r = np.random.default_rng(seed); t = T(d); e = np.minimum(1, t / 0.05) * np.exp(-np.maximum(0, t - d * 0.42) / (d * 0.17)); am = 1 + 0.5 * band(r.standard_normal(len(t)), None, 26, 1) * 16; x = r.standard_normal(len(t)); return (band(x, 260, 1500) * 0.55 + band(x, 1500, 6200) * (0.42 - 0.2 * wet)) * e * np.clip(am, 0.35, 1.9) + grit(d, 1200, 7500, 700 * (1 - wet), seed + 1, d * 0.5) * 0.35
for i in range(2): put(f'slide{i}', mix(0.95, scrape(0.9, 211 + 2 * i) * 0.8, mode(0.2, 84, 0.9, 0.13, glide=0.9), rec(f'impact_soft_heavy_00{i}', 0, 0.2, 0.5, 1.2), (rec('sfx100v2_stones_01', 0, 0.35, 0.10, 1.2), 0.15)), 0.72)
for i in range(2): put(f'dive{i}', mix(0.62, mode(0.24, 76 + 6 * i, 1.0, 0.16, glide=0.9), rec(f'impact_soft_heavy_00{i + 1}', 0, 0.25, 0.7, 1.05), rec('cloth3', 0, 0.25, 0.28), (scrape(0.5, 221 + 2 * i, 0.6) * 0.40, 0.03)), 0.72)
for i in range(3): put(f'hop{i}', mix(0.16, mode(0.12, 158 + 20 * i, 0.8, 0.055, glide=0.9), band(noise(0.06), 500, 3200) * env(0.06, 0.0005, 0.022) * 0.55, grit(0.12, 1000, 6000, 500, 231 + i, 0.03) * 0.30), 0.5)                       # 흙에 튀는 공
for i in range(3): put(f'turf{i}', mix(0.16, mode(0.12, 122 + 12 * i, 0.7, 0.055, glide=0.8), band(noise(0.08), 700, 4000) * env(0.08, 0.002, 0.035) * 0.20, rec(f'footstep_carpet_00{i}', 0, 0.1, 0.3, 1.2)), 0.42)                 # 잔디에 튀는 공
for i in range(2): put(f'wall{i}', mix(0.40, mode(0.3, 92 + 8 * i, 1.0, 0.15, glide=0.7), mode(0.3, 212, 0.4, 0.09), rec(f'impact_soft_heavy_00{i + 2}', 0, 0.3, 0.7, 0.95), band(noise(0.1), 300, 1800) * env(0.1, 0.0008, 0.05) * 0.4), 0.8)

# ── 경기장 오르간: 음악으로 알리는 소리. 가락은 새로 지음 ──
def organ(notes, d, gain=1.0, seed=0):
    r = np.random.default_rng(seed); y = np.zeros(n_(d)); t = T(d)
    for at, dur, keys, a in notes:
        i, m = n_(at), n_(dur); u = np.arange(m) / SR; e = np.minimum(1, u / 0.006) * np.minimum(1, (dur - u) / 0.035)
        for k in keys:
            f = 440 * 2 ** ((k - 69) / 12); w = sum(b * np.sin(2 * np.pi * f * h * u + r.uniform(0, 6.28)) for h, b in [(0.5, 0.42), (1, 1.0), (1.5, 0.52), (2, 0.62), (3, 0.24), (4, 0.30), (6, 0.10), (8, 0.13)] if f * h < 9000); click = band(r.standard_normal(m), 1800, 6000) * np.exp(-u / 0.004) * 0.35; y[i:i + m] += (w + click) * e * a
    rot = 1 + 0.10 * np.sin(2 * np.pi * 6.4 * t); y = drive(y * rot * 0.16, 1.5); wet = np.zeros(len(y) + n_(0.5))
    for dl, g in [(0.013, .30), (0.031, .24), (0.057, .20), (0.089, .15), (0.137, .11), (0.21, .07), (0.33, .045)]: wet[n_(dl):n_(dl) + len(y)] += band(y, None, 3200) * g
    return (y + wet[:len(y)]) * gain
C = lambda r, *q: [r + k for k in q]
put('good', organ([(0, .12, [67, 72, 76], .8), (.12, .34, [72, 76, 79], 1)], 0.95, seed=1), 0.50, 0.35)
put('bad', organ([(0, .17, [64, 67], .8), (.17, .36, [62, 65], .8)], 0.95, seed=2), 0.38, 0.35)
put('half', organ([(0, .16, [60, 67], .8), (.18, .16, [64, 72], .8), (.36, .16, [67, 74], .8), (.54, .34, [69, 76], .9), (.92, .14, [67, 74], .8), (1.08, .62, [64, 67, 72], 1)], 2.2, seed=3), 0.50, 0.5)
put('win', organ([(0, .15, [67, 72], .8), (.16, .15, [69, 74], .8), (.32, .15, [71, 76], .8), (.48, .34, [72, 76, 79], 1), (.86, .15, [69, 74, 77], .9), (1.02, .15, [71, 76, 79], .9), (1.18, 1.0, [48, 60, 72, 76, 79, 84], 1)], 2.8, seed=4), 0.55, 0.6)
put('ready', organ([(0, .09, [72], .6), (.10, .16, [79], .6)], 0.55, seed=5), 0.26, 0.2)
# 느린 순간: 심장 소리와, 시간이 가라앉는 소리
thump = lambda f, a: mode(0.24, f, a, 0.16, glide=1.1) + mode(0.24, f * 2.02, a * 0.85, 0.11, glide=0.8) + mode(0.24, f * 3.9, a * 0.42, 0.06, glide=0.5) + band(noise(0.24), 120, 520) * env(0.24, 0.004, 0.05) * a * 0.35   # 작은 스피커에서도 들리게 배음을 넣음
put('heart', drive(mix(0.5, thump(62, 1.0), (thump(54, 0.72), 0.20)), 2.6), 0.8, 0.05)
t = T(0.55); put('dip', whoosh(0.55, 90, 620, 0.12, 0.13, 191, 0.7) * 0.8 + 0.5 * np.sin(2 * np.pi * (150 * t - 95 * t ** 2)) * np.minimum(1, t / 0.03) * np.exp(-t / 0.16), 0.5, 0.08)
# 단추 소리: 나무 조각을 톡 치는 소리
wood = lambda f, d=0.09: mode(d, f, 0.8, 0.045) + mode(d, f * 2.71, 0.35, 0.02) + band(noise(d), 1500, 6000) * env(d, 0.0003, 0.008) * 0.25
put('tick', wood(1250), 0.22); put('ok', mix(0.14, wood(980), (wood(1480), 0.045)), 0.30); put('back', mix(0.14, wood(1180), (wood(820), 0.045)), 0.26)

# ── 꾸러미로 묶기 ──
tmp = tempfile.mkdtemp(); H, B, at = {}, [], 0
for k, x in S.items():
    w = os.path.join(tmp, k + '.wav'); m = os.path.join(tmp, k + '.mp3'); wavfile.write(w, SR, (np.clip(x, -1, 1) * 32767).astype(np.int16)); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', w, '-ac', '1', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '96k', '-write_xing', '1', m], check=True); d = open(m, 'rb').read(); H[k] = [at, len(d)]; B.append(d); at += len(d)
    if len(sys.argv) > 3: os.makedirs(sys.argv[3], exist_ok=True); os.replace(w, os.path.join(sys.argv[3], k + '.wav'))
j = json.dumps(H).encode(); j += b' ' * (-len(j) % 4); open(out, 'wb').write(b'SND1' + struct.pack('<I', len(j)) + j + b''.join(B)); print(len(S), 'sounds', os.path.getsize(out) // 1024, 'KB')
