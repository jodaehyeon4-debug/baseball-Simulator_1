"""관중 소리 만들기: 웅성거림, 함성, 탄식, 박수. 녹음은 하나도 쓰지 않고, 수백 명의 목소리를 한 사람씩 셈해서 겹친다.

python3 crowd.py 나올파일.bin [미리듣기폴더]
한 사람 = 성대의 떨림(톱니파) + 숨소리를 입 모양(포먼트)으로 거른 것. 사람마다 목소리 높이, 입 크기, 외치는 때가 다르다.
나오는 파일의 모양은 make.py와 같다.
"""
import json, os, struct, subprocess, sys, tempfile
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, fftconvolve, sosfilt, iirpeak, lfilter

SR = 32000
R = np.random.default_rng(1982)
S = {}
def n_(t): return int(round(t * SR))
def T(d): return np.arange(n_(d)) / SR
def band(x, lo=None, hi=None, order=2):
    s = butter(order, [lo, hi], 'band', fs=SR, output='sos') if lo and hi else butter(order, lo, 'high', fs=SR, output='sos') if lo else butter(order, hi, 'low', fs=SR, output='sos')
    return sosfilt(s, x, axis=-1)
VOW = {'a': [(780, 90, 1.0), (1250, 110, 0.75), (2650, 170, 0.35), (3500, 250, 0.2)], 'o': [(500, 80, 1.0), (900, 100, 0.6), (2550, 170, 0.18), (3400, 250, 0.1)], 'e': [(540, 80, 1.0), (1800, 130, 0.55), (2600, 170, 0.35), (3500, 250, 0.2)], 'eo': [(630, 85, 1.0), (1020, 100, 0.7), (2600, 170, 0.25), (3500, 250, 0.14)]}
def mouth(x, v, k):
    y = np.zeros_like(x)
    for f, bw, a in VOW[v]: b, d = iirpeak(min(f * k, SR * 0.45), max(1.5, f * k / (bw * 1.5)), fs=SR); y += a * lfilter(b, d, x)
    return y
def saw(f):
    """높이가 바뀌는 톱니파(모서리를 다듬어 거친 소리를 없앰)"""
    dt = f / SR; p = (np.cumsum(dt) + R.random()) % 1; y = 2 * p - 1; a = p < dt; y[a] -= -(1 - p[a] / dt[a]) ** 2; b = p > 1 - dt; y[b] -= (1 - (1 - p[b]) / dt[b]) ** 2; return y
