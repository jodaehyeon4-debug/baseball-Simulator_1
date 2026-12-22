"""선수 조립: 조각 모으기 → UV 채우기 → 칠하기 → 가중치 → LOD → 내보내기.
python3 player.py pack CTX PARTS OUT           (UV 채우기)
python3 player.py paint uniform|gear|skin CTX PARTS OUT [크기]
python3 player.py export CTX PARTS OUT 파일.bin"""
import sys, os, pickle, json, struct, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from scipy.spatial import cKDTree

UNI = ['jersey', 'pants', 'belt', 'socks']
GEAR = ['glove', 'mitt', 'first', 'cap', 'ucap', 'helmet', 'chelmet', 'umask', 'chest', 'leg', 'shoe', 'elbow', 'shin', 'bat']
# 방망이를 왼손(아래 손)에 쥔 자리: 손 로컬 좌표
_ga = np.radians(24)
BAT_Y = np.array([-np.cos(_ga), np.sin(_ga), 0])
BAT_P = np.array([0, 0.082, 0.030]) - BAT_Y * 0.075


DENS = dict(glove=2.3, mitt=1.5, first=1.5, cap=1.0, ucap=0.65, helmet=0.85, chelmet=0.75, umask=0.6, chest=0.6, leg=0.55, shoe=1.0, elbow=0.7, shin=0.55, bat=1.1)


def load(parts, names):
    out = {}
    for n in names:
        if n == 'bat':
            import gear
            v, F, uv, FU = gear.bat(18)
            f = np.array([[q[0], q[1], q[2]] for q in F] + [[q[0], q[2], q[3]] for q in F])
            keep = np.linalg.norm(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]), axis=1) > 1e-10
            f = f[keep]
            key = {}
            m = np.array([key.setdefault(tuple(np.round(p, 6)), len(key)) for p in v])
            vv = np.zeros((len(key), 3))
            vv[m] = v
            from parts import tri_normals
            out[n] = dict(v=vv, f=m[f], fu=f, uv=uv, n=tri_normals(vv, m[f]), dens=1.15, lab=np.zeros(len(f), int))
        else:
            z = np.load(f'{parts}/{n}.npz', allow_pickle=True)
            out[n] = {k: z[k] for k in z.files}
            out[n].setdefault('lab', np.zeros(len(out[n]['f']), int))
    return out


def do_pack(ctx, parts, out):
    from pack import pack
    for name, ns in (('uniform', UNI), ('gear', GEAR)):
        ps = load(parts, ns)
        r, sc, fill = pack([(p['fu'], p['uv'], DENS.get(n, float(p['dens']))) for n, p in ps.items()])
        np.savez(f'{out}/uv_{name}.npz', sc=sc, **{n: q for n, q in zip(ps, r)})
        print(name, 'fill', round(fill, 3), 'px/m at 2048', round(sc * 2048))


def loop_dist(P, v, loops):
    """테두리 선까지 거리(촘촘히 찍은 점으로)"""
    pts = []
    for L in loops:
        q = v[np.append(L, L[0])]
        for a, b in zip(q[:-1], q[1:]):
            n = max(2, int(np.linalg.norm(b - a) / 0.0012))
            pts.append(a + (b - a) * np.linspace(0, 1, n)[:, None])
    return cKDTree(np.vstack(pts)).query(P)[0]


def vertex_ao(tris, v, n, others, dist=0.22, rays=72):
    """점마다 반구로 광선을 쏴 가려진 정도"""
    import bpy
    from mathutils.bvhtree import BVHTree
    from mathutils import Vector
    V, F, o = [], [], 0
    for ov, of in others:
        V += [tuple(p) for p in ov]
        F += [tuple(int(i) + o for i in f) for f in of]
        o += len(ov)
    T = BVHTree.FromPolygons(V, F)
    r = np.random.RandomState(1)
    k = np.arange(rays) + 0.5
    ph, ct = 2 * np.pi * k * 0.61803, np.sqrt(1 - k / rays)
    st = np.sqrt(1 - ct ** 2)
    H = np.stack([st * np.cos(ph), st * np.sin(ph), ct], 1)
    ao = np.zeros(len(v))
    for i in range(len(v)):
        z = n[i]
        if z @ z < 0.5:
            ao[i] = 1
            continue
        a = np.cross(z, [0, 0, 1.0] if abs(z[2]) < 0.9 else [1.0, 0, 0])
        a /= np.linalg.norm(a)
        b = np.cross(z, a)
        D = H @ np.stack([a, b, z])
        p = Vector(v[i] + z * 0.0025)
        s = 0
        for d in D:
            h = T.ray_cast(p, Vector(d), dist)
            if h[0] is not None:
                s += (1 - h[3] / dist) ** 0.6
        ao[i] = 1 - s / rays
    return ao


