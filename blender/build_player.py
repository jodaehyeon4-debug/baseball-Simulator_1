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

BONES = [  # 이름, 머리, 꼬리, 부모, 방향(up/down/fwd)
    ('root', (0, 0, 0), (0, 0, 0.25), None, 'up'),
    ('hips', J['hip'], J['spine'], 'root', 'up'),
    ('spine', J['spine'], J['chest'], 'hips', 'up'),
    ('chest', J['chest'], J['neck'], 'spine', 'up'),
    ('neck', J['neck'], J['head'], 'chest', 'up'),
    ('head', J['head'], (0, 0, 1.83), 'neck', 'up'),
]
for s in ('L', 'R'):
    BONES += [
        (f'upperarm.{s}', J[f'sho.{s}'], J[f'elb.{s}'], 'chest', 'down'),
        (f'forearm.{s}', J[f'elb.{s}'], J[f'wri.{s}'], f'upperarm.{s}', 'down'),
        (f'hand.{s}', J[f'wri.{s}'], (J[f'wri.{s}'][0], J[f'wri.{s}'][1] - 0.01, 0.80), f'forearm.{s}', 'down'),
        (f'thigh.{s}', J[f'leg.{s}'], J[f'kne.{s}'], 'hips', 'down'),
        (f'shin.{s}', J[f'kne.{s}'], J[f'ank.{s}'], f'thigh.{s}', 'down'),
        (f'foot.{s}', J[f'ank.{s}'], (J[f'ank.{s}'][0], -0.15, 0.03), f'shin.{s}', 'fwd'),
    ]

# 손가락(오른손 기준 좌표, 왼손은 x 반전). 손바닥은 몸 쪽(오른손 +X)을 봄, 손가락은 아래로.
FINGERS = {  # 이름: (MCP y 위치, 마디 길이 3개)
    'index': (-0.032, (0.042, 0.025, 0.020)), 'middle': (-0.011, (0.047, 0.029, 0.022)),
    'ring': (0.010, (0.044, 0.027, 0.021)), 'pinky': (0.028, (0.034, 0.020, 0.018)),
}
def finger_bones(s):
    sg = 1 if s == 'L' else -1
    wx, wy, wz = J[f'wri.{s}']
    out = []
    for name, (fy, lens) in FINGERS.items():
        x, y, z = wx - 0.004 * sg, wy + fy, wz - 0.095 + (0.006 if name == 'middle' else 0)
        parent = f'hand.{s}'
        for k, L in enumerate(lens, 1):
            out.append((f'f_{name}{k}.{s}', (x, y, z), (x, y, z - L), parent, 'down'))
            parent = f'f_{name}{k}.{s}'
            z -= L
    th = [(wx - 0.012 * sg, wy - 0.022, wz - 0.03)]
    for d in ((-0.012 * sg, -0.025, -0.03), (-0.008 * sg, -0.02, -0.025), (-0.005 * sg, -0.015, -0.02)):
        th.append(tuple(a + b for a, b in zip(th[-1], d)))
    parent = f'hand.{s}'
    for k in range(3):
        out.append((f'f_thumb{k + 1}.{s}', th[k], th[k + 1], parent, 'down'))
        parent = f'f_thumb{k + 1}.{s}'
    return out
for s_ in ('L', 'R'):
    BONES += finger_bones(s_)

arm_data = bpy.data.armatures.new('PlayerRig')
arm = bpy.data.objects.new('PlayerRig', arm_data)
COL.objects.link(arm)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='EDIT')
eb = arm_data.edit_bones
for name, h, t, parent, kind in BONES:
    b = eb.new(name)
    b.head, b.tail = h, t
    b.align_roll({'up': Vector((0, -1, 0)), 'down': Vector((0, 1, 0)), 'fwd': Vector((0, 0, -1))}[kind])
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
knob = Vector((wr.x, wr.y - 0.01, 0.855))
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

