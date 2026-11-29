# Blender에서 실행(build_player.py → build_body.py 다음): 몸에 붙어 근육이 비치던 유니폼을 '헐렁한 옷'으로 바꾸고,
# 타자 헬멧을 실제 모양(껍질·한쪽 귀덮개·챙)으로 다시 만든 뒤 player_human.glb로 내보낸다.
#   1) 몸에서 유니폼 구역(상의·벨트·바지) 면을 떼어 내 새 메시 'Uniform'을 만든다
#   2) 근육 굴곡을 지우는 매끈하게 하기(타우빈: 줄어들지 않음) → 바깥으로 1~2.5cm 띄움 → 몸을 뚫지 않게 한 번 더 밀어냄
#   3) 몸의 가중치를 이어받되 이웃끼리 고르게 퍼뜨려 옷이 근육처럼 꿈틀대지 않고 천처럼 따라오게 함
#   4) 옷 아래로 가려지는 몸 면은 지움(가장자리 2줄은 남겨 소매·목둘레 안쪽이 비어 보이지 않게)
#   5) 등번호(팀 색), 소매·목 끝단(팀 색)
#   6) 헬멧: 머리를 감싸는 껍질(뒤는 목덜미까지, 앞은 눈썹 위) + 왼쪽 귀덮개 + 앞챙, 두께 있음
import bpy, bmesh, math, os, time
import numpy as np
from mathutils import Vector, Matrix

T0 = time.time()
HERE = os.path.dirname(globals().get('__file__', r'C:\Users\PC\Documents\baseball-rules-3d\scripts_v2\x.py'))
OUT = os.path.join(os.path.dirname(HERE), 'out')
os.makedirs(OUT, exist_ok=True)
rig = bpy.data.objects['PlayerRig']
COL = bpy.data.collections['Player']
body = bpy.data.objects['Body']

def rest_pose():
    if rig.animation_data:
        rig.animation_data.action = None
    for pb in rig.pose.bones:
        pb.rotation_euler = (0, 0, 0); pb.rotation_quaternion = (1, 0, 0, 0); pb.location = (0, 0, 0)
    bpy.context.view_layer.update()
rest_pose()
for nm in ('Uniform', 'UniformNumber', 'UniformTrim'):
    o = bpy.data.objects.get(nm)
    if o:
        bpy.data.objects.remove(o, do_unlink=True)

def np_co(me):
    a = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', a); return a.reshape(-1, 3)
def np_edges(me):
    e = np.empty(len(me.edges) * 2, dtype=np.int64); me.edges.foreach_get('vertices', e); return e.reshape(-1, 2)
def nmean(val, e, n):
    out = np.zeros_like(val)
    deg = np.bincount(e[:, 0], minlength=n) + np.bincount(e[:, 1], minlength=n)
    for c in range(val.shape[1]):
        out[:, c] = np.bincount(e[:, 0], weights=val[e[:, 1], c], minlength=n) + np.bincount(e[:, 1], weights=val[e[:, 0], c], minlength=n)
    return out / np.maximum(deg, 1)[:, None]
def vnormals(me):
    me.update()
    a = np.empty(len(me.vertices) * 3); me.vertex_normals.foreach_get('vector', a); return a.reshape(-1, 3)

# ── 1. 유니폼 구역 떼어 내기 ─────────────────────────────
bm_ = body.data
mats = [m.name for m in bm_.materials]
U_MATS = {mats.index(n) for n in ('Jersey', 'Belt', 'Pants') if n in mats}
nb = len(bm_.vertices)
B = np_co(bm_)                      # 기본 모양(쉬는 자세)
NB = vnormals(bm_)
fmat = np.empty(len(bm_.polygons), dtype=np.int64); bm_.polygons.foreach_get('material_index', fmat)
faces = [list(p.vertices) for p in bm_.polygons]
ufaces = [i for i, m in enumerate(fmat) if m in U_MATS]
used = sorted({v for i in ufaces for v in faces[i]})
remap = {v: k for k, v in enumerate(used)}
nu = len(used)
umesh = bpy.data.meshes.new('Uniform')
umesh.from_pydata(B[used].tolist(), [], [[remap[v] for v in faces[i]] for i in ufaces])
for n in ('Jersey', 'Belt', 'Pants', 'TeamColor'):
    umesh.materials.append(bpy.data.materials[n])
