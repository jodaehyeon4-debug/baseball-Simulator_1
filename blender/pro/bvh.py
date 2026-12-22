"""CMU 모션 캡처(BVH) 읽기와 우리 뼈대로 옮기기.

좌표: 읽은 뒤 Blender 기준(Z 위, 앞 −Y, 왼쪽 +X)으로 바꾼다. 길이는 다리 길이로 맞춘다.
"""
import numpy as np
from scipy.spatial.transform import Rotation as Rot
import mocap as mc
from rig import unit

# BVH(Y 위, 앞 +Z, 왼 +X) → 캐릭터(Z 위, 앞 −Y, 왼 +X)
AX = np.array([[1.0, 0, 0], [0, 0, -1.0], [0, 1.0, 0]])


def load(path, step=1):
    L = open(path).read().split('\n')
    names, par, off, st, ch = [], [], [], [], []
    i = 0
    while 'MOTION' not in L[i]:
        w = L[i].split()
        if w and w[0] in ('ROOT', 'JOINT', 'End'):
            names.append(w[1] if w[0] != 'End' else names[st[-1]] + '_end')
            par.append(st[-1] if st else -1)
            off.append(None)
            ch.append(0)
            cur = len(names) - 1
        elif w and w[0] == '{':
            st.append(cur)
        elif w and w[0] == '}':
            st.pop()
        elif w and w[0] == 'OFFSET':
            off[st[-1]] = [float(v) for v in w[1:4]]
        elif w and w[0] == 'CHANNELS':
            ch[st[-1]] = int(w[1])
        i += 1
    n = int(L[i + 1].split()[-1])
    fs = 1 / float(L[i + 2].split()[-1])
    D = np.array([[float(v) for v in l.split()] for l in L[i + 3: i + 3 + n] if l.strip()])[::step]
    off = np.array(off)
    n = len(D)
    R, P = {}, {}
    c = 0
    for k, nm in enumerate(names):
        p = par[k]
        if ch[k] == 6:
            pos = D[:, c:c + 3]
            e = D[:, c + 3:c + 6]
            c += 6
        elif ch[k] == 3:
            e = D[:, c:c + 3]
            c += 3
        else:
            e = np.zeros((n, 3))
        r = Rot.from_euler('ZYX', e, degrees=True).as_matrix()
        if p < 0:
            R[nm], P[nm] = r, pos + off[k]
        else:
            q = names[p]
            R[nm] = R[q] @ r
            P[nm] = P[q] + np.einsum('nij,j->ni', R[q], off[k])
    return dict(names=names, off=dict(zip(names, off)), R={k: AX @ v @ AX.T for k, v in R.items()}, P={k: v @ AX.T for k, v in P.items()}, fs=fs / step, n=n)


