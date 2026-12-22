"""Blender(bpy) 도우미: 장면 비우기, 메시 만들기, 재질, 빠른 확인용 렌더."""
import bpy, math
import numpy as np
from mathutils import Matrix, Vector


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def mesh_obj(name, v, faces, uv=None, fuv=None, smooth=True, collection=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(map(float, p)) for p in v], [], [tuple(f) for f in faces])
    if uv is not None and fuv is not None:
        lay = me.uv_layers.new(name='UVMap')
        co = np.zeros(len(me.loops) * 2, np.float32)
        k = 0
        for f in fuv:
            for i in f:
                co[k:k + 2] = uv[i]
                k += 2
        lay.data.foreach_set('uv', co)
    me.update()
    if smooth:
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    ob = bpy.data.objects.new(name, me)
    (collection or bpy.context.scene.collection).objects.link(ob)
    return ob


def verts(ob):
    a = np.empty(len(ob.data.vertices) * 3, np.float64)
    ob.data.vertices.foreach_get('co', a)
    return a.reshape(-1, 3)


def set_verts(ob, v):
    ob.data.vertices.foreach_set('co', np.asarray(v, np.float32).ravel())
    ob.data.update()


def normals(ob):
    a = np.empty(len(ob.data.vertices) * 3, np.float64)
    ob.data.vertices.foreach_get('normal', a)
    return a.reshape(-1, 3)


def sub_mesh(v, faces, fuv, keep):
    """keep 면만 남기고 점 번호를 다시 매김 → (v, faces, fuv, 원래 점 번호)"""
    used = sorted({i for k in keep for i in faces[k]})
    m = {o: n for n, o in enumerate(used)}
    return v[used], [[m[i] for i in faces[k]] for k in keep], [fuv[k] for k in keep], np.array(used)


def material(name, color=(0.8, 0.8, 0.8), rough=0.6, metal=0.0, image=None, normal=None, spec=0.5):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if 'Specular IOR Level' in b.inputs:
        b.inputs['Specular IOR Level'].default_value = spec
    nt = m.node_tree
    if image is not None:
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = image
        nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
    if normal is not None:
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = normal
        t.image.colorspace_settings.name = 'Non-Color'
        n = nt.nodes.new('ShaderNodeNormalMap')
        nt.links.new(t.outputs['Color'], n.inputs['Color'])
        nt.links.new(n.outputs['Normal'], b.inputs['Normal'])
    return m


def light_rig(strength=1.0):
    sc = bpy.context.scene
    w = bpy.data.worlds.new('W')
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.65, 0.8, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = 0.55 * strength
    for rot, e, c in [((0.7, 0.15, 0.6), 3.2, (1, 0.95, 0.88)), ((1.1, 0, -2.2), 0.9, (0.75, 0.85, 1))]:
        l = bpy.data.lights.new('L', 'SUN')
        l.energy = e * strength
        l.color = c
        l.angle = 0.05
        o = bpy.data.objects.new('L', l)
        o.rotation_euler = rot
        sc.collection.objects.link(o)


def shot(path, target, dist, az=0, el=8, lens=70, res=(700, 900), samples=24, engine='CYCLES'):
    """az 0 = 앞(-Y)에서 봄. 각도(도)."""
    sc = bpy.context.scene
    cam = bpy.data.objects.get('ShotCam')
    if cam is None:
        cam = bpy.data.objects.new('ShotCam', bpy.data.cameras.new('ShotCam'))
        sc.collection.objects.link(cam)
    a, e = math.radians(az), math.radians(el)
    t = Vector(target)
    p = t + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * dist
    cam.location = p
    cam.rotation_euler = (t - p).to_track_quat('-Z', 'Y').to_euler()
    cam.data.lens = lens
    cam.data.clip_start = 0.01
    sc.camera = cam
    sc.render.engine = engine
    if engine == 'CYCLES':
        sc.cycles.samples = samples
        sc.cycles.use_denoising = True
        sc.cycles.device = 'CPU'
        sc.cycles.max_bounces = 4
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.view_settings.view_transform = 'AgX'
    sc.render.image_settings.file_format = 'JPEG'
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