UMI = {n: i for i, n in enumerate(('Jersey', 'Belt', 'Pants', 'TeamColor'))}
umesh.polygons.foreach_set('material_index', np.array([UMI[mats[fmat[i]]] for i in ufaces], dtype=np.int64))
umesh.update()
E = np_edges(umesh)
idx = np.array(used)
P0 = B[idx]; N0 = NB[idx]

# 가장자리(목·소매 끝·바지 끝)와 거기서 몇 줄 떨어졌는지
bmu = bmesh.new(); bmu.from_mesh(umesh); bmu.verts.ensure_lookup_table()
ring = np.full(nu, 99)
front = [v.index for v in bmu.verts if v.is_boundary]
for v in front: ring[v] = 0
for r in range(1, 8):
    nxt = []
    for vi in front:
        for e in bmu.verts[vi].link_edges:
            o = e.other_vert(bmu.verts[vi]).index
            if ring[o] > r:
                ring[o] = r; nxt.append(o)
    front = nxt
bmu.free()

# ── 2. 매끈하게(근육 지우기) → 띄우기 ─────────────────────
S = P0.copy()
pin = (ring == 0).astype(float)[:, None] * 0.6      # 끝단은 덜 움직여 몸 가장자리와 맞물리게
for _ in range(40):
    S = S + (1 - pin) * 0.5 * (nmean(S, E, nu) - S)
    S = S - (1 - pin) * 0.53 * (nmean(S, E, nu) - S)
tmp = bpy.data.meshes.new('tmp'); tmp.from_pydata(S.tolist(), [], [list(p.vertices) for p in umesh.polygons])
NS = vnormals(tmp); bpy.data.meshes.remove(tmp)
z = P0[:, 2]
# 부위별 여유(m): 몸통 2cm(허리 위 블라우징 +0.8cm), 소매 1.6cm, 벨트 1cm, 엉덩이·허벅지 2~2.4cm, 무릎 아래로 갈수록 붙음
vmat = np.zeros(nu, dtype=np.int64)
for p in umesh.polygons:
    for v in p.vertices: vmat[v] = p.material_index
is_arm = np.abs(P0[:, 0]) > 0.215
d = np.where(vmat == UMI['Belt'], 0.010, 0.0)
torso = (vmat == UMI['Jersey']) & ~is_arm
d = np.where(torso, 0.017 + 0.005 * np.clip(1 - np.abs(z - 1.12) / 0.06, 0, 1), d)
d = np.where((vmat == UMI['Jersey']) & is_arm, 0.016, d)
pants = vmat == UMI['Pants']
d = np.where(pants, np.interp(z, [0.30, 0.45, 0.62, 0.80, 0.98], [0.010, 0.016, 0.022, 0.024, 0.018]), d)
d = d * np.interp(ring, [0, 1, 2, 4], [0.45, 0.65, 0.85, 1.0])   # 끝단은 몸에 가깝게(소매·바지 끝이 뜨지 않게)
U = S + NS * d[:, None]
gap = np.einsum('ij,ij->i', U - P0, N0)
U = U + N0 * np.clip(0.006 - gap, 0, None)[:, None]
# 들쭉날쭉한 끝단·벨트 경계 펴기: 열린 끝(목·소매·바지 끝)은 끝단 고리를 따라 고르게, 벨트 위아래 경계는 같은 높이로
bmu = bmesh.new(); bmu.from_mesh(umesh); bmu.verts.ensure_lookup_table(); bmu.faces.ensure_lookup_table()
bnb = {}
for v in bmu.verts:
    if v.is_boundary:
        bnb[v.index] = [e.other_vert(v).index for e in v.link_edges if e.is_boundary]