# ── 동작(포즈 → 키프레임) ──────────────────────────────
UP = {'root', 'hips', 'spine', 'chest', 'neck', 'head'}
def euler(bone, flex=0.0, abd=0.0, twist=0.0):
    f, a, t = math.radians(flex), math.radians(abd), math.radians(twist)
    if bone in UP:
        # 몸통 뼈의 값은 (숙임, 돌기, 기울임): 앞으로 숙임 / 왼쪽으로 돎 / 오른쪽으로 기울임
        return (f, a, t)
    if bone.startswith('foot'):
        return (f, 0, 0)
    if bone.endswith('.L'):
        return (-f, t, -a)                      # 앞으로 듦 / 바깥(왼쪽)으로 벌림
    return (-f, -t, a)

# 무릎·팔꿈치는 '굽힘(bend)'을 양수로 쓰도록 변환
def knee(b):  return (-b, 0, 0)
def elbow(b): return (b, 0, 0)

def pose(**kw):
    """kw 키: 뼈 이름(점은 _로). 값: (flex, abd, twist) 또는 숫자. shin/forearm은 굽힘 각도. hips_loc=(x,y,z)."""
    return kw

def apply_pose(p):
    out = {}
    for pb in arm.pose.bones:
        key = pb.name.replace('.', '_')
        v = p.get(key, 0)
        if isinstance(v, (int, float)):
            v = (v, 0, 0)
        if pb.name.startswith('shin'):
            e = euler(pb.name, -v[0], v[1], v[2])        # 굽힘 → 뒤로
        elif pb.name.startswith('forearm'):
            e = euler(pb.name, v[0], v[1], v[2])         # 굽힘 → 앞/위로
        else:
            e = euler(pb.name, *v)
        pb.rotation_euler = e
        pb.location = (0, 0, 0)
    hl = p.get('hips_loc')
    if hl:
        arm.pose.bones['hips'].location = hl              # 뼈 기준: y = 위
    return out

def mirror(p):
    q = {}
    for k, v in p.items():
        if k.endswith('_L'):
            q[k[:-2] + '_R'] = v
        elif k.endswith('_R'):
            q[k[:-2] + '_L'] = v
        elif k in ('hips', 'spine', 'chest', 'neck', 'head', 'root') and not isinstance(v, (int, float)):
            q[k] = (v[0], -v[1], -v[2])
        else:
            q[k] = v
    return q

def merge(*ps, **kw):
    out = {}
    for p in ps:
        out.update(p)
    out.update(kw)
    return out

# 기준: blender/motion_reference.md (실제 투구·타격·수비·주루·포수·심판 자료를 보고 정리)
# 몸통 뼈 값 = (숙임, 돌기+왼쪽, 기울임+오른쪽) / 팔다리 = (앞으로 듦, 바깥으로 벌림, 비틀기) / shin·forearm = 굽힘 각도
# 'bat': 오른손을 자동으로 돌려 배트가 이 방향(월드)을 향하게 함
ARMS_DOWN = dict(upperarm_L=(0, 8, 0), upperarm_R=(0, 8, 0), forearm_L=8, forearm_R=8)
IDLE = merge(ARMS_DOWN)
STAND = merge(ARMS_DOWN)
READY = merge(dict(hips=(25, 0, 0), spine=(10, 0, 0), chest=(5, 0, 0), neck=(-30, 0, 0), head=(-5, 0, 0),
                   thigh_L=(45, 18, 0), thigh_R=(45, 18, 0), shin_L=70, shin_R=70, foot_L=22, foot_R=22,
                   upperarm_L=(45, 10, 0), upperarm_R=(42, 10, 0), forearm_L=40, forearm_R=45), hips_loc=(0, -0.2, 0))
LEAD = merge(dict(hips=(25, 0, 0), spine=(15, 0, 0), neck=(-30, 0, 0), thigh_L=(40, 22, 0), thigh_R=(40, 22, 0),
                  shin_L=60, shin_R=60, foot_L=18, foot_R=18, upperarm_L=(30, 10, 0), upperarm_R=(30, 10, 0),
                  forearm_L=20, forearm_R=20), hips_loc=(0, -0.17, 0))
SQUAT = merge(dict(hips=(10, 0, 0), spine=(5, 0, 0), neck=(-10, 0, 0), thigh_L=(100, 30, 0), thigh_R=(100, 30, 0),
                   shin_L=140, shin_R=140, foot_L=35, foot_R=35,
                   upperarm_L=(65, 10, 0), forearm_L=25, upperarm_R=(-40, 15, 0), forearm_R=60), hips_loc=(0, -0.52, 0))
