"""MakeHuman(CC0) 기본 몸을 불러와 체형·얼굴 목표(target)를 섞고, 좌표를 미터·Z위·-Y앞으로 바꿔 돌려준다.

MPFB2 저장소의 src/mpfb/data 폴더를 환경변수 MPFB_DATA로 알려 준다(자료는 CC0, 저장소에 넣지 않음).
"""
import gzip, json, os
import numpy as np

DATA = os.environ.get('MPFB_DATA', '/home/user/makehumancommunity/mpfb2/src/mpfb/data')
_cache = {}


def _load_obj():
    if 'obj' in _cache:
        return _cache['obj']
    v, vt, faces, fuv, fgrp = [], [], [], [], []
    g = None
    with open(f'{DATA}/3dobjs/base.obj') as fh:
        for ln in fh:
            if ln.startswith('v '):
                v.append([float(x) for x in ln.split()[1:4]])
            elif ln.startswith('vt '):
                vt.append([float(x) for x in ln.split()[1:3]])
            elif ln.startswith('g '):
                g = ln.split()[1]
            elif ln.startswith('f '):
                a = [p.split('/') for p in ln.split()[1:]]
                faces.append([int(p[0]) - 1 for p in a])
                fuv.append([int(p[1]) - 1 for p in a])
                fgrp.append(g)
    _cache['obj'] = (np.array(v), np.array(vt), faces, fuv, fgrp)
    return _cache['obj']


def target(name):
    """name: targets/ 아래 경로(.target.gz 빼고)"""
    key = 't:' + name
    if key not in _cache:
        d = np.zeros((19158, 3))
        with gzip.open(f'{DATA}/targets/{name}.target.gz', 'rt') as fh:
            for ln in fh:
                if ln.startswith('#') or not ln.strip():
                    continue
                p = ln.split()
                d[int(p[0])] = [float(x) for x in p[1:4]]
        _cache[key] = d
    return _cache[key]


def _lerp_levels(x, names):
    """0..1 값을 세 단계(최소·보통·최대) 가중치로"""
    if x < 0.5:
        return [(names[0], 1 - 2 * x), (names[1], 2 * x)]
    return [(names[1], 2 - 2 * x), (names[2], 2 * x - 1)]


def macro(race=(('asian', 1.0),), muscle=0.7, weight=0.55, height=0.6, proportions=0.6, age=0.0):
    """남자 청년(age 0) ~ 노년(age 1)의 큰 체형. 반환: [(target 이름, 가중치)]"""
    out = []
    ages = [('young', 1 - age), ('old', age)]
    for a, wa in ages:
        if wa <= 0:
            continue
        for r, wr in race:
            out.append((f'macrodetails/{r}-male-{a}', wr * wa))
        for m, wm in _lerp_levels(muscle, ['minmuscle', 'averagemuscle', 'maxmuscle']):
            for w, ww in _lerp_levels(weight, ['minweight', 'averageweight', 'maxweight']):
                if wm * ww <= 0:
                    continue
                out.append((f'macrodetails/universal-male-{a}-{m}-{w}', wa * wm * ww))
                hs = [('minheight', 1 - 2 * height)] if height < 0.5 else [('maxheight', 2 * height - 1)]
                for h, wh in hs:
                    if wh > 0:
                        out.append((f'macrodetails/height/male-{a}-{m}-{w}-{h}', wa * wm * ww * wh))
                ps = [('uncommonproportions', 1 - 2 * proportions)] if proportions < 0.5 else [('idealproportions', 2 * proportions - 1)]
                for p, wp in ps:
                    if wp > 0:
                        out.append((f'macrodetails/proportions/male-{a}-{m}-{w}-{p}', wa * wm * ww * wp))
    return out


def groups():
    if 'grp' not in _cache:
        g = json.load(open(f'{DATA}/mesh_metadata/basemesh_vertex_groups.json'))
        out = {}
        for k, rs in g.items():
            idx = []
            for a, b in rs:
                idx.extend(range(a, b + 1))
            out[k] = np.array(idx)
        _cache['grp'] = out
    return _cache['grp']


def to_blender(v):
    """MakeHuman(dm, Y위, +Z앞) → Blender(m, Z위, -Y앞)"""
    return np.stack([v[..., 0], -v[..., 2], v[..., 1]], -1) * 0.1


class Body:
    """점(전체 19158개)과 면, UV, 뼈 위치, 가중치를 담는다."""

    def __init__(self, targets, target_height=None):
        v0, self.uv, self.faces, self.fuv, self.fgrp = _load_obj()
        v = v0.copy()
        for name, w in targets:
            if abs(w) > 1e-6:
                v = v + target(name) * w
        self.v = to_blender(v)
        g = groups()
        self.floor = self.v[g['joint-ground']].mean(0)[2] if 'joint-ground' in g else self.v[:13380, 2].min()
        self.floor = min(self.floor, self.v[:13380, 2].min())
        self.v[:, 2] -= self.floor
        self.height = self.v[:13380, 2].max()
        self.scale = 1.0
        if target_height:
            self.scale = target_height / self.height
            self.v *= self.scale
            self.height = target_height
        self.applied = targets

    def joint(self, name):
        return self.v[groups()[name]].mean(0)

    def rig(self, which='game_engine'):
        r = json.load(open(f'{DATA}/rigs/standard/rig.{which}.json'))
        b = r.get('bones', r)
        out = {}
        for k, d in b.items():
            pts = []
            for end in ('head', 'tail'):
                e = d[end]
                s = e['strategy']
                if s == 'CUBE':
                    pts.append(self.joint(e['cube_name']))
                elif s == 'VERTEX':
                    pts.append(self.v[e['vertex_index']])
                elif s == 'MEAN':
                    pts.append(self.v[e['vertex_indices']].mean(0))
                elif s == 'XYZ':
                    ix = e['vertex_indices']
                    pts.append(np.array([self.v[ix[i]][i] for i in range(3)]))
                else:
                    raise ValueError(s)
            out[k] = {'head': pts[0], 'tail': pts[1], 'roll': d.get('roll', 0), 'parent': d.get('parent') or None}
        return out

    def weights(self, which='game_engine'):
        w = json.load(open(f'{DATA}/rigs/standard/weights.{which}.json'))['weights']
        out = {}
        for k, l in w.items():
            a = np.zeros(len(self.v))
            for i, x in l:
                a[i] = x
            out[k] = a
        return out

    def group_faces(self, name):
        return [i for i, g in enumerate(self.fgrp) if g == name]


def face_targets(seed_or_spec):
    """얼굴 세부 목표 목록을 그대로 넘김(편의용)"""
    return list(seed_or_spec)
