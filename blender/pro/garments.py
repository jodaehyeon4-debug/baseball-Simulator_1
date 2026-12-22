"""유니폼 천: 몸 표면에서 옷감을 떠내 깔끔하게 자르고, 천 시뮬레이션으로 진짜 주름을 만든다.

사용: python3 garments.py jersey out.npz  /  python3 garments.py pants out.npz
결과 npz: lo_v(원래 해상도 점), lo_f(면), hi_v(4배 촘촘한 점), hi_f, src(가까운 몸 점 가중치용 원래 위치)
"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
import bpy, bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import mh, bl, rig, faces


def iso_cut(bm, phi):
    """phi(좌표)≥0 인 쪽만 남기고 등고선(phi=0)을 따라 깔끔하게 자름"""
    bm.verts.ensure_lookup_table()
    val = {v: phi(v.co) for v in bm.verts}
    new = set()
    for e in list(bm.edges):
        a, b = e.verts
        fa, fb = val[a], val[b]
        if (fa > 0) == (fb > 0):
            continue
        t = fa / (fa - fb)
        if t < 0.08:
            val[a] = 0.0
            new.add(a)
            continue
        if t > 0.92:
            val[b] = 0.0
            new.add(b)
            continue
        ne, nv = bmesh.utils.edge_split(e, a, t)
        val[nv] = 0.0
        new.add(nv)
    for f in list(bm.faces):
        vs = [v for v in f.verts if v in new]
        if len(vs) == 2 and not bm.edges.get(vs):
            try:
                bmesh.utils.face_split(f, vs[0], vs[1])
            except ValueError:
                pass
    kill = [f for f in bm.faces if sum(val[v] for v in f.verts) / len(f.verts) < 0 or min(val[v] for v in f.verts) < -1e-6 and max(val[v] for v in f.verts) <= 0]
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')


def setup(face=0):
    bl.reset()
    B = mh.Body(faces.targets(face), target_height=1.83)
    bones, W = rig.build(B)
    B.bones = bones
    ix = {b['name']: i for i, b in enumerate(bones)}
    keep = [k for k, g in enumerate(B.fgrp) if g == 'body']
    v, f, fu, src = bl.sub_mesh(B.v, B.faces, B.fuv, keep)
    body = bl.mesh_obj('Body', v, f)
    global SRC_NECK, SRC_ARM, SRC_HEAD
    SRC_HEAD = W[:, ix['head']][src]
    SRC_NECK = (W[:, ix['neck']] + W[:, ix['head']])[src]
    SRC_ARM = W[:, [ix[n] for n in ix if n.startswith(('fore', 'hand', 'thumb', 'index', 'middle', 'ring', 'pinky', 'uparm'))]].sum(1)[src]
    return B, bones, W, ix, body


def trim_collider(body, zlo, zhi):
    """충돌용 몸은 필요한 높이만 남겨 계산을 빠르게"""
    bm = bmesh.new()
    bm.from_mesh(body.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not any(zlo < v.co.z < zhi and abs(v.co.x) < 0.42 for v in f.verts)], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.to_mesh(body.data)
    bm.free()


def cloth_from_body(body, inflate, smooth_it, cuts, region=None, quads=2000):
    """몸 메시 복사 → 부드럽게 → 부풀림 → 자르기"""
    ob = body.copy()
    ob.data = body.data.copy()
    bpy.context.scene.collection.objects.link(ob)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bvh = BVHTree.FromBMesh(bm)
    if region:
        bm.verts.ensure_lookup_table()
        ok = [bool(region(v.co, v.index)) for v in bm.verts]
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if not all(ok[v.index] for v in f.verts)], context='FACES')
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    for i in range(smooth_it):
        bmesh.ops.smooth_vert(bm, verts=[v for v in bm.verts if not v.is_boundary], factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.normal_update()
    mv = [(v, v.normal.copy(), inflate(v.co, v.normal)) for v in bm.verts]
    for v, n, k in mv:
        v.co += n * k
    # 몸 밖으로 확실히 밀어냄(부드럽게 하며 번갈아)
    for i in range(6):
        bmesh.ops.smooth_vert(bm, verts=[v for v in bm.verts if not v.is_boundary], factor=0.4, use_axis_x=True, use_axis_y=True, use_axis_z=True)
        for v, n, k in mv:
            co, no, idx, d = bvh.find_nearest(v.co)
            if co is None:
                continue
            h = (v.co - co).dot(no)
            if h < k * 0.9:
                v.co += no * (k * 0.9 - h)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(ob.data)
    bm.free()
    even(ob, quads)
    # 고르게 다시 짠 뒤에 자름(다시 짜면서 막힌 소매·바짓단 구멍도 여기서 열림)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=12)
    for c in cuts:
        iso_cut(bm, c)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0045)
    bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=12)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    smooth_loops(bm, 8)
    bm.to_mesh(ob.data)
    bm.free()
    print('cut', len(ob.data.vertices), len(ob.data.polygons), 'ngon', sum(len(p.vertices) > 4 for p in ob.data.polygons))
    return ob


def smooth_loops(bm, it):
    """테두리 선을 매끈하게"""
    B = [(v, [e.other_vert(v) for e in v.link_edges if e.is_boundary]) for v in bm.verts if v.is_boundary]
    B = [(v, n) for v, n in B if len(n) == 2]
    for i in range(it):
        new = [(v, v.co * 0.5 + (n[0].co + n[1].co) * 0.25) for v, n in B]
        for v, c in new:
            v.co = c


def even(ob, n):
    """고른 네모 그물로 다시 짬(QuadriFlow). 몸 메시의 촘촘한 곳(유두·배꼽)이 천에 남지 않게"""
    bpy.context.view_layer.objects.active = ob
    for o in bpy.context.selected_objects:
        o.select_set(False)
    ob.select_set(True)
    r = bpy.ops.object.quadriflow_remesh(use_mesh_symmetry=False, use_preserve_sharp=False, use_preserve_boundary=True, smooth_normals=False, mode='FACES', target_faces=n, seed=1)
    print('quadriflow', r, len(ob.data.vertices), 'quads', sum(len(p.vertices) == 4 for p in ob.data.polygons), '/', len(ob.data.polygons))
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(ob.data)
    bm.free()


def simulate(ob, body, pin, frames, shrink, tension=12, bending=0.4, mass=0.25, dist=0.004, gravity=1.0, quality=6, extra=()):
    sub = ob.modifiers.new('sub', 'SUBSURF')
    sub.levels = 1
    bpy.context.view_layer.objects.active = ob
    lo_n = len(ob.data.vertices)
    lo_f = [tuple(p.vertices) for p in ob.data.polygons]
    lo_v = bl.verts(ob)
    bpy.ops.object.modifier_apply(modifier='sub')
    v0 = bl.verts(ob)
    vg = ob.vertex_groups.new(name='pin')
    w = np.array([pin(p) for p in v0])
    for i in np.nonzero(w > 0.001)[0]:
        vg.add([int(i)], float(w[i]), 'REPLACE')
    for o in (body, *extra):
        o.modifiers.new('col', 'COLLISION')
        o.collision.thickness_outer = 0.003
        o.collision.cloth_friction = 12
    c = ob.modifiers.new('cloth', 'CLOTH')
    s = c.settings
    s.quality = quality
    s.mass = mass
    s.tension_stiffness = s.compression_stiffness = tension
    s.shear_stiffness = tension * 0.5
    s.bending_stiffness = bending
    s.tension_damping = s.compression_damping = 6
    s.bending_damping = 0.8
    s.air_damping = 1.5
    s.vertex_group_mass = 'pin'
    s.pin_stiffness = 1.0
    s.shrink_min = shrink
    s.effector_weights.gravity = gravity
    s.use_dynamic_mesh = False
    c.collision_settings.distance_min = dist
    c.collision_settings.collision_quality = 2
    c.collision_settings.use_self_collision = True
    c.collision_settings.self_distance_min = 0.0035
    c.collision_settings.self_friction = 3
    sc = bpy.context.scene
    sc.frame_start, sc.frame_end = 1, frames
    c.point_cache.frame_start, c.point_cache.frame_end = 1, frames
    for f in range(1, frames + 1):
        sc.frame_set(f)
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dg)
    hv = np.empty(len(ev.data.vertices) * 3)
    ev.data.vertices.foreach_get('co', hv)
    hv = hv.reshape(-1, 3)
    hf = [tuple(p.vertices) for p in ob.data.polygons]
    hv = relax(hv, hf, v0, body, 3)
    return dict(lo_v=hv[:lo_n], lo_f=np.array([list(f) + [-1] * (4 - len(f)) if len(f) <= 4 else list(f)[:4] for f in lo_f]), lo_poly=lo_f,
                hi_v=hv, hi_f=np.array([list(f) for f in hf]), src=lo_v, hi0=v0)


def relax(v, f, v0, body, it, lam=0.5):
    """뾰족하게 접힌 곳을 풀어 줌(테두리는 고정). 몸을 뚫은 점은 밖으로"""
    f = np.array(f)
    E = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 3]], f[:, [3, 0]]])
    key = np.sort(E, 1)
    u, cnt = np.unique(key, axis=0, return_counts=True)
    edge = np.zeros(len(v), bool)
    edge[u[cnt == 1].ravel()] = True
    deg = np.bincount(u.ravel(), minlength=len(v)).astype(float)
    bm = bmesh.new()
    bm.from_mesh(body.data)
    T = BVHTree.FromBMesh(bm)
    bm.free()
    # 늘어난 정도가 심한 곳(접힌 곳)일수록 세게
    for i in range(it):
        s = np.zeros_like(v)
        for a, b in ((0, 1), (1, 0)):
            np.add.at(s, u[:, a], v[u[:, b]])
        m = s / deg[:, None]
        L = np.linalg.norm(m - v, axis=1)
        k = np.clip(L / 0.0012, 0.25, 1.0) * lam
        k[edge] = 0
        v = v + (m - v) * k[:, None]
    for i in range(len(v)):
        co, no, j, d = T.find_nearest(Vector(v[i]))
        if co is not None and d < 0.05:
            h = (Vector(v[i]) - co).dot(no)
            if h < 0.0025:
                v[i] += np.array(no) * (0.0025 - h)
    return v


def shoes_mesh():
    """바짓단이 걸릴 신발(양발)"""
    import gear, sdf
    S = gear.Shoe()
    lo, hi, h = S.box
    v, f = sdf.mesh(S.upper, (lo[0], lo[1], -0.012), hi, 0.006)
    a = bl.mesh_obj('ShoeL', v, f)
    b = bl.mesh_obj('ShoeR', v * [-1, 1, 1], f[:, ::-1])
    return a, b


def jersey(B, bones, W, ix, body):
    b = {x['name']: x for x in bones}
    nb = b['neck']['head']
    ax = np.array([0, -0.30, 0.954])
    waist = b['pelvis']['head'][2] + 0.045

    def region(p, i):
        if p.z < waist - 0.09 or SRC_HEAD[i] > 0.35 or p.z > 1.625:
            return False
        for s in 'lr':
            sh, el = b[f'uparm_{s}']['head'], b[f'fore_{s}']['head']
            d = (el - sh)
            t = np.dot(np.array(p) - sh, d) / np.dot(d, d)
            if t > 1.10 and abs(p.x) > 0.24:
                return False
        return True

    def infl(p, n):
        k = 0.010
        # 허리 쪽은 천이 남아 블라우스처럼 부풂
        k += 0.013 * np.exp(-((p.z - (waist + 0.10)) / 0.09) ** 2)
        r = max(0, abs(p.x) - 0.20)
        k += 0.012 * min(1, r / 0.10)
        return k

    NA = np.radians([0, 10, 22, 38, 58, 80, 100, 120, 140, 160, 180])
    NZ = np.array([1.450, 1.458, 1.479, 1.506, 1.542, 1.573, 1.585, 1.574, 1.548, 1.520, 1.509])

    def neck_cut(p):
        """목둘레 선 아래면 양수. 앞은 둥근 V, 옆과 뒤는 목 밑동을 따라감"""
        x, y = p[0], p[1] - 0.005
        if np.hypot(x, y) > 0.20 or p[2] < 1.38:
            return 1.0
        return float(np.interp(abs(np.arctan2(x, -y)), NA, NZ)) - p[2]

    def sleeve(s):
        sh, el = b[f'uparm_{s}']['head'], b[f'fore_{s}']['head']
        d = (el - sh) / np.linalg.norm(el - sh)
        L = np.linalg.norm(el - sh)
        sg = 1 if s == 'l' else -1

        def f(p):
            if p.x * sg < 0.17:
                return 1.0
            return 0.84 * L - (np.array(p) - sh) @ d
        return f
    ob = cloth_from_body(body, infl, 14, [neck_cut, lambda p: p.z - (waist - 0.045), sleeve('l'), sleeve('r')], region)

    def pin(p):
        q = 0.0
        if p[2] < waist + 0.004:
            q = 1.0
        c = neck_cut(Vector(p))
        if c < 0.016 and p[2] > 1.42:
            q = max(q, 1.0 - max(0, c) / 0.016 * 0.5)
        return q
    return ob, pin


def pants(B, bones, W, ix, body):
    b = {x['name']: x for x in bones}
    waist = b['pelvis']['head'][2] + 0.060
    ank = b['foot_l']['head'][2]

    def region(p, i):
        return p.z < waist + 0.06 and p.z > ank - 0.045 and (p.y > -0.085 or p.z > 0.16) and SRC_ARM[i] < 0.5

    def infl(p, n):
        k = 0.0115
        kn = b['shin_l']['head'][2]
        k += 0.012 * np.exp(-((p.z - (kn - 0.17)) / 0.14) ** 2)            # 종아리 아래로 갈수록 헐렁
        k += 0.021 * max(0, 1 - max(0, p.z - ank) / 0.20) ** 1.3
        k += 0.006 * np.exp(-((p.z - (kn + 0.16)) / 0.14) ** 2)
        k *= 0.25 + 0.75 * min(1, max(0, waist - p.z) / 0.09)
        return k
    ob = cloth_from_body(body, infl, 16, [lambda p: waist - p.z, lambda p: p.z - (ank + 0.008)], region, 1500)

    def pin(p):
        if p[2] > waist - 0.028:
            return 1.0
        return max(0.0, 1.0 - max(0.0, p[2] - ank - 0.030) / 0.035)
    return ob, pin


if __name__ == '__main__':
    which, out = sys.argv[1], sys.argv[2]
    B, bones, W, ix, body = setup()
    n = int(sys.argv[3]) if len(sys.argv) > 3 else 30
    if which == 'jersey':
        ob, pin = jersey(B, bones, W, ix, body)
        trim_collider(body, 0.9, 1.62)
        r = simulate(ob, body, pin, n, shrink=-0.055, tension=10, bending=1.0, mass=0.30, quality=4)
    else:
        ob, pin = pants(B, bones, W, ix, body)
        trim_collider(body, 0.10, 1.12)
        r = simulate(ob, body, pin, n, shrink=-0.050, tension=12, bending=1.3, mass=0.36, quality=4, extra=shoes_mesh())
    poly = r.pop('lo_poly')
    np.savez(out, **r, lo_poly=np.array([np.array(p) for p in poly], dtype=object))
    print(which, 'lo', len(r['lo_v']), 'hi', len(r['hi_v']), 'moved', float(np.linalg.norm(r['hi_v'] - r['hi0'], axis=1).max()))
    bl.light_rig()
    m = bl.material('c', (0.75, 0.75, 0.74), 0.85)
    ob2 = bl.mesh_obj('res', r['hi_v'], r['hi_f'])
    ob2.data.materials.append(m)
    ob.hide_render = True
    sk = bl.material('s', (0.5, 0.3, 0.2), 0.5)
    body.data.materials.append(sk)
    tgt = (0, 0, 1.28) if which == 'jersey' else (0, 0, 0.55)
    base = out.replace('.npz', '')
    for i, az in enumerate((0, 150)):
        bl.shot(f'{base}_{i}.jpg', tgt, 2.6 if which == 'jersey' else 3.6, az, 6, 70, (700, 760), 10)
