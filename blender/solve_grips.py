# Blender에서 실행(build_player.py·build_body.py 다음): 구종별 그립을 실제 손·공 크기로 풀어 표로 내보냄 → out/grips.json
# 방법: 공의 위치를 손에 대해 정한 뒤, 손가락을 편 상태에서 마디를 하나씩 접어 가며 공 표면에 닿는 각도를 찾는다(뚫지 않음).
#       엄지는 공 반대편의 목표 지점에 지문이 닿도록 맞춘다. 공의 방향은 손가락이 놓인 자리에 실밥이 오도록 계산한다.
# 결과는 src/app/grips.js에 옮겨 적는다(오른손 기준 뼈 회전 사원수 + 손뼈 기준 공 위치·방향).
import bpy, math, os, json, random
from mathutils import Vector, Matrix, Euler, Quaternion

HERE = os.path.dirname(globals().get('__file__', r'C:\Users\PC\Documents\baseball-rules-3d\scripts\x.py'))
OUT = os.path.join(os.path.dirname(HERE), 'out')
rig = bpy.data.objects['PlayerRig']
BN = rig.data.bones
R_BALL = 0.0366
SEAM_A = 0.69                                          # 실밥 곡선(웹 Ball과 같은 식): 좁은 곳 간격 약 28mm
FR = {'index': 0.0105, 'middle': 0.0109, 'ring': 0.0101, 'pinky': 0.0089, 'thumb': 0.0120}     # build_body.py와 같은 손가락 굵기
SEG_K = (0.93, 0.86, 0.80)                             # 마디별 살 두께(뼈 중심 → 지문 쪽 표면) 배율
FINGERS = ('index', 'middle', 'ring', 'pinky')
S = 'R'
HAND = BN[f'hand.{S}'].matrix_local.copy()
W = BN[f'hand.{S}'].head_local.copy()
D, Rd, N = Vector((0, 0, -1)), Vector((0, -1, 0)), Vector((1, 0, 0))     # 오른손: 손끝 쪽, 엄지 쪽, 손바닥이 보는 쪽

def fk(finger, eul):
    """eul: 마디 3개의 (x, y, z) 라디안(포즈 뼈 회전, YXZ). 돌려주는 값: [(머리, 꼬리, 행렬)] — 손은 쉬는 자세."""
    M, prest, out = HAND.copy(), HAND, []
    for k in range(3):
        b = BN[f'f_{finger}{k + 1}.{S}']
        M = M @ (prest.inverted() @ b.matrix_local) @ Euler(eul[k], 'YXZ').to_matrix().to_4x4()
        prest = b.matrix_local
        out.append((M @ Vector((0, 0, 0)), M @ Vector((0, b.length, 0)), M.copy()))
    return out

def seg_dist(c, a, b):
    ab = b - a
    t = max(0.0, min(1.0, (c - a).dot(ab) / ab.length_squared))
    return (c - (a + ab * t)).length

def wrap(finger, c, spread, start=-12.0, limits=(88, 105, 70), fixed=None, skin=0.0008):
    """손가락을 편 상태에서 첫 마디부터 접어 공에 닿는 각도를 찾음. 닿지 않으면 뒷마디 비율(자연스러운 말림)로 채움."""
    r = FR[finger]
    ang = [start, 0.0, 0.0]
    def eul():
        return [(math.radians(spread), 0, -math.radians(ang[0])), (0, 0, -math.radians(ang[1])), (0, 0, -math.radians(ang[2]))]
    def clear(k):                                       # k번째 마디가 공에서 떨어져 있는가
        seg = fk(finger, eul())[k]
        return seg_dist(c, seg[0], seg[1]) - (R_BALL + r * SEG_K[k] + skin)
    touched = False
    for k in range(3):
        if fixed and fixed[k] is not None:
            ang[k] = fixed[k]; continue
        while clear(k) <= 0 and ang[k] > (-30 if k == 0 else 0):          # 처음부터 공에 묻혀 있으면 더 펴서 시작(뒷마디는 뒤로 꺾지 않음)
            ang[k] -= 1.0
        lo = ang[k]
        a = lo
        while a < limits[k] and clear(k) > 0:
            a += 1.0
            ang[k] = a
        if a >= limits[k]:                              # 끝까지 접어도 안 닿음
            if not touched:
                ang[k] = (70, 85, 45)[k]                # 공 옆에서 말아 쥔 손가락
            else:
                ang[k] = min(limits[k], (0, 35, 25)[k] if k else a)
            continue
        touched = True
        hi, lo2 = a, max(lo, a - 1.0)                   # 0.05도까지 좁힘
        for _ in range(6):
            mid = (hi + lo2) / 2
            ang[k] = mid
            if clear(k) > 0: lo2 = mid
            else: hi = mid
        ang[k] = lo2
    return eul(), ang

