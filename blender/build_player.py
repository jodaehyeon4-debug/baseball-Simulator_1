# Blender에서 실행: 야구 선수(검은 마네킹 + 유니폼·장비) + 뼈대 + 동작 → player.glb
# 정면 = -Y(웹에서는 +Z), 키 약 1.83m, 원점 = 두 발 사이 바닥.
import bpy, bmesh, math, os
from mathutils import Vector, Matrix

HERE = os.path.dirname(globals().get('__file__', r'C:\Users\PC\Documents\baseball-rules-3d\scripts\x.py'))
OUT = os.path.join(os.path.dirname(HERE), 'out')
os.makedirs(OUT, exist_ok=True)
FPS = 30
bpy.context.scene.render.fps = FPS

def reset_collection(name):
    col = bpy.data.collections.get(name)
    if col:
        for o in list(col.objects):
            bpy.data.objects.remove(o, do_unlink=True)
    else:
        col = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(col)
    return col

COL = reset_collection('Player')
for a in list(bpy.data.actions):
    if a.name.startswith('P_'):
        bpy.data.actions.remove(a)
bpy.data.orphans_purge(do_recursive=True)

def mat(name, color, rough=0.7, metal=0.0, coat=0.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bs = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(bs.outputs[0], out.inputs[0])
    bs.inputs['Base Color'].default_value = (*color, 1)
    bs.inputs['Roughness'].default_value = rough
    bs.inputs['Metallic'].default_value = metal
    if coat:
        bs.inputs['Coat Weight'].default_value = coat
    return m

M = {
    'skin': mat('Skin', (0.035, 0.035, 0.04), 0.85),          # 검은 무광 마네킹
    'jersey': mat('Jersey', (0.93, 0.93, 0.9), 0.8),          # 웹에서 팀 색으로 바꿈
    'pants': mat('Pants', (0.93, 0.93, 0.9), 0.8),
    'team': mat('TeamColor', (0.75, 0.08, 0.1), 0.6),         # 모자·양말·소매 띠
    'helmet': mat('Helmet', (0.75, 0.08, 0.1), 0.25, coat=0.8),
    'shoe': mat('Shoe', (0.03, 0.03, 0.035), 0.5),
    'belt': mat('Belt', (0.04, 0.04, 0.05), 0.5),
    'leather': mat('Leather', (0.45, 0.22, 0.08), 0.55),
    'lace': mat('GloveLace', (0.25, 0.12, 0.05), 0.6),
    'wood': mat('Wood', (0.78, 0.6, 0.36), 0.45),
    'gear': mat('Gear', (0.06, 0.06, 0.08), 0.5),
    'cage': mat('MaskCage', (0.15, 0.15, 0.16), 0.35, metal=0.8),
}

# ── 모양 만들기 ────────────────────────────────────────
def link(name, bm, material):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    ob = bpy.data.objects.new(name, me)
    COL.objects.link(ob)
    me.materials.append(material)
    return ob

def ellipsoid(name, c, r, material, seg=24, rings=14, rot=None):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=1.0)
    R = Matrix.Identity(3)
    if rot:
        R = (Matrix.Rotation(math.radians(rot[0]), 3, 'X') @ Matrix.Rotation(math.radians(rot[1]), 3, 'Y')
             @ Matrix.Rotation(math.radians(rot[2]), 3, 'Z'))
    for v in bm.verts:
        p = Vector((v.co.x * r[0], v.co.y * r[1], v.co.z * r[2]))
        v.co = R @ p + Vector(c)
    return link(name, bm, material)

