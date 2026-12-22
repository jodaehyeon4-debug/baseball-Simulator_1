"""글러브 세 가지(내야수·포수 미트·1루수 미트)의 모양. 왼손 뼈(hand_l) 로컬 좌표(X=새끼 쪽, Y=손가락 쪽, Z=손바닥 쪽), 미터."""
import numpy as np
from sdf import *


def lace(p, pts, r=0.0021):
    return tube(p, catmull(pts, 6), r)


def fielder(p, detail=False):
    """내야수 글러브(오픈백, H웹)"""
    q = p.copy()
    # 손바닥이 오목하도록 휘게 함: 가운데는 뒤로, 가장자리는 앞으로
    x, y = q[..., 0], q[..., 1]
    q[..., 2] = q[..., 2] - (2.6 * (x - 0.004) ** 2 + 0.9 * np.clip(y - 0.05, -0.1, 0.1) ** 2)
    palm = box(q, (0.004, 0.052, 0.006), (0.062, 0.072, 0.0165), 0.0155)
    heelp = ellipsoid(q, (0.047, 0.012, 0.020), (0.026, 0.050, 0.020))
    heelt = ellipsoid(q, (-0.040, 0.012, 0.018), (0.027, 0.042, 0.020))
    d = smin(smin(palm, heelp, 0.014), heelt, 0.014)
    # 손가락 칸 네 개(부채꼴, 끝은 앞으로 굽음)
    F = [((-0.036, 0.085, 0.004), (-0.050, 0.175, 0.006), (-0.052, 0.255, 0.046), (0.0170, 0.0165, 0.0140)),
         ((-0.004, 0.090, 0.002), (-0.006, 0.185, 0.002), (-0.004, 0.268, 0.050), (0.0168, 0.0165, 0.0142)),
         ((0.027, 0.086, 0.004), (0.038, 0.175, 0.006), (0.046, 0.252, 0.052), (0.0165, 0.0162, 0.0140)),
         ((0.054, 0.070, 0.010), (0.077, 0.150, 0.014), (0.090, 0.215, 0.056), (0.0172, 0.0168, 0.0140))]
    fd = None
    for a, b, c, r in F:
        P = bezier(a, b, c, 9)
        t = tube(p, P, np.interp(np.linspace(0, 1, 9), [0, 0.5, 1], r), flat=(2, 1.18))
        fd = t if fd is None else smin(fd, t, 0.0032)
    d = smin(d, fd, 0.010)
    # 엄지 칸
    T = bezier((-0.044, 0.028, 0.012), (-0.098, 0.070, 0.018), (-0.134, 0.150, 0.062), 9)
    th = tube(p, T, np.interp(np.linspace(0, 1, 9), [0, 0.4, 1], (0.021, 0.0195, 0.0150)), flat=(2, 1.12))
    d = smin(d, th, 0.012)
    # 웹(엄지와 검지 사이 판)
    o = np.array([-0.086, 0.165, 0.030])
    e1 = np.array([0.074, 0.085, -0.004]); e1 /= np.linalg.norm(e1)              # 엄지 끝 → 검지 끝 쪽(가로)
    up = np.array([-0.62, 0.72, 0.30]); up -= (up @ e1) * e1; up /= np.linalg.norm(up)
    n = np.cross(e1, up)
    r = p - o
    u, w, h = r @ e1, r @ up, r @ n
    h = h + 3.2 * (u ** 2) + 1.6 * (w ** 2) - 0.004                                 # 뒤로 살짝 볼록
    half = 0.040 - 0.10 * np.clip(-w, 0, 0.06)
    pan = np.maximum(np.maximum(np.abs(u) - np.maximum(half, 0.012), np.abs(w) - 0.052), np.abs(h) - 0.0042)
    web = smax(pan, -1e3 * np.ones_like(pan), 0.001)
    holes = None
    for cu in (-0.014, 0.014):
        for cw, hh in ((0.022, 0.015), (-0.016, 0.013)):
            t = np.maximum(np.abs(u - cu) - 0.0095, np.abs(w - cw) - hh)
            holes = t if holes is None else np.minimum(holes, t)
    web = smax(web, -holes, 0.003)
    d = smin(d, web, 0.004)
    # 손목 구멍과 손등 벌어진 곳
    wrist = tube(p, [(0.001, -0.10, -0.006), (0.001, 0.012, -0.004)], [0.036, 0.031], flat=(2, 1.35))
    d = smax(d, -wrist, 0.006)
    open_back = ellipsoid(p, (0.0, 0.030, -0.022), (0.030, 0.026, 0.020))
    d = smax(d, -open_back, 0.006)
    # 손목 띠(손등 쪽)
    st = tube(p, bezier((-0.050, 0.004, 0.004), (0.000, 0.012, -0.050), (0.055, 0.002, 0.004), 9), 0.0085, flat=(2, 1.6))
    d = smin(d, smax(st, -wrist, 0.003), 0.003)
    # 가죽끈: 손가락 끝을 잇는 끈과 웹 테두리 끈
    tips = [np.array([-0.066, 0.226, 0.033]), np.array([-0.029, 0.243, 0.031]), np.array([0.020, 0.241, 0.033]), np.array([0.067, 0.212, 0.036]), np.array([0.098, 0.186, 0.038])]
    L = None
    for a, b in zip(tips[:-1], tips[1:]):
        m = (a + b) / 2
        for dz in (0.0145, -0.0145):
            t = capsule(p, a + [0, 0, dz], b + [0, 0.004, dz * 0.9], 0.0023)
            L = t if L is None else np.minimum(L, t)
    for s in np.linspace(-0.046, 0.046, 6):                                        # 웹 양옆을 감는 끈
        for sg in (-1, 1):
            hw = 0.040 - 0.10 * np.clip(-s, 0, 0.06)
            c = o + e1 * sg * hw + up * s
            t = capsule(p, c - n * 0.006 + e1 * sg * 0.008, c + n * 0.008 - e1 * sg * 0.006, 0.0021)
            L = np.minimum(L, t)
    d = np.minimum(d, L)
    if detail:
        d = d + stitch_groove(p, F)
    return d


