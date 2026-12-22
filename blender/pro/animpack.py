"""동작 묶음 파일(assets/anim.bin): 헤더 JSON + 이어진 숫자 배열.

형식: 'BBAN' | uint32 헤더 길이 | 헤더(JSON, utf-8, 4바이트 맞춤) | 데이터
헤더: { bones:[이름…], parent:[…], clips:{ 이름:{ n:키 개수, dur, loop, t:오프셋(Float32×n), q:오프셋(Int16×n×뼈×4), p:오프셋(Float32×n×3), …추가 정보 } } }
회전은 부모 기준 쿼터니언(x,y,z,w)×32767, 골반 위치는 Blender 좌표(m). 자바스크립트에서 Y위로 바꾼다.
"""
import json, struct
import numpy as np
from scipy.spatial.transform import Rotation as Rot


def qdot(a, b):
    return np.abs((a * b).sum(-1))


def slerp(a, b, t):
    d = (a * b).sum(-1, keepdims=True)
    b = np.where(d < 0, -b, b)
    d = np.clip(np.abs(d), 0, 1)
    th = np.arccos(d)
    s = np.sin(th)
    k = s < 1e-5
    s = np.where(k, 1, s)
    wa = np.where(k, 1 - t, np.sin((1 - t) * th) / s)
    wb = np.where(k, t, np.sin(t * th) / s)
    q = a * wa + b * wb
    return q / np.linalg.norm(q, axis=-1, keepdims=True)


def reduce_keys(t, q, p, tol_deg=0.5, tol_m=0.002, max_gap=0.2, weight=None):
    """처음~끝 사이를 욕심껏 건너뛰며, 중간 프레임의 오차가 허용치 안인 가장 먼 키를 고름"""
    n = len(t)
    keep = [0]
    i = 0
    w = np.ones(q.shape[1]) if weight is None else weight
    while i < n - 1:
        lo, hi = i + 1, i + 1
        step = 1
        best = i + 1
        j = i + 1
        while j < n and t[j] - t[i] <= max_gap:
            ok = True
            if j > i + 1:
                m = np.arange(i + 1, j)
                a = ((t[m] - t[i]) / (t[j] - t[i]))[:, None, None]
                qi = slerp(q[i][None], q[j][None], a)
                e = np.degrees(2 * np.arccos(np.clip(qdot(qi, q[m]), 0, 1))) * w
                pe = np.linalg.norm(p[i] + (p[j] - p[i]) * a[:, :, 0] - p[m], axis=-1)
                ok = e.max() < tol_deg and pe.max() < tol_m
            if ok:
                best = j
                j += 1
            else:
                break
        i = best
        keep.append(i)
    return np.array(keep)


def save(path, bones, parent, clips):
    """clips: {name: dict(t, q(N,B,4), p(N,3), **meta)}"""
    head = {'bones': bones, 'parent': parent, 'clips': {}}
    blob = bytearray()

    def put(a):
        while len(blob) % 4:
            blob.append(0)
        o = len(blob)
        blob.extend(a.tobytes())
        return o

    for name, c in clips.items():
        t, q, p = c['t'], c['q'], c['p']
        meta = {k: v for k, v in c.items() if k not in ('t', 'q', 'p')}
        meta.update(n=len(t), dur=round(float(t[-1] - t[0]), 5),
                    t=put((t - t[0]).astype('<f4')), q=put(np.clip(np.round(q * 32767), -32767, 32767).astype('<i2')), p=put(p.astype('<f4')))
        head['clips'][name] = meta
    h = json.dumps(head, ensure_ascii=False, separators=(',', ':')).encode()
    h += b' ' * (-len(h) % 4)
    with open(path, 'wb') as fh:
        fh.write(b'BBAN' + struct.pack('<I', len(h)) + h + bytes(blob))
    return len(h) + len(blob) + 8