def lathe(name, p0, p1, radii, material, seg=20, caps=True, squash=(1.0, 1.0)):
    """p0→p1 축을 따라 반지름 목록(끝은 둥글게)으로 돌린 몸통. squash: 축에 수직인 두 방향 비율."""
    p0, p1 = Vector(p0), Vector(p1)
    axis = (p1 - p0)
    L = axis.length
    z = axis.normalized()
    x = z.cross(Vector((0, 1, 0)) if abs(z.y) < 0.9 else Vector((1, 0, 0))).normalized()
    y = z.cross(x)
    bm = bmesh.new()
    rings = []
    n = len(radii)
    prof = []
    r0, r1 = radii[0], radii[-1]
    if caps:
        for k in range(1, 5):                      # 아래쪽 반구
            a = math.pi / 2 * (1 - k / 5)
            prof.append((-r0 * math.sin(a), r0 * math.cos(a)))
    for i, r in enumerate(radii):
        prof.append((L * i / (n - 1), r))
    if caps:
        for k in range(1, 5):                      # 위쪽 반구
            a = math.pi / 2 * k / 5
            prof.append((L + r1 * math.sin(a), r1 * math.cos(a)))
    for t, r in prof:
        ring = []
        for k in range(seg):
            ang = 2 * math.pi * k / seg
            off = x * (math.cos(ang) * r * squash[0]) + y * (math.sin(ang) * r * squash[1])
            ring.append(bm.verts.new(p0 + z * t + off))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for k in range(seg):
            bm.faces.new((a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]))
    if caps:
        bot = bm.verts.new(p0 - z * r0)
        top = bm.verts.new(p1 + z * r1)
        for k in range(seg):
            bm.faces.new((bot, rings[0][(k + 1) % seg], rings[0][k]))
            bm.faces.new((top, rings[-1][k], rings[-1][(k + 1) % seg]))
    else:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
    return link(name, bm, material)

# ── 뼈대 ──────────────────────────────────────────────
J = {  # 관절 위치
    'hip': (0, 0, 0.95), 'spine': (0, 0, 1.06), 'chest': (0, 0, 1.28), 'neck': (0, 0, 1.52), 'head': (0, 0, 1.61),
    'sho.L': (0.195, 0.0, 1.47), 'elb.L': (0.215, 0.01, 1.17), 'wri.L': (0.225, -0.005, 0.92),
    'leg.L': (0.098, 0.0, 0.93), 'kne.L': (0.102, -0.01, 0.50), 'ank.L': (0.105, 0.01, 0.085),
}
for k in list(J):
    if k.endswith('.L'):
        x, y, z = J[k]
        J[k[:-2] + '.R'] = (-x, y, z)

def LERP(a, b, k):
    return tuple(x + (y - x) * k for x, y in zip(a, b))

BONES = [  # 이름, 머리, 꼬리, 부모, 방향(up/down/fwd/side 또는 Z축 벡터)
    ('root', (0, 0, 0), (0, 0, 0.25), None, 'up'),
    ('hips', J['hip'], J['spine'], 'root', 'up'),
    ('spine', J['spine'], J['chest'], 'hips', 'up'),
    ('chest', J['chest'], J['neck'], 'spine', 'up'),
    ('neck', J['neck'], J['head'], 'chest', 'up'),
    ('head', J['head'], (0, 0, 1.83), 'neck', 'up'),
]
for s in ('L', 'R'):
    sg = 1 if s == 'L' else -1
    sho, elb, wri = J[f'sho.{s}'], J[f'elb.{s}'], J[f'wri.{s}']
    BONES += [
        # 쇄골(어깨뼈): 팔을 들면 어깨가 따라 올라가고, 앞으로 뻗으면 내밀어짐(동작 굽기에서 자동 계산)
        (f'clavicle.{s}', (0.025 * sg, -0.005, 1.455), sho, 'chest', 'side'),
        # 위팔: upperarm은 방향(앞뒤·벌림)만, 비틀기는 armtw1(절반)·armtw2(전부)가 나눠 맡아 어깨가 사탕 껍질처럼 꼬이지 않게 함
        (f'upperarm.{s}', sho, elb, f'clavicle.{s}', 'down'),
        (f'armtw1.{s}', LERP(sho, elb, 0.33), LERP(sho, elb, 0.66), f'upperarm.{s}', 'down'),
        (f'armtw2.{s}', LERP(sho, elb, 0.66), elb, f'upperarm.{s}', 'down'),
        (f'forearm.{s}', elb, wri, f'armtw2.{s}', 'down'),
        # 아래팔 비틀기(손 비틀기의 절반): 손목이 꼬이지 않게 함
        (f'forearmtw.{s}', LERP(elb, wri, 0.5), wri, f'forearm.{s}', 'down'),
        (f'hand.{s}', wri, (wri[0], wri[1] - 0.01, 0.80), f'forearm.{s}', 'down'),
        (f'thigh.{s}', J[f'leg.{s}'], J[f'kne.{s}'], 'hips', 'down'),
        (f'shin.{s}', J[f'kne.{s}'], J[f'ank.{s}'], f'thigh.{s}', 'down'),
        (f'foot.{s}', J[f'ank.{s}'], (J[f'ank.{s}'][0], -0.15, 0.03), f'shin.{s}', 'fwd'),
    ]