fm = [f.material_index for f in bmu.faces]
belt_top, belt_bot = [], []
for v in bmu.verts:
    ms = {fm[f.index] for f in v.link_faces}
    if UMI['Belt'] in ms and UMI['Jersey'] in ms: belt_top.append(v.index)
    if UMI['Belt'] in ms and UMI['Pants'] in ms: belt_bot.append(v.index)
bmu.free()
for _ in range(25):
    V = U.copy()
    for i, nb2 in bnb.items():
        if len(nb2) == 2:
            V[i] = 0.5 * U[i] + 0.25 * (U[nb2[0]] + U[nb2[1]])
    U = V
for ids, zz in ((belt_top, 1.066), (belt_bot, 1.020)):
    U[ids, 2] = zz
gap = np.einsum('ij,ij->i', U - P0, N0)
U = U + N0 * np.clip(0.004 - gap, 0, None)[:, None]
umesh.vertices.foreach_set('co', U.reshape(-1)); umesh.update()

# 끝단 색: 소매 끝·목둘레 2줄은 팀 색
mi = np.empty(len(umesh.polygons), dtype=np.int64); umesh.polygons.foreach_get('material_index', mi)
for p in umesh.polygons:
    vs = list(p.vertices)
    if mi[p.index] == UMI['Jersey'] and ring[vs].max() <= 1 and is_arm[vs].all():
        mi[p.index] = UMI['TeamColor']
umesh.polygons.foreach_set('material_index', mi)
for p in umesh.polygons: p.use_smooth = True
uni = bpy.data.objects.new('Uniform', umesh)
COL.objects.link(uni)
print('uniform verts', nu, 'faces', len(umesh.polygons), round(time.time() - T0, 1))

# ── 3. 가중치: 몸에서 이어받고 고르게 ─────────────────────
gnames = [g.name for g in body.vertex_groups]
W = np.zeros((nb, len(gnames)))
for v in bm_.vertices:
    for g in v.groups:
        W[v.index, g.group] = g.weight
Wu = W[idx]
for _ in range(4):
    Wu = 0.5 * Wu + 0.5 * nmean(Wu, E, nu)
Wu[Wu < 0.01] = 0
Wu = Wu / np.maximum(Wu.sum(1, keepdims=True), 1e-9)
for j, nm in enumerate(gnames):
    ids = np.nonzero(Wu[:, j] > 0)[0]
    if not len(ids): continue
    g = uni.vertex_groups.new(name=nm)
    for i in ids.tolist(): g.add([i], float(Wu[i, j]), 'REPLACE')
uni.parent = rig
am = uni.modifiers.new('Armature', 'ARMATURE'); am.object = rig

# ── 4. 옷에 가려지는 몸 면 지우기(가장자리 2줄 남김) ──────────
keep_v = np.zeros(nb, dtype=bool)
keep_v[idx[(ring <= 2) | is_arm]] = True     # 팔은 소매 안에 그대로 둠(소매 끝으로 안이 비어 보이지 않게)
# 남겨 둔 몸 가장자리(소매·목 안쪽)는 6mm 안으로 넣어, 팔을 들 때 옷 밖으로 비치지 않게(모든 모양 키에 똑같이)
inner = idx[(ring >= 1) & ((ring <= 2) | is_arm)]
if bm_.shape_keys:
    for kb in bm_.shape_keys.key_blocks:
        a = np.empty(nb * 3); kb.data.foreach_get('co', a); a = a.reshape(-1, 3)
        a[inner] -= NB[inner] * 0.006
        kb.data.foreach_set('co', a.reshape(-1))
bm_.update()
bmb = bmesh.new(); bmb.from_mesh(bm_); bmb.faces.ensure_lookup_table()
dead = [f for f in bmb.faces if fmat[f.index] in U_MATS and not any(keep_v[v.index] for v in f.verts)]
bmesh.ops.delete(bmb, geom=dead, context='FACES_ONLY')
loose = [v for v in bmb.verts if not v.link_faces]
bmesh.ops.delete(bmb, geom=loose, context='VERTS')
bmb.to_mesh(bm_); bmb.free(); bm_.update()
print('body faces removed', len(dead), 'body verts now', len(bm_.vertices))

