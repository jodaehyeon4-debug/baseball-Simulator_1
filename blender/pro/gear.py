"""장비 조형: 모자·타격 헬멧·포수 헬멧·심판 마스크·가슴 보호대·다리 보호대·신발·보호대·방망이.
모든 모양은 기본 자세(rest)의 몸 좌표(미터, Z 위, 앞 = −Y)에서 정의한다."""
import numpy as np
from scipy.spatial import cKDTree
from scipy.optimize import least_squares
from sdf import *


class Head:
    """두피에 맞춘 알 모양(뒤가 넓은 초타원체). s(p, off) = 표면에서 off만큼 띄운 거리"""

    def __init__(self, v):
        """v: 두피 점들"""
        self.n = 2.35

        def f(q):
            self.cy, self.cz, self.rx, self.ry, self.rz, self.k = q
            return self.s(v, 0.0) * 1000
        r = least_squares(f, [-0.047, 1.735, 0.08, 0.11, 0.095, 0.05])
        self.cy, self.cz, self.rx, self.ry, self.rz, self.k = r.x
        self.err = np.abs(r.fun).max()
        self.top = self.cz + self.rz

    def s(self, p, off=0.0, down=False):
        """down=True면 가운데 아래로는 곧은 기둥(헬멧 옆면)"""
        x, y, z = p[..., 0], p[..., 1] - self.cy, p[..., 2] - self.cz
        if down:
            z = np.maximum(z, 0)
        rx, ry, rz = self.rx * (1 + self.k * np.clip(y / self.ry, -1, 1)) + off, self.ry + off, self.rz + off
        n = self.n
        a = (np.abs(x) / rx) ** n + (np.abs(y) / ry) ** n + (np.abs(z) / rz) ** n
        e = np.maximum(a, 1e-9) ** (1 / n)
        # 근사 거리: (e-1) / |∇e|
        gx = np.abs(x) ** (n - 1) / rx ** n
        gy = np.abs(y) ** (n - 1) / ry ** n
        gz = np.abs(z) ** (n - 1) / rz ** n
        g = np.sqrt(gx ** 2 + gy ** 2 + gz ** 2) * np.maximum(a, 1e-9) ** (1 / n - 1)
        return (e - 1) / np.maximum(g, 4.0)

    def ang(self, p):
        return np.arctan2(p[..., 0], -(p[..., 1] - self.cy))            # 0 앞, +90° 왼쪽(+X), 180° 뒤


class Surf:
    """메시 표면까지의 부호 거리(가까운 점의 법선 방향)"""

    def __init__(self, v, n):
        self.v, self.n = v, n
        self.t = cKDTree(v)

    def __call__(self, p):
        d, i = self.t.query(p.reshape(-1, 3), k=4)
        w = 1 / np.maximum(d, 1e-5) ** 2
        w /= w.sum(1, keepdims=True)
        q = (self.v[i] * w[..., None]).sum(1)
        n = (self.n[i] * w[..., None]).sum(1)
        n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        return ((p.reshape(-1, 3) - q) * n).sum(1).reshape(p.shape[:-1])


def tri(x, a, b, c):
    return np.interp(x, a, b) if c is None else np.interp(x, a, b)


