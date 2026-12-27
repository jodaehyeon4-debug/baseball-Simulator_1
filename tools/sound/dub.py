"""녹음한 중계 목소리를 한 꾸러미로 묶는다(토막의 순서와 이름은 voice.mjs가 정함).

node voice.mjs > 토막.json ; python3 dub.py 토막.json 녹음폴더 kr talk.bin      녹음 이름은 kr_001.mp3처럼 토막 차례
node voice.mjs far > 토막2.json ; python3 dub.py 토막2.json 녹음폴더 far talk2.bin
앞뒤 빈 소리를 자르고 크기만 맞춘다. 높낮이와 빠르기는 고치지 않는다.
"""
import glob, json, os, struct, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from scipy.signal import butter, sosfilt

src, folder, pre, out = sys.argv[1:5]; SR = 32000
L = json.load(open(src)); F = {os.path.basename(p)[:-4]: p for p in glob.glob(folder + '/**/*.mp3', recursive=True)}
def ff(args, data=None): return subprocess.run(['ffmpeg', '-v', 'error', *args], input=data, capture_output=True, check=True).stdout
def one(iq):
    i, q = iq; x = np.frombuffer(ff(['-i', F[f'{pre}_{i + 1:03d}'], '-ar', str(SR), '-ac', '1', '-f', 'f32le', '-']), '<f4').astype(float)
    x = sosfilt(butter(2, 80, 'high', fs=SR, output='sos'), x); e = np.sqrt(np.convolve(x ** 2, np.ones(480) / 480, 'same')); on = np.flatnonzero(e > e.max() * 0.025); x = x[max(0, on[0] - int(0.015 * SR)):on[-1] + int(0.04 * SR)]
    # 외치는 말(lv 1, 2)은 조금 크게. 튀는 데만 부드럽게 눌러 줌
    x = x / np.sqrt((x[np.abs(x) > 0.02 * np.abs(x).max()] ** 2).mean()) * [0.17, 0.2, 0.24][q['lv']]; a = np.abs(x); x = np.where(a < 0.6, x, np.sign(x) * (0.6 + 0.36 * np.tanh((a - 0.6) / 0.36)))
    k = int(0.006 * SR); x[:k] *= np.linspace(0, 1, k); k = int(0.02 * SR); x[-k:] *= np.linspace(1, 0, k)
    return ff(['-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '48k', '-write_xing', '0', '-map_metadata', '-1', '-f', 'mp3', '-'], x.astype('<f4').tobytes()), len(x) / SR
with ThreadPoolExecutor(4) as ex: R = list(ex.map(one, enumerate(L)))
H, at = {}, 0
for q, (d, _) in zip(L, R): H[f"{q['who']}|{q['t']}"] = [at, len(d)]; at += len(d)
j = json.dumps(H, ensure_ascii=False).encode(); j += b' ' * (-len(j) % 4); open(out, 'wb').write(b'SND1' + struct.pack('<I', len(j)) + j + b''.join(d for d, _ in R)); print(len(L), '토막', os.path.getsize(out) // 1024, 'KB', round(sum(s for _, s in R)), '초')
