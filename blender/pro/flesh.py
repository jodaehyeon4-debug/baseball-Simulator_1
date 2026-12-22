"""살 부분 조각: 머리·목, 두 팔·손, 눈알. 얼굴 네 가지와 표정(깜박임·힘주기·외치기·웃음) 모프.
python3 flesh.py ctx.pkl 상의조각.npz out.npz"""
import sys, os, pickle
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np
from PIL import Image
import mh, rig, faces, skin
from pack import pack
from skin import islands, cr2

NA = np.radians([0, 10, 22, 38, 58, 80, 100, 120, 140, 160, 180])        # garments.jersey와 같은 목둘레 선
NZ = np.array([1.450, 1.458, 1.479, 1.506, 1.542, 1.573, 1.585, 1.574, 1.548, 1.520, 1.509])


def collar(p):
    return np.interp(np.abs(np.arctan2(p[:, 0], -(p[:, 1] - 0.005))), NA, NZ)


def raw(ts):
    v = mh._load_obj()[0].copy()
    for n, w in ts:
        if abs(w) > 1e-6:
            v = v + mh.target(n) * w
    return mh.to_blender(v)


def exp(*names):
    d = np.zeros((19158, 3))
    for n, w in names:
        d = d + mh.target('expression/units/asian/' + n) * w
    return mh.to_blender(d)


def lr(n, w):
    return [(n.replace('*', 'left'), w), (n.replace('*', 'right'), w)]