# ── 5. 등번호 ─────────────────────────────────────────────
cu = bpy.data.curves.new('UniformNumber', 'FONT'); cu.body = '5'; cu.size = 0.20; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'
fnt = r'C:\Windows\Fonts\arialbd.ttf'
if os.path.exists(fnt):
    cu.font = bpy.data.fonts.load(fnt, check_existing=True)
tob = bpy.data.objects.new('NumTmp', cu); bpy.context.scene.collection.objects.link(tob)
tob.rotation_euler = (math.radians(90), 0, math.radians(180))      # 등(+Y)에서 읽히게
tob.location = (0, 0.25, 1.30)
bpy.context.view_layer.update()
dg = bpy.context.evaluated_depsgraph_get()
nme = bpy.data.meshes.new_from_object(tob.evaluated_get(dg))
nme.transform(tob.matrix_world)
bpy.data.objects.remove(tob, do_unlink=True)
bmn = bmesh.new(); bmn.from_mesh(nme)
bmesh.ops.subdivide_edges(bmn, edges=bmn.edges[:], cuts=2, use_grid_fill=True)
bmn.to_mesh(nme); bmn.free()
# 옷 표면에 투영(뒤에서 앞으로 레이캐스트)
from mathutils.bvhtree import BVHTree
tree = BVHTree.FromPolygons(U.tolist(), [list(p.vertices) for p in umesh.polygons])
for v in nme.vertices:
    hit = tree.ray_cast(Vector((v.co.x, 0.4, v.co.z)), Vector((0, -1, 0)))
    if hit[0] is not None:
        v.co = hit[0] + hit[1] * 0.003
nme.materials.append(bpy.data.materials['TeamColor'])
num = bpy.data.objects.new('UniformNumber', nme); COL.objects.link(num)
for p in nme.polygons: p.use_smooth = False
# 가중치: 가장 가까운 옷 꼭짓점
Uv = U
NV = np.array([list(v.co) for v in nme.vertices])
near = np.argmin(((NV[:, None, :] - Uv[None, :, :]) ** 2).sum(-1), axis=1)
for j, nm in enumerate(gnames):
    ws = Wu[near, j]
    ids = np.nonzero(ws > 0)[0]
    if not len(ids): continue
    g = num.vertex_groups.new(name=nm)
    for i in ids.tolist(): g.add([i], float(ws[i]), 'REPLACE')
num.parent = rig
am = num.modifiers.new('Armature', 'ARMATURE'); am.object = rig

# 앞섶 줄·바지 옆줄(팀 색): 옷 표면에 레이캐스트로 붙인 가는 띠
def strip(rails_fn, zs):
    vs, fs = [], []
    for k, zz in enumerate(zs):
        pair = rails_fn(zz)
        if pair is None:
            vs += [None, None]; continue
        vs += pair
    good = []
    for k in range(len(zs) - 1):
        a, b, c, d2 = 2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2
        if all(vs[i] is not None for i in (a, b, c, d2)):
            fs.append([a, b, c, d2])
    return vs, fs
def hit(o, dvec):
    h = tree.ray_cast(Vector(o), Vector(dvec))
    return None if h[0] is None else h[0] + h[1] * 0.0028
def placket(zz):
    a, b = hit((-0.007, -0.5, zz), (0, 1, 0)), hit((0.007, -0.5, zz), (0, 1, 0))
    return None if a is None or b is None else [a, b]
def side(sg):
    def f(zz):
        cy = 0.005
        a, b = hit((0.6 * sg, cy - 0.007, zz), (-sg, 0, 0)), hit((0.6 * sg, cy + 0.007, zz), (-sg, 0, 0))
        return None if a is None or b is None else [a, b]
    return f
TV, TF = [], []
for fn, zs in ((placket, np.linspace(1.075, 1.47, 30)), (side(1), np.linspace(0.47, 1.012, 40)), (side(-1), np.linspace(0.47, 1.012, 40))):
    vs, fs = strip(fn, zs)
    base = len(TV)
    keep_i = {}
    for i, v in enumerate(vs):
        if v is not None:
            keep_i[i] = len(TV); TV.append(tuple(v))
    TF += [[keep_i[i] for i in f] for f in fs]