UMP_READY = merge(dict(hips=(35, 0, 0), spine=(20, 0, 0), chest=(10, 0, 0), neck=(-45, 0, 0), head=(-10, 0, 0),
                       thigh_L=(58, 22, 0), thigh_R=(52, 30, 0), shin_L=82, shin_R=78, foot_L=22, foot_R=22,
                       upperarm_L=(40, 15, 0), upperarm_R=(35, 15, 0), forearm_L=40, forearm_R=40), hips_loc=(0, -0.24, 0))
STANCE = merge(dict(hips=(10, -5, 0), spine=(5, -5, 0), chest=(5, -8, 0), neck=(-5, 70, 0), head=(0, 15, 0),
                    thigh_L=(12, 16, 0), thigh_R=(14, 16, 0), shin_L=25, shin_R=25, foot_L=8, foot_R=8,
                    upperarm_R=(30, 60, 0), forearm_R=115, upperarm_L=(60, -35, 0), forearm_L=100),
               hips_loc=(0, -0.05, 0), bat=(-0.45, 0.35, 0.82))
SET = merge(dict(root=(0, -90, 0), neck=(0, 60, 0), head=(0, 25, 0), shin_L=5, shin_R=5,
                 upperarm_L=(25, -15, 0), upperarm_R=(25, -15, 0), forearm_L=110, forearm_R=110))

CLIPS = {}
def clip(name, keys, loop=False):
    CLIPS[name] = (keys, loop)

clip('Idle', [(0, IDLE), (30, merge(IDLE, chest=(-2, 0, 0), upperarm_L=(0, 10, 0))), (60, IDLE)], loop=True)
clip('Ready', [(0, READY), (20, merge(READY, hips_loc=(0, -0.22, 0), hips=(25, 0, 3))), (40, READY)], loop=True)
clip('Lead', [(0, LEAD), (24, merge(LEAD, hips=(25, 0, -3), hips_loc=(0, -0.18, 0))), (48, LEAD)], loop=True)
clip('CatcherSquat', [(0, SQUAT), (30, merge(SQUAT, upperarm_L=(70, 8, 0))), (60, SQUAT)], loop=True)
clip('UmpReady', [(0, UMP_READY), (40, merge(UMP_READY, hips_loc=(0, -0.25, 0))), (80, UMP_READY)], loop=True)
clip('BatStance', [(0, STANCE), (20, merge(STANCE, chest=(5, -11, 0))), (40, STANCE)], loop=True)