# ── 모자 ────────────────────────────────────────────────
def cap(H, short=False):
    fy = H.cy - H.ry                                                    # 이마 앞
    zf = lambda y: 1.768 - 0.165 * (y - fy)                             # 모자 테두리 높이(앞이 높고 뒤가 낮음)

    def crown(p, off):
        d = H.s(p, off)
        fr = ellipsoid(p, (0, fy + 0.078, 1.772), (0.068 + off, 0.076 + off, 0.070 + off))
        return smin(d, fr, 0.034)

    def brim2(p):
        x, y = p[..., 0], p[..., 1]
        # 위에서 본 챙: 앞은 둥근 사다리꼴
        yy = fy - y                                                     # 앞으로 +
        front = (0.044 if short else 0.082) - 6.2 * x ** 2 - 640 * x ** 4
        return np.maximum(yy - front, np.abs(x) - 0.0815)

    def zb(p):
        x, y = p[..., 0], p[..., 1]
        yy = fy - y
        return 1.7715 - 3.6 * x ** 2 - 60 * x ** 4 - 0.16 * yy - 0.8 * np.clip(yy, 0, 1) ** 2

    def f(p):
        o = crown(p, 0.0090)
        i = crown(p, 0.0060)
        x, y, z = p[..., 0], p[..., 1], p[..., 2]
        # 챙이 붙는 앞쪽은 테두리가 챙 밑까지 내려와 틈이 없음
        ze = np.where(y < fy + 0.070, np.minimum(zf(y), zb(p) - 0.0010), zf(y))
        sh = np.maximum(np.maximum(o, -i), ze - z)
        but = ellipsoid(p, (0, H.cy + 0.004, H.top + 0.0125), (0.0075, 0.0075, 0.0045))
        sh = smin(sh, but, 0.002)
        br = plate(brim2(p), z - zb(p), 0.0022, 0.0012)
        br = np.maximum(br, -(crown(p, 0.0066)))
        br = np.maximum(br, y - (fy + 0.062))
        return smin(sh, br, 0.0030)
    f.crown, f.zf, f.brim2, f.zb, f.fy = crown, zf, brim2, zb, fy
    f.box = ((-0.10, fy - 0.094, 1.710), (0.10, 0.085, 1.862), 0.0021)
    f.keep = lambda c: ~((np.abs(crown(c, 0.0060)) < 0.0010) & (c[:, 2] > np.where(c[:, 1] < fy + 0.07, 1.775, zf(c[:, 1]) + 0.004)) & (c[:, 1] > fy - 0.004))
    return f


# ── 타격 헬멧(왼쪽 귀덮개 = 우타자용, C플랩) ─────────────
def helmet(H, ear):
    """ear: 왼쪽 귀 가운데(+X)"""
    fy = H.cy - H.ry
    A = np.radians([-180, -140, -112, -92, -70, -52, -36, 0, 36, 50, 62, 74, 88, 112, 128, 142, 180])
    Z = np.array([1.706, 1.706, 1.722, 1.748, 1.756, 1.764, 1.773, 1.776, 1.773, 1.764, 1.730, 1.668, 1.654, 1.654, 1.672, 1.702, 1.706])

    def off(p):
        a = H.ang(p)
        b = np.exp(-(((p[..., 1] - ear[1]) / 0.050) ** 2) - ((p[..., 2] - ear[2] + 0.01) / 0.060) ** 2)
        return 0.0135 * b * (p[..., 0] > 0) + 0.0 * a

    def outer(p, o):
        return H.s(p, o, down=True) - off(p)

    def brim(p):
        x, y, z = p[..., 0], p[..., 1], p[..., 2]
        yy = fy - y
        front = 0.060 - 4.6 * x ** 2 - 420 * x ** 4
        d2 = np.maximum(yy - front, np.abs(x) - 0.088)
        zb = 1.778 - 1.7 * x ** 2 - 50 * x ** 4 - 0.14 * yy
        return plate(d2, z - zb, 0.0030, 0.0022)

    def cflap(p):
        y, z = p[..., 1], p[..., 2]
        d2 = poly2(y, z, [(-0.086, 1.712), (-0.120, 1.694), (-0.158, 1.676), (-0.166, 1.662), (-0.158, 1.648), (-0.126, 1.642), (-0.078, 1.654)]) - 0.003
        xs = np.interp(y, [-0.17, -0.15, -0.12, -0.09, -0.06], [0.052, 0.068, 0.084, 0.0945, 0.100])
        return np.maximum(plate(d2, (p[..., 0] - xs) * 0.9, 0.0030, 0.0022), -p[..., 0])

    def edge(p):
        a = H.ang(p)
        return np.interp(a, A, Z) - p[..., 2]

    def f(p):
        o, i = outer(p, 0.0205), outer(p, 0.0130)
        e = edge(p)
        # 위쪽 능선 두 줄과 통풍구
        x, y, z = p[..., 0], p[..., 1], p[..., 2]
        yy = (y - H.cy) / H.ry
        rid = 0.0022 * np.exp(-((np.abs(x) - 0.030 - 0.006 * yy) / 0.0065) ** 2) * (z > H.cz + 0.045)
        sh = smax(smax(o - rid, -i, 0.002), e, 0.004)
        hole = np.hypot(y - ear[1] + 0.004, z - ear[2] + 0.004) - 0.0115
        sh = smax(sh, -np.maximum(hole, -x), 0.003)
        for sx in (-1, 1):
            for k, (yc, zc) in enumerate(((0.030, 0.056), (-0.012, 0.074))):
                s = np.maximum(np.hypot((y - (H.cy + yc)) / 1.9, z - (H.cz + zc)) - 0.0058, np.where(x * sx > 0, 0, 1) - 0.5)
                sh = smax(sh, -s, 0.002)
        br = smax(brim(p), -outer(p, 0.0150), 0.001)
        br = np.maximum(br, y - (fy + 0.055))
        d = smin(sh, br, 0.006)
        return smin(d, cflap(p), 0.004)
    f.outer, f.edge, f.cflap, f.brim, f.fy = outer, edge, cflap, brim, fy
    f.box = ((-0.125, fy - 0.090, 1.625), (0.130, 0.095, 1.868), 0.0027)
    f.keep = lambda c: ~((np.abs(outer(c, 0.0130)) < 0.0012) & (edge(c) < -0.012))
    return f


