# Blender에서 실행: 실제 규격 야구장 → field.glb
# exec(open(r"...\scripts\build_field.py", encoding="utf-8").read()) 로 실행. 같은 폴더의 field_common.py를 씀.
import bpy, bmesh, math, os, sys, importlib
import numpy as np
from mathutils import Vector

HERE = os.path.dirname(globals().get('__file__', r'C:\Users\PC\Documents\baseball-rules-3d\scripts\x.py'))
sys.path.insert(0, HERE)
import field_common as F
importlib.reload(F)
OUT = os.path.join(os.path.dirname(HERE), 'out')
os.makedirs(OUT, exist_ok=True)

# ── 장면 정리 ─────────────────────────────────────────
def reset_collection(name):
    col = bpy.data.collections.get(name)
    if col:
        for o in list(col.objects):
            bpy.data.objects.remove(o, do_unlink=True)
    else:
        col = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(col)
    return col

COL = reset_collection('Field')
for o in list(bpy.data.objects):
    if o.name in ('Cube', 'Light', 'Camera'):
        bpy.data.objects.remove(o, do_unlink=True)

def mat(name, color, rough=0.85, metal=0.0, emit=None, emit_strength=1.0, alpha=1.0, image=None):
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
    if emit:
        bs.inputs['Emission Color'].default_value = (*emit, 1)
        bs.inputs['Emission Strength'].default_value = emit_strength
    if alpha < 1:
        bs.inputs['Alpha'].default_value = alpha
        m.surface_render_method = 'BLENDED'
    if image:
        tex = nt.nodes.new('ShaderNodeTexImage')
        tex.image = image
        tex.interpolation = 'Cubic'
        nt.links.new(tex.outputs['Color'], bs.inputs['Base Color'])
        if emit:
            nt.links.new(tex.outputs['Color'], bs.inputs['Emission Color'])
    return m

def obj_from_bm(name, bm, material=None):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    COL.objects.link(ob)
    if material:
        if isinstance(material, (list, tuple)):
            for m in material:
                me.materials.append(m)
        else:
            me.materials.append(material)
    return ob

def make_image(name, rgb):
    h, w, _ = rgb.shape
    img = bpy.data.images.get(name)
    if img:
        bpy.data.images.remove(img)
    img = bpy.data.images.new(name, w, h, alpha=False)
    rgba = np.concatenate([rgb.astype(np.float32), np.ones((h, w, 1), np.float32)], -1)
    img.pixels.foreach_set(rgba.ravel())
    img.pack()
    return img

def textured_plane(name, x0, x1, n, z):
    s = (x1 - x0) / n
    xs = x0 + (np.arange(n) + 0.5) * s
    X, Y = np.meshgrid(xs, xs)
    img = make_image(name + '_tex', F.ground_color(X, Y))
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new()
    vs = [bm.verts.new((x0, x0, z)), bm.verts.new((x1, x0, z)), bm.verts.new((x1, x1, z)), bm.verts.new((x0, x1, z))]
    f = bm.faces.new(vs)
    for loop, c in zip(f.loops, [(0, 0), (1, 0), (1, 1), (0, 1)]):
        loop[uv].uv = c
    return obj_from_bm(name, bm, mat(name + '_mat', (1, 1, 1), rough=0.95, image=img))

def box(name, size, loc, material, rot_z=0.0, bevel=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    ob = obj_from_bm(name, bm, material)
    ob.location = loc
    ob.rotation_euler[2] = rot_z
    if bevel:
        mod = ob.modifiers.new('bevel', 'BEVEL')
        mod.width = bevel
        mod.segments = 2
    return ob

def cylinder(name, r, h, loc, material, seg=16):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=h)
    ob = obj_from_bm(name, bm, material)
    ob.location = (loc[0], loc[1], loc[2] + h / 2)
    return ob