# 투구(오른손): 0 셋 → 10 최고 무릎 → 17 손 떨어짐 → 23 앞발 착지 → 27 공 놓음 → 35 팔로스루 → 48 수비 자세
# 팔 각도(폼)별로 몸통 기울기·팔 높이·골반 높이·뒷다리가 달라짐
SLOTS = {   # 기울기(+오른쪽=팔 쪽), 공 놓을 때 위팔(앞듦, 벌림), 아래팔 굽힘, 골반 높이, 뒷무릎, 상체 숙임
    'over':  dict(lean=-24, rel=(168, 22), fore=12, hip=-0.40, bknee=45, flex=18, cock=(5, 95, -90)),
    'three': dict(lean=-10, rel=(150, 40), fore=15, hip=-0.42, bknee=50, flex=15, cock=(0, 90, -90)),
    'side':  dict(lean=12, rel=(92, 88), fore=12, hip=-0.48, bknee=62, flex=24, cock=(-10, 88, -60)),
    'sub':   dict(lean=32, rel=(35, 62), fore=10, hip=-0.62, bknee=105, flex=48, cock=(-35, 55, -20)),
}
def pitch_keys(slot):
    c = SLOTS[slot]
    contact = merge(dict(root=(0, -90, 0), hips=(5, 30, 0), spine=(0, -15, -5), chest=(0, -15, -5), neck=(0, 60, 0), head=(0, 20, 0),
                         thigh_L=(37, 65, 0), shin_L=50, thigh_R=(-22, 39, 0), shin_R=15 + max(0, c['bknee'] - 50) * 0.5,
                         upperarm_R=c['cock'], forearm_R=95 if slot != 'sub' else 50, upperarm_L=(10, 85, 0), forearm_L=15),
                    hips_loc=(0, c['hip'] - 0.02, 0))
    release = merge(dict(root=(0, -90, 0), hips=(15 + c['flex'] * 0.3, 80, 0), spine=(c['flex'] * 0.6, 10, c['lean'] * 0.4),
                         chest=(c['flex'] * 0.6, 10, c['lean'] * 0.6), neck=(-10 - c['flex'] * 0.3, -10, -c['lean'] * 0.4),
                         thigh_L=(85, 10, 0), shin_L=30 + (20 if slot == 'sub' else 0), thigh_R=(-45, 5, 0), shin_R=c['bknee'],
                         upperarm_R=(c['rel'][0], c['rel'][1], 0), forearm_R=c['fore'], upperarm_L=(20, 20, 0), forearm_L=110),
                    hips_loc=(0, c['hip'], 0))
    follow = merge(dict(root=(0, -90, 0), hips=(35 + c['flex'] * 0.2, 95, 0), spine=(25 + c['flex'] * 0.3, 5, c['lean'] * 0.3),
                        chest=(15, 5, 0), neck=(-35, 0, 0), thigh_L=(95, 0, 0), shin_L=40, thigh_R=(-35, 10, 0), shin_R=100,
                        upperarm_R=(60 if slot != 'sub' else 40, -30, 0), forearm_R=30, upperarm_L=(0, 30, 0), forearm_L=100),
                   hips_loc=(0, c['hip'] + 0.02, 0))
    return [
        (0, SET),
        (10, merge(SET, spine=(-5, 0, 0), thigh_L=(95, 0, 0), shin_L=95, shin_R=8)),
        (17, merge(dict(root=(0, -90, 0), hips=(0, 10, 0), chest=(0, -10, 0), neck=(0, 70, 0), head=(0, 15, 0),
                        thigh_L=(40, 40, 0), shin_L=50, thigh_R=(10, 0, 0), shin_R=30,
                        upperarm_R=(-40, 35, 0), forearm_R=20, upperarm_L=(40, 70, 0), forearm_L=20), hips_loc=(0, -0.1, 0))),
        (23, contact), (27, release), (35, follow), (48, READY),
    ]
