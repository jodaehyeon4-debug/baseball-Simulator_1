# Blender에서 실행(build_player.py가 끝에서 부름. 동작만 고칠 때는 이 파일만 다시 돌려도 됨)
# 포즈 표 → 부드러운 곡선으로 매 프레임 굽기 → NLA 트랙(트랙 이름 = 동작 이름)
# 사람다운 움직임을 위한 장치:
#   1) 키 포즈 사이를 스플라인으로 지나가고(딱딱 멈추지 않음), 멈추는 자세에서는 살짝 지나쳤다 돌아옴(오버슈트·정착)
#   2) 몸통 → 어깨 → 팔 순서로 시차를 둠(kinetic chain): 골반이 먼저, 손이 가장 나중
#   3) 팔을 들면 쇄골(어깨)이 따라 올라가고, 위팔·아래팔 비틀기는 여러 뼈가 나눠 맡음
#   4) 디딘 발 고정: 투구·송구·스윙에서 축발/디딤발이 미끄러지지 않고 골반이 그 위로 넘어감
import bpy, math, os
from mathutils import Vector, Matrix, Euler

HERE = os.path.dirname(globals().get('__file__', r'C:\Users\PC\Documents\baseball-rules-3d\scripts\x.py'))
FPS = 30
arm = bpy.data.objects['PlayerRig']
BN = arm.data.bones
PB = arm.pose.bones
for a in list(bpy.data.actions):
    if a.name.startswith('P_'):
        bpy.data.actions.remove(a)
arm.animation_data_create()
arm.animation_data.action = None
for tr in list(arm.animation_data.nla_tracks):
    arm.animation_data.nla_tracks.remove(tr)
UP = {'root', 'hips', 'spine', 'chest', 'neck', 'head'}
for pb in PB:
    # 팔다리: 비틀기 먼저 → 굽힘 → 벌림.  몸통: 먼저 돌고(부모 기준 세로축) → 그 방향으로 숙이고 → 기울임
    pb.rotation_mode = 'ZXY' if pb.name in UP else 'YXZ'
    pb.rotation_euler = (0, 0, 0)
    pb.location = (0, 0, 0)

# ── 포즈 값 → 뼈 회전 ──────────────────────────────────
def euler(bone, flex=0.0, abd=0.0, twist=0.0):
    f, a, t = math.radians(flex), math.radians(abd), math.radians(twist)
    if bone in UP:
        return (f, a, t)                        # 몸통: (숙임, 왼쪽으로 돎, 오른쪽으로 기울임)
    if bone.startswith('foot'):
        return (f, 0, 0)
    if bone.endswith('.L'):
        return (-f, t, -a)                      # 팔다리: (앞으로 듦, 바깥으로 벌림, 안쪽으로 비틂)
    return (-f, -t, a)

def smooth01(x):
    x = min(1.0, max(0.0, x))
    return x * x * (3 - 2 * x)

REST = {b.name: b.matrix_local.to_3x3() for b in BN}
PREV = {}
def set_euler(pb, m):
    e = m.to_euler('YXZ', PREV[pb.name]) if pb.name in PREV else m.to_euler('YXZ')
    pb.rotation_euler = e
    PREV[pb.name] = e.copy()

def set_shoulder(s, f, a, t):
    """위팔 (앞듦, 벌림, 비틀기) → 쇄골 자동 + 위팔 방향 + 비틀기 뼈 2개."""
    name = f'upperarm.{s}'
    sg = 1 if s == 'L' else -1
    U = Euler(euler(name, f, a, 0), 'YXZ').to_matrix()
    Rr = REST[name]
    d = Rr @ U @ Vector((0, 1, 0))                         # 가슴 기준 팔 방향
    elev = math.degrees(math.acos(max(-1.0, min(1.0, -d.z))))
    E = 24 * smooth01((elev - 35) / 115)                   # 팔을 들수록 어깨가 올라감
    side = math.sin(math.radians(min(elev, 90)))
    Pr = (13 * (-d.y) + 9 * max(0.0, -d.x * sg)) * side    # 앞·안쪽으로 뻗으면 어깨를 내밀고, 뒤로 젖히면 당김
    D = Matrix.Rotation(math.radians(-sg * Pr), 3, 'Z') @ Matrix.Rotation(math.radians(-sg * E), 3, 'Y')
    Rc = REST[f'clavicle.{s}']
    set_euler(PB[f'clavicle.{s}'], Rc.transposed() @ D @ Rc)
    set_euler(PB[name], Rr.transposed() @ D.transposed() @ Rr @ U)
    ty = euler(name, 0, 0, t)[1]
    PB[f'armtw1.{s}'].rotation_euler = (0, ty * 0.5, 0)
    PB[f'armtw2.{s}'].rotation_euler = (0, ty, 0)

CH3 = ['root', 'hips', 'spine', 'chest', 'neck', 'head'] + [f'{b}_{s}' for s in 'LR' for b in ('upperarm', 'forearm', 'hand', 'thigh', 'shin', 'foot')]
ANIM = ['root', 'hips', 'spine', 'chest', 'neck', 'head'] + [f'{b}.{s}' for s in 'LR' for b in
        ('clavicle', 'upperarm', 'armtw1', 'armtw2', 'forearm', 'forearmtw', 'hand', 'thigh', 'shin', 'foot')]

def tup(v):
    if isinstance(v, (int, float)):
        return (float(v), 0.0, 0.0)
    return tuple(float(x) for x in v)