def ribbon(name, pts, z0, z1, material, uv_scale=None):
    """점 목록을 따라 세운 벽 한 장(양면)."""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new()
    lo = [bm.verts.new((x, y, z0)) for x, y in pts]
    hi = [bm.verts.new((x, y, z1)) for x, y in pts]
    acc = [0.0]
    for i in range(1, len(pts)):
        acc.append(acc[-1] + math.dist(pts[i - 1], pts[i]))
    for i in range(len(pts) - 1):
        f = bm.faces.new((lo[i], lo[i + 1], hi[i + 1], hi[i]))
        if uv_scale:
            for loop, (a, b) in zip(f.loops, [(acc[i], z0), (acc[i + 1], z0), (acc[i + 1], z1), (acc[i], z1)]):
                loop[uv].uv = (a / uv_scale, b / uv_scale)
    ob = obj_from_bm(name, bm, material)
    return ob

# ── 재질 ─────────────────────────────────────────────
M = {
    'white': mat('BaseWhite', (0.95, 0.95, 0.93), 0.6),
    'rubber': mat('Rubber', (0.92, 0.92, 0.9), 0.5),
    'clay': mat('MoundClay', (0.70, 0.48, 0.33), 0.95),
    'pad': mat('WallPad', (0.04, 0.17, 0.11), 0.7),
    'stripe': mat('WallStripe', (0.95, 0.78, 0.10), 0.5),
    'foulpad': mat('FoulWall', (0.05, 0.13, 0.22), 0.7),
    'pole': mat('FoulPole', (0.98, 0.82, 0.06), 0.4),
    'net': mat('Net', (0.15, 0.15, 0.15), 0.6, alpha=0.28),
    'concrete': mat('Concrete', (0.42, 0.42, 0.44), 0.9),
    'steel': mat('Steel', (0.55, 0.57, 0.6), 0.4, metal=0.6),
    'dark': mat('Dark', (0.05, 0.06, 0.07), 0.8),
    'eye': mat('BattersEye', (0.03, 0.12, 0.08), 0.9),
    'lamp': mat('Lamp', (1, 0.97, 0.88), 0.3, emit=(1, 0.96, 0.85), emit_strength=8.0),
    'board': mat('BoardFace', (0.02, 0.02, 0.03), 0.5, emit=(0.02, 0.02, 0.03), emit_strength=1.0),
    'roof': mat('DugoutRoof', (0.12, 0.2, 0.3), 0.6),
}

# ── 1. 땅(외야 텍스처 + 내야 고해상도 텍스처) ──────────
textured_plane('Ground_Outfield', -30, 130, 2048, 0.0)
textured_plane('Ground_Infield', -8, 42, 2048, 0.004)

# 바깥 바닥(관중석 너머)
box('Ground_Outer', (700, 700, 0.1), (50, 50, -0.08), M['concrete'])

# ── 2. 마운드·투수판 ─────────────────────────────────
mc = F.MOUND_CENTER / F.S2
bm = bmesh.new()
rings, seg = 14, 64
center = bm.verts.new((mc, mc, 0.004 + F.MOUND_H))
prev = None
ring_verts = []
for i in range(1, rings + 1):
    rr = F.MOUND_R * i / rings
    h = F.MOUND_H * max(0.0, 1 - (rr / F.MOUND_R) ** 2) ** 1.6
    ring = [bm.verts.new((mc + rr * math.cos(2 * math.pi * k / seg), mc + rr * math.sin(2 * math.pi * k / seg), 0.004 + h)) for k in range(seg)]
    ring_verts.append(ring)
for k in range(seg):
    bm.faces.new((center, ring_verts[0][k], ring_verts[0][(k + 1) % seg]))
for i in range(rings - 1):
    a, b = ring_verts[i], ring_verts[i + 1]
    for k in range(seg):
        bm.faces.new((a[k], b[k], b[(k + 1) % seg], a[(k + 1) % seg]))
mound = obj_from_bm('Mound', bm, M['clay'])
for p in mound.data.polygons:
    p.use_smooth = True
ru = F.RUBBER_FRONT + 0.076
rr = ru - F.MOUND_CENTER
rh = F.MOUND_H * (1 - (rr / F.MOUND_R) ** 2) ** 1.6
box('PitchersRubber', (0.61, 0.152, 0.03), (ru / F.S2, ru / F.S2, 0.004 + rh + 0.005), M['rubber'], rot_z=math.radians(-45))

