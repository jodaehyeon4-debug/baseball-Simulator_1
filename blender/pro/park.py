"""야구장 짓기: 2층 관중석(빈 좌석), 지붕, 조명탑, 전광판, 더그아웃, 담장, 그물.

    python3 park.py 나갈폴더

좌표는 경기장 좌표(x = 1루 쪽, y = 3루 쪽, z = 높이, m). 치수는 src/play/field.js와 같다.
점마다 [가려짐(AO), 낮 햇빛, 노을 햇빛, 밤 조명]을 광선으로 구워 실시간 그림자 없이도 구조물에 그늘이 진다.
"""
import json
import struct
import sys
import numpy as np

S2 = np.sqrt(0.5)
WALL_LINE, WALL_C, WALL_H, FOUL_H = 98.0, 122.0, 3.0, 1.35
MATS = ['solid', 'seat', 'ads', 'net', 'lamp', 'ribbon', 'screen']
C = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])
rng = np.random.default_rng(7)


def wall_r(t):
    t = np.clip(t, 0, 90)
    return WALL_LINE + (WALL_C - WALL_LINE) * np.sin(np.radians(2 * t)) ** 1.3


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


class Builder:
    def __init__(self):
        self.d = {m: dict(v=[], n=[], uv=[], c=[], f=[], k=0) for m in MATS}
        self.block = []                                          # 그림자를 드리우는 삼각형

    def add(self, mat, v, f, uv=None, col='FFFFFF', n=None, shadow=True):
        D = self.d[mat]
        v = np.asarray(v, float).reshape(-1, 3)
        f = np.asarray(f, int).reshape(-1, 3)
        if n is None:
            fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
            n = np.zeros_like(v)
            for k in range(3):
                np.add.at(n, f[:, k], fn)
            n = unit(n)
        c = C(col) if isinstance(col, str) else np.asarray(col)
        D['v'].append(v)
        D['n'].append(np.broadcast_to(n, v.shape))
        D['uv'].append(np.zeros((len(v), 2)) if uv is None else np.asarray(uv, float).reshape(-1, 2))
        D['c'].append(np.broadcast_to(c, v.shape))
        D['f'].append(f + D['k'])
        D['k'] += len(v)
        if shadow:
            self.block.append(v[f])

    def sheet(self, mat, A, B, uA, uB, vA, vB, col, flip=False, n=None, shadow=True):
        """두 줄(N,3) 사이의 띠. 칸마다 법선이 따로인 게 아니라 줄 방향으로 매끈"""
        A, B = np.asarray(A, float), np.asarray(B, float)
        m = len(A)
        v = np.concatenate([A, B])
        i = np.arange(m - 1)
        f = np.concatenate([np.stack([i, i + 1, i + 1 + m], 1), np.stack([i, i + 1 + m, i + m], 1)])
        if flip:
            f = f[:, ::-1]
        uv = np.concatenate([np.stack([np.broadcast_to(uA, m), np.broadcast_to(vA, m)], 1), np.stack([np.broadcast_to(uB, m), np.broadcast_to(vB, m)], 1)])
        self.add(mat, v, f, uv, col, n, shadow)

    def box(self, c, ax, half, col, mat='solid', skip=(), uvk=0.5, shadow=True):
        """가운데 c, 축 ax(3x3 열벡터), 반 크기"""
        ax = np.asarray(ax, float)
        for a in range(3):
            for s in (-1, 1):
                if (a, s) in skip:
                    continue
                b, d = (a + 1) % 3, (a + 2) % 3
                o = np.asarray(c, float) + ax[:, a] * half[a] * s
                P = [o + ax[:, b] * half[b] * i + ax[:, d] * half[d] * j for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
                uv = [(half[b] * i * uvk, half[d] * j * uvk) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
                f = [[0, 1, 2], [0, 2, 3]] if s > 0 else [[0, 2, 1], [0, 3, 2]]
                self.add(mat, P, f, uv, col, np.tile(ax[:, a] * s, (4, 1)), shadow)

    def beam(self, a, b, w, col, h=None, up=(0, 0, 1)):
        a, b = np.asarray(a, float), np.asarray(b, float)
        y = unit(b - a)
        x = np.cross(y, up)
        x = unit(x if np.linalg.norm(x) > 1e-3 else np.cross(y, (1, 0, 0)))
        z = np.cross(x, y)
        self.box((a + b) / 2, np.stack([x, y, z], 1), (w / 2, np.linalg.norm(b - a) / 2, (h or w) / 2), col, skip=((1, -1), (1, 1)))


def catmull(P, n):
    P = np.asarray(P, float)
    Q = np.concatenate([P[:1], P, P[-1:]])
    out = []
    for i in range(1, len(Q) - 2):
        t = (np.arange(n) / n)[:, None]
        p0, p1, p2, p3 = Q[i - 1:i + 3]
        out.append(0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t ** 2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    return np.concatenate(out + [P[-1:]])


def resample(P, step):
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    n = max(2, int(round(d[-1] / step)) + 1)
    s = np.linspace(0, d[-1], n)
    return np.stack([np.interp(s, d, P[:, k]) for k in range(P.shape[1])], 1), s


def rail(B, P, z0, z1, col='AEB6C0', step=2.0, glass=False):
    """난간: 위 가로대와 기둥"""
    for i in range(len(P) - 1):
        B.beam([*P[i], z1], [*P[i + 1], z1], 0.06, col)
    Q, s = resample(P, step)
    for q in Q:
        B.box([q[0], q[1], (z0 + z1) / 2], np.eye(3), (0.025, 0.025, (z1 - z0) / 2), col, shadow=False)


def build():
    B = Builder()
    # ── 내야 관중석 앞줄: 오른쪽 폴 → 홈 뒤 → 왼쪽 폴 ──
    left = catmull([[-5, 98], [-12, 50], [-15, 22], [-14.5, 6], [-12.73, -12.73]], 24)
    right = catmull([[-12.73, -12.73], [6, -14.5], [22, -15], [50, -12], [98, -5]], 24)
    # 홈 뒤 모서리를 둥글게
    P0 = np.concatenate([right[::-1], left[::-1][1:]])
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P0, axis=0), axis=1))]
    s = np.linspace(0, d[-1], 800)
    P = np.stack([np.interp(s, d, P0[:, k]) for k in range(2)], 1)
    from scipy.ndimage import gaussian_filter1d
    e0, e1 = P[0].copy(), P[-1].copy()
    P = gaussian_filter1d(P, 26, axis=0, mode='nearest')
    P += np.linspace(1, 0, 800)[:, None] ** 8 * (e0 - P[0]) + np.linspace(0, 1, 800)[:, None] ** 8 * (e1 - P[-1])
    P, s = resample(P, 4.2)
    T = unit(np.gradient(P, axis=0))
    N = np.stack([-T[:, 1], T[:, 0]], 1)                         # 바깥쪽
    if (N[len(N) // 2] @ np.array([-1, -1])) < 0:
        N = -N
    mid = s[-1] / 2
    at = lambda d, z, ix=slice(None): np.c_[P[ix] + N[ix] * np.asarray(d)[..., None] if np.ndim(d) else P[ix] + N[ix] * d, np.broadcast_to(z, len(P[ix]))]
    conc, conc2, dark, steel, navy, trim = 'B9BCC0', '9A9EA4', '2B3038', '8E98A4', '17335F', 'E2E6EA'

    # 파울 지역 담(푹신한 벽) + 광고
    B.sheet('solid', at(0, 0), at(0, FOUL_H), s / 2.4, s / 2.4, 8.0, 8.24, navy)               # v 8~8.24 = 푹신한 벽(이음선은 셰이더)
    B.sheet('solid', at(0, FOUL_H), at(0.55, FOUL_H), s / 4, s / 4, 0.26, 0.40, trim)

    def deck(d0, z0, rows, tread, rise0, rise1, ix, seat, aisle0=0.0):
        """계단식 관중석. 돌려줌: 맨 뒷줄 (d, z)"""
        d1, z1 = d0, z0
        ss = s[ix]
        for r in range(rows):
            rise = rise0 + (rise1 - rise0) * r / max(1, rows - 1)
            z2 = z1 + (rise if r else 0)
            if r:
                B.sheet('solid', at(d1, z1, ix), at(d1, z2, ix), ss / 4, ss / 4, 0.5, 0.55, conc2)
            B.sheet('solid', at(d1, z2, ix), at(d1 + tread, z2, ix), ss / 4, ss / 4, 0.52, 0.72, conc)
            u = ss / 14.4 + aisle0
            col = C(seat) * (0.93 + 0.12 * rng.random())
            B.sheet('seat', at(d1 + tread * 0.36, z2 + 0.02, ix), at(d1 + tread * 0.80, z2 + 0.90, ix), u, u, 0.02, 0.98, col)
            d1, z1 = d1 + tread, z2
        return d1, z1

    al = np.arange(len(s))
    # 1층: 20줄. 끝(폴 근처)도 이어짐
    B.sheet('solid', at(0.55, FOUL_H), at(1.9, FOUL_H), s / 4, s / 4, 0.52, 0.86, conc)
    rail(B, P[::1] + N * 0.55, FOUL_H, FOUL_H + 0.62)
    dL, zL = deck(1.9, FOUL_H + 0.1, 20, 0.80, 0.33, 0.42, al, '27508F')
    # 통로(콘코스): 뒷벽·불 켜진 매점·기둥
    inner = al[(np.abs(s - mid) < 92)]
    B.sheet('solid', at(dL, zL), at(dL + 4.5, zL), s / 4, s / 4, 0.0, 1.1, conc)
    B.sheet('solid', at(dL + 4.5, zL), at(dL + 4.5, zL + 3.6), s / 6, s / 6, 0.0, 0.6, '5C6470')
    B.sheet('solid', at(dL + 4.44, zL + 2.1, inner), at(dL + 4.44, zL + 2.75, inner), s[inner] / 6, s[inner] / 6, 0, 0.1, 'FFE2AE', shadow=False)
    for i in range(0, len(s), 3):
        B.box([*(P[i] + N[i] * (dL + 1.2)), zL + 1.8], np.c_[np.r_[T[i], 0], np.r_[N[i], 0], [0, 0, 1]], (0.28, 0.28, 1.8), '7C848E')
    # 2층: 가운데 180 m
    up = al[(np.abs(s - mid) < 84)]
    zU = zL + 3.9
    dU = dL - 4.6
    # 밑면, 앞 난간벽(띠 전광판), 바닥
    B.sheet('solid', at(dU, zU - 0.55, up), at(dL + 12, zU - 0.55, up), s[up] / 5, s[up] / 5, 0, 2.6, '6C747E', flip=True)
    B.sheet('solid', at(dU, zU - 0.55, up), at(dU, zU - 0.40, up), s[up] / 5, s[up] / 5, 0, 0.05, dark)
    B.sheet('ribbon', at(dU - 0.02, zU - 0.40, up), at(dU - 0.02, zU + 0.62, up), (s[up] - s[up[0]]) / (s[up[-1]] - s[up[0]]), (s[up] - s[up[0]]) / (s[up[-1]] - s[up[0]]), 0, 1, 'FFFFFF')
    B.sheet('solid', at(dU, zU + 0.62, up), at(dU, zU + 0.80, up), s[up] / 5, s[up] / 5, 0, 0.05, trim)
    B.sheet('solid', at(dU, zU + 0.80, up), at(dU + 0.35, zU + 0.80, up), s[up] / 5, s[up] / 5, 0, 0.1, trim)
    B.sheet('solid', at(dU + 0.35, zU + 0.80, up), at(dU + 0.35, zU, up), s[up] / 5, s[up] / 5, 0, 0.3, conc)
    rail(B, P[up] + N[up] * (dU + 0.18), zU + 0.80, zU + 1.15)
    B.sheet('solid', at(dU + 0.35, zU, up), at(dU + 1.5, zU, up), s[up] / 4, s[up] / 4, 0.1, 0.4, conc)
    dT, zT = deck(dU + 1.5, zU + 0.1, 15, 0.78, 0.44, 0.52, up, '3C6FA8', 0.31)
    B.sheet('solid', at(dT, zT, up), at(dT + 1.4, zT, up), s[up] / 4, s[up] / 4, 0, 0.35, conc)
    B.sheet('solid', at(dT + 1.4, zT, up), at(dT + 1.4, zT + 3.2, up), s[up] / 5, s[up] / 5, 0, 0.65, 'C6CBD2')
    # 옆 마감벽
    for e in (up[0], up[-1]):
        k = [e]
        prof = [(dU, zU - 0.55), (dU, zU + 0.8), (dU + 1.5, zU + 0.3), (dT, zT + 0.8), (dT + 1.4, zT + 3.2), (dT + 1.4, zU - 0.55)]
        V = np.concatenate([at(a, b, k) for a, b in prof])
        f = [[0, i, i + 1] for i in range(1, len(V) - 1)]
        B.add('solid', V, f, [(a / 4, b / 4) for a, b in prof], 'AEB4BC')
        B.add('solid', V, [x[::-1] for x in f], [(a / 4, b / 4) for a, b in prof], 'AEB4BC')
    # 지붕: 뒤 기둥에서 앞으로 뻗은 날개
    rf = up
    zR0, zR1 = zT + 5.6, zT + 8.4
    dR0, dR1 = dT + 3.0, dU + 0.5
    for (da, za, dbb, zb, fl, c) in ((dR0, zR0, dR1, zR1, False, 'E9ECEF'), (dR0, zR0 - 0.22, dR1, zR1 - 0.22, True, 'B7BEC7')):
        ks = np.linspace(0, 1, 5)
        for a, b in zip(ks[:-1], ks[1:]):
            B.sheet('solid', at(da + (dbb - da) * a, za + (zb - za) * a ** 0.8, rf), at(da + (dbb - da) * b, za + (zb - za) * b ** 0.8, rf), s[rf] / 3, s[rf] / 3, a * 6, b * 6, c, flip=not fl)
    B.sheet('solid', at(dR1, zR1 - 0.40, rf), at(dR1, zR1 + 0.12, rf), s[rf] / 5, s[rf] / 5, 0, 0.1, 'F2F4F6')
    # 지붕 앞 조명 줄
    B.sheet('lamp', at(dR1 + 1.2, zR1 - 0.75, rf), at(dR1 + 0.9, zR1 - 0.42, rf), s[rf] / 1.6, s[rf] / 1.6, 0.0, 0.25, 'FFFFFF', shadow=False)
    for i in rf[1::3]:
        base = lambda d_, z_: [*(P[i] + N[i] * d_), z_]
        B.beam(base(dT + 1.7, 0), base(dT + 1.7, zR0 + 0.5), 0.55, 'DDE2E7', 0.7)
        B.beam(base(dT + 1.7, zR0 + 2.8), base(dR1 + 2.4, zR1 + 0.25), 0.20, 'DDE2E7')
        B.beam(base(dT + 1.7, zR0 + 0.3), base(dT + 1.7, zR0 + 2.9), 0.5, 'DDE2E7')
        B.beam(base(dT + 1.7, zR0 - 1.9), base(dR0 - 7.0, zR0 + 0.5), 0.26, 'C6CDD5')
        for q in (0.25, 0.5, 0.75):
            B.beam(base(dR0 + (dR1 - dR0) * (q - .12), zR0 + (zR1 - zR0) * (q - .12) ** .8 - 0.35), base(dR0 + (dR1 - dR0) * (q + .12), zR0 + (zR1 - zR0) * (q + .12) ** .8 - 0.35), 0.18, 'C6CDD5')
    # 1층 끝 마감과 뒤쪽 바깥 벽
    for e in (0, len(s) - 1):
        prof = [(0, 0), (0, FOUL_H), (1.9, FOUL_H), (dL, zL + 0.5), (dL + 4.5, zL + 3.6), (dL + 4.5, 0)]
        V = np.concatenate([at(a, b, [e]) for a, b in prof])
        f = [[0, i, i + 1] for i in range(1, len(V) - 1)]
        B.add('solid', V, f, [(a / 4, b / 4) for a, b in prof], 'A7ADB5')
        B.add('solid', V, [x[::-1] for x in f], [(a / 4, b / 4) for a, b in prof], 'A7ADB5')
    B.sheet('solid', at(dL + 4.6, zL + 3.6), at(dL + 4.6, 0), s / 6, s / 6, 0, 1.5, '8B929B')

    # ── 뒷그물 ──
    net = al[np.abs(s - mid) < 27]
    B.sheet('net', at(0.1, FOUL_H, net), at(0.1, 9.6, net), s[net], s[net], 0, 8.2, '20242A', shadow=False)
    for i in net[::4]:
        B.beam([*(P[i] + N[i] * 0.1), 0], [*(P[i] + N[i] * 0.1), 9.7], 0.14, '3A4048')
    for a, b in zip(net[:-1], net[1:]):
        B.beam([*(P[a] + N[a] * 0.1), 9.65], [*(P[b] + N[b] * 0.1), 9.65], 0.05, '3A4048')

    # ── 더그아웃 ── 1루 쪽(+x축 아래)과 3루 쪽
    for side in (0, 1):
        f2 = (lambda x, y: (x, y)) if side == 0 else (lambda x, y: (y, x))
        a, b = 9.0, 27.0
        fy = -11.6                                               # 앞 난간 자리
        by = -14.7                                               # 뒷벽
        c1, c2 = (navy, 'E4572E') if side == 0 else ('6E1622', '1D1F24')
        X = np.stack([np.r_[f2(1, 0), 0], np.r_[f2(0, 1), 0], [0, 0, 1]], 1)
        cen = lambda x, y, z: [*f2(x, y), z]
        m_ = (a + b) / 2
        hw = (b - a) / 2
        B.box(cen(m_, (fy + by) / 2 - 0.1, 2.42), X, (hw + 0.3, (fy - by) / 2 + 0.35, 0.12), 'D7DCE1')            # 지붕
        B.box(cen(m_, fy + 0.30, 2.42), X, (hw + 0.3, 0.05, 0.26), c1)
        B.box(cen(m_, by + 0.05, 1.15), X, (hw, 0.08, 1.2), '39424E')
        for x in (a, b):
            B.box(cen(x, (fy + by) / 2, 1.15), X, (0.10, (fy - by) / 2, 1.2), '4B5563')
        B.box(cen(m_, by + 0.55, 0.42), X, (hw - 0.4, 0.24, 0.05), 'B07F49')                                     # 나무 의자
        B.box(cen(m_, by + 0.26, 0.80), X, (hw - 0.4, 0.04, 0.22), 'A9773F')
        B.box(cen(m_, by + 0.55, 0.20), X, (hw - 0.6, 0.10, 0.20), '2B3038')
        for x in np.linspace(a, b, 8):
            B.box(cen(x, fy + 0.05, 1.15), X, (0.05, 0.05, 1.2), '59636F')
        for z in (0.55, 1.05):
            B.box(cen(m_, fy + 0.05, z), X, (hw, 0.03, 0.03), 'C3CAD2')
        B.box(cen(m_, fy + 0.05, 0.28), X, (hw, 0.06, 0.24), c1)
        for x in np.linspace(a + 1.2, b - 1.2, 11):              # 헬멧·방망이 걸이
            B.box(cen(x, by + 0.22, 1.55), X, (0.11, 0.12, 0.10), c2 if int(x * 7) % 2 else c1, shadow=False)

    # ── 외야 담장 ──
    th = np.linspace(0, 90, 73)
    W = np.stack([wall_r(th) * np.cos(np.radians(th)), wall_r(th) * np.sin(np.radians(th))], 1)
    sw = np.r_[0, np.cumsum(np.linalg.norm(np.diff(W, axis=0), axis=1))]
    WN = unit(W)
    W_ = lambda *a, **k: B.sheet(*a, flip=True, **k)             # 각도가 커지는 줄이라 앞면을 뒤집음
    wa = lambda d_, z_, ix=slice(None): np.c_[W[ix] + WN[ix] * d_, np.full(len(W[ix]), z_)]
    W_('solid', wa(0, 0), wa(0, WALL_H), sw / 2.4, sw / 2.4, 8.0, 8.24, '1B4A3A')
    W_('solid', wa(-0.012, WALL_H - 0.12), wa(-0.012, WALL_H), sw / 4, sw / 4, 0.27, 0.29, 'F2C318', shadow=False)
    W_('solid', wa(0, WALL_H), wa(0.5, WALL_H), sw / 4, sw / 4, 0.26, 0.38, 'F2C318')
    # 담장 광고·거리 표시(칸마다 그림 자리): ads 재질의 u = 칸 번호/12
    ads = [(5, 13), (14.5, 23), (24.5, 33), (57, 65.5), (67, 75.5), (77, 85)]
    for k, (a, b) in enumerate(ads):
        t = np.linspace(a, b, 7)
        r = wall_r(t) - 0.03
        Q = np.stack([r * np.cos(np.radians(t)), r * np.sin(np.radians(t))], 1)
        uu = np.linspace((k + 1) / 6, k / 6, 7)
        B.sheet('ads', np.c_[Q, np.full(7, 0.42)], np.c_[Q, np.full(7, 2.62)], uu, uu, 0.5, 1.0, 'FFFFFF', flip=True, shadow=False)
    for k, t0 in enumerate((1.7, 35.2, 45, 54.8, 88.3)):
        w = 2.6 if k != 2 else 3.2
        r = wall_r(np.array([t0]))[0] - 0.035
        t = np.radians(t0) + np.array([-1, 1]) * w / 2 / r
        Q = np.stack([r * np.cos(t), r * np.sin(t)], 1)
        uu = np.array([(k + 1) / 6, k / 6])
        B.sheet('ads', np.c_[Q, [0.9, 0.9]], np.c_[Q, [2.2, 2.2]], uu, uu, 0.0, 0.5, 'FFFFFF', flip=True, shadow=False)
    # 폴대
    for x, y in ((WALL_LINE, 0), (0, WALL_LINE)):
        B.box([x, y, 13], np.eye(3), (0.11, 0.11, 13), 'F7C81E')
        n_ = np.array([S2, S2, 0])
        g = np.array([0, 1, 0.0]) if x > 1 else np.array([1.0, 0, 0])
        V = [np.array([x, y, 4.0]), np.array([x, y, 4.0]) + g * 0.55, np.array([x, y, 25.5]) + g * 0.55, np.array([x, y, 25.5])]
        B.add('net', V, [[0, 1, 2], [0, 2, 3]], [(0, 0), (1.2, 0), (1.2, 46), (0, 46)], 'F7C81E', shadow=False)

    # ── 외야석 ── (가운데는 타자 시야 확보용 어두운 벽)
    def bleacher(t0, t1, rows, seat):
        ix = np.flatnonzero((th >= t0) & (th <= t1))
        d1, z1 = 1.6, WALL_H + 0.05
        W_('solid', wa(0.5, WALL_H, ix), wa(1.6, WALL_H, ix), sw[ix] / 4, sw[ix] / 4, 0.5, 0.8, conc)
        rail(B, W[ix] + WN[ix] * 0.5, WALL_H, WALL_H + 0.95)
        for r in range(rows):
            z2 = z1 + 0.40
            W_('solid', wa(d1, z1, ix), wa(d1, z2, ix), sw[ix] / 4, sw[ix] / 4, 0.5, 0.6, conc2)
            W_('solid', wa(d1, z2, ix), wa(d1 + 0.82, z2, ix), sw[ix] / 4, sw[ix] / 4, 0.52, 0.72, conc)
            u = sw[ix] / 14.4 + 0.1
            W_('seat', wa(d1 + 0.30, z2 + 0.02, ix), wa(d1 + 0.66, z2 + 0.90, ix), u, u, 0.02, 0.98, C(seat) * (0.93 + 0.12 * rng.random()))
            d1, z1 = d1 + 0.82, z2
        W_('solid', wa(d1, z1, ix), wa(d1 + 3, z1, ix), sw[ix] / 4, sw[ix] / 4, 0, 0.7, conc)
        W_('solid', wa(d1 + 3, z1, ix), wa(d1 + 3, z1 + 2.6, ix), sw[ix] / 5, sw[ix] / 5, 0, 0.5, '9AA2AB')
        for e, fl in ((ix[0], True), (ix[-1], False)):
            prof = [(0, 0), (0.5, WALL_H), (1.6, WALL_H), (d1, z1 + 0.5), (d1 + 3, z1 + 2.6), (d1 + 3, 0)]
            V = np.concatenate([wa(a, b, [e]) for a, b in prof])
            f = [[0, i, i + 1] for i in range(1, len(V) - 1)]
            B.add('solid', V, f, [(a / 4, b / 4) for a, b in prof], 'A7ADB5')
            B.add('solid', V, [x[::-1] for x in f], [(a / 4, b / 4) for a, b in prof], 'A7ADB5')
        return d1, z1
    bleacher(4, 37, 13, 'D9542F')
    bleacher(53, 86, 13, 'D9542F')
    # 가운데: 검푸른 벽과 화단
    ix = np.flatnonzero((th >= 38) & (th <= 52))
    W_('solid', wa(3.2, 0, ix), wa(3.2, 9.5, ix), sw[ix] / 6, sw[ix] / 6, 0, 1.6, '12261F')
    W_('solid', wa(3.2, 9.5, ix), wa(4.2, 9.5, ix), sw[ix] / 6, sw[ix] / 6, 0, 0.2, '1B352C')
    W_('solid', wa(0.5, WALL_H - 0.4, ix), wa(3.2, WALL_H - 0.4, ix), sw[ix] / 4, sw[ix] / 4, 0, 0.7, '2F4A2A')
    # 전광판: 왼쪽 가운데(θ 63도)
    ts = np.radians(63.5)
    c0 = np.array([np.cos(ts), np.sin(ts)]) * 146
    tx = np.array([-np.sin(ts), np.cos(ts)])                    # 화면의 오른쪽 → 보는 사람 기준 왼쪽
    fr = -c0 / np.linalg.norm(c0)
    X = np.stack([np.r_[-tx, 0], np.r_[fr, 0], [0, 0, 1]], 1)
    B.box([*(c0 - fr * 1.2), 19.6], X, (16.6, 1.0, 7.4), '1A1E25')
    V = [np.r_[c0 - fr * 0.18 + tx * 15.6, 13.2], np.r_[c0 - fr * 0.18 - tx * 15.6, 13.2], np.r_[c0 - fr * 0.18 - tx * 15.6, 26.0], np.r_[c0 - fr * 0.18 + tx * 15.6, 26.0]]
    B.add('screen', V, [[0, 1, 2], [0, 2, 3]], [(0, 0), (1, 0), (1, 1), (0, 1)], 'FFFFFF', np.tile(np.r_[fr, 0], (4, 1)))
    for k in (-11, -4, 4, 11):
        B.box([*(c0 - fr * 1.6 + tx * k), 6.2], X, (0.45, 0.45, 6.2), '59636F')
    B.box([*(c0 - fr * 1.0), 27.6], X, (9.0, 0.5, 0.7), '17335F')

    # ── 조명탑 여섯 ──
    towers = []

    def tower(x, y, h, w=11.0):
        c = np.array([x, y])
        aim = unit(np.array([22.0, 22.0]) - c)
        sd = np.array([-aim[1], aim[0]])
        towers.append([float(x), float(y), float(h)])
        for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            p = c + sd * a * 0.9 + aim * b * 0.9
            q = c + sd * a * 0.45 + aim * b * 0.45
            B.beam([*p, 0], [*q, h], 0.26, 'C9D0D8')
        for z in np.arange(3, h - 2, 4.2):
            k = 0.9 - 0.45 * z / h
            for a, b in (((-1, -1), (1, -1)), ((1, -1), (1, 1)), ((1, 1), (-1, 1)), ((-1, 1), (-1, -1))):
                k2 = 0.9 - 0.45 * (z + 4.2) / h
                B.beam([*(c + sd * a[0] * k + aim * a[1] * k), z], [*(c + sd * b[0] * k2 + aim * b[1] * k2), z + 4.2], 0.11, 'B3BBC5')
        tilt = np.radians(24)
        fz = np.r_[aim * np.cos(tilt), -np.sin(tilt)]
        ux = np.r_[sd, 0]
        uz = np.cross(ux, fz)
        uz = uz * np.sign(uz[2])
        cen = np.r_[c + aim * 0.8, h + 2.6]
        B.box(cen - fz * 0.35, np.stack([ux, fz, uz], 1) if np.linalg.det(np.stack([ux, fz, uz], 1)) > 0 else np.stack([-ux, fz, uz], 1), (w / 2, 0.16, 3.1), '707A86')
        V = [cen - fz * 0.12 + ux * w / 2 * a + uz * 2.95 * b for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        f = [[0, 1, 2], [0, 2, 3]]
        n_ = np.cross(V[1] - V[0], V[2] - V[0])
        if n_ @ fz < 0:
            f = [x[::-1] for x in f]
        B.add('lamp', V, f, [(0, 0), (w / 1.6, 0), (w / 1.6, 1), (0, 1)], 'FFFFFF', np.tile(fz, (4, 1)), shadow=False)
    m = len(s) // 2
    for i, h in ((int(len(s) * .30), 44), (int(len(s) * .70), 44), (int(len(s) * .085), 40), (int(len(s) * .915), 40)):
        q = P[i] + N[i] * (dL + 11 if 0.2 < i / len(s) < 0.8 else dL + 7)
        tower(q[0], q[1], h)
    for t in (22, 76):
        q = np.array([np.cos(np.radians(t)), np.sin(np.radians(t))]) * (wall_r(np.array([t]))[0] + 20)
        tower(q[0], q[1], 40)
    return B, towers, dict(P=P, N=N, s=s)


def bake(B, sun, lamps):
    """점마다 빛: AO(하늘 쪽 반구), 낮·노을 햇빛, 밤 조명"""
    import trimesh
    from trimesh.ray.ray_pyembree import RayMeshIntersector
    tri = np.concatenate(B.block)
    mesh = trimesh.Trimesh(tri.reshape(-1, 3), np.arange(len(tri) * 3).reshape(-1, 3), process=False)
    R = RayMeshIntersector(mesh)
    k = np.arange(96)
    ph = k * 2.399963
    r = np.sqrt((k + .5) / 96)
    H = np.stack([r * np.cos(ph), r * np.sin(ph), np.sqrt(1 - r * r)], 1)

    def light(v, n):
        o = v + n * 0.03
        m = len(v)
        t = unit(np.cross(n, np.where(np.abs(n[:, 2:3]) < 0.9, [[0, 0, 1.0]], [[1.0, 0, 0]])))
        b = np.cross(n, t)
        D = H[None, :, 0, None] * t[:, None] + H[None, :, 1, None] * b[:, None] + H[None, :, 2, None] * n[:, None]
        O = np.repeat(o, len(H), 0)
        D = D.reshape(-1, 3)
        hit = R.intersects_any(O, D).reshape(m, -1)
        up = D.reshape(m, -1, 3)[:, :, 2]
        w = np.clip(up * 0.65 + 0.35, 0.05, 1)
        ao = ((~hit) * w).sum(1) / w.sum(1) * np.clip(n[:, 2] * 0.30 + 0.70, 0, 1)
        ao = 0.12 + 0.88 * ao                                    # 땅에서 튕긴 빛
        out = [ao]
        for sd in sun[:2]:
            hits = np.zeros(m)
            for j in range(4):
                q = unit(sd + rng.normal(0, 0.006, 3))
                hits += ~R.intersects_any(o, np.tile(q, (m, 1)))
            out.append(hits / 4)
        # 밤: 조명탑과 지붕 조명에서 오는 빛을 모두 더함(가운데 잔디 = 0.72)
        e = np.zeros(m)
        for q, w in lamps:
            d = q - o
            l = np.linalg.norm(d, axis=1)
            d = d / l[:, None]
            c = np.clip((d * n).sum(1), 0, 1)
            k = np.flatnonzero(c > 1e-3)
            vis = ~R.intersects_any(o[k], d[k]) if len(k) else np.zeros(0, bool)
            e[k] += w * c[k] * vis * np.clip(90 / l[k], 0.4, 1.8)
        out.append(e)
        return np.stack(out, 1)
    return light


def main(out):
    B, towers, path = build()
    dv = lambda a, e: np.array([np.cos(np.radians(e)) * np.cos(np.radians(a)), np.cos(np.radians(e)) * np.sin(np.radians(a)), np.sin(np.radians(e))])
    from sky import PRE
    suns = [dv(*PRE[k]['sun']) for k in ('day', 'dusk', 'night')]
    P, N, sp = path['P'], path['N'], path['s']
    lamps = [(np.array([x, y, h + 2.6]) + unit(np.array([22.0 - x, 22.0 - y, 0])) * 1.4, 1.0) for x, y, h in towers]
    lamps += [(np.array([*(P[i] + N[i] * -2.0), 27.0]), 0.55) for i in (int(len(sp) * f) for f in (.36, .5, .64))]
    raw = bake(B, suns, lamps)
    g0 = raw(np.array([[22.0, 22.0, 0]]), np.array([[0, 0, 1.0]]))[0, 3]

    def light(v, n):
        L = raw(v, n)
        L[:, 3] *= 0.72 / g0
        return L
    head = dict(mats={}, towers=towers, suns={k: PRE[k]['sun'] for k in PRE}, scale=200 / 32767)
    blob = bytearray()

    def put(a):
        while len(blob) % 4:
            blob.append(0)
        o = len(blob)
        blob.extend(a.tobytes())
        return o
    tot = 0
    for m in MATS:
        D = B.d[m]
        if not D['v']:
            continue
        v, n, uv, c, f = (np.concatenate(D[k]) for k in ('v', 'n', 'uv', 'c', 'f'))
        L = light(v, unit(n))
        assert np.abs(v).max() < 200, np.abs(v).max()
        head['mats'][m] = dict(nv=len(v), ni=f.size, pos=put(np.round(v / 200 * 32767).astype('<i2')), nor=put(np.round(np.c_[n, n[:, 0] * 0] * 127).astype('i1')),
                               uv=put(uv.astype('<f4')), col=put((np.clip(c, 0, 1) * 255 + .5).astype('u1')), lit=put((np.clip(L, 0, 1) * 255 + .5).astype('u1')), idx=put(f.astype('<u4').ravel()))
        tot += len(f)
        print(f'{m:7s} 점 {len(v)} 삼각형 {len(f)}')
    # 땅에 지는 구조물 그늘(낮·노을·밤 + 하늘 가림): 256칸, 한 변 260 m
    n = 320
    g = (np.arange(n) + .5) / n * 260 - 60
    X, Y = np.meshgrid(g, g)
    V = np.stack([X.ravel(), Y.ravel(), np.zeros(n * n)], 1)
    L = light(V, np.tile([0, 0, 1.0], (n * n, 1))).reshape(n, n, 4)
    L[..., 0] = np.clip((L[..., 0] - 0.12) / 0.88, 0, 1)
    from PIL import Image
    Image.fromarray((L * 255 + .5).astype(np.uint8), 'RGBA').save(f'{out}/shade.png')
    Image.fromarray((L * 255 + .5).astype(np.uint8), 'RGBA').save(f'{out}/shade.webp', lossless=True, exact=True)
    h = json.dumps(head, separators=(',', ':')).encode()
    h += b' ' * (-len(h) % 4)
    with open(f'{out}/park.bin', 'wb') as fh:
        fh.write(b'BBPK' + struct.pack('<I', len(h)) + h + bytes(blob))
    print('삼각형', tot, '크기', len(blob) // 1024, 'KB', '조명탑', towers)


if __name__ == '__main__':
    main(sys.argv[1])
