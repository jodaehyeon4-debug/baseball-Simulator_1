# Blender에서 실행(build_player.py 다음): 근육형 몸 v2 + 손가락 손 → 자동 가중치 → 근육 보정 모양 → player_human.glb
# 중요 기준: 표정·유니폼보다 탄탄한 몸, 근육의 움직임, 손과 그립.
import bpy, bmesh, math, os
from mathutils import Vector
from mathutils.geometry import intersect_point_line

HERE = os.path.dirname(globals().get('__file__', r'C:\Users\PC\Documents\baseball-rules-3d\scripts\x.py'))
OUT = os.path.join(os.path.dirname(HERE), 'out')
COL = bpy.data.collections['Player']
rig = bpy.data.objects['PlayerRig']
rig.animation_data.action = None
for pb in rig.pose.bones:
    pb.rotation_euler = (0, 0, 0)
    pb.location = (0, 0, 0)
bpy.context.view_layer.update()
old = bpy.data.objects.get('Body')
if old:
    bpy.data.objects.remove(old, do_unlink=True)

B = {b.name: (b.head_local.copy(), b.tail_local.copy()) for b in rig.data.bones}
def H(n): return B[n][0]
def T(n): return B[n][1]
def L(a, b, k): return a.lerp(b, k)

# ── 1. 관절·근육 점 ───────────────────────────────────────
pts, edges, radii, labels = [], [], [], []
BULK, TORSO_X, HANDK = 1.36, 1.12, 1.18
def vtx(p, r, lab, kind='body'):
    r = r if isinstance(r, tuple) else (r, r)
    if kind == 'hand':
        r = (r[0] * HANDK, r[1] * HANDK)
    elif lab in ('hips', 'spine', 'chest'):
        r = (r[0] * TORSO_X, r[1] * BULK)
    else:
        r = (r[0] * BULK, r[1] * BULK)
    pts.append(Vector(p)); radii.append(r); labels.append(lab)
    return len(pts) - 1
def link(*ids):
    for a, b in zip(ids, ids[1:]):
        edges.append((a, b))

