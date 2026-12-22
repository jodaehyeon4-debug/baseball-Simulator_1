"""야구공 그림: 실밥 108땀(양쪽 216개)을 곡선 위에 놓고 색과 노멀을 구움(위도·경도 펼침).

    python3 ball.py 나갈폴더
"""
import sys
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree

sys.path.insert(0, __file__.rsplit('/', 1)[0])
from turf import per, sm

R = 36.6                                                         # mm


def seam(n):
    t = np.linspace(0, 4 * np.pi, n, endpoint=False)
    A = np.pi / 2 - (np.pi / 2 - 0.44) * np.cos(t)
    B = t / 2 + 0.44 * np.sin(2 * t)
    return np.stack([np.sin(A) * np.cos(B), np.sin(A) * np.sin(B), np.cos(A)], 1)


def main(out, W=1024, H=512, ssaa=2):
    w, h = W * ssaa, H * ssaa
    P = seam(20000)
    d = np.linalg.norm(np.roll(P, -1, 0) - P, axis=1)
    s = np.r_[0, np.cumsum(d)][:-1] * R
    L = d.sum() * R
    T = np.roll(P, -1, 0) - np.roll(P, 1, 0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    lon = (np.arange(w) + .5) / w * 2 * np.pi
    lat = np.pi / 2 - (np.arange(h) + .5) / h * np.pi
    lo, la = np.meshgrid(lon, lat)
    D = np.stack([np.cos(la) * np.cos(lo), np.cos(la) * np.sin(lo), np.sin(la)], -1).reshape(-1, 3)   # z = 위
    dist, ix = cKDTree(P).query(D, workers=-1)
    N = np.cross(P[ix], T[ix])
    q = np.einsum('ij,ij->i', D - P[ix], N) * R                  # 실밥에서 옆으로 떨어진 거리(mm, 부호 있음)
    S = s[ix]
    p = L / 108
    a = np.abs(q)
    sg = np.where(q > 0, 0.0, 0.5)
    # 땀: 바깥 구멍(4.0 mm)에서 가운데(0.5 mm)로 비스듬히
    f = (S / p + 0.0 * sg) % 1.0
    along = (f - (0.18 + 0.62 * (1 - np.clip((a - 0.5) / 3.6, 0, 1)))) * p
    along = (along + p / 2) % p - p / 2
    slope = np.hypot(1, 0.62 * p / 3.6)
    dt = np.hypot(along / slope, np.maximum(np.maximum(0.45 - a, a - 4.1), 0))
    th = sm(-dt, -0.78, -0.42)
    hole = sm(-np.hypot(along, (a - 4.35)), -0.85, -0.45)
    ridge = np.exp(-(a / 2.1) ** 2) * 0.55 - np.exp(-(a / 0.32) ** 2) * 0.42
    pore = per(1024, 0.35, 3)[:h // 2, :w // 2].repeat(2, 0).repeat(2, 1).ravel() * 0.012 if w == 2048 else 0
    big = per(1024, 1.7, 5)[:h // 2, :w // 2].repeat(2, 0).repeat(2, 1).ravel() if w == 2048 else 0
    Ht = ridge + th * np.sqrt(np.clip(1 - (dt / 0.80) ** 2, 0, 1)) * 0.62 - hole * 0.35 * (1 - th) + pore
    col = np.array([0.925, 0.905, 0.86]) * (1 + 0.018 * big)[:, None]
    col *= (1 - 0.10 * np.exp(-((a - 0.2) / 0.5) ** 2))[:, None]
    col = col * (1 - (hole * 0.55 * (1 - th)))[:, None]
    tw = 0.86 + 0.20 * np.sin((along * 0.9 + a * 2.0) * 3.2)
    red = np.array([0.74, 0.085, 0.10])
    col = col * (1 - th)[:, None] + red * (tw * (0.80 + 0.28 * np.clip(1 - dt / 0.8, 0, 1)))[:, None] * th[:, None]
    Ht = Ht.reshape(h, w)
    dx = 2 * np.pi * R / w * np.maximum(np.cos(la), 0.08)
    dy = np.pi * R / h
    gx = (np.roll(Ht, -1, 1) - np.roll(Ht, 1, 1)) / (2 * dx)
    gy = np.gradient(Ht, axis=0) / dy
    z = 1 / np.sqrt(1 + gx ** 2 + gy ** 2)
    Nn = np.stack([-gx * z, gy * z, z], -1) * .5 + .5
    dn = lambda A: A.reshape(H, ssaa, W, ssaa, -1).mean((1, 3))
    u8 = lambda A: (np.clip(A, 0, 1) * 255 + .5).astype(np.uint8)
    Image.fromarray(u8(dn(col.reshape(h, w, 3)))).save(f'{out}/ball_c.webp', quality=88, method=4)
    Image.fromarray(u8(dn(Nn))).save(f'{out}/ball_n.webp', quality=90, method=4)
    Image.fromarray(u8(dn(col.reshape(h, w, 3)))).save(f'{out}/ball.png')


if __name__ == '__main__':
    main(sys.argv[1])
