"""땅과 좌석 그림: 잔디(잎을 하나하나 뿌림), 흙(모래알·자갈·갈퀴 자국), 노멀, 관중석 띠, 담까지 거리.

    python3 turf.py 나갈폴더
"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

sys.path.insert(0, __file__.rsplit('/', 1)[0])
rng = np.random.default_rng(11)
S = lambda h: (np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])) ** 2.2
sm = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


def per(n, beta, seed):
    """둘레가 이어지는 잡음(주파수 기울기 beta)"""
    r = np.random.default_rng(seed)
    f = np.fft.fftfreq(n)
    k = np.hypot(*np.meshgrid(f, f))
    k[0, 0] = 1
    a = np.fft.ifft2(np.fft.fft2(r.standard_normal((n, n))) / k ** beta).real
    a -= a.mean()
    return a / a.std()


def grass(n=1024, blades=52000):
    """위에서 본 짧은 잔디(한 변 1.5 m): 방향이 조금씩 다른 잎을 어두운 것부터 밝은 것까지 겹쳐 뿌림"""
    from PIL import ImageDraw
    k = 2
    N = n * k
    H = Image.new('F', (N, N), 0)
    I = Image.new('RGB', (N, N), (20, 34, 12))
    di, dh = ImageDraw.Draw(I), ImageDraw.Draw(H)
    flow = per(64, 1.6, 5)
    order = np.sort(rng.random(blades))
    pal = np.array([[38, 66, 20], [58, 92, 28], [78, 118, 36], [98, 138, 46], [128, 158, 64], [150, 160, 84]])
    for z in order:
        x, y = rng.random(2) * N
        a = rng.normal(0.6, 0.9) + flow[int(y / N * 64) % 64, int(x / N * 64) % 64] * 0.9
        L = rng.uniform(18, 44) * k
        w = rng.uniform(1.4, 2.6) * k
        t = z * 4.0 + rng.normal(0, 0.55) + (0.9 if rng.random() < 0.03 else 0)
        i = int(np.clip(t, 0, 4.999))
        c = pal[i] + (pal[min(i + 1, 5)] - pal[i]) * (np.clip(t, 0, 4.999) - i)
        c = c * rng.uniform(0.86, 1.12)
        dx, dy = np.cos(a), np.sin(a)
        bx = rng.normal(0, 0.35)
        P = [(x, y), (x + dx * L * .5 - dy * bx * L * .2, y + dy * L * .5 + dx * bx * L * .2), (x + dx * L, y + dy * L)]
        for ox in (-N, 0, N):
            for oy in (-N, 0, N):
                Q = [(p[0] + ox, p[1] + oy) for p in P]
                if max(q[0] for q in Q) < -4 or min(q[0] for q in Q) > N + 4 or max(q[1] for q in Q) < -4 or min(q[1] for q in Q) > N + 4:
                    continue
                poly = [(Q[0][0] - dy * w * .5, Q[0][1] + dx * w * .5), (Q[1][0] - dy * w * .5, Q[1][1] + dx * w * .5), Q[2], (Q[1][0] + dy * w * .5, Q[1][1] - dx * w * .5), (Q[0][0] + dy * w * .5, Q[0][1] - dx * w * .5)]
                di.polygon(poly, fill=tuple(int(v) for v in np.clip(c, 0, 255)))
                dh.polygon(poly, fill=float(z))
                di.line([Q[0], Q[1], Q[2]], fill=tuple(int(v) for v in np.clip(c * 1.16, 0, 255)), width=1)
    I = np.asarray(I.resize((n, n), Image.BOX), float) / 255
    H = np.asarray(H.resize((n, n), Image.BOX), float)
    I = I * (0.80 + 0.28 * sm(H, 0.1, 0.9))[..., None]
    I *= (1 + 0.05 * per(n, 1.4, 9))[..., None]
    return np.clip(I, 0, 1), H


def dirt(n=1024):
    """고운 흙 위에 굵은 모래와 작은 자갈, 갈퀴 자국(한 변 1.5 m)"""
    base = 0.55 * per(n, 1.0, 21) + 0.45 * per(n, 0.45, 22)
    big = per(n, 1.9, 23)
    H = 0.10 * base + 0.16 * big
    # 갈퀴로 끈 자국: 한쪽으로 길게 늘어난 불규칙한 결
    fx, fy = np.meshgrid(np.fft.fftfreq(n), np.fft.fftfreq(n))
    k = np.hypot(fx * 14, fy)
    k[0, 0] = 1
    rake = np.fft.ifft2(np.fft.fft2(np.random.default_rng(31).standard_normal((n, n))) * np.exp(-(k * 26) ** 2) * (np.abs(fy) > 6 / n)).real
    rake = np.clip(rake / rake.std(), -2.2, 2.2) * (0.45 + 0.55 * sm(per(n, 1.8, 33), -0.8, 0.8))
    H = H + 0.05 * rake
    col = S('A86F48') * (1 + 0.10 * base + 0.05 * big + 0.035 * rake)[..., None]
    col = col + (S('C99A70') - S('A86F48')) * (sm(per(n, 0.7, 25), 0.9, 2.4) * 0.6)[..., None]
    col = col + (S('6E4227') - S('A86F48')) * (sm(per(n, 1.2, 27), 1.0, 2.8) * 0.22)[..., None]
    # 자갈
    yy, xx = np.mgrid[:n, :n]
    for _ in range(900):
        cx, cy, r = rng.random() * n, rng.random() * n, rng.gamma(1.8, 0.62) + 0.7
        R = int(r * 2 + 3)
        ix, iy = (np.arange(int(cx) - R, int(cx) + R + 1)) % n, (np.arange(int(cy) - R, int(cy) + R + 1)) % n
        gx, gy = np.meshgrid(np.arange(-R, R + 1) - (cx % 1), np.arange(-R, R + 1) - (cy % 1))
        a = rng.random() * 3.14
        d = np.hypot(gx * np.cos(a) + gy * np.sin(a), (gy * np.cos(a) - gx * np.sin(a)) * rng.uniform(1, 1.7)) / r
        m = sm(-d, -1.12, -0.80)
        t = np.array([S('C39A74'), S('8A5C3E'), S('B9855A'), S('6A4229')])[rng.integers(0, 4)] * rng.uniform(.8, 1.1)
        c = col[np.ix_(iy, ix)]
        sh = sm(-np.hypot(gx - r * .5, gy - r * .6) / r, -1.5, -0.8) * 0.35 * (1 - m)
        col[np.ix_(iy, ix)] = c * (1 - sh)[..., None] * (1 - m)[..., None] + (t * (1.1 - 0.35 * d)[..., None]) * m[..., None]
        H[np.ix_(iy, ix)] += m * (1 - 0.6 * d ** 2) * 0.16 * min(1.6, r / 2)
    return np.clip(np.clip(col, 0, 1) ** (1 / 2.2), 0, 1), H


def normal(H, k):
    gx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) * k
    gy = (np.roll(H, -1, 0) - np.roll(H, 1, 0)) * k
    z = 1 / np.sqrt(1 + gx ** 2 + gy ** 2)
    return np.stack([-gx * z, gy * z], -1) * 0.5 + 0.5


def seats(W=2048, Hh=128, n=28):
    """빈 좌석 띠: 28석(13.2 m) + 계단 통로(1.2 m). 접힌 의자의 앞모습"""
    k = 2
    w, h = W * k, Hh * k
    X = (np.arange(w) + .5) / w * 14.4
    Y = 0.92 * (1 - (np.arange(h) + .5) / h)
    X, Y = np.meshgrid(X, Y)
    col = np.zeros((h, w, 3))
    a = np.zeros((h, w))
    p = 13.2 / n

    def rr(x, y, cx, cy, hx, hy, r):
        qx, qy = np.abs(x - cx) - hx + r, np.abs(y - cy) - hy + r
        return np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r

    def put(d, c):
        nonlocal col, a
        m = sm(-d, -0.0035, 0.0035)
        col = col * (1 - m)[..., None] + np.broadcast_to(c, col.shape) * m[..., None]
        a = np.maximum(a, m)
    ix = np.floor(X / p)
    inn = ix < n
    x = X - (ix + .5) * p
    v = np.random.default_rng(4).random(n + 4)[np.clip(ix, 0, n + 3).astype(int)]
    dk = np.array([0.12, 0.13, 0.15])
    put(np.where(inn, rr(x, Y, 0, 0.10, 0.035, 0.12, 0.01), 9), dk)                                        # 다리
    for sg in (-1, 1):
        put(np.where(inn, rr(x, Y, sg * p * .5, 0.36, 0.018, 0.17, 0.012), 9), dk * 1.6)                   # 팔걸이
    pan = np.where(inn, rr(x, Y, 0, 0.33 + 0.012 * (v > .85), 0.195, 0.125, 0.045), 9)
    put(pan, (0.62 + 0.20 * sm(Y, 0.2, 0.46) - 0.12 * sm(np.abs(x), 0.12, 0.2))[..., None] * np.ones(3))   # 접힌 앉는 판
    put(np.where(inn, rr(x, Y, 0, 0.31, 0.12, 0.05, 0.03), 9), (0.54 + 0.1 * sm(Y, .26, .36))[..., None] * np.ones(3))
    back = np.where(inn, rr(x, Y, 0, 0.66, 0.205, 0.215 , 0.055), 9)
    sh = 0.80 + 0.22 * sm(Y, 0.46, 0.88) - 0.16 * sm(np.abs(x), 0.13, 0.205) + 0.07 * np.exp(-((np.abs(x) - 0.10) / 0.03) ** 2)
    put(back, (sh * (0.94 + 0.12 * v))[..., None] * np.ones(3))
    put(np.where(inn, rr(x, Y, 0, 0.80, 0.045, 0.018, 0.012), 9), np.array([0.96, 0.95, 0.9]))               # 좌석 번호판
    ao = 0.55 + 0.45 * sm(Y, 0.0, 0.45)
    col *= ao[..., None]
    # 통로: 난간 기둥
    put(np.where(~inn, rr(X, Y, 13.8, 0.48, 0.022, 0.46, 0.015), 9), np.array([0.75, 0.78, 0.82]))
    # 번진 빛깔이 가장자리에 안 끼게 투명한 곳을 이웃 색으로 채움
    m = a > 0.5
    j = ndi.distance_transform_edt(~m, return_distances=False, return_indices=True)
    col = np.where(m[..., None], col, col[tuple(j)])
    I = np.concatenate([col, a[..., None]], -1).reshape(Hh, k, W, k, 4).mean((1, 3))
    return I


def main(o):
    u8 = lambda a: np.clip(a * 255 + .5, 0, 255).astype(np.uint8)
    g, gh = grass()
    d, dh = dirt()
    # 색은 밝기 비율로 쓰므로 평균을 0.5 언저리로 맞춤(진짜 색은 셰이더가 곱함)
    Image.fromarray(u8(g)).save(f'{o}/grass.webp', quality=86, method=4)
    Image.fromarray(u8(d)).save(f'{o}/dirt.webp', quality=86, method=4)
    gh = ndi.gaussian_filter(gh, 0.7, mode='wrap')
    N = np.concatenate([normal(gh, 1.1), normal(dh, 1.9)], -1)
    Image.fromarray(u8(N), 'RGBA').save(f'{o}/ground_n.webp', quality=88, method=4, exact=True, alpha_quality=88)
    I = u8(seats())
    Image.fromarray(I, 'RGBA').save(f'{o}/seat.webp', quality=88, method=4, exact=True)
    Image.fromarray(u8(g)).save(f'{o}/grass.png')
    Image.fromarray(u8(d)).save(f'{o}/dirt.png')
    Image.fromarray(I, 'RGBA').save(f'{o}/seat.png')
    # 담까지 거리(0..16 m): 워닝트랙과 마른 가장자리에 씀. 칸 512, 한 변 260 m, 왼쪽 아래 (−60, −60)
    from park import wall_r, catmull
    th = np.linspace(0, 90, 181)
    W = np.stack([wall_r(th) * np.cos(np.radians(th)), wall_r(th) * np.sin(np.radians(th))], 1)
    left = catmull([[-5, 98], [-12, 50], [-15, 22], [-14.5, 6], [-12.73, -12.73]], 24)
    right = catmull([[-12.73, -12.73], [6, -14.5], [22, -15], [50, -12], [98, -5]], 24)
    poly = np.concatenate([W, left, right[1:]])
    from PIL import ImageDraw
    n, k = 512, 4
    M = Image.new('L', (n * k, n * k), 0)
    ImageDraw.Draw(M).polygon([tuple((p + 60) / 260 * n * k) for p in poly], fill=255)
    D = ndi.distance_transform_edt(np.asarray(M) > 127) * 260 / (n * k)
    D = D.reshape(n, k, n, k).mean((1, 3))
    Image.fromarray(u8(np.clip(D / 16, 0, 1)), 'L').save(f'{o}/edge.png', optimize=True)


if __name__ == '__main__':
    main(sys.argv[1])