hip0 = H('hips')
pelvis = vtx(hip0 + Vector((0, 0.012, -0.01)), (0.15, 0.112), 'hips')
belly = vtx(L(H('spine'), T('spine'), 0.35), (0.138, 0.102), 'spine')
ribs = vtx(L(H('spine'), T('spine'), 0.85), (0.155, 0.108), 'spine')
chest = vtx(L(H('chest'), T('chest'), 0.4) + Vector((0, -0.004, 0)), (0.18, 0.118), 'chest')
upch = vtx(H('neck') + Vector((0, 0.012, -0.055)), (0.162, 0.098), 'chest')
neck0 = vtx(H('neck') + Vector((0, 0.014, 0.0)), (0.064, 0.064), 'neck')
neck1 = vtx(H('head') + Vector((0, 0.012, 0.0)), (0.056, 0.058), 'neck')
jaw = vtx(H('head') + Vector((0, -0.01, 0.045)), (0.07, 0.08), 'head')
skull = vtx(H('head') + Vector((0, 0.008, 0.13)), (0.082, 0.094), 'head')
crown = vtx(H('head') + Vector((0, 0.01, 0.2)), (0.04, 0.045), 'head')
link(pelvis, belly, ribs, chest, upch, neck0, neck1, jaw, skull, crown)
for s in ('L', 'R'):
    sg = 1 if s == 'L' else -1
    X = lambda v: Vector((v[0] * sg, v[1], v[2]))
    # 몸통 근육 덩어리(가슴·승모근·둔근)
    pec = vtx(L(H('chest'), T('chest'), 0.42) + X((0.075, -0.055, 0)), 0.058, 'chest')
    trap = vtx(H('neck') + X((0.085, 0.022, -0.02)), 0.046, 'chest')
    glute = vtx(hip0 + X((0.072, 0.07, -0.065)), 0.07, 'hips')
    link(chest, pec); link(upch, trap); link(pelvis, glute)
    # 팔: 삼각근 → 이두 → 팔꿈치 → 전완(위쪽 불룩) → 손목
    out = Vector((0.026 * sg, 0, 0))
    sh, el, wr = H(f'upperarm.{s}'), T(f'upperarm.{s}'), T(f'forearm.{s}')
    a_sh = vtx(sh + Vector((0.008 * sg, 0, 0.012)), 0.066, f'upperarm.{s}')
    a_bi = vtx(L(sh, el, 0.5) + out * 0.7 + Vector((0, -0.008, 0)), (0.05, 0.054), f'upperarm.{s}')
    a_el0 = vtx(L(sh, el, 0.86) + out, (0.043, 0.042), f'upperarm.{s}')
    a_el = vtx(el + out, (0.038, 0.04), f'forearm.{s}')
    a_fa = vtx(L(el, wr, 0.28) + out * 1.05, (0.047, 0.042), f'forearm.{s}')
    a_wr = vtx(wr + out * 1.1, (0.029, 0.021), f'forearm.{s}')
    link(upch, a_sh, a_bi, a_el0, a_el, a_fa, a_wr)
    # 손바닥과 손가락
    hand0, hand1 = H(f'hand.{s}'), T(f'hand.{s}')
    palm = vtx(L(hand0, hand1, 0.32) + out * 1.1, (0.021, 0.04), f'hand.{s}', 'hand')
    mcp = sum((B[f'f_{f}1.{s}'][0] for f in ('index', 'middle', 'ring', 'pinky')), Vector()) / 4
    knuck = vtx(mcp + out * 1.1 + Vector((0, 0, 0.012)), (0.018, 0.043), f'hand.{s}', 'hand')
    link(a_wr, palm, knuck)
    for fname in ('index', 'middle', 'ring', 'pinky', 'thumb'):
        prev = knuck if fname != 'thumb' else palm
        rr = (0.0098, 0.0092, 0.0085, 0.0072) if fname != 'thumb' else (0.0125, 0.0112, 0.0102, 0.0085)
        for k in range(1, 4):
            hb, tb = B[f'f_{fname}{k}.{s}']
            if k == 1:
                v = vtx(hb + out * 1.1, rr[0], f'f_{fname}1.{s}', 'hand')
                link(prev, v); prev = v
            v = vtx(tb + out * 1.1, rr[k], f'f_{fname}{k}.{s}', 'hand')
            link(prev, v); prev = v
    # 다리: 엉덩이 → 대퇴사두(불룩) → 무릎 위 → 무릎 → 종아리(뒤로 불룩) → 발목 → 발
    hp, kn, an, toe = H(f'thigh.{s}'), T(f'thigh.{s}'), T(f'shin.{s}'), T(f'foot.{s}')
    l_hip = vtx(hp + Vector((0, 0.006, 0.01)), (0.09, 0.094), f'thigh.{s}')
    l_q = vtx(L(hp, kn, 0.42) + Vector((0, -0.01, 0)), (0.084, 0.088), f'thigh.{s}')
    l_vm = vtx(L(hp, kn, 0.82) + Vector((0, -0.004, 0)), (0.064, 0.066), f'thigh.{s}')
    l_kn = vtx(kn, (0.054, 0.056), f'shin.{s}')
    l_cf = vtx(L(kn, an, 0.3) + Vector((0, 0.014, 0)), (0.054, 0.064), f'shin.{s}')
    l_lc = vtx(L(kn, an, 0.7) + Vector((0, 0.004, 0)), (0.04, 0.043), f'shin.{s}')
    l_an = vtx(an + Vector((0, 0, 0.012)), (0.036, 0.039), f'shin.{s}')
    l_ft = vtx(L(an, toe, 0.5) + Vector((0, 0, -0.022)), (0.042, 0.038), f'foot.{s}')
    l_toe = vtx(toe + Vector((0, -0.012, -0.004)), (0.036, 0.028), f'foot.{s}')
    link(pelvis, l_hip, l_q, l_vm, l_kn, l_cf, l_lc, l_an, l_ft, l_toe)

me = bpy.data.meshes.new('Body')
me.from_pydata([tuple(p) for p in pts], edges, [])
body = bpy.data.objects.new('Body', me)
COL.objects.link(body)
sk = body.modifiers.new('skin', 'SKIN')
sk.use_smooth_shade = True
sk.branch_smoothing = 0.55
for i, r in enumerate(radii):
    me.skin_vertices[0].data[i].radius = r
me.skin_vertices[0].data[0].use_root = True
sub = body.modifiers.new('sub', 'SUBSURF')
sub.levels = 2
for o in bpy.context.selected_objects:
    o.select_set(False)
bpy.context.view_layer.objects.active = body
body.select_set(True)
bpy.ops.object.modifier_apply(modifier='skin')
bpy.ops.object.modifier_apply(modifier='sub')
bpy.ops.object.shade_smooth()