def set_bones(vals, loc=None):
    """vals: {채널: (a, b, c)} → 뼈 회전. forearm·shin의 첫 값은 굽힘 각도."""
    for k in ('root', 'hips', 'spine', 'chest', 'neck', 'head'):
        PB[k].rotation_euler = euler(k, *vals.get(k, (0, 0, 0)))
    for s in 'LR':
        set_shoulder(s, *vals.get(f'upperarm_{s}', (0, 0, 0)))
        v = vals.get(f'forearm_{s}', (0, 0, 0))
        PB[f'forearm.{s}'].rotation_euler = euler(f'forearm.{s}', min(150, max(0, v[0])), v[1], v[2])
        v = vals.get(f'hand_{s}', (0, 0, 0))               # 손목: (엄지 쪽으로 꺾음, 손등 쪽으로 젖힘, 엎침)
        e = euler(f'hand.{s}', *v)
        PB[f'hand.{s}'].rotation_euler = e
        PB[f'forearmtw.{s}'].rotation_euler = (0, e[1] * 0.5, 0)
        PB[f'thigh.{s}'].rotation_euler = euler(f'thigh.{s}', *vals.get(f'thigh_{s}', (0, 0, 0)))
        v = vals.get(f'shin_{s}', (0, 0, 0))
        PB[f'shin.{s}'].rotation_euler = euler(f'shin.{s}', -min(155, max(0, v[0])), v[1], v[2])
        PB[f'foot.{s}'].rotation_euler = euler(f'foot.{s}', *vals.get(f'foot_{s}', (0, 0, 0)))
    PB['hips'].location = loc or (0, 0, 0)                  # 뼈 기준: x = 왼쪽, y = 위, z = 앞

def apply_pose(p):
    PREV.clear()
    set_bones({k: tup(p.get(k, 0)) for k in CH3}, p.get('hips_loc'))

def mirror(p):
    q = {}
    for k, v in p.items():
        if k.endswith('_L'):
            q[k[:-2] + '_R'] = v
        elif k.endswith('_R'):
            q[k[:-2] + '_L'] = v
        elif k in ('hips', 'spine', 'chest', 'neck', 'head', 'root') and not isinstance(v, (int, float)):
            q[k] = (v[0], -v[1], -v[2])
        elif k == 'hips_loc':
            q[k] = (-v[0], v[1], v[2])
        else:
            q[k] = v
    return q

def merge(*ps, **kw):
    out = {}
    for p in ps:
        out.update(p)
    out.update(kw)
    return out

# ── 포즈 표 ────────────────────────────────────────────
# 기준: blender/motion_reference.md
# 몸통 = (숙임, 돌기+왼쪽, 기울임+오른쪽) / 팔다리 = (앞으로 듦, 바깥으로 벌림, 안쪽 비틀기) / shin·forearm = 굽힘 각도
# 위팔을 옆으로 90° 벌린 상태(벌림 90)에서는 첫 값이 '수평으로 앞·뒤(+앞)'가 되고, 비틀기 −90이면 팔뚝이 위로 섬(던지는 팔 모양)
# hand = (엄지 쪽 꺾음, 손등 쪽 젖힘, 엎침) / 'bat': 오른손을 자동으로 돌려 배트가 이 방향(월드)을 향하게 함
ARMS_DOWN = dict(upperarm_L=(4, 9, 8), upperarm_R=(4, 9, 8), forearm_L=14, forearm_R=14, hand_L=(0, 0, 10), hand_R=(0, 0, 10))
LEGS_STAND = dict(thigh_L=(2, 5, -4), thigh_R=(2, 5, -4), shin_L=4, shin_R=4)
STAND = merge(ARMS_DOWN, LEGS_STAND)
IDLE = merge(STAND, hips=(0, 0, 2), spine=(1, 0, -1.5), chest=(0, 0, -1), neck=(2, 0, 0), thigh_L=(4, 6, -6), shin_L=9, hips_loc=(-0.012, -0.003, 0))
IDLE2 = merge(STAND, hips=(0, 2, 3), spine=(2, -1, -2), chest=(-2, -1, -1.5), neck=(3, 2, 1), thigh_L=(5, 6, -6), shin_L=11,
              upperarm_L=(5, 10, 8), upperarm_R=(3, 10, 8), forearm_L=16, hips_loc=(-0.018, -0.004, 0))
def turned(p, deg):
    """발 위치(leg_L·leg_R)를 몸이 deg만큼 왼쪽으로 돈 것에 맞춰 돌린 포즈."""
    q = dict(p)
    Rz = Matrix.Rotation(math.radians(deg), 3, 'Z')
    for k in ('leg_L', 'leg_R'):
        if k in q:
            q[k] = (tuple(Rz @ Vector(q[k][0])), tuple(Rz @ Vector(q[k][1]))) + tuple(q[k][2:])
    return q
# 수비 준비 자세: 발은 어깨보다 넓게, 무릎을 굽혀 낮게(발 위치로 적음 → 발이 땅에 정확히 닿음)
READY = merge(dict(hips=(25, 0, 0), spine=(10, 0, 0), chest=(5, 0, 0), neck=(-30, 0, 0), head=(-5, 0, 0),
                   leg_L=((0.15, -0.07, -0.70), (0.25, -1.0, 0.1)), leg_R=((-0.15, -0.07, -0.70), (-0.25, -1.0, 0.1)),
                   upperarm_L=(45, 12, 5), upperarm_R=(42, 12, 5), forearm_L=42, forearm_R=47, hand_L=(0, 10, 20), hand_R=(0, 10, 20)),
              hips_loc=(0, -0.15, 0))
READY2 = merge(READY, hips=(26, 2, 3), spine=(11, -1, -2), upperarm_L=(47, 13, 5), forearm_R=44,
               leg_L=((0.17, -0.07, -0.71), (0.25, -1.0, 0.1)), leg_R=((-0.13, -0.07, -0.71), (-0.25, -1.0, 0.1)))
LEAD = merge(dict(hips=(25, 0, 0), spine=(15, 0, 0), neck=(-30, 0, 0),
                  leg_L=((0.20, -0.06, -0.72), (0.25, -1.0, 0.1)), leg_R=((-0.20, -0.06, -0.72), (-0.25, -1.0, 0.1)),
                  upperarm_L=(30, 10, 8), upperarm_R=(30, 10, 8), forearm_L=20, forearm_R=20), hips_loc=(0, -0.13, 0))
LEAD2 = merge(LEAD, hips=(25, 0, -3), leg_L=((0.18, -0.06, -0.73), (0.25, -1.0, 0.1)), leg_R=((-0.22, -0.06, -0.73), (-0.25, -1.0, 0.1)))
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
SET = merge(dict(root=(0, -90, 0), hips=(2, 0, 0), spine=(3, 0, 0), neck=(-2, 46, 0), head=(0, 38, 0),
                 thigh_L=(4, 7, 0), thigh_R=(4, 7, 0), shin_L=9, shin_R=9, foot_L=4, foot_R=4,
                 upperarm_L=(26, -14, 10), upperarm_R=(24, -14, 10), forearm_L=108, forearm_R=110, hand_R=(0, 5, 30), hand_L=(0, 5, 20)))

