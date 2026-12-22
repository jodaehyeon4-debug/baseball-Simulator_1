"""살이 보이는 부분(머리·목·팔·손)과 눈: 메시 나누기, UV 다시 배치, 피부 텍스처(색·노멀·거칠기) 칠하기."""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as ndi
import mh
from paint import Atlas, fbm, noise3, sm, ball, mix, hexc, srgb2lin, lin2srgb, save

SIZE = 2048


def islands(faces, fuv):
    """UV가 이어진 섬으로 면을 묶음 → 면마다 섬 번호"""
    par = {}

    def find(a):
        while par[a] != a:
            par[a] = par[par[a]]
            a = par[a]
        return a
    for f in fuv:
        for i in f:
            par.setdefault(i, i)
        r = find(f[0])
        for i in f[1:]:
            par[find(i)] = r
    ids = {}
    return np.array([ids.setdefault(find(f[0]), len(ids)) for f in fuv])


def cr2(a, b):
    return a[0] * b[1] - a[1] * b[0]


def pick(body, W, ix):
    """몸 면 → 머리, 왼팔, 오른팔 면 번호"""
    v = body.v
    fs = [k for k, g in enumerate(body.fgrp) if g == 'body']
    hw = W[:, ix['head']] + W[:, ix['neck']] + W[:, ix['eye_l']] + W[:, ix['eye_r']]
    head = [k for k in fs if all(hw[j] > 0.02 for j in body.faces[k])]
    out = {'head': head}
    for s in 'lr':
        names = [n for n in ix if n.endswith('_' + s) and n.startswith(('uparm', 'fore', 'hand', 'thumb', 'index', 'middle', 'ring', 'pinky'))]
        aw = W[:, [ix[n] for n in names]].sum(1)
        sh, el = body.bones[ix[f'uparm_{s}']]['head'], body.bones[ix[f'fore_{s}']]['head']
        d = (el - sh) / np.linalg.norm(el - sh)
        L = np.linalg.norm(el - sh)
        al = (v - sh) @ d / L
        out['arm_' + s] = [k for k in fs if all(aw[j] > 0.6 and al[j] > 0.42 for j in body.faces[k])]
    return out