def tuck(finger, c, spread, curl=(84, 48), skin=-0.0025):
    """공을 쥐지 않는 손가락(약지·새끼): 뒷마디를 말아 둔 채 첫 마디를 접어 공 옆에 살짝 닿게 함."""
    r = FR[finger]
    def eul(a):
        return [(math.radians(spread), 0, -math.radians(a)), (0, 0, -math.radians(curl[0])), (0, 0, -math.radians(curl[1]))]
    def clear(a):
        return min(seg_dist(c, sg[0], sg[1]) - (R_BALL + r * SEG_K[k] + skin) for k, sg in enumerate(fk(finger, eul(a))))
    a = 0.0
    while clear(a) <= 0 and a > -20:
        a -= 1.0
    while a < 76 and clear(a + 1.0) > 0:
        a += 1.0
    return eul(a), [a, curl[0], curl[1]]

def pad_point(finger, eul, k=2, t=0.55):
    seg = fk(finger, eul)[k]
    M = seg[2]
    xb = M.to_3x3().col[0]
    return seg[0].lerp(seg[1], t) + xb * (FR[finger] * SEG_K[k])      # 오른손: 지문 쪽 = 뼈 +X

def solve_thumb(c, target_dir, tip_target=None, seed=1):
    """엄지 지문이 공 표면의 목표 지점(또는 tip_target 지점)에 닿도록 5개 각도를 찾음. 마디가 공을 뚫으면 벌점."""
    r = FR['thumb']
    goal = tip_target if tip_target is not None else c + target_dir.normalized() * (R_BALL + 0.0005)
    def eul(p):
        return [(math.radians(p[1]), math.radians(p[2]), -math.radians(p[0])), (0, 0, -math.radians(p[3])), (0, 0, -math.radians(p[4]))]
    def cost(p):
        e = eul(p)
        segs = fk('thumb', e)
        pad = pad_point('thumb', e, 2, 0.58)
        cst = (pad - goal).length_squared * 2.5e3
        if tip_target is None:                          # 먼저 지문이 공 표면에 닿아야 하고, 그다음 목표 지점에 가깝게
            cst += ((pad - c).length - R_BALL - 0.0004) ** 2 * 4e4
        for k, sg in enumerate(segs):
            pen = (R_BALL + r * (1.0, 0.86, 0.72)[k] * 0.95) - seg_dist(c, sg[0], sg[1])
            if pen > 0:
                cst += (pen * 1e3) ** 2 * 3
        lim = ((-30, 75), (-60, 60), (-60, 60), (-5, 65), (-10, 80))
        for v, (lo, hi) in zip(p, lim):
            if v < lo: cst += (lo - v) ** 2 * 0.5
            if v > hi: cst += (v - hi) ** 2 * 0.5
        cst += ((p[3] - 18) ** 2 + (p[4] - 22) ** 2 + p[2] ** 2 * 0.2) * 0.001      # 자연스러운 쪽을 살짝 선호
        return cst
    rnd = random.Random(seed)
    best, bc = None, 1e18
    for trial in range(24):
        p = [rnd.uniform(-20, 60), rnd.uniform(-50, 50), rnd.uniform(-50, 50), rnd.uniform(0, 50), rnd.uniform(0, 60)]
        cc = cost(p)
        step = 16.0
        while step > 0.2:
            improved = False
            for i in range(5):
                for d in (step, -step):
                    q = list(p); q[i] += d
                    cq = cost(q)
                    if cq < cc:
                        p, cc, improved = q, cq, True
            if not improved:
                step *= 0.5
        if cc < bc:
            best, bc = p, cc
    e = eul(best)
    return e, best, (pad_point('thumb', e, 2, 0.58) - goal).length

def ball_center(theta1, s_along, between=('index', 'middle'), bias=0.0, lift=0.0):
    """가운뎃손가락 첫 마디를 theta1만큼 굽혔을 때 그 마디에 닿는 자리로 공 중심을 정함. bias = 엄지 쪽으로 옮김."""
    def tangent(finger):
        b = BN[f'f_{finger}1.{S}']
        m = b.matrix_local.to_3x3()
        mr = m @ Euler((0, 0, -math.radians(theta1)), 'YXZ').to_matrix()
        y, n = mr.col[1], mr.col[0]                     # 굽힌 마디의 방향, 지문 쪽
        return b.head_local + y * s_along + n * (R_BALL + FR[finger] * SEG_K[0] + lift)
    pts = [tangent(f) for f in between]
    c = sum(pts, Vector()) / len(pts)
    return c + Rd * bias