def half(I, k):
    """알파는 투명도가 아니라 가중치라서 네 채널을 따로 줄임"""
    from PIL import Image
    return Image.merge('RGBA', [c.resize((I.width // k, I.height // k), Image.BOX) for c in I.split()])


def finish(A, vn, v, uv, R, mpp, out, size, gain=1.0):
    """칠한 결과 → 그림 두 장(색+주색, 노멀·거칠기·보조색)"""
    from PIL import Image
    from paint import bake_normal, blend_normals, lin2srgb
    n1 = bake_normal(A, v, uv, R['nrm'], vn)
    n1 = np.c_[np.clip((n1[:, :2] - 0.5) * gain + 0.5, 0, 1), n1[:, 2]]
    H = A.image(R['h'].astype(np.float32))
    M = A.image(mpp.astype(np.float32))
    from scipy import ndimage as ndi
    gx = ndi.sobel(H, axis=1) / 8 / np.maximum(M, 1e-6)
    gy = ndi.sobel(H, axis=0) / 8 / np.maximum(M, 1e-6)
    n2 = np.stack([-gx, gy, np.ones_like(gx)], -1)[A.yy, A.xx]
    n2 /= np.linalg.norm(n2, axis=1, keepdims=True)
    n = blend_normals(n1, n2 * 0.5 + 0.5)
    q = lambda a: np.clip(a * 255 + 0.5, 0, 255).astype(np.uint8)
    col = lin2srgb(np.clip(R['col'], 0, 1) * R['ao'][:, None])
    a = q(A.image(np.c_[col, R['tm']]))
    b = q(A.image(np.c_[n[:, :2], R['ro'], R['ta']]))
    for im, nm, ql in ((a, 'c', 90), (b, 'n', 92)):
        Image.fromarray(im, 'RGBA').save(f'{out}_{nm}.png')
        I = Image.fromarray(im, 'RGBA')
        I.save(f'{out}_{nm}_{size}.webp', quality=ql, method=4, exact=True, alpha_quality=90)
        half(I, 2).save(f'{out}_{nm}_{size // 2}.webp', quality=ql, method=4, exact=True, alpha_quality=90)
        print(f'{out}_{nm}', os.path.getsize(f'{out}_{nm}_{size}.webp') // 1024, 'KB', os.path.getsize(f'{out}_{nm}_{size // 2}.webp') // 1024, 'KB')


def concat(ps, uvs):
    v, n, uv, F, FU, pid, lab, o, ou = [], [], [], [], [], [], [], 0, 0
    for k, (nm, p) in enumerate(ps.items()):
        F.append(p['f'] + o)
        FU.append(p['fu'] + ou)
        v.append(p['v'])
        n.append(p['n'])
        uv.append(uvs[nm])
        pid.append(np.full(len(p['f']), k))
        lab.append(p['lab'])
        o += len(p['v'])
        ou += len(uvs[nm])
    return (np.vstack(v), np.vstack(n), np.vstack(uv), np.vstack(F), np.vstack(FU), np.concatenate(pid), np.concatenate(lab))


_G = {}


def _job(a):
    nm, i0, i1 = a
    import kit, parts as pt, gear
    P, N, tri, D, ps = _G['P'][i0:i1], _G['N'][i0:i1], _G['tri'][i0:i1], _G['D'], _G['ps']
    H = gear.Head.__new__(gear.Head)
    H.__dict__.update(D['H'])
    p = ps[nm]
    lab = p['lab'][tri]
    if nm == 'bat':
        return kit.paint_bat(P, N)
    if nm == 'belt':
        return kit.paint_belt(P, N, lab, D)
    if nm == 'socks':
        return kit.paint_socks(P, N)
    if nm in ('jersey', 'pants'):
        ao = p['ao']
        L = [l for l in p['loops']]
        z = [p['v'][l][:, 2].mean() for l in L]
        w = [len(l) for l in L]
        if nm == 'jersey':
            order = np.argsort(z)                             # 아래 단, 소매 둘, 목
            neck = L[order[-1]]
            sl = [L[i] for i in order if abs(p['v'][L[i]][:, 0].mean()) > 0.15]
            R = kit.paint_jersey(P, N, lab, D, loop_dist(P, p['v'], [neck]), loop_dist(P, p['v'], sl))
        else:
            hem = [l for l, q in zip(L, z) if q < 0.4]
            R = kit.paint_pants(P, N, lab, D, loop_dist(P, p['v'], hem))
        hv, hf = p['hi_v'], p['hi_f']
        ht = np.vstack([hf[:, [0, 1, 2]], hf[:, [0, 2, 3]]])
        R['nrm'] = kit.hi_normals(P, N, hv, pt.tri_normals(hv, ht))
        T = cKDTree(p['v'])
        d, i = T.query(P, k=4)
        ww = 1 / (d + 1e-3)
        R['ao'] = 0.25 + 0.75 * (ao[i] * ww).sum(1) / ww.sum(1)
        return R
    if 'tube0' in p and len(p['f']) > int(p['tube0']):
        tb = tri >= int(p['tube0'])
        if tb.all():
            return kit.paint_tube(P, N)
        if tb.any():
            a = _part(nm, P[~tb], N[~tb], D, H)
            b = kit.paint_tube(P[tb], N[tb])
            out = {}
            for k in b:
                q = np.zeros((len(P),) + b[k].shape[1:])
                q[~tb], q[tb] = a[k], b[k]
                out[k] = q
            return out
    return _part(nm, P, N, D, H)


def _part(nm, P, N, D, H):
    import kit, parts as pt, gear
    fn = pt.shapes(nm, D)
    if nm == 'glove':
        R = kit.paint_leather(P, N, fn, fn.full, '9C5B2B', '4A2410', 'CDA56C', '5E3216', nm)
    elif nm == 'mitt':
        R = kit.paint_leather(P, N, fn, fn.full, '5A2C16', '2A130A', 'C99A5C', '3A1C0E', nm)
    elif nm == 'first':
        R = kit.paint_leather(P, N, fn, fn.full, '2B2A2C', '121213', 'B98A55', '1A1A1B', nm)
    elif nm in ('cap', 'ucap'):
        R = kit.paint_cap(P, N, fn, H, nm == 'ucap')
    elif nm == 'helmet':
        R = kit.paint_helmet(P, N, fn, H, D['ear'])
    elif nm == 'chelmet':
        R = kit.paint_chelmet(P, N, fn, H)
    elif nm == 'umask':
        R = kit.paint_umask(P, N, fn)
    elif nm == 'chest':
        R = kit.paint_chest(P, N, fn)
    elif nm == 'shoe':
        R = kit.paint_shoe(P, N, fn)
    elif nm in ('leg', 'shin'):
        R = kit.paint_plate(P, N, fn, gear.Surf(D['pv'], D['pn']), nm)
    elif nm == 'elbow':
        u = D['used']
        R = kit.paint_plate(P, N, fn, gear.Surf(D['v'][u], D['n'][u]), nm)
    return R


def do_paint(which, ctx, parts, out, size):
    from paint import Atlas
    t0 = time.time()
    D = pickle.load(open(ctx, 'rb'))
    if which == 'skin':
        return paint_skin(D, parts, out, size)
    ps = load(parts, UNI if which == 'uniform' else GEAR)
    uvs = np.load(f'{out}/uv_{which}.npz')
    if which == 'uniform':
        fl = np.load(f'{parts}/flesh.npz')
        oth = [(fl['v'], fl['f']), (ps['jersey']['v'], ps['jersey']['f']), (ps['pants']['v'], ps['pants']['f'])]
        for k in ('jersey', 'pants'):
            ps[k]['ao'] = vertex_ao(None, ps[k]['v'], ps[k]['n'], oth, rays=40)
        print('ao', round(time.time() - t0, 1))
    v, n, uv, F, FU, pid, lab = concat(ps, uvs)
    A = Atlas([tuple(f) for f in F], [tuple(f) for f in FU], uv, size)
    print('atlas', len(A.tt), round(time.time() - t0, 1))
    P, N, mpp = A.attr(v), A.attr(n), A.scale(v, uv)
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    # 부품 순서로 줄 세워 나눠 칠하기
    pt = pid[A.tt]
    order = np.argsort(pt, kind='stable')
    st = np.concatenate([[0], np.cumsum([len(p['f']) for p in ps.values()])])
    _G.update(P=P[order], N=N[order], tri=(A.tt - st[pt])[order], D=D, ps=ps)
    cnt = np.bincount(pt, minlength=len(ps))
    off = np.concatenate([[0], np.cumsum(cnt)])
    jobs = []
    for k, nm in enumerate(ps):
        for a in range(off[k], off[k + 1], 160000):
            jobs.append((nm, a, min(a + 160000, off[k + 1])))
    import multiprocessing as mp
    with mp.get_context('fork').Pool(4) as pool:
        rs = pool.map(_job, jobs, chunksize=1)
    print('painted', round(time.time() - t0, 1))
    R = {}
    for k in ('col', 'tm', 'ta', 'ro', 'h', 'nrm', 'ao'):
        q = np.concatenate([r[k] for r in rs])
        z = np.empty_like(q)
        z[order] = q
        R[k] = z
    finish(A, n, v, uv, R, mpp, f'{out}/{which}', size, 1.45 if which == 'uniform' else 1.0)
    print('done', round(time.time() - t0, 1))


def paint_skin(D, parts, out, size):
    import mh, rig, faces, skin
    from paint import lin2srgb, mix, hexc, srgb2lin
    from PIL import Image
    t0 = time.time()
    z = np.load(f'{parts}/flesh.npz')
    B = mh.Body(faces.targets(0), target_height=1.83)
    bones, W = rig.build(B)
    ix = {b['name']: i for i, b in enumerate(bones)}
    import flesh
    fc = {'head': z['head_faces'], 'arm_l': z['arm_faces']}
    R = skin.paint(B, fc, z['new'], bones, ix, size, (flesh.NA, flesh.NZ))
    A = R['A']
    print('skin painted', round(time.time() - t0, 1), len(A.tt))
    ja, pa = (np.load(f'{parts}/{k}.npz', allow_pickle=True) for k in ('jersey', 'pants'))
    sk = z['lab'] < 3
    oth = [(z['v'], z['f'][sk])]
    vi = np.unique(A.F)
    ao = np.ones(len(B.v))
    ao[vi] = vertex_ao(None, B.v[vi], R['vn'][vi], oth, dist=0.12, rays=40)
    a = A.attr(ao)[:, 0]
    a = np.clip(0.15 + 0.85 * a, 0, 1)
    # 가려진 곳은 붉은 기가 도는 그늘
    col = R['col'] * (a[:, None] ** np.array([0.75, 1.05, 1.15]))
    print('ao', round(time.time() - t0, 1))
    n = A.normal_from_height(R['H'], R['mpp'], 1.0)[A.yy, A.xx]
    q = lambda a: np.clip(a * 255 + 0.5, 0, 255).astype(np.uint8)
    im1 = q(A.image(np.c_[lin2srgb(np.clip(col, 0, 1)), R['t']]))
    im2 = q(A.image(np.c_[n[:, :2], R['ro'], R['sss']]))
    # 눈알 그림을 제자리에
    skin.eye_texture(f'{out}/eye.png', 256)
    e = np.asarray(Image.open(f'{out}/eye.png').convert('RGB'))
    eu = z['eye_uv']
    M = np.stack([eu[1] - eu[0], eu[3] - eu[0]], 1)
    lo, hi = eu.min(0), eu.max(0)
    x0, x1 = int(lo[0] * size), int(np.ceil(hi[0] * size))
    y0, y1 = int((1 - hi[1]) * size), int(np.ceil((1 - lo[1]) * size))
    X, Y = np.meshgrid(np.arange(x0, x1) + 0.5, np.arange(y0, y1) + 0.5)
    q2 = np.linalg.solve(M, np.stack([X / size - eu[0][0], 1 - Y / size - eu[0][1]]).reshape(2, -1)).reshape(2, *X.shape)
    ok = (q2 > -0.02).all(0) & (q2 < 1.02).all(0)
    s = e.shape[0]
    ex = np.clip((q2[0] * s).astype(int), 0, s - 1)
    ey = np.clip(((1 - q2[1]) * s).astype(int), 0, s - 1)
    im1[y0:y1, x0:x1][ok] = np.c_[e[ey[ok], ex[ok]], np.full(ok.sum(), 0)]
    im2[y0:y1, x0:x1][ok] = [128, 128, 14, 0]
    for im, nm in ((im1, 'c'), (im2, 'n')):
        I = Image.fromarray(im, 'RGBA')
        I.save(f'{out}/skin_{nm}.png')
        for k in (1, 2):
            J = I if k == 1 else half(I, 2)
            J.save(f'{out}/skin_{nm}_{size // k}.webp', quality=91, method=4, exact=True, alpha_quality=90)
        print('skin', nm, os.path.getsize(f'{out}/skin_{nm}_{size}.webp') // 1024, 'KB', os.path.getsize(f'{out}/skin_{nm}_{size // 2}.webp') // 1024, 'KB')
    print('done', round(time.time() - t0, 1))


# ── 내보내기 ────────────────────────────────────────────
def limit4(W):
    """점마다 뼈 네 개까지, 0..255 정수 가중치"""
    j = np.argsort(-W, 1)[:, :4]
    w = np.take_along_axis(W, j, 1)
    w /= np.maximum(w.sum(1, keepdims=True), 1e-9)
    q = np.floor(w * 255 + 0.5).astype(int)
    q[:, 0] += 255 - q.sum(1)
    j = np.where(q > 0, j, 0)
    return j.astype(np.uint8), q.astype(np.uint8)


def one(D, *names):
    W = np.zeros(D['W'].shape[1])
    for n, w in names:
        W[D['ix'][n]] = w
    return W


def sm(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def gear_weights(nm, v, D):
    """장비 가중치. v: 기본 자세의 몸 좌표(글러브·방망이는 손 로컬)"""
    ix, b = D['ix'], D['bones']
    n = len(v)
    W = np.zeros((n, D['W'].shape[1]))
    if nm in ('cap', 'ucap', 'helmet', 'chelmet', 'umask'):
        W[:, ix['head']] = 1
    elif nm in ('bat',):
        W[:, ix['hand_l']] = 1
    elif nm in ('glove', 'mitt', 'first'):
        x, y, z = v.T
        # 손가락 쪽은 손가락 뼈를 조금 따라 움직여 글러브가 오므라듦
        k = sm(y, 0.095, 0.185) * (0.62 if nm == 'glove' else 0.42)
        th = sm(-x, 0.052, 0.095) * sm(y, 0.02, 0.09)
        c = np.array([-0.045, -0.005, 0.036, 0.078])
        d = np.exp(-((x[:, None] - c) / 0.020) ** 2) + 1e-6
        d /= d.sum(1, keepdims=True)
        for i, f in enumerate(('index', 'middle', 'ring', 'pinky')):
            W[:, ix[f'{f}1_l']] += k * (1 - th) * d[:, i] * 0.55
            W[:, ix[f'{f}2_l']] += k * (1 - th) * d[:, i] * 0.45
        W[:, ix['thumb1_l']] += th * (0.50 if nm == 'glove' else 0.36)
        W[:, ix['thumb2_l']] += th * (0.25 if nm == 'glove' else 0.18)
        W[:, ix['hand_l']] = 1 - W.sum(1)
    elif nm == 'chest':
        u = D['used']
        T = cKDTree(D['v'][u])
        d, i = T.query(v, k=10)
        w = 1 / (d + 0.02) ** 2
        w /= w.sum(1, keepdims=True)
        B = (D['W'][u][i] * w[..., None]).sum(1)
        for k in ('pelvis', 'spine1', 'spine2', 'chest'):
            W[:, ix[k]] = B[:, ix[k]]
        W[:, ix['chest']] += 0.12
        W /= W.sum(1, keepdims=True)
    elif nm == 'leg':
        kn, an = b['shin_l']['head'], b['foot_l']['head']
        ax = (an - kn) / np.linalg.norm(an - kn)
        t = (v - kn) @ ax
        k = 1 - sm(t, -0.085, -0.055)                              # 위쪽 무릎 판은 허벅지 쪽
        k2 = (1 - sm(t, 0.0, 0.05)) * (1 - k)
        W[:, ix['thigh_tw_l']] = 0.62 * k + 0.35 * k2
        W[:, ix['shin_l']] = 1 - W[:, ix['thigh_tw_l']]
    elif nm == 'shoe':
        k = sm(-v[:, 1], 0.105, 0.150)
        W[:, ix['ball_l']] = k
        W[:, ix['foot_l']] = 1 - k
    elif nm == 'elbow':
        W[:, ix['uparm_tw_l']] = 0.5
        W[:, ix['fore_l']] = 0.5
    elif nm == 'shin':
        W[:, ix['shin_l']] = 1
    return W


def decal(nm, p, v, vi, D, H):
    """점마다 (구역, u, v): 1 앞판 글씨, 2 등번호, 3 모자 로고, 4 소매 패치"""
    n = len(v)
    reg, q = np.zeros(n), np.zeros((n, 2))
    x, y, z = v.T
    if nm == 'jersey':
        lab = vi
        reg = np.select([lab == 0, lab == 1, lab >= 2], [1, 2, 4], 0).astype(float)
        q[:, 0] = np.where(lab == 0, x / 0.52 + 0.5, 0.5 - x / 0.46)
        q[:, 1] = np.where(lab == 0, (z - 1.170) / 0.26, (z - 1.040) / 0.46)
        for k, s in ((2, 'l'), (3, 'r')):
            sh, el = D['bones'][f'uparm_{s}']['head'], D['bones'][f'fore_{s}']['head']
            d = (el - sh) / np.linalg.norm(el - sh)
            o = np.array([0, 0, 1.0]) - d[2] * d + np.array([(1 if s == 'l' else -1) * 0.35, 0, 0])
            o -= (o @ d) * d
            o /= np.linalg.norm(o)
            r = np.cross(o, -d)                                      # 밖에서 봤을 때 오른쪽
            c = sh + d * 0.135
            m = lab == k
            w = (v[m] - c)
            ang = np.arctan2(w @ r, w @ o)
            q[m, 0] = ang * 0.075 / 0.085 + 0.5
            q[m, 1] = -(w @ d) / 0.085 + 0.5
    elif nm in ('cap', 'helmet'):
        reg = np.where(y < H.cy, 3.0, 0)
        zc = 1.8075 if nm == 'cap' else 1.8110
        q[:, 0] = x / (0.115 if nm == 'cap' else 0.105) + 0.5
        q[:, 1] = (z - zc) / (0.086 if nm == 'cap' else 0.079) + 0.5
    return reg, q


def lods(nm, p, uv, ratios):
    """[(v, f, uv, fu)] — 0단계는 그대로, 나머지는 Blender로 줄임"""
    import bpy
    import bl
    from parts import read, only
    out = [(p['v'], p['f'], uv, p['fu'])]
    for r in ratios:
        bl.reset()
        ob = bl.mesh_obj('m', p['v'], p['f'], uv, p['fu'])
        only(ob)
        m = ob.modifiers.new('d', 'DECIMATE')
        m.ratio = r
        bpy.ops.object.modifier_apply(modifier='d')
        out.append(read(ob))
    return out


def do_export(ctx, parts, tex, out):
    import gear
    from parts import tri_normals
    D = pickle.load(open(ctx, 'rb'))
    H = gear.Head.__new__(gear.Head)
    H.__dict__.update(D['H'])
    ix, bones = D['ix'], list(D['bones'].values())
    blob = bytearray()

    def put(a):
        while len(blob) % 4:
            blob.append(0)
        o = len(blob)
        blob.extend(np.ascontiguousarray(a).tobytes())
        return o
    from scipy.spatial.transform import Rotation as Rot
    head = {'bones': [dict(n=b['name'], p=(ix[b['parent']] if b['parent'] else -1), h=np.round(b['head'], 5).tolist(), q=np.round(Rot.from_matrix(b['R']).as_quat(), 6).tolist()) for b in bones], 'parts': {}}
    ps = {**load(parts, UNI), **load(parts, GEAR)}
    uvs = {}
    for k in ('uniform', 'gear'):
        z = np.load(f'{tex}/uv_{k}.npz')
        uvs.update({n: z[n] for n in z.files if n != 'sc'})
    fz = np.load(f'{parts}/flesh.npz')
    fl = {k: fz[k] for k in fz.files}
    lab = fl['lab']
    sk = {}
    for nm, ls in (('head', (0, 3)), ('arm_l', (1,)), ('arm_r', (2,))):
        m = np.isin(lab, ls)
        sk[nm] = dict(v=fl['v'], f=fl['f'][m], fu=fl['fu'][m], lab=lab[m], W=fl['W'], n=fl['n'])
        uvs[nm] = fl['uv']
        ps[nm] = sk[nm]
    hb = D['bones']['hand_l']
    tot = [0, 0, 0]
    for nm, p in ps.items():
        atlas = 'skin' if nm in sk else ('uniform' if nm in UNI else 'gear')
        R = (0.34, 0.11) if atlas != 'skin' else (0.30, 0.075)
        if nm in ('belt', 'socks'):
            R = (0.5, 0.2)
        L = []
        base_v = p['v']
        used0 = np.unique(p['f'])
        W0 = p['W'] if 'W' in p else gear_weights(nm, base_v, D)
        T = cKDTree(base_v[used0])
        for li, (v, f, uv, fu) in enumerate(lods(nm, p, uvs[nm], R)):
            n = p['n'] if li == 0 else tri_normals(v, f)
            if li == 0:
                W = W0
            else:
                d, i = T.query(v, k=3)
                w = 1 / (d + 1e-5)
                w /= w.sum(1, keepdims=True)
                W = (W0[used0][i] * w[..., None]).sum(1)
            lb = np.zeros(len(uv), int)
            if nm == 'jersey':
                # UV 점마다 조각 번호(앞·뒤·소매)
                if li == 0:
                    lb[fu.ravel()] = np.repeat(p['lab'], 3)
                    T2 = cKDTree(uv)
                    lb0 = lb
                else:
                    lb = lb0[T2.query(uv)[1]]
            key = f.astype(np.int64) * 1000003 + fu
            u, inv = np.unique(key.ravel(), return_inverse=True)
            first = np.zeros(len(u), int)
            first[inv] = np.arange(len(inv))
            vi, ui = f.ravel()[first], fu.ravel()[first]
            idx = inv.reshape(-1, 3)
            P, N, U = v[vi], n[vi], uv[ui]
            reg, dq = decal(nm, p, P, lb[ui], D, H)
            if nm in ('glove', 'mitt', 'first', 'bat'):             # 손 로컬 → 기본 자세
                if nm == 'bat':
                    ux = np.cross(BAT_Y, [0, 0, 1.0])
                    M = np.stack([ux, BAT_Y, np.cross(ux, BAT_Y)], 1)
                    P, N = P @ M.T + BAT_P, N @ M.T
                P, N = P @ hb['R'].T + hb['head'], N @ hb['R'].T
            J, WW = limit4(W[vi])
            e = dict(nv=len(P), ni=int(idx.size), pos=put(np.round(P / 2.2 * 32767).astype('<i2')), nor=put(np.round(np.clip(N, -1, 1) * 127).astype('i1')),
                     uv=put(np.round(np.clip(U, 0, 1) * 65535).astype('<u2')), ji=put(J), jw=put(WW), idx=put(idx.astype('<u2').ravel()))
            if reg.any():
                e['reg'] = put(reg.astype(np.uint8))
                e['dq'] = put(np.round(np.clip(dq, -7.9, 7.9) * 4096).astype('<i2'))
            if nm == 'head':
                mk = [k for k in fl if k.startswith('m_')]
                M = {}
                for k in mk:
                    if li == 2 or (li == 1 and not k.startswith('m_face')):
                        continue
                    if li == 0:
                        dm = fl[k][vi]
                    else:
                        d, i = T.query(v[vi], k=3)
                        w = 1 / (d + 1e-5)
                        w /= w.sum(1, keepdims=True)
                        dm = (fl[k][used0][i] * w[..., None]).sum(1)
                    M[k[2:]] = put(np.round(np.clip(dm / 0.06, -1, 1) * 32767).astype('<i2'))
                e['morph'] = M
            L.append(e)
            tot[li] += len(f)
        head['parts'][nm] = dict(atlas=atlas, lod=L)
        print(nm, atlas, [(e['nv'], e['ni'] // 3) for e in L])
    h = json.dumps(head, separators=(',', ':')).encode()
    h += b' ' * (-len(h) % 4)
    with open(out, 'wb') as fh:
        fh.write(b'BBPL' + struct.pack('<I', len(h)) + h + bytes(blob))
    print('tris', tot, 'bytes', os.path.getsize(out))


if __name__ == '__main__':
    a = sys.argv[1:]
    if a[0] == 'pack':
        do_pack(*a[1:4])
    elif a[0] == 'paint':
        do_paint(a[1], a[2], a[3], a[4], int(a[5]) if len(a) > 5 else 2048)
    elif a[0] == 'export':
        do_export(*a[1:5])
