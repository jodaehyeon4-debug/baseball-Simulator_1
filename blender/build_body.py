# Blender에서 실행(build_player.py 다음): 근육형 몸 v3 + 사람 손 → player_human.glb
# 중요 기준: 표정·유니폼보다 탄탄한 몸, 근육의 움직임, 실제 사람 같은 손과 그립.
# 만드는 방법(스킨 모디파이어 초안을 버리고 새로 설계):
#   1) 뼈 위치에 맞춰 근육·뼈 덩어리(타원체)와 단면이 변하는 관을 놓는다 — 손목·팔꿈치·무릎·발목은 가늘고 근육 배는 볼록하게
#   2) 팔 벌리고 다리 벌린 '제작 자세'로 옮겨 한 덩어리로 합치고(복셀 리메시) 매끈하게 다듬은 뒤, 1만 꼭짓점 안팎으로 줄인다(손은 촘촘하게)
#   3) 가중치를 식으로 직접 준다: 팔꿈치·무릎·손가락 마디는 관절면 기준, 위팔·아래팔 비틀기는 여러 뼈에 나눠서
#   4) 제작 자세를 거꾸로 풀어 쉬는 자세로 되돌리고, 근육 수축·관절 보정 모양(shape key)을 만든다
import bpy, bmesh, math, os, time
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

T0 = time.time()
HERE = os.path.dirname(globals().get('__file__', r'C:\Users\PC\Documents\baseball-rules-3d\scripts\x.py'))
OUT = os.path.join(os.path.dirname(HERE), 'out')
COL = bpy.data.collections['Player']
rig = bpy.data.objects['PlayerRig']
VOXEL = 0.0022            # 합칠 때 격자 크기(m)
TARGET_VERTS = 10000      # 웨일북(저사양)용 꼭짓점 수 목표
BUILD_ARM, BUILD_LEG = 36.0, 14.0     # 제작 자세: 팔·다리 벌림(도)
ARM_K, LEG_K, TORSO_KX, TORSO_KY = 1.12, 1.10, 1.04, 1.10   # 체격(야구 선수: 하체·몸통이 두꺼움)
CORE_VOXEL, FILLET = 0.005, 0.026     # 몸 덩어리는 먼저 굵은 격자로 합치고, 근육 사이 골을 이 반지름으로 둥글게 메움(크게 = 근육이 덩어리지지 않고 이어짐)

def rest_pose():
    rig.animation_data.action = None
    for pb in rig.pose.bones:
        pb.rotation_euler = (0, 0, 0)
        pb.location = (0, 0, 0)
    bpy.context.view_layer.update()
rest_pose()
for nm in ('Body', 'BodySrc', 'BodyHands'):
    old = bpy.data.objects.get(nm)
    if old:
        bpy.data.objects.remove(old, do_unlink=True)

BN = rig.data.bones
def H(n): return BN[n].head_local.copy()
def TL(n): return BN[n].tail_local.copy()
X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))

# ── 1. 덩어리(프리미티브) ──────────────────────────────────
PRIMS = []      # (꼬리표, 따라갈 뼈, 꼭짓점들, 면들)
def add(tag, bone, verts, faces):
    PRIMS.append((tag, bone, [Vector(v) for v in verts], faces))

def ell(tag, bone, c, r, axes=None, seg=16, rings=10):
    """타원체. axes = 세 축 방향(없으면 X, Y, Z)."""
    ax = axes or (X, Y, Z)
    ax = [a.normalized() for a in ax]
    verts, faces = [], []
    for i in range(1, rings):
        ph = math.pi * i / rings
        for k in range(seg):
            th = 2 * math.pi * k / seg
            d = (math.sin(ph) * math.cos(th), math.sin(ph) * math.sin(th), math.cos(ph))
            verts.append(Vector(c) + ax[0] * (d[0] * r[0]) + ax[1] * (d[1] * r[1]) + ax[2] * (d[2] * r[2]))
    top = len(verts); verts.append(Vector(c) + ax[2] * r[2])
    bot = len(verts); verts.append(Vector(c) - ax[2] * r[2])
    for i in range(rings - 2):
        for k in range(seg):
            a, b = i * seg + k, i * seg + (k + 1) % seg
            faces.append((a, b, b + seg, a + seg))
    for k in range(seg):
        faces.append((top, (k + 1) % seg, k))
        faces.append((bot, (rings - 2) * seg + k, (rings - 2) * seg + (k + 1) % seg))
    add(tag, bone, verts, faces)

def tube(tag, bone, secs, seg=18, cap=0.7, sq=1.0):
    """단면(중심, 반축 u, 반축 v) 목록을 이은 관. 양 끝은 둥글게 막음."""
    rings = []
    def pw(x):                                    # sq < 1이면 네모에 가까운 단면
        return math.copysign(abs(x) ** sq, x)
    def ring(c, u, v, k=1.0):
        return [c + u * (pw(math.cos(2 * math.pi * i / seg)) * k) + v * (pw(math.sin(2 * math.pi * i / seg)) * k) for i in range(seg)]
    c0, u0, v0 = secs[0]; c1 = secs[1][0]
    n0 = (c0 - c1).normalized() * (min(u0.length, v0.length) * cap)
    for a in (75, 50, 25):
        rings.append(ring(c0 + n0 * math.sin(math.radians(a)), u0, v0, math.cos(math.radians(a))))
    for c, u, v in secs:
        rings.append(ring(c, u, v))
    cN, uN, vN = secs[-1]; cM = secs[-2][0]
    nN = (cN - cM).normalized() * (min(uN.length, vN.length) * cap)
    for a in (25, 50, 75):
        rings.append(ring(cN + nN * math.sin(math.radians(a)), uN, vN, math.cos(math.radians(a))))
    verts = [p for r in rings for p in r]
    faces = []
    for j in range(len(rings) - 1):
        for i in range(seg):
            a, b = j * seg + i, j * seg + (i + 1) % seg
            faces.append((a, b, b + seg, a + seg))
    s = len(verts); verts.append(c0 + n0); e = len(verts); verts.append(cN + nN)
    last = (len(rings) - 1) * seg
    for i in range(seg):
        faces.append((s, (i + 1) % seg, i))
        faces.append((e, last + i, last + (i + 1) % seg))
    add(tag, bone, verts, faces)

def limb_frame(p0, p1):
    a = (p1 - p0).normalized()
    v = (Y - a * Y.dot(a)).normalized()          # 뒤쪽(+Y)
    u = v.cross(a).normalized()                  # 옆(대략 ±X)
    if u.x < 0:
        u = -u
    return a, u, v

def limb_tube(tag, bone, p0, p1, rows, seg=18, bulk=1.0):
    """rows: (길이 비율 t, 옆 반지름, 앞뒤 반지름, 앞뒤 밀기, 옆 밀기)"""
    a, u, v = limb_frame(p0, p1)
    secs = []
    for row in rows:
        t, rx, ry = row[:3]
        oy = row[3] if len(row) > 3 else 0.0
        ox = row[4] if len(row) > 4 else 0.0
        k = 1 + (bulk - 1) * math.sin(math.pi * min(1.0, max(0.0, t)))     # 근육 배만 굵게, 관절은 그대로 가늘게
        secs.append((p0.lerp(p1, t) + v * oy + u * ox, u * (rx * k), v * (ry * k)))
    tube(tag, bone, secs, seg)