tme = bpy.data.meshes.new('UniformTrim'); tme.from_pydata(TV, [], TF); tme.update()
bmt = bmesh.new(); bmt.from_mesh(tme); bmesh.ops.recalc_face_normals(bmt, faces=bmt.faces[:]); bmt.to_mesh(tme); bmt.free()
tme.materials.append(bpy.data.materials['TeamColor'])
trim = bpy.data.objects.new('UniformTrim', tme); COL.objects.link(trim)
TVa = np.array(TV)
near = np.argmin(((TVa[:, None, :] - U[None, :, :]) ** 2).sum(-1), axis=1)
for j, nm in enumerate(gnames):
    ws = Wu[near, j]; ids = np.nonzero(ws > 0)[0]
    if not len(ids): continue
    g = trim.vertex_groups.new(name=nm)
    for i in ids.tolist(): g.add([i], float(ws[i]), 'REPLACE')
trim.parent = rig
am = trim.modifiers.new('Armature', 'ARMATURE'); am.object = rig
print('trim verts', len(TV))

# ── 6. 헬멧 다시 만들기 ───────────────────────────────────
def solid_mesh(name, verts, fcs, thick):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], fcs); me.update()
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name + 'Tmp', me); bpy.context.scene.collection.objects.link(ob)
    so = ob.modifiers.new('S', 'SOLIDIFY'); so.thickness = thick; so.offset = -1; so.use_even_offset = True
    sm = ob.modifiers.new('B', 'BEVEL'); sm.width = 0.002; sm.segments = 2; sm.limit_method = 'ANGLE'
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    out = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    bpy.data.objects.remove(ob, do_unlink=True)
    for p in out.polygons: p.use_smooth = True
    return out

def swap_part(key, me):
    ob = bpy.data.objects.get('P_' + key)
    if ob is None: return
    hb = ob.parent_bone
    rest_pose()
    # 부품은 머리 뼈에 붙어 있음: 세계 좌표 메시를 부품의 로컬 좌표로 옮김
    me.transform(ob.matrix_world.inverted())
    me.materials.clear(); me.materials.append(bpy.data.materials['Helmet'])
    old = ob.data; ob.data = me
    if old.users == 0: bpy.data.meshes.remove(old)

C = Vector((0, 0.010, 1.722)); R = Vector((0.121, 0.134, 0.124))
def ell(th, ph, r=R, c=C):          # th: 위에서 잰 각(0=정수리), ph: 둘레각(0=앞 -Y, +90=왼쪽 +X)
    return Vector((c.x + r.x * math.sin(th) * math.sin(ph), c.y - r.y * math.sin(th) * math.cos(ph), c.z + r.z * math.cos(th)))
# 껍질 아래 끝 높이: 앞(눈썹) 1.703 → 옆(귀 위) 1.676 → 뒤(목덜미) 1.640
def edge_z(ph):
    a = abs(((ph + math.pi) % (2 * math.pi)) - math.pi)
    return float(np.interp(a, [0, 0.9, 1.6, 2.3, math.pi], [1.703, 1.690, 1.672, 1.650, 1.640]))
NT, NP = 18, 48
vs, fs = [], []
for i in range(NT + 1):
    for j in range(NP):
        ph = 2 * math.pi * j / NP
        th_max = math.acos(max(-1, min(1, (edge_z(ph) - C.z) / R.z)))
        th = th_max * i / NT
        p = ell(th, ph)
        if i == NT: p.z = edge_z(ph)
        vs.append(p)
for i in range(NT):
    for j in range(NP):
        a, b = i * NP + j, i * NP + (j + 1) % NP
        fs.append([a, b, b + NP, a + NP])
shell = solid_mesh('HelmetShell', [tuple(v) for v in vs], fs, 0.009)
swap_part('Helmet', shell)

