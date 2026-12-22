"""하늘 파노라마(낮·노을·밤): 하늘빛 기울기 + 구름 평면의 잡음 구름 + 먼 산줄기.

    python3 sky.py 나갈폴더 [가로 2048]

가로 = 방위(0..360도, 경기장 좌표의 atan2(y, x)), 세로 = 높이각 −6..90도(위쪽일수록 성기게: 제곱근 배치).
"""
import sys
import numpy as np
from PIL import Image


def hash2(ix, iy, s):
    n = (ix * 374761393 + iy * 668265263 + s * 1442695041) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFFFF) / 0xFFFFFF


def noise(x, y, s=0, wrapx=None):
    ix, iy = np.floor(x).astype(np.int64), np.floor(y).astype(np.int64)
    fx, fy = x - ix, y - iy
    fx, fy = fx * fx * fx * (fx * (fx * 6 - 15) + 10), fy * fy * fy * (fy * (fy * 6 - 15) + 10)
    w = (lambda i: i % wrapx) if wrapx else (lambda i: i)
    a, b = hash2(w(ix), iy, s), hash2(w(ix + 1), iy, s)
    c, d = hash2(w(ix), iy + 1, s), hash2(w(ix + 1), iy + 1, s)
    return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy


def fbm(x, y, o=5, s=0, g=0.5, wrapx=None):
    v = np.zeros(np.broadcast(x, y).shape)
    a, t = 1.0, 0.0
    for k in range(o):
        v += a * noise(x * 2 ** k, y * 2 ** k, s + k * 17, wrapx * 2 ** k if wrapx else None)
        t += a
        a *= g
    return v / t


sm = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
mix = lambda a, b, t: a + (b - a) * t
C = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]) ** 2.2

PRE = {
    # sun: (방위 도, 높이 도). 색은 선형으로 바꿔 씀
    'day': dict(sun=(222, 48), zen='2F6DB8', mid='6FA6DC', hor='C9DDEC', glow='FFF3DC', gk=0.45, cl='FFFFFF', cd='A9B8C9', cov=0.555, sharp=0.15, hill=('5E7F92', '4B6E6A', '3E5E45'), haze='BCD3E4', stars=0, exp=1.0),
    'dusk': dict(sun=(258, 11), zen='32527F', mid='7E93B4', hor='F2C08A', glow='FFB45E', gk=1.25, cl='FFD2A0', cd='6E6A86', cov=0.56, sharp=0.18, hill=('8C7F8E', '5F5A66', '38403A'), haze='E8B689', stars=0, exp=0.92),
    'night': dict(sun=(140, 40), zen='04070F', mid='0A1222', hor='1E2A3E', glow='2A3850', gk=0.25, cl='2B3548', cd='0B1220', cov=0.54, sharp=0.2, hill=('121B28', '0D141D', '080D12'), haze='1C2738', stars=1, exp=1.0),
}