CLIPS = {}
def clip(name, keys, loop=False, pins=None, chain=True):
    CLIPS[name] = dict(keys=[(f, dict(p)) for f, p in keys], loop=loop, pins=pins or [], chain=chain)

clip('Idle', [(0, IDLE), (45, IDLE2), (90, IDLE)], loop=True)
clip('Ready', [(0, READY), (24, READY2), (48, READY)], loop=True, pins=[(0, 48, 'R')])
clip('Lead', [(0, LEAD), (24, LEAD2), (48, LEAD)], loop=True, pins=[(0, 48, 'R')])
clip('CatcherSquat', [(0, SQUAT), (30, merge(SQUAT, upperarm_L=(70, 8, 0), spine=(6, 0, 1))), (60, SQUAT)], loop=True)
clip('UmpReady', [(0, UMP_READY), (40, merge(UMP_READY, hips_loc=(0, -0.25, 0), spine=(21, 0, 0))), (80, UMP_READY)], loop=True)
clip('BatStance', [(0, STANCE), (20, merge(STANCE, chest=(5, -11, 0), hips=(10, -6, 1))), (40, STANCE)], loop=True)

# 투구(오른손): 0 셋 → 10 최고 무릎 → 15 손 떨어짐 → 19 스트라이드 → 23 앞발 착지 → 25 팔 최대로 젖힘 → 27 공 놓음
#              → 31 감속 → 36 팔로스루 → 42 뒷발 착지 → 48 수비 자세
# 기준 자료(motion_reference.md 「투구 생체역학」): 보폭 키의 약 75~85%, 착지 때 앞무릎 45°·골반 30° 열림·어깨선 15° 닫힘·
#   던지는 팔 벌림 90°·팔꿈치 90°·바깥 돌림 약 60°·글러브 팔은 홈 쪽으로 뻗음 / 최대 젖힘 170~180°(팔뚝이 뒤로 눕고 가슴을 내밂) /
#   공 놓을 때 앞무릎 35°(버팀)·몸통 앞 숙임 약 36°·옆 기울임 약 23°(글러브 쪽)·글러브는 가슴으로 당김·뒷발은 발끝으로 끌림 /
#   착지→공 놓음 약 0.145초(30fps에서 4프레임) / 팔로스루: 몸통이 깊이 숙여지고 팔이 반대쪽 무릎 바깥까지, 뒷다리가 앞으로 넘어옴
# 팔 각도(폼)는 주로 몸통 옆 기울기로 만들어짐(위팔 벌림은 90~110°에 머묾). lean −= 글러브 쪽(오버핸드), + = 던지는 팔 쪽(잠수함)
SLOTS = {   # 몸통 기울기, 위팔 벌림, 상체 숙임 추가, 팔로스루 팔 높이, 공 놓을 때 골반 높이, 착지 때 골반 낮춤, 착지 때 팔(벌림·바깥 돌림·앞뒤)
    'over':  dict(lean=-46, abd=108, flex=20, fol=60, hipz=0.68, drop=0.48, cock=(92, -66, -18)),
    'three': dict(lean=-32, abd=100, flex=16, fol=52, hipz=0.66, drop=0.49, cock=(88, -58, -20)),
    'side':  dict(lean=-4, abd=90, flex=18, fol=40, hipz=0.62, drop=0.52, cock=(78, -38, -26)),
    'sub':   dict(lean=30, abd=78, flex=44, fol=24, hipz=0.53, drop=0.56, cock=(58, -12, -34)),
}
def pitch_keys(slot):
    c = SLOTS[slot]
    ln, fx = c['lean'], c['flex']
    R = dict(root=(0, -90, 0))
    zr = c['hipz']                                           # 공 놓을 때 골반 관절 높이(디딤발 발목 위)
    xr = math.sqrt(max(0.01, 0.81 ** 2 - zr ** 2))          # 앞무릎 약 35° 굽힘
    zd = c['drop']                                           # 착지 때 골반 관절~발목 높이(낮을수록 보폭이 김)
    xl = math.sqrt(max(0.01, 0.775 ** 2 - zd ** 2))         # 앞다리: 무릎 45° 굽힘
    xb = math.sqrt(max(0.01, 0.825 ** 2 - (zd - 0.03) ** 2))  # 뒷다리: 거의 펴고 뒤꿈치를 듦
    ca, ce, cf = c['cock']
    zb = -(zr + 0.085 - 0.11)                                # 공 놓을 때 뒷발 발목 높이(발끝으로 땅을 끎)
    xbr = math.sqrt(max(0.01, 0.825 ** 2 - zb ** 2))
    lift = merge(SET, hips=(-2, -18, 0), spine=(-5, -8, 2), chest=(0, -6, 0), neck=(-2, 52, 0), head=(0, 30, 0),
                 thigh_L=(112, -14, 0), shin_L=118, foot_L=-25, thigh_R=(4, 5, 0), shin_R=12, foot_R=5,
                 upperarm_L=(30, -16, 10), upperarm_R=(28, -16, 10), forearm_L=112, forearm_R=114)
    brk = merge(R, dict(hips=(2, -14, 4), spine=(-2, -8, 4), chest=(0, -6, 2), neck=(0, 50, 0), head=(0, 30, 0),
                        leg_L=((0.22, -0.24, -0.46), (0.3, -0.7, 0.6), 18), leg_R=((-0.08, 0.03, -0.80), (0.2, -1, 0)),
                        upperarm_R=(-8, 18, 10), forearm_R=40, hand_R=(0, 10, 30),
                        upperarm_L=(40, 30, 10), forearm_L=70))
    stride = merge(R, dict(hips=(2, 4, 6), spine=(-2, -14, 5), chest=(-3, -14, 3), neck=(0, 50, 0), head=(0, 30, 0),
                           leg_L=((0.58, -0.10, -0.50), (0.4, -0.3, 0.9), 10), leg_R=((-0.48, 0.04, -0.64), (0.3, -0.8, -0.3), 8),
                           upperarm_R=(-34, 52, 10), forearm_R=34, hand_R=(0, 15, 30),
                           upperarm_L=(14, 82, 0), forearm_L=30))
    strike = merge(R, dict(hips=(4, 32, 2), spine=(-2, -22, ln * 0.1), chest=(-6, -24, ln * 0.1), neck=(0, 46, 0), head=(0, 26, 0),
                           leg_L=((xl, -0.05, -zd), (0.5, -0.2, 1.0)), leg_R=((-xb, 0.06, -(zd - 0.03)), (0.4, -0.5, -0.5), 22),
                           upperarm_R=(cf, ca, ce), forearm_R=92, hand_R=(0, 20, 10),
                           upperarm_L=(12, 86, 0), forearm_L=32))
    mer = merge(R, dict(hips=(8, 72, 0), spine=(2, 10, ln * 0.35), chest=(-10, 10, ln * 0.4), neck=(2, 0, -ln * 0.35), head=(0, 2, 0),
                        leg_L=((xl * 0.94, -0.05, -zd - 0.03), (0.5, -0.2, 1.0)), leg_R=((-xb * 0.9, 0.10, -(zd + 0.04)), (0.3, -0.3, -0.8), 40),
                        upperarm_R=(4, c['abd'] - 2, -174), forearm_R=90, hand_R=(0, 45, 0),
                        upperarm_L=(8, 34, 10), forearm_L=112))
    release = merge(R, dict(hips=(14 + fx * 0.3, 86, 0), spine=(fx * 0.6, 8, ln * 0.45), chest=(fx * 0.6, 10, ln * 0.55),
                            neck=(-8 - fx * 0.3, -8, -ln * 0.5), head=(-4, 0, 0),
                            leg_L=((xr, -0.05, -zr), (0.6, -0.2, 0.8)), leg_R=((-xbr, 0.12, zb), (0.2, -0.2, -0.9), 58),
                            upperarm_R=(16, c['abd'], -96), forearm_R=20, hand_R=(0, 4, 20),
                            upperarm_L=(12, 22, 10), forearm_L=126))
    decel = merge(R, dict(hips=(28 + fx * 0.25, 96, 0), spine=(20 + fx * 0.3, 8, ln * 0.35), chest=(14, 14, ln * 0.2),
                          neck=(-28, -6, -ln * 0.3), head=(-6, 0, 0),
                          leg_L=((xr * 0.55, -0.05, -zr - 0.02), (0.6, -0.2, 0.8)), leg_R=((-xbr * 0.8, 0.18, zb + 0.18), (0.0, -0.3, -1.0), 45),
                          upperarm_R=(70, c['fol'] + 12, -30), forearm_R=28, hand_R=(0, -30, 75),
                          upperarm_L=(4, 24, 10), forearm_L=122))
    follow = merge(R, dict(hips=(44 + fx * 0.2, 102, 0), spine=(30 + fx * 0.3, 6, ln * 0.15), chest=(18, 16, 0),
                           neck=(-44, 0, 0), head=(-8, 0, 0),
                           leg_L=((0.06, -0.04, -zr + 0.01), (0.6, -0.3, 0.7)), leg_R=((-0.30, -0.20, -0.20), (0.3, -1.0, -0.3), 25),
                           upperarm_R=(92, c['fol'] - 24, 24), forearm_R=36, hand_R=(0, -20, 60),
                           upperarm_L=(-8, 30, 10), forearm_L=106))
    land = merge(R, dict(hips=(30, 94, 0), spine=(18, 2, 0), chest=(10, 6, 0), neck=(-32, 0, 0), head=(-5, 0, 0),
                         leg_L=((0.03, -0.02, -0.68), (0.6, -0.6, 0.4)), leg_R=((0.06, -0.22, -0.70), (1.0, -0.2, 0.3)),
                         upperarm_R=(50, 16, 10), forearm_R=48, hand_R=(0, 0, 30), upperarm_L=(40, 14, 5), forearm_L=58))
    ready = merge(turned(READY, 90), root=(0, -90, 0), hips=(25, 90, 0))
    return [(0, SET), (5, merge(SET, hips=(1, -6, 2), thigh_L=(34, 0, 0), shin_L=44, foot_L=-10, thigh_R=(5, 6, 0), shin_R=11)),
            (10, lift), (15, brk), (19, stride), (23, strike), (25, mer), (27, release), (31, decel), (36, follow), (42, land), (48, ready)]
