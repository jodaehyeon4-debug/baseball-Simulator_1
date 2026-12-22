"""장비 하나를 빚어 가벼운 메시 + UV로 만든다: python3 parts.py 이름 out.npz
결과: v, f(삼각형), uv, fu(모서리마다 UV 번호), n(점 법선), tube0(관 부분이 시작되는 면 번호)"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh, pickle
import numpy as np
import bl, sdf, gear, leather

SPEC = {  # 이름: (목표 삼각형 수, 텍스처 촘촘함)
    'glove': (3000, 1.5), 'mitt': (2400, 1.25), 'first': (2400, 1.15), 'cap': (1000, 1.1), 'ucap': (900, 0.8), 'helmet': (1700, 1.0),
    'chelmet': (1800, 0.85), 'umask': (1000, 0.8), 'chest': (1900, 0.8), 'leg': (1300, 0.75), 'shoe': (1500, 1.15), 'elbow': (420, 0.8), 'shin': (460, 0.7)}


def shapes(name, D):
    H = gear.Head.__new__(gear.Head)
    H.__dict__.update(D['H'])
    b = D['bones']
    if name == 'glove':
        f = lambda p: leather.fielder(p)[0]
        f.box = ((-0.185, -0.060, -0.075), (0.135, 0.300, 0.110), 0.0020)
        f.full = leather.fielder
        return f
    if name in ('mitt', 'first'):
        full = lambda p: leather.mitt(p, name == 'first')
        f = lambda p: full(p)[0]
        f.box = ((-0.160, -0.060, -0.080), (0.130, 0.300, 0.110), 0.0022)
        f.full = full
        return f
    if name == 'cap':
        return gear.cap(H)
    if name == 'ucap':
        return gear.cap(H, True)
    if name == 'helmet':
        return gear.helmet(H, D['ear'])
    if name == 'chelmet':
        return gear.catcher_helmet(H, D['ear'])
    if name == 'umask':
        return gear.ump_mask(H)
    if name == 'chest':
        return gear.chest(gear.Surf(D['jv'], D['jn']))
    if name == 'leg':
        return gear.leg_guard(gear.Surf(D['pv'], D['pn']), b['shin_l']['head'], b['foot_l']['head'])
    if name == 'shoe':
        return gear.Shoe()
    if name == 'elbow':
        u = D['used']
        return gear.elbow_guard(gear.Surf(D['v'][u], D['n'][u]), b['fore_l']['head'], b['fore_l']['R'][:, 1] * 0.5 + b['uparm_l']['R'][:, 1] * 0.5, (0.6, 0.75, 0.3))
    if name == 'shin':                                     # 타자 정강이 보호대(다리 보호대의 가벼운 판)
        return gear.shin_guard(gear.Surf(D['pv'], D['pn']), b['shin_l']['head'], b['foot_l']['head'])


def tri_normals(v, f):
    n = np.zeros_like(v)
    a = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    for k in range(3):
        np.add.at(n, f[:, k], a)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def read(ob):
    me = ob.data
    v = bl.verts(ob)
    me.calc_loop_triangles()
    t = np.empty(len(me.loop_triangles) * 3, np.int32)
    me.loop_triangles.foreach_get('loops', t)
    li = np.empty(len(me.loops), np.int32)
    me.loops.foreach_get('vertex_index', li)
    uv = np.empty(len(me.loops) * 2, np.float32)
    me.uv_layers.active.data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2).astype(float)
    t = t.reshape(-1, 3)
    f = li[t]
    q, inv = np.unique(np.concatenate([li[:, None], np.round(uv * 1e6).astype(np.int64)], 1), axis=0, return_inverse=True)
    inv = inv.ravel()
    first = np.zeros(len(q), int)
    first[inv] = np.arange(len(li))
    return v, f, uv[first], inv[t]


def only(ob):
    for o in bpy.context.selected_objects:
        o.select_set(False)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob


def metric_scale(v, f, uv, fu):
    """UV를 미터 단위로(섬 구분 없이 넓이 비로)"""
    A3 = np.linalg.norm(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]), axis=1).sum()
    a, b = uv[fu[:, 1]] - uv[fu[:, 0]], uv[fu[:, 2]] - uv[fu[:, 0]]
    return uv * np.sqrt(A3 / np.abs(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]).sum())


def build(name, D):
    bl.reset()
    fn = shapes(name, D)
    lo, hi, h = fn.box
    v, f = sdf.mesh(fn, lo, hi, h)
    if hasattr(fn, 'keep'):
        f = f[fn.keep(v[f].mean(1))]
    ob = bl.mesh_obj(name, v, f)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.delete(bm, geom=[q for q in bm.verts if not q.link_faces], context='VERTS')
    # 부스러기 조각 버리기
    bm.verts.ensure_lookup_table()
    seen, comps = set(), []
    for s in bm.verts:
        if s.index in seen:
            continue
        st, c = [s], []
        seen.add(s.index)
        while st:
            q = st.pop()
            c.append(q)
            for e in q.link_edges:
                o = e.other_vert(q)
                if o.index not in seen:
                    seen.add(o.index)
                    st.append(o)
        comps.append(c)
    big = max(len(c) for c in comps)
    bmesh.ops.delete(bm, geom=[q for c in comps if len(c) < max(60, big * 0.012) for q in c], context='VERTS')
    bm.to_mesh(ob.data)
    bm.free()
    only(ob)
    T, dens = SPEC[name]
    n0 = len(ob.data.polygons)
    m = ob.modifiers.new('d', 'DECIMATE')
    m.ratio = min(1, T / n0)
    m.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier='d')
    vv = bl.verts(ob)
    # 줄이며 어긋난 점을 표면으로
    vv = sdf.project(fn, vv, 2)
    bl.set_verts(ob, vv)
    only(ob)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=np.radians(62), island_margin=0.0, area_weight=0.3)
    bpy.ops.object.mode_set(mode='OBJECT')
    v, f, uv, fu = read(ob)
    uv = metric_scale(v, f, uv, fu)
    t0 = len(f)
    if hasattr(fn, 'tubes'):                               # 창살: 모든 관이 같은 UV 띠를 나눠 씀
        for t in fn.tubes:
            tv, tf, tu, tfu = gear.tube_mesh(t[0], t[1], 6, len(t) > 2)
            tf = np.array([[q[0], q[1], q[2]] for q in tf] + [[q[0], q[2], q[3]] for q in tf])
            f = np.vstack([f, tf + len(v)])
            fu = np.vstack([fu, tf + len(uv)])
            v = np.vstack([v, tv])
            uv = np.vstack([uv, tu + [uv[:, 0].max() + 0.02 if t is fn.tubes[0] else base, 0]])
            if t is fn.tubes[0]:
                base = uv[-1, 0] - 0.012
    n = tri_normals(v, f)
    return dict(v=v, f=f, uv=uv, fu=fu, n=n, tube0=t0, dens=dens, n0=n0)


if __name__ == '__main__':
    name, ctx, out = sys.argv[1:4]
    D = pickle.load(open(ctx, 'rb'))
    r = build(name, D)
    np.savez(out, **r)
    print(name, 'tris', len(r['f']), 'verts', len(r['v']), 'uv', len(r['uv']), 'from', r['n0'])
