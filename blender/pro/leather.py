"""글러브 세 가지(내야수·포수 미트·1루수 미트)의 모양.
왼손 뼈(hand_l) 로컬 좌표: X=새끼 쪽, Y=손가락 쪽, Z=손바닥 쪽. 미터.
함수는 (전체 거리, 끈까지 거리, 테두리 파이핑까지 거리)를 돌려준다."""
import numpy as np
from sdf import *


def dish(x, y):
    """글러브는 손바닥 쪽으로 오목하게 휨(주머니는 엄지·검지 쪽)"""
    return 2.1 * (x + 0.030) ** 2 + 1.55 * (y - 0.110) ** 2


STALL = {  # 손가락 칸 가운데 선(밑, 중간, 끝)과 반지름
    'index': ((-0.038, 0.078), (-0.0455, 0.165), (-0.0445, 0.238), (0.0205, 0.0208, 0.0192)),
    'middle': ((-0.002, 0.082), (-0.0050, 0.172), (-0.0040, 0.250), (0.0205, 0.0210, 0.0195)),
    'ring': ((0.033, 0.078), (0.0365, 0.166), (0.0370, 0.238), (0.0205, 0.0210, 0.0194)),
    'pinky': ((0.064, 0.060), (0.0785, 0.142), (0.0790, 0.206), (0.0220, 0.0228, 0.0205))}
THUMB = ((-0.044, 0.012), (-0.110, 0.056), (-0.1290, 0.172), (0.0250, 0.0250, 0.0212))


def curve(c, z0=0.0, n=10, dx=0.0):
    a, b, e, r = c
    P = bezier((*a, z0), (*b, z0), (*e, z0), n)
    P[:, 0] += dx
    return P, np.interp(np.linspace(0, 1, n), [0, 0.5, 1], r)


def web_frame(x, y):
    """웹 자리: 아래 가운데→위 가운데 방향 w, 가로 u"""
    a, b = np.array([-0.0690, 0.092]), np.array([-0.0925, 0.214])
    d = b - a
    L = np.linalg.norm(d)
    d /= L
    n = np.array([d[1], -d[0]])                         # 검지 쪽이 +
    w = (x - a[0]) * d[0] + (y - a[1]) * d[1]
    u = (x - a[0]) * n[0] + (y - a[1]) * n[1]
    return u, w, L, a, d, n