def limb_ell(tag, bone, p0, p1, t, off, r, bulk=1.0):
    """뼈를 따라 놓는 근육 타원체. off = (옆, 앞뒤), r = (옆, 앞뒤, 길이)"""
    a, u, v = limb_frame(p0, p1)
    ell(tag, bone, p0.lerp(p1, t) + u * (off[0] * bulk) + v * (off[1] * bulk), (r[0] * bulk, r[1] * bulk, r[2]), (u, v, a))

# 몸통(골반 → 허리 잘록 → 가슴 → 어깨)
TORSO = [  # z, 옆 반지름, 앞뒤 반지름, 뒤로 밀기
    (0.868, 0.060, 0.060, 0.016), (0.900, 0.124, 0.092, 0.013), (0.940, 0.158, 0.104, 0.012), (0.990, 0.163, 0.106, 0.012),
    (1.040, 0.156, 0.101, 0.010), (1.100, 0.150, 0.096, 0.008), (1.160, 0.151, 0.097, 0.008), (1.220, 0.158, 0.100, 0.009),
    (1.290, 0.168, 0.105, 0.011), (1.360, 0.176, 0.108, 0.013), (1.420, 0.180, 0.105, 0.015), (1.462, 0.174, 0.098, 0.017),
    (1.492, 0.152, 0.088, 0.018), (1.515, 0.112, 0.076, 0.017), (1.532, 0.076, 0.068, 0.016)]   # 어깨는 계단 없이 둥글게 목으로
tube('torso', None, [(Vector((0, oy, z)), X * (rx * TORSO_KX), Y * (ry * TORSO_KY)) for z, rx, ry, oy in TORSO], seg=28, sq=0.84)
tube('torso', None, [(Vector((0, 0.018, 1.47)), X * 0.072, Y * 0.072), (Vector((0, 0.012, 1.55)), X * 0.066, Y * 0.068),
                     (Vector((0, 0.004, 1.64)), X * 0.060, Y * 0.062)], seg=18)                       # 목(굵게)
