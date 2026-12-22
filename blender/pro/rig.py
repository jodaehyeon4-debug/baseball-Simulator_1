"""우리 게임 뼈대: MakeHuman 'default' 뼈대(CC0)의 관절 위치와 가중치를 60개 뼈로 정리.

축 약속(모든 뼈): Y = 뼈 방향, X = 굽힘 축(+X 회전 = 굽힘), Z = X×Y.
  - 척추·목·머리: Y 위, X 왼쪽(+X), Z 앞
  - 팔: 팔꿈치를 굽히면 Y가 Z 쪽으로 / 다리: 무릎을 굽히면 Y가 Z(뒤) 쪽으로 / 손·손가락: Z = 손바닥 쪽 / 발: Z = 발바닥 쪽
좌우 뼈는 서로 거울상이라 로컬 회전 (x,y,z,w) → (x,-y,-z,w)로 동작을 뒤집을 수 있다.
"""
import numpy as np

SIDES = (('L', 'l', 1), ('R', 'r', -1))
FING = {'thumb': '1', 'index': '2', 'middle': '3', 'ring': '4', 'pinky': '5'}


def unit(v):
    v = np.asarray(v, float)
    n = np.linalg.norm(v, axis=-1, keepdims=True)
    return v / np.where(n < 1e-12, 1, n)


def frame(y, z):
    """Y축과 대략의 Z축 → 직교 좌표축(열 = X,Y,Z)"""
    y = unit(y)
    z = z - (z * y).sum(-1, keepdims=True) * y
    z = unit(z)
    x = np.cross(y, z)
    return np.stack([x, y, z], -1)