# ── 2. 재질 구역(굵기로 나눈 거리로 가장 가까운 부위) ───────
skin_mat = bpy.data.materials.get('SkinHuman') or bpy.data.materials.new('SkinHuman')
skin_mat.use_nodes = True
bsdf = skin_mat.node_tree.nodes.get('Principled BSDF')
bsdf.inputs['Base Color'].default_value = (0.6, 0.41, 0.3, 1)
bsdf.inputs['Roughness'].default_value = 0.55
MATS = ['SkinHuman', 'Jersey', 'Pants', 'TeamColor', 'Belt', 'Shoe']
for m in MATS:
    me.materials.append(bpy.data.materials[m])
idx = {m: i for i, m in enumerate(MATS)}
SK = [(labels[b], pts[a], pts[b], max(radii[a]), max(radii[b])) for a, b in edges]
def zone(c):
    best, bn = 9, None
    for n, a, b, ra, rb in SK:
        f = max(0.0, min(1.0, intersect_point_line(c, a, b)[1]))
        d = (c - (a + (b - a) * f)).length / (ra + (rb - ra) * f)
        if d < best:
            best, bn = d, n
    z = c.z
    if bn in ('hips', 'spine', 'chest'):
        if z >= 1.065:
            return 'Jersey'
        return 'Belt' if z > 1.022 else 'Pants'
    if bn in ('head', 'neck'):
        return 'SkinHuman' if z > 1.515 else 'TeamColor'
    side = bn[-1]
    if bn.startswith(('upperarm', 'forearm', 'hand', 'f_')):
        f = intersect_point_line(c, H(f'upperarm.{side}'), T(f'hand.{side}'))[1]
        if f < 0.25:
            return 'Jersey'
        return 'TeamColor' if f < 0.29 else 'SkinHuman'
    if bn.startswith('foot') or z < 0.075:
        return 'Shoe'
    return 'Pants' if z > 0.34 else 'TeamColor'
for poly in me.polygons:
    poly.material_index = idx[zone(poly.center)]

# ── 3. 뼈대에 입히기 ─────────────────────────────────────
rig.data.bones['root'].use_deform = False
for o in bpy.context.selected_objects:
    o.select_set(False)
body.select_set(True); rig.select_set(True)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.parent_set(type='ARMATURE_AUTO')
# 가중치 다듬기(부드럽게) + 4개 영향으로 정리
for o in bpy.context.selected_objects:
    o.select_set(False)
body.select_set(True)
bpy.context.view_layer.objects.active = body
with bpy.context.temp_override(object=body, active_object=body, selected_objects=[body]):
    try:
        bpy.ops.object.mode_set(mode='WEIGHT_PAINT')
        bpy.ops.object.vertex_group_smooth(group_select_mode='ALL', factor=0.5, repeat=2)
        bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL', limit=4)
        bpy.ops.object.vertex_group_normalize_all(lock_active=False)
    except Exception as e:
        print('weight tidy skipped:', e)
    bpy.ops.object.mode_set(mode='OBJECT')

# ── 4. 근육 보정 모양(웹에서 관절 각도로 움직임) ───────────
gi = {g.name: g.index for g in body.vertex_groups}
def weight(v, name):
    i = gi.get(name)
    if i is None:
        return 0.0
    for g in v.groups:
        if g.group == i:
            return g.weight
    return 0.0
body.shape_key_add(name='Basis', from_mix=False)
def shape(name, fn):
    k = body.shape_key_add(name=name, from_mix=False)
    for v in me.vertices:
        d = fn(v)
        if d:
            k.data[v.index].co = v.co + d
def bump(t, a, b):
    if t <= a or t >= b:
        return 0.0
    x = (t - a) / (b - a)
    return math.sin(math.pi * x) ** 2