ell('head', None, (0, 0.016, 1.734), (0.078, 0.098, 0.096))                                           # 머리뼈
ell('head', None, (0, -0.010, 1.676), (0.069, 0.080, 0.084))                                          # 얼굴
ell('head', None, (0, -0.036, 1.630), (0.046, 0.046, 0.036))                                          # 턱
ell('head', None, (0, -0.092, 1.692), (0.013, 0.016, 0.023), seg=10, rings=6)                         # 코(윤곽만)
ell('torso', None, (0, -0.078, 1.185), (0.090, 0.030, 0.140))                                         # 배(복근 한 판)
for sg in (1, -1):
    s = 'L' if sg == 1 else 'R'
    def P(x, y, z, sg=sg): return Vector((x * sg, y, z))
    def tilt(deg, sg=sg):                         # Y축으로 기울인 축(위쪽이 몸 안쪽으로)
        a = math.radians(deg) * sg
        return (Vector((math.cos(a), 0, math.sin(a))), Y, Vector((-math.sin(a), 0, math.cos(a))))
    ell('head', None, P(0.078, 0.012, 1.695), (0.010, 0.018, 0.028), seg=10, rings=6)                 # 귀
    ell('torso', None, P(0.088, 0.032, 1.496), (0.124, 0.062, 0.054), tilt(-22))                      # 승모근(목 → 어깨, 완만한 비탈)
    ell('torso', None, P(0.090, -0.070, 1.392), (0.098, 0.030, 0.074), tilt(5))                       # 가슴근(넓고 납작한 판)
    ell('torso', None, P(0.154, 0.040, 1.320), (0.046, 0.076, 0.130), tilt(-8))                       # 광배근(V자)
    ell('torso', None, P(0.092, 0.100, 1.400), (0.084, 0.034, 0.094))                                 # 날개뼈·등 위
    ell('torso', None, P(0.048, 0.090, 1.150), (0.040, 0.028, 0.135))                                 # 척추기립근(허리)
    ell('torso', None, P(0.086, 0.060, 0.962), (0.086, 0.070, 0.092))                                 # 큰볼기근
    ell('torso', None, P(0.142, 0.010, 0.985), (0.036, 0.072, 0.075))                                 # 중간볼기근(골반 옆)
    # 팔
    S, E, W = H(f'upperarm.{s}'), H(f'forearm.{s}'), H(f'hand.{s}')
    ab = f'upperarm.{s}'
    limb_tube(f'arm.{s}', ab, S, E, [(-0.06, 0.044, 0.047), (0.10, 0.049, 0.055), (0.30, 0.046, 0.057, -0.002), (0.50, 0.043, 0.055, -0.003),
                                     (0.72, 0.039, 0.046), (0.90, 0.038, 0.039, 0.002), (1.00, 0.040, 0.036, 0.002), (1.06, 0.039, 0.036, 0.002)], bulk=ARM_K)
    a_, u_, v_ = limb_frame(S, E)
    ell(f'arm.{s}', ab, S + u_ * (0.010 * sg) + v_ * 0.002 - Z * 0.040, (0.054, 0.064, 0.104), tilt(14))   # 삼각근(몸통·위팔과 겹쳐 이어지게, 공처럼 튀지 않게)
    limb_ell(f'arm.{s}', ab, S, E, 0.52, (0.0, -0.022), (0.033, 0.034, 0.088), bulk=ARM_K)  # 이두근
    limb_ell(f'arm.{s}', ab, S, E, 0.42, (0.004 * sg, 0.024), (0.037, 0.034, 0.105), bulk=ARM_K)  # 삼두근
    limb_tube(f'arm.{s}', ab, E, W, [(-0.06, 0.038, 0.036), (0.05, 0.041, 0.040), (0.22, 0.042, 0.049, -0.003), (0.40, 0.038, 0.045, -0.002),
                                     (0.62, 0.030, 0.036), (0.82, 0.0235, 0.031), (1.00, 0.0205, 0.029), (1.04, 0.020, 0.0285)], bulk=ARM_K)
    limb_ell(f'arm.{s}', ab, E, W, 0.20, (0.012 * sg, -0.018), (0.026, 0.028, 0.078), bulk=ARM_K)  # 위팔노근(전완 위쪽 바깥)
    limb_ell(f'arm.{s}', ab, E, W, 0.25, (-0.012 * sg, 0.012), (0.026, 0.030, 0.082), bulk=ARM_K)  # 굽힘근 덩어리(전완 안쪽)
    ell(f'arm.{s}', ab, E + Vector((0, 0.031, -0.002)), (0.017, 0.016, 0.02))                         # 팔꿈치 머리
    ell(f'arm.{s}', ab, W + Vector((0.011 * sg, 0.020, 0.010)), (0.009, 0.009, 0.011), seg=10, rings=6)   # 손목 바깥 뼈
    # 다리
    Hp, K, A = H(f'thigh.{s}'), H(f'shin.{s}'), H(f'foot.{s}')
    lb = f'thigh.{s}'
    limb_tube(f'leg.{s}', lb, Hp, K, [(-0.05, 0.084, 0.088, 0.005), (0.08, 0.091, 0.097, 0.004), (0.30, 0.087, 0.095), (0.52, 0.077, 0.085, -0.004),
                                      (0.74, 0.063, 0.069, -0.002), (0.90, 0.054, 0.059), (1.00, 0.052, 0.055), (1.06, 0.051, 0.054)], seg=22, bulk=LEG_K)
    limb_ell(f'leg.{s}', lb, Hp, K, 0.42, (0.0, -0.042), (0.046, 0.040, 0.155), bulk=LEG_K)  # 넙다리곧은근
    limb_ell(f'leg.{s}', lb, Hp, K, 0.50, (0.040 * sg, -0.020), (0.038, 0.046, 0.145), bulk=LEG_K)  # 가쪽넓은근
    limb_ell(f'leg.{s}', lb, Hp, K, 0.76, (-0.024 * sg, -0.022), (0.030, 0.030, 0.080), bulk=LEG_K)  # 안쪽넓은근(무릎 위 물방울, 길게 이어짐)
    limb_ell(f'leg.{s}', lb, Hp, K, 0.45, (0.0, 0.040), (0.056, 0.045, 0.155), bulk=LEG_K)  # 햄스트링
    ell(f'leg.{s}', lb, K + Vector((0, -0.038, 0.004)), (0.024, 0.013, 0.028))                        # 무릎뼈
    limb_tube(f'leg.{s}', lb, K, A, [(-0.05, 0.051, 0.055), (0.08, 0.049, 0.054, 0.002), (0.28, 0.050, 0.061, 0.010), (0.50, 0.042, 0.049, 0.008),
                                     (0.72, 0.033, 0.038, 0.004), (0.90, 0.029, 0.034, 0.002), (1.00, 0.030, 0.036), (1.05, 0.030, 0.036)], bulk=LEG_K)
    limb_ell(f'leg.{s}', lb, K, A, 0.27, (-0.007 * sg, 0.034), (0.044, 0.036, 0.105), bulk=LEG_K)  # 장딴지근 안쪽
    limb_ell(f'leg.{s}', lb, K, A, 0.25, (0.016 * sg, 0.030), (0.030, 0.030, 0.088), bulk=LEG_K)  # 장딴지근 바깥쪽
    for dx in (0.031, -0.029):
        ell(f'leg.{s}', lb, A + Vector((dx * sg, 0.006, 0.0)), (0.012, 0.014, 0.016), seg=10, rings=6)    # 복사뼈
    tube(f'foot.{s}', lb, [(Vector((A.x, A.y + dy, z)), X * hw, Z * hh) for dy, z, hw, hh in
                           ((0.058, 0.036, 0.028, 0.032), (0.030, 0.042, 0.036, 0.040), (-0.020, 0.046, 0.042, 0.044), (-0.080, 0.038, 0.047, 0.036),
                            (-0.140, 0.030, 0.050, 0.028), (-0.190, 0.024, 0.043, 0.022))])            # 신발
    # 손: 손바닥(두께·엄지두덩·새끼두덩) + 너클 + 마디가 볼록하고 끝이 가늘어지는 손가락
    D, Rd, N = -Z, -Y, Vector((-sg, 0, 0))        # 손끝 쪽, 엄지 쪽, 손바닥이 보는 쪽
    def palm(d, r, n, W=W, D=D, Rd=Rd, N=N): return W + D * d + Rd * r + N * n
    PALM = [(-0.014, 0.0285, 0.0195, 0.0), (0.008, 0.0300, 0.0192, 0.0), (0.030, 0.0370, 0.0178, 0.0), (0.055, 0.0430, 0.0165, 0.08),
            (0.080, 0.0458, 0.0148, 0.16), (0.097, 0.0452, 0.0130, 0.20)]     # 손목부터 거리, 반폭, 반두께, 새끼 쪽이 짧아지는 기울기
    tube(f'hand.{s}', ab, [(palm(d, 0.0, 0.0), (Rd + D * k) * hw, N * hd) for d, hw, hd, k in PALM], seg=20, cap=0.6, sq=0.9)
    th1h, th1t = H(f'f_thumb1.{s}'), TL(f'f_thumb1.{s}')
    ta = (th1t - th1h).normalized()
    tb = Rd.cross(ta).normalized()
    ell(f'hand.{s}', ab, th1h.lerp(th1t, 0.45) + N * 0.001 - Rd * 0.009, (0.034, 0.0185, 0.0165), (ta, tb, ta.cross(tb)))   # 엄지두덩
    ell(f'hand.{s}', ab, palm(0.046, -0.029, 0.004), (0.0125, 0.0125, 0.034), (Rd, N, D))             # 새끼두덩
    idx = H(f'f_index1.{s}')
    wa = (idx - th1t).normalized()
    wn = wa.cross(D).normalized()
    for kk, th in ((0.30, 0.0075), (0.62, 0.0070)):    # 엄지–검지 사이 살(물갈퀴): 엄지 뿌리가 손바닥에 묻히게
        ell(f'hand.{s}', ab, th1h.lerp(th1t, kk + 0.25).lerp(idx - D * 0.022, kk) + N * 0.002, (0.022, 0.020, th), (wa, wn.cross(wa), wn))
    FR = {'index': 0.0105, 'middle': 0.0109, 'ring': 0.0101, 'pinky': 0.0089, 'thumb': 0.0120}
    PROF = [  # (마디, 위치 t, 폭 배율, 두께 배율, 지문 쪽 밀기 배율) — 마디(관절)는 볼록, 마디 사이는 잘록, 끝은 둥글게 가늘어짐
        (0, -0.22, 1.00, 0.98, 0.0), (0, 0.20, 1.02, 0.98, 0.0), (0, 0.58, 0.92, 0.88, 0.06), (0, 0.88, 1.00, 0.96, -0.03),
        (1, 0.02, 1.07, 1.03, -0.10), (1, 0.24, 0.96, 0.91, 0.0), (1, 0.58, 0.87, 0.82, 0.05), (1, 0.90, 0.92, 0.87, -0.03),
        (2, 0.02, 0.96, 0.90, -0.07), (2, 0.30, 0.88, 0.80, 0.07), (2, 0.60, 0.85, 0.76, 0.13), (2, 0.84, 0.70, 0.60, 0.10)]
    TPROF = [(0, 0.12, 1.12, 1.12, 0.0), (0, 0.50, 1.04, 1.04, 0.0), (0, 0.90, 1.04, 1.02, 0.0),
             (1, 0.03, 1.10, 1.05, -0.07), (1, 0.30, 0.96, 0.89, 0.0), (1, 0.65, 0.92, 0.85, 0.03), (1, 0.92, 0.99, 0.90, -0.03),
             (2, 0.03, 1.05, 0.90, -0.06), (2, 0.35, 1.00, 0.76, 0.07), (2, 0.62, 0.97, 0.70, 0.11), (2, 0.86, 0.78, 0.55, 0.08)]
    for fn, r in FR.items():
        secs = []
        for k, t, kw, kd, kp in (TPROF if fn == 'thumb' else PROF):
            b = BN[f'f_{fn}{k + 1}.{s}']
            m = b.matrix_local.to_3x3()
            xb, yb, zb = m.col[0], m.col[1], m.col[2]
            pad = xb * (-sg)                       # 지문(손바닥) 쪽
            secs.append((b.head_local + yb * (t * b.length) + pad * (kp * r), zb * (kw * r), xb * (kd * r)))
        tube(f'{fn}.{s}', ab, secs, seg=14, cap=0.75)
        if fn != 'thumb':                          # 손등 너클
            b = BN[f'f_{fn}1.{s}']
            ell(f'hand.{s}', ab, b.head_local - N * 0.0035 - D * 0.002, (0.0110, 0.0105, 0.0125), (Rd, N, D), seg=12, rings=8)