# 손가락. 쉬는 자세: 손바닥은 몸 쪽을 보고 손가락은 아래로, 부채꼴로 살짝 벌어짐(실제 손의 너클 곡선·길이 비율).
# 굽힘 축 = 뼈 로컬 Z(왼손 +, 오른손 −), 벌림 축 = 로컬 X. 엄지는 손바닥 앞·안쪽에서 비스듬히 나오고 굽힘 축이 따로 맞춰져 있음.
FINGERS = {  # 이름: ((MCP 앞뒤 y[앞=엄지 쪽이 −], 아래 z, 손바닥 쪽으로), 부채각(+는 새끼 쪽), 마디 길이 3개)
    'index': ((-0.034, -0.098, 0.002), -6.0, (0.043, 0.026, 0.022)),
    'middle': ((-0.011, -0.104, 0.000), -1.0, (0.047, 0.030, 0.023)),
    'ring': ((0.0115, -0.098, 0.001), 4.0, (0.043, 0.028, 0.023)),
    'pinky': ((0.0325, -0.088, 0.004), 10.0, (0.034, 0.021, 0.020)),
}
THUMB = dict(base=(-0.022, -0.026, 0.012), lens=(0.045, 0.034, 0.029),
             dirs=((32, 26), (22, 20), (14, 14)))       # (앞으로 벌어진 각, 손바닥 쪽으로 기운 각)
def finger_bones(s):
    sg = 1 if s == 'L' else -1
    W = Vector(J[f'wri.{s}'])
    N = Vector((-sg, 0, 0))                              # 손바닥이 보는 쪽
    D, Rd = Vector((0, 0, -1)), Vector((0, -1, 0))       # 손끝 쪽, 엄지 쪽
    out = []
    for name, ((fy, fz, fn), fan, lens) in FINGERS.items():
        p = W + Vector((0, fy, fz)) + N * fn
        d = Vector((0, math.sin(math.radians(fan)), -math.cos(math.radians(fan))))
        parent = f'hand.{s}'
        for k, L in enumerate(lens, 1):
            q = p + d * L
            out.append((f'f_{name}{k}.{s}', tuple(p), tuple(q), parent, Vector((0, 1, 0))))
            parent = f'f_{name}{k}.{s}'
            p = q
    by, bz, bn = THUMB['base']
    p = W + Vector((0, by, bz)) + N * bn
    parent = f'hand.{s}'
    pad = (N * 0.75 - Rd * 0.66).normalized()            # 엄지 지문이 보는 쪽(손바닥·검지 쪽)
    for k, (L, (ar, an)) in enumerate(zip(THUMB['lens'], THUMB['dirs']), 1):
        ar, an = math.radians(ar), math.radians(an)
        d = ((D * math.cos(ar) + Rd * math.sin(ar)) * math.cos(an) + N * math.sin(an)).normalized()
        z = d.cross(pad).normalized() * sg               # 굽힘 축: 왼손 +Z로 돌리면 지문 쪽으로 굽음
        q = p + d * L
        out.append((f'f_thumb{k}.{s}', tuple(p), tuple(q), parent, z))
        parent = f'f_thumb{k}.{s}'
        p = q
    return out
for s_ in ('L', 'R'):
    BONES += finger_bones(s_)