def build(body):
    """body(mh.Body) → bones: [{name,parent,head,tail,R}], weights: (점 수, 뼈 수)"""
    R = body.rig('default')
    W = body.weights('default')
    h = {k: b['head'] for k, b in R.items()}
    t = {k: b['tail'] for k, b in R.items()}
    fwd = np.array([0, -1.0, 0]); up = np.array([0, 0, 1.0]); back = -fwd
    B = []

    def add(name, parent, head, tail, z):
        B.append({'name': name, 'parent': parent, 'head': np.array(head), 'tail': np.array(tail), 'R': frame(np.array(tail) - np.array(head), np.array(z, float))})

    hipc = (h['upperleg01.L'] + h['upperleg01.R']) / 2
    mid = lambda p: np.array([0, p[1], p[2]])
    pel = np.array([0, hipc[1], hipc[2]])
    add('pelvis', None, pel, pel + [0, 0, 0.1], fwd)
    add('spine1', 'pelvis', mid(h['spine05']) + [0, 0, 0.03], mid(h['spine03']), fwd)
    add('spine2', 'spine1', mid(h['spine03']), mid(h['spine01']), fwd)
    add('chest', 'spine2', mid(h['spine01']), mid(h['neck01']), fwd)
    add('neck', 'chest', mid(h['neck01']), mid(h['neck03']), fwd)
    add('head', 'neck', mid(h['neck03']), mid(t['head']), fwd)
    for S, s, sg in SIDES:
        e = h[f'eye.{S}']
        add(f'eye_{s}', 'head', e, e + [0, -0.03, 0], up)
    for S, s, sg in SIDES:
        sh, el, wr = h[f'upperarm01.{S}'], h[f'lowerarm01.{S}'], h[f'wrist.{S}']
        add(f'clav_{s}', 'chest', h[f'clavicle.{S}'], sh, fwd)
        fdir = wr - el
        udir = el - sh
        add(f'uparm_{s}', f'clav_{s}', sh, h[f'upperarm02.{S}'], fdir)
        B[-1]['R'] = frame(udir, fdir)
        add(f'uparm_tw_{s}', f'uparm_{s}', sh + udir * 0.45, el, fdir)
        B[-1]['R'] = frame(udir, fdir)
        # 팔뚝: 굽힘 평면 안에서 위팔과 수직인 쪽이 Z
        zf = -unit(udir)
        add(f'fore_{s}', f'uparm_tw_{s}', el, h[f'lowerarm02.{S}'], zf)
        B[-1]['R'] = frame(fdir, zf)
        add(f'fore_tw_{s}', f'fore_{s}', el + fdir * 0.5, wr, zf)
        B[-1]['R'] = frame(fdir, zf)
        m = {f: h[f'finger{n}-1.{S}'] for f, n in FING.items()}
        rad = unit(m['index'] - m['pinky'])            # 엄지 쪽
        hy = m['middle'] - wr
        palm = np.cross(unit(hy), rad) * sg            # 손바닥 쪽 법선
        add(f'hand_{s}', f'fore_tw_{s}', wr, m['middle'], palm)
        for f, n in FING.items():
            ps = [h[f'finger{n}-1.{S}'], h[f'finger{n}-2.{S}'], h[f'finger{n}-3.{S}'], t[f'finger{n}-3.{S}']]
            if f == 'thumb':
                # 엄지는 손바닥을 가로질러 새끼 쪽으로 굽음
                z = unit(palm * 0.55 - rad * 0.85)
                pr = [z] * 3
            else:
                pr = [palm] * 3
            for i in range(3):
                add(f'{f}{i + 1}_{s}', f'hand_{s}' if i == 0 else f'{f}{i}_{s}', ps[i], ps[i + 1], pr[i])
    for S, s, sg in SIDES:
        hp, kn, an = h[f'upperleg01.{S}'], h[f'lowerleg01.{S}'], h[f'foot.{S}']
        ballp = (h[f'toe1-1.{S}'] + h[f'toe2-1.{S}'] + h[f'toe3-1.{S}'] + h[f'toe4-1.{S}']) / 4
        tip = (t[f'toe1-2.{S}'] + t[f'toe2-3.{S}'] + t[f'toe3-3.{S}']) / 3
        add(f'thigh_{s}', 'pelvis', hp, h[f'upperleg02.{S}'], back)
        B[-1]['R'] = frame(kn - hp, back)
        add(f'thigh_tw_{s}', f'thigh_{s}', hp + (kn - hp) * 0.4, kn, back)
        B[-1]['R'] = frame(kn - hp, back)
        add(f'shin_{s}', f'thigh_tw_{s}', kn, an, back)
        add(f'foot_{s}', f'shin_{s}', an, ballp, -up)
        add(f'ball_{s}', f'foot_{s}', ballp, tip, -up)

    names = [b['name'] for b in B]
    ix = {n: i for i, n in enumerate(names)}
    M = {}
    M.update({'root': 'pelvis', 'pelvis.L': 'pelvis', 'pelvis.R': 'pelvis', 'spine05': 'spine1', 'spine04': 'spine1', 'spine03': 'spine2', 'spine02': 'spine2',
              'spine01': 'chest', 'breast.L': 'chest', 'breast.R': 'chest', 'neck01': 'neck', 'neck02': 'neck', 'neck03': 'head', 'head': 'head'})
    for S, s, _ in SIDES:
        M.update({f'clavicle.{S}': f'clav_{s}', f'shoulder01.{S}': f'clav_{s}', f'upperarm01.{S}': f'uparm_{s}', f'upperarm02.{S}': f'uparm_tw_{s}',
                  f'lowerarm01.{S}': f'fore_{s}', f'lowerarm02.{S}': f'fore_tw_{s}', f'wrist.{S}': f'hand_{s}', f'eye.{S}': f'eye_{s}',
                  f'upperleg01.{S}': f'thigh_{s}', f'upperleg02.{S}': f'thigh_tw_{s}', f'lowerleg01.{S}': f'shin_{s}', f'lowerleg02.{S}': f'shin_{s}', f'foot.{S}': f'foot_{s}'})
        for i in range(1, 5):
            M[f'metacarpal{i}.{S}'] = f'hand_{s}'
        for f, n in FING.items():
            for i in (1, 2, 3):
                M[f'finger{n}-{i}.{S}'] = f'{f}{i}_{s}'
        for i in range(1, 6):
            for j in (1, 2, 3):
                M[f'toe{i}-{j}.{S}'] = f'ball_{s}'
    out = np.zeros((len(body.v), len(B)))
    for k, w in W.items():
        out[:, ix[M.get(k, 'head')]] += w
    # 눈꺼풀 뼈(orbicularis)는 머리로 합쳤고, 눈동자만 따로 움직임
    s = out.sum(1, keepdims=True)
    out = np.where(s > 0, out / np.where(s > 0, s, 1), 0)
    return B, out


def make_armature(bones, name='Rig'):
    import bpy
    from mathutils import Matrix, Vector
    arm = bpy.data.armatures.new(name)
    ob = bpy.data.objects.new(name, arm)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode='EDIT')
    for b in bones:
        eb = arm.edit_bones.new(b['name'])
        eb.head = Vector(b['head'])
        L = max(0.01, float(np.linalg.norm(b['tail'] - b['head'])))
        y = b['R'][:, 1]
        eb.tail = Vector(b['head'] + y * L)
        eb.align_roll(Vector(b['R'][:, 2]))
        if b['parent']:
            eb.parent = arm.edit_bones[b['parent']]
            eb.use_connect = False
    bpy.ops.object.mode_set(mode='OBJECT')
    return ob


def bind(ob, arm, W, names):
    """W: (점 수, 뼈 수) 가중치를 점 그룹으로 넣고 뼈대에 붙임"""
    for j, n in enumerate(names):
        idx = np.nonzero(W[:, j] > 1e-4)[0]
        if len(idx) == 0:
            continue
        g = ob.vertex_groups.new(name=n)
        for i in idx:
            g.add([int(i)], float(W[i, j]), 'REPLACE')
    ob.parent = arm
    m = ob.modifiers.new('Armature', 'ARMATURE')
    m.object = arm


def limit(W, k=4):
    """점마다 큰 가중치 k개만"""
    W = W.copy()
    th = np.sort(W, 1)[:, -k][:, None]
    W[W < th] = 0
    return W / W.sum(1, keepdims=True)