def seam_frame_four(c, eu, fa='index', fb='middle', rot=0.0):
    """포심: 두 손가락 끝마디가 말굽 실밥을 가로질러 걸림. 실밥은 손가락과 수직(공 좌표 x = 손끝 닿는 곳, z = 실밥 방향)."""
    tip = (pad_point(fa, eu[fa]) + pad_point(fb, eu[fb])) / 2
    xb = (tip - c).normalized()
    f = ((fk(fa, eu[fa])[2][1] - fk(fa, eu[fa])[2][0]) + (fk(fb, eu[fb])[2][1] - fk(fb, eu[fb])[2][0])).normalized()
    zb = xb.cross(f).normalized()                       # 손가락을 가로지르는 방향
    yb = zb.cross(xb)
    if yb.dot(f) > 0:                                   # 두 번째 실밥은 손끝 반대쪽(손가락 뿌리 아래)으로
        zb, yb = -zb, -yb
    B = Matrix((xb, yb, zb)).transposed()
    return (Matrix.Rotation(math.radians(rot), 3, xb) @ B) if rot else B

def seam_frame_two(c, eu, fa='index', fb='middle'):
    """투심·스플리터: 공의 좁은 실밥 두 줄이 두 손가락과 나란함(공 좌표 z = 두 손가락 사이 한가운데 아래)."""
    mid = (pad_point(fa, eu[fa], 1, 0.6) + pad_point(fb, eu[fb], 1, 0.6)) / 2
    zb = (mid - c).normalized()
    f = ((fk(fa, eu[fa])[2][1] - fk(fa, eu[fa])[1][0]) + (fk(fb, eu[fb])[2][1] - fk(fb, eu[fb])[1][0])).normalized()
    e1 = (f - zb * f.dot(zb)).normalized()
    e2 = -zb.cross(e1)
    xb, yb = (e2 - e1).normalized(), (e2 + e1).normalized()
    return Matrix((xb, yb, zb)).transposed()

def seam_frame_along(c, eu, finger='middle', side=0.0):
    """커브·슬라이더: 가운뎃손가락이 실밥 한 줄을 따라 놓임(공 좌표 x = 그 손가락 아래, z = 손가락 방향). side = 실밥을 손가락 옆으로 비킴."""
    p = pad_point(finger, eu[finger], 1, 0.7)
    seg = fk(finger, eu[finger])
    f = (seg[2][1] - seg[1][0]).normalized()
    xb = (p - c).normalized()
    zb = (f - xb * f.dot(xb)).normalized()
    yb = zb.cross(xb)
    B = Matrix((xb, yb, zb)).transposed()
    return (Matrix.Rotation(side, 3, zb) @ B) if side else B