arm_data = bpy.data.armatures.new('PlayerRig')
arm = bpy.data.objects.new('PlayerRig', arm_data)
COL.objects.link(arm)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='EDIT')
eb = arm_data.edit_bones
ROLL = {'up': Vector((0, -1, 0)), 'down': Vector((0, 1, 0)), 'fwd': Vector((0, 0, -1)), 'side': Vector((0, 0, 1))}
for name, h, t, parent, kind in BONES:
    b = eb.new(name)
    b.head, b.tail = h, t
    b.align_roll(ROLL[kind] if isinstance(kind, str) else kind)
    if parent:
        b.parent = eb[parent]
bpy.ops.object.mode_set(mode='OBJECT')
for pb in arm.pose.bones:
    pb.rotation_mode = 'YXZ'   # 비틀기 먼저 → 굽힘 → 벌림

def attach(ob, bone):
    w = ob.matrix_world.copy()
    ob.parent = arm
    ob.parent_type = 'BONE'
    ob.parent_bone = bone
    ob.matrix_world = w

# ── 몸(검은 마네킹) ───────────────────────────────────
P = {}
def part(key, ob, bone):
    ob.name = 'P_' + key
    attach(ob, bone)
    P[key] = ob

part('Head', ellipsoid('h', (0, 0.005, 1.705), (0.093, 0.103, 0.118), M['skin']), 'head')
part('Neck', lathe('n', (0, 0.01, 1.49), (0, 0.01, 1.63), [0.056, 0.052], M['skin'], caps=False), 'neck')
part('Chest', ellipsoid('c', (0, 0.005, 1.365), (0.205, 0.128, 0.175), M['jersey']), 'chest')
part('Belly', ellipsoid('b', (0, 0.0, 1.16), (0.172, 0.118, 0.15), M['jersey']), 'spine')
part('Collar', lathe('cl', (0, 0.01, 1.49), (0, 0.01, 1.515), [0.075, 0.07], M['team'], caps=False), 'chest')
part('Pelvis', ellipsoid('pv', (0, 0.008, 0.975), (0.172, 0.122, 0.115), M['pants']), 'hips')
part('Belt', lathe('bt', (0, 0.006, 1.03), (0, 0.006, 1.065), [0.168, 0.168], M['belt'], caps=False, squash=(1.0, 0.72)), 'hips')
for s, sg in (('L', 1), ('R', -1)):
    sho, elb, wri = Vector(J[f'sho.{s}']), Vector(J[f'elb.{s}']), Vector(J[f'wri.{s}'])
    part(f'Sleeve.{s}', lathe('sl', sho + Vector((0, 0, 0.02)), sho.lerp(elb, 0.55), [0.075, 0.068, 0.063], M['jersey']), f'upperarm.{s}')
    part(f'SleeveBand.{s}', lathe('sb', sho.lerp(elb, 0.5), sho.lerp(elb, 0.58), [0.065, 0.064], M['team'], caps=False), f'upperarm.{s}')
    part(f'UpperArm.{s}', lathe('ua', sho, elb, [0.058, 0.05, 0.045], M['skin']), f'upperarm.{s}')
    part(f'Forearm.{s}', lathe('fa', elb, wri, [0.046, 0.043, 0.034], M['skin']), f'forearm.{s}')
    part(f'Hand.{s}', ellipsoid('hd', (wri.x + 0.002 * sg, wri.y - 0.004, wri.z - 0.052), (0.018, 0.045, 0.05), M['skin']), f'hand.{s}')
    for fname in list(FINGERS) + ['thumb']:
        for k in range(1, 4):
            b = arm_data.bones[f'f_{fname}{k}.{s}']
            part(f'Finger_{fname}{k}.{s}', lathe('fg', b.head_local, b.tail_local, [0.0085 if fname != 'thumb' else 0.0105] * 2, M['skin'], seg=10), f'f_{fname}{k}.{s}')
    leg, kne, ank = Vector(J[f'leg.{s}']), Vector(J[f'kne.{s}']), Vector(J[f'ank.{s}'])
    part(f'Thigh.{s}', lathe('th', leg + Vector((0, 0, 0.03)), kne, [0.092, 0.085, 0.07, 0.064], M['pants']), f'thigh.{s}')
    part(f'Knee.{s}', lathe('kn', kne, kne.lerp(ank, 0.42), [0.066, 0.062, 0.058], M['pants']), f'shin.{s}')
    part(f'Sock.{s}', lathe('so', kne.lerp(ank, 0.38), ank + Vector((0, 0, 0.03)), [0.05, 0.046, 0.036], M['team']), f'shin.{s}')
    part(f'Shoe.{s}', ellipsoid('sh', (ank.x, ank.y - 0.055, 0.045), (0.05, 0.128, 0.046), M['shoe']), f'foot.{s}')