clip('Pitch', pitch_keys('three'))
clip('PitchOver', pitch_keys('over'))
clip('PitchSide', pitch_keys('side'))
clip('PitchSub', pitch_keys('sub'))
# 와인드업: 홈을 보고 손을 모음 → 뒤로 한 발 → 손 머리 위 → 축발 돌리며 다리 들기 (이후 스리쿼터와 같음, 16프레임 늦음)
WIND0 = merge(dict(upperarm_L=(30, -15, 0), upperarm_R=(30, -15, 0), forearm_L=110, forearm_R=110, neck=(-5, 0, 0)))
WIND1 = merge(dict(thigh_L=(-18, 0, 0), shin_L=20, upperarm_L=(150, -10, 0), upperarm_R=(150, -10, 0), forearm_L=80, forearm_R=80, spine=(-4, 0, 0)))
WIND2 = merge(SET, root=(0, -60, 0), thigh_L=(-5, 0, 0), upperarm_L=(120, -10, 0), upperarm_R=(120, -10, 0), forearm_L=90, forearm_R=90)
clip('PitchWindup', [(0, WIND0), (7, WIND1), (13, WIND2)] + [(f + 16, p) for f, p in pitch_keys('three')[1:]])
# 스윙(오른손 타자, 홈플레이트를 바라봄, 투수는 +X): 14프레임이 맞는 순간
clip('Swing', [
    (0, STANCE),
    (6, merge(STANCE, spine=(5, -12, 0), chest=(5, -15, 0), upperarm_R=(25, 65, 0), thigh_L=(18, 8, 0), shin_L=32, bat=(-0.6, 0.3, 0.74))),
    (10, merge(STANCE, spine=(5, -12, 0), chest=(5, -15, 0), upperarm_R=(25, 65, 0), thigh_L=(10, 26, 0), shin_L=15,
               hips_loc=(0, -0.07, 0), bat=(-0.6, 0.3, 0.74))),
    (14, merge(dict(hips=(10, 85, 0), spine=(8, 10, 0), chest=(5, 5, 0), neck=(-15, -70, 0), head=(-10, -15, 0),
                    thigh_L=(38, 0, 0), shin_L=0, thigh_R=(-15, 5, 0), shin_R=50, foot_R=20,
                    upperarm_L=(70, -40, 0), forearm_L=5, upperarm_R=(40, 20, 0), forearm_R=85),
               hips_loc=(0, -0.09, 0), bat=(-0.15, -0.98, -0.05))),
    (17, merge(dict(hips=(8, 95, 0), spine=(6, 12, 0), chest=(5, 15, 0), neck=(-12, -80, 0), head=(-8, -10, 0),
                    thigh_L=(36, 0, 0), shin_L=0, thigh_R=(-12, 5, 0), shin_R=55, foot_R=25,
                    upperarm_L=(80, -20, 0), forearm_L=5, upperarm_R=(75, -25, 0), forearm_R=15),
               hips_loc=(0, -0.09, 0), bat=(0.6, -0.8, 0.0))),
    (24, merge(dict(hips=(5, 100, 0), spine=(0, 20, 0), chest=(0, 20, -5), neck=(-5, -90, 0),
                    thigh_L=(35, 0, 0), shin_L=5, thigh_R=(-10, 0, 0), shin_R=60, foot_R=30,
                    upperarm_L=(70, 80, 0), forearm_L=110, upperarm_R=(110, -40, 0), forearm_R=100),
               hips_loc=(0, -0.06, 0), bat=(-0.55, 0.8, -0.15))),
    (34, merge(dict(hips=(5, 100, 0), spine=(0, 20, 0), chest=(0, 20, -5), neck=(-5, -90, 0),
                    thigh_L=(35, 0, 0), shin_L=5, thigh_R=(-10, 0, 0), shin_R=60, foot_R=30,
                    upperarm_L=(70, 80, 0), forearm_L=110, upperarm_R=(110, -40, 0), forearm_R=100),
               hips_loc=(0, -0.06, 0), bat=(-0.55, 0.8, -0.15))),
])
BUNT = merge(dict(hips=(15, 70, 0), spine=(8, 10, 0), chest=(5, 10, 0), neck=(-15, -10, 0),
                  thigh_L=(25, 15, 0), thigh_R=(25, 15, 0), shin_L=45, shin_R=45,
                  upperarm_R=(60, 10, 0), forearm_R=60, upperarm_L=(70, -10, 0), forearm_L=30),
             hips_loc=(0, -0.12, 0), bat=(0.1, -0.97, 0.2))
clip('Bunt', [(0, STANCE), (10, BUNT), (40, BUNT)])
RUN_A = merge(dict(hips=(10, 6, 0), spine=(8, 0, 0), neck=(-14, -4, 0), thigh_L=(62, 0, 0), shin_L=75, thigh_R=(-28, 0, 0), shin_R=30, foot_R=-10,
                   upperarm_R=(55, 6, 0), forearm_R=95, upperarm_L=(-45, 6, 0), forearm_L=85), hips_loc=(0, -0.02, 0))
RUN_B = merge(dict(hips=(10, 0, 0), spine=(8, 0, 0), neck=(-14, 0, 0), thigh_L=(15, 0, 0), shin_L=35, thigh_R=(20, 0, 0), shin_R=110,
                   upperarm_R=(5, 6, 0), forearm_R=90, upperarm_L=(5, 6, 0), forearm_L=90), hips_loc=(0, 0.03, 0))
clip('Run', [(0, RUN_A), (5, RUN_B), (10, mirror(RUN_A)), (15, mirror(RUN_B)), (20, RUN_A)], loop=True)
SLIDE_SIT = merge(dict(hips=(-45, 0, 0), spine=(5, 0, 0), chest=(5, 0, 0), neck=(20, 0, 0),
                       thigh_L=(45, 0, 0), shin_L=0, thigh_R=(25, 15, 0), shin_R=110,
                       upperarm_L=(150, 20, 0), upperarm_R=(150, 20, 0), forearm_L=20, forearm_R=20), hips_loc=(0, -0.77, 0))
