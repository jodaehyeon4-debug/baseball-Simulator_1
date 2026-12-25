"""중계석의 목소리 만들기: 캐스터와 해설위원이 읽을 토막을 미리 읽어 한 꾸러미로 묶는다.

node voice.mjs > 토막.json ; python3 voice.py 토막.json 모델폴더 나올파일.bin [k n]
목소리: Supertonic 3(Supertone, OpenRAIL)의 기본 목소리. 실제 인물의 목소리를 흉내 내지 않는다. k n: n으로 나눈 k번째 몫만 읽어 둠(동시에 돌릴 때)
"""
import json, os, re, struct, subprocess, sys
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt

src, model, out = sys.argv[1:4]
L = json.load(open(src)); tmp = out + '.parts'; os.makedirs(tmp, exist_ok=True)
VOICE = {'c': ('M1', 1.18), 'a': ('M3', 1.10)}
def path(i): return os.path.join(tmp, f'{i}.mp3')
def finish(x, sr, loud, bright):
    x = x - x.mean(); e = np.sqrt(np.convolve(x ** 2, np.ones(441) / 441, 'same')); on = np.flatnonzero(e > e.max() * 0.03); a, b = max(0, on[0] - int(0.02 * sr)), min(len(x), on[-1] + int(0.05 * sr)); x = x[a:b]
    x = sosfilt(butter(2, 90, 'high', fs=sr, output='sos'), x); x = x + bright * sosfilt(butter(1, 2500, 'high', fs=sr, output='sos'), x)
    r = np.sqrt((x[np.abs(x) > 0.02 * np.abs(x).max()] ** 2).mean()); x = np.tanh(x / r * loud * 1.25) / 1.15; k = int(0.006 * sr); x[:k] *= np.linspace(0, 1, k); k = int(0.03 * sr); x[-k:] *= np.linspace(1, 0, k); return x
if len(sys.argv) > 4:
    from supertonic import TTS
    k, n = int(sys.argv[4]), int(sys.argv[5]); T = TTS(model_dir=model, auto_download=False, intra_op_num_threads=1); S = {w: T.get_voice_style(voice_name=v) for w, (v, _) in VOICE.items()}
    for i, q in enumerate(L):
        if i % n != k or os.path.exists(path(i)): continue
        np.random.seed(i); hot = q['say'].count('!'); sp = VOICE[q['who']][1] * (1.06 if hot else 1); syl = len(re.findall('[가-힣]', q['say'])); best = None
        # 짧은 말은 너무 빠르거나 늘어지기 쉬워서, 한 글자의 길이가 알맞을 때까지 빠르기를 고쳐 다시 읽음
        for _ in range(5):
            w, _d = T.synthesize(q['say'], voice_style=S[q['who']], lang='ko', total_steps=10, speed=float(np.clip(sp, 0.7, 2.0))); x = finish(np.asarray(w).squeeze().astype(float), T.sample_rate, 0.24 if hot else 0.2, 0.5 if q['who'] == 'c' else 0.3); r = len(x) / T.sample_rate / syl; lo, hi = (0.17, 0.27) if syl < 7 else (0.135, 0.24); off = max(lo / r, r / hi, 1)
            if best is None or off < best[0]: best = (off, x)
            if off == 1: break
            sp *= r / ((lo + hi) / 2)
        x = best[1]
        # 외칠 때는 목소리를 조금 높임
        rate = 1.06 if hot and q['who'] == 'c' else 1.0; wav = path(i) + '.wav'; wavfile.write(wav, int(T.sample_rate * rate), (np.clip(x, -1, 1) * 32767).astype(np.int16)); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-ac', '1', '-ar', '32000', '-c:a', 'libmp3lame', '-b:a', '48k', '-write_xing', '1', path(i)], check=True); os.remove(wav)
    sys.exit()
H, B, at = {}, [], 0
for i, q in enumerate(L): d = open(path(i), 'rb').read(); H[f"{q['who']}|{q['t']}"] = [at, len(d)]; B.append(d); at += len(d)
j = json.dumps(H, ensure_ascii=False).encode(); j += b' ' * (-len(j) % 4); open(out, 'wb').write(b'SND1' + struct.pack('<I', len(j)) + j + b''.join(B)); print(len(L), '토막', os.path.getsize(out) // 1024, 'KB')