# 왼쪽 귀덮개: 껍질 옆 아래로 내려오는 판(귀 구멍 자리는 살짝 오목)
vs, fs = [], []
NI, NJ = 10, 14
for i in range(NI + 1):
    for j in range(NJ + 1):
        ph = math.radians(48 + 84 * j / NJ)          # 옆쪽 범위
        ztop = edge_z(ph) + 0.012
        zbot = 1.600 + 0.018 * abs(j / NJ - 0.45)     # 턱선 쪽으로 둥글게
        zz = ztop + (zbot - ztop) * i / NI
        rr = Vector((R.x * 0.99, R.y * 0.97, R.z))
        p = Vector((C.x + rr.x * math.sin(ph), C.y - rr.y * math.cos(ph), zz))
        if abs(j / NJ - 0.45) < 0.18 and 0.35 < i / NI < 0.75:   # 귀 구멍 둘레를 조금 들어가게
            p.x -= 0.004
        vs.append(p)
for i in range(NI):
    for j in range(NJ):
        a = i * (NJ + 1) + j
        fs.append([a, a + 1, a + NJ + 2, a + NJ + 1])
flap = solid_mesh('HelmetFlap', [tuple(v) for v in vs], fs, 0.008)
swap_part('HelmetFlap', flap)

# 앞챙: 껍질 앞 끝에서 앞으로 6cm, 살짝 아래로 굽은 판
vs, fs = [], []
NA, NR = 20, 5
for i in range(NR + 1):
    for j in range(NA + 1):
        ph = math.radians(-58 + 116 * j / NA)
        base = Vector((C.x + R.x * 1.01 * math.sin(ph), C.y - R.y * 1.01 * math.cos(ph), edge_z(ph) + 0.004))
        out = Vector((math.sin(ph), -math.cos(ph), 0))
        k = i / NR
        reach = 0.058 * math.cos(ph * 0.9) ** 1.5
        p = base + out * reach * k
        p.z -= 0.016 * k * k + 0.006 * k
        vs.append(p)
for i in range(NR):
    for j in range(NA):
        a = i * (NA + 1) + j
        fs.append([a, a + 1, a + NA + 2, a + NA + 1])
brim = solid_mesh('HelmetBrim', [tuple(v) for v in vs], fs, 0.005)
swap_part('HelmetBrim', brim)
print('helmet rebuilt', round(time.time() - T0, 1))

bl = bpy.data.materials['Belt']
if bl.use_nodes and bl.node_tree.nodes.get('Principled BSDF'):
    bl.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.30, 0.31, 0.33, 1)
bl.diffuse_color = (0.30, 0.31, 0.33, 1)

# ── 7. 내보내기 ───────────────────────────────────────────
BODY_PARTS = ['Head', 'Neck', 'Chest', 'Belly', 'Collar', 'Pelvis', 'Belt']
for s in 'LR':
    BODY_PARTS += [f'Sleeve.{s}', f'SleeveBand.{s}', f'UpperArm.{s}', f'Forearm.{s}', f'Hand.{s}', f'Thigh.{s}', f'Knee.{s}', f'Sock.{s}', f'Shoe.{s}']
def export_human(path=None):
    rest_pose()
    hidden = ({bpy.data.objects.get('P_' + k) for k in BODY_PARTS} - {None}) | {o for o in COL.objects if o.name.startswith('P_Finger_')}   # 마네킹 손가락은 사람 손 밖으로 검게 비침
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    for o in COL.objects:
        o.hide_viewport = False; o.hide_render = False
        try: o.hide_set(False)
        except RuntimeError: pass
    for o in COL.objects:
        if o in hidden:
            o.hide_set(True)
        else:
            o.select_set(True)
    for o in (rig, body, uni, num, trim):
        o.hide_set(False); o.select_set(True)
    bpy.context.view_layer.objects.active = rig
    path = path or os.path.join(OUT, 'player_human.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=False,
                              export_animations=True, export_animation_mode='NLA_TRACKS', export_force_sampling=True,
                              export_skins=True, export_morph=True, export_morph_normal=False,
                              export_lights=False, export_cameras=False)
    for o in hidden:
        o.hide_viewport = True; o.hide_render = True
    print('exported', path, os.path.getsize(path) // 1024, 'KB')
bpy.app.driver_namespace['bb_export_human'] = export_human
export_human()
print('done', round(time.time() - T0, 1))