# ── 포수 헬멧(하키형) ────────────────────────────────────
def bars(zs, xs, front, r, zc=1.70):
    """얼굴 앞의 쇠창살: 앞으로 볼록한 면 위의 가로대·세로대 → [(점들, 반지름)]"""
    def pt(x, z):
        return (x, front + 5.6 * x ** 2 + 60 * x ** 4 + 3.0 * (z - zc) ** 2, z)
    out = [(np.array([pt(x, z) for x in np.linspace(-w, w, 11)]), r) for z, w in zs]
    out += [(np.array([pt(x, z) for z in np.linspace(a, b, 6)]), r) for x, a, b in xs]
    return out


def tube_mesh(P, r, seg=6, closed=False):
    """꺾은선을 따라가는 관 메시"""
    P = np.asarray(P, float)
    n = len(P)
    T = np.gradient(P, axis=0) if not closed else np.roll(P, -1, 0) - np.roll(P, 1, 0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    up = np.array([0, 1.0, 0]) if abs(T[0][1]) < 0.8 else np.array([1.0, 0, 0])
    V, F, UV, FU = [], [], [], []
    for i in range(n + (1 if closed else 0)):
        k = i % n
        a = np.cross(T[k], up); a /= np.linalg.norm(a)
        b = np.cross(T[k], a)
        for j in range(seg + 1):
            t = 2 * np.pi * j / seg
            V.append(P[k] + r * (np.cos(t) * a + np.sin(t) * b))
            UV.append((j / seg * 0.012, i / max(1, n - 1) * 0.10))
    m = seg + 1
    for i in range(n - 1 + (1 if closed else 0)):
        for j in range(seg):
            q = i * m + j
            F.append((q, q + 1, q + m + 1, q + m))
    return np.array(V), F, np.array(UV), F


def catcher_helmet(H, ear):
    fy = H.cy - H.ry

    def outer(p, o):
        x, y, z = p[..., 0], p[..., 1], p[..., 2]
        b = 0.012 * np.exp(-(((y - ear[1]) / 0.06) ** 2) - ((z - ear[2]) / 0.07) ** 2)
        # 턱 쪽으로는 앞으로 나오며 좁아짐
        q = p.copy()
        t = np.clip((1.70 - z) / 0.10, 0, 1)
        q[..., 0] = x * (1 + 0.16 * t)
        q[..., 1] = H.cy + (y - H.cy + 0.012 * t) * (1 - 0.02 * t)
        return H.s(q, o, down=True) - b

    def openf(p):
        x, z = p[..., 0], p[..., 2]
        d2 = poly2(np.abs(x), z, [(-0.01, 1.772), (0.045, 1.770), (0.071, 1.748), (0.076, 1.705), (0.068, 1.655), (0.046, 1.628), (-0.01, 1.622)]) - 0.004
        return np.maximum(d2, p[..., 1] - (H.cy - 0.030))

    def low(p):
        a = np.abs(np.degrees(H.ang(p)))
        return np.interp(a, [0, 40, 75, 100, 130, 180], [1.590, 1.592, 1.608, 1.622, 1.664, 1.676]) - p[..., 2]

    f0 = fy - 0.038
    tubes = bars([(1.768, 0.050), (1.7455, 0.072), (1.7015, 0.078), (1.6755, 0.076), (1.6500, 0.068), (1.6265, 0.050)],
                 [(-0.026, 1.7455, 1.768), (0.026, 1.7455, 1.768), (-0.026, 1.6265, 1.7015), (0.026, 1.6265, 1.7015), (0.0, 1.6265, 1.7015)], f0, 0.0029)
    ring = catmull([(0.050, 0, 1.768), (0.074, 0, 1.744), (0.0795, 0, 1.703), (0.072, 0, 1.655), (0.050, 0, 1.6265), (0, 0, 1.619), (-0.050, 0, 1.6265), (-0.072, 0, 1.655), (-0.0795, 0, 1.703), (-0.074, 0, 1.744), (-0.050, 0, 1.768), (0, 0, 1.776)], 3, closed=True)
    ring[:, 1] = f0 + 5.6 * ring[:, 0] ** 2 + 60 * ring[:, 0] ** 4 + 3.0 * (ring[:, 2] - 1.70) ** 2
    tubes.append((ring, 0.0036, True))

    def f(p):
        o, i = outer(p, 0.0230), outer(p, 0.0135)
        x, y, z = p[..., 0], p[..., 1], p[..., 2]
        yy = (y - H.cy) / H.ry
        rid = 0.0030 * np.exp(-((np.abs(x) - 0.026 - 0.010 * yy) / 0.0075) ** 2) * (z > H.cz + 0.03)
        gro = 0.0028 * np.exp(-((np.abs(np.degrees(H.ang(p))) - 112) / 3.0) ** 2) * (z < 1.80)
        sh = smax(smax(o - rid + gro, -i, 0.002), low(p), 0.004)
        rim = np.abs(openf(p)) - 0.0050
        sh = smax(sh, -openf(p), 0.003)
        lip = np.maximum(np.maximum(rim, o - 0.0035), -i)
        sh = smin(sh, np.maximum(lip, low(p)), 0.002)
        hole = np.minimum(np.hypot(y - ear[1], z - ear[2] - 0.008), np.hypot(y - ear[1], z - ear[2] + 0.010)) - 0.0062
        sh = smax(sh, -hole, 0.002)
        for yc, zc in ((0.045, 0.052), (0.005, 0.078)):
            s = np.maximum(np.hypot((y - (H.cy + yc)) / 2.0, z - (H.cz + zc)) - 0.0055, 0.024 - np.abs(x))
            sh = smax(sh, -s, 0.002)
        return sh
    f.tubes, f.outer, f.low, f.open = tubes, outer, low, openf
    f.box = ((-0.130, fy - 0.075, 1.575), (0.130, 0.098, 1.868), 0.0026)
    f.keep = lambda c: ~((np.abs(outer(c, 0.0135)) < 0.0012) & (low(c) < -0.012) & (openf(c) > 0.012))
    return f


# ── 심판 마스크 ─────────────────────────────────────────
def ump_mask(H):
    fy = H.cy - H.ry
    f0 = fy - 0.040

    def ysurf(x, z, base):
        return base + 5.0 * x ** 2 + 50 * x ** 4 + 2.4 * (z - 1.69) ** 2

    R = catmull([(0.0, 0, 1.790), (0.045, 0, 1.783), (0.074, 0, 1.752), (0.080, 0, 1.705), (0.072, 0, 1.655), (0.050, 0, 1.612), (0.0, 0, 1.594), (-0.050, 0, 1.612), (-0.072, 0, 1.655), (-0.080, 0, 1.705), (-0.074, 0, 1.752), (-0.045, 0, 1.783)], 5, closed=True)

    def ring(base, shr=1.0):
        P = R.copy()
        P[:, 0] *= shr
        P[:, 2] = 1.69 + (P[:, 2] - 1.69) * shr
        P[:, 1] = ysurf(P[:, 0], P[:, 2], base)
        return np.vstack([P, P[:1]])
    Rf, Rp = ring(f0), ring(f0 + 0.024, 0.93)

    def pads(p):
        # 위(이마)·아래(턱) 가죽 패드
        d = tube(p, Rp, 0.0135)
        x, z = p[..., 0], p[..., 2]
        gap = np.minimum(np.abs(z - 1.742), np.abs(z - 1.640))
        return smax(d, 0.0045 - gap, 0.003)

    tubes = [(np.array([(x, ysurf(x, z, f0), z) for x in np.linspace(-w, w, 11)]), 0.0030) for z, w in ((1.768, 0.060), (1.7455, 0.074), (1.7000, 0.080), (1.6730, 0.076), (1.6460, 0.068), (1.6200, 0.052))]
    tubes += [(np.array([(x, ysurf(x, z, f0), z) for z in np.linspace(a, b, 6)]), 0.0030) for x, a, b in ((-0.024, 1.7455, 1.788), (0.024, 1.7455, 1.788), (-0.024, 1.600, 1.700), (0.024, 1.600, 1.700))]
    tubes.append((Rf[:-1], 0.0042, True))

    def strap(p):
        # 머리 뒤로 두르는 끈
        o = np.abs(H.s(p, 0.0125, down=True)) - 0.0018
        z = p[..., 2]
        b = np.minimum(np.abs(z - (1.752 - 0.10 * (p[..., 1] - H.cy))) - 0.0095, np.abs(z - (1.690 - 0.05 * (p[..., 1] - H.cy))) - 0.0085)
        s = np.maximum(np.maximum(o, b), (H.cy - 0.062) - p[..., 1])
        s2 = None
        for sg in (-1, 1):
            for z0, z1 in ((1.752, 1.7585), (1.690, 1.6935)):
                a = np.array([sg * (H.rx + 0.0125) * 0.985, H.cy - 0.052, z1])
                b2 = np.array([sg * 0.079, ysurf(0.079, z0, f0) + 0.004, z0])
                t = capsule(p, a, b2, 0.0040)
                s2 = t if s2 is None else np.minimum(s2, t)
        return np.minimum(s, s2)

    def f(p):
        return np.minimum(pads(p), strap(p))
    f.tubes, f.pads, f.strap = tubes, pads, strap
    f.box = ((-0.115, fy - 0.060, 1.575), (0.115, 0.085, 1.805), 0.0024)
    return f


# ── 가슴 보호대 ─────────────────────────────────────────
def chest(S):
    """S: 유니폼 상의 표면(Surf)"""
    half = [(-0.02, 1.432), (0.022, 1.436), (0.046, 1.454), (0.066, 1.484), (0.088, 1.500), (0.120, 1.502), (0.152, 1.486), (0.178, 1.452), (0.184, 1.410), (0.176, 1.355), (0.168, 1.300), (0.166, 1.225), (0.160, 1.155), (0.140, 1.108), (0.104, 1.074), (0.060, 1.052), (0.024, 1.042), (-0.02, 1.040)]
    G = [((0.0, 1.352), (0.176, 1.378)), ((0.0, 1.292), (0.172, 1.306)), ((0.0, 1.232), (0.170, 1.238)), ((0.0, 1.172), (0.166, 1.170)), ((0.0, 1.112), (0.140, 1.104)), ((0.058, 1.050), (0.062, 1.475)), ((0.118, 1.085), (0.124, 1.500)), ((0.0, 1.408), (0.180, 1.440))]

    def f(p):
        x, y, z = np.abs(p[..., 0]), p[..., 1], p[..., 2]
        s = S(p)
        d2 = poly2(x, z, half) - 0.004
        g = np.full(x.shape, 1e9)
        for a, b in G:
            g = np.minimum(g, seg2(x, z, a, b))
        th = 0.0205 - 0.0085 * np.exp(-(g / 0.0050) ** 2) - 0.007 * np.exp(-(np.maximum(-d2, 0) / 0.007) ** 1)
        body = smax(np.abs(s - 0.0025 - th * 0.5) - th * 0.5, d2, 0.004)
        body = np.maximum(body, y + 0.005)
        d = body
        # 어깨끈(등 뒤로)
        st = np.maximum(np.abs(s - 0.0045) - 0.0025, np.minimum(np.abs(x - 0.105) - 0.014, 10.0))
        st = np.maximum(np.maximum(st, 1.445 - z), -(y + 0.03))
        back = np.maximum(np.maximum(np.abs(s - 0.0045) - 0.0025, np.abs(z - 1.225) - 0.017), -y - 0.02)
        cross = np.maximum(np.maximum(np.abs(s - 0.0045) - 0.0025, seg2(x, z, (0.105, 1.46), (0.010, 1.23)) - 0.014), -y + 0.01)
        return np.minimum(d, np.minimum(np.minimum(st, back), cross))
    f.G, f.half = G, half
    f.box = ((-0.245, -0.215, 1.030), (0.245, 0.170, 1.545), 0.0042)
    f.keep = lambda c: S(c) > 0.0035
    return f


# ── 다리 보호대(왼쪽) ───────────────────────────────────
def leg_guard(S, knee, ankle, umpire=False):
    kn, an = np.asarray(knee), np.asarray(ankle)
    ax = (an - kn) / np.linalg.norm(an - kn)
    L = np.linalg.norm(an - kn)
    fr = np.array([0, -1.0, 0])
    fr -= (fr @ ax) * ax
    fr /= np.linalg.norm(fr)
    sd = np.cross(fr, ax)

    def loc(p):
        q = p - kn
        t = q @ ax
        r = q - t[..., None] * ax
        a = np.arctan2(r @ sd, r @ fr)
        return t, a, np.linalg.norm(r, axis=-1)

    def f(p):
        t, a, r = loc(p)
        s = S(p)
        # 정강이 판: 위아래가 둥근 방패
        wa = 1.28 - 0.30 * np.clip((t - 0.06) / (L - 0.06), 0, 1)
        d2 = np.maximum((np.abs(a) - wa) * 0.065, np.abs(t - (0.055 + L * 0.93) / 2) - (L * 0.93 - 0.055) / 2)
        rid = 0.0050 * np.exp(-(a / 0.16) ** 2) + 0.0028 * np.exp(-((np.abs(a) - 0.62) / 0.10) ** 2)
        seg = np.exp(-((((t - 0.05) / 0.082) % 1.0 - 0.5) * 0.082 / 0.0032) ** 2) * 0.0035
        th = 0.0105 + rid - seg
        sh = smax(np.abs(s - 0.003 - th * 0.5) - th * 0.5, d2, 0.005)
        # 무릎 판 두 겹
        c1 = ellipsoid(p, kn + fr * 0.050 - ax * 0.030, (0.066, 0.060, 0.066))
        k1 = smax(np.abs(s - 0.0125) - 0.0070, c1, 0.005)
        c2 = ellipsoid(p, kn + fr * 0.055 - ax * 0.105, (0.062, 0.055, 0.050))
        k2 = smax(np.abs(s - 0.0095) - 0.0060, c2, 0.005)
        d = np.minimum(np.minimum(sh, k1), k2)
        # 날개(바깥쪽 무릎 보호)
        w = ellipsoid(p, kn + sd * 0.052 + fr * 0.030 + ax * 0.020, (0.030, 0.050, 0.055))
        d = np.minimum(d, smax(np.abs(s - 0.0085) - 0.0055, w, 0.005))
        # 발등 덮개
        # 뒤 끈
        bst = None
        for tt in (0.10, 0.21, 0.32):
            b = np.abs(t - tt) - 0.0110
            bst = b if bst is None else np.minimum(bst, b)
        st = np.maximum(np.maximum(np.abs(s - 0.0040) - 0.0022, bst), 1.0 * (np.abs(a) < 0.95) * 0.05 - 0.02)
        return np.minimum(d, st)
    f.loc, f.L, f.kn, f.ax, f.fr, f.sd = loc, L, kn, ax, fr, sd
    f.box = ((kn[0] - 0.13, kn[1] - 0.16, an[2] + 0.005), (kn[0] + 0.14, kn[1] + 0.12, kn[2] + 0.165), 0.0036)
    f.keep = lambda c: S(c) > 0.0030
    return f


# ── 신발(왼쪽) ─────────────────────────────────────────
class Shoe:
    # y(뒤+ → 앞−)마다 안쪽·바깥쪽 x, 윗면 높이
    Y = np.array([0.074, 0.066, 0.045, 0.010, -0.030, -0.070, -0.110, -0.150, -0.180, -0.202, -0.216, -0.222])
    XI = np.array([0.196, 0.180, 0.167, 0.163, 0.164, 0.160, 0.151, 0.146, 0.148, 0.157, 0.172, 0.188])
    XO = np.array([0.200, 0.215, 0.229, 0.238, 0.245, 0.250, 0.255, 0.256, 0.245, 0.227, 0.208, 0.192])
    HT = np.array([0.090, 0.099, 0.103, 0.101, 0.099, 0.090, 0.071, 0.055, 0.046, 0.039, 0.032, 0.026])

    def __init__(self):
        o = self.Y[::-1]
        self.xi = lambda y: np.interp(y, o, self.XI[::-1])
        self.xo = lambda y: np.interp(y, o, self.XO[::-1])
        self.ht = lambda y: np.interp(y, o, self.HT[::-1])
        P = np.concatenate([np.stack([self.XI, self.Y], 1), np.stack([self.XO, self.Y], 1)[::-1]])
        self.poly = catmull(np.c_[P, np.zeros(len(P))], 4, closed=True)[:, :2]
        self.box = ((0.125, -0.250, -0.030), (0.280, 0.100, 0.130), 0.0026)

    def upper(self, p):
        x, y, z = p[..., 0], p[..., 1], p[..., 2]
        a, b, h = self.xi(y), self.xo(y), self.ht(y)
        # 위로 갈수록 가운데로 모임(발목 쪽은 덜)
        d2 = poly2(x, y, self.poly)
        zz = np.clip(z / h, 0, 1.4)
        c = (a + b) / 2 + 0.004 * zz
        hw = (b - a) / 2
        lean = np.interp(y, [-0.20, -0.10, -0.03, 0.04], [0.30, 0.42, 0.40, 0.24])
        hz = hw * (1 - lean * zz ** 1.7)
        u = np.abs(x - c) / np.maximum(hz, 0.004)
        e = (u ** 2.8 + np.clip(z / h, 0, 9) ** 3.2) ** (1 / 2.9)
        ds = (e - 1) * np.minimum(np.maximum(hw, 0.01), h) * 0.9
        return smax(ds, d2 + 0.0005, 0.006)

    def __call__(self, p):
        x, y, z = p[..., 0], p[..., 1], p[..., 2]
        up = self.upper(p)
        up = smax(up, -(z + 0.002), 0.002)
        # 발목 구멍
        ank = ellipsoid(p, (0.202, 0.006, 0.112), (0.0355, 0.050, 0.050))
        up = smax(up, -ank, 0.005)
        # 혀
        ton = box(p, (0.204, -0.040, 0.104), (0.024, 0.0050, 0.026), 0.004, R=rotx(-0.62))
        d = smin(up, ton, 0.004)
        # 발목 패딩 테두리
        # 밑창: 앞뒤가 두툼
        d2 = poly2(x, y, self.poly) - 0.0022
        th = np.interp(y, [-0.22, -0.15, -0.07, 0.0, 0.05], [0.0045, 0.0060, 0.0075, 0.0110, 0.0120])
        zt = np.interp(y, [-0.222, -0.19, -0.12, 0.0, 0.07], [0.018, 0.0075, 0.0045, 0.0080, 0.0130])
        zb = np.interp(y, [-0.222, -0.19, -0.12, -0.05, 0.0, 0.07], [0.004, -0.0065, -0.0100, -0.0085, -0.0120, -0.0100])
        sole = np.maximum(np.maximum(d2, z - zt), zb - z)
        sole = smax(sole, -1e3 * np.ones_like(sole), 0.001)
        d = np.minimum(d, sole)
        # 스터드
        for sx, sy in ((0.166, -0.165), (0.236, -0.160), (0.170, -0.120), (0.243, -0.112), (0.203, -0.186), (0.180, 0.020), (0.222, 0.020), (0.185, 0.048), (0.217, 0.048)):
            c = capsule(p, (sx, sy, -0.004), (sx, sy, -0.0205), 0.0072, 0.0042)
            d = np.minimum(d, c)
        # 끈
        self.lace_d = self.laces(p, up)
        d = np.minimum(d, self.lace_d)
        # 앞코 보호 고무
        toe = np.maximum(np.maximum(np.abs(up) - 0.0016, y + 0.176), z - 0.034)
        d = np.minimum(d, toe)
        return d

    def laces(self, p, up):
        x, y, z = p[..., 0], p[..., 1], p[..., 2]
        c = lambda y0: (np.interp(y0, self.Y[::-1], ((self.XI + self.XO) / 2)[::-1]) + 0.003)
        d = None
        for k in range(6):
            y0 = -0.056 - k * 0.0138
            w = 0.021 - k * 0.0012
            t = np.maximum(seg2(x, y, (c(y0) - w, y0 + 0.0015), (c(y0) + w, y0 - 0.0015)) - 0.0024, np.abs(up) - 0.0026)
            d = t if d is None else np.minimum(d, t)
            if k < 5:
                y1 = y0 - 0.0138
                for sg in (-1, 1):
                    t = np.maximum(seg2(x, y, (c(y0) + sg * w * 0.9, y0), (c(y1) - sg * w * 0.9, y1)) - 0.0019, np.abs(up) - 0.0018)
                    d = np.minimum(d, t)
        # 매듭(나비)
        yk = -0.050
        ck = np.array([c(yk), yk, 0.1005])
        for sg in (-1, 1):
            lo = catmull([ck, ck + [sg * 0.014, -0.004, 0.0035], ck + [sg * 0.027, -0.016, -0.007], ck + [sg * 0.018, -0.014, -0.004], ck], 5)
            d = np.minimum(d, tube(p, lo, 0.0021))
            en = catmull([ck, ck + [sg * 0.008, -0.012, 0.002], ck + [sg * 0.017, -0.032, -0.016]], 5)
            d = np.minimum(d, tube(p, en, 0.0018))
        return np.maximum(d, -z)


def rotx(a):
    c, s = np.cos(a), np.sin(a)
    return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])