print('prims', len(PRIMS), round(time.time() - T0, 1))

# ── 2. 제작 자세로 옮겨 합치기 ─────────────────────────────
def lr(name, f, a, t):
    r = (math.radians(f), math.radians(a), math.radians(t))
    return (-r[0], r[2], -r[1]) if name.endswith('.L') else (-r[0], -r[2], r[1])
for s in 'LR':
    rig.pose.bones[f'upperarm.{s}'].rotation_euler = lr(f'upperarm.{s}', 0, BUILD_ARM, 0)
    rig.pose.bones[f'thigh.{s}'].rotation_euler = lr(f'thigh.{s}', 0, BUILD_LEG, 0)
bpy.context.view_layer.update()
DEF = [b.name for b in BN if b.name != 'root']
BI = {n: i for i, n in enumerate(DEF)}
MB = {n: (rig.pose.bones[n].matrix @ BN[n].matrix_local.inverted()) for n in DEF}     # 쉬는 자세 → 제작 자세
PH = {n: rig.pose.bones[n].head.copy() for n in DEF}                                    # 제작 자세의 뼈 머리·꼬리
PT = {n: rig.pose.bones[n].tail.copy() for n in DEF}
rest_pose()


def np_co(me):
    a = np.empty(len(me.vertices) * 3, dtype=np.float64)
    me.vertices.foreach_get('co', a)
    return a.reshape(-1, 3)
def np_edges(me):
    e = np.empty(len(me.edges) * 2, dtype=np.int64)
    me.edges.foreach_get('vertices', e)
    return e.reshape(-1, 2)
def neighbor_mean(val, e, n):
    out = np.zeros_like(val)
    deg = np.bincount(e[:, 0], minlength=n) + np.bincount(e[:, 1], minlength=n)
    for c in range(val.shape[1]):
        out[:, c] = np.bincount(e[:, 0], weights=val[e[:, 1], c], minlength=n) + np.bincount(e[:, 1], weights=val[e[:, 0], c], minlength=n)
    return out / np.maximum(deg, 1)[:, None]
def sstep(x, a, b):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3 - 2 * t)
def bump(x, a, b):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return np.sin(np.pi * t) ** 2
def v3(v): return np.array(v, dtype=np.float64)
def unit(v): return v / np.linalg.norm(v)
def taubin(me, iters, k=None, lam=0.55, mu=-0.56):
    co, ed = np_co(me), np_edges(me)
    n = len(co)
    k = 1.0 if k is None else k(co)[:, None]
    for it in range(iters):
        co = co + lam * k * (neighbor_mean(co, ed, n) - co)
        co = co + mu * k * (neighbor_mean(co, ed, n) - co)
    me.vertices.foreach_set('co', co.reshape(-1)); me.update()
def active(ob):
    for o in bpy.context.selected_objects:
        o.select_set(False)
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
def remesh(ob, size):
    active(ob)
    rm = ob.modifiers.new('rm', 'REMESH')
    rm.mode = 'VOXEL'; rm.voxel_size = size; rm.adaptivity = 0.0
    bpy.ops.object.modifier_apply(modifier='rm')
def inflate(ob, d):
    active(ob)
    dm = ob.modifiers.new('dp', 'DISPLACE')
    dm.mid_level = 0.0; dm.strength = d; dm.direction = 'NORMAL'
    bpy.ops.object.modifier_apply(modifier='dp')

HAND_TAGS = ('hand', 'index', 'middle', 'ring', 'pinky', 'thumb')
TAGS = {}
for tag, bone, verts, faces in PRIMS:                 # 꼬리표별 덩어리(제작 자세) — 나중에 꼭짓점이 어느 부위인지 가리는 데 씀
    M = MB[bone] if bone else Matrix.Identity(4)
    t = TAGS.setdefault(tag, [[], []])
    base = len(t[0])
    t[0].extend([M @ v for v in verts])
    t[1].extend([tuple(base + i for i in f) for f in faces])
def prim_mesh(name, want_hand):
    bm = bmesh.new()
    for tag, bone, verts, faces in PRIMS:
        if (tag.split('.')[0] in HAND_TAGS) != want_hand:
            continue
        M = MB[bone] if bone else Matrix.Identity(4)
        vs = [bm.verts.new(M @ v) for v in verts]
        for f in faces:
            bm.faces.new([vs[i] for i in f])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me)
    COL.objects.link(ob)
    return ob
# 몸: 굵은 격자로 합치고 → 부풀렸다 줄여 근육 사이 골을 둥글게 메우고 → 매끈하게
src = prim_mesh('BodySrc', False)
remesh(src, CORE_VOXEL)
inflate(src, FILLET)
remesh(src, CORE_VOXEL)
inflate(src, -FILLET)
taubin(src.data, 30)
print('core verts', len(src.data.vertices), round(time.time() - T0, 1))
# 손을 붙여 가는 격자로 다시 합침
hands = prim_mesh('BodyHands', True)
active(src); hands.select_set(True)
bpy.ops.object.join()
remesh(src, VOXEL)
me = src.data
print('remesh verts', len(me.vertices), round(time.time() - T0, 1))

# 손 쪽 정도(0 = 몸, 1 = 손): 손목에서 손끝 쪽으로
def handness(co):
    h = np.zeros(len(co))
    for s in 'LR':
        w, e = v3(PH[f'hand.{s}']), v3(PH[f'forearm.{s}'])
        ax = unit(w - e)
        d = (co - w) @ ax
        side = (co[:, 0] > 0) if s == 'L' else (co[:, 0] < 0)
        near = np.linalg.norm(co - w, axis=1) < 0.27          # 손목에서 손끝까지만(다리가 같은 쪽에 있어도 손이 아님)
        h = np.maximum(h, sstep(d, -0.03, 0.012) * side * near)
    return h
