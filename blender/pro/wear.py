"""옷 조각: 시뮬레이션한 상의·바지에 재단선(솔기)을 넣어 UV를 펴고, 벨트·양말을 만든다.
python3 wear.py jersey|pants|belt|socks ctx.pkl 상의.npz 바지.npz out.npz"""
import sys, os, pickle
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np
import bl
from parts import read, only, tri_normals


def unwrap(v, polys, seam):
    """seam: 재단선 모서리 집합 → 삼각형 메시와 UV(미터)"""
    bl.reset()
    ob = bl.mesh_obj('w', v, polys)
    me = ob.data
    me.uv_layers.new(name='UVMap')
    for e in me.edges:
        e.use_seam = tuple(sorted(e.vertices)) in seam
    only(ob)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.unwrap(method='ANGLE_BASED', margin=0.0)
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode='OBJECT')
    vv, f, uv, fu = read(ob)
    a, b = uv[fu[:, 1]] - uv[fu[:, 0]], uv[fu[:, 2]] - uv[fu[:, 0]]
    A3 = np.linalg.norm(np.cross(vv[f[:, 1]] - vv[f[:, 0]], vv[f[:, 2]] - vv[f[:, 0]]), axis=1).sum()
    uv = uv * np.sqrt(A3 / np.abs(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]).sum())
    # 삼각형 → 원래 면 번호
    src = np.empty(len(me.loop_triangles), np.int32)
    me.loop_triangles.foreach_get('polygon_index', src)
    return f, uv, fu, src


def edges(polys):
    E = {}
    for k, p in enumerate(polys):
        for i in range(len(p)):
            E.setdefault(tuple(sorted((int(p[i]), int(p[(i + 1) % len(p)])))), []).append(k)
    return E


def loops_of(E):
    """테두리(한 면에만 닿은 모서리) 점 순서"""
    nb = {}
    for (a, b), fs in E.items():
        if len(fs) == 1:
            nb.setdefault(a, []).append(b)
            nb.setdefault(b, []).append(a)
    seen, out = set(), []
    for s in nb:
        if s in seen:
            continue
        L, p, c = [s], None, s
        seen.add(s)
        while True:
            q = [x for x in nb[c] if x != p and x not in seen]
            if not q:
                break
            p, c = c, q[0]
            seen.add(c)
            L.append(c)
        out.append(L)
    return out


def body_weights(D, v, polys, k=8, it=4, mask=None):
    """가까운 몸 점의 가중치를 받아 천 위에서 부드럽게"""
    from scipy.spatial import cKDTree
    u = D['used'] if mask is None else D['used'][mask]
    T = cKDTree(D['v'][u])
    d, i = T.query(v, k=k)
    w = 1 / (d + 0.004) ** 2
    w /= w.sum(1, keepdims=True)
    W = (D['W'][u][i] * w[..., None]).sum(1)
    E = np.array(list(edges(polys).keys()))
    deg = np.bincount(E.ravel(), minlength=len(v)).astype(float)
    for _ in range(it):
        s = np.zeros_like(W)
        np.add.at(s, E[:, 0], W[E[:, 1]])
        np.add.at(s, E[:, 1], W[E[:, 0]])
        W = np.where(deg[:, None] > 0, W * 0.5 + 0.5 * s / np.maximum(deg, 1)[:, None], W)
    return W / W.sum(1, keepdims=True)