# ── 타자 보호대: 팔꿈치(왼팔), 정강이·발등(왼다리) ───────
def elbow_guard(S, el, d_arm, out):
    """S: 팔 표면, el: 팔꿈치, d_arm: 팔 방향, out: 바깥쪽(투수 쪽)"""
    d_arm = np.asarray(d_arm) / np.linalg.norm(d_arm)
    out = np.asarray(out, float) - (np.asarray(out) @ d_arm) * d_arm
    out /= np.linalg.norm(out)
    sd = np.cross(d_arm, out)

    def f(p):
        q = p - el
        t = q @ d_arm
        r = q - t[..., None] * d_arm
        a = np.arctan2(r @ sd, r @ out)
        s = S(p)
        d2 = np.maximum((np.abs(a) - 1.12 + 0.35 * np.abs(t / 0.075) ** 2) * 0.05, np.abs(t) - 0.072)
        rid = 0.0045 * np.exp(-(a / 0.30) ** 2) - 0.0035 * np.exp(-((np.abs(t) - 0.028) / 0.0030) ** 2)
        th = 0.0115 + rid
        d = smax(np.abs(s - 0.0020 - th * 0.5) - th * 0.5, d2, 0.005)
        st = np.maximum(np.abs(s - 0.0032) - 0.0018, np.abs(np.abs(t) - 0.046) - 0.0125)
        return np.minimum(d, st)
    lo = el - 0.115
    f.box = (tuple(lo), tuple(el + 0.115), 0.0030)
    f.keep = lambda c: S(c) > 0.0020
    f.fr = (d_arm, out, sd, el)
    return f