taubin(me, 8, k=lambda co: 1.0 - 0.6 * handness(co))  # 손가락은 덜 문질러 마디가 살아 있게 함
co = np_co(me); ed = np_edges(me)
for it in range(2):                                    # 마지막에 살짝 더(작은 계단 지우기)
    co = co + 0.4 * (neighbor_mean(co, ed, len(co)) - co)
me.vertices.foreach_set('co', co.reshape(-1)); me.update()

# ── 3. 줄이기: 손과 관절은 촘촘하게 남김 ─────────────────────
def decimate(ob, target, hands):
    """한쪽(손 또는 몸)만 줄임: 다른 쪽은 꼭짓점 그룹으로 지킴."""
    me = ob.data
    hn = handness(np_co(me))
    w = hn if hands else 1.0 - hn                       # 1 = 줄일 곳
    vg = ob.vertex_groups.new(name='decim')
    for lo, hi in ((-0.01, 0.1), (0.1, 0.3), (0.3, 0.5), (0.5, 0.7), (0.7, 0.9), (0.9, 1.01)):
        ids = np.nonzero((w >= lo) & (w < hi))[0].tolist()
        if ids:
            vg.add(ids, max(0.0, min(1.0, (lo + hi) / 2)), 'REPLACE')
    active(ob)
    dm = ob.modifiers.new('dec', 'DECIMATE')
    dm.decimate_type = 'COLLAPSE'
    dm.ratio = target / len(me.vertices)
    dm.vertex_group = 'decim'
    dm.vertex_group_factor = 1000.0
    dm.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier='dec')
    ob.vertex_groups.remove(ob.vertex_groups['decim'])
    return int((handness(np_co(ob.data)) > 0.5).sum())
HAND_VERTS = 2200                                       # 한 손 꼭짓점 수(그립이 강조점이라 촘촘하게)
n_hand = int((handness(np_co(me)) > 0.5).sum())
print('before: verts', len(me.vertices), 'hand', n_hand)
n_hand = decimate(src, n_hand + (TARGET_VERTS - 2 * HAND_VERTS), False)     # 먼저 몸만
print('body pass: verts', len(src.data.vertices), 'hand', n_hand, round(time.time() - T0, 1))
n_hand = decimate(src, TARGET_VERTS, True)                                   # 다음에 손만
me = src.data
def sharp_count(me):
    bm = bmesh.new(); bm.from_mesh(me); bm.normal_update()
    c = sum(1 for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(75))
    bm.free(); return c
def tidy(me, smooth_iters=4):
    """줄인 뒤 생긴 가늘고 접힌 삼각형 정리: 아주 짧은 변 합치기 → 변 뒤집어 고른 삼각형으로 → 몸만 살짝 문지르기."""
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0006)
    bmesh.ops.dissolve_degenerate(bm, dist=0.0004, edges=bm.edges)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    bmesh.ops.beautify_fill(bm, faces=bm.faces, edges=bm.edges)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free(); me.update()
    co, ed = np_co(me), np_edges(me)
    k = (1.0 - handness(co) * 0.7)[:, None]
    for it in range(smooth_iters):
        co = co + 0.45 * k * (neighbor_mean(co, ed, len(co)) - co)
        co = co - 0.47 * k * (neighbor_mean(co, ed, len(co)) - co)
    me.vertices.foreach_set('co', co.reshape(-1)); me.update()
print('sharp edges after decimate', sharp_count(me))
tidy(me)
print('sharp edges after tidy', sharp_count(me))
co = np_co(me)
print('decimated verts', len(co), 'hand verts', n_hand, round(time.time() - T0, 1))

# 유니폼 경계가 깔끔하도록 경계면을 따라 선을 넣음(제작 자세 기준)
def cut(point, normal, pred):
    bm = bmesh.new(); bm.from_mesh(me)
    fs = [f for f in bm.faces if pred(f.calc_center_median())]
    geom = list({v for f in fs for v in f.verts}) + list({e for f in fs for e in f.edges}) + fs
    bmesh.ops.bisect_plane(bm, geom=geom, dist=1e-5, plane_co=Vector(point), plane_no=Vector(normal))
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    bm.to_mesh(me); bm.free()
SLEEVE, SOCK, SHOE = 0.47, 0.386, 0.90                 # 소매 끝(위팔 비율), 양말 윗선·신발 윗선(정강이 비율)
BELT0, BELT1, NECKLINE = 1.022, 1.064, 1.512
for z in (BELT0, BELT1):
    cut((0, 0, z), Z, lambda c, z=z: abs(c.x) < 0.3 and abs(c.z - z) < 0.06)
cut((0, 0, NECKLINE), Z, lambda c: abs(c.x) < 0.12 and abs(c.z - NECKLINE) < 0.05)
for s in 'LR':
    S_, E_ = PH[f'upperarm.{s}'], PH[f'forearm.{s}']
    ax = (E_ - S_).normalized()
    pt = S_.lerp(E_, SLEEVE)
    cut(pt, ax, lambda c, pt=pt: (c - pt).length < 0.14)
    K_, A_ = PH[f'shin.{s}'], PH[f'foot.{s}']
    ax = (A_ - K_).normalized()
    for t in (SOCK, SHOE):
        pt = K_.lerp(A_, t)
        cut(pt, ax, lambda c, pt=pt: (c - pt).length < 0.12)
# 손톱: 끝마디 손등 쪽에 네모난 선을 넣어 손톱 색 면을 따로 둠(가까이서 손이 사람 손으로 읽히는 데 큰 몫)
NAILS = []
for s in 'LR':
    sg = 1 if s == 'L' else -1
    for fn, r in FR.items():
        b = BN[f'f_{fn}3.{s}']
        M = MB[f'upperarm.{s}'] @ b.matrix_local          # 제작 자세의 끝마디 좌표계(y = 손끝 쪽, x = 손등·지문 축, z = 폭)
        NAILS.append((M.inverted(), M, b.length, r, sg, 0.66 if fn == 'thumb' else 0.60))
def nail_coords(c, nl):
    Mi, M, L, r, sg, kw = nl
    l = Mi @ c
    return l.y / L, l.x * sg / r, abs(l.z) / r             # 길이 비율, 손등 쪽 높이, 폭
def in_nail(c):
    for nl in NAILS:
        t, d, w = nail_coords(c, nl)
        if 0.42 < t < 1.05 and d > 0.32 and w < nl[5]:
            return True
    return False
for nl in NAILS:
    Mi, M, L, r, sg, kw = nl
    near = lambda c, nl=nl: (lambda t, d, w: -0.1 < t < 1.25 and d > 0.05 and w < 1.3)(*nail_coords(c, nl))
    cut(M @ Vector((0, 0.42 * L, 0)), M.to_3x3().col[1], near)
    for sgn in (1, -1):
        cut(M @ Vector((0, 0, sgn * kw * r)), M.to_3x3().col[2], near)
me.update()
co = np_co(me); n = len(co); ed = np_edges(me)
hn = handness(co)