PITCH_PINS = [(0, 23, 'R'), (23, 48, 'L')]
clip('Pitch', pitch_keys('three'), pins=PITCH_PINS)
clip('PitchOver', pitch_keys('over'), pins=PITCH_PINS)
clip('PitchSide', pitch_keys('side'), pins=PITCH_PINS)
clip('PitchSub', pitch_keys('sub'), pins=PITCH_PINS)
# 와인드업: 홈을 보고 손을 모음 → 뒤로 한 발 → 손 머리 위 → 축발 돌리며 다리 들기 (이후 스리쿼터와 같음, 16프레임 늦음)
WIND0 = merge(STAND, dict(upperarm_L=(30, -15, 10), upperarm_R=(30, -15, 10), forearm_L=110, forearm_R=110, neck=(-5, 0, 0)))
WIND1 = merge(STAND, dict(thigh_L=(-18, 4, 0), shin_L=22, upperarm_L=(150, -10, 10), upperarm_R=(150, -10, 10), forearm_L=80, forearm_R=80,
                          spine=(-5, 0, 0), chest=(-3, 0, 0)))
WIND2 = merge(SET, root=(0, -60, 0), thigh_L=(-5, 4, 0), upperarm_L=(120, -10, 10), upperarm_R=(120, -10, 10), forearm_L=90, forearm_R=90)
clip('PitchWindup', [(0, WIND0), (7, WIND1), (13, WIND2)] + [(f + 16, p) for f, p in pitch_keys('three')[2:]],
     pins=[(0, 39, 'R'), (39, 64, 'L')])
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
], chain=False)
BUNT = merge(dict(hips=(15, 70, 0), spine=(8, 10, 0), chest=(5, 10, 0), neck=(-15, -10, 0),
                  thigh_L=(25, 15, 0), thigh_R=(25, 15, 0), shin_L=45, shin_R=45,
                  upperarm_R=(60, 10, 0), forearm_R=60, upperarm_L=(70, -10, 0), forearm_L=30),
             hips_loc=(0, -0.12, 0), bat=(0.1, -0.97, 0.2))
