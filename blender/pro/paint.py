"""텍스처 칠하기: UV에 삼각형을 펼쳐 픽셀마다 3D 위치·법선을 구한 뒤 numpy로 색·높이를 칠한다."""
import numpy as np
from PIL import Image
from scipy import ndimage as ndi


def tris(faces):
    """다각형 → 삼각형 (면 번호, 모서리 3개의 (면 안) 순서)"""
    out, src = [], []
    for k, f in enumerate(faces):
        for i in range(1, len(f) - 1):
            out.append((0, i, i + 1))
            src.append(k)
    return np.array(src), np.array(out)


class Atlas:
    """uv: (면, 꼭짓점) → UV 좌표 목록. size 픽셀 그림에 면을 펼침"""

    def __init__(self, faces, fuv, uv, size, pad=6):
        self.size = size
        src, loc = tris(faces)
        self.F = np.array([[faces[s][i] for i in l] for s, l in zip(src, loc)])
        self.FU = np.array([[fuv[s][i] for i in l] for s, l in zip(src, loc)])
        P = uv[self.FU] * size
        P[..., 1] = size - P[..., 1]
        tri = np.full((size, size), -1, np.int32)
        bar = np.zeros((size, size, 3), np.float32)
        for t in range(len(P)):
            a, b, c = P[t]
            x0, y0 = np.floor(P[t].min(0) - 0.5).astype(int)
            x1, y1 = np.ceil(P[t].max(0) + 0.5).astype(int)
            x0, y0 = max(x0, 0), max(y0, 0)
            x1, y1 = min(x1, size - 1), min(y1, size - 1)
            if x1 < x0 or y1 < y0:
                continue
            d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
            if abs(d) < 1e-9:
                continue
            X, Y = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
            w1 = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / d
            w2 = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / d
            w0 = 1 - w1 - w2
            m = (w0 >= -1e-4) & (w1 >= -1e-4) & (w2 >= -1e-4)
            if not m.any():
                continue
            yy, xx = np.nonzero(m)
            tri[yy + y0, xx + x0] = t
            bar[yy + y0, xx + x0] = np.stack([w0[m], w1[m], w2[m]], -1)
        self.mask = tri >= 0
        # 가장자리 번짐용: 가장 가까운 칠해진 픽셀
        self.near = ndi.distance_transform_edt(~self.mask, return_distances=False, return_indices=True)
        self.tri, self.bar = tri, bar
        self.yy, self.xx = np.nonzero(self.mask)
        self.tt = tri[self.mask]
        self.bb = bar[self.mask].astype(np.float64)

    def attr(self, a):
        """점 속성(점 수, k) → 칠해진 픽셀 목록의 값"""
        return np.einsum('ij,ijk->ik', self.bb, a[self.F[self.tt]] if a.ndim > 1 else a[self.F[self.tt]][..., None])

    def attr_uv(self, uv):
        return np.einsum('ij,ijk->ik', self.bb, uv[self.FU[self.tt]])

    def scale(self, v, uv):
        """픽셀마다 (미터/픽셀) — U 방향, V 방향 평균"""
        P = v[self.F]
        U = uv[self.FU] * self.size
        A3 = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1)
        e1, e2 = U[:, 1] - U[:, 0], U[:, 2] - U[:, 0]
        A2 = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0])
        return np.sqrt(A3 / np.maximum(A2, 1e-9))[self.tt]

    def image(self, vals, fill=True):
        """픽셀 목록 값 → 그림(가장자리는 이웃 색으로 번지게)"""
        vals = np.asarray(vals)
        k = 1 if vals.ndim == 1 else vals.shape[1]
        im = np.zeros((self.size, self.size, k), np.float32)
        im[self.yy, self.xx] = vals.reshape(-1, k)
        if fill:
            im = im[self.near[0], self.near[1]]
        return im[..., 0] if vals.ndim == 1 else im

    def normal_from_height(self, h, mpp, strength=1.0):
        """높이(m, 픽셀 목록) → 탄젠트 노멀맵(0..1 RGB). mpp: 픽셀당 미터(픽셀 목록)"""
        H = self.image(h)
        S = self.image(mpp)
        gx = ndi.sobel(H, axis=1) / 8.0 / np.maximum(S, 1e-6) * strength
        gy = ndi.sobel(H, axis=0) / 8.0 / np.maximum(S, 1e-6) * strength
        n = np.stack([-gx, gy, np.ones_like(gx)], -1)
        n /= np.linalg.norm(n, axis=-1, keepdims=True)
        return n * 0.5 + 0.5


