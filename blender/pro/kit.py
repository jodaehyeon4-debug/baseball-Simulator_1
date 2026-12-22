"""장비·유니폼 질감: 부품마다 픽셀의 3D 위치에서 색(물들일 자리)·거칠기·높이를 칠한다.
반환 dict: col(선형 RGB), tm(팀 주색 물들임 0..1), ta(팀 보조색), ro(거칠기), h(높이 m), nrm(원하는 물체 법선)"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy import ndimage as ndi
from scipy.spatial import cKDTree
from paint import fbm, noise3, sm, mix, hexc, srgb2lin
from sdf import seg2, poly2, bezier, capsule
import gear, leather

FONT = os.environ.get('FONTS', '/home/user/work/fonts/ttf')
S = lambda h: srgb2lin(hexc(h))


def text(s, font, size=160, pad=20, spacing=0):
    f = ImageFont.truetype(f'{FONT}/{font}.ttf', size)
    w = sum(f.getlength(c) + spacing for c in s) if spacing else f.getlength(s)
    im = Image.new('L', (int(w) + 2 * pad, int(size * 1.35) + 2 * pad), 0)
    d = ImageDraw.Draw(im)
    if spacing:
        x = pad
        for c in s:
            d.text((x, pad), c, font=f, fill=255)
            x += f.getlength(c) + spacing
    else:
        d.text((pad, pad), s, font=f, fill=255)
    b = im.getbbox()
    return np.asarray(im.crop((b[0] - 6, b[1] - 6, b[2] + 6, b[3] + 6)), np.float32) / 255


def mark(size=240):
    """가상 용품 상표: 빗금 세 개로 된 M"""
    im = Image.new('L', (size, int(size * 0.72)), 0)
    d = ImageDraw.Draw(im)
    h = im.size[1]
    for k, (x, w) in enumerate(((0.04, 0.20), (0.36, 0.20), (0.68, 0.20))):
        a = x * size
        d.polygon([(a, h - 1), (a + w * size, h - 1), (a + w * size + 0.12 * size, 1 + k * 0.0 * h), (a + 0.12 * size, 1)], fill=255)
    d.polygon([(0.20 * size, 1), (0.36 * size, 1), (0.60 * size, h * 0.62), (0.48 * size, h * 0.62)], fill=255)
    return np.asarray(im, np.float32) / 255


def stamp(u, v, img, w, ang=0.0):
    """(u,v)[m] 가운데 기준, 너비 w로 그림을 찍음 → 0..1"""
    c, s = np.cos(ang), np.sin(ang)
    x, y = u * c + v * s, -u * s + v * c
    H, W = img.shape
    k = W / w
    return ndi.map_coordinates(img, [H / 2 - y * k, W / 2 + x * k], order=1, mode='constant')


def stitch(d, along, gap=0.0042, half=0.00055, duty=0.62):
    """선에서 떨어진 거리 d, 선 방향 좌표 along → 실땀 마스크"""
    m = (1 - sm(np.abs(d), half, half * 1.9))
    ph = (along / gap) % 1.0
    return m * sm(ph, 0.0, 0.12) * (1 - sm(ph, duty, duty + 0.12))


def line(d, w):
    return np.exp(-(d / w) ** 2)


def ao_sdf(fn, P, N, hs=(0.004, 0.011, 0.024), k=(0.55, 0.45, 0.35)):
    o = np.zeros(len(P))
    for h, w in zip(hs, k):
        o += w * np.clip((h - fn(P + N * h)) / h, 0, 1)
    return np.clip(1 - o, 0.25, 1)


def surf_normal(fn, P, N, e=3e-4):
    """저해상도 면 위의 점을 실제 모양 표면으로 옮긴 뒤의 법선"""
    for _ in range(2):
        P = P - N * np.clip(fn(P), -0.005, 0.005)[:, None]
    K = np.array([[1, -1, -1], [-1, -1, 1], [-1, 1, -1], [1, 1, 1.0]])
    n = sum(k * fn(P + k * e)[:, None] for k in K)
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    bad = (n * N).sum(1) < 0.1
    n[bad] = N[bad]
    return P, n


def base(P, c, ro=0.6):
    n = len(P)
    return dict(col=np.tile(S(c), (n, 1)), tm=np.zeros(n), ta=np.zeros(n), ro=np.full(n, float(ro)), h=np.zeros(n))


# ── 글러브 ──────────────────────────────────────────────
def paint_leather(P, N, fn, full, main, dark, laceC, pipeC, kind):
    Q, n = surf_normal(fn, P, N)
    R = base(P, main, 0.50)
    d, lace, pipe = full(Q)
    x, y, z = Q.T
    f1, f2, f3 = fbm(Q, 45, 3), fbm(Q, 260, 3), noise3(Q, 1500)
    col = R['col'] * (0.80 + 0.40 * f1)[:, None] * (0.93 + 0.14 * f2)[:, None]
    # 주머니: 공이 닿아 어둡고 반들반들
    front = np.clip(n[:, 2], 0, 1)
    pk = np.exp(-(((x + 0.020) / 0.050) ** 2 + ((y - 0.110) / 0.062) ** 2)) * front
    col = mix(col, S(dark), np.clip(pk * 0.75 + 0.12 * (f1 - 0.4), 0, 0.85))
    R['ro'] += -0.10 * pk + 0.10 * (f2 - 0.5)
    # 모서리는 닳아서 밝게
    cur = np.clip(0.5 - (fn(Q - n * 0.004) + 0.004) / 0.004, 0, 1)
    col = mix(col, np.clip(S(main) * 1.7, 0, 1), np.clip((f3 - 0.35), 0, 1) * 0.10)
    # 가죽 결·주름
    h = (noise3(Q, 2600) - 0.5) * 0.00010 + (noise3(Q, 1100) - 0.5) * 0.00012
    w = np.abs(fbm(Q * [1, 0.55, 1] + 2.2, 70, 3) - 0.5)
    h -= np.exp(-(w / 0.020) ** 2) * 0.00055 * (0.35 + 0.65 * front)
    # 재봉선: 끈·파이핑 옆으로 나란히
    st = np.zeros(len(P))
    if kind == 'glove':
        q = z - leather.dish(x, y)
        for k, c in leather.STALL.items():
            for sg in (-1, 1):
                a, b, e, r = c
                C = bezier((*a, 0), (*b, 0), (*e, 0), 12)
                rr = np.interp(np.linspace(0, 1, 12), [0, 0.5, 1], r)
                C[:, 0] += sg * rr * 0.36
                dd = np.full(len(P), 9.0)
                for i in range(1, 11):
                    dd = np.minimum(dd, seg2(x, y, C[i][:2], C[i + 1][:2]))
                back = (q < -0.004) & (y > 0.095)
                st = np.maximum(st, stitch(dd, y) * back)
        # 손바닥 둘레 재봉선
        dd = np.abs(poly2(x, y, [(-0.040, 0.112), (0.068, 0.096), (0.072, 0.040), (0.056, -0.006), (0.012, -0.012), (-0.034, -0.008), (-0.054, 0.022), (-0.050, 0.060)]))
        st = np.maximum(st, stitch(dd, x + y) * (n[:, 2] > 0.3))
        h -= line(np.minimum(dd, 1), 0.0016) * 0.0004 * (n[:, 2] > 0.3)
    else:
        c = np.array([-0.014, 0.100]) if kind == 'mitt' else np.array([-0.018, 0.118])
        rx, ry = (0.104, 0.124) if kind == 'mitt' else (0.088, 0.142)
        e = np.hypot((x - c[0]) / rx, (y - c[1]) / ry)
        for e0 in (0.50, 0.66):
            dd = np.abs(e - e0) * (rx + ry) / 2
            st = np.maximum(st, stitch(dd, np.arctan2(x - c[0], y - c[1]) * e0 * (rx + ry) / 2) * (n[:, 2] > 0.2))
            h -= line(dd, 0.0020) * 0.0005 * (n[:, 2] > 0.2)
    col = mix(col, S(laceC) * 1.05, st * 0.9)
    h += st * 0.00035
    # 끈과 파이핑
    lm = 1 - sm(lace, 0.0002, 0.0008)
    pm = (1 - sm(pipe, 0.0002, 0.0008)) * (1 - lm)
    # 파인 틈은 어둡게
    col = mix(col, S(pipeC) * (0.85 + 0.3 * f2)[:, None], pm)
    col = mix(col, S(laceC) * (0.75 + 0.5 * f2)[:, None], lm)
    h += lm * (noise3(Q, 900) - 0.5) * 0.0002
    R['ro'] = np.where(lm > 0.5, 0.68, R['ro'])
    # 상표: 손바닥 도장, 손목 띠 라벨
    if kind == 'glove':
        t1 = stamp(x - 0.034, y - 0.052, text('MIRU PRO', 'barlow800i'), 0.042, 0.10) * (n[:, 2] > 0.4)
        t2 = stamp(x - 0.036, y - 0.037, text('11.5 IN  KIP LEATHER', 'barlow700', 90), 0.036, 0.10) * (n[:, 2] > 0.4)
        t3 = stamp(x - 0.034, y - 0.071, mark(), 0.022, 0.10) * (n[:, 2] > 0.4)
        k = np.maximum(np.maximum(t1, t2), t3)
        col = mix(col, S('2A1408'), k * 0.75)
        h -= k * 0.0003
    bk = (P[:, 2] < -0.016) & (n[:, 2] < -0.2)
    yc = 0.002
    if kind != 'glove':
        yc = 0.008
    lb = np.maximum(np.abs(x) - 0.029, np.abs(y - yc) - 0.0092)
    pl = (1 - sm(lb, -0.0008, 0.0004)) * bk
    col = mix(col, S('B3231B'), pl)
    ro = np.where(pl > 0.5, 0.55, R['ro'])
    tx = stamp(-(x + 0.006), y - yc, text('MIRU', 'barlow800i'), 0.027) + stamp(-(x - 0.017), y - yc, mark(), 0.014)
    col = mix(col, S('F2EEE4'), np.clip(tx, 0, 1) * pl)
    h += pl * 0.0005 + np.clip(tx, 0, 1) * pl * 0.0004
    R.update(col=np.clip(col, 0, 1), ro=np.clip(ro, 0.2, 1), h=h, nrm=n, ao=ao_sdf(fn, Q, n))
    return R


# ── 모자·헬멧 ───────────────────────────────────────────
def paint_cap(P, N, fn, H, short=False):
    Q, n = surf_normal(fn, P, N)
    R = base(P, 'FFFFFF', 0.86)
    x, y, z = Q.T
    f2 = fbm(Q, 300, 2)
    R['tm'][:] = 1.0
    col = R['col'] * (0.94 + 0.10 * f2)[:, None]
    yy = fn.fy - y
    brim = (yy > 0.0015) & (np.abs(z - fn.zb(Q)) < 0.006) | ((np.abs(z - fn.zb(Q)) < 0.0024) & (yy > -0.03) & (np.abs(x) > 0.05))
    under = brim & (n[:, 2] < -0.5) & (fn.brim2(Q) < -0.0030)
    inner = ~brim & (fn.crown(Q, 0.0068) < 0) & (z > np.where(y < fn.fy + 0.07, fn.zb(Q), fn.zf(y)) + 0.0025)
    # 여섯 쪽 솔기
    cy = H.cy + 0.004
    a = np.arctan2(x, -(y - cy))
    r = np.hypot(x, y - cy)
    h = np.zeros(len(P))
    st = np.zeros(len(P))
    cr = ~brim & ~inner & (z > np.where(y < fn.fy + 0.07, fn.zb(Q), fn.zf(y)) + 0.0035)
    for k in range(6):
        aa = np.pi / 3 * k
        dd = np.abs(np.sin(a - aa)) * r * (np.cos(a - aa) > 0) + 9 * (np.cos(a - aa) <= 0)
        h -= line(dd, 0.0009) * 0.0007 * cr
        for o in (0.0030, 0.0056):
            st = np.maximum(st, stitch(dd - o, z + r, 0.0030, 0.00045) * cr)
    # 통풍 구멍
    for k in range(6):
        aa = np.pi / 3 * (k + 0.5)
        zz = 1.8160
        rr = np.hypot((a - aa + np.pi) % (2 * np.pi) - np.pi, 0) * r
        d = np.hypot(rr, (z - zz) * 1.25)
        st = np.maximum(st, line(d - 0.0042, 0.0012) * cr)
        col = mix(col, [0.02] * 3, (1 - sm(d, 0.0018, 0.0026)) * cr)
        h -= (1 - sm(d, 0.0015, 0.0030)) * 0.0010 * cr
    # 챙 재봉 줄
    b2 = -fn.brim2(Q)
    for k in range(1, 9 if not short else 5):
        st = np.maximum(st, stitch(b2 - 0.0058 * k, x, 0.0032, 0.00045) * brim)
    h -= line(b2 - 0.0016, 0.0006) * 0.0003 * brim
    h += st * 0.00030
    # 옷감 결(능직)
    h += np.sin((x + z * 1.2) * 2 * np.pi / 0.0011) * 0.00002 * cr
    col = np.where(inner[:, None], S('4A4E57') * (0.8 + 0.3 * f2)[:, None], col)
    R['tm'] = np.where(inner, 0.0, R['tm'])
    col = np.where(under[:, None], S('2B2E33'), col)
    R['tm'] = np.where(under, 0.0, R['tm'])
    but = (z > H.top + 0.0080) & (r < 0.0095)
    R['tm'] = np.where(but, 0, R['tm'])
    R['ta'] = np.where(but, 1, R['ta'])
    if short:                                                   # 심판 모자: 검정
        R['tm'][:] = 0
        col = np.where((inner | under)[:, None], col * 0.4, S('16181C') * (0.8 + 0.4 * f2)[:, None])
        R['ta'][:] = 0
    R.update(col=col, h=h, nrm=n, ao=ao_sdf(fn, Q, n))
    return R


def scuff(Q, R, k=1.0):
    """생활 흠집"""
    a = np.abs(fbm(Q * [3, 0.6, 1.4] + 5, 90, 3) - 0.5)
    s = np.exp(-(a / 0.006) ** 2) * sm(fbm(Q + 9, 14, 2), 0.52, 0.68)
    R['ro'] = np.clip(R['ro'] + s * 0.25 * k + 0.05 * (fbm(Q, 60, 2) - 0.5), 0.12, 1)
    R['h'] -= s * 0.00012 * k
    return R


def paint_helmet(P, N, fn, H, ear):
    Q, n = surf_normal(fn, P, N)
    R = base(P, 'FFFFFF', 0.24)
    x, y, z = Q.T
    R['tm'][:] = 1
    inner = (fn.outer(Q, 0.0165) < 0) & (np.abs(fn.brim(Q)) > 0.0015) & (np.abs(fn.cflap(Q)) > 0.0015)
    R['col'] = np.where(inner[:, None], S('1A1B1D') * (0.8 + 0.4 * fbm(Q, 200, 2))[:, None], R['col'])
    R['tm'] = np.where(inner, 0.0, 1.0)
    R['ro'] = np.where(inner, 0.92, R['ro'])
    e = fn.edge(Q)
    # 테두리 고무
    rub = (np.abs(e + 0.0025) < 0.0028) & ~inner & (y > fn.fy + 0.02)
    R['col'] = np.where(rub[:, None], S('0E0F10'), R['col'])
    R['tm'] = np.where(rub, 0, R['tm'])
    R['ro'] = np.where(rub, 0.6, R['ro'])
    # 챙은 보조색으로, C플랩 나사
    br = np.abs(fn.brim(Q)) < 0.0012
    R['ta'] = np.where(br & ~inner, 1.0, 0.0)
    R['tm'] = np.where(br, 0, R['tm'])
    for yy, zz in ((-0.094, 1.672), (-0.094, 1.690)):
        d = np.hypot(y - yy, z - zz)
        m = (d < 0.0042) & (x > 0.05) & (n[:, 0] > 0.3)
        R['col'] = np.where(m[:, None], S('9A9DA0'), R['col'])
        R['tm'] = np.where(m, 0, R['tm'])
        R['h'] += np.where(m, 0.0008 - 0.0006 * (np.abs(z - zz) < 0.0006), 0)
    t = stamp(-(y - H.cy - 0.055) * np.sign(x), z - 1.738, text('MIRU', 'barlow800i'), 0.030) * ~inner * (np.abs(n[:, 0]) > 0.5)
    R['col'] = mix(R['col'], S('F4F4F2'), t)
    R['tm'] *= 1 - t
    scuff(Q, R, 0.8)
    R.update(nrm=n, ao=ao_sdf(fn, Q, n))
    return R


def paint_tube(P, N, c='23262A', ro=0.38):
    R = base(P, c, ro)
    R['ro'] += 0.10 * (fbm(P, 200, 2) - 0.5)
    R.update(nrm=N, ao=np.ones(len(P)))
    return R


def paint_chelmet(P, N, fn, H):
    Q, n = surf_normal(fn, P, N)
    R = base(P, 'FFFFFF', 0.26)
    x, y, z = Q.T
    inner = fn.outer(Q, 0.0180) < 0
    R['tm'] = np.where(inner, 0, 1.0)
    R['col'] = np.where(inner[:, None], S('17181A'), R['col'])
    R['ro'] = np.where(inner, 0.92, R['ro'])
    yy = (y - H.cy) / H.ry
    st = (np.abs(x) < 0.0165 + 0.010 * yy) & (z > 1.785) & ~inner        # 가운데 띠
    R['ta'] = np.where(st, 1.0, 0)
    R['tm'] = np.where(st, 0, R['tm'])
    rim = (np.abs(fn.open(Q)) < 0.0062) & (y < H.cy - 0.03)
    lo = np.abs(fn.low(Q) + 0.003) < 0.0040
    k = (rim | lo) & ~st
    R['col'] = np.where(k[:, None], S('101113'), R['col'])
    R['tm'] = np.where(k, 0, R['tm'])
    R['ro'] = np.where(k, 0.62, R['ro'])
    scuff(Q, R, 1.3)
    R.update(nrm=n, ao=ao_sdf(fn, Q, n))
    return R


def paint_umask(P, N, fn):
    Q, n = surf_normal(fn, P, N)
    pad = fn.pads(Q) < 0.0008
    R = base(P, '1B1C1F', 0.80)
    f1, f2 = fbm(Q, 60, 3), noise3(Q, 1500)
    R['col'] = np.where(pad[:, None], S('8A4E24') * (0.72 + 0.5 * f1)[:, None], R['col'])
    R['ro'] = np.where(pad, 0.55, R['ro'])
    R['h'] += np.where(pad, (f2 - 0.5) * 0.00018 - np.exp(-(np.abs(fbm(Q, 80, 2) - 0.5) / 0.02) ** 2) * 0.0004, np.sin(Q[:, 2] * 2 * np.pi / 0.0022) * 0.00010)
    R.update(nrm=n, ao=ao_sdf(fn, Q, n))
    return R


def paint_chest(P, N, fn):
    Q, n = surf_normal(fn, P, N, 6e-4)
    x, y, z = np.abs(Q[:, 0]), Q[:, 1], Q[:, 2]
    R = base(P, 'FFFFFF', 0.62)
    d2 = poly2(x, z, fn.half) - 0.004
    g = np.full(len(P), 9.0)
    al = np.zeros(len(P))
    for a, b in fn.G:
        d = seg2(x, z, a, b)
        al = np.where(d < g, x + z, al)
        g = np.minimum(g, d)
    on = (d2 < 0.0005) & (y < 0)
    R['tm'] = np.where(on, 1.0, 0)
    bd = on & (d2 > -0.0085)
    mid = on & (x < 0.058) & (z > 1.112) & (z < 1.352) & ~bd
    R['ta'] = np.where(bd, 1.0, 0)
    R['tm'] = np.where(bd, 0, R['tm'])
    R['col'] = np.where(~on[:, None], S('15161A'), R['col'])
    R['ro'] = np.where(~on, 0.85, R['ro'])
    R['h'] += np.where(on, np.sin(x * 2 * np.pi / 0.0032) * np.sin(z * 2 * np.pi / 0.0032) * 0.00012, np.sin((x + z) * 2 * np.pi / 0.0024) * 0.0001)
    st = stitch(np.minimum(np.abs(d2 + 0.0100), np.abs(g - 0.0052)), al) * on
    R['col'] = mix(R['col'], S('EDEBE4'), st)
    R['tm'] *= 1 - st
    t = stamp(Q[:, 0], z - 1.412, text('MIRU', 'barlow800i'), 0.050) * on
    R['col'] = mix(R['col'], S('F4F4F2'), t)
    R['tm'] *= 1 - t
    R['h'] += t * 0.0004
    R.update(nrm=n, ao=ao_sdf(fn, Q, n, (0.006, 0.016, 0.032)))
    return R


def paint_plate(P, N, fn, S0, logo, straps='15161A'):
    """단단한 플라스틱 보호대(다리·팔꿈치·정강이)"""
    Q, n = surf_normal(fn, P, N, 5e-4)
    R = base(P, 'FFFFFF', 0.34)
    s = S0(Q)
    strap = s < 0.0078
    R['tm'] = np.where(strap, 0, 1.0)
    f2 = fbm(Q, 220, 2)
    R['col'] = np.where(strap[:, None], S(straps) * (0.8 + 0.4 * f2)[:, None], R['col'])
    R['ro'] = np.where(strap, 0.88, R['ro'])
    if hasattr(fn, 'loc'):
        t, a, r = fn.loc(Q)
        rid = (np.abs(a) < 0.17) & ~strap & (t > 0.05)
        R['ta'] = np.where(rid, 1.0, 0)
        R['tm'] = np.where(rid, 0, R['tm'])
        k = stamp((a - 0.42) * 0.055, -(t - 0.245), text('MIRU', 'barlow800i'), 0.060, np.pi / 2) * ~strap
    else:
        d_arm, out, sd, el = fn.fr
        q = Q - el
        t = q @ d_arm
        a = np.arctan2(q @ sd, q @ out)
        k = stamp(-t, a * 0.045, text('MIRU', 'barlow800i'), 0.050) * ~strap
        ed = (np.abs(t) > 0.052) & ~strap
        R['ta'] = np.where(ed, 1.0, 0)
        R['tm'] = np.where(ed, 0, R['tm'])
    R['col'] = mix(R['col'], S('F4F4F2'), k)
    R['tm'] *= 1 - k
    R['ta'] *= 1 - k
    scuff(Q, R, 1.4)
    R.update(nrm=n, ao=ao_sdf(fn, Q, n))
    return R


def paint_shoe(P, N, fn):
    Q, n = surf_normal(fn, P, N)
    x, y, z = Q.T
    R = base(P, 'F1F0EC', 0.42)
    up = fn.upper(Q)
    lace = fn.laces(Q, up)
    zt = np.interp(y, [-0.222, -0.19, -0.12, 0.0, 0.07], [0.018, 0.0075, 0.0045, 0.0080, 0.0130])
    sole = z < zt + 0.0006
    stud = z < -0.0112
    f1, f2 = fbm(Q, 60, 2), fbm(Q, 500, 2)
    col = R['col'] * (0.93 + 0.12 * f1)[:, None]
    # 옆 빗금 무늬(상표) — 바깥쪽·안쪽 모두
    c = (np.interp(y, fn.Y[::-1], ((fn.XI + fn.XO) / 2)[::-1]))
    side = np.abs(n[:, 0]) > 0.45
    for k in range(3):
        d = np.abs((y + 0.062 + k * 0.019) + (z - 0.040) * 0.55) - 0.0052
        m = (1 - sm(d, -0.0004, 0.0006)) * side * (z > zt + 0.004) * (z < 0.074 - k * 0.012)
        R['tm'] = np.maximum(R['tm'], m)
    heel = (y > 0.036) & ~sole
    R['tm'] = np.where(heel, 1.0, R['tm'])
    toe = (y < -0.176) & (z < 0.036) & ~sole
    col = np.where(toe[:, None], S('17181A'), col)
    st = stitch(np.abs(y - 0.0345), z, 0.0034) + stitch(np.abs(y + 0.1735 - 0.08 * (z - 0.03)), x, 0.0034)
    st = np.clip(st, 0, 1) * ~sole
    col = mix(col, S('B9B7B0'), st)
    R['h'] += (f2 - 0.5) * 0.00012 - line(np.abs(y - 0.036), 0.0010) * 0.0004 * ~sole + st * 0.0003
    # 앞등 통기 그물
    mesh = (np.abs(x - c) < 0.021) & (y < -0.128) & (y > -0.172) & (z > 0.025)
    dots = np.sin(x * 2 * np.pi / 0.0038) * np.sin(y * 2 * np.pi / 0.0038) > 0.35
    col = np.where((mesh & dots)[:, None], col * 0.35, col)
    R['h'] -= (mesh & dots) * 0.0004
    # 끈·혀·안쪽
    lm = 1 - sm(lace, 0.0002, 0.0009)
    col = mix(col, S('F6F5F0') * (0.8 + 0.3 * f2)[:, None], lm)
    R['h'] += lm * np.sin((x + y) * 2 * np.pi / 0.0016) * 0.00012
    ank = np.sqrt(((x - 0.202) / 0.0355) ** 2 + ((y - 0.006) / 0.050) ** 2 + ((z - 0.112) / 0.050) ** 2) < 1.03
    col = np.where((ank & (lm < 0.5))[:, None], S('1B1C1F'), col)
    R['tm'] = np.where(ank | (lm > 0.5), 0, R['tm'])
    col = np.where(sole[:, None], S('F3F2EE') * 0.9, col)
    bot = sole & (n[:, 2] < -0.3)
    col = np.where((bot | (z < -0.004))[:, None], S('191A1D'), col)
    col = np.where(stud[:, None], S('8C8F94'), col)
    R['tm'] = np.where(sole, 0, R['tm'])
    R['ro'] = np.where(stud, 0.30, np.where(sole, 0.62, np.where(lm > 0.5, 0.85, R['ro'])))
    # 흙먼지(아래쪽)
    dirt = np.clip(1 - (z + 0.012) / 0.040, 0, 1) * sm(fbm(Q, 40, 3), 0.35, 0.65)
    col = mix(col, S('9A6B45'), dirt * 0.55)
    R['tm'] *= 1 - dirt * 0.4
    R['ro'] = np.clip(R['ro'] + dirt * 0.3, 0, 1)
    R.update(col=col, nrm=n, ao=ao_sdf(fn, Q, n))
    return R


def paint_bat(P, N):
    """단풍나무 방망이: Y = 노브→배럴. 손잡이는 나무색, 배럴은 짙은 색"""
    y = P[:, 1]
    a = np.arctan2(P[:, 2], P[:, 0])
    q = np.stack([P[:, 0], y * 0.06, P[:, 2]], 1)
    g = np.sin((P[:, 0] * 1.0 + 0.006 * fbm(q * 1.0, 60, 3)) * 2 * np.pi / 0.0052) * 0.5 + 0.5
    g2 = noise3(q, 900)
    col = mix(np.tile(S('C98F52'), (len(P), 1)), S('8E5A2C'), np.clip(g * 0.55 + (g2 - 0.5) * 0.5, 0, 1))
    k = sm(y, 0.435, 0.438)                                       # 투톤 경계
    dark = S('17110D') * (0.8 + 0.6 * g[:, None] * 0.5)
    col = mix(col, dark, k)
    ring = np.exp(-((y - 0.4365) / 0.0016) ** 2)
    col = mix(col, S('D9B45A'), ring)
    # 상표와 손잡이 끈적이(파인타르)
    R0 = np.interp(y, *gear.bat_profile())
    s = a * R0
    t1 = stamp(-(y - 0.60), s, text('MIRU', 'barlow800i'), 0.088)
    t2 = stamp(-(y - 0.60), s + 0.0145, text('PRO MAPLE  M271', 'barlow700', 100), 0.080)
    t3 = stamp(-(y - 0.60), s - 0.0175, mark(), 0.026)
    k2 = np.clip(t1 + t2 + t3, 0, 1)
    col = mix(col, S('E3C884'), k2 * 0.95)
    tar = sm(y, 0.13, 0.17) * (1 - sm(y, 0.34, 0.40)) * sm(fbm(P, 34, 3), 0.36, 0.60)
    col = mix(col, S('2A170B'), tar * 0.72)
    # 공 맞은 자국
    hit = sm(y, 0.62, 0.68) * (1 - sm(y, 0.80, 0.83)) * np.clip(np.exp(-((a - 1.7) / 0.9) ** 2), 0, 1) * sm(fbm(P, 70, 2), 0.50, 0.62)
    col = mix(col, S('6E655A'), hit * 0.35)
    ro = 0.26 + 0.42 * tar + 0.12 * (g2 - 0.5) + hit * 0.2
    return dict(col=col, tm=np.zeros(len(P)), ta=np.zeros(len(P)), ro=ro, h=-g * 0.00006 * (1 - k) + (g2 - 0.5) * 0.00003, nrm=N, ao=np.ones(len(P)))


# ── 유니폼 ──────────────────────────────────────────────
def hi_normals(P, N, hv, hn):
    T = cKDTree(hv)
    d, i = T.query(P, k=5)
    w = 1 / (d + 0.0008) ** 2 * np.clip((hn[i] * N[:, None]).sum(-1), 0.02, 1)
    w /= w.sum(1, keepdims=True)
    n = (hn[i] * w[..., None]).sum(1)
    return n / np.linalg.norm(n, axis=1, keepdims=True)


def micro(P, amp=0.00035):
    """천 잔주름"""
    a = fbm(P * [1, 1, 0.55] + 1.7, 38, 3)
    return (a - 0.5) * amp * 4 + (fbm(P + 4.1, 120, 2) - 0.5) * amp


def paint_jersey(P, N, lab, D, neck, hems):
    x, y, z = P.T
    R = base(P, 'F4F4F1', 0.86)
    f = fbm(P, 60, 3)
    col = R['col'] * (0.955 + 0.07 * f)[:, None]
    h = micro(P)
    st = np.zeros(len(P))
    front = lab == 0
    dn = neck                                                      # 목둘레 선까지 거리
    # 목 테이프(주색 + 가는 보조색 줄)
    band = 1 - sm(dn, 0.0145, 0.0152)
    thin = (1 - sm(np.abs(dn - 0.0195), 0.0014, 0.0020))
    # 앞단(단추 여밈)과 양옆 줄
    pf = front & (dn > 0.004)
    dl = np.abs(np.abs(x) - 0.0300)
    pip = (1 - sm(dl, 0.0044, 0.0051)) * front * (dn > 0.0145)
    thin2 = (1 - sm(np.abs(np.abs(x) - 0.0385), 0.0012, 0.0018)) * front * (dn > 0.0195)
    R['tm'] = np.clip(band + pip, 0, 1)
    R['ta'] = np.clip(thin * (1 - pip) * ~(front & (np.abs(x) < 0.030)) + thin2, 0, 1) * (1 - R['tm'])
    h += band * 0.0006 + pip * 0.0005 - line(dn - 0.0150, 0.0008) * 0.0004
    # 겹침 선(가운데 앞단 가장자리)
    ed = x + 0.0190
    h += np.where(pf, -0.0010 * sm(-ed, -0.0002, 0.0008), 0)
    st = np.maximum(st, stitch(ed - 0.0030, z) * pf)
    st = np.maximum(st, stitch(x - 0.0190, z) * pf)
    # 단추
    bt = np.zeros(len(P))
    for zz in (1.4300, 1.3480, 1.2660, 1.1840, 1.1020):
        d = np.hypot(x, z - zz)
        b = (1 - sm(d, 0.0052, 0.0058)) * front
        bt = np.maximum(bt, b)
        h += b * (0.0013 - 0.0006 * (1 - sm(np.abs(d - 0.0040), 0.0004, 0.0009)))
        for ox, oz in ((0.0013, 0.0013), (-0.0013, 0.0013), (0.0013, -0.0013), (-0.0013, -0.0013)):
            e = 1 - sm(np.hypot(x - ox, z - zz - oz), 0.0005, 0.0009)
            h -= e * 0.0010 * front
            col = mix(col, [0.15] * 3, e * b)
        # 단추 둘레로 모이는 주름
        an = np.arctan2(z - zz, x)
        h += np.sin(an * 5) * np.exp(-((d - 0.012) / 0.008) ** 2) * 0.00025 * front
    col = mix(col, S('E9E7DF'), bt)
    R['ro'] = np.where(bt > 0.5, 0.25, R['ro'])
    # 솔기: 어깨·옆선(y=0.012), 진동선
    b = D['bones']
    sl = lab >= 2
    seam = np.where(~sl, np.abs(y - 0.012), 9.0)
    ar = np.full(len(P), 9.0)
    for k, s in ((2, 'l'), (3, 'r')):
        sh, el = b[f'uparm_{s}']['head'], b[f'fore_{s}']['head']
        sg = 1 if s == 'l' else -1
        d = (el - sh) / np.linalg.norm(el - sh)
        pn = d + np.array([sg * 0.55, 0, 0])
        pn /= np.linalg.norm(pn)
        t = (P - (sh + d * 0.012)) @ pn
        ar = np.where(x * sg > 0.10, np.abs(t), ar)
    for dd in (seam, ar):
        h -= line(dd, 0.0011) * 0.0009
        h += np.exp(-(dd / 0.009) ** 2) * (noise3(P, 230) - 0.5) * 0.0011   # 재봉 오그라듦
        for o in (0.0026, 0.0062):
            st = np.maximum(st, stitch(dd - o, x + y + z, 0.0032, 0.0005))
        col = col * (1 - 0.16 * line(dd, 0.0012))[:, None]
    # 소매 끝 줄무늬
    ds = hems
    for a, c, k in ((0.0050, 0.0095, 'tm'), (0.0125, 0.0165, 'ta'), (0.0195, 0.0240, 'tm')):
        m = sm(ds, a - 0.0004, a + 0.0004) * (1 - sm(ds, c - 0.0004, c + 0.0004)) * sl
        R[k] = np.maximum(R[k], m)
    h -= line(ds - 0.0265, 0.0009) * 0.0004 * sl
    st = np.maximum(st, stitch(ds - 0.0280, x + y, 0.0032, 0.0005) * sl)
    col = mix(col, S('DAD8D0'), st * 0.55)
    h += st * 0.00025
    R.update(col=np.clip(col, 0, 1), h=h)
    return R


def paint_pants(P, N, lab, D, hems):
    x, y, z = P.T
    R = base(P, 'F4F4F1', 0.88)
    f = fbm(P, 50, 3)
    col = R['col'] * (0.95 + 0.08 * f)[:, None]
    h = micro(P, 0.00040)
    b = D['bones']
    st = np.zeros(len(P))
    hz = b['thigh_l']['head'][2]
    out = np.full(len(P), 9.0)
    inn = np.full(len(P), 9.0)
    for k, s in ((0, 'l'), (1, 'r')):
        sg = 1 if s == 'l' else -1
        hp, kn, an = (b[f'{n}_{s}']['head'] for n in ('thigh', 'shin', 'foot'))
        ax = np.interp(z, [an[2], kn[2], hp[2], hp[2] + 0.08], [an[0], kn[0], hp[0], hp[0] * 0.4])
        ay = np.interp(z, [an[2], kn[2], hp[2], hp[2] + 0.08], [an[1] + 0.004, kn[1] + 0.012, hp[1] + 0.004, hp[1]])
        m = lab == k
        th = np.arctan2(y - ay, (x - ax) * sg)
        r = np.hypot(x - ax, y - ay)
        out = np.where(m, np.abs(th) * r + 9 * (np.abs(th) > 1.3), out)
        inn = np.where(m & (z < hz - 0.03), (np.pi - np.abs(th)) * r, inn)
    # 옆줄(주색 굵게, 보조색 가늘게)
    s1 = 1 - sm(out, 0.0062, 0.0070)
    s2 = 1 - sm(np.abs(out - 0.0095), 0.0011, 0.0017)
    R['tm'] = s1
    R['ta'] = s2 * (1 - s1)
    h += s1 * 0.0004
    for dd in (np.abs(out - 0.0125), inn):
        h -= line(dd, 0.0010) * 0.0006
        h += np.exp(-(dd / 0.008) ** 2) * (noise3(P, 210) - 0.5) * 0.0008
        st = np.maximum(st, stitch(dd - 0.0030, z, 0.0034, 0.0005))
    # 가운데 솔기(앞뒤)와 앞트임
    cs = np.where(z > hz - 0.05, np.abs(x), 9.0)
    h -= line(cs, 0.0011) * 0.0008
    fl = np.where((y < 0) & (z > hz - 0.02), np.hypot(np.maximum(0, (hz + 0.005) - z), np.abs(x - 0.028 - np.minimum(0, z - hz - 0.005) * 0.6)), 9.0)
    st = np.maximum(st, stitch(fl, z, 0.0034, 0.0005))
    st = np.maximum(st, stitch(cs - 0.0032, z, 0.0034, 0.0005) * (y > 0))
    # 뒷주머니
    for sg in (-1, 1):
        u, w = x * sg - 0.080, z - 0.905
        bk = y > 0.02
        d = np.maximum(np.abs(u) - 0.060, np.abs(w) - 0.0055)
        m = (1 - sm(np.abs(d), 0.0004, 0.0012)) * bk
        h -= m * 0.0007
        h -= (1 - sm(np.abs(w), 0.0004, 0.0010)) * (np.abs(u) < 0.060) * bk * 0.0010
        col = col * (1 - 0.35 * (1 - sm(np.abs(w), 0.0003, 0.0012)) * (np.abs(u) < 0.060) * bk)[:, None]
        st = np.maximum(st, stitch(d - 0.0030, u + w, 0.0032, 0.0005) * bk)
        pk = np.maximum(np.abs(u) - 0.066, np.abs(w + 0.068) - 0.070)
        h -= line(pk, 0.0016) * 0.0003 * bk
        if sg == 1:
            dd = np.hypot(u, w + 0.0155)
            b2 = (1 - sm(dd, 0.0050, 0.0056)) * bk
            col = mix(col, S('DEDCD4'), b2)
            h += b2 * 0.0010
    # 밑단
    h -= line(hems - 0.0180, 0.0010) * 0.0006
    st = np.maximum(st, stitch(hems - 0.0170, x + y, 0.0034, 0.0005))
    # 무릎·밑단 흙 자국은 아주 옅게
    dirt = np.clip(1 - hems / 0.05, 0, 1) * sm(fbm(P, 30, 3), 0.45, 0.7)
    col = mix(col, S('A9774C'), dirt * 0.30)
    col = mix(col, S('D5D3CB'), st * 0.5)
    h += st * 0.00025
    R.update(col=np.clip(col, 0, 1), h=h)
    return R


def paint_belt(P, N, lab, D):
    n = len(P)
    R = base(P, '15161A', 0.42)
    x, y, z = P.T
    zc = D['bones']['pelvis']['head'][2] + 0.0600 - 0.0197
    f2 = noise3(P, 1400)
    a = np.arctan2(x, -y)
    R['h'] = (f2 - 0.5) * 0.00016
    st = stitch(np.abs(np.abs(z - zc) - 0.0165), a * 0.15, 0.0036, 0.0006) * (lab == 0)
    R['col'] = mix(R['col'], S('4A4C52'), st)
    for k in range(5):                                             # 벨트 구멍
        d = np.hypot((a + 0.30 + k * 0.10) * 0.13, z - zc)
        e = (1 - sm(d, 0.0016, 0.0024)) * (lab == 0)
        R['h'] -= e * 0.0012
        R['col'] = mix(R['col'], [0.002] * 3, e)
    bk = lab == 1
    R['col'] = np.where(bk[:, None], S('C9CBCF'), R['col'])
    R['ro'] = np.where(bk, 0.22, R['ro'])
    ins = np.maximum(np.abs(x) - 0.0165, np.abs(z - zc) - 0.0125)
    R['h'] += np.where(bk, -0.0022 * (1 - sm(ins, -0.0010, 0.0010)), 0)
    R['col'] = np.where((bk & (ins < -0.0005))[:, None], S('17181C'), R['col'])
    pin = bk & (np.abs(z - zc) < 0.0022) & (x > -0.020)
    R['col'] = np.where(pin[:, None], S('B9BBC0'), R['col'])
    R['h'] += np.where(pin, 0.0020, 0)
    lp = lab == 2
    R['col'] = np.where(lp[:, None], S('F1F1EE'), R['col'])
    R['ro'] = np.where(lp, 0.88, R['ro'])
    R['nrm'] = N
    R['ao'] = np.ones(n)
    return R


def paint_socks(P, N):
    R = base(P, 'FFFFFF', 0.92)
    a = np.arctan2(P[:, 1], np.abs(P[:, 0]) - 0.18)
    R['tm'][:] = 1
    R['h'] = np.sin(a * 46) * 0.00030
    R['col'] = R['col'] * (0.88 + 0.12 * np.sin(a * 46))[:, None]
    R['nrm'] = N
    R['ao'] = np.ones(len(P))
    return R