clip('Bunt', [(0, STANCE), (10, BUNT), (40, BUNT)], chain=False)
RUN_A = merge(dict(hips=(10, 8, -3), spine=(8, -6, 2), chest=(4, -8, 0), neck=(-16, 6, 0), thigh_L=(64, 0, 0), shin_L=78, foot_L=10,
                   thigh_R=(-28, 0, 0), shin_R=30, foot_R=-25,
                   upperarm_R=(52, 8, 10), forearm_R=95, upperarm_L=(-48, 10, 10), forearm_L=82), hips_loc=(0, -0.02, 0))
RUN_B = merge(dict(hips=(12, 0, 0), spine=(9, 0, 0), chest=(4, 0, 0), neck=(-16, 0, 0), thigh_L=(18, 0, 0), shin_L=38, foot_L=12,
                   thigh_R=(22, 0, 0), shin_R=112, foot_R=-10,
                   upperarm_R=(5, 8, 10), forearm_R=90, upperarm_L=(5, 8, 10), forearm_L=90), hips_loc=(0, 0.03, 0))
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
    (24, merge(dict(thigh_L=(8, 8, 0), thigh_R=(8, 8, 0), shin_L=12, shin_R=12,
                    upperarm_L=(40, -5, 0), forearm_L=110, upperarm_R=(35, -5, 0), forearm_R=110))),
])
clip('Field', [
    (0, READY),
    (8, merge(dict(hips=(50, 0, 0), spine=(20, 0, 0), neck=(-50, 0, 0), head=(-10, 0, 0), thigh_L=(85, 30, 0), thigh_R=(85, 30, 0),
                   shin_L=100, shin_R=100, foot_L=25, foot_R=25, upperarm_L=(55, 10, 0), forearm_L=5, upperarm_R=(60, -5, 0), forearm_R=30),
               hips_loc=(0, -0.42, 0))),
    (14, merge(dict(hips=(30, 0, 0), spine=(10, 0, 0), neck=(-25, 0, 0), thigh_L=(55, 25, 0), thigh_R=(55, 25, 0), shin_L=70, shin_R=70,
                    foot_L=18, foot_R=18, upperarm_L=(40, -5, 0), forearm_L=100, upperarm_R=(35, -5, 0), forearm_R=105), hips_loc=(0, -0.25, 0))),
    (22, merge(dict(hips=(10, 0, 0), thigh_L=(20, 20, 0), thigh_R=(20, 20, 0), shin_L=30, shin_R=30, foot_L=8, foot_R=8,
                    upperarm_R=(-15, 90, -70), forearm_R=100, hand_R=(0, 20, 0), upperarm_L=(20, 70, 0), forearm_L=15), hips_loc=(0, -0.08, 0))),
])
# 송구(오른손 야수): 14프레임에 공을 놓음. 투구와 같은 순서(골반 → 몸통 → 어깨 → 팔꿈치 → 손목)지만 보폭이 짧고 상체가 덜 숙여짐
TR = dict(root=(0, -70, 0))
clip('Throw', [
    (0, merge(STAND, dict(upperarm_L=(25, -15, 10), forearm_L=110, upperarm_R=(25, -15, 10), forearm_R=110, shin_L=12, shin_R=12,
                          thigh_L=(8, 6, 0), thigh_R=(8, 6, 0)))),
    (6, merge(TR, dict(hips=(4, 0, 4), spine=(0, -8, 3), chest=(0, -8, 2), neck=(0, 40, 0), head=(0, 28, 0),
                       leg_L=((0.24, -0.12, -0.64), (0.3, -0.6, 0.6), 10), leg_R=((-0.10, 0.02, -0.80), (0.2, -1, 0)),
                       upperarm_R=(-28, 55, 10), forearm_R=55, hand_R=(0, 15, 20), upperarm_L=(24, 76, 20), forearm_L=24))),
    (10, merge(TR, dict(hips=(5, 30, 0), spine=(-2, -10, -2), chest=(-5, -12, -2), neck=(0, 30, 0), head=(0, 22, 0),
                        leg_L=((0.42, -0.05, -0.70), (0.5, -0.2, 1.0)), leg_R=((-0.44, 0.05, -0.70), (0.4, -0.5, -0.5), 20),
                        upperarm_R=(-16, 90, -70), forearm_R=100, hand_R=(0, 25, 10), upperarm_L=(14, 74, 30), forearm_L=50))),
    (12, merge(TR, dict(hips=(8, 58, 0), spine=(-2, 0, -6), chest=(-8, 6, -7), neck=(2, 8, 6), head=(0, 4, 0),
                        leg_L=((0.30, -0.05, -0.74), (0.5, -0.2, 1.0)), leg_R=((-0.56, 0.08, -0.64), (0.3, -0.3, -0.8), 40),
                        upperarm_R=(6, 94, -148), forearm_R=92, hand_R=(0, 40, 0), upperarm_L=(8, 26, 10), forearm_L=112))),
    (14, merge(TR, dict(hips=(14, 72, 0), spine=(8, 6, -8), chest=(8, 10, -10), neck=(-10, -8, 8), head=(-3, 0, 0),
                        leg_L=((0.20, -0.04, -0.79), (0.6, -0.2, 0.8)), leg_R=((-0.60, 0.10, -0.46), (0.2, -0.2, -0.9), 50),
                        upperarm_R=(16, 98, -96), forearm_R=18, hand_R=(0, 4, 20), upperarm_L=(14, 20, 10), forearm_L=118))),
    (18, merge(TR, dict(hips=(22, 82, 0), spine=(14, 6, -5), chest=(10, 12, -3), neck=(-20, -5, 4), head=(-4, 0, 0),
                        leg_L=((0.12, -0.04, -0.79), (0.6, -0.2, 0.8)), leg_R=((-0.50, 0.15, -0.26), (0.0, -0.3, -1.0), 40),
                        upperarm_R=(70, 64, -30), forearm_R=30, hand_R=(0, -28, 70), upperarm_L=(4, 24, 10), forearm_L=116))),
    (24, merge(TR, dict(hips=(28, 88, 0), spine=(18, 4, 0), chest=(12, 12, 0), neck=(-26, 0, 0), head=(-4, 0, 0),
                        leg_L=((0.05, -0.03, -0.77), (0.6, -0.3, 0.7)), leg_R=((-0.20, -0.25, -0.46), (0.3, -1.0, -0.3), 20),
                        upperarm_R=(82, 34, 20), forearm_R=38, hand_R=(0, -15, 50), upperarm_L=(-4, 28, 10), forearm_L=104))),
    (32, merge(TR, dict(hips=(20, 80, 0), spine=(10, 0, 0), chest=(6, 4, 0), neck=(-18, 0, 0),
                        leg_L=((0.02, -0.02, -0.75), (0.6, -0.6, 0.4)), leg_R=((0.04, -0.16, -0.77), (1.0, -0.2, 0.3)),
                        upperarm_R=(40, 14, 10), forearm_R=46, hand_R=(0, 0, 25), upperarm_L=(30, 14, 5), forearm_L=52))),
], pins=[(0, 10, 'R'), (10, 32, 'L')])
# 심판 수신호(실제 수신호 표 기준)
HAMMER_UP = merge(STAND, upperarm_R=(-5, 88, -88), forearm_R=100, chest=(-2, -4, 0), hand_R=(0, 10, 0))
HAMMER_DOWN = merge(STAND, upperarm_R=(40, 70, -60), forearm_R=72, chest=(5, 9, 2), spine=(2, 4, 0), hand_R=(0, -5, 0))
clip('UmpStrike', [(0, UMP_READY), (8, STAND), (14, HAMMER_UP), (19, HAMMER_DOWN), (40, HAMMER_DOWN)])
clip('UmpOut', [(0, STAND), (8, HAMMER_UP), (13, HAMMER_DOWN), (34, HAMMER_DOWN)])
SAFE_IN = merge(STAND, upperarm_L=(88, -25, 30), upperarm_R=(88, -25, 30), forearm_L=8, forearm_R=8, chest=(4, 0, 0))
SAFE_OUT = merge(STAND, upperarm_L=(5, 88, 30), upperarm_R=(5, 88, 30), forearm_L=4, forearm_R=4, chest=(-3, 0, 0), spine=(-2, 0, 0))
clip('UmpSafe', [(0, STAND), (8, SAFE_IN), (15, SAFE_OUT), (36, SAFE_OUT)])
FOUL_UP = merge(STAND, upperarm_L=(172, 10, 0), upperarm_R=(172, 10, 0), forearm_L=6, forearm_R=6, chest=(-4, 0, 0))
clip('UmpFoul', [(0, STAND), (10, FOUL_UP), (34, FOUL_UP)])
POINT = merge(STAND, upperarm_R=(8, 86, 0), forearm_R=4, chest=(0, -6, 3), neck=(0, -25, 0))
clip('UmpFair', [(0, STAND), (10, POINT), (30, POINT)])
FLY_UP = merge(STAND, upperarm_R=(176, 6, 0), forearm_R=4, chest=(-3, 0, -3), neck=(-12, 0, 0))
clip('UmpInfieldFly', [(0, STAND), (10, FLY_UP), (34, FLY_UP)])
# 그립 보여 주기(구종 연구실): 공 쥔 손을 앞으로 내밀어 손등·손가락이 보이게(엎친 손)
GRIP_SHOW = merge(STAND, upperarm_R=(58, 10, 0), forearm_R=48, hand_R=(0, 8, 82), neck=(14, -8, 0), head=(6, 0, 0), chest=(2, 6, 0))
clip('GripShow', [(0, GRIP_SHOW), (30, GRIP_SHOW)])

