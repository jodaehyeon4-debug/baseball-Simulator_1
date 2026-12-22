"""모션 캡처 마커(OpenBiomechanics C3D) → 우리 뼈대 동작.

마커로 뼈마디의 해부학적 축을 구해 우리 뼈의 같은 축에 맞추고, 팔·다리는 관절 위치를 두 뼈 IK로 정확히 맞춘다.
좌표: 출력은 Blender 기준(m, Z위, 캐릭터 앞 = -Y).
"""
import numpy as np
from scipy.signal import butter, sosfiltfilt
from scipy.spatial.transform import Rotation as Rot, Slerp
from rig import unit, frame

I3 = np.eye(3)


def T(a):
    return np.swapaxes(a, -1, -2)


def lowpass(x, fc, fs):
    if fc >= fs / 2:
        return x
    sos = butter(2, fc, fs=fs, output='sos')
    pad = min(len(x) - 1, 60)
    return sosfiltfilt(sos, x, axis=0, padlen=pad)


def minrot(a, b):
    """단위벡터 a를 b로 옮기는 가장 작은 회전"""
    a, b = np.broadcast_arrays(unit(a), unit(b))
    v = np.cross(a, b)
    c = (a * b).sum(-1)
    s = np.linalg.norm(v, axis=-1)
    ang = np.arctan2(s, c)
    ax = np.where(s[..., None] > 1e-9, v / np.where(s[..., None] > 1e-9, s[..., None], 1), np.array([1.0, 0, 0]))
    return Rot.from_rotvec(ax * ang[..., None]).as_matrix()


def frac(R, k):
    """회전 R을 k만큼만"""
    return Rot.from_rotvec(Rot.from_matrix(R).as_rotvec() * k).as_matrix()


def roty(a):
    a = np.asarray(a)
    c, s, z, o = np.cos(a), np.sin(a), np.zeros_like(a), np.ones_like(a)
    return np.stack([np.stack([c, z, s], -1), np.stack([z, o, z], -1), np.stack([-s, z, c], -1)], -2)


def rotx(a):
    a = np.asarray(a)
    c, s, z, o = np.cos(a), np.sin(a), np.zeros_like(a), np.ones_like(a)
    return np.stack([np.stack([o, z, z], -1), np.stack([z, c, -s], -1), np.stack([z, s, c], -1)], -2)


def twist_y(R):
    """R에서 Y축 둘레 비틀림 각"""
    q = Rot.from_matrix(R).as_quat()                 # x y z w
    return 2 * np.arctan2(q[..., 1], q[..., 3])


