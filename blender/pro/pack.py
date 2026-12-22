"""UV 섬들을 1×1 안에 빈틈없이 채우기(Blender의 오목 채우기)."""
import bpy
import numpy as np
import bl
from parts import only


def pack(items, margin=0.0016, rotate='ANY'):
    """items: [(fu, uv(미터), 배율)] → 같은 순서의 새 uv 목록(0..1), 전체 배율"""
    V, F, o = [], [], 0
    for fu, uv, k in items:
        V.append(np.c_[uv * k, np.zeros(len(uv))])
        F += [tuple(int(i) + o for i in f) for f in fu]
        o += len(uv)
    V = np.vstack(V)
    s0 = 1 / max(1e-9, np.sqrt(((V.max(0) - V.min(0))[:2]).prod()) * 1.5)
    bl.reset()
    ob = bl.mesh_obj('p', V, F, V[:, :2] * s0, F, smooth=False)
    only(ob)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.context.scene.tool_settings.use_uv_select_sync = True
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(udim_source='CLOSEST_UDIM', rotate=True, rotate_method=rotate, scale=True, merge_overlap=False, margin_method='FRACTION', margin=margin, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')
    me = ob.data
    li = np.empty(len(me.loops), np.int32)
    me.loops.foreach_get('vertex_index', li)
    uv = np.empty(len(me.loops) * 2, np.float32)
    me.uv_layers.active.data.foreach_get('uv', uv)
    out = np.zeros((len(V), 2))
    out[li] = uv.reshape(-1, 2)
    f = np.array([F[k][:3] for k in range(len(F))])
    c2 = lambda a, b: np.abs(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0])
    ar = lambda P: c2(P[f[:, 1]] - P[f[:, 0]], P[f[:, 2]] - P[f[:, 0]]).sum()
    sc = np.sqrt(ar(out) / ar(V[:, :2]))
    r, o = [], 0
    for fu, u, k in items:
        r.append(out[o:o + len(u)])
        o += len(u)
    # 채운 비율(삼각형 넓이 합)
    fill = 0
    for (fu, u, k), q in zip(items, r):
        for i in range(1, max(len(f) for f in fu) - 1):
            g = np.array([[f[0], f[i], f[i + 1]] for f in fu if len(f) > i + 1])
            fill += c2(q[g[:, 1]] - q[g[:, 0]], q[g[:, 2]] - q[g[:, 0]]).sum() / 2
    return r, sc, fill
