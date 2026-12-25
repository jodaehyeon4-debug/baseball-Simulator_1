"""중계석의 목소리 만들기: 캐스터와 해설위원이 읽을 토막을 미리 읽어 한 꾸러미로 묶는다.

node voice.mjs > 토막.json ; python3 voice.py 토막.json 모델폴더 나올파일.bin [k n]
한 마디를 여러 번 읽혀 가장 생생한 것을 고른다(높낮이를 기계로 고치면 우스꽝스러워져서 하지 않음).
목소리: Supertonic 3(Supertone, OpenRAIL)의 기본 목소리. 실제 인물의 목소리를 흉내 내지 않는다. k n: n으로 나눈 k번째 몫만 읽어 둠(동시에 돌릴 때)
"""
import json, os, re, struct, subprocess, sys
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt

src, model, out = sys.argv[1:4]
L = json.load(open(src)); tmp = out + '.parts'; os.makedirs(tmp, exist_ok=True)
VOICE = {'c': 'M1', 'a': 'M3'}
def path(i): return os.path.join(tmp, f'{i}.mp3')
# 소리가 있는 데만 남기고 크기를 맞춤. rate: 외치는 말은 목소리를 조금 높임
def finish(x, sr, loud):
    e = np.sqrt(np.convolve(x ** 2, np.ones(441) / 441, 'same')); on = np.flatnonzero(e > e.max() * 0.03); x = x[max(0, on[0] - int(0.012 * sr)):on[-1] + int(0.03 * sr)]
    x = sosfilt(butter(2, 90, 'high', fs=sr, output='sos'), x); x = np.tanh(x / np.sqrt((x[np.abs(x) > 0.02 * np.abs(x).max()] ** 2).mean()) * loud); k = int(0.006 * sr); x[:k] *= np.linspace(0, 1, k); k = int(0.02 * sr); x[-k:] *= np.linspace(1, 0, k); return x
# 같은 말을 여러 가지로 적어 읽힘: 느낌표를 겹치거나 끝을 길게 적으면 더 신나게 읽기도 함
def ways(q):
    t = q['say']
    if q['lv'] == 0: return [t, t.replace('. ', '... '), t]
    a = q.get('long') or t; return [t, t.replace('!', '!!'), a, a.replace('! ', '!! ')]
# 얼마나 생생한가: 높낮이와 세기가 살아 있고, 외치는 말은 높고 끝이 처지지 않으며, 빠르기가 알맞은가
def score(x, sr, q, syl):
    f, t = pw.dio(x, sr, f0_floor=65, f0_ceil=480); g = pw.stonemask(x, f, t, sr); g = g[g > 0]
    if len(g) < 12: return -99
    m = np.median(g); z = 12 * np.log2(g / m); tail = np.median(z[-max(5, len(z) // 8):]); e = np.sqrt(np.convolve(x ** 2, np.ones(2205) / 2205, 'same'))[::441]; on = np.flatnonzero(e > e.max() * 0.08); dyn = np.std(20 * np.log10(e[on])); r = (on[-1] - on[0]) * 441 / sr / syl; lo, hi = (0.15, 0.27) if syl < 7 else (0.13, 0.21)
    v = -(max(0, lo - r) + max(0, r - hi)) * 60 - np.mean(np.abs(np.diff(z)) > 3) * 60 + dyn * 0.4; return v + (12 * np.log2(m / 130) + min(z.std(), 5) * 0.6 + min(0, tail + 4) * 0.8 if q['lv'] else 2.4 * np.log2(m / 130) + min(z.std(), 5) * 1.2)
AGAIN = {int(x) for x in os.environ.get('AGAIN', '').split(',') if x}
if len(sys.argv) > 4:
    import pyworld as pw
    from supertonic import TTS
    k, n = int(sys.argv[4]), int(sys.argv[5]); T = TTS(model_dir=model, auto_download=False, intra_op_num_threads=1); sr = T.sample_rate; S = {w: T.get_voice_style(voice_name=v) for w, v in VOICE.items()}
    for i, q in enumerate(L):
        if i % n != k or os.path.exists(path(i)): continue
        syl = max(1, len(re.findall('[가-힣]', q['say']))); W = ways(q); best = None; slow = i in AGAIN
        for s in range(3 if syl < 6 else 8) if not slow else range(20, 28):          # slow: 너무 빨리 읽힌 짧은 이름을 천천히 다시
            np.random.seed(900 + i * 50 + s); w, _ = T.synthesize(W[s % len(W)], voice_style=S[q['who']], lang='ko', total_steps=8, speed=[1.12, 1.05, 0.98][s % 3] * (0.8 if slow else 1)); x = np.asarray(w).squeeze().astype(float); v = score(x, sr, q, syl)
            if best is None or v > best[0]: best = (v, x)
        wav = path(i) + '.wav'; wavfile.write(wav, int(sr * (1.07 if q['lv'] else 1)), (finish(best[1], sr, [0.18, 0.22, 0.26][q['lv']]) * 32000).astype(np.int16)); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-ac', '1', '-ar', '32000', '-c:a', 'libmp3lame', '-b:a', '48k', '-write_xing', '0', path(i)], check=True); os.remove(wav)
    sys.exit()
H, B, at = {}, [], 0
for i, q in enumerate(L): d = open(path(i), 'rb').read(); H[f"{q['who']}|{q['t']}"] = [at, len(d)]; B.append(d); at += len(d)
j = json.dumps(H, ensure_ascii=False).encode(); j += b' ' * (-len(j) % 4); open(out, 'wb').write(b'SND1' + struct.pack('<I', len(j)) + j + b''.join(B)); print(len(L), '토막', os.path.getsize(out) // 1024, 'KB')