# ── 3. 베이스·홈플레이트 ─────────────────────────────
B = F.BASE
for name, (x, y) in {'Base_1B': (B - 0.19, 0.19), 'Base_2B': (B, B), 'Base_3B': (0.19, B - 0.19)}.items():
    box(name, (0.381, 0.381, 0.076), (x, y, 0.038 + 0.004), M['white'], bevel=0.02)
bm = bmesh.new()
pts = [(0, 0), (0.3048, 0), (0.4575, 0.1527), (0.1527, 0.4575), (0, 0.3048)]
bottom = [bm.verts.new((x, y, 0.005)) for x, y in pts]
top = [bm.verts.new((x, y, 0.025)) for x, y in pts]
bm.faces.new(top)
bm.faces.new(list(reversed(bottom)))
for i in range(5):
    j = (i + 1) % 5
    bm.faces.new((bottom[i], bottom[j], top[j], top[i]))
obj_from_bm('HomePlate', bm, M['white'])

# ── 4. 외야 파울 라인(선명한 띠) ──────────────────────
for name, axis in (('FoulLine_R', 0), ('FoulLine_L', 1)):
    L0, L1 = 40.0, F.WALL_LINE
    cx = (L0 + L1) / 2
    size = (L1 - L0, 0.08, 0.004) if axis == 0 else (0.08, L1 - L0, 0.004)
    loc = (cx, 0, 0.006) if axis == 0 else (0, cx, 0.006)
    box(name, size, loc, M['white'])

# ── 5. 벽·폴·그물 ─────────────────────────────────────
per = F.perimeter()
arc = per[:91]
WALL_H = 3.0
ribbon('Wall_Outfield', arc, 0, WALL_H - 0.12, M['pad'])
ribbon('Wall_OutfieldStripe', arc, WALL_H - 0.12, WALL_H, M['stripe'])
foul = per[90:] + [per[0]]
ribbon('Wall_Foul', foul, 0, 1.25, M['foulpad'])
ribbon('Wall_FoulCap', foul, 1.25, 1.35, M['concrete'])
for name, (x, y) in (('FoulPole_R', (F.WALL_LINE, 0)), ('FoulPole_L', (0, F.WALL_LINE))):
    cylinder(name, 0.18, 26, (x, y, 0), M['pole'])
# 홈 뒤 백스톱 그물(홈 뒤 ±60° 구간)
back = [p for p in per[90:] if math.hypot(*p) < 19 and (p[0] < 7 and p[1] < 7)]
ribbon('Backstop_Net', back, 1.35, 11, M['net'])
for p in back[::6]:
    cylinder('NetPost', 0.08, 11, (p[0], p[1], 0), M['steel'], seg=8)

# ── 6. 관중석(군중 텍스처) ────────────────────────────
def crowd_image(n=512, seed=7):
    rng = np.random.default_rng(seed)
    img = np.zeros((n, n, 3), np.float32)
    img[:] = (0.10, 0.22, 0.45)            # 파란 좌석
    rows, cols = 8, 10                     # 4m × 4m 안에 0.5m 줄 × 0.4m 좌석
    ch, cw = n // rows, n // cols
    shirts = np.array([[0.9, 0.9, 0.9], [0.85, 0.15, 0.15], [0.1, 0.2, 0.6], [0.95, 0.75, 0.1], [0.15, 0.15, 0.18],
                       [0.2, 0.55, 0.3], [0.95, 0.5, 0.6], [0.6, 0.6, 0.65]], np.float32)
    yy, xx = np.mgrid[0:ch, 0:cw]
    for r in range(rows):
        img[r * ch:r * ch + 3] = (0.05, 0.08, 0.15)   # 줄 사이 그림자
        for c in range(cols):
            if rng.random() < 0.18:
                continue
            col = shirts[rng.integers(len(shirts))] * rng.uniform(0.8, 1.05)
            body = ((xx - cw / 2) / (cw * 0.36)) ** 2 + ((yy - ch * 0.38) / (ch * 0.3)) ** 2 < 1
            head = ((xx - cw / 2) / (cw * 0.17)) ** 2 + ((yy - ch * 0.78) / (ch * 0.14)) ** 2 < 1
            cell = img[r * ch:(r + 1) * ch, c * cw:(c + 1) * cw]
            cell[body] = col
            cell[head] = np.array([0.55, 0.4, 0.3]) * rng.uniform(0.7, 1.1) if rng.random() < 0.7 else (0.08, 0.08, 0.1)
    return np.clip(img, 0, 1)