def shin_guard(S, knee, ankle):
    """타자용 정강이 보호대(왼다리): 앞판 하나와 발목 쪽 덮개"""
    g = leg_guard(S, knee, ankle)

    def f(p):
        t, a, r = g.loc(p)
        s = S(p)
        d2 = np.maximum((np.abs(a) - 0.98 + 0.5 * np.clip((t - 0.10) / 0.3, 0, 1) ** 2 * 0.4) * 0.06, np.abs(t - 0.225) - 0.150)
        rid = 0.0040 * np.exp(-(a / 0.20) ** 2) - 0.0035 * np.exp(-((t - 0.300) / 0.0035) ** 2)
        th = 0.0100 + rid
        d = smax(np.abs(s - 0.0025 - th * 0.5) - th * 0.5, d2, 0.006)
        b = np.minimum(np.abs(t - 0.135) - 0.0125, np.abs(t - 0.265) - 0.0125)
        return np.minimum(d, np.maximum(np.abs(s - 0.0036) - 0.0020, b))
    f.box, f.keep, f.loc = g.box, g.keep, g.loc
    return f


def bat_profile():
    """방망이 반지름: 노브 끝(0) → 배럴 끝(0.86)"""
    t = np.array([0.000, 0.002, 0.006, 0.012, 0.018, 0.024, 0.032, 0.045, 0.080, 0.150, 0.230, 0.310, 0.390, 0.460, 0.530, 0.600, 0.680, 0.760, 0.810, 0.835, 0.848, 0.856, 0.8595, 0.860])
    r = np.array([0.0000, 0.0195, 0.0238, 0.0250, 0.0232, 0.0180, 0.0142, 0.0126, 0.0120, 0.0120, 0.0126, 0.0142, 0.0172, 0.0212, 0.0254, 0.0286, 0.0306, 0.0314, 0.0312, 0.0304, 0.0284, 0.0236, 0.0140, 0.0000])
    return t, r


def bat(seg=20):
    t, r = bat_profile()
    V, F, UV, FU = [], [], [], []
    s = np.concatenate([[0], np.cumsum(np.hypot(np.diff(t), np.diff(r)))])
    for i in range(len(t)):
        for k in range(seg + 1):
            a = 2 * np.pi * k / seg
            V.append((r[i] * np.cos(a), t[i], r[i] * np.sin(a)))
            UV.append((k / seg * 0.20, s[i]))
    n = seg + 1
    for i in range(len(t) - 1):
        for k in range(seg):
            a, b = i * n + k, i * n + k + 1
            q = [a, a + n, b + n, b]
            F.append(q)
            FU.append(q)
    return np.array(V), F, np.array(UV), FU