def build():
    B = mh.Body(faces.targets(0), target_height=1.83)
    bones, W = rig.build(B)
    B.bones = bones
    ix = {b['name']: i for i, b in enumerate(bones)}
    v = B.v
    zc = collar(v)
    fs = [k for k, g in enumerate(B.fgrp) if g == 'body']
    hw = W[:, ix['head']] + W[:, ix['neck']] + W[:, ix['chest']] + W[:, ix['clav_l']] + W[:, ix['clav_r']] + W[:, ix['eye_l']] + W[:, ix['eye_r']]
    near = (np.hypot(v[:, 0], v[:, 1] - 0.005) < 0.155) | (v[:, 2] > 1.58)
    head = [k for k in fs if all(v[j, 2] > zc[j] - 0.050 and near[j] and hw[j] > 0.5 and v[j, 2] > 1.40 for j in B.faces[k])]
    P = {'head': head}
    for s in 'lr':
        nm = [n for n in ix if n.endswith('_' + s) and n.startswith(('uparm', 'fore', 'hand', 'thumb', 'index', 'middle', 'ring', 'pinky'))]
        aw = W[:, [ix[n] for n in nm]].sum(1)
        sh, el = B.bones[ix[f'uparm_{s}']]['head'], B.bones[ix[f'fore_{s}']]['head']
        L = np.linalg.norm(el - sh)
        al = (v - sh) @ ((el - sh) / L) / L
        P['arm_' + s] = [k for k in fs if all(aw[j] > 0.6 and al[j] > 0.36 for j in B.faces[k])]
    # ── UV: 섬마다 미터 크기로 → 채우기 ──
    imask = np.asarray(Image.open(f'{mh.DATA}/textures/mpfb_inside-mouth.jpg').convert('L').resize((512, 512)), float) / 255
    uv0 = B.uv
    new = np.full((len(uv0), 2), np.nan)
    items, tag = [], []
    for part in ('head', 'arm_l'):
        f = P[part]
        isl = islands([B.faces[k] for k in f], [B.fuv[k] for k in f])
        for i in range(isl.max() + 1):
            g = [f[k] for k in np.nonzero(isl == i)[0]]
            ui = np.array(sorted({j for k in g for j in B.fuv[k]}))
            m = {o: n for n, o in enumerate(ui)}
            A3 = sum(np.linalg.norm(np.cross(v[B.faces[k][1]] - v[B.faces[k][0]], v[B.faces[k][2]] - v[B.faces[k][0]])) for k in g)
            A2 = sum(abs(cr2(uv0[B.fuv[k][1]] - uv0[B.fuv[k][0]], uv0[B.fuv[k][2]] - uv0[B.fuv[k][0]])) for k in g)
            c = uv0[ui].mean(0)
            ins = imask[min(511, int((1 - c[1]) * 512)), min(511, int(c[0] * 512))] > 0.5
            w = 0.22 if ins else (1.12 if part == 'head' else 1.0)
            print(part, i, 'faces', len(g), 'area', round(A3 / 2, 4), 'inside', bool(ins), 'w', w)
            items.append(([[m[j] for j in B.fuv[k]] for k in g], uv0[ui] * np.sqrt(A3 / A2), w))
            tag.append(ui)
    # 눈알 자리(한 칸을 두 눈이 나눠 씀)
    e = 0.030
    items.append(([[0, 1, 2, 3]], np.array([[0, 0], [e, 0], [e, e], [0, e]]), 1.6))
    r, sc, fill = pack(items)
    print('fill', round(fill, 3), 'px/m at 2048:', round(sc * 2048))
    for ui, q in zip(tag, r):
        new[ui] = q
    eye_uv = r[-1]
    # 오른팔: 왼팔의 거울 짝 자리를 그대로 씀
    from scipy.spatial import cKDTree
    al_f = P['arm_l']
    cl = np.array([v[B.faces[k]].mean(0) for k in al_f])
    T = cKDTree(cl)
    for k in P['arm_r']:
        c = v[B.faces[k]].mean(0) * [-1, 1, 1]
        d, j = T.query(c)
        q = al_f[j]
        for vi, ui in zip(B.faces[k], B.fuv[k]):
            dd = np.linalg.norm(v[B.faces[q]] - v[vi] * [-1, 1, 1], axis=1)
            new[ui] = new[B.fuv[q][int(np.argmin(dd))]]
    # ── 한 덩어리 메시로 ──
    allf = P['head'] + P['arm_l'] + P['arm_r']
    lab = [0] * len(P['head']) + [1] * len(P['arm_l']) + [2] * len(P['arm_r'])
    used = sorted({i for k in allf for i in B.faces[k]})
    m = {o: n for n, o in enumerate(used)}
    uu = sorted({i for k in allf for i in B.fuv[k]})
    mu = {o: n for n, o in enumerate(uu)}
    F, FU, LB = [], [], []
    for k, l in zip(allf, lab):
        a, b = [m[i] for i in B.faces[k]], [mu[i] for i in B.fuv[k]]
        for i in range(1, len(a) - 1):
            F.append((a[0], a[i], a[i + 1]))
            FU.append((b[0], b[i], b[i + 1]))
            LB.append(l)
    N = skin.vertex_normals(B)
    # 옷깃 아래로 들어가는 목 살은 안쪽으로 눌러 옷을 뚫지 않게
    inn = np.zeros(len(v), bool)
    inn[[i for k in head for i in B.faces[k]]] = True
    k = np.clip((zc + 0.006 - v[:, 2]) / 0.016, 0, 1) * inn
    v = v - N * (k * 0.0085)[:, None]
    vv, uv, WW = v[used], new[uu], W[used]
    nn = N[used]
    # ── 모프 ──
    s0 = B.scale
    r0 = raw(faces.targets(0))
    fade = np.clip((v[:, 2] - zc - 0.004) / 0.040, 0, 1)
    fade = fade * fade * (3 - 2 * fade)
    hs = np.zeros(len(v), bool)
    hs[[i for k in head for i in B.faces[k]]] = True
    M = {}
    ring = hs & (np.abs(v[:, 2] - zc) < 0.02)
    ej = {s: mh.groups()[f'joint-{s}-eye'] for s in 'lr'}
    eyeM = {}
    for i in (1, 2, 3):
        d = (raw(faces.targets(i)) - r0) * s0
        d = d - d[ring].mean(0)
        M[f'face{i}'] = d * fade[:, None] * hs[:, None]
        eyeM[f'face{i}'] = [d[ej[s]].mean(0) for s in 'lr']
    X = {'blink': lr('eye-*-closure', 1.0),
         'effort': lr('eyebrows-*-down', 0.8) + lr('eye-*-slit', 0.35) + [('mouth-compression', 0.6), ('nose-compression', 0.4), ('mouth-retraction', 0.3)],
         'shout': [('mouth-open', 1.0)] + lr('eyebrows-*-down', 0.5) + lr('nose-*-elevation', 0.5) + [('mouth-upward-retraction', 0.4)],
         'smile': [('mouth-corner-puller', 0.9), ('mouth-retraction', 0.2)] + lr('eye-*-slit', 0.25)}
    for k, t in X.items():
        M[k] = exp(*t) * s0 * fade[:, None] * hs[:, None]
        eyeM[k] = [np.zeros(3), np.zeros(3)]
    # ── 눈알 ──
    eL, eR = B.joint('joint-l-eye'), B.joint('joint-r-eye')
    ev = np.array([i for k, g in enumerate(B.fgrp) if g == 'helper-l-eye' for i in B.faces[k]])
    er = np.linalg.norm(v[ev] - v[ev].mean(0), axis=1).mean()
    print('eye r', er, 'centre', v[ev].mean(0), eL)
    base = len(vv)
    mo = {k: [d[used]] for k, d in M.items()}
    for s, c, side in (('l', v[ev].mean(0), 0), ('r', v[ev].mean(0) * [-1, 1, 1], 1)):
        V, Fe, U = skin.eyeball(np.zeros(3), 1.0)
        V = np.asarray(V) * er + c
        o, ou = len(vv), len(uv)
        vv = np.vstack([vv, V])
        q = np.asarray(U)
        uv = np.vstack([uv, eye_uv[0] + q[:, :1] * (eye_uv[1] - eye_uv[0]) + q[:, 1:] * (eye_uv[3] - eye_uv[0])])
        w = np.zeros((len(V), W.shape[1]))
        w[:, ix['eye_' + s]] = 1
        WW = np.vstack([WW, w])
        nn = np.vstack([nn, (V - c) / np.linalg.norm(V - c, axis=1, keepdims=True)])
        for f in Fe:
            for i in range(1, len(f) - 1):
                t = (f[0] + o, f[i] + o, f[i + 1] + o)
                F.append(t)
                FU.append(tuple(j - o + ou for j in t))
                LB.append(3)
        for k in mo:
            mo[k].append(np.tile(eyeM[k][side], (len(V), 1)))
    out = dict(v=vv, f=np.array(F), uv=uv, fu=np.array(FU), n=nn, lab=np.array(LB), W=WW, eye_uv=eye_uv, new=new, sc=sc, er=er)
    out.update({'m_' + k: np.vstack(d) for k, d in mo.items()})
    # 텍스처용 면 목록
    out['head_faces'] = np.array(P['head'])
    out['arm_faces'] = np.array(P['arm_l'])
    return out


if __name__ == '__main__':
    r = build()
    np.savez(sys.argv[1], **r)
    print('flesh tris', len(r['f']), 'verts', len(r['v']), 'uv', len(r['uv']))
