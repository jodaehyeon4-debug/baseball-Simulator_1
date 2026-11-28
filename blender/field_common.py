# 야구장 공통 치수·함수 (Blender 안에서 실행)
# 좌표: Blender X = 엔진 x(1루 쪽), Blender Y = 엔진 y(3루 쪽), Z = 위. 홈플레이트 뒤 꼭짓점 = 원점.
import math
import numpy as np

BASE = 27.43                    # 베이스 간격 90ft
RUBBER_FRONT = 18.44            # 홈~투수판 앞 60ft 6in
MOUND_CENTER = 17.98            # 마운드 중심 59ft
MOUND_R = 2.74                  # 마운드 반지름 9ft
MOUND_H = 0.254                 # 마운드 높이 10in
GRASS_ARC = 28.96               # 투수판 앞에서 내야 흙 끝까지 95ft
HOME_CIRCLE = 3.96              # 홈 주변 흙 반지름 13ft
CUTOUT = 2.74                   # 1·3루 베이스 주변 흙
PATH_HALF = 0.91                # 베이스 길 반폭 3ft
LINE_W = 0.076                  # 분필 선 폭 3in
WALL_LINE, WALL_CENTER = 98.0, 122.0   # KBO 구장 느낌: 좌우 98m, 가운데 122m
TRACK = 4.6                     # 워닝 트랙 15ft
S2 = math.sqrt(2)


def wall_radius(theta_deg):
    t = np.clip(np.asarray(theta_deg, dtype=float), 0, 90)
    return WALL_LINE + (WALL_CENTER - WALL_LINE) * np.sin(np.radians(2 * t)) ** 1.3


def catmull(points, n=8):
    out = []
    P = [points[0]] + points + [points[-1]]
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]
        for k in range(n):
            t = k / n
            out.append(tuple(0.5 * ((2 * p1[j]) + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t
                                    + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t ** 3) for j in range(2)))
    out.append(points[-1])
    return out


def perimeter():
    """관중석 앞 벽(경기장 경계) — 오른쪽 파울폴에서 시작해 외야 → 왼쪽 파울폴 → 파울 지역 → 홈 뒤 → 다시 오른쪽."""
    arc = [(float(wall_radius(t) * math.cos(math.radians(t))), float(wall_radius(t) * math.sin(math.radians(t))))
           for t in np.linspace(0, 90, 91)]
    left_foul = catmull([(-5, 98), (-12, 50), (-15, 22), (-14.5, 6), (-12.73, -12.73)], 10)
    right_foul = catmull([(-12.73, -12.73), (6, -14.5), (22, -15), (50, -12), (98, -5)], 10)
    pts = arc + left_foul + right_foul[1:]
    return pts


def perimeter_polar():
    pts = perimeter()
    ang = []
    rad = []
    for x, y in pts:
        a = math.degrees(math.atan2(y, x))
        if a < -45:
            a += 360
        ang.append(a)
        rad.append(math.hypot(x, y))
    order = np.argsort(ang)
    return np.array(ang)[order], np.array(rad)[order]


