"""부호 거리 함수(SDF)로 장비를 빚는 도구: 도형 합치기, 등고면 메시, 분석적 노멀."""
import numpy as np
from skimage.measure import marching_cubes


def smin(a, b, k):
    """부드러운 합집합"""
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def sphere(p, c, r):
    return np.linalg.norm(p - np.asarray(c, float), axis=-1) - r


def ellipsoid(p, c, r):
    q = (p - np.asarray(c, float)) / np.asarray(r, float)
    k0 = np.linalg.norm(q, axis=-1)
    k1 = np.linalg.norm(q / np.asarray(r, float), axis=-1)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-9)


def box(p, c, h, rnd=0.0, R=None):
    q = p - np.asarray(c, float)
    if R is not None:
        q = q @ np.asarray(R)
    d = np.abs(q) - (np.asarray(h, float) - rnd)
    return np.linalg.norm(np.maximum(d, 0), axis=-1) + np.minimum(d.max(-1), 0) - rnd


def capsule(p, a, b, ra, rb=None):
    a, b = np.asarray(a, float), np.asarray(b, float)
    rb = ra if rb is None else rb
    ab = b - a
    t = np.clip(((p - a) @ ab) / max(ab @ ab, 1e-12), 0, 1)
    return np.linalg.norm(p - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)


def tube(p, pts, r, flat=None):
    """점들을 잇는 관. r: 숫자 또는 점마다 반지름. flat: (축, 배율) — 그 축 방향으로 납작하게"""
    pts = np.asarray(pts, float)
    r = np.broadcast_to(np.asarray(r, float), (len(pts),))
    d = np.full(p.shape[:-1], 1e9)
    if flat is not None:
        S = np.ones(3)
        S[flat[0]] = flat[1]
        p = p * S
        pts = pts * S
    for i in range(len(pts) - 1):
        d = np.minimum(d, capsule(p, pts[i], pts[i + 1], r[i], r[i + 1]))
    return d


def bezier(a, b, c, n=10):
    t = np.linspace(0, 1, n)[:, None]
    a, b, c = (np.asarray(x, float) for x in (a, b, c))
    return a * (1 - t) ** 2 + 2 * b * t * (1 - t) + c * t ** 2


def catmull(P, n=8, closed=False):
    P = np.asarray(P, float)
    out = []
    N = len(P)
    rng = range(N if closed else N - 1)
    for i in rng:
        g = lambda k: P[k % N] if closed else P[min(max(k, 0), N - 1)]
        p0, p1, p2, p3 = g(i - 1), g(i), g(i + 1), g(i + 2)
        for t in np.linspace(0, 1, n, endpoint=False):
            out.append(0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t ** 2 + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
    if not closed:
        out.append(P[-1])
    return np.array(out)


def mesh(fn, lo, hi, h):
    lo, hi = np.asarray(lo, float), np.asarray(hi, float)
    n = np.ceil((hi - lo) / h).astype(int) + 1
    ax = [lo[i] + np.arange(n[i]) * h for i in range(3)]
    D = np.empty(n, np.float32)
    # 메모리를 아끼려 얇게 나눠 계산
    Y, Z = np.meshgrid(ax[1], ax[2], indexing='ij')
    for i in range(n[0]):
        P = np.stack([np.full_like(Y, ax[0][i]), Y, Z], -1)
        D[i] = fn(P)
    v, f, _, _ = marching_cubes(D, 0.0, spacing=(h, h, h))
    return v + lo, f[:, ::-1]


def grad(fn, p, e=2e-4):
    g = np.empty_like(p)
    for i in range(3):
        d = np.zeros(3)
        d[i] = e
        g[:, i] = fn(p + d) - fn(p - d)
    n = np.linalg.norm(g, axis=1, keepdims=True)
    return g / np.where(n > 0, n, 1)


def project(fn, p, it=4):
    """점을 표면 위로 끌어옴"""
    for _ in range(it):
        d = fn(p)
        p = p - grad(fn, p) * np.clip(d, -0.004, 0.004)[:, None]
    return p