def jersey(D, z):
    v = z['lo_v'].copy()
    polys = [list(map(int, p)) for p in z['lo_poly']]
    hi_v, hi_f = z['hi_v'].copy(), z['hi_f']
    b = D['bones']
    zb = b['pelvis']['head'][2] + 0.060                          # 벨트 윗선
    # 벨트 안으로 들어가는 곳은 몸에 붙임
    from scipy.spatial import cKDTree
    u = D['used']
    T = cKDTree(D['v'][u])

    def tuck(p):
        k = np.clip((zb + 0.008 - p[:, 2]) / 0.014, 0, 1)
        i = np.nonzero(k > 0)[0]
        if len(i) == 0:
            return p
        d, j = T.query(p[i], k=4)
        w = 1 / (d + 1e-4)
        w /= w.sum(1, keepdims=True)
        q = (D['v'][u][j] * w[..., None]).sum(1)
        n = (D['n'][u][j] * w[..., None]).sum(1)
        h = ((p[i] - q) * n).sum(1)
        p = p.copy()
        p[i] -= n * (np.maximum(h - 0.0015, 0) * k[i])[:, None]
        return p
    v, hi_v = tuck(v), tuck(hi_v)
    polys = [p for p in polys if max(v[i, 2] for i in p) > zb - 0.022]
    c = np.array([v[p].mean(0) for p in polys])
    lab = np.where(c[:, 1] < 0.012, 0, 1)                        # 0 앞판, 1 뒤판
    Wv = body_weights(D, v, polys)
    ix = D['ix']
    th = np.zeros(len(c))
    for k, s in ((2, 'l'), (3, 'r')):
        sh, el = b[f'uparm_{s}']['head'], b[f'fore_{s}']['head']
        sg = 1 if s == 'l' else -1
        d = (el - sh) / np.linalg.norm(el - sh)
        pn = d + np.array([sg * 0.55, 0, 0])                       # 진동선(어깨 솔기) 평면
        pn /= np.linalg.norm(pn)
        t = (c - (sh + d * 0.012)) @ pn
        aw = Wv[:, [ix[n + s] for n in ('uparm_', 'uparm_tw_', 'fore_')]].sum(1)
        m = (t > 0) & (c[:, 0] * sg > 0.12) & (np.array([aw[p].mean() for p in polys]) > 0.42)
        lab[m] = k
        q = c - sh
        r = q - (q @ d)[:, None] * d
        up = np.array([0, 0, 1.0]) - d[2] * d
        up /= np.linalg.norm(up)
        fr = np.cross(d, up)
        th[m] = np.arctan2(r[m] @ fr, r[m] @ up)                    # 0 위, ±180° 겨드랑이 쪽
    E = edges(polys)
    seam = set()
    for e, fs in E.items():
        if len(fs) == 2:
            a, q = fs
            if lab[a] != lab[q] or (lab[a] >= 2 and abs(th[a] - th[q]) > np.pi):
                seam.add(e)
    f, uv, fu, src = unwrap(v, polys, seam)
    W = body_weights(D, v, polys)
    return dict(v=v, f=f, uv=uv, fu=fu, n=tri_normals(v, f), lab=lab[src], W=W, hi_v=hi_v, hi_f=hi_f, seam=np.array(sorted(seam)),
                loops=np.array([np.array(l) for l in loops_of(E)] + [None], dtype=object)[:-1], dens=1.0, polys=np.array([np.array(p) for p in polys], dtype=object))


def pants(D, z):
    v = z['lo_v'].copy()
    polys = [list(map(int, p)) for p in z['lo_poly']]
    b = D['bones']
    c = np.array([v[p].mean(0) for p in polys])
    lab = np.where(c[:, 0] > 0, 0, 1)
    th = np.zeros(len(c))
    for k, s in ((0, 'l'), (1, 'r')):
        sg = 1 if s == 'l' else -1
        hp, kn, an = (b[f'{n}_{s}']['head'] for n in ('thigh', 'shin', 'foot'))
        zz = c[:, 2]
        ax = np.stack([np.interp(zz, [an[2], kn[2], hp[2]], [an[i], kn[i], hp[i]]) for i in (0, 1)], 1)
        m = lab == k
        th[m] = np.arctan2(c[m, 1] - ax[m, 1], (c[m, 0] - ax[m, 0]) * sg)  # 0 바깥, ±180° 안쪽
    E = edges(polys)
    seam = set()
    cz = b['thigh_l']['head'][2] - 0.02
    for e, fs in E.items():
        if len(fs) == 2:
            a, q = fs
            if lab[a] != lab[q] or (abs(th[a] - th[q]) > np.pi and min(c[a][2], c[q][2]) < cz):
                seam.add(e)
    f, uv, fu, src = unwrap(v, polys, seam)
    W = body_weights(D, v, polys, it=3)
    return dict(v=v, f=f, uv=uv, fu=fu, n=tri_normals(v, f), lab=lab[src], W=W, hi_v=z['hi_v'], hi_f=z['hi_f'], seam=np.array(sorted(seam)),
                loops=np.array([np.array(l) for l in loops_of(E)] + [None], dtype=object)[:-1], dens=0.85, polys=np.array([np.array(p) for p in polys], dtype=object))