# ── 4. 꼬리표(어느 부위인가) → 가중치 ───────────────────────
tag_names = sorted(TAGS)
dist = np.full((n, len(tag_names)), 9.0)
for j, tg in enumerate(tag_names):
    bvh = BVHTree.FromPolygons(TAGS[tg][0], TAGS[tg][1])
    for i in range(n):
        r = bvh.find_nearest(Vector(co[i]))
        if r[3] is not None:
            dist[i, j] = r[3]
tag = dist.argmin(axis=1)
TI = {t: i for i, t in enumerate(tag_names)}
W = np.zeros((n, len(DEF)))
PAR = {}                                               # 부위별 좌표(근육 모양·재질에 다시 씀)
z = co[:, 2]
m = tag == TI['torso']
w_sp, w_ch, w_nk, w_hd = sstep(z, 1.01, 1.12), sstep(z, 1.21, 1.35), sstep(z, 1.490, 1.540), sstep(z, 1.60, 1.65)
W[m, BI['hips']] = (1 - w_sp)[m]
W[m, BI['spine']] = (w_sp * (1 - w_ch))[m]
W[m, BI['neck']] = (w_nk * (1 - w_hd))[m]
W[m, BI['head']] = (w_nk * w_hd)[m]
cw = sstep(np.abs(co[:, 0]), 0.08, 0.17) * sstep(z, 1.37, 1.44) * 0.85
chest = w_ch * (1 - w_nk)
W[m, BI['chest']] = (chest * (1 - cw))[m]
for s in 'LR':
    side = (co[:, 0] > 0) if s == 'L' else (co[:, 0] < 0)
    mm = m & side
    W[mm, BI[f'clavicle.{s}']] = (chest * cw)[mm]
    W[mm, BI['chest']] = (chest * (1 - cw))[mm]
W[tag == TI['head'], BI['head']] = 1.0
for s in 'LR':
    S_, E_, Wr = v3(PH[f'upperarm.{s}']), v3(PH[f'forearm.{s}']), v3(PH[f'hand.{s}'])
    au, af = unit(E_ - S_), unit(Wr - E_)
    a = ((co - S_) @ au) / np.linalg.norm(E_ - S_)
    b = ((co - E_) @ af) / np.linalg.norm(Wr - E_)
    w_f = sstep((co - E_) @ unit(au + af), -0.04, 0.04)
    up, tw2 = 1 - sstep(a, 0.10, 0.42), sstep(a, 0.45, 0.80)
    tw1 = 1 - up - tw2
    ftw = sstep(b, 0.25, 0.70)
    w_h = sstep((co - Wr) @ af, -0.020, 0.016)
    PAR[f'arm.{s}'] = dict(a=a, b=b, w_f=w_f)
    m = tag == TI[f'arm.{s}']
    for nm, val in ((f'upperarm.{s}', up * (1 - w_f)), (f'armtw1.{s}', tw1 * (1 - w_f)), (f'armtw2.{s}', tw2 * (1 - w_f)),
                    (f'forearm.{s}', w_f * (1 - ftw) * (1 - w_h)), (f'forearmtw.{s}', w_f * ftw * (1 - w_h)), (f'hand.{s}', w_f * w_h)):
        W[m, BI[nm]] = val[m]
    m = tag == TI[f'hand.{s}']
    t1h, t1t = v3(PH[f'f_thumb1.{s}']), v3(PH[f'f_thumb1.{s}'] * 0 + PT[f'f_thumb1.{s}'])
    ta = unit(t1t - t1h)
    tt = ((co - t1h) @ ta) / np.linalg.norm(t1t - t1h)
    dth = np.linalg.norm((co - t1h) - np.outer(np.clip(tt, 0, 1) * np.linalg.norm(t1t - t1h), ta), axis=1)
    thw = 0.6 * (1 - sstep(dth, 0.010, 0.026)) * sstep(tt, 0.1, 0.55)      # 엄지두덩은 엄지 첫 마디를 조금 따라감
    W[m, BI[f'hand.{s}']] = (w_h * (1 - thw))[m]
    W[m, BI[f'f_thumb1.{s}']] = (w_h * thw)[m]
    W[m, BI[f'forearmtw.{s}']] = (1 - w_h)[m]
    for fn in ('index', 'middle', 'ring', 'pinky', 'thumb'):
        m = tag == TI[f'{fn}.{s}']
        ws = []
        for k, (lo, hi) in enumerate((((-0.006, 0.012) if fn != 'thumb' else (0.0, 0.022)), (-0.006, 0.006), (-0.005, 0.005)), 1):
            hb, tb = v3(PH[f'f_{fn}{k}.{s}']), v3(PT[f'f_{fn}{k}.{s}'])
            ws.append(sstep((co - hb) @ unit(tb - hb), lo, hi))
        W[m, BI[f'f_{fn}3.{s}']] = ws[2][m]
        W[m, BI[f'f_{fn}2.{s}']] = (ws[1] * (1 - ws[2]))[m]
        W[m, BI[f'f_{fn}1.{s}']] = (ws[0] * (1 - ws[1]))[m]
        W[m, BI[f'hand.{s}']] = (1 - ws[0])[m]
    Hp, K_, A_, Ft = v3(PH[f'thigh.{s}']), v3(PH[f'shin.{s}']), v3(PH[f'foot.{s}']), v3(PT[f'foot.{s}'])
    at, as_ = unit(K_ - Hp), unit(A_ - K_)
    tt_, ts_ = ((co - Hp) @ at) / np.linalg.norm(K_ - Hp), ((co - K_) @ as_) / np.linalg.norm(A_ - K_)
    w_s = sstep((co - K_) @ unit(at + as_), -0.055, 0.055)
    w_ft = sstep((co - A_) @ unit(as_ + unit(Ft - A_)), -0.03, 0.03)
    PAR[f'leg.{s}'] = dict(t=tt_, ts=ts_, w_s=w_s)
    m = tag == TI[f'leg.{s}']
    W[m, BI[f'thigh.{s}']] = (1 - w_s)[m]
    W[m, BI[f'shin.{s}']] = (w_s * (1 - w_ft))[m]
    W[m, BI[f'foot.{s}']] = (w_s * w_ft)[m]
    m = tag == TI[f'foot.{s}']
    W[m, BI[f'foot.{s}']] = w_ft[m]
    W[m, BI[f'shin.{s}']] = (1 - w_ft)[m]
W /= np.maximum(W.sum(axis=1, keepdims=True), 1e-9)
for it in range(6):                                    # 표면을 따라 번지게 함(어깨·골반·손바닥 이음매). 손은 2번만
    k = 0.6 if it < 2 else 0.6 * (1 - hn)
    W = W + (neighbor_mean(W, ed, n) - W) * (k if np.isscalar(k) else k[:, None])
# 어깨(겨드랑이·삼각근) 둘레는 더 넓게 번지게: 팔을 들 때 옆구리에 접힌 선(이음새)이 생기지 않도록
shm = np.zeros(n)
for s_ in 'LR':
    shm = np.maximum(shm, 1 - sstep(np.linalg.norm(co - np.array(PH[f'upperarm.{s_}']), axis=1), 0.07, 0.17))