# ── 다리: 발 위치로 적은 포즈를 관절 각도로 풀기 ──────────────────
# leg_L / leg_R = (골반 관절에서 발목까지의 위치, 무릎이 향하는 쪽[, 발끝 내림 각])
#   좌표는 몸 기준(root를 돌린 뒤): x = 왼쪽(오른손 투수의 홈 쪽), y = 뒤, z = 위. 디딘 발 고정과 함께 쓰면 골반 높이·보폭이 그대로 정해짐
LEG_PREV = {}
def solve_leg(p, s):
    spec = p[f'leg_{s}']
    at, pole = Vector(spec[0]), Vector(spec[1])
    toe = spec[2] if len(spec) > 2 else 0.0
    tn, sn, fn = f'thigh.{s}', f'shin.{s}', f'foot.{s}'
    L1, L2 = BN[tn].length, BN[sn].length
    Rroot = PB['root'].matrix.to_3x3() @ REST['root'].transposed()
    u = Rroot @ at
    d = min(u.length, (L1 + L2) * 0.999)
    u.normalize()
    pw = Rroot @ pole
    pp = (pw - u * pw.dot(u)).normalized()
    ca = (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d)
    sa = math.sqrt(max(0.0, 1 - ca * ca))
    Yd = u * ca + pp * sa                                   # 허벅지 방향(무릎이 pole 쪽으로 나옴)
    Zd = u * sa - pp * ca                                   # 허벅지 뒤쪽(무릎이 접히는 쪽)
    Xd = Yd.cross(Zd)
    Rdes = Matrix((Xd, Yd, Zd)).transposed()
    bend = math.pi - math.acos(max(-1.0, min(1.0, (L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2))))
    Ppar = PB['hips'].matrix.to_3x3() @ REST['hips'].transposed() @ REST[tn]
    Lm = Ppar.transposed() @ Rdes
    e = Lm.to_euler('YXZ', LEG_PREV[tn]) if tn in LEG_PREV else Lm.to_euler('YXZ')
    LEG_PREV[tn] = e.copy()
    sg = 1 if s == 'L' else -1
    p[f'thigh_{s}'] = (-math.degrees(e.x), -sg * math.degrees(e.z), sg * math.degrees(e.y))
    p[f'shin_{s}'] = math.degrees(bend)
    # 발: 발바닥이 땅과 나란하도록(toe만큼 발끝을 내림)
    Rsh = Rdes @ (REST[tn].transposed() @ REST[sn]) @ Matrix.Rotation(bend, 3, 'X')
    Mf = Rsh @ (REST[sn].transposed() @ REST[fn])
    rest_dir = REST[fn].col[1]
    tz = math.sin(math.asin(max(-1, min(1, rest_dir.z))) - math.radians(toe))
    a_, b_ = Mf[2][1], Mf[2][2]
    r = math.hypot(a_, b_)
    if r > 1e-6:
        base, dlt = math.atan2(b_, a_), math.acos(max(-1.0, min(1.0, tz / r)))
        th = min((base + dlt, base - dlt), key=lambda v: abs((v + math.pi) % (2 * math.pi) - math.pi))
        th = (th + math.pi) % (2 * math.pi) - math.pi
        p[f'foot_{s}'] = max(-70.0, min(60.0, math.degrees(th)))

