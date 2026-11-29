# 점검용 사진: 타자 차림·타격 준비 자세로 4방향 + 스윙 한 장면을 out/check_*.png로 찍는다(EEVEE)
import bpy, math, os
from mathutils import Vector
HERE = os.path.dirname(globals().get('__file__', r'C:\Users\PC\Documents\baseball-rules-3d\scripts_v2\x.py'))
OUT = os.path.join(os.path.dirname(HERE), 'out')
sc = bpy.context.scene
keep = set(bpy.data.collections['Player'].objects)
for o in sc.objects:
    if o not in keep and o.type in {'MESH', 'CURVE', 'FONT', 'LIGHT'}:
        o.hide_render = True
bpy.app.driver_namespace['bb_variant']('batter')
for nm in ('Body', 'Uniform', 'UniformNumber', 'UniformTrim'):
    o = bpy.data.objects.get(nm)
    if o: o.hide_render = False
try:
    sc.render.engine = 'BLENDER_EEVEE'
except TypeError:
    sc.render.engine = 'BLENDER_EEVEE_NEXT'
sc.render.resolution_x, sc.render.resolution_y = 600, 760
sc.render.film_transparent = False
w = sc.world or bpy.data.worlds.new('W'); sc.world = w; w.use_nodes = True
bg = w.node_tree.nodes.get('Background'); bg.inputs[0].default_value = (0.55, 0.62, 0.7, 1); bg.inputs[1].default_value = 0.8
sun = bpy.data.objects.get('CheckSun')
if not sun:
    sun = bpy.data.objects.new('CheckSun', bpy.data.lights.new('CheckSun', 'SUN')); sc.collection.objects.link(sun)
sun.data.energy = 3.5; sun.rotation_euler = (math.radians(50), 0, math.radians(35))
cam = bpy.data.objects.get('CheckCam')
if not cam:
    cam = bpy.data.objects.new('CheckCam', bpy.data.cameras.new('CheckCam')); sc.collection.objects.link(cam)
sc.camera = cam; cam.data.lens = 50
def shoot(tag, pos, look=(0, 0, 1.05)):
    cam.location = pos
    d = Vector(look) - Vector(pos)
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = os.path.join(OUT, f'check_{tag}.png')
    bpy.ops.render.render(write_still=True)
play = bpy.app.driver_namespace['bb_play']
play('BatStance')
for tag, ang in (('front', 0), ('left', 90), ('back', 180), ('q34', 225)):
    a = math.radians(ang)
    shoot(tag, (3.6 * math.sin(a), -3.6 * math.cos(a), 1.25))
act = bpy.data.actions['P_Swing']; f0, f1 = act.frame_range
play('Swing', int(f0 + (f1 - f0) * 0.55))
shoot('swing', (2.6, -2.6, 1.3))
print('renders done')