# ── 장비(웹에서 켜고 끔) ───────────────────────────────
part('Cap', ellipsoid('cp', (0, 0.008, 1.748), (0.1, 0.11, 0.08), M['team']), 'head')
part('CapBrim', ellipsoid('cb', (0, -0.115, 1.73), (0.082, 0.075, 0.009), M['team'], rot=(-8, 0, 0)), 'head')
part('Helmet', ellipsoid('hm', (0, 0.012, 1.738), (0.118, 0.13, 0.1), M['helmet']), 'head')
part('HelmetFlap', ellipsoid('hf', (0.098, -0.005, 1.675), (0.035, 0.07, 0.07), M['helmet']), 'head')
part('HelmetBrim', ellipsoid('hb', (0, -0.12, 1.705), (0.085, 0.06, 0.01), M['helmet'], rot=(-12, 0, 0)), 'head')
wl = Vector(J['wri.L'])
part('Glove', ellipsoid('gl', (wl.x + 0.03, wl.y - 0.025, 0.83), (0.045, 0.1, 0.135), M['leather'], rot=(0, 0, 8)), 'hand.L')
part('GloveThumb', ellipsoid('gt', (wl.x - 0.02, wl.y - 0.08, 0.86), (0.03, 0.045, 0.07), M['leather'], rot=(25, 0, 0)), 'hand.L')
part('GloveWeb', ellipsoid('gw', (wl.x + 0.0, wl.y - 0.07, 0.94), (0.03, 0.05, 0.05), M['lace']), 'hand.L')
wr = Vector(J['wri.R'])
knob = Vector((wr.x + 0.027, wr.y + 0.035, 0.838))      # 손바닥 쪽으로 나와 손가락 뿌리에 걸침
bat_dir = Vector((0, -1.0, 0.12)).normalized()
part('Bat', lathe('bat', knob - bat_dir * 0.03, knob + bat_dir * 0.84,
                  [0.019, 0.013, 0.013, 0.014, 0.016, 0.021, 0.027, 0.031, 0.033, 0.033], M['wood'], seg=16), 'hand.R')
# 포수 장비
part('CatcherHelmet', ellipsoid('ch', (0, 0.015, 1.73), (0.115, 0.125, 0.105), M['gear']), 'head')
part('CatcherMask', ellipsoid('cm', (0, -0.075, 1.68), (0.095, 0.06, 0.12), M['cage']), 'head')
part('ChestProtector', ellipsoid('cpr', (0, -0.04, 1.25), (0.2, 0.11, 0.27), M['gear']), 'chest')
for s in ('L', 'R'):
    kne, ank = Vector(J[f'kne.{s}']), Vector(J[f'ank.{s}'])
    part(f'ShinGuard.{s}', lathe('sg', kne + Vector((0, -0.02, 0.06)), ank + Vector((0, -0.02, 0.05)), [0.075, 0.068, 0.06], M['gear'], squash=(1.0, 1.15)), f'shin.{s}')

def export_player():
    bpy.ops.object.select_all(action='DESELECT')
    for o in COL.objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = arm
    path = os.path.join(OUT, 'player.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=False,
                              export_animations=True, export_animation_mode='NLA_TRACKS', export_force_sampling=True,
                              export_frame_step=1, export_lights=False, export_cameras=False)
    print('exported', path, os.path.getsize(path) // 1024, 'KB')

print('parts', len(P))

# ── 동작 굽기(build_motion.py) → 내보내기 ─────────────────
_mp = os.path.join(HERE, 'build_motion.py')
exec(compile(open(_mp, encoding='utf-8').read(), _mp, 'exec'), {'__file__': _mp, '__name__': '__main__'})
bpy.app.driver_namespace['bb_export'] = export_player
export_player()