def fielder(p):
    x, y = p[..., 0], p[..., 1]
    q = p.copy()
    q[..., 2] = z = p[..., 2] - dish(x, y)
    # 손바닥 판
    palm2 = poly2(x, y, [(-0.046, 0.118), (-0.004, 0.142), (0.040, 0.136), (0.076, 0.100), (0.080, 0.040), (0.064, -0.014), (0.012, -0.022), (-0.040, -0.016), (-0.066, 0.020), (-0.060, 0.060)]) - 0.004
    palm = plate(palm2, z - 0.002, 0.0200, 0.0150)
    heelp = ellipsoid(q, (0.045, 0.014, 0.012), (0.030, 0.044, 0.020))
    heelt = ellipsoid(q, (-0.038, 0.014, 0.012), (0.030, 0.040, 0.020))
    d = smin(smin(palm, heelp, 0.010), heelt, 0.010)
    # 뒤꿈치 가운데 접히는 골
    d = smax(d, -capsule(q, (0.006, -0.030, 0.034), (-0.006, 0.040, 0.029), 0.0105, 0.006), 0.010)
    # 공 주머니(손바닥 앞면을 오목하게)
    d = smax(d, -ellipsoid(q, (-0.022, 0.092, 0.050), (0.056, 0.072, 0.040)), 0.010)
    fd = None
    for k, c in STALL.items():
        P, r = curve(c)
        t = tube(q, P, r, flat=(2, 1.30))
        fd = t if fd is None else smin(fd, t, 0.0020)
    # 손가락 사이를 메우는 가죽(뚫려 보이지 않게)
    fill = poly2(x, y, [(-0.045, 0.10), (-0.045, 0.222), (-0.004, 0.236), (0.036, 0.224), (0.078, 0.192), (0.070, 0.08)])
    fd = smin(fd, plate(fill, z, 0.0062, 0.003), 0.004)
    # 손바닥 쪽은 손가락 칸이 판판하게 이어지고, 손등 쪽은 칸이 또렷함
    front = smin(d, fd, 0.020)
    back = smin(d, fd, 0.007)
    k = np.clip(z / 0.016 * 0.5 + 0.5, 0, 1)
    d = front * k + back * (1 - k)
    P, r = curve(THUMB, 0.002)
    th = tube(q, P, r, flat=(2, 1.16))
    d = smin(d, th, 0.009)
    # 손등 쪽 솔기 테두리(웰팅): 손가락 칸 양옆을 따라 솟은 줄
    pipe = None
    for k, c in STALL.items():
        for sg in (-1, 1):
            P, r = curve(c)
            P = P[1:]
            r = r[1:]
            P[:, 0] += sg * r * 0.66
            P[:, 2] = -r / 1.30 * 0.80
            P[-1, 1] += 0.004
            t = tube(q, P, 0.0017)
            pipe = t if pipe is None else np.minimum(pipe, t)
    # 웹: H형(기둥 두 개 + 가로대) + 위아래 끈
    u, w, L, o, dd, nn = web_frame(x, y)
    half = 0.012 + (0.0350 - 0.012) * np.clip(w / L, 0, 1.1)
    post = np.abs(np.abs(u) - half * 0.52) - (0.0052 + 0.0022 * np.clip(w / L, 0, 1))
    rng = np.maximum(-0.004 - w, w - L)
    bar = np.maximum(np.abs(w - L * 0.60) - 0.0135, np.abs(u) - half * 0.98)
    bar2 = np.maximum(np.abs(w - L * 0.965) - 0.0050, np.abs(u) - half * 1.02)
    sheet2 = np.minimum(np.minimum(np.maximum(post, rng), bar), bar2)
    web = plate(sheet2, z + 0.004, 0.0032, 0.0012)
    d = smin(d, web, 0.002)
    # 손목 구멍(손이 들어가는 자리)과 손등이 트인 곳
    wrist = tube(p, [(0.001, -0.12, 0.006), (0.001, 0.010, 0.004)], [0.034, 0.030], flat=(2, 1.30))
    d = smax(d, -wrist, 0.004)
    openb = ellipsoid(p, (-0.004, 0.034, -0.026), (0.030, 0.020, 0.019))
    d = smax(d, -openb, 0.005)
    pipe = np.maximum(pipe, -openb + 0.001)
    # 손목 띠(손등)
    st = plate(np.abs(y - 0.004 + 1.2 * x ** 2) - 0.0125, np.hypot(x * 0.60, (p[..., 2] - 0.008) * 1.0) - 0.0385, 0.0028, 0.0012)
    st = np.maximum(st, p[..., 2] - 0.004)
    st = np.maximum(st, np.abs(x) - 0.062)
    d = smin(d, st, 0.002)
    # 테두리 파이핑: 손목 입구
    ring = np.abs(np.hypot((x - 0.001), (p[..., 2] - 0.006) * 1.30) - 0.0345)
    rim = np.hypot(ring, (y + 0.016) * 0.9) - 0.0030
    rim = np.maximum(rim, -(p[..., 2] + 0.004))
    pipe = np.minimum(pipe, rim)
    # 끈
    lc = []
    tips = []
    for k in ('index', 'middle', 'ring', 'pinky'):
        P, r = curve(STALL[k])
        i = 7
        tips.append((P[i], r[i]))
    for (a, ra), (b, rb) in zip(tips[:-1], tips[1:]):
        for sg in (1, -1):
            zz = sg * 0.0142
            m = (a + b) / 2
            lc.append(tube(q, [a + [ra * 0.35, 0.001, zz], m + [0, 0.002, zz * 0.70], b + [-rb * 0.35, 0.001, zz]], 0.0021))
    lc.append(tube(q, [tips[0][0] + [-0.012, 0.0, 0.0125], tips[0][0] + [-0.0225, -0.002, 0.002], tips[0][0] + [-0.012, 0.0, -0.0125]], 0.0021))
    P, r = curve(THUMB, 0.002)
    for k in range(7):                                    # 웹 양옆을 엮는 끈
        ww = 0.012 + k * (L - 0.020) / 6
        hw = 0.012 + 0.0230 * ww / L
        for sg in (-1, 1):
            c = np.array([*(o + dd * ww + nn * sg * hw), -0.003])
            e = np.array([*(nn * sg), 0.0])
            lc.append(capsule(q, c - e * 0.0075 + [0, 0, 0.0055], c + e * 0.0070 + [0, 0, 0.0085], 0.0020))
            lc.append(capsule(q, c - e * 0.0075 + [0, 0, -0.0045], c + e * 0.0070 + [0, 0, -0.0085], 0.0020))
    for k in range(3):                                    # 웹 아래쪽 빈 곳을 가로지르는 끈
        ww = 0.018 + k * 0.0125
        hw = 0.012 + 0.0230 * ww / L
        a, b = o + dd * ww - nn * hw, o + dd * (ww + 0.004) + nn * hw
        lc.append(capsule(q, (*a, -0.004), (*b, -0.004), 0.0021))
    # 뒤꿈치 아래 테두리를 감는 끈
    heel = catmull([(-0.062, 0.018), (-0.044, -0.014), (-0.010, -0.0235), (0.024, -0.0235), (0.060, -0.016), (0.080, 0.018), (0.086, 0.052)], 6)
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(heel, axis=0), axis=1))])
    for t in np.arange(0.006, s[-1] - 0.004, 0.0165):
        i = min(np.searchsorted(s, t), len(heel) - 1)
        i = max(i, 1)
        c = heel[i - 1] + (heel[i] - heel[i - 1]) * (t - s[i - 1]) / (s[i] - s[i - 1])
        tg = (heel[i] - heel[i - 1]) / np.linalg.norm(heel[i] - heel[i - 1])
        inn = np.array([-tg[1], tg[0]])
        # 표면을 따라 솟은 띠
        ds = seg2(x, y, c + inn * 0.004, c + inn * 0.0165)
        lc.append(np.maximum(np.maximum(ds - 0.0024, np.abs(d) - 0.0020), -z))
    # 엄지·새끼 끝 고정 끈(손등)
    lc.append(tube(q, [(0.092, 0.138, -0.012), (0.1015, 0.143, 0.002), (0.094, 0.147, 0.014)], 0.0021))
    lc.append(tube(q, [(-0.138, 0.112, -0.014), (-0.1480, 0.118, 0.002), (-0.139, 0.122, 0.016)], 0.0021))
    lace = lc[0]
    for t in lc[1:]:
        lace = np.minimum(lace, t)
    return np.minimum(np.minimum(d, pipe), lace), lace, pipe