def sky(k, W=2048, H=640):
    p = PRE[k]
    az = (np.arange(W) + 0.5) / W * 2 * np.pi
    t = 1 - (np.arange(H) + 0.5) / H                          # 0 아래 → 1 위
    el = np.radians(-6 + 96 * t ** 1.55)
    A, E = np.meshgrid(az, el)
    d = np.stack([np.cos(E) * np.cos(A), np.cos(E) * np.sin(A), np.sin(E)], -1)
    s = np.array([np.cos(np.radians(p['sun'][1])) * np.cos(np.radians(p['sun'][0])), np.cos(np.radians(p['sun'][1])) * np.sin(np.radians(p['sun'][0])), np.sin(np.radians(p['sun'][1]))])
    mu = np.clip(d @ s, -1, 1)
    z = np.clip(d[..., 2], 0, 1)
    col = mix(C(p['hor']), C(p['mid']), sm(z, 0.0, 0.26)[..., None])
    col = mix(col, C(p['zen']), sm(z, 0.16, 0.95)[..., None])
    g = p['gk'] * (0.55 * np.exp(-(1 - mu) * 9) + 0.35 * np.exp(-(1 - mu) * 60) + 0.25 * np.exp(-(1 - mu) * 2.4) * np.exp(-z * 4))
    col = col + C(p['glow']) * g[..., None]
    if p['stars']:
        rng = np.random.default_rng(3)
        st = np.zeros((H, W))
        yy, xx = rng.integers(0, int(H * .72), 900), rng.integers(0, W, 900)
        st[yy, xx] = rng.random(900) ** 5 * 0.55
        col += st[..., None] * np.array([.9, .95, 1.0])
    # 구름: 두 겹(뭉게구름 + 높은 새털구름)
    zz = np.maximum(d[..., 2], 0.012)
    px, py = d[..., 0] / (zz + 0.06), d[..., 1] / (zz + 0.06)
    wx = fbm(px * 0.55 + 7, py * 0.55, 3, 5)
    wy = fbm(px * 0.55, py * 0.55 + 9, 3, 11)
    X, Y = px * 0.95 + (wx - .5) * 0.7 + 3.1, py * 0.95 + (wy - .5) * 0.7 + 1.7

    def dens(x, y):
        b = fbm(x, y, 4, 21, 0.5)
        return sm(b * 0.80 + fbm(x * 5.3, y * 5.3, 4, 63, 0.58) * 0.26, p['cov'], p['cov'] + p['sharp'])
    D = dens(X, Y)
    sxy = s[:2] / max(s[2], 0.25)
    lit = np.zeros_like(D)
    for i, st in enumerate((0.10, 0.24, 0.45)):
        lit += dens(X + sxy[0] * st * .6, Y + sxy[1] * st * .6) * (0.5, 0.32, 0.22)[i]
    shade = np.exp(-lit * 1.9) * (0.75 + 0.6 * np.exp(-(1 - mu) * 6))
    cc = mix(C(p['cd']), C(p['cl']), np.clip(shade, 0, 1)[..., None])
    cc = cc + C(p['glow']) * (np.exp(-(1 - mu) * 14) * (1 - D) * 0.6)[..., None]
    fade = sm(z, 0.02, 0.20)
    a = D * (0.25 + 0.75 * fade) * (0.90 if k != 'night' else 0.7)
    hz = C(p['haze'])
    cc = mix(hz, cc, (0.35 + 0.65 * sm(z, 0.03, 0.30))[..., None])
    col = mix(col, cc, a[..., None])
    ci = sm(fbm(px * 0.25 + (wx - .5) * 2, py * 1.6 + (wy - .5), 5, 77, 0.55), 0.55, 0.95) * 0.35 * sm(z, 0.10, 0.4) * (1 - D)
    col = mix(col, C(p['cl']), ci[..., None])
    # 산줄기 세 겹(가까울수록 짙고 낮음)
    for i, (h, base, amp, fr, seed) in enumerate(((p['hill'][0], 3.6, 3.4, 5, 3), (p['hill'][1], 2.0, 2.6, 9, 31), (p['hill'][2], 0.7, 1.1, 22, 57))):
        u = az / (2 * np.pi) * fr
        ridge = base + amp * (fbm(u, u * 0 + 2.5, 6, seed, 0.5, wrapx=fr) - 0.35) * 1.5
        if i == 2:
            ridge = ridge + 0.55 * np.abs(fbm(u * 24, u * 0 + 1, 3, 9, .6, wrapx=fr * 24) - .5) * 2
        e = np.degrees(el)[:, None]
        m = sm(ridge[None] - e, 0.0, 0.10 if i < 2 else 0.16)
        tex = 0.86 + 0.28 * fbm(np.broadcast_to(u[None] * 40, m.shape), np.broadcast_to(e * 3.2, m.shape), 4, 88, 0.6, wrapx=fr * 40)
        hzk = np.clip((ridge[None] - e) / 4.0, 0, 1) * (0.45, 0.32, 0.12)[i]
        c = mix(C(h) * tex[..., None], hz, hzk[..., None])
        col = mix(col, c, m[..., None])
    col = np.clip(col * p['exp'], 0, None)
    out = np.clip(col, 0, 1) ** (1 / 2.2)
    rng = np.random.default_rng(1)
    out += (rng.random(out.shape[:2])[..., None] - 0.5) / 255 * 1.6             # 띠 없애기
    return (np.clip(out, 0, 1) * 255 + .5).astype(np.uint8)


if __name__ == '__main__':
    o = sys.argv[1]
    W = int(sys.argv[2]) if len(sys.argv) > 2 else 2048
    from concurrent.futures import ProcessPoolExecutor
    with ProcessPoolExecutor(3) as ex:
        for k, im in zip(PRE, ex.map(sky, PRE, [W] * 3, [W * 5 // 16] * 3)):
            I = Image.fromarray(im)
            I.save(f'{o}/sky_{k}.webp', quality=88, method=4)
            I.save(f'{o}/sky_{k}.png')