# crowd = make_image('Crowd_tex', crowd_image())   # 관중 그림은 쓰지 않음
M['crowd'] = mat('Seats', (0.16, 0.2, 0.27), 0.85)   # 관중석은 비움(빈 좌석 색) — 저사양 최적화

def outward(pts, i):
    a = Vector((*pts[max(i - 1, 0)], 0))
    b = Vector((*pts[min(i + 1, len(pts) - 1)], 0))
    t = (b - a).normalized()
    n = Vector((t.y, -t.x, 0))
    p = Vector((*pts[i], 0))
    if n.dot(p) < 0:
        n = -n
    return n

def stands(name, pts, base_h, depth=34.0, rise=0.5, rows=6):
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new()
    grid = []
    acc = [0.0]
    for i in range(1, len(pts)):
        acc.append(acc[-1] + math.dist(pts[i - 1], pts[i]))
    for i, p in enumerate(pts):
        n = outward(pts, i)
        line = []
        for k in range(rows + 1):
            d = 0.6 + depth * k / rows
            line.append(bm.verts.new((p[0] + n.x * d, p[1] + n.y * d, base_h + d * rise)))
        grid.append(line)
    for i in range(len(pts) - 1):
        for k in range(rows):
            f = bm.faces.new((grid[i][k], grid[i + 1][k], grid[i + 1][k + 1], grid[i][k + 1]))
            dk0 = depth * k / rows
            dk1 = depth * (k + 1) / rows
            for loop, (a, b) in zip(f.loops, [(acc[i], dk0), (acc[i + 1], dk0), (acc[i + 1], dk1), (acc[i], dk1)]):
                loop[uv].uv = (a / 4.0, b / 4.0)
    back_pts = [(g[-1].co.x, g[-1].co.y) for g in grid]
    ob = obj_from_bm(name, bm, M['crowd'])
    # 뒷벽
    top = base_h + (0.6 + depth) * rise
    ribbon(name + '_Back', back_pts, 0, top + 1.5, M['concrete'])
    return ob

# 외야: 가운데(백스크린 자리)는 비움
def arc_pts(t0, t1, extra=0.0, n=30):
    return [(float((F.wall_radius(t) + extra) * math.cos(math.radians(t))), float((F.wall_radius(t) + extra) * math.sin(math.radians(t))))
            for t in np.linspace(t0, t1, n)]

stands('Stands_RF', arc_pts(0, 36), WALL_H, depth=26, rise=0.45)
stands('Stands_LF', arc_pts(54, 90), WALL_H, depth=26, rise=0.45)
stands('Stands_Infield', foul, 1.35, depth=38, rise=0.5, rows=8)

# 백스크린(가운데 담장 뒤 검은 초록 벽)
eye = arc_pts(37, 53, extra=1.5, n=20)
ribbon('BattersEye', eye, 0, 10, M['eye'])

# ── 7. 전광판 ─────────────────────────────────────────
def board_image(w=1024, h=384):
    img = np.zeros((h, w, 3), np.float32)
    img[:] = (0.02, 0.025, 0.04)
    img[h - 60:h - 10, 30:w - 30] = (0.05, 0.2, 0.08)
    for i in range(10):            # 이닝 칸
        x = 220 + i * 70
        img[120:250, x:x + 56] = (0.06, 0.07, 0.1)
        img[150:220, x + 14:x + 42] = (0.9, 0.75, 0.2) if i < 5 else (0.15, 0.15, 0.2)
    img[300:330, 40:180] = (0.85, 0.2, 0.2)
    img[300:330, 220:500] = (0.2, 0.8, 0.3)
    return img