# ── 배트 방향·왼손 그립 맞추기(키 포즈에서 풀어 포즈 표에 적어 넣음) ──
bat_ob = bpy.data.objects.get('P_Bat')
BAT_REST = Vector((0, -1.0, 0.12)).normalized()
def solve_bat(p):
    target = Vector(p['bat']).normalized()
    hb = PB['hand.R']
    def score(fl, ab, tw):
        e = euler('hand.R', fl, ab, tw)
        hb.rotation_euler = e
        bpy.context.view_layer.update()
        return (bat_ob.matrix_world.to_3x3() @ BAT_REST).normalized().dot(target)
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
    p['hand_R'] = (fl, ab, tw)
    hb.rotation_euler = euler('hand.R', fl, ab, tw)
    return best[0]

def solve_grip(p):
    hr, hl = PB['hand.R'], PB['hand.L']
    bpy.context.view_layer.update()
    d = (bat_ob.matrix_world.to_3x3() @ BAT_REST).normalized()
    target = (arm.matrix_world @ hr.tail) - d * 0.085
    def cost(fl, ab, tw, el):
        PREV.clear()
        set_shoulder('L', fl, ab, tw)
        PB['forearm.L'].rotation_euler = euler('forearm.L', el, 0, 0)
        bpy.context.view_layer.update()
        return ((arm.matrix_world @ hl.tail) - target).length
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
    p['upperarm_L'] = (fl, ab, tw)
    p['forearm_L'] = el
    return best[0]

if bat_ob:                                                # 가려 둔 물체는 위치가 갱신되지 않으므로 푸는 동안 보이게 함
    _bat_hidden = bat_ob.hide_viewport
    bat_ob.hide_viewport = False
_body = bpy.data.objects.get('Body')                          # 굽는 동안 몸 변형 계산을 꺼 둠(빠르게)
_mods = [m for m in _body.modifiers] if _body else []
for m in _mods:
    m.show_viewport = False
_solved = {}
for name, c in CLIPS.items():
    last_tw = None
    LEG_PREV.clear()
    for f, p in c['keys']:
        if 'leg_L' in p or 'leg_R' in p:                    # 발 위치로 적힌 다리 풀기(골반 자세를 먼저 잡고)
            apply_pose(p)
            bpy.context.view_layer.update()
            for s_ in 'LR':
                if f'leg_{s_}' in p:
                    solve_leg(p, s_)
        if p.get('bat') and bat_ob:
            ck = repr(sorted((k, v) for k, v in p.items()))
            if ck not in _solved:
                apply_pose(p)
                bpy.context.view_layer.update()
                fit = solve_bat(p)
                gap = solve_grip(p)
                _solved[ck] = (p['hand_R'], p['upperarm_L'], p['forearm_L'], fit, gap)
            p['hand_R'], p['upperarm_L'], p['forearm_L'], fit, gap = _solved[ck]
            fl, ab, tw = p['hand_R']
            if last_tw is not None:                         # 비틀기 각이 한 바퀴 건너뛰지 않게
                while tw - last_tw > 180: tw -= 360
                while tw - last_tw < -180: tw += 360
                p['hand_R'] = (fl, ab, tw)
            last_tw = tw
            print(name, f, 'bat fit', round(fit, 3), 'grip gap(m)', round(gap, 3))

# ── 곡선으로 매 프레임 값 구하기 ───────────────────────
# 먼저 움직이는 프레임 수(몸통 → 어깨 → 팔). 손이 기준(0)이라 공을 놓는 순간·맞는 순간은 그대로임
LEADF = {'spine': 1.2, 'chest': 0.8, 'upperarm': 0.45, 'forearm': 0.2}       # 골반은 다리(발 위치)와 한 몸이라 시차를 두지 않고 포즈 표에서 먼저 돌려 둠
SETTLE = {'spine', 'chest', 'neck', 'head', 'upperarm', 'forearm', 'hand'}     # 멈출 때 살짝 지나쳤다 돌아오는 부위
W_SET, K_SET, A_SET = 2 * math.pi / 11.0, 0.3, 0.3