clip('Slide', [
    (0, RUN_A),
    (6, merge(dict(hips=(-25, 0, 0), spine=(15, 0, 0), chest=(5, 0, 0), neck=(10, 0, 0), thigh_L=(70, 0, 0), shin_L=10,
                   thigh_R=(60, 10, 0), shin_R=80, upperarm_L=(120, 25, 0), upperarm_R=(120, 25, 0), forearm_L=20, forearm_R=20),
               hips_loc=(0, -0.35, 0))),
    (12, SLIDE_SIT), (30, SLIDE_SIT),
])
clip('CatchHigh', [
    (0, merge(STAND, thigh_L=(10, 10, 0), thigh_R=(10, 10, 0), shin_L=15, shin_R=15)),
    (8, merge(dict(neck=(-35, 0, 0), head=(-10, 0, 0), thigh_L=(10, 10, 0), thigh_R=(10, 10, 0), shin_L=15, shin_R=15,
                   upperarm_L=(165, 10, 0), forearm_L=15, upperarm_R=(160, -5, 0), forearm_R=25))),
    (14, merge(dict(neck=(-30, 0, 0), thigh_L=(14, 10, 0), thigh_R=(14, 10, 0), shin_L=22, shin_R=22,
                    upperarm_L=(150, 10, 0), forearm_L=30, upperarm_R=(140, -5, 0), forearm_R=40), hips_loc=(0, -0.03, 0))),
    (24, merge(dict(upperarm_L=(40, -5, 0), forearm_L=110, upperarm_R=(35, -5, 0), forearm_R=110))),
])
clip('Field', [
    (0, READY),
    (8, merge(dict(hips=(50, 0, 0), spine=(20, 0, 0), neck=(-50, 0, 0), head=(-10, 0, 0), thigh_L=(85, 30, 0), thigh_R=(85, 30, 0),
                   shin_L=100, shin_R=100, foot_L=25, foot_R=25, upperarm_L=(55, 10, 0), forearm_L=5, upperarm_R=(60, -5, 0), forearm_R=30),
               hips_loc=(0, -0.42, 0))),
    (14, merge(dict(hips=(30, 0, 0), spine=(10, 0, 0), neck=(-25, 0, 0), thigh_L=(55, 25, 0), thigh_R=(55, 25, 0), shin_L=70, shin_R=70,
                    upperarm_L=(40, -5, 0), forearm_L=100, upperarm_R=(35, -5, 0), forearm_R=105), hips_loc=(0, -0.25, 0))),
    (22, merge(dict(hips=(10, 0, 0), thigh_L=(20, 20, 0), thigh_R=(20, 20, 0), shin_L=30, shin_R=30,
                    upperarm_R=(0, 90, -90), forearm_R=100, upperarm_L=(20, 70, 0), forearm_L=15), hips_loc=(0, -0.08, 0))),
])
# 송구(오른손 야수): 14프레임에 공을 놓음
clip('Throw', [
    (0, merge(dict(upperarm_L=(25, -15, 0), forearm_L=110, upperarm_R=(25, -15, 0), forearm_R=110, shin_L=10, shin_R=10))),
    (6, merge(dict(root=(0, -70, 0), neck=(0, 60, 0), thigh_L=(20, 30, 0), shin_L=30, upperarm_R=(-30, 60, 0), forearm_R=60,
                   upperarm_L=(20, 70, 0), forearm_L=20))),
    (10, merge(dict(root=(0, -70, 0), hips=(5, 30, 0), neck=(0, 45, 0), thigh_L=(20, 45, 0), shin_L=25, thigh_R=(-5, 20, 0), shin_R=25,
                    upperarm_R=(0, 90, -90), forearm_R=100, upperarm_L=(20, 80, 0), forearm_L=15), hips_loc=(0, -0.12, 0))),
    (14, merge(dict(root=(0, -70, 0), hips=(15, 70, 0), spine=(10, 5, 0), chest=(10, 10, -8), neck=(-10, -10, 0),
                    thigh_L=(60, 10, 0), shin_L=25, thigh_R=(-30, 5, 0), shin_R=40,
                    upperarm_R=(145, 40, 0), forearm_R=15, upperarm_L=(20, 20, 0), forearm_L=100), hips_loc=(0, -0.15, 0))),
    (22, merge(dict(root=(0, -70, 0), hips=(30, 85, 0), spine=(20, 5, 0), neck=(-25, 0, 0),
                    thigh_L=(70, 0, 0), shin_L=35, thigh_R=(-20, 10, 0), shin_R=80,
                    upperarm_R=(60, -30, 0), forearm_R=35, upperarm_L=(0, 30, 0), forearm_L=100), hips_loc=(0, -0.15, 0))),
])
# 심판 수신호(실제 수신호 표 기준)
HAMMER_UP = merge(STAND, upperarm_R=(5, 88, -90), forearm_R=100)
HAMMER_DOWN = merge(STAND, upperarm_R=(40, 70, -60), forearm_R=70, chest=(4, 8, 0))
clip('UmpStrike', [(0, UMP_READY), (8, STAND), (14, HAMMER_UP), (20, HAMMER_DOWN), (40, HAMMER_DOWN)])
clip('UmpOut', [(0, STAND), (8, HAMMER_UP), (14, HAMMER_DOWN), (34, HAMMER_DOWN)])
SAFE_IN = merge(STAND, upperarm_L=(88, -25, 0), upperarm_R=(88, -25, 0), forearm_L=5, forearm_R=5)
SAFE_OUT = merge(STAND, upperarm_L=(5, 88, 0), upperarm_R=(5, 88, 0), forearm_L=0, forearm_R=0)
clip('UmpSafe', [(0, STAND), (8, SAFE_IN), (16, SAFE_OUT), (36, SAFE_OUT)])
FOUL_UP = merge(STAND, upperarm_L=(175, 8, 0), upperarm_R=(175, 8, 0), forearm_L=0, forearm_R=0)
clip('UmpFoul', [(0, STAND), (10, FOUL_UP), (34, FOUL_UP)])
POINT = merge(STAND, upperarm_R=(85, 5, 0), forearm_R=0)
clip('UmpFair', [(0, STAND), (10, POINT), (30, POINT)])
FLY_UP = merge(STAND, upperarm_R=(178, 5, 0), forearm_R=0)
clip('UmpInfieldFly', [(0, STAND), (10, FLY_UP), (34, FLY_UP)])