# ── 3차원 잡음(격자 값 보간) ──────────────────────────────
_rng = np.random.RandomState(7)
_G = _rng.rand(64, 64, 64).astype(np.float32)


def noise3(p, scale):
    """p(m) 위치의 부드러운 잡음 0..1, scale = 1m 안의 덩어리 수"""
    q = (p * scale) % 64
    return ndi.map_coordinates(_G, q.T, order=1, mode='grid-wrap')


def fbm(p, scale, octaves=4, gain=0.5):
    s, a, t = 0, 1, 0
    for o in range(octaves):
        s = s + a * noise3(p + o * 7.31, scale * 2 ** o)
        t += a
        a *= gain
    return s / t


def sm(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def ball(p, c, r):
    """점 c 둘레 r 안에서 1→0으로 부드럽게"""
    return 1 - sm(np.linalg.norm(p - np.asarray(c), axis=1), r * 0.35, r)


def mix(a, b, k):
    k = np.asarray(k)[:, None]
    return a * (1 - k) + np.asarray(b) * k


def srgb2lin(c):
    c = np.asarray(c, float)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def lin2srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def hexc(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def save(path, im, q=90):
    a = np.clip(im * 255 + 0.5, 0, 255).astype(np.uint8)
    Image.fromarray(a).save(path, quality=q)


def bake_normal(atlas, v, uv, n_os, vn=None):
    """원하는 물체 공간 법선(n_os, 픽셀 목록) → three.js와 같은 방식의 탄젠트 노멀(0..1).
    vn: 저해상도 점 법선(보간에 씀)"""
    P = v[atlas.F]
    U = uv[atlas.FU]
    N = atlas.attr(vn)
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    t = atlas.tt
    q0, q1 = (P[:, 1] - P[:, 0])[t], (P[:, 2] - P[:, 0])[t]
    s0, s1 = (U[:, 1] - U[:, 0])[t], (U[:, 2] - U[:, 0])[t]
    a, b = np.cross(q1, N), np.cross(N, q0)
    # 화면 방향과 무관하게 부호를 맞춤(three.js는 화면 미분을 쓰므로 면이 보이는 쪽 기준)
    sg = np.sign((np.cross(q0, q1) * N).sum(1))[:, None]
    T = (a * s0[:, :1] + b * s1[:, :1]) * sg
    B = (a * s0[:, 1:] + b * s1[:, 1:]) * sg
    det = np.maximum((T * T).sum(1), (B * B).sum(1))
    k = 1 / np.sqrt(np.maximum(det, 1e-20))[:, None]
    T, B = T * k, B * k
    M = np.stack([T, B, N], -1)
    x = np.linalg.solve(M + np.eye(3) * 1e-6, n_os[..., None])[..., 0]
    x[:, 2] = np.maximum(x[:, 2], 0.15)
    x /= np.linalg.norm(x, axis=1, keepdims=True)
    return x * 0.5 + 0.5


def blend_normals(a, b):
    """탄젠트 노멀 두 장 합치기(0..1)"""
    a, b = a * 2 - 1, b * 2 - 1
    n = np.stack([a[..., 0] * b[..., 2] + b[..., 0] * a[..., 2], a[..., 1] * b[..., 2] + b[..., 1] * a[..., 2], a[..., 2] * b[..., 2]], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * 0.5 + 0.5