shm *= (1 - hn)
for it in range(12):
    W = W + (neighbor_mean(W, ed, n) - W) * (0.5 * shm)[:, None]
order = np.argsort(-W, axis=1)
Wk = np.zeros_like(W)
rows = np.arange(n)[:, None]
Wk[rows, order[:, :4]] = W[rows, order[:, :4]]         # 꼭짓점마다 뼈 4개까지만
Wk[Wk < 0.01] = 0
W = Wk / Wk.sum(axis=1, keepdims=True)

# ── 5. 제작 자세를 거꾸로 풀어 쉬는 자세로 ──────────────────
def mats(d):
    return np.array([[list(r) for r in d[nm]] for nm in DEF])
def lbs(W, MS, P):
    Mv = np.einsum('nb,bij->nij', W, MS)
    return np.einsum('nij,nj->ni', Mv[:, :3, :3], P) + Mv[:, :3, 3], Mv
MBa = mats(MB)
Mv = np.einsum('nb,bij->nij', W, MBa)
rest = np.einsum('nij,nj->ni', np.linalg.inv(Mv), np.concatenate([co, np.ones((n, 1))], axis=1))[:, :3]
me.vertices.foreach_set('co', rest.reshape(-1)); me.update()
for p in me.polygons:
    p.use_smooth = True
src.name = 'Body'; me.name = 'Body'
print('sharp edges in rest pose', sharp_count(me))
# 자세를 푼 뒤 접히거나 날이 선 곳(겨드랑이·사타구니·어깨 위)만 골라 살짝 문지름(손은 그대로)
bm = bmesh.new(); bm.from_mesh(me); bm.normal_update()
hot = np.zeros(n, dtype=bool)
for e in bm.edges:
    if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(55):
        for v in e.verts:
            hot[v.index] = True
            for e2 in v.link_edges:
                hot[e2.other_vert(v).index] = True
bm.free()
hot &= hn < 0.3
k_hot = hot.astype(float)[:, None]
for it in range(4):
    rest = rest + 0.5 * k_hot * (neighbor_mean(rest, ed, n) - rest)
me.vertices.foreach_set('co', rest.reshape(-1)); me.update()
print('sharp edges after rest tidy', sharp_count(me), 'touched', int(hot.sum()))
body = src

# 재질 구역(색 차이만 의미 있음: 웹에서 꼭짓점 색으로 합쳐 그림)
skin_mat = bpy.data.materials.get('SkinHuman') or bpy.data.materials.new('SkinHuman')
skin_mat.use_nodes = True
bsdf = skin_mat.node_tree.nodes.get('Principled BSDF')
bsdf.inputs['Base Color'].default_value = (0.6, 0.41, 0.3, 1)
bsdf.inputs['Roughness'].default_value = 0.55
nail_mat = bpy.data.materials.get('Nail') or bpy.data.materials.new('Nail')
nail_mat.use_nodes = True
nail_mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value = (0.78, 0.58, 0.52, 1)
nail_mat.node_tree.nodes.get('Principled BSDF').inputs['Roughness'].default_value = 0.3
nail_mat.diffuse_color = (0.86, 0.68, 0.62, 1)
skin_mat.diffuse_color = (0.72, 0.52, 0.4, 1)
MATS = ['SkinHuman', 'Jersey', 'Pants', 'TeamColor', 'Belt', 'Shoe', 'Nail']
for mname in MATS:
    me.materials.append(bpy.data.materials[mname])
MI = {mname: i for i, mname in enumerate(MATS)}
base_tag = [t.split('.')[0] for t in tag_names]
side_of = [t.split('.')[1] if '.' in t else '' for t in tag_names]
tris = np.empty(len(me.polygons) * 3, dtype=np.int64)
me.polygons.foreach_get('vertices', tris)
tris = tris.reshape(-1, 3)
cen_b = co[tris].mean(axis=1)                          # 제작 자세 중심
cen_r = rest[tris].mean(axis=1)
mat_idx = np.zeros(len(tris), dtype=np.int32)
for fi in range(len(tris)):
    tv = tag[tris[fi]]
    tg = np.bincount(tv).argmax()
    bt, sd = base_tag[tg], side_of[tg]
    zc = cen_r[fi, 2]
    if bt in HAND_TAGS:
        mi = 'Nail' if in_nail(Vector(cen_b[fi])) else 'SkinHuman'
    elif bt == 'head':
        mi = 'SkinHuman'
    elif bt == 'torso':
        mi = 'SkinHuman' if zc > NECKLINE else 'Jersey' if zc > BELT1 else 'Belt' if zc > BELT0 else 'Pants'
    elif bt == 'arm':
        mi = 'Jersey' if PAR[f'arm.{sd}']['a'][tris[fi]].mean() < SLEEVE else 'SkinHuman'
    elif bt == 'foot':
        mi = 'Shoe'
    else:
        ts = PAR[f'leg.{sd}']['ts'][tris[fi]].mean()
        mi = 'Shoe' if ts > SHOE else 'TeamColor' if ts > SOCK else 'Pants'
    mat_idx[fi] = MI[mi]
me.polygons.foreach_set('material_index', mat_idx)

# 뼈대에 입히기(자동 가중치가 아니라 위에서 계산한 값)
for o in list(body.modifiers):
    body.modifiers.remove(o)
for j, nm in enumerate(DEF):
    ids = np.nonzero(W[:, j] > 0)[0]
    if not len(ids):
        continue
    g = body.vertex_groups.new(name=nm)
    for i in ids.tolist():
        g.add([i], float(W[i, j]), 'REPLACE')
rig.data.bones['root'].use_deform = False
body.parent = rig
am = body.modifiers.new('Armature', 'ARMATURE')
am.object = rig
print('weights', round(time.time() - T0, 1))

# ── 6. 근육 수축·관절 보정 모양(웹에서 관절 각도로 움직임) ───────
nrm = np.empty(n * 3); me.vertex_normals.foreach_get('vector', nrm); nrm = nrm.reshape(-1, 3)
body.shape_key_add(name='Basis', from_mix=False)
SH_ED = np_edges(me)
def shape(name, delta, smooth=8):
    """모양 키: 부위 경계에서 끊기지 않도록 변위를 이웃끼리 고르게 퍼뜨림(부위 표시가 0/1로 딱 갈려도 이음새가 안 생김)."""
    d = np.asarray(delta, dtype=np.float64)
    for _ in range(smooth):
        d = 0.5 * d + 0.5 * neighbor_mean(d, SH_ED, n)
    k = body.shape_key_add(name=name, from_mix=False)
    k.data.foreach_set('co', (rest + d).reshape(-1))

def qmul(a, b):
    w1, x1, y1, z1 = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
    w2, x2, y2, z2 = b[..., 0], b[..., 1], b[..., 2], b[..., 3]
    return np.stack([w1 * w2 - x1 * x2 - y1 * y2 - z1 * z2, w1 * x2 + x1 * w2 + y1 * z2 - z1 * y2,
                     w1 * y2 - x1 * z2 + y1 * w2 + z1 * x2, w1 * z2 + x1 * y2 - y1 * x2 + z1 * w2], axis=-1)
