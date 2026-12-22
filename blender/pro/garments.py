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
    global SRC_NECK, SRC_ARM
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


def cloth_from_body(body, inflate, smooth_it, cuts, region=None):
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
    for c in cuts:
        iso_cut(bm, c)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0008)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(ob.data)
    bm.free()
    return ob


def simulate(ob, body, pin, frames, shrink, tension=12, bending=0.4, mass=0.25, dist=0.004, gravity=1.0, quality=6):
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
    cm = body.modifiers.new('col', 'COLLISION')
    body.collision.thickness_outer = 0.003
    body.collision.cloth_friction = 12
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
    c.collision_settings.use_self_collision = False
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
    return dict(lo_v=hv[:lo_n], lo_f=np.array([list(f) + [-1] * (4 - len(f)) if len(f) <= 4 else list(f)[:4] for f in lo_f]), lo_poly=lo_f,
                hi_v=hv, hi_f=np.array([list(f) for f in hf]), src=lo_v, hi0=v0)


def jersey(B, bones, W, ix, body):
    b = {x['name']: x for x in bones}
    nb = b['neck']['head']
    ax = np.array([0, -0.30, 0.954])
    waist = b['pelvis']['head'][2] + 0.045

    def region(p, i):
        if p.z < waist - 0.09 or SRC_NECK[i] > 0.93 or p.z > 1.66:
            return False
        for s in 'lr':
            sh, el = b[f'uparm_{s}']['head'], b[f'fore_{s}']['head']
            d = (el - sh)
            t = np.dot(np.array(p) - sh, d) / np.dot(d, d)
            if t > 0.98 and abs(p.x) > 0.24:
                return False
        return True

    def infl(p, n):
        k = 0.010
        # 허리 쪽은 천이 남아 블라우스처럼 부풂
        k += 0.013 * np.exp(-((p.z - (waist + 0.10)) / 0.09) ** 2)
        r = max(0, abs(p.x) - 0.20)
        k += 0.012 * min(1, r / 0.10)
        return k

    def neck_cut(p):
        q = np.array(p) - (nb + np.array([0, 0.002, -0.02]))
        al = q @ ax
        rad = q - al * ax
        a = np.arctan2(rad[0], -rad[1])                        # 0 = 앞
        r = np.linalg.norm(rad)
        R = 0.079 + 0.030 * np.exp(-(a / 0.42) ** 2) - 0.004 * np.cos(a)     # 앞은 V자로 조금 깊게
        if al < -0.10:
            return 1.0
        return (r - R) * 1.0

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
        if c < 0.012 and p[2] > 1.42:
            q = max(q, 1.0 - max(0, c) / 0.012 * 0.6)
        return q
    return ob, pin


def pants(B, bones, W, ix, body):
    b = {x['name']: x for x in bones}
    waist = b['pelvis']['head'][2] + 0.060
    ank = b['foot_l']['head'][2]

    def region(p, i):
        return p.z < waist + 0.05 and p.z > ank - 0.03 and SRC_ARM[i] < 0.5

    def infl(p, n):
        k = 0.007
        kn = b['shin_l']['head'][2]
        k += 0.010 * np.exp(-((p.z - (kn - 0.17)) / 0.13) ** 2)            # 종아리 아래로 갈수록 헐렁
        k += 0.013 * max(0, 1 - max(0, p.z - ank) / 0.22)
        k += 0.006 * np.exp(-((p.z - (kn + 0.18)) / 0.12) ** 2)
        k *= 0.35 + 0.65 * min(1, max(0, waist - p.z) / 0.06)
        return k
    ob = cloth_from_body(body, infl, 16, [lambda p: waist - p.z, lambda p: p.z - (ank + 0.012)], region)

    def pin(p):
        if p[2] > waist - 0.028:
            return 1.0
        return 0.0
    return ob, pin


if __name__ == '__main__':
    which, out = sys.argv[1], sys.argv[2]
    B, bones, W, ix, body = setup()
    if which == 'jersey':
        ob, pin = jersey(B, bones, W, ix, body)
        trim_collider(body, 0.9, 1.62)
        r = simulate(ob, body, pin, int(sys.argv[3]) if len(sys.argv) > 3 else 30, shrink=-0.075, tension=9, bending=0.2, mass=0.30, quality=4)
    else:
        ob, pin = pants(B, bones, W, ix, body)
        trim_collider(body, 0.02, 1.12)
        r = simulate(ob, body, pin, int(sys.argv[3]) if len(sys.argv) > 3 else 30, shrink=-0.06, tension=11, bending=0.4, mass=0.36, quality=4)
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