def ground_color(X, Y, seed=1):
    """월드 좌표 배열 → sRGB 색 (H, W, 3). 외야·내야 텍스처가 같은 함수를 써서 이음매가 없다."""
    rng = np.random.default_rng(seed)
    r = np.hypot(X, Y)
    th = np.degrees(np.arctan2(Y, X))
    th360 = np.where(th < -45, th + 360, th)
    pa, pr = perimeter_polar()
    P = np.interp(th360, pa, pr)
    fair = (X >= 0) & (Y >= 0)
    Rw = wall_radius(th)

    # 잔디: 4.6m 체크무늬 깎은 자국 + 큰 얼룩 + 잔 노이즈
    checker = ((np.floor(X / 4.572) + np.floor(Y / 4.572)) % 2).astype(float)
    blotch = (np.sin(X * 0.11 + 1.3) * np.sin(Y * 0.09 + 0.4) + np.sin((X + Y) * 0.045)) * 0.5
    fine = rng.normal(0, 1, X.shape)
    g = np.stack([0.23 + 0.028 * checker + 0.014 * blotch,
                  0.44 + 0.045 * checker + 0.022 * blotch,
                  0.18 + 0.022 * checker + 0.01 * blotch], -1)
    g += fine[..., None] * np.array([0.012, 0.02, 0.01])

    # 흙
    dn = rng.normal(0, 1, X.shape)
    dirt = np.stack([0.66 + 0.02 * dn, 0.45 + 0.017 * dn, 0.30 + 0.014 * dn], -1)
    dirt += (np.sin(X * 0.7) * np.sin(Y * 0.63))[..., None] * 0.01

    mx = MOUND_CENTER / S2
    fx = RUBBER_FRONT / S2
    d_rubber = np.hypot(X - fx, Y - fx)
    arc = (d_rubber < GRASS_ARC) & (X > -PATH_HALF) & (Y > -PATH_HALF)
    lo, hi = PATH_HALF, BASE - PATH_HALF
    infield_grass = (X > lo) & (Y > lo) & (X < hi) & (Y < hi)
    r0 = 4.0
    cx = hi - r0
    corner = (X > cx) & (Y > cx) & (np.hypot(X - cx, Y - cx) > r0)
    infield_grass &= ~corner
    base_path = ((np.abs(Y) < PATH_HALF) & (X > 0) & (X < BASE)) | ((np.abs(X) < PATH_HALF) & (Y > 0) & (Y < BASE))
    home = np.hypot(X - 0.16, Y - 0.16) < HOME_CIRCLE
    cut = (np.hypot(X - BASE, Y) < CUTOUT) | (np.hypot(X, Y - BASE) < CUTOUT) | (np.hypot(X - BASE, Y - BASE) < CUTOUT)
    mound = np.hypot(X - mx, Y - mx) < MOUND_R
    is_dirt = (arc & ~infield_grass) | base_path | home | cut | mound
    track = fair & (r > Rw - TRACK) & (r < Rw + 1)
    track_col = np.stack([0.50 + 0.02 * dn, 0.36 + 0.015 * dn, 0.27 + 0.012 * dn], -1)
    # 파울 지역 벽 앞 흙길(트랙과 이어짐)
    foul_track = (~fair) & (r > P - 3.0)

    col = g.copy()
    col = np.where(is_dirt[..., None], dirt, col)
    col = np.where((track | foul_track)[..., None], track_col, col)
    outside = r > np.where(fair, np.maximum(P, Rw), P) + 0.5
    col = np.where(outside[..., None], np.array([0.33, 0.33, 0.35]), col)

    # ── 분필 선 ──
    hw = LINE_W / 2
    u = (X + Y) / S2
    v = (X - Y) / S2
    lines = np.zeros(X.shape, bool)
    # 파울 라인(타석 밖부터 벽까지)
    lines |= (np.abs(Y) < hw) & (X > 2.0) & (r < P + 0.2)
    lines |= (np.abs(X) < hw) & (Y > 2.0) & (r < P + 0.2)
    # 타석(4ft × 6ft) 두 개
    bu0, bu1 = -0.69, 1.13
    for sgn in (1, -1):
        vi, vo = 0.368, 0.368 + 1.22
        vv = sgn * v
        inside_u = (u > bu0 - hw) & (u < bu1 + hw)
        lines |= inside_u & ((np.abs(vv - vi) < hw) | (np.abs(vv - vo) < hw)) & (vv > vi - hw) & (vv < vo + hw)
        lines |= (vv > vi - hw) & (vv < vo + hw) & ((np.abs(u - bu0) < hw) | (np.abs(u - bu1) < hw))
    # 포수석 상자
    cu = bu0 - 2.44
    lines |= (np.abs(np.abs(v) - 0.546) < hw) & (u < bu0) & (u > cu - hw)
    lines |= (np.abs(u - cu) < hw) & (np.abs(v) < 0.546 + hw)
    # 1루 쪽 3피트 라인(주로)
    lines |= (np.abs(Y + PATH_HALF) < hw) & (X > BASE / 2) & (X < BASE + 0.5)
    lines |= (np.abs(X - BASE / 2) < hw) & (Y < 0) & (Y > -PATH_HALF - hw)
    # 대기 타석 원
    for (ox, oy) in ((14.0, -9.5), (-9.5, 14.0)):
        dd = np.hypot(X - ox, Y - oy)
        col = np.where((dd < 0.76)[..., None], np.array([0.56, 0.40, 0.28]), col)
        lines |= np.abs(dd - 0.76) < hw
    col = np.where(lines[..., None], np.array([0.95, 0.95, 0.93]), col)
    return np.clip(col, 0, 1)