def waist_ring(D, z, zs, n=56, off=0.003):
    """바지 윗부분을 두르는 고리의 반지름(각도·높이별)"""
    from mathutils.bvhtree import BVHTree
    from mathutils import Vector
    T = BVHTree.FromPolygons([tuple(p) for p in z['hi_v']], [tuple(map(int, f)) for f in z['hi_f']])
    cy = D['bones']['pelvis']['head'][1]
    R = np.zeros((len(zs), n))
    for i, zz in enumerate(zs):
        for k in range(n):
            a = 2 * np.pi * k / n
            d = Vector((np.sin(a), -np.cos(a), 0))
            best = 0
            for dz in (-0.006, 0, 0.006):
                h = T.ray_cast(Vector((0, cy, min(zz + dz, 1.044))) + d * 0.35, -d)
                if h[0] is not None:
                    best = max(best, 0.35 - h[3])
            R[i, k] = best
    R = np.where(R > 0, R, R.max(0, keepdims=True))
    for _ in range(3):
        R = np.maximum(R, (np.roll(R, 1, 1) + np.roll(R, -1, 1)) / 2)
    R = (np.roll(R, 1, 1) + np.roll(R, -1, 1) + 2 * R) / 4
    return R + off, cy


def belt(D, zp):
    top = D['bones']['pelvis']['head'][2] + 0.0600
    n = 56
    z0, z1 = top - 0.0405, top + 0.0010
    R, cy = waist_ring(D, zp, [z0, z1], n)
    prof = [(0, -0.0010, z0 + 0.0005), (0, 0.0022, z0), (0, 0.0032, z0 + 0.004), (1, 0.0032, z1 - 0.004), (1, 0.0022, z1), (1, -0.0040, z1 - 0.0005)]
    s = np.array([0, 0.003, 0.008, 0.0375, 0.042, 0.048])
    V, F, UV = [], [], []
    per = (R[0] * 2 * np.pi / n).sum()
    m = len(prof)
    for k in range(n + 1):
        a = 2 * np.pi * (k % n) / n
        for j, (w, o, zz) in enumerate(prof):
            r = R[w][k % n] + o
            V.append((np.sin(a) * r, cy - np.cos(a) * r, zz))
            UV.append((k / n * per, s[j]))
    for k in range(n):
        for j in range(m - 1):
            a = k * m + j
            F.append((a, a + m, a + m + 1, a + 1))
    lab = [0] * len(F)

    def plate(a, w, h, zc, o0, o1, L, u0):
        """벨트 위에 얹는 판(버클·벨트 고리)"""
        rr = np.interp(np.degrees(a) % 360, np.arange(n + 1) * 360 / n, np.append(R[0], R[0][0]))
        c = np.array([np.sin(a), -np.cos(a), 0])
        t = np.array([np.cos(a), np.sin(a), 0])
        o = np.array([0, cy, zc]) + c * rr
        base = len(V)
        for d in (o0, o1):
            k = 1.0 if d == o0 else 0.94
            for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                V.append(tuple(o + c * d + t * sx * w / 2 * k + np.array([0, 0, sz * h / 2 * k])))
                UV.append((u0 + sx * w / 2 * k, 0.075 + sz * h / 2 * k + 0.0 * d))
        q = [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
        for f in q:
            F.append(tuple(base + i for i in f))
            lab.append(L)
    zc = (z0 + z1) / 2
    plate(0.0, 0.050, 0.040, zc, 0.001, 0.0072, 1, 0.03)               # 버클
    for a in (-58, -26, 26, 58, 118, 180, -118):
        plate(np.radians(a), 0.0105, 0.050, zc + 0.001, 0.001, 0.0056, 2, 0.09)
    v, F, uv = np.array(V), F, np.array(UV)
    f = np.array([[q[0], q[1], q[2]] for q in F] + [[q[0], q[2], q[3]] for q in F])
    lab = np.array(lab + lab)
    # 겹친 점 합치기(이음매 법선용)
    key = {}
    m2 = np.array([key.setdefault(tuple(np.round(p, 6)), len(key)) for p in v])
    vv = np.zeros((len(key), 3))
    vv[m2] = v
    n_ = tri_normals(vv, m2[f])
    W = np.zeros((len(vv), D['W'].shape[1]))
    W[:, D['ix']['pelvis']] = 1
    return dict(v=vv, f=m2[f], uv=uv, fu=f, n=n_, lab=lab, W=W, dens=1.0)


def socks(D, zp):
    v, n = D['v'], D['n']
    b = D['bones']
    fs = [f for f in D['fs'] if all(0.045 < v[i, 2] < 0.27 and abs(v[i, 0]) < 0.35 for i in f)]
    used = sorted({i for f in fs for i in f})
    m = {o: k for k, o in enumerate(used)}
    vv = v[used] + n[used] * 0.0028
    F = [[m[i] for i in f] for f in fs]
    # 원통으로 폄(다리마다), 좌우 같은 자리
    c = np.array([vv[f].mean(0) for f in F])
    V2, UV, FU = vv, [], []
    ix = {}
    for f, cc in zip(F, c):
        s = 'l' if cc[0] > 0 else 'r'
        sg = 1 if s == 'l' else -1
        kn, an = b[f'shin_{s}']['head'], b[f'foot_{s}']['head']
        q = []
        ang = []
        for i in f:
            p = vv[i]
            t = np.clip((p[2] - an[2]) / (kn[2] - an[2]), 0, 1)
            o = an + (kn - an) * t
            ang.append(np.arctan2((p[0] - o[0]) * sg, p[1] - o[1]))
        ang = np.array(ang)
        if ang.max() - ang.min() > np.pi:
            ang = np.where(ang < 0, ang + 2 * np.pi, ang)
        for i, a in zip(f, ang):
            key = (i, round(a, 4))
            if key not in ix:
                ix[key] = len(UV)
                UV.append((a * 0.045 + 0.3, vv[i, 2]))
            q.append(ix[key])
        FU.append(q)
    f = np.array([[q[0], q[1], q[2]] for q in F] + [[q[0], q[2], q[3]] for q in F if len(q) == 4])
    fu = np.array([[q[0], q[1], q[2]] for q in FU] + [[q[0], q[2], q[3]] for q in FU if len(q) == 4])
    return dict(v=vv, f=f, uv=np.array(UV), fu=fu, n=tri_normals(vv, f), lab=np.zeros(len(f), int), W=D['W'][used], dens=0.45)


if __name__ == '__main__':
    which, ctx, ja, pa, out = sys.argv[1:6]
    D = pickle.load(open(ctx, 'rb'))
    ja, pa = (dict(np.load(x, allow_pickle=True)) for x in (ja, pa))
    r = {'jersey': lambda: jersey(D, ja), 'pants': lambda: pants(D, pa), 'belt': lambda: belt(D, pa), 'socks': lambda: socks(D, pa)}[which]()
    np.savez(out, **r)
    print(which, 'tris', len(r['f']), 'verts', len(r['v']), 'uv', len(r['uv']), 'uv box', np.round(r['uv'].min(0), 2), np.round(r['uv'].max(0), 2))