def mitt(p, first=False):
    """포수 미트(둥글고 두꺼움). first=True면 1루수 미트(길고 얇음)"""
    if first:
        c = np.array([-0.018, 0.118])
        rx, ry, deep, a0, win = 0.088, 0.142, 0.034, -0.50, 0.36
        K, V = [-np.pi, -2.3, -1.2, -0.95, 0.2, 1.3, 2.4, np.pi], [0.0195, 0.0200, 0.0180, 0.0165, 0.0150, 0.0175, 0.0205, 0.0195]
    else:
        c = np.array([-0.014, 0.100])
        rx, ry, deep, a0, win = 0.104, 0.124, 0.034, -0.56, 0.34
        K, V = [-np.pi, -2.3, -1.2, -0.95, 0.2, 1.3, 2.4, np.pi], [0.0285, 0.0275, 0.0235, 0.0200, 0.0190, 0.0225, 0.0290, 0.0285]
    x, y = p[..., 0] - c[0], p[..., 1] - c[1]
    e = np.sqrt((x / rx) ** 2 + (y / ry) ** 2)
    ang = np.arctan2(x, y)
    dz = deep * np.clip(e, 0, 1.2) ** 2 - 0.004
    z = p[..., 2] - dz
    scale = 2 * rx * ry / (rx + ry)
    dw = np.abs((ang - a0 + np.pi) % (2 * np.pi) - np.pi)       # 웹 가운데에서 벗어난 각도
    rr = np.interp(ang, K, V)
    slab = plate((e - 0.97) * scale, z, 0.0105, 0.004)
    # 테두리 패드(엄지 패드·손가락 패드), 웹 자리는 비움
    ring = np.hypot((e - (1.0 - rr * 0.80 / scale)) * scale, (z - rr * 0.30) * 0.92) - rr
    gapw = (win - dw) * e * scale                                 # >0이면 웹 안
    pads = smin(slab, ring, 0.018)
    pads = smax(pads, -ellipsoid(np.stack([x + 0.010, y - 0.010, z], -1), (0, 0, 0.056), (rx * 0.60, ry * 0.62, 0.050)), 0.012)
    pads = smax(pads, np.minimum(gapw, (e - 0.42) * scale), 0.006)
    # 가운데 접히는 골(뒤꿈치)
    pads = smax(pads, -capsule(np.stack([x, y, z], -1), (0.012, -ry * 1.05, 0.052), (0.004, -ry * 0.45, 0.034), 0.0145, 0.006), 0.012)
    # 웹
    ax = np.array([np.sin(a0), np.cos(a0)])
    al = x * ax[0] + y * ax[1]
    sd = x * ax[1] - y * ax[0]
    R0 = 1 / np.sqrt((ax[0] / rx) ** 2 + (ax[1] / ry) ** 2)
    hw = np.tan(win) * np.clip(al, 0.02, None) * 0.98
    hw = np.minimum(hw, 0.040 if not first else 0.036)
    lo, hi = R0 * 0.44, R0 * (1.03 if not first else 1.05)
    w2 = np.maximum(np.maximum(np.abs(sd) - hw, lo - al), al - hi - 0.10 * (np.abs(sd) / 0.04) ** 2 * -0.06)
    if first:
        hol = None
        for k in (-0.0165, 0.0, 0.0165):
            t = np.maximum(np.abs(sd - k * np.clip(al / R0, 0.5, 1)) - 0.0050, np.abs(al - R0 * 0.80) - R0 * 0.155)
            hol = t if hol is None else np.minimum(hol, t)
        w2 = np.maximum(w2, -hol)
    else:
        for k in (0.60, 0.74, 0.88):
            w2 = np.maximum(w2, -(np.maximum(np.abs(al - R0 * k) - 0.0014, np.abs(sd) - hw * 0.70)))
    web = plate(w2, z - 0.004, 0.0042, 0.0016)
    top = np.hypot(np.maximum(np.abs(sd) - 0.034, 0), np.hypot(al - hi + 0.003, z - 0.006)) - 0.0058
    d = np.minimum(pads, smin(web, top, 0.003))
    wrist = tube(p, [(0.001, -0.12, 0.004), (0.001, 0.016, 0.002)], [0.0345, 0.0305], flat=(2, 1.30))
    d = smax(d, -wrist, 0.004)
    openb = ellipsoid(p, (-0.002, 0.044, -0.030), (0.031, 0.020, 0.018))
    d = smax(d, -openb, 0.005)
    st = plate(np.abs(p[..., 1] - 0.010 + 1.2 * p[..., 0] ** 2) - 0.0130, np.hypot(p[..., 0] * 0.60, (p[..., 2] - 0.006)) - 0.0395, 0.0030, 0.0012)
    st = np.maximum(np.maximum(st, p[..., 2] - 0.002), np.abs(p[..., 0]) - 0.064)
    d = smin(d, st, 0.002)
    # 끈
    lc = []
    n = 30
    P3 = np.stack([x, y, z], -1)
    for t in np.linspace(-np.pi, np.pi, n, endpoint=False):
        if abs((t - a0 + np.pi) % (2 * np.pi) - np.pi) < win + 0.10:
            continue
        s, k = np.sin(t), np.cos(t)
        R = 1 / np.sqrt((s / rx) ** 2 + (k / ry) ** 2)
        r = np.interp(t, K, V)
        o = np.array([s, k, 0.0])
        m = o * (R - r * 0.80) + [0, 0, r * 0.30]
        th = np.radians(np.array([150, 118, 86]))                # 패드 안쪽 위를 감음
        pts = [m + (o * np.cos(q) + np.array([0, 0, 1 / 0.92]) * np.sin(q)) * (r + 0.0006) for q in th]
        lc.append(tube(P3, pts, 0.0023))
    for sg in (-1, 1):                                             # 웹 옆선 끈
        for k in range(6):
            a = lo + 0.010 + k * (hi - lo - 0.016) / 5
            h = min(np.tan(win) * a * 0.98, 0.040 if not first else 0.036)
            cc = np.array([*(ax * a + np.array([ax[1], -ax[0]]) * sg * h), 0.004])
            ee = np.array([ax[1] * sg, -ax[0] * sg, 0])
            lc.append(capsule(P3, cc - ee * 0.008 + [0, 0, 0.0055], cc + ee * 0.009 + [0, 0, 0.012], 0.0022))
            lc.append(capsule(P3, cc - ee * 0.008 + [0, 0, -0.0055], cc + ee * 0.009 + [0, 0, -0.010], 0.0022))
    lace = lc[0]
    for t in lc[1:]:
        lace = np.minimum(lace, t)
    return np.minimum(d, lace), lace, np.full(d.shape, 1.0)