GRIP_DEFS = {
    # 포심: 공을 손끝 쪽에 얕게(손바닥과 틈), 검지·중지를 손가락 하나 폭으로 벌려 말굽 실밥에 가로로, 엄지는 바로 아래
    'four':   dict(center=(22, 0.036, 0.004), spread=dict(index=-1, middle=1, ring=9, pinky=10), seam='four', thumb=(0.0, 0.0)),
    # 투심: 검지·중지를 붙여 좁은 실밥 두 줄 위에 나란히
    'two':    dict(center=(22, 0.036, 0.004), spread=dict(index=2.5, middle=-2.5, ring=8, pinky=10), seam='two', thumb=(0.0, 0.0)),
    # 커터: 포심에서 공을 엄지 쪽으로 조금 옮겨(손가락이 공 바깥쪽에) 잡고 실밥을 살짝 비틂
    'cutter': dict(center=(22, 0.035, 0.007), spread=dict(index=1, middle=-1, ring=8, pinky=10), seam='four', rot=18, thumb=(0.0, 0.25)),
    # 슬라이더: 공 바깥 1/3 — 검지·중지를 붙여 한쪽으로 치우쳐 잡고, 중지가 실밥을 따라 걸림
    'slider': dict(center=(26, 0.033, 0.012), spread=dict(index=3, middle=-2, ring=6, pinky=9), seam='along', side=0.10, thumb=(0.05, 0.35)),
    # 커브: 깊게 쥐고 중지를 실밥에 대고 검지는 옆에 붙임, 엄지는 반대편 실밥
    'curve':  dict(center=(31, 0.030, 0.005), spread=dict(index=3, middle=-2, ring=8, pinky=10), seam='along', side=0.12, thumb=(0.1, 0.1)),
    # 서클 체인지업: 손바닥 깊숙이, 검지와 엄지로 동그라미(OK), 중지·약지·새끼가 공 위를 덮음
    'change': dict(center=(38, 0.022, -0.004), between=('middle', 'ring'), spread=dict(index=-9, middle=-2, ring=1, pinky=5), seam='four',
                   seam_f=('middle', 'ring'), circle=True, tuck=()),
    # 스플리터(포크): 검지·중지를 V자로 크게 벌려 공을 사이에 끼움(실밥 바깥 가죽 위)
    'split':  dict(center=(20, 0.040, 0.004), spread=dict(index=-15, middle=13, ring=14, pinky=14), seam='two', thumb=(0.0, 0.0)),
    # ── 2026-11-29 추가 구종 ──
    # 스위퍼: 슬라이더보다 공 바깥쪽으로 더 치우쳐 잡고, 엄지를 아래로 받쳐 손목을 옆으로 눕힘
    'sweeper': dict(center=(26, 0.033, 0.015), spread=dict(index=4, middle=-1, ring=6, pinky=9), seam='along', side=0.16, thumb=(0.0, 0.45)),
    # 슬러브: 커브보다 조금 얕게, 중지를 실밥에 걸고 공을 옆으로 치우침
    'slurve':  dict(center=(29, 0.031, 0.009), spread=dict(index=3, middle=-2, ring=7, pinky=10), seam='along', side=0.14, thumb=(0.08, 0.2)),
    # 너클 커브: 검지를 접어 손톱 쪽을 공에 세우고, 중지는 실밥을 따라 감음
    'kcurve':  dict(center=(31, 0.030, 0.005), spread=dict(index=1, middle=-2, ring=8, pinky=10), seam='along', side=0.12, thumb=(0.1, 0.1),
                    fixed=dict(index=(22, 108, 62))),
    # 포크볼: 스플리터보다 더 깊고 넓게(공이 손가락 사이 뿌리까지)
    'fork':    dict(center=(27, 0.045, 0.004), spread=dict(index=-21, middle=19, ring=18, pinky=18), seam='two', thumb=(0.0, 0.0)),
    # 팜볼: 공을 손바닥 깊숙이, 다섯 손가락으로 감쌈
    'palm':    dict(center=(42, 0.020, 0.0), spread=dict(index=-7, middle=-1, ring=4, pinky=9), seam='four', tuck=(), thumb=(0.1, 0.1)),
    # 너클볼: 검지·중지 끝(손톱)을 공에 세워 박음
    'knuckle': dict(center=(24, 0.036, 0.004), spread=dict(index=-3, middle=3, ring=8, pinky=10), seam='four', thumb=(0.0, 0.0),
                    fixed=dict(index=(28, 102, 72), middle=(28, 102, 72))),
    # 스크루볼: 커브처럼 잡되 공을 엄지 반대쪽으로 치우침(손목을 바깥으로 비틀어 놓음)
    'screw':   dict(center=(30, 0.031, -0.006), spread=dict(index=2, middle=-2, ring=8, pinky=10), seam='along', side=-0.12, thumb=(0.1, -0.15)),
}