def people(d, N, vow, start, length, f0, glide, breath=0.35, again=0.0, wob=0.02):
    """N명이 외치는 소리(좌, 우). start(): 언제 외치나, length(): 얼마나 길게, glide(u): 외치는 동안 높이가 어떻게 바뀌나(0~1)"""
    out = np.zeros((2, n_(d)))
    G = 10
    for g in range(G):
        k = 0.92 + 0.42 * g / (G - 1); buf = np.zeros((2, n_(d))); hi = g >= G // 2
        for _ in range(max(1, N // G)):
            t, pan, base, loud = start(), R.random(), f0 * (1.75 if hi else 1) * 2 ** R.normal(0, 0.17), 10 ** (R.normal(0, 5) / 20)
            while t < d:
                L = max(0.12, length()); i = n_(max(0, t)); m = min(n_(L), n_(d) - i)
                if m > 400:
                    u = np.arange(m) / m; x = np.arange(m) / SR; f = base * glide(u) * (1 + wob * np.sin(2 * np.pi * (5 + R.random() * 2) * x + R.random() * 6)) * (1 + 0.006 * np.cumsum(R.normal(0, 1, m // 512 + 2)).repeat(512)[:m])
                    e = np.minimum(1, x / 0.05) * np.minimum(1, (1 - u) / 0.35) ** 1.3; y = (saw(np.clip(f, 60, 1100)) + breath * R.normal(0, 1, m)) * e * loud; buf[0, i:i + m] += y * np.cos(pan * np.pi / 2); buf[1, i:i + m] += y * np.sin(pan * np.pi / 2)
                if R.random() > again: break
                t += L + 0.12 + R.exponential(0.35)
        v = vow if isinstance(vow, str) else vow[g % len(vow)]; out += np.stack([mouth(b, v, k) for b in buf])
    return out
def hall(x, wet=0.55, t60=1.5):
    """야구장의 울림: 건너편 관중석에서 되돌아오는 소리까지"""
    n = n_(t60); t = np.arange(n) / SR; o = []
    for c in range(2):
        h = R.normal(0, 1, n) * np.exp(-6.9 * t / t60) * np.minimum(1, t / 0.02); h = band(h, 180, 3800); h /= np.sqrt((h ** 2).sum()); h[n_(0.31 + 0.02 * c)] += 0.18; o.append(fftconvolve(x[c], h)[:x.shape[1]])
    return x * (1 - wet * 0.5) + np.stack(o) * wet
def claps(d, N, rate, on=lambda t: 1.0):
    """N명의 박수. 손뼉 하나는 짧은 잡음이고 사람마다 높이가 다름"""
    out = np.zeros((2, n_(d))); grains = []
    for _ in range(40): f = R.uniform(800, 2600); m = n_(0.03); x = np.arange(m) / SR; b, a = iirpeak(f, 1.6, fs=SR); grains.append(lfilter(b, a, R.normal(0, 1, m) * np.exp(-x / 0.0045)))
    for _ in range(N):
        g, pan, r, t, l = grains[R.integers(40)], R.random(), rate * R.uniform(0.75, 1.25), R.random() * 0.5, 10 ** (R.normal(0, 4) / 20)
        while t < d:
            i = n_(t); m = min(len(g), n_(d) - i); a = l * on(t) * R.uniform(0.6, 1)
            if m > 0: out[0, i:i + m] += g[:m] * a * np.cos(pan * np.pi / 2); out[1, i:i + m] += g[:m] * a * np.sin(pan * np.pi / 2)
            t += 1 / r * R.normal(1, 0.07)
    return out
def whistles(d, N):
    out = np.zeros((2, n_(d)))
    for _ in range(N): L = R.uniform(0.3, 0.8); i = n_(R.uniform(0.3, d - 1.2)); m = n_(L); u = np.arange(m) / m; f = R.uniform(1900, 2700) * (1 + 0.28 * np.sin(np.pi * u ** 0.6) - 0.1 * u); y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * u) ** 0.6; p = R.random(); out[0, i:i + m] += y * p; out[1, i:i + m] += y * (1 - p)
    return out
rms = lambda x: np.sqrt((x ** 2).mean()) + 1e-9
unit = lambda x: x / rms(x)
def put(name, x, peak=0.85, loop=False, fade=0.5):
    x = band(band(x, 90), None, 9000)
    if loop: k = n_(1.5); u = np.linspace(0, 1, k); y = x[:, :-k].copy(); y[:, :k] = y[:, :k] * np.sqrt(u) + x[:, -k:] * np.sqrt(1 - u); x = y
    else: k = n_(fade); x[:, -k:] *= np.linspace(1, 0, k) ** 1.5
    x = x / np.percentile(np.abs(x), 99.9) * peak * 0.92; S[name] = np.tanh(x * 1.1) / np.tanh(1.1)
shape = lambda d, P: np.interp(T(d), *zip(*P))

# 웅성거림: 말소리 높이로 짧은 음절을 쉬지 않고 이어 가는 사람들
D = 13.5
say = people(D, 260, ['a', 'eo', 'e', 'o', 'eo', 'a', 'e', 'eo', 'a', 'o'], lambda: R.uniform(-1, 3), lambda: R.uniform(0.1, 0.28), 135, lambda u: 1.12 - 0.25 * u, 0.5, 0.985)
put('mur', hall(unit(say) + 0.35 * unit(band(R.normal(0, 1, (2, n_(D))), 250, 1400, 1)) + 0.10 * unit(claps(D, 5, 1.2)), 0.7, 1.7), 0.7, True)
# 함성: 한꺼번에 터져 나와 길게 이어짐
for i, (d, N, pk) in enumerate([(7.0, 330, 3.4), (6.2, 300, 2.6)]):
    e = shape(d, [(0, 0.0), (0.12, 0.45), (0.5, 1), (pk, 0.92), (d, 0.12)]); v = people(d, N, ['a', 'a', 'eo', 'a', 'e'], lambda: abs(R.normal(0, 0.22)), lambda: R.uniform(0.7, 2.2), 235, lambda u: 0.86 + 0.34 * np.minimum(1, u * 5) - 0.22 * u, 0.5, 0.93)
    put(f'roar{i or ""}', hall(unit(v) * e + 0.30 * unit(band(R.normal(0, 1, (2, n_(d))), 500, 3200, 1)) * e + 0.22 * unit(claps(d, 90, 5)) * shape(d, [(0, 0), (1, 0.3), (3, 1), (d, 0.5)]) + 0.05 * whistles(d, 5)), 0.9, fade=1.6)
# 짧은 환호: 안타 하나, 삼진 하나
for i in range(2):
    d = 3.0; e = shape(d, [(0, 0), (0.1, 0.6), (0.35, 1), (1.1, 0.75), (d, 0.05)]); v = people(d, 170, ['a', 'eo', 'e'], lambda: abs(R.normal(0, 0.14)), lambda: R.uniform(0.5, 1.4), 225, lambda u: 0.92 + 0.22 * np.minimum(1, u * 6) - 0.2 * u, 0.45, 0.6); put(f'yea{i or ""}', hall(unit(v) * e + 0.3 * unit(claps(d, 70, 4.8)) * shape(d, [(0, 0), (0.6, 0.8), (2, 1), (d, 0.3)]), 0.5, 1.2), 0.85, fade=0.9)
# 탄식: 아아… 하고 내려감
d = 2.6; v = people(d, 190, ['a', 'eo', 'a', 'o'], lambda: abs(R.normal(0.02, 0.10)), lambda: R.uniform(0.8, 1.6), 205, lambda u: 1.08 - 0.42 * u ** 0.8, 0.6, 0.08); put('groan', hall(unit(v) * shape(d, [(0, 0), (0.12, 1), (0.8, 0.8), (d, 0.03)]), 0.5, 1.2), 0.8, fade=0.8)
# 뜬공이 뻗어 갈 때: 오오오 하고 올라감
d = 3.4; v = people(d, 230, ['o', 'eo', 'o'], lambda: R.exponential(0.35), lambda: R.uniform(1.4, 2.6), 190, lambda u: 0.88 + 0.42 * u, 0.4, 0.3); put('ooh', hall(unit(v) * shape(d, [(0, 0), (0.5, 0.45), (2.2, 1), (d, 0.25)]), 0.5, 1.2), 0.8, fade=0.7)
# 놀람: 헉
d = 1.5; v = people(d, 170, ['eo', 'a'], lambda: abs(R.normal(0, 0.05)), lambda: R.uniform(0.25, 0.6), 250, lambda u: 1 + 0.2 * np.sin(np.pi * u), 0.9, 0); put('gasp', hall(unit(v) * shape(d, [(0, 0), (0.06, 1), (0.5, 0.5), (d, 0)]), 0.5, 1.0), 0.75, fade=0.5)
# 박수
d = 5.0; put('clap', hall(unit(claps(d, 150, 4.6)) * shape(d, [(0, 0.1), (0.5, 0.8), (1.5, 1), (3, 0.8), (d, 0.05)]), 0.35, 1.0), 0.8, fade=1.2)

H, B, at = {}, [], 0
with tempfile.TemporaryDirectory() as tmp:
    for k, x in S.items():
        w, m = os.path.join(tmp, k + '.wav'), os.path.join(tmp, k + '.mp3'); wavfile.write(w, SR, (np.clip(x.T, -1, 1) * 32767).astype(np.int16)); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', w, '-c:a', 'libmp3lame', '-b:a', '80k', '-joint_stereo', '1', '-write_xing', '1', m], check=True); d = open(m, 'rb').read(); H[k] = [at, len(d)]; B.append(d); at += len(d)
        if len(sys.argv) > 2: os.makedirs(sys.argv[2], exist_ok=True); open(os.path.join(sys.argv[2], k + '.mp3'), 'wb').write(d)
j = json.dumps(H).encode(); j += b' ' * (-len(j) % 4); open(sys.argv[1], 'wb').write(b'SND1' + struct.pack('<I', len(j)) + j + b''.join(B)); print({k: round(x.shape[1] / SR, 2) for k, x in S.items()}, os.path.getsize(sys.argv[1]) // 1024, 'KB')