def layout(body, parts):
    """새 UV: 섬마다 3D 넓이에 맞춰 크기를 정하고 1×1 안에 놓음. 오른팔은 왼팔과 같은 자리를 씀(좌우 대칭)."""
    uv0 = body.uv
    new = np.full((len(uv0), 2), np.nan)
    todo = []
    imask = np.asarray(Image.open(f'{mh.DATA}/textures/mpfb_inside-mouth.jpg').convert('L').resize((512, 512)), float) / 255
    keep_all = []
    for part, w in (('head', 1.0), ('arm_l', 1.0), ('arm_r', 1.0)):
        fs = parts[part]
        isl = islands([body.faces[k] for k in fs], [body.fuv[k] for k in fs])
        for i in range(isl.max() + 1):
            g = [fs[k] for k in np.nonzero(isl == i)[0]]
            ui = np.array(sorted({j for k in g for j in body.fuv[k]}))
            c = uv0[ui].mean(0)
            inside = imask[min(511, int((1 - c[1]) * 512)), min(511, int(c[0] * 512))] > 0.5
            A3 = sum(np.linalg.norm(np.cross(body.v[body.faces[k][1]] - body.v[body.faces[k][0]], body.v[body.faces[k][2]] - body.v[body.faces[k][0]])) for k in g)
            A2 = sum(abs(cr2(uv0[body.fuv[k][1]] - uv0[body.fuv[k][0]], uv0[body.fuv[k][2]] - uv0[body.fuv[k][0]])) for k in g)
            todo.append(dict(part=part, faces=g, ui=ui, s=np.sqrt(A3 / A2), inside=inside, c=c, n=len(g)))
    boxes = []
    for t in todo:
        if t['part'] == 'arm_r':
            continue
        w = 1.0
        if t['inside']:
            w = 0.22
        elif t['part'] == 'arm_l':
            w = 0.92
        elif t['n'] < 400:
            w = 0.7
        p = uv0[t['ui']] * t['s'] * w
        t['w'] = w
        lo, hi = p.min(0), p.max(0)
        boxes.append((t, p - lo, hi - lo))
    # 세워 놓기: 높이 순 선반 채우기, 전체 배율은 들어갈 때까지 줄임
    boxes.sort(key=lambda b: -max(b[2]))
    M = 0.008

    def place(sc):
        x = y = M
        rowh = 0
        out = []
        sky = []                                              # 단순 선반: (x, y, 남은 폭, 높이)
        for t, p, wh in boxes:
            for rot in (0, 1):
                w, h = (wh[1], wh[0]) if rot else wh
                w, h = w * sc, h * sc
                done = False
                for r in sky:
                    if r[2] >= w + M and r[3] >= h + M:
                        out.append((t, p, wh, rot, r[0], r[1]))
                        # 남은 오른쪽·위쪽 빈칸
                        sky.append([r[0], r[1] + h + M, w + M, r[3] - h - M])
                        r[0] += w + M
                        r[2] -= w + M
                        done = True
                        break
                if done:
                    break
            if done:
                continue
            w, h = wh * sc
            if w > 1 - 2 * M:
                return None
            y0 = M + sum(r for r in rows) if rows else M
            if y0 + h > 1 - M:
                return None
            rows.append(h + M)
            out.append((t, p, wh, 0, M, y0))
            sky.append([M + w + M, y0, 1 - 2 * M - w - M, h + M])
        return out
    sc = 6.0
    while True:
        rows = []
        r = place(sc)
        if r and len(r) == len(boxes):
            break
        sc *= 0.985
    for t, p, wh, rot, x, y in r:
        q = p * sc
        if rot:
            q = np.stack([wh[1] * sc - q[:, 1], q[:, 0]], 1)
        new[t['ui']] = q + [x, y]
        t['rot'] = rot
        t['xf'] = (p, sc, wh, rot, x, y)
    # 오른팔 섬 ← 왼팔 섬(가로로 뒤집힌 짝)
    left = [t for t in todo if t['part'] == 'arm_l']
    for t in todo:
        if t['part'] != 'arm_r':
            continue
        b = min(left, key=lambda q: abs(q['n'] - t['n']) + 200 * abs(q['c'][1] - t['c'][1]))
        p = uv0[t['ui']].copy()
        p[:, 0] *= -1
        p = p * b['s'] * b['w']
        p -= p.min(0)
        _, _, wh, rot, x, y = b['xf']
        q = p * sc
        if rot:
            q = np.stack([wh[1] * sc - q[:, 1], q[:, 0]], 1)
        new[t['ui']] = q + [x, y]
    return new


def brow_canvas(eye_l, seed=3, dark=1.0):
    """앞에서 본 (x,z) 평면에 눈썹 털을 그림. 1px = 0.1mm, 가운데 = (0, 눈 높이)"""
    S = 1600
    im = Image.new('L', (S, S), 0)
    d = ImageDraw.Draw(im)
    r = np.random.RandomState(seed)
    ex = eye_l[0]
    for sg in (1, -1):
        n = 760
        for i in range(n):
            u = r.rand()
            # 눈썹 가운데 선: 안쪽에서 바깥쪽
            x = ex * (0.42 + 1.36 * u)
            zc = 0.0215 + 0.0052 * np.sin(min(u / 0.68, 1) * np.pi / 2) - 0.012 * max(0, u - 0.68) ** 1.25 * 2.2
            th = 0.0044 * (0.72 + 0.5 * np.sin(np.pi * min(1, u * 1.10 + 0.22))) * (1 - 0.72 * max(0, u - 0.55) / 0.45)
            z = zc + r.normal() * th * 0.55
            L = r.uniform(0.0040, 0.0070) * (1 - 0.25 * u) * min(1, 0.55 + u * 2.2)
            a = np.radians(48 - 58 * min(1, u * 1.4) + r.normal() * 8)      # 안쪽 털은 위로, 바깥쪽은 옆으로 누움
            if z > zc and u > 0.3:
                a -= np.radians(14)
            x1, z1 = x + np.cos(a) * L, z + np.sin(a) * L * (0.8 if u < 0.4 else 0.5)
            p = [(S / 2 + sg * x * 1e4, S / 2 - z * 1e4), (S / 2 + sg * x1 * 1e4, S / 2 - z1 * 1e4)]
            d.line(p, fill=int(r.uniform(95, 215) * dark * min(1, 0.55 + u * 3)), width=int(r.choice([2, 3, 3])))
    return np.asarray(im.filter(ImageFilter.GaussianBlur(1.6)), np.float32) / 255