def solve(name):
    g = GRIP_DEFS[name]
    th1, s_along, bias = g['center']
    c = ball_center(th1, s_along, g.get('between', ('index', 'middle')), bias)
    palm_gap = (c - W).dot(N) - R_BALL - 0.0150         # 손바닥 표면(반두께 약 15mm)과의 틈
    if palm_gap < 0.0015:
        c = c + N * (0.0015 - palm_gap)
    for _ in range(40):                                 # 손가락 뿌리(너클·물갈퀴 살)에 공이 묻히지 않게 손바닥에서 조금 띄움
        if all((c - BN[f'f_{f}1.{S}'].head_local).length >= R_BALL + FR[f] * 1.22 for f in FINGERS):
            break
        c = c + N * 0.0005
    eu, ang = {}, {}
    for f in FINGERS:
        if g.get('circle') and f == 'index':
            continue
        if f in g.get('tuck', ('ring', 'pinky')):
            eu[f], ang[f] = tuck(f, c, g['spread'][f])
        elif f in g.get('fixed', {}):
            eu[f], ang[f] = wrap(f, c, g['spread'][f], fixed=g['fixed'][f])
        else:
            eu[f], ang[f] = wrap(f, c, g['spread'][f])
    if g.get('circle'):                                 # 검지는 공 옆에서 말아 엄지와 만남
        eu['index'], ang['index'] = wrap('index', c, g['spread']['index'], fixed=(58, 78, 50))
        tip = pad_point('index', eu['index'], 2, 0.75)
        eu['thumb'], pt, err = solve_thumb(c, None, tip_target=tip + (tip - c).normalized() * 0.002)
    else:
        top = ((pad_point('index', eu['index'], 1, 0.5) + pad_point('middle', eu['middle'], 1, 0.5)) / 2 - c).normalized()
        d = (-top + D * g['thumb'][0] + Rd * g['thumb'][1]).normalized()        # 손가락 반대편(공 아래)
        eu['thumb'], pt, err = solve_thumb(c, d)
    fa, fb = g.get('seam_f', ('index', 'middle'))
    if g['seam'] == 'four':
        B = seam_frame_four(c, eu, fa, fb, g.get('rot', 0.0))
    elif g['seam'] == 'two':
        B = seam_frame_two(c, eu, fa, fb)
    else:
        B = seam_frame_along(c, eu, 'middle', g.get('side', 0.0))
    pad = pad_point('thumb', eu['thumb'], 2, 0.58)
    return dict(c=c, B=B, eu=eu, ang=ang, thumb=pt, thumb_err=err, palm_gap=(c - W).dot(N) - R_BALL - 0.0150, thumb_gap=(pad - c).length - R_BALL)

def manual(index, middle, ring, pinky, spread, thumb):
    """각도로 직접 정하는 손 모양(공 없음). thumb = (굽힘, 벌림, 비틀기, 둘째 마디, 끝마디)"""
    eu = {}
    for f, a in zip(FINGERS, (index, middle, ring, pinky)):
        eu[f] = [(math.radians(spread[f]), 0, -math.radians(a[0])), (0, 0, -math.radians(a[1])), (0, 0, -math.radians(a[2]))]
    p = thumb
    eu['thumb'] = [(math.radians(p[1]), math.radians(p[2]), -math.radians(p[0])), (0, 0, -math.radians(p[3])), (0, 0, -math.radians(p[4]))]
    return dict(eu=eu)

RES = {k: solve(k) for k in GRIP_DEFS}
SP0 = dict(index=0, middle=0, ring=0, pinky=0)
RES['release'] = manual((6, 10, 6), (6, 10, 6), (18, 24, 14), (24, 26, 14), dict(index=-2, middle=0, ring=1, pinky=3), (8, 5, 0, 10, 10))
RES['relaxed'] = manual((16, 24, 14), (20, 28, 16), (25, 32, 18), (30, 34, 18), SP0, (10, 8, 0, 14, 16))
RES['fist'] = manual((80, 95, 55), (82, 96, 55), (84, 96, 55), (86, 94, 52), SP0, (28, 20, 10, 30, 45))
RES['bat'] = manual((62, 88, 50), (66, 90, 50), (70, 90, 50), (74, 88, 48), dict(index=2, middle=0, ring=-1, pinky=-3), (22, 24, 12, 26, 40))
RES['glove'] = manual((12, 18, 10), (14, 18, 10), (14, 20, 10), (16, 20, 10), dict(index=-5, middle=0, ring=4, pinky=9), (-6, 14, 0, 6, 8))
RES['point'] = manual((2, 4, 2), (82, 96, 55), (84, 96, 55), (86, 94, 52), SP0, (30, 22, 10, 34, 50))
RES['open'] = manual((2, 4, 2), (2, 4, 2), (2, 5, 3), (3, 6, 3), dict(index=-5, middle=0, ring=4, pinky=9), (-8, 10, 0, 4, 4))