M['boardimg'] = mat('BoardImg', (1, 1, 1), 0.4, emit=(1, 1, 1), emit_strength=1.0, image=make_image('Board_tex', board_image()))
ang = math.radians(62)
R = float(F.wall_radius(62)) + 30
bx, by = R * math.cos(ang), R * math.sin(ang)
board = box('Scoreboard', (30, 1.2, 12), (bx, by, 30), M['dark'], rot_z=ang + math.pi / 2)
face = box('ScoreboardFace', (28.5, 0.05, 10.5), (bx - math.cos(ang) * 0.65, by - math.sin(ang) * 0.65, 30), M['boardimg'], rot_z=ang + math.pi / 2)
for s in (-1, 1):
    ox, oy = -math.sin(ang) * 10 * s, math.cos(ang) * 10 * s
    box('ScoreboardLeg', (1.0, 1.0, 24), (bx + ox, by + oy, 12), M['steel'])

# 얼굴(UV) 방향 맞추기: 전광판 앞면 UV를 박스 앞면에 맞게 다시 펼침
me = face.data
uvl = me.uv_layers.active or me.uv_layers.new()
for poly in me.polygons:
    for li in poly.loop_indices:
        co = me.vertices[me.loops[li].vertex_index].co
        uvl.data[li].uv = (co.x / 28.5 + 0.5, co.z / 10.5 + 0.5)

# ── 8. 조명탑 ─────────────────────────────────────────
for i, (t, extra) in enumerate([(-28, 30), (8, 32), (30, 34), (60, 34), (82, 32), (118, 30)]):
    if t < 0 or t > 90:
        # 파울 쪽: 둘레 점 중 각도가 가까운 곳
        best = min(per, key=lambda p: abs(((math.degrees(math.atan2(p[1], p[0])) - t + 180) % 360) - 180))
        d = math.hypot(*best) + extra
    else:
        d = float(F.wall_radius(t)) + extra
    x, y = d * math.cos(math.radians(t)), d * math.sin(math.radians(t))
    cylinder('LightPole', 0.6, 48, (x, y, 0), M['steel'], seg=10)
    lamp = box('LightBank', (10, 1.0, 5), (x, y, 50), M['lamp'], rot_z=math.radians(t) + math.pi / 2)
    lamp.rotation_euler[0] = 0

# ── 9. 더그아웃 ───────────────────────────────────────
for name, (x, y, rz) in {'Dugout_1B': (16, -17.2, 0), 'Dugout_3B': (-17.2, 16, math.pi / 2)}.items():
    box(name + '_Roof', (16, 3.2, 0.25), (x, y, 1.6), M['roof'], rot_z=rz)
    box(name + '_Inside', (15.6, 2.6, 1.5), (x + (0 if rz else 0), y - (0.2 if not rz else 0), 0.6), M['dark'], rot_z=rz)

# ── 간단한 조명(Blender 미리보기용, 내보내지 않음) ─────
if not bpy.data.objects.get('PreviewSun'):
    sun = bpy.data.lights.new('PreviewSun', 'SUN')
    sun.energy = 3.5
    so = bpy.data.objects.new('PreviewSun', sun)
    bpy.context.scene.collection.objects.link(so)
    so.rotation_euler = (math.radians(50), 0, math.radians(200))
world = bpy.context.scene.world or bpy.data.worlds.new('World')
bpy.context.scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes.get('Background')
if bg:
    bg.inputs[0].default_value = (0.45, 0.62, 0.85, 1)
    bg.inputs[1].default_value = 0.8

print('field objects:', len(COL.objects))

# ── 내보내기 ─────────────────────────────────────────
def export_field():
    bpy.ops.object.select_all(action='DESELECT')
    for o in COL.objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = COL.objects[0]
    path = os.path.join(OUT, 'field.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True,
                              export_image_format='JPEG', export_jpeg_quality=85, export_lights=False, export_cameras=False)
    print('exported', path, os.path.getsize(path) // 1024, 'KB')

export_field()