def retarget(sk, B, fc=12.0, spine=(0.30, 0.62), sole=0.004):
    """→ mocap.Pose, info. 몸통은 회전을 그대로, 팔다리는 관절 위치를 두 뼈 IK로"""
    fs, n = B['fs'], B['n']
    lp = lambda x: mc.lowpass(x, fc, fs)
    J = {k: lp(v) for k, v in B['P'].items()}

    def rl(R):                                        # 회전도 매끈하게(6차원 표현을 걸러 다시 직교화)
        a = lp(R[:, :, 0].copy())
        b = lp(R[:, :, 1].copy())
        a = unit(a)
        b = unit(b - (a * b).sum(-1, keepdims=True) * a)
        return np.stack([a, b, np.cross(a, b)], -1)
    D = {k: rl(B['R'][k]) for k in ('Hips', 'Spine1', 'Head', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot', 'LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand', 'LeftArm', 'RightArm', 'LeftToeBase', 'RightToeBase', 'LeftShoulder', 'RightShoulder')}
    P = mc.Pose(sk, n)
    dP, dC, dH = D['Hips'], D['Spine1'], D['Head']
    P.W['pelvis'] = dP @ sk.r('pelvis')
    P.W['chest'] = dC @ sk.r('chest')
    P.W['head'] = dH @ sk.r('head')
    Q = mc.T(dP) @ dC
    P.W['spine1'] = dP @ mc.frac(Q, spine[0]) @ sk.r('spine1')
    P.W['spine2'] = dP @ mc.frac(Q, spine[1]) @ sk.r('spine2')
    P.W['neck'] = dC @ mc.frac(mc.T(dC) @ dH, 0.45) @ sk.r('neck')
    o = B['off']
    ln = lambda *k: sum(np.linalg.norm(o[a]) for a in k)
    legc = np.linalg.norm(sk.h('thigh_l') - sk.h('shin_l')) + np.linalg.norm(sk.h('shin_l') - sk.h('foot_l'))
    s = legc / np.mean([ln('LeftLeg', 'LeftFoot'), ln('RightLeg', 'RightFoot')])
    hips = (J['LeftUpLeg'] + J['RightUpLeg']) / 2
    # 발목 높이의 낮은 쪽 = 땅을 디딘 높이
    az = np.concatenate([J['LeftFoot'][:, 2], J['RightFoot'][:, 2]]) * s
    foot0 = sk.h('foot_l')[2] + sole
    dz = foot0 - np.percentile(az, 6)
    P.pel = hips * s + [0, 0, dz]
    info = {'scale': s, 'fs': fs, 'J': J}
    c20, s20 = np.cos(np.radians(20)), np.sin(np.radians(20))
    for K, c, sg in (('Left', 'l', 1), ('Right', 'r', -1)):
        hip = P.head(f'thigh_{c}')
        l1 = np.linalg.norm(sk.h(f'shin_{c}') - sk.h(f'thigh_{c}'))
        l2 = np.linalg.norm(sk.h(f'foot_{c}') - sk.h(f'shin_{c}'))
        xref = np.einsum('nij,j->ni', D[K + 'Leg'], AX @ np.array([c20, sg * s20, 0]))
        tgt = J[K + 'Foot'] * s + [0, 0, dz]
        kn = J[K + 'Leg'] * s + [0, 0, dz]
        j, end, y1, y2, x = mc.ik2(hip, tgt, l1, l2, kn, xref)
        full = mc.fr_xy(x, y1)
        rest = sk.r(f'thigh_{c}')
        nt = mc.minrot(np.einsum('nij,j->ni', dP, rest[:, 1]), y1) @ dP @ rest
        ph = np.unwrap(mc.twist_y(mc.T(nt) @ full))
        P.W[f'thigh_{c}'] = nt @ mc.roty(ph * 0.4)
        P.W[f'thigh_tw_{c}'] = full
        P.W[f'shin_{c}'] = mc.fr_xy(x, y2)
        # 발: 0자세의 발 방향(앞 +Z, 조금 아래) → 우리 발
        tv = AX @ unit(o[K + 'ToeBase'])
        fwd = np.array([tv[0], tv[1], 0.0])
        Ns = mc.fr_xy(np.array([1.0, 0, 0]), fwd)
        cy = sk.r(f'foot_{c}')[:, 1].copy()
        cy[2] = 0
        Nc = mc.fr_xy(np.array([1.0, 0, 0]), cy)
        P.W[f'foot_{c}'] = D[K + 'Foot'] @ (Ns @ Nc.T) @ sk.r(f'foot_{c}')
        # 앞꿈치: 땅에 가까울 때 뒤꿈치가 들린 만큼 꺾음
        f = np.einsum('nij,j->ni', D[K + 'Foot'], unit(fwd))
        pitch = np.arcsin(np.clip(-f[:, 2], -1, 1))
        bz = P.head(f'ball_{c}')[:, 2]
        g = np.percentile(bz, 5)
        near = 1 - mc.smooth01(bz - g, 0.03, 0.12)
        P.W[f'ball_{c}'] = P.W[f'foot_{c}'] @ mc.rotx(-np.clip(pitch, 0, np.radians(55)) * near) @ (sk.r(f'foot_{c}').T @ sk.r(f'ball_{c}'))
        # 어깨뼈
        v0 = AX @ unit(o[K + 'Arm'])
        v = np.einsum('nij,nj->ni', mc.T(dC), unit(J[K + 'Arm'] - J[K + 'Shoulder']))
        P.W[f'clav_{c}'] = dC @ mc.frac(mc.minrot(np.broadcast_to(v0, v.shape), v), 0.9) @ sk.r(f'clav_{c}')
        sh = P.head(f'uparm_{c}')
        L1 = np.linalg.norm(sk.h(f'fore_{c}') - sk.h(f'uparm_{c}'))
        L2 = np.linalg.norm(sk.h(f'hand_{c}') - sk.h(f'fore_{c}'))
        arm_s = (L1 + L2) / ln(K + 'ForeArm', K + 'Hand')
        # 팔꿈치 축: 캡처의 아래팔 X축(몸 앞에서 굽힘). 0자세 팔은 옆으로 뻗고 손바닥은 아래
        xref = np.einsum('nij,j->ni', D[K + 'ForeArm'], AX @ np.array([0, -1.0 * sg * -1, 0]))
        info[f'arm_{c}'] = dict(sh=sh, l1=L1, l2=L2, xref=unit(xref), pole=sh + (J[K + 'ForeArm'] - J[K + 'Arm']) * arm_s, arm_s=arm_s)
        # 손: 손가락 방향 = ±X, 엄지 쪽 = +Z(앞)
        fy = np.einsum('nij,j->ni', D[K + 'Hand'], AX @ np.array([sg * 1.0, 0, 0]))
        fx = np.einsum('nij,j->ni', D[K + 'Hand'], AX @ np.array([0, 0, -1.0 * sg]))
        info[f'hand_{c}'] = mc.fr_xy(fx, fy)
        info[f'wrist_{c}'] = sh + (J[K + 'Hand'] - J[K + 'Arm']) * arm_s
        mc.arm(P, c, info[f'wrist_{c}'], info[f'hand_{c}'], info)
    return P, info