def smooth01(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


class Skel:
    def __init__(self, bones):
        self.names = [b['name'] for b in bones]
        self.ix = {n: i for i, n in enumerate(self.names)}
        self.parent = [self.ix[b['parent']] if b['parent'] else -1 for b in bones]
        self.head = np.array([b['head'] for b in bones])
        self.tail = np.array([b['tail'] for b in bones])
        self.R = np.array([b['R'] for b in bones])
        self.bones = bones

    def h(self, n):
        return self.head[self.ix[n]]

    def r(self, n):
        return self.R[self.ix[n]]

    def rest_local(self):
        L = []
        for i, p in enumerate(self.parent):
            L.append(self.R[i] if p < 0 else self.R[p].T @ self.R[i])
        return np.array(L)


class Pose:
    """프레임 N개의 뼈 회전(월드)과 골반 위치를 채워 가는 그릇"""

    def __init__(self, sk, n):
        self.sk = sk
        self.n = n
        self.W = {}
        self.pel = np.zeros((n, 3))
        self.H = {}

    def head(self, name):
        """뼈 머리 위치(부모 회전이 정해져 있어야 함)"""
        if name in self.H:
            return self.H[name]
        sk = self.sk
        i = sk.ix[name]
        p = sk.parent[i]
        if p < 0:
            r = self.pel
        else:
            pn = sk.names[p]
            off = sk.R[p].T @ (sk.head[i] - sk.head[p])
            r = self.head(pn) + np.einsum('nij,j->ni', self.W[pn], off)
        self.H[name] = r
        return r

    def fill_rest(self):
        """안 정한 뼈는 부모를 따라감(쉬는 자세)"""
        for i, n in enumerate(self.sk.names):
            if n not in self.W:
                p = self.sk.parent[i]
                rel = self.sk.R[p].T @ self.sk.R[i]
                self.W[n] = self.W[self.sk.names[p]] @ rel

    def locals(self):
        """→ (N, 뼈, 4) 부모 기준 회전(x,y,z,w), 골반 위치(N,3)"""
        self.fill_rest()
        out = np.zeros((self.n, len(self.sk.names), 4))
        for i, nm in enumerate(self.sk.names):
            p = self.sk.parent[i]
            L = self.W[nm] if p < 0 else T(self.W[self.sk.names[p]]) @ self.W[nm]
            q = Rot.from_matrix(L).as_quat()
            for k in range(1, self.n):
                if (q[k] * q[k - 1]).sum() < 0:
                    q[k] = -q[k]
            out[:, i] = q
        return out, self.pel.copy()


def ik2(root, target, l1, l2, pole, xref, min_flex=0.02):
    """두 뼈 IK. pole: 원래 관절(무릎·팔꿈치) 위치, xref: 거의 펴졌을 때 쓸 굽힘 축(X).
    반환: 관절 위치, 위 뼈 (Y,X), 아래 뼈 (Y,X)"""
    d = target - root
    L = np.linalg.norm(d, axis=-1, keepdims=True)
    mx = (l1 + l2) * np.cos(min_flex)
    Lc = np.minimum(L, mx)
    u = d / np.maximum(L, 1e-9)
    a = (l1 * l1 - l2 * l2 + Lc * Lc) / (2 * Lc)
    h = np.sqrt(np.maximum(l1 * l1 - a * a, 0))
    pv = pole - root
    pv = pv - (pv * u).sum(-1, keepdims=True) * u
    pn = np.linalg.norm(pv, axis=-1, keepdims=True)
    # 펴진 팔다리: 굽힘 축에서 관절이 나갈 방향을 구함(축 X, 방향 u → 관절은 -Z쪽)
    zdir = np.cross(xref, u)
    zdir = -unit(zdir)
    w = smooth01(pn, 0.01, 0.06)
    p = unit(unit(pv) * w + zdir * (1 - w))
    j = root + u * a + p * h
    end = root + u * Lc
    y1 = unit(j - root)
    y2 = unit(end - j)
    x = np.cross(y1, y2)
    xn = np.linalg.norm(x, axis=-1, keepdims=True)
    k = smooth01(xn, 0.03, 0.25)
    xr = xref - (xref * y1).sum(-1, keepdims=True) * y1
    x1 = unit(unit(x) * k + unit(xr) * (1 - k))
    return j, end, y1, y2, x1


def fr_xy(x, y):
    """Y축과 대략의 X축 → 좌표축"""
    y = unit(y)
    x = unit(x - (x * y).sum(-1, keepdims=True) * y)
    return np.stack([x, y, np.cross(x, y)], -1)


# ── 마커 → 몸통·머리·골반의 표지 좌표축 ───────────────────
def trunk_frames(M):
    out = {}
    L, R, LP, RP = M['LASI'], M['RASI'], M['LPSI'], M['RPSI']
    x = L - R
    y = np.cross((L + R) / 2 - (LP + RP) / 2, x)          # 앞 × 왼 = 위
    out['pelvis'] = fr_xy(x, y)
    # 몸통: 위 = 위쪽 마커 − 아래쪽 마커, 앞 = 앞 마커 − 뒤 마커
    up = (M['C7'] + M['CLAV']) / 2 - (M['T10'] + M['STRN']) / 2
    fw = (M['CLAV'] + M['STRN']) / 2 - (M['C7'] + M['T10']) / 2
    out['chest'] = fr_xy(np.cross(up, fw), up)              # 위 × 앞 = 왼
    lf = M['LFHD'] + M['LBHD'] - M['RFHD'] - M['RBHD']
    fw = M['LFHD'] + M['RFHD'] - M['LBHD'] - M['RBHD']
    out['head'] = fr_xy(lf, np.cross(fw, lf))
    return out


def hip_centers(M):
    """Harrington(2007) 회귀식: 골반 마커 → 고관절 중심"""
    L, R, LP, RP = M['LASI'], M['RASI'], M['LPSI'], M['RPSI']
    o = (L + R) / 2
    PW = np.linalg.norm(L - R, axis=-1, keepdims=True)
    PD = np.linalg.norm(o - (LP + RP) / 2, axis=-1, keepdims=True)
    left = unit(L - R)
    fwd = o - (LP + RP) / 2
    fwd = unit(fwd - (fwd * left).sum(-1, keepdims=True) * left)
    up = np.cross(fwd, left)
    ax, ay, az = -0.24 * PD - 0.0099, -0.30 * PW - 0.0109, 0.33 * PW + 0.0073
    c = o + fwd * ax + up * ay
    return c + left * az, c - left * az


def neutral(M):
    """정적 자세(양팔 벌리고 선 자세)의 몸 방향 축 [왼쪽, 위... ] 대신 [왼, 앞, 위] 열"""
    x = (M['LASI'] - M['RASI']).mean(0)
    x[2] = 0
    x = unit(x)
    up = np.array([0, 0, 1.0])
    fwd = np.cross(up, x) * -1                           # 위×왼 = 뒤 → 부호 뒤집어 앞
    fwd = np.cross(x, up)                                 # 왼×위 = 앞
    return np.stack([x, fwd, up], -1)


NCHAR = np.stack([[1.0, 0, 0], [0, -1.0, 0], [0, 0, 1.0]], -1)   # 캐릭터의 [왼, 앞, 위]


def center(M, a, b):
    return (M[a] + M[b]) / 2


def solve(sk, M, S, fs, to_char, fc_body=14.0, fc_arm=30.0, sole=0.022, bat=None, pivot=None, spine=(0.30, 0.62), arm_keep=1.0):
    """M: 동작 마커 dict(N,3), S: 정적 마커 dict, to_char: (…,3)→(…,3) 좌표 바꾸기 함수.
    bat: 방망이 마커가 있으면 True. 반환 dict(pose, info)"""
    arm_mk = [p + q for p in 'LR' for q in ('ELB', 'MELB', 'WRA', 'WRB', 'FIN', 'UPA', 'FRM')]
    M = {k: lowpass(to_char(v), fc_arm if (k in arm_mk or k.startswith('Marker')) else fc_body, fs) for k, v in M.items()}
    S = {k: np.asarray(v)[None].mean(1) for k, v in S.items()}      # 정적 자세 평균(1프레임), 원래 좌표
    n = len(M['LASI'])
    P = Pose(sk, n)
    # ── 몸통 ──
    F, F0 = trunk_frames(M), trunk_frames(S)
    N0 = neutral(S)
    for seg in ('pelvis', 'chest', 'head'):
        D = F[seg] @ T(F0[seg])                                  # 정적 → 지금(월드)
        P.W[seg] = D @ N0 @ NCHAR.T @ sk.r(seg)
    dP = P.W['pelvis'] @ sk.r('pelvis').T
    dC = P.W['chest'] @ sk.r('chest').T
    dH = P.W['head'] @ sk.r('head').T
    Q = T(dP) @ dC
    P.W['spine1'] = dP @ frac(Q, spine[0]) @ sk.r('spine1')
    P.W['spine2'] = dP @ frac(Q, spine[1]) @ sk.r('spine2')
    P.W['neck'] = dC @ frac(T(dC) @ dH, 0.45) @ sk.r('neck')
    # ── 크기 비율 ──
    hl, hr = hip_centers(M)
    sl, sr = hip_centers(S)
    leg_s = np.mean([np.linalg.norm(h - center(S, k + 'KNE', k + 'MKNE')) + np.linalg.norm(center(S, k + 'KNE', k + 'MKNE') - center(S, k + 'ANK', k + 'MANK')) for h, k in ((sl, 'L'), (sr, 'R'))])
    leg_c = np.linalg.norm(sk.h('thigh_l') - sk.h('shin_l')) + np.linalg.norm(sk.h('shin_l') - sk.h('foot_l'))
    s = leg_c / leg_s
    ank_s = np.mean([center(S, k + 'ANK', k + 'MANK')[0, 2] for k in 'LR'])
    dz = (sk.h('foot_l')[2] + sole) - s * ank_s
    P.pel = (hl + hr) / 2 * s + [0, 0, dz]
    info = {'scale': s, 'dz': dz, 'M': M, 'S': S}
    # ── 다리 ──
    for k, c in (('L', 'l'), ('R', 'r')):
        hip = P.head(f'thigh_{c}')
        kn = center(M, k + 'KNE', k + 'MKNE')
        an = center(M, k + 'ANK', k + 'MANK')
        hs = hl if k == 'L' else hr
        l1 = np.linalg.norm(sk.h(f'shin_{c}') - sk.h(f'thigh_{c}'))
        l2 = np.linalg.norm(sk.h(f'foot_{c}') - sk.h(f'shin_{c}'))
        xref = (M['LKNE'] - M['LMKNE']) if k == 'L' else (M['RMKNE'] - M['RKNE'])
        tgt = an * s + [0, 0, dz]
        j, end, y1, y2, x = ik2(hip, tgt, l1, l2, hip + (kn - hs) * s, unit(xref))
        full = fr_xy(x, y1)
        rest = sk.r(f'thigh_{c}')
        nt = minrot(np.einsum('nij,j->ni', dP, rest[:, 1]), y1) @ dP @ rest
        ph = np.unwrap(twist_y(T(nt) @ full))
        P.W[f'thigh_{c}'] = nt @ roty(ph * 0.4)
        P.W[f'thigh_tw_{c}'] = full
        P.W[f'shin_{c}'] = fr_xy(x, y2)
        # 발
        def anat(Q):
            f = Q[k + 'TOE'] - Q[k + 'HEE']
            lat = Q['LANK'] - Q['LMANK'] if k == 'L' else Q['RMANK'] - Q['RANK']
            return fr_xy(lat, f)
        A, A0 = anat(M), anat(S)[0]
        fy = S[k + 'TOE'][0] - S[k + 'HEE'][0]
        fy[2] = 0
        Ns = frame(fy, np.array([0, 0, -1.0]))
        cy = sk.r(f'foot_{c}')[:, 1].copy()
        cy[2] = 0
        Nc = frame(cy, np.array([0, 0, -1.0]))
        P.W[f'foot_{c}'] = A @ (A0.T @ Ns) @ (Nc.T @ sk.r(f'foot_{c}'))
        flat = A @ (A0.T @ Ns)                                     # 발바닥 좌표축(Y=앞, Z=아래)
        pitch = np.arcsin(np.clip(-flat[:, 2, 1], -1, 1))          # +: 뒤꿈치 들림(발끝이 아래)
        P.H.pop(f'ball_{c}', None)
        bz = P.head(f'ball_{c}')[:, 2]
        g = bz[np.argsort(bz)[: max(3, n // 10)]].mean()
        near = 1 - smooth01(bz - g, 0.03, 0.12)
        bend = np.clip(pitch, 0, np.radians(58)) * near
        P.W[f'ball_{c}'] = P.W[f'foot_{c}'] @ rotx(-bend) @ (sk.r(f'foot_{c}').T @ sk.r(f'ball_{c}'))
        info[f'flat_{c}'] = flat
    # ── 어깨뼈(쇄골)·팔 ──
    upT = unit((M['C7'] + M['CLAV']) / 2 - (M['T10'] + M['STRN']) / 2)
    upS = unit((S['C7'] + S['CLAV']) / 2 - (S['T10'] + S['STRN']) / 2)
    wT = np.linalg.norm(S['LSHO'] - S['RSHO'], axis=-1)[0]
    for k, c in (('L', 'l'), ('R', 'r')):
        gh = M[k + 'SHO'] - upT * 0.17 * wT
        gh0 = S[k + 'SHO'] - upS * 0.17 * wT
        base = (M['C7'] + M['CLAV'] * 3) / 4
        base0 = (S['C7'] + S['CLAV'] * 3) / 4
        v = np.einsum('nji,nj->ni', dC, gh - base)                 # 가슴 회전을 되돌린 방향(캐릭터 기준)
        v0 = (NCHAR @ N0.T) @ (gh0 - base0)[0]
        # 정적 자세는 팔을 옆으로 든 상태라, 우리 몸(팔 45도)보다 어깨가 조금 올라가 있음 → 그만큼 뺌
        P.W[f'clav_{c}'] = dC @ frac(minrot(np.broadcast_to(v0, v.shape), v), 0.85) @ sk.r(f'clav_{c}')
        sh = P.head(f'uparm_{c}')
        el = center(M, k + 'ELB', k + 'MELB')
        wr = center(M, k + 'WRA', k + 'WRB')
        l1 = np.linalg.norm(sk.h(f'fore_{c}') - sk.h(f'uparm_{c}'))
        l2 = np.linalg.norm(sk.h(f'hand_{c}') - sk.h(f'fore_{c}'))
        el0, wr0 = center(S, k + 'ELB', k + 'MELB'), center(S, k + 'WRA', k + 'WRB')
        arm_s = (l1 + l2) / (np.linalg.norm(gh0 - el0) + np.linalg.norm(el0 - wr0))
        xref = (M['LMELB'] - M['LELB']) if k == 'L' else (M['RELB'] - M['RMELB'])
        info[f'arm_{c}'] = dict(sh=sh, l1=l1, l2=l2, xref=unit(xref), pole=sh + (el - gh) * arm_s, arm_s=arm_s, gh=gh, dC=dC)
        rad = (M[k + 'WRA'] - M[k + 'WRB'])
        hx = -rad if k == 'L' else rad                             # 손의 X축(왼손: 새끼 쪽, 오른손: 엄지 쪽)
        hand = fr_xy(hx, M[k + 'FIN'] - wr)
        # 손가락 마커가 손등에 있어 손이 손등 쪽으로 젖혀 보이는 만큼(약 12도) 되돌림
        hand = hand @ rotx(np.radians(12.0))
        info[f'hand_{c}'] = hand
        info[f'wrist_{c}'] = sh + (wr - gh) * arm_s * arm_keep
    if bat:
        K = M['Marker1']
        tip = (M['Marker2'] + M['Marker3']) / 2
        info['bat_y'] = unit(tip - K)
        info['bat_knob_src'] = K
        info['bat_len'] = float(np.linalg.norm(tip - K, axis=-1).mean())
    return P, info


def arm(P, c, wrist, hand, info, twist=(0.12, 0.62)):
    """손목 위치와 손 방향으로 팔 전체를 풂"""
    sk = P.sk
    a = info[f'arm_{c}']
    j, end, y1, y2, x = ik2(a['sh'], wrist, a['l1'], a['l2'], a['pole'], a['xref'])
    full = fr_xy(x, y1)
    rest = sk.r(f'uparm_{c}')
    dC = P.W[f'clav_{c}'] @ sk.r(f'clav_{c}').T
    nt = minrot(np.einsum('nij,j->ni', dC, rest[:, 1]), y1) @ dC @ rest
    ph = np.unwrap(twist_y(T(nt) @ full))
    ph -= 2 * np.pi * np.round(np.median(ph) / (2 * np.pi))
    P.W[f'uparm_{c}'] = nt @ roty(ph * 0.45)
    P.W[f'uparm_tw_{c}'] = full
    f0 = fr_xy(x, y2)
    q0 = sk.r(f'fore_{c}').T @ sk.r(f'hand_{c}')
    th = np.unwrap(twist_y(T(f0) @ hand @ q0.T))
    th -= 2 * np.pi * np.round(np.median(th) / (2 * np.pi))
    P.W[f'fore_{c}'] = f0 @ roty(th * twist[0])
    P.W[f'fore_tw_{c}'] = f0 @ roty(th * twist[1])
    P.W[f'hand_{c}'] = hand
    for k in list(P.H):
        if k.endswith('_' + c) and (k.startswith(('fore', 'uparm_tw', 'hand', 'thumb', 'index', 'middle', 'ring', 'pinky'))):
            P.H.pop(k)
    info[f'twist_{c}'] = th
    return end


def pitch_axes(v):          # 투구 실험실: +x 홈, +y 1루 쪽(투수 왼쪽), +z 위 → 캐릭터 앞(-Y) = 홈
    v = np.asarray(v)
    return np.stack([v[..., 1], -v[..., 0], v[..., 2]], -1)


def hit_axes(v):            # 타격 실험실: +x 마운드, +y 우타석, +z 위. 우타자는 홈플레이트를 봄(-y) → 그대로
    return np.asarray(v)