class Channel:
    def __init__(self, key, keys, loop):
        self.base = key.rsplit('_', 1)[0] if key[-2:] in ('_L', '_R') else key
        self.t = [f for f, _ in keys]
        dflt = (0, 0, 0)
        self.v = [tup(p.get(key, dflt)) for _, p in keys]
        self.loop = loop
        n = len(self.t)
        self.m = [[0.0] * 3 for _ in range(n)]              # 들어오는 쪽 기울기
        self.mo = [[0.0] * 3 for _ in range(n)]             # 나가는 쪽 기울기
        self.hold = [False] * n                              # i → i+1 구간이 멈춤인가
        settle = self.base in SETTLE
        for c in range(3):
            for i in range(n):
                if loop:                                     # 반복 동작: 처음과 끝이 이어짐
                    span = self.t[-1] - self.t[0]
                    if i == 0:
                        ip, tp, inx, tn = n - 2, self.t[n - 2] - span, 1, self.t[1]
                    elif i == n - 1:
                        ip, tp, inx, tn = n - 2, self.t[n - 2], 1, self.t[1] + span
                    else:
                        ip, tp, inx, tn = i - 1, self.t[i - 1], i + 1, self.t[i + 1]
                    vp, vn = self.v[ip][c], self.v[inx][c]
                else:
                    ip, inx = max(0, i - 1), min(n - 1, i + 1)
                    tp, tn, vp, vn = self.t[ip], self.t[inx], self.v[ip][c], self.v[inx][c]
                v = self.v[i][c]
                if not loop and (i == 0 or i == n - 1):      # 동작의 처음과 끝은 천천히 출발·도착
                    continue
                hold_next, hold_prev = abs(vn - v) < 1e-6, abs(v - vp) < 1e-6
                if hold_next and not hold_prev:              # 움직이다 멈춤: 속도를 조금 남겨 지나치게 함
                    s = (v - vp) / (self.t[i] - tp) * (A_SET if settle else 0.0)
                    self.m[i][c] = s; self.mo[i][c] = s
                elif hold_prev:
                    self.m[i][c] = 0.0; self.mo[i][c] = 0.0
                else:
                    s = (vn - vp) / (tn - tp)
                    if (vn - v) * (v - vp) < 0:              # 방향이 바뀌는 꼭짓점은 부드럽게 넘어감
                        s *= 0.5
                    self.m[i][c] = s; self.mo[i][c] = s

    def at(self, t):
        T = self.t
        if self.loop:
            span = T[-1] - T[0]
            t = T[0] + (t - T[0]) % span
        if t <= T[0]:
            return self.v[0]
        if t >= T[-1]:
            i, tau = len(T) - 1, t - T[-1]                    # 끝난 뒤: 정착
            return tuple(self.v[i][c] + self._settle(self.m[i][c], tau) for c in range(3))
        i = max(k for k in range(len(T) - 1) if T[k] <= t)
        h = T[i + 1] - T[i]
        u = (t - T[i]) / h
        out = []
        for c in range(3):
            a, b = self.v[i][c], self.v[i + 1][c]
            if abs(a - b) < 1e-6:
                out.append(a + self._settle(self.mo[i][c], t - T[i]) * smooth01((T[i + 1] - t) / min(h, 3.0)))
                continue
            m0, m1 = self.mo[i][c] * h, self.m[i + 1][c] * h
            u2, u3 = u * u, u * u * u
            out.append((2 * u3 - 3 * u2 + 1) * a + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * b + (u3 - u2) * m1)
        return tuple(out)

    @staticmethod
    def _settle(m, tau):
        return (m / W_SET) * math.exp(-K_SET * tau) * math.sin(W_SET * tau) if m else 0.0

def ankle(side):
    return (arm.matrix_world @ PB[f'foot.{side}'].head).copy()

def bake(name, c):
    keys, loop, pins = c['keys'], c['loop'], c['pins']
    f0, f1 = int(keys[0][0]), int(keys[-1][0])
    chans = {k: Channel(k, keys, loop) for k in CH3}
    locs = Channel('hips_loc', keys, loop)
    PREV.clear()
    frames = list(range(f0, f1 + 1))
    eul, loc = {}, {}
    def lead(k, f):
        if not c['chain']:
            return 0.0
        base = k.rsplit('_', 1)[0] if k[-2:] in ('_L', '_R') else k
        L = LEADF.get(base, 0.0)
        return L if loop else L * smooth01((f - f0) / 4.0)
    off = Vector((0, 0, 0))
    pin_i, anchor, zfix = -1, None, {}
    raw = {}
    for f in frames:
        vals = {k: chans[k].at(f + lead(k, f)) for k in CH3}
        base = Vector(locs.at(f))
        cur = next((i for i, (a, b, s) in enumerate(pins) if a <= f <= b and not (i + 1 < len(pins) and pins[i + 1][0] <= f)), None)
        if cur is None:
            set_bones(vals, tuple(base + off))
        else:
            a, b, s = pins[cur]
            set_bones(vals, tuple(off))                      # 고정 구간: 골반 위치는 디딘 발에서 거꾸로 구함
            bpy.context.view_layer.update()
            p = ankle(s)
            if cur != pin_i:
                anchor = p.copy()
                target_z = BN[f'foot.{s}'].head_local.z
                zfix[f] = target_z - anchor.z                # 발을 바꿔 디딜 때 생기는 높이 차 → 앞 구간에서 미리 나눠 흡수
                anchor.z = target_z
                pin_i = cur
            d = anchor - p
            dl = PB['root'].matrix.to_3x3().inverted() @ d       # root와 hips의 쉬는 방향이 같아 이대로 골반 뼈 기준 이동이 됨
            off = off + Vector(dl)
            PB['hips'].location = tuple(off)
        eul[f] = {n: PB[n].rotation_euler.copy() for n in ANIM}
        loc[f] = Vector(PB['hips'].location)
    for fs, dz in zfix.items():                               # 높이 차를 앞의 6프레임에 부드럽게 나눔
        if fs == f0 or abs(dz) < 1e-4:
            continue
        for f in frames:
            if fs - 6 <= f < fs:
                loc[f].y += dz * smooth01((f - (fs - 6)) / 6.0)
    for f in frames:
        for n in ANIM:
            PB[n].rotation_euler = eul[f][n]
            PB[n].keyframe_insert('rotation_euler', frame=f)
        PB['hips'].location = loc[f]
        PB['hips'].keyframe_insert('location', frame=f)
    return f0, f1

for name, c in CLIPS.items():
    act = bpy.data.actions.new('P_' + name)
    act.use_fake_user = True
    arm.animation_data.action = act
    f0, f1 = bake(name, c)
    arm.animation_data.action = None
    tr = arm.animation_data.nla_tracks.new()
    tr.name = name
    tr.strips.new(name, f0, act)
    tr.mute = True
for pb in PB:
    pb.rotation_euler = (0, 0, 0)
    pb.location = (0, 0, 0)
for m in _mods:
    m.show_viewport = True
if bat_ob:
    bat_ob.hide_viewport = _bat_hidden
print('clips', len(CLIPS))

# ── 미리보기 도우미(Blender 안에서만) ─────────────────────
GEAR = {'fielder': ['Cap', 'CapBrim', 'Glove', 'GloveThumb', 'GloveWeb'],
        'batter': ['Helmet', 'HelmetFlap', 'HelmetBrim', 'Bat'],
        'catcher': ['CatcherHelmet', 'CatcherMask', 'ChestProtector', 'ShinGuard.L', 'ShinGuard.R', 'Glove', 'GloveThumb', 'GloveWeb'],
        'umpire': ['Cap', 'CapBrim'], 'none': []}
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