def pose_fix(setter, limit=0.03):
    """자세를 잡았을 때 단순 혼합(웹 방식)이 꺼지는 만큼을 부피 보존 혼합(이중 사원수)과 비교해 되돌려 주는 보정."""
    rest_pose(); setter(); bpy.context.view_layer.update()
    SK = {nm: (rig.pose.bones[nm].matrix @ BN[nm].matrix_local.inverted()) for nm in DEF}
    MS = mats(SK)
    v_l, Mv = lbs(W, MS, rest)
    q = np.array([list(SK[nm].to_quaternion()) for nm in DEF])
    t = np.array([list(SK[nm].to_translation()) for nm in DEF])
    dq = 0.5 * qmul(np.concatenate([np.zeros((len(DEF), 1)), t], axis=1), q)
    piv = W.argmax(axis=1)
    sign = np.where((q @ q.T)[piv] < 0, -1.0, 1.0)
    Ws = W * sign
    bq, bd = Ws @ q, Ws @ dq
    nq = np.linalg.norm(bq, axis=1, keepdims=True)
    bq, bd = bq / nq, bd / nq
    conj = bq * np.array([1, -1, -1, -1])
    tr = 2 * qmul(bd, conj)[:, 1:]
    w_, qv = bq[:, :1], bq[:, 1:]
    v_d = rest + 2 * np.cross(qv, np.cross(qv, rest) + w_ * rest) + tr
    d = np.einsum('nij,nj->ni', np.linalg.inv(Mv[:, :3, :3]), v_d - v_l)
    ln = np.linalg.norm(d, axis=1, keepdims=True)
    d = d * np.minimum(1.0, limit / np.maximum(ln, 1e-9))
    rest_pose()
    return d
front = lambda g=0.2: np.clip(-nrm[:, 1] * 1.2 + g, 0, 1)
back = lambda g=0.2: np.clip(nrm[:, 1] * 1.2 + g, 0, 1)
for s in 'LR':
    sg = 1 if s == 'L' else -1
    am_ = (tag == TI[f'arm.{s}']).astype(float)
    pa, pl = PAR[f'arm.{s}'], PAR[f'leg.{s}']
    lm = (tag == TI[f'leg.{s}']).astype(float)
    shape(f'Biceps.{s}', nrm * (0.011 * am_ * bump(pa['a'], 0.22, 1.0) * (1 - pa['w_f']) * front())[:, None])
    shape(f'Triceps.{s}', nrm * (0.008 * am_ * bump(pa['a'], 0.10, 0.92) * (1 - pa['w_f']) * back())[:, None])
    shape(f'ElbowFix.{s}', pose_fix(lambda: setattr(rig.pose.bones[f'forearm.{s}'], 'rotation_euler', (-math.radians(135), 0, 0))))
    shape(f'Forearm.{s}', nrm * (0.006 * am_ * bump(pa['b'], -0.05, 0.62) * pa['w_f'])[:, None])
    dl = pose_fix(lambda: setattr(rig.pose.bones[f'upperarm.{s}'], 'rotation_euler', lr(f'upperarm.{s}', 0, 110, 0)), 0.02)
    outw = np.clip(nrm[:, 0] * sg * 0.8 + nrm[:, 2] * 0.6 + 0.2, 0, 1)
    shape(f'Delt.{s}', dl + nrm * (0.004 * am_ * bump(pa['a'], -0.2, 0.45) * outw)[:, None])
    shape(f'Quads.{s}', nrm * (0.010 * lm * bump(pl['t'], 0.12, 1.0) * (1 - pl['w_s']) * front())[:, None])
    shape(f'KneeFix.{s}', pose_fix(lambda: setattr(rig.pose.bones[f'shin.{s}'], 'rotation_euler', (math.radians(135), 0, 0))))
    shape(f'Calf.{s}', nrm * (0.010 * lm * bump(pl['ts'], 0.0, 0.62) * pl['w_s'] * back(0.1))[:, None])
tm = (tag == TI['torso']).astype(float)
zr = rest[:, 2]
shape('Glutes', nrm * (0.010 * tm * sstep(nrm[:, 1], 0.3, 0.8) * bump(zr, 0.84, 1.06))[:, None])
shape('Pecs', nrm * (0.007 * tm * sstep(-nrm[:, 1], 0.4, 0.8) * bump(zr, 1.29, 1.46))[:, None])
shape('Breath', nrm * (0.006 * tm * bump(zr, 1.10, 1.52) * (0.35 + 0.65 * np.clip(-nrm[:, 1], 0, 1)))[:, None]
      + np.outer(0.003 * tm * sstep(zr, 1.28, 1.46), [0, 0, 1]))
rest_pose()
print('body verts', n, 'tris', len(tris), 'shape keys', len(me.shape_keys.key_blocks) - 1, 'hand verts', int((hn > 0.5).sum()), round(time.time() - T0, 1))

# ── 7. 내보내기 ───────────────────────────────────────────
BODY_PARTS = ['Head', 'Neck', 'Chest', 'Belly', 'Collar', 'Pelvis', 'Belt']
for s in ('L', 'R'):
    BODY_PARTS += [f'Sleeve.{s}', f'SleeveBand.{s}', f'UpperArm.{s}', f'Forearm.{s}', f'Hand.{s}', f'Thigh.{s}', f'Knee.{s}', f'Sock.{s}', f'Shoe.{s}']
    BODY_PARTS += [f'Finger_{f}{k}.{s}' for f in ('index', 'middle', 'ring', 'pinky', 'thumb') for k in (1, 2, 3)]
for k in BODY_PARTS:                                    # 마네킹 부품은 가려 둠(사람 몸만 보이게)
    o = bpy.data.objects.get('P_' + k)
    if o:
        o.hide_viewport = True; o.hide_render = True

def export_human():
    rest_pose()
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
                              export_skins=True, export_morph=True, export_morph_normal=False,
                              export_lights=False, export_cameras=False)
    for o in hidden:
        o.hide_viewport = True; o.hide_render = True
    print('exported', path, os.path.getsize(path) // 1024, 'KB')
bpy.app.driver_namespace['bb_export_human'] = export_human

# 손 확인용 초점(미리보기에서 look 대상으로 씀)
for s in 'LR':
    nm = 'HandFocus' if s == 'R' else 'HandFocus.L'
    hf = bpy.data.objects.get(nm) or bpy.data.objects.new(nm, None)
    if hf.name not in bpy.context.scene.collection.objects:
        try:
            bpy.context.scene.collection.objects.link(hf)
        except RuntimeError:
            pass
    hf.empty_display_size = 0.01
    hf.parent = rig; hf.parent_type = 'BONE'; hf.parent_bone = f'hand.{s}'
    hf.matrix_world = Matrix.Translation(H(f'hand.{s}') + Vector((0, 0, -0.085)))