def stitch_groove(p, F):
    """손가락 칸 옆 이음새(얕은 홈)"""
    g = 0
    for a, b, c, r in F:
        P = bezier(a, b, c, 9)
        t = tube(p, P, 0.0)
        g = g + 0
    return g


def mitt(p, first=False):
    """포수 미트(둥글고 두꺼움). first=True면 1루수 미트(길고 얇음)"""
    c = np.array([-0.010, 0.098, 0.010]) if not first else np.array([-0.014, 0.112, 0.010])
    rx, ry = (0.098, 0.118) if not first else (0.083, 0.138)
    q = p - c
    e = np.sqrt((q[..., 0] / rx) ** 2 + (q[..., 1] / ry) ** 2)
    ang = np.arctan2(q[..., 0], q[..., 1])
    dish = 0.030 * np.clip(e, 0, 1.15) ** 2                                         # 가장자리로 갈수록 앞으로
    z = q[..., 2] - dish
    slab = np.maximum((e - 1.0) * min(rx, ry), np.abs(z) - 0.012)
    rim_r = np.interp(ang, [-np.pi, -2.2, -0.9, -0.35, 0.35, 1.2, 2.4, np.pi], [0.030, 0.030, 0.021, 0.013, 0.017, 0.022, 0.031, 0.030] if not first else [0.022, 0.023, 0.018, 0.012, 0.013, 0.016, 0.022, 0.022])
    rr = (e - 0.90) * (rx + ry) / 2
    rim = np.sqrt(rr ** 2 + ((z - 0.006) * 0.95) ** 2) - rim_r
    d = smin(slab, rim, 0.014)
    # 엄지와 손가락 사이 틈(위쪽), 웹
    a0 = -0.62
    gx = q[..., 0] * np.cos(a0) + q[..., 1] * -np.sin(a0) * -1
    ax = np.array([np.sin(a0), np.cos(a0)])
    along = q[..., 0] * ax[0] + q[..., 1] * ax[1]
    side = q[..., 0] * ax[1] - q[..., 1] * ax[0]
    gap = np.maximum(np.abs(side) - 0.030, 0.055 - along)
    d = smax(d, -gap, 0.006)
    webp = np.maximum(np.maximum(np.abs(side) - 0.034, np.abs(along - 0.088) - (0.036 if not first else 0.046)), np.abs(z - 0.006 + 2.2 * side ** 2) - 0.0048)
    if first:
        for k in (-0.017, 0.0, 0.017):
            webp = np.maximum(webp, -np.maximum(np.abs(side - k) - 0.0052, np.abs(along - 0.090) - 0.030))
    d = smin(d, webp, 0.004)
    # 끈: 테두리를 감는 끈
    L = None
    for t in np.linspace(-np.pi, np.pi, 26, endpoint=False):
        if abs((t - a0 + np.pi) % (2 * np.pi) - np.pi) < 0.32:
            continue
        s, k = np.sin(t), np.cos(t)
        base = c + [s * rx * 0.97, k * ry * 0.97, 0.030 * 0.95]
        out = np.array([s, k, 0])
        rrn = np.interp(t, [-np.pi, -2.2, -0.9, -0.35, 0.35, 1.2, 2.4, np.pi], [0.030, 0.030, 0.021, 0.013, 0.017, 0.022, 0.031, 0.030] if not first else [0.022, 0.023, 0.018, 0.012, 0.013, 0.016, 0.022, 0.022])
        a = base - out * rrn * 0.9 + [0, 0, rrn * 0.55]
        b = base - out * rrn * 0.1 + [0, 0, rrn * 1.05]
        cc = capsule(p, a, b, 0.0023)
        L = cc if L is None else np.minimum(L, cc)
    d = np.minimum(d, L)
    wrist = tube(p, [(0.001, -0.10, -0.004), (0.001, 0.020, -0.006)], [0.037, 0.032], flat=(2, 1.35))
    d = smax(d, -wrist, 0.006)
    open_back = ellipsoid(p, (0.0, 0.045, -0.026), (0.030, 0.022, 0.018))
    d = smax(d, -open_back, 0.006)
    st = tube(p, bezier((-0.056, 0.010, 0.006), (0.000, 0.016, -0.054), (0.060, 0.008, 0.006), 9), 0.010, flat=(2, 1.6))
    return smin(d, smax(st, -wrist, 0.003), 0.004)