# 배트 방향 맞추기: 오른손 각도를 찾아 배트가 목표 방향을 보게 함
BAT_REST = bat_dir.copy()
def solve_bat(target):
    target = Vector(target).normalized()
    bat = bpy.data.objects['P_Bat']
    hb = arm.pose.bones['hand.R']
    def score(fl, ab, tw):
        hb.rotation_euler = euler('hand.R', fl, ab, tw)
        bpy.context.view_layer.update()
        d = (bat.matrix_world.to_3x3() @ BAT_REST).normalized()
        return d.dot(target)
    best = (-2, 0, 0, 0)
    for fl in range(-90, 91, 15):
        for ab in range(-60, 61, 20):
            for tw in range(-180, 180, 30):
                sc = score(fl, ab, tw)
                if sc > best[0]:
                    best = (sc, fl, ab, tw)
    _, fl, ab, tw = best
    for step in (8, 4, 2):
        for dfl in (-step, 0, step):
            for dab in (-step, 0, step):
                for dtw in (-step, 0, step):
                    sc = score(fl + dfl, ab + dab, tw + dtw)
                    if sc > best[0]:
                        best = (sc, fl + dfl, ab + dab, tw + dtw)
        _, fl, ab, tw = best
    hb.rotation_euler = euler('hand.R', fl, ab, tw)
    return best