def hair_mask(p, c, eye_z):
    """머리카락 밀도 0..1 (두피 위). c: 머리 가운데(귀 사이), 짧은 스포츠머리·옆머리 페이드"""
    q = p - c
    ang = np.degrees(np.arctan2(np.abs(q[:, 0]), -q[:, 1]))              # 0 앞, 90 옆(귀), 180 뒤
    z = p[:, 2] - eye_z
    line = np.interp(ang, [0, 25, 42, 58, 68, 74, 80, 88, 96, 108, 125, 180],
                     [0.078, 0.076, 0.066, 0.052, 0.030, 0.004, -0.006, 0.030, 0.034, 0.004, -0.034, -0.050])
    jag = (noise3(p, 420) - 0.5) * 0.010 + (noise3(p, 160) - 0.5) * 0.008
    k = sm(z - line + jag, -0.004, 0.012)
    fade = 0.55 + 0.45 * sm(z, -0.02, 0.055)                               # 아래로 갈수록 옅음
    return k * fade, ang


def paint(body, parts, uv, bones, ix, size=SIZE, zc=None):
    v = body.v
    fs = list(parts['head']) + list(parts['arm_l'])
    nh = sum(len(body.faces[k]) - 2 for k in parts['head'])
    A = Atlas([body.faces[k] for k in fs], [body.fuv[k] for k in fs], uv, size)
    P = A.attr(v)
    N = vertex_normals(body)
    Nn = A.attr(N)
    Nn /= np.linalg.norm(Nn, axis=1, keepdims=True)
    mpp = A.scale(v, uv)
    UV0 = A.attr_uv(body.uv)

    def mask(name):
        im = np.asarray(Image.open(f'{mh.DATA}/textures/{name}.jpg').convert('L'), np.float32) / 255
        h, w = im.shape
        return ndi.map_coordinates(im, [(1 - UV0[:, 1]) * h - 0.5, UV0[:, 0] * w - 0.5], order=1, mode='nearest')
    lips, lids, nails, ears, inside = (mask('mpfb_' + n) for n in ('lips', 'eyelids', 'fingernails', 'ears', 'inside-mouth'))
    is_head = A.tt < nh
    eL, eR = body.joint('joint-l-eye'), body.joint('joint-r-eye')
    eye_z = (eL[2] + eR[2]) / 2
    face_y = v[parts_verts(body, parts['head'])][:, 1].min()
    S = lambda h: srgb2lin(hexc(h))
    # ── 바탕 살색(햇볕에 그을린 선수 피부) ──
    n1, n2, n3 = fbm(P, 26, 3), fbm(P, 130, 3), noise3(P, 900)
    col = np.tile(S('C99474'), (len(P), 1))
    col = mix(col, S('B77E5E'), np.clip((n1 - 0.42) * 2.2, 0, 0.7))
    col = mix(col, S('D9A98A'), np.clip((0.5 - n1) * 1.8, 0, 0.5))
    col *= (0.93 + 0.14 * n2)[:, None]
    # 붉은 기: 볼·코·귀·손가락 마디
    nose = np.array([0, face_y, eye_z - 0.043])
    red = 0.55 * ball(P, nose, 0.030) + 0.50 * ball(P, [0.052, face_y + 0.050, eye_z - 0.040], 0.045) + 0.50 * ball(P, [-0.052, face_y + 0.050, eye_z - 0.040], 0.045)
    red += 0.75 * ears + 0.35 * lids
    col = mix(col, S('B4614C'), np.clip(red, 0, 0.85) * 0.55)
    # 이마·콧등은 노르스름하게 밝게
    col = mix(col, S('D8A77E'), 0.35 * ball(P, [0, face_y + 0.02, eye_z + 0.055], 0.06) * is_head)
    # 눈 둘레 그늘
    for e in (eL, eR):
        d = np.linalg.norm((P - e) * [1, 0.55, 1.35], axis=1)
        col = mix(col, S('8E5B47'), 0.42 * (1 - sm(d, 0.012, 0.028)) * is_head)
    # 수염 자국
    h = eye_z - P[:, 2]
    jaw = sm(h, 0.050, 0.062) * (1 - sm(h, 0.135, 0.150)) * is_head * (P[:, 1] < 0.0)
    jaw *= 1 - lips
    st = np.clip((noise3(P, 1500) - 0.42) * 3, 0, 1)
    col = mix(col, S('6F6158'), jaw * (0.13 + 0.17 * st))
    # 입술
    col = mix(col, S('A8655A'), lips * 0.80)
    col = mix(col, S('7E443E'), lips * np.clip((noise3(P * [3.2, 1, 0.6], 420) - 0.5) * 1.6, 0, 0.5))
    col = mix(col, S('3A1512'), inside)
    # 입술 사이 선
    # 눈썹
    bc = brow_canvas(eL)
    gx = 800 + P[:, 0] * 1e4
    gz = 800 - (P[:, 2] - eye_z) * 1e4
    brow = ndi.map_coordinates(bc, [gz, gx], order=1, mode='constant') * (Nn[:, 1] < -0.05) * is_head * (P[:, 1] < face_y + 0.075)
    col = mix(col, S('17110E'), np.clip(brow * 1.25, 0, 0.93))
    # 눈꺼풀 테두리(속눈썹 선): 눈알 둘레 가장자리
    lash = np.zeros(len(P))
    for e in (eL, eR):
        r = np.linalg.norm(P - e, axis=1)
        rr = 0.0166
        lash = np.maximum(lash, (1 - sm(np.abs(r - rr), 0.0006, 0.0021)) * (P[:, 1] < e[1] - 0.004))
    col = mix(col, S('24140F'), lash * 0.85 * is_head)
    # 머리카락
    cH = np.array([0, (eL[1] + 0.085), 0])
    hm, ang = hair_mask(P, cH, eye_z)
    hm = hm * is_head * (1 - ears)
    strands = 0.75 + 0.5 * noise3(P * [1, 1, 0.22], 1300)
    col = mix(col, S('14100E') * strands.mean(), np.clip(hm * 1.05, 0, 0.97))
    col = np.where(hm[:, None] > 0.3, col * (0.75 + 0.5 * noise3(P * [1, 1, 0.25], 1400))[:, None], col)
    # ── 손·팔 ──
    hand = ~is_head
    H = np.zeros(len(P))
    H += (noise3(P, 1700) - 0.5) * 0.00006 * (1 - hm) + (fbm(P, 420, 2) - 0.5) * 0.00010
    B = {b['name']: b for b in bones}
    for s in 'lr':
        sg = 1 if s == 'l' else -1
        side = hand & (P[:, 0] * sg > 0)
        for f in ('index', 'middle', 'ring', 'pinky', 'thumb'):
            for j in (1, 2, 3):
                b = B[f'{f}{j}_{s}']
                y, z = b['R'][:, 1], b['R'][:, 2]
                d = P - b['head']
                al = d @ y
                rad = np.linalg.norm(d - al[:, None] * y, axis=1)
                back = np.clip(-(Nn @ z), 0, 1)
                near = side & (rad < 0.022) & (np.abs(al) < 0.02)
                if not near.any():
                    continue
                w = np.where(near, np.exp(-(al / 0.0055) ** 2) * back, 0)
                if j > 1:                                             # 마디 주름(손등 쪽)
                    H += w * np.sin(al * 2 * np.pi / 0.0021 + 3 * noise3(P, 300)) * 0.00016
                    H += w * 0.0003
                    col = mix(col, S('9A5A47'), w * 0.38)
                else:                                                  # 주먹 뼈
                    H += np.where(side & (rad < 0.03), np.exp(-(al / 0.009) ** 2) * back, 0) * 0.0009
                    col = mix(col, S('A96753'), np.where(side & (rad < 0.03), np.exp(-(al / 0.010) ** 2) * back, 0) * 0.35)
                pf = np.where(near, np.exp(-(al / 0.0016) ** 2) * np.clip(Nn @ z, 0, 1), 0)
                H -= pf * 0.00055                                      # 손바닥 쪽 접히는 금
                col = mix(col, S('9B5C48'), pf * 0.45)
        hb = B[f'hand_{s}']
        zp = hb['R'][:, 2]
        palm = np.clip(Nn @ zp, 0, 1) * side * sm((P - hb['head']) @ hb['R'][:, 1], 0.0, 0.02)
        col = mix(col, S('D9A08A'), palm * 0.6)
        col = mix(col, S('C4705E'), palm * 0.35 * np.clip((fbm(P, 70, 2) - 0.45) * 3, 0, 1))
        # 힘줄·핏줄(손등과 팔뚝)
        backh = np.clip(-(Nn @ zp), 0, 1) * side
        q = P - hb['head']
        a = q @ hb['R'][:, 1]
        for f in ('index', 'middle', 'ring', 'pinky'):
            m = B[f'{f}1_{s}']['head'] - hb['head']
            L = np.linalg.norm(m)
            u = m / L
            al = q @ u
            d = np.linalg.norm(q - al[:, None] * u - (((q - al[:, None] * u) @ zp)[:, None] * zp), axis=1)
            t = np.exp(-(d / 0.0024) ** 2) * sm(al, 0.015, 0.04) * (1 - sm(al, L - 0.018, L)) * backh
            H += t * 0.0007
    # 핏줄: 팔뚝 안쪽·바깥쪽과 손등에 몇 가닥만 은은하게
    for s in 'l':
        fb, hb = B[f'fore_{s}'], B[f'hand_{s}']
        o, wr = fb['head'], hb['head']
        L = np.linalg.norm(wr - o)
        y, z, xx = fb['R'][:, 1], fb['R'][:, 2], fb['R'][:, 0]
        q = P - o
        al = q @ y
        r = q - al[:, None] * y
        th = np.arctan2(r @ xx, r @ z)
        rr = np.linalg.norm(r, axis=1)
        on = hand & (al > 0.02) & (al < L + 0.01)
        for t0, a1, k1, ph, amp in ((0.35, 0.22, 21, 0.4, 1.0), (1.25, 0.28, 17, 2.0, 0.8), (-0.75, 0.20, 24, 3.1, 0.9), (2.5, 0.25, 19, 1.0, 0.7), (-2.2, 0.24, 15, 5.0, 0.7)):
            c = t0 + a1 * np.sin(al * k1 + ph) + 0.10 * np.sin(al * 47 + ph * 2)
            d = np.abs((th - c + np.pi) % (2 * np.pi) - np.pi) * rr
            g = np.exp(-(d / 0.0021) ** 2) * sm(al, 0.05, 0.11) * (1 - sm(al, L - 0.03, L + 0.005)) * on * amp
            H += g * 0.00055
            col = mix(col, S('9A827C'), g * 0.16)
        q = P - wr
        a = q @ hb['R'][:, 1]
        x = q @ hb['R'][:, 0]
        bk = np.clip(-(Nn @ hb['R'][:, 2]), 0, 1) * hand
        for x0, x1, w in ((-0.012, -0.018, 1.0), (0.004, 0.012, 1.0), (0.014, 0.034, 0.9), (-0.004, -0.004, 0.7)):
            t = np.clip((a - 0.008) / 0.085, 0, 1)
            c = x0 + (x1 - x0) * t + 0.0030 * np.sin(a * 95 + x0 * 900)
            g = np.exp(-((x - c) / 0.0019) ** 2) * sm(a, 0.0, 0.014) * (1 - sm(a, 0.074, 0.092)) * bk * w
            H += g * 0.00060
            col = mix(col, S('97807E'), g * 0.20)
    col = mix(col, S('E0AF9C'), nails * 0.75)
    H += nails * 0.0005
    H += lips * (noise3(P * [2.6, 1, 0.4], 700) - 0.5) * 0.00045
    H += np.clip(hm, 0, 1) * (noise3(P * [1, 1, 0.2], 1100) - 0.5) * 0.0011
    H += brow * 0.0004
    # 이마 가로 주름, 눈가 잔주름(아주 약하게)
    fz = P[:, 2] - eye_z
    H -= is_head * np.exp(-(P[:, 0] / 0.045) ** 2) * sm(fz, 0.030, 0.038) * (1 - sm(fz, 0.062, 0.070)) * (np.sin(fz * 2 * np.pi / 0.0105 + noise3(P, 60) * 3) > 0.86) * 0.00018
    col = np.clip(col, 0, 1)
    rough = 0.50 + 0.10 * (n2 - 0.5) + 0.16 * hm - 0.10 * lips - 0.09 * ball(P, [0, face_y + 0.012, eye_z + 0.03], 0.075) * is_head
    rough = np.where(nails > 0.5, 0.32, rough)
    # 팔을 따라 0→1(소매·배팅장갑·손목띠를 물들일 때 씀), 목 밑은 0.03(속옷 깃)
    t = np.zeros(len(P))
    sh, el, wr = B['uparm_l']['head'], B['fore_l']['head'], B['hand_l']['head']
    L1, L2 = np.linalg.norm(el - sh), np.linalg.norm(wr - el)
    a1 = (P - sh) @ ((el - sh) / L1)
    a2 = (P - el) @ ((wr - el) / L2)
    a3 = (P - wr) @ B['hand_l']['R'][:, 1]
    arm = np.where(a3 > -0.02, L1 + L2 + a3, np.where(a2 > 0, L1 + a2, np.minimum(a1, L1)))
    t = np.where(hand, np.clip(arm / (L1 + L2 + 0.21), 0.06, 1), 0)
    if zc is not None:
        # 속옷의 둥근 목둘레: 앞은 쇄골 사이, 옆과 뒤는 목 밑동
        ang = np.degrees(np.abs(np.arctan2(P[:, 0], -(P[:, 1] - 0.005))))
        cz = np.interp(ang, [0, 20, 45, 75, 100, 135, 180], [1.512, 1.516, 1.533, 1.573, 1.592, 1.588, 1.580])
        du = cz - P[:, 2]
        t = np.where(is_head, 0.044 * sm(du, -0.0028, 0.0028), t)
        H += is_head * (sm(du, -0.0008, 0.0008) * 0.0009 - np.exp(-((du - 0.0175) / 0.0007) ** 2) * 0.0005 + (du > 0) * (du < 0.0165) * np.sin(ang * np.pi / 180 * 0.062 * 2 * np.pi / 0.0021) * 0.00012)
    # 산란 마스크: 살 1, 머리카락·손톱 0 / 손은 배팅장갑 무늬(손등 판 1, 마디·손바닥 0)
    zp = B['hand_l']['R'][:, 2]
    sss = np.where(is_head, 1 - np.clip(hm + brow, 0, 1), 1.0)
    pan = np.clip(-(Nn @ zp), 0, 1)
    knk = np.zeros(len(P))
    for f in ('index', 'middle', 'ring', 'pinky', 'thumb'):
        for j in (1, 2, 3):
            b = B[f'{f}{j}_l']
            d = P - b['head']
            al = d @ b['R'][:, 1]
            knk = np.maximum(knk, np.exp(-(al / 0.0035) ** 2) * (np.linalg.norm(d - al[:, None] * b['R'][:, 1], axis=1) < 0.02))
    sss = np.where(hand, sm(pan, 0.25, 0.45) * (1 - 0.8 * knk), sss)
    return dict(A=A, P=P, N=Nn, col=col, H=H, ro=np.clip(rough, 0, 1), t=t, sss=np.clip(sss, 0, 1), mpp=mpp, vn=N, head=is_head)