def r5(x): return round(x, 5)
out = {}
for name, r in RES.items():
    q = {}
    for f in FINGERS + ('thumb',):
        for k in range(3):
            qq = Euler(r['eu'][f][k], 'YXZ').to_quaternion()
            q[f'{f}{k + 1}'] = [r5(qq.x), r5(qq.y), r5(qq.z), r5(qq.w)]
    e = dict(q=q)
    if 'c' in r:
        loc = HAND.inverted() @ r['c']
        bq = (HAND.to_3x3().transposed() @ r['B']).to_quaternion()
        e['ball'] = [r5(loc.x), r5(loc.y), r5(loc.z)]
        e['ballQ'] = [r5(bq.x), r5(bq.y), r5(bq.z), r5(bq.w)]
        print(name, 'curl', {f: [round(a) for a in r['ang'][f]] for f in r['ang']}, 'thumb', [round(a) for a in r['thumb']],
              'thumb err mm', round(r['thumb_err'] * 1000, 1), 'thumb-ball gap mm', round(r['thumb_gap'] * 1000, 1), 'palm gap mm', round(r['palm_gap'] * 1000, 1))
    out[name] = e
os.makedirs(OUT, exist_ok=True)
with open(os.path.join(OUT, 'grips.json'), 'w', encoding='utf-8') as fp:
    json.dump(out, fp)
print('grips', len(out), '->', os.path.join(OUT, 'grips.json'))

# ── 미리보기(Blender 안에서만): 공 + 실밥을 손에 붙이고 손가락을 그 그립으로 ──
def seam_points(n=160):
    a, b = SEAM_A, 1 - SEAM_A
    c = 2 * math.sqrt(a * b)
    return [Vector((a * math.cos(t) + b * math.cos(3 * t), a * math.sin(t) - b * math.sin(3 * t), c * math.sin(2 * t))).normalized()
            for t in (2 * math.pi * i / n for i in range(n))]
def preview(name):
    r = RES[name]
    for f in FINGERS + ('thumb',):
        for k in range(3):
            pb = rig.pose.bones[f'f_{f}{k + 1}.{S}']
            pb.rotation_mode = 'YXZ'
            pb.rotation_euler = r['eu'][f][k]
    ball = bpy.data.objects.get('GripBall')
    if 'c' not in r:
        if ball: ball.hide_viewport = True
        return
    if not ball:
        import bmesh
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=32, v_segments=20, radius=R_BALL)
        me = bpy.data.meshes.new('GripBall'); bm.to_mesh(me); bm.free()
        for p in me.polygons: p.use_smooth = True
        ball = bpy.data.objects.new('GripBall', me)
        bpy.context.scene.collection.objects.link(ball)
        m = bpy.data.materials.new('BallWhite'); m.diffuse_color = (0.95, 0.94, 0.9, 1); me.materials.append(m)
        cu = bpy.data.curves.new('GripSeam', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 0.0012
        sp = cu.splines.new('POLY'); pts = seam_points(); sp.points.add(len(pts) - 1); sp.use_cyclic_u = True
        for p, v in zip(sp.points, pts):
            p.co = (*(v * (R_BALL + 0.0004)), 1)
        seam = bpy.data.objects.new('GripSeam', cu); bpy.context.scene.collection.objects.link(seam)
        sm = bpy.data.materials.new('SeamRed'); sm.diffuse_color = (0.8, 0.08, 0.1, 1); cu.materials.append(sm)
        seam.parent = ball
    ball.hide_viewport = False
    ball.parent = rig; ball.parent_type = 'BONE'; ball.parent_bone = f'hand.{S}'
    bpy.context.view_layer.update()
    pm = rig.matrix_world @ rig.pose.bones[f'hand.{S}'].matrix
    local = HAND.inverted() @ (Matrix.Translation(r['c']) @ r['B'].to_4x4())
    ball.matrix_world = pm @ local
bpy.app.driver_namespace['bb_grip'] = preview

def preview_all(names=tuple(GRIP_DEFS)):
    """그립을 1, 2, 3… 프레임에 차례로 넣어 한 번에 비교해 볼 수 있게 함."""
    act = bpy.data.actions.get('GripPreview')
    if act: bpy.data.actions.remove(act)
    rig.animation_data_create()
    rig.animation_data.action = bpy.data.actions.new('GripPreview')
    preview(names[0])
    ball = bpy.data.objects['GripBall']
    ball.rotation_mode = 'QUATERNION'
    if ball.animation_data: ball.animation_data_clear()
    for i, nm in enumerate(names, 1):
        preview(nm)
        for f in FINGERS + ('thumb',):
            for k in range(3):
                rig.pose.bones[f'f_{f}{k + 1}.{S}'].keyframe_insert('rotation_euler', frame=i)
        ball.keyframe_insert('location', frame=i); ball.keyframe_insert('rotation_quaternion', frame=i)
    bpy.context.scene.frame_start, bpy.context.scene.frame_end = 1, len(names)
bpy.app.driver_namespace['bb_grip_all'] = preview_all