# 왼손을 배트 손잡이(오른손 바로 아래)로: 왼팔 각도 찾기
def solve_grip():
    rig = arm
    hr, hl = rig.pose.bones['hand.R'], rig.pose.bones['hand.L']
    ua, fa = rig.pose.bones['upperarm.L'], rig.pose.bones['forearm.L']
    bat = bpy.data.objects['P_Bat']
    bpy.context.view_layer.update()
    d = (bat.matrix_world.to_3x3() @ BAT_REST).normalized()
    target = (rig.matrix_world @ hr.tail) - d * 0.09
    def cost(fl, ab, tw, el):
        ua.rotation_euler = euler('upperarm.L', fl, ab, tw)
        fa.rotation_euler = euler('forearm.L', el, 0, 0)
        bpy.context.view_layer.update()
        return ((rig.matrix_world @ hl.tail) - target).length
    best = (9, 0, 0, 0, 0)
    for fl in range(-20, 181, 20):
        for ab in range(-80, 81, 20):
            for el in range(0, 141, 20):
                c = cost(fl, ab, 0, el)
                if c < best[0]:
                    best = (c, fl, ab, 0, el)
    _, fl, ab, tw, el = best
    for step in (10, 5, 2):
        for dfl in (-step, 0, step):
            for dab in (-step, 0, step):
                for dtw in (-step * 2, 0, step * 2):
                    for de in (-step, 0, step):
                        c = cost(fl + dfl, ab + dab, tw + dtw, max(0, el + de))
                        if c < best[0]:
                            best = (c, fl + dfl, ab + dab, tw + dtw, max(0, el + de))
        _, fl, ab, tw, el = best
    ua.rotation_euler = euler('upperarm.L', fl, ab, tw)
    fa.rotation_euler = euler('forearm.L', el, 0, 0)
    return best

# 키프레임 넣기 → NLA 트랙(트랙 이름 = 동작 이름)
arm.animation_data_create()
for tr in list(arm.animation_data.nla_tracks):
    arm.animation_data.nla_tracks.remove(tr)
for name, (keys, loop) in CLIPS.items():
    act = bpy.data.actions.new('P_' + name)
    act.use_fake_user = True
    arm.animation_data.action = act
    for f, p in keys:
        apply_pose(p)
        if p.get('bat'):
            bpy.context.view_layer.update()
            res = solve_bat(p['bat'])
            g = solve_grip() if p.get('grip', True) else (0,)
            print(name, f, 'bat fit', round(res[0], 3), 'grip gap(m)', round(g[0], 3))
        for pb in arm.pose.bones:
            pb.keyframe_insert('rotation_euler', frame=f)
            pb.keyframe_insert('location', frame=f)
    arm.animation_data.action = None
    tr = arm.animation_data.nla_tracks.new()
    tr.name = name
    st = tr.strips.new(name, int(keys[0][0]), act)
    tr.mute = True
for pb in arm.pose.bones:
    pb.rotation_euler = (0, 0, 0)
    pb.location = (0, 0, 0)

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

print('parts', len(P), 'clips', len(CLIPS))

# ── 미리보기 도우미(Blender 안에서만) ─────────────────────
GEAR = {'fielder': ['Cap', 'CapBrim', 'Glove', 'GloveThumb', 'GloveWeb'],
        'batter': ['Helmet', 'HelmetFlap', 'HelmetBrim', 'Bat'],
        'catcher': ['CatcherHelmet', 'CatcherMask', 'ChestProtector', 'ShinGuard.L', 'ShinGuard.R', 'Glove', 'GloveThumb', 'GloveWeb'],
        'umpire': ['Cap', 'CapBrim']}
def variant(kind):
    allg = set(sum(GEAR.values(), []))
    for k in allg:
        o = bpy.data.objects.get('P_' + k)
        if o:
            o.hide_viewport = o.hide_render = k not in GEAR[kind]
def play(name, frame=None):
    rig = bpy.data.objects['PlayerRig']
    act = bpy.data.actions['P_' + name]
    rig.animation_data.action = act
    fr = act.frame_range
    bpy.context.scene.frame_start, bpy.context.scene.frame_end = int(fr[0]), int(fr[1])
    bpy.context.scene.frame_set(int(fr[0]) if frame is None else frame)
bpy.app.driver_namespace['bb_variant'] = variant
bpy.app.driver_namespace['bb_play'] = play
bpy.app.driver_namespace['bb_export'] = export_player

export_player()