for s in ('L', 'R'):
    sh, el, wr = H(f'upperarm.{s}'), T(f'upperarm.{s}'), T(f'forearm.{s}')
    hp, kn, an = H(f'thigh.{s}'), T(f'thigh.{s}'), T(f'shin.{s}')
    def biceps(v, sh=sh, el=el, s=s):
        w = weight(v, f'upperarm.{s}')
        if w < 0.3 or v.normal.y > 0.1:          # 앞쪽(이두)만
            return None
        f = intersect_point_line(v.co, sh, el)[1]
        return v.normal * (0.016 * w * bump(f, 0.2, 0.95) * (-v.normal.y * 0.7 + 0.3))
    def triceps(v, sh=sh, el=el, s=s):
        w = weight(v, f'upperarm.{s}')
        if w < 0.3 or v.normal.y < -0.1:
            return None
        f = intersect_point_line(v.co, sh, el)[1]
        return v.normal * (0.01 * w * bump(f, 0.15, 0.85))
    def elbow_fix(v, el=el, s=s):                   # 팔꿈치 접힐 때 꺼지는 것 막기
        d = (v.co - el).length
        if d > 0.07:
            return None
        return v.normal * (0.009 * (1 - d / 0.07))
    def forearm(v, el=el, wr=wr, s=s):              # 손을 꽉 쥘 때 전완근
        w = weight(v, f'forearm.{s}')
        if w < 0.3:
            return None
        f = intersect_point_line(v.co, el, wr)[1]
        return v.normal * (0.008 * w * bump(f, 0.05, 0.6))
    def delt(v, sh=sh, s=s):                         # 팔을 들 때 삼각근이 뭉침
        d = (v.co - sh).length
        if d > 0.12 or v.co.z < sh.z - 0.08:
            return None
        return v.normal * (0.011 * (1 - d / 0.12)) + Vector((0, 0, 0.004 * (1 - d / 0.12)))
    def quads(v, hp=hp, kn=kn, s=s):                 # 무릎을 펴며 버틸 때 허벅지 앞
        w = weight(v, f'thigh.{s}')
        if w < 0.3 or v.normal.y > 0.2:
            return None
        f = intersect_point_line(v.co, hp, kn)[1]
        return v.normal * (0.012 * w * bump(f, 0.2, 0.95))
    def knee_fix(v, kn=kn, s=s):
        d = (v.co - kn).length
        if d > 0.09:
            return None
        return v.normal * (0.01 * (1 - d / 0.09))
    def calf(v, kn=kn, an=an, s=s):                  # 발끝으로 밀 때 종아리
        w = weight(v, f'shin.{s}')
        if w < 0.3 or v.normal.y < 0:
            return None
        f = intersect_point_line(v.co, kn, an)[1]
        return v.normal * (0.012 * w * bump(f, 0.05, 0.6))
    for nm, fn in (('Biceps', biceps), ('Triceps', triceps), ('ElbowFix', elbow_fix), ('Forearm', forearm),
                   ('Delt', delt), ('Quads', quads), ('KneeFix', knee_fix), ('Calf', calf)):
        shape(f'{nm}.{s}', fn)
def glutes(v):
    w = weight(v, 'hips')
    if w < 0.3 or v.normal.y < 0.3 or v.co.z > 1.0:
        return None
    return v.normal * 0.012 * w
shape('Glutes', glutes)
def pecs(v):                                          # 팔을 앞으로 모을 때 가슴 근육
    w = weight(v, 'chest')
    if w < 0.3 or v.normal.y > -0.3:
        return None
    return v.normal * 0.008 * w
shape('Pecs', pecs)
print('body verts', len(me.vertices), 'shape keys', len(me.shape_keys.key_blocks) - 1)

# ── 5. 내보내기 ───────────────────────────────────────────
BODY_PARTS = ['Head', 'Neck', 'Chest', 'Belly', 'Collar', 'Pelvis', 'Belt']
for s in ('L', 'R'):
    BODY_PARTS += [f'Sleeve.{s}', f'SleeveBand.{s}', f'UpperArm.{s}', f'Forearm.{s}', f'Hand.{s}', f'Thigh.{s}', f'Knee.{s}', f'Sock.{s}', f'Shoe.{s}']
    BODY_PARTS += [f'Finger_{f}{k}.{s}' for f in ('index', 'middle', 'ring', 'pinky', 'thumb') for k in (1, 2, 3)]

def export_human():
    for o in COL.objects:                       # 장비는 모두 내보냄(웹에서 켜고 끔)
        o.hide_viewport = False; o.hide_render = False; o.hide_set(False)
    hidden = []
    for k in BODY_PARTS:
        o = bpy.data.objects.get('P_' + k)
        if o:
            o.hide_set(True); hidden.append(o)
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in COL.objects:
        if o not in hidden:
            o.select_set(True)
    bpy.context.view_layer.objects.active = rig
    path = os.path.join(OUT, 'player_human.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=False,
                              export_animations=True, export_animation_mode='NLA_TRACKS', export_force_sampling=True,
                              export_skins=True, export_morph=True, export_morph_normal=True,
                              export_lights=False, export_cameras=False)
    print('exported', path, os.path.getsize(path) // 1024, 'KB')
bpy.app.driver_namespace['bb_export_human'] = export_human