def parts_verts(body, faces):
    return np.array(sorted({j for k in faces for j in body.faces[k]}))


def vertex_normals(body):
    v = body.v
    n = np.zeros_like(v)
    for k, g in enumerate(body.fgrp):
        if g != 'body':
            continue
        f = body.faces[k]
        a = np.cross(v[f[2]] - v[f[0]], v[f[3]] - v[f[1]]) if len(f) == 4 else np.cross(v[f[1]] - v[f[0]], v[f[2]] - v[f[0]])
        for j in f:
            n[j] += a
    L = np.linalg.norm(n, axis=1, keepdims=True)
    return n / np.where(L > 0, L, 1)


def eye_texture(path, size=512, iris='4A2E1C'):
    """정면에서 본 눈알: 흰자·핏줄·홍채·동공(가운데)"""
    y, x = np.mgrid[0:size, 0:size]
    u, w = (x + 0.5) / size * 2 - 1, (y + 0.5) / size * 2 - 1
    r = np.hypot(u, w)
    a = np.arctan2(w, u)
    rs = np.random.RandomState(4)
    S = lambda h: srgb2lin(hexc(h))
    col = np.ones((size, size, 3)) * S('DCD3CB')
    col = col * (1 - 0.30 * sm(r, 0.45, 1.0)[..., None] * (1 - S('C98A78')) * 1.2)
    ri = 0.44                                                          # 홍채 반지름(눈알 앞면 대비)
    fib = np.zeros_like(r)
    for k in range(7):
        n = rs.randint(18, 90)
        fib += np.sin(a * n + rs.rand() * 6.28) * rs.uniform(0.3, 1)
    fib = fib / 5
    ic = S(iris)[None, None] * (1.0 + 0.55 * fib[..., None] * sm(r / ri, 0.35, 0.9)[..., None])
    ic = ic * (0.55 + 1.1 * (1 - np.abs(r / ri - 0.62) * 1.5)[..., None].clip(0, 1))
    k = 1 - sm(r, ri - 0.03, ri + 0.02)
    col = col * (1 - k[..., None]) + np.clip(ic, 0, 1) * k[..., None]
    lim = np.exp(-((r - ri) / 0.035) ** 2)
    col = col * (1 - 0.75 * lim[..., None])
    p = 1 - sm(r, 0.155, 0.185)
    col = col * (1 - p[..., None]) + 0.006 * p[..., None]
    # 윗눈꺼풀이 드리운 그늘
    col = col * (1 - 0.55 * sm(-w, 0.05, 0.62))[..., None]
    save(path, lin2srgb(col))


def eyeball(c, r, seg=18, rings=8):
    """앞면만 있는 눈알(–Y 앞). 각막이 살짝 볼록. UV = 정면 투영"""
    V, F, UV = [np.array([0, -1.0, 0])], [], [(0.5, 0.5)]
    th = np.radians(np.linspace(0, 92, rings + 1))[1:]
    for t in th:
        for k in range(seg):
            a = 2 * np.pi * k / seg
            V.append(np.array([np.sin(t) * np.cos(a), -np.cos(t), np.sin(t) * np.sin(a)]))
            UV.append((0.5 + 0.5 * np.sin(t) * np.cos(a), 0.5 + 0.5 * np.sin(t) * np.sin(a)))
    V = np.array(V)
    rr = np.hypot(V[:, 0], V[:, 2])
    V[:, 1] -= 0.07 * np.exp(-(rr / 0.33) ** 2)
    for k in range(seg):
        F.append([0, 1 + k, 1 + (k + 1) % seg])
    for i in range(rings - 1):
        for k in range(seg):
            a, b = 1 + i * seg + k, 1 + i * seg + (k + 1) % seg
            F.append([a, a + seg, b + seg, b])
    return V * r + c, F, np.array(UV)
