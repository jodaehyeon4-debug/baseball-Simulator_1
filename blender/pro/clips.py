"""모션 캡처 → 동작 묶음(투구·타격·송구·달리기).

    python3 -I clips.py 뼈대.pkl 캡처폴더 CMU폴더 나갈파일.bin

뼈대.pkl: rig.build가 돌려준 뼈 목록. 캡처폴더: OpenBiomechanics의 hitting/c3d, pitching/c3d (CC BY-NC-SA 4.0).
"""
import glob
import os
import pickle
import sys
from concurrent.futures import ProcessPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.spatial.transform import Rotation as Rot
import animpack
import c3dio
import loco
import mocap as mc

SWINGS = {  # 이름: (파일, 맞는 프레임)
    'Swing_A': ('000080/000080_000282_71_188_R_011_1011', 631),
    'Swing_B': ('000088/000088_000204_77_207_R_015_1002', 364),
    'Swing_C': ('000189/000189_000291_75_201_R_013_1042', 517),
    'Swing_Low': ('000179/000179_000089_74_207_R_010_975', 587),
}
PITCHES = {
    'Pitch_A': '001621/001621_002935_78_200_003_FF_931',
    'Pitch_B': '000511/000511_001688_78_235_003_FF_931',
    'Pitch_C': '001706/001706_003228_73_207_004_FF_920',
    'Pitch_Side': '000874/000874_001562_73_211_003_FF_918',
    'Pitch_Over': '001003/001003_001729_79_233_002_FF_906',
}
LOCO = {
    'Walk': ('016/16_15', {}), 'Jog': ('009/09_06', {}), 'Run': ('016/16_46', {}),
    'ShufL': ('078/78_30', dict(move=(1, 0))), 'Drop': ('078/78_13', dict(move=(0, 1))),
}


def static(root, rel):
    d = os.path.join(root, os.path.dirname(rel))
    return c3dio.load(glob.glob(f"{d}/*_{os.path.basename(rel).split('_')[1]}_model.c3d")[0])[0]


def keys(name, q, p, fs, a, b, root, ev, tol=0.6, **meta):
    p = p - np.array([root[0], root[1], 0])
    a, b = max(0, a), min(len(p), b)
    t = np.arange(b - a) / fs
    q, p = q[a:b], p[a:b]
    ks = animpack.reduce_keys(t, q, p, tol, 0.003, 0.15)
    ev = {k: round((v - a) / fs, 4) for k, v in ev.items()}
    print(f'{name:10s} {b - a}프레임 → 열쇠 {len(ks)}, {t[-1]:.2f}초 {ev}')
    return name, dict(t=t[ks], q=q[ks], p=p[ks], ev=ev, **meta)


def swing(a):
    sk, root, name, rel, k = a
    M, fs = c3dio.load(f'{root}/{rel}.c3d')
    P, info = mc.solve(sk, M, static(root, rel), fs, mc.hit_axes, bat=True)
    # 방망이 쥐기: 손 좌표에서 손잡이가 지나는 방향과 자리
    y = info['bat_y']
    ga = np.radians(24)
    g = {'r': np.array([np.cos(ga), np.sin(ga), 0]), 'l': np.array([-np.cos(ga), np.sin(ga), 0])}
    pl = np.array([0, 0.082, 0.030])
    hd = {c: mc.minrot(np.einsum('nij,j->ni', info[f'hand_{c}'], g[c]), y) @ info[f'hand_{c}'] for c in 'lr'}
    shm = (info['arm_l']['gh'] + info['arm_r']['gh']) / 2
    shc = (info['arm_l']['sh'] + info['arm_r']['sh']) / 2
    knob = shc + (info['bat_knob_src'] - shm) * info['arm_l']['arm_s']
    at = {'l': 0.075, 'r': 0.170}
    wrist = lambda c: knob + y * at[c] - np.einsum('nij,j->ni', hd[c], pl)
    for _ in range(12):                                     # 두 손이 다 닿게 방망이를 조금 당김
        corr = 0
        for c in 'lr':
            d = wrist(c) - info[f'arm_{c}']['sh']
            L = np.linalg.norm(d, axis=-1, keepdims=True)
            corr = corr - d / L * np.maximum(L - (info[f'arm_{c}']['l1'] + info[f'arm_{c}']['l2']) * 0.985, 0) * 0.6
        knob = knob + corr
    for c in 'lr':
        mc.arm(P, c, wrist(c), hd[c], info)
    q, p = P.locals()
    a0, b0 = max(0, k - int(1.6 * fs)), min(P.n, k + int(0.52 * fs))
    fl = (P.head('foot_l')[a0] + P.head('foot_r')[a0]) / 2
    # 방망이 끝의 빠르기로 휘두르기 시작(launch)을 찾음
    tip = knob + y * 0.86
    v = np.linalg.norm(np.gradient(tip, axis=0), axis=1) * fs
    ln = k - int(np.argmax(v[k::-1] < 0.22 * v[k]))
    # 앞발이 땅에 닿는 때
    c = (knob + y * 0.70)[k + 1] - np.r_[fl[:2], 0]          # 맞는 자리(방망이 중심)
    return keys(name, q, p, fs, a0, b0, fl, {'contact': k + 1, 'launch': ln}, spot=[round(float(x), 3) for x in c])


def pitch_full(sk, root, rel):
    M, fs = c3dio.load(f'{root}/{rel}.c3d')
    P, info = mc.solve(sk, M, static(root, rel), fs, mc.pitch_axes)
    for c in 'lr':
        mc.arm(P, c, info[f'wrist_{c}'], info[f'hand_{c}'], info)
    f = info['M']['RFIN']
    v = np.gradient(f, axis=0) * fs
    rel_k = int((-v[:, 1]).argmax()) + 3
    pk = int(info['M']['LKNE'][:rel_k, 2].argmax())
    q, p = P.locals()
    return P, info, fs, q, p, rel_k, pk


def pitch(a):
    sk, root, name, rel = a
    P, info, fs, q, p, rk, pk = pitch_full(sk, root, rel)
    r0 = P.head('foot_r')[0].copy()
    r0[1] += 0.02
    return keys(name, q, p, fs, 0, P.n, r0, {'release': rk, 'knee': pk})


def restride(sk, q, p, k, x0, foot_drop=0.0):
    """던지는 방향(−Y)의 보폭을 k배로. 무릎 굽힘은 그대로 두고 골반을 그만큼 올림"""
    W, X = loco.fk(sk, q, p)
    I = sk.ix
    n = len(p)
    sc = lambda v: np.stack([v[:, 0], x0 + (v[:, 1] - x0) * k, v[:, 2]], 1)
    p2 = sc(p)
    hips = {c: X[:, I[f'thigh_{c}']] - p for c in 'lr'}
    ank = {c: X[:, I[f'foot_{c}']] for c in 'lr'}
    a2 = {c: sc(ank[c]) for c in 'lr'}
    L0 = sum(np.linalg.norm(p + hips[c] - ank[c], axis=1) for c in 'lr')
    lo, hi = np.full(n, -0.05), np.full(n, 0.35)
    for _ in range(22):
        mid = (lo + hi) / 2
        L = sum(np.linalg.norm(p2 + hips[c] + np.c_[np.zeros((n, 2)), mid] - a2[c], axis=1) for c in 'lr')
        hi = np.where(L > L0, mid, hi)
        lo = np.where(L > L0, lo, mid)
    p2[:, 2] += np.minimum(gaussian_filter1d(lo, 8), 0.985 - p2[:, 2])
    l1 = np.linalg.norm(sk.h('shin_l') - sk.h('thigh_l'))
    l2 = np.linalg.norm(sk.h('foot_l') - sk.h('shin_l'))
    for c in 'lr':
        h0, h2 = p + hips[c], p2 + hips[c]
        kn = X[:, I[f'shin_{c}']]
        j, end, y1, y2, x = mc.ik2(h2, a2[c], l1, l2, h2 + (kn - h0), W[:, I[f'thigh_tw_{c}'], :, 0])
        o1, o2 = mc.unit(kn - h0), mc.unit(ank[c] - kn)
        for b in (f'thigh_{c}', f'thigh_tw_{c}'):
            W[:, I[b]] = mc.minrot(o1, y1) @ W[:, I[b]]
        W[:, I[f'shin_{c}']] = mc.minrot(o2, y2) @ W[:, I[f'shin_{c}']]
    out = np.zeros_like(q)
    for i, par in enumerate(sk.parent):
        L = W[:, i] if par < 0 else np.swapaxes(W[:, par], -1, -2) @ W[:, i]
        r = Rot.from_matrix(L).as_quat()
        for f in range(1, n):
            if (r[f] * r[f - 1]).sum() < 0:
                r[f] = -r[f]
        out[:, i] = r
    return out, p2


def throw(a):
    sk, root, name, rel, k, pre, post = a
    P, info, fs, q, p, rk, pk = pitch_full(sk, root, rel)
    a0, b0 = max(0, rk - int(pre * fs)), min(P.n, rk + int(post * fs))
    r0 = P.head('foot_r')[a0].copy()
    q, p = restride(sk, q[a0:b0], p[a0:b0], k, r0[1])
    # 던진 뒤 몸이 옮겨 간 자리
    nm, c = keys(name, q, p, fs, 0, len(p), r0, {'release': rk - a0})
    c['move'] = [round(float(c['p'][-1][0]), 3), round(float(-c['p'][-1][1]), 3)]
    return nm, c


def cycles(a):
    sk, root, name, rel, kw = a
    c = loco.cycle(sk, f'{root}/{rel}.bvh', name=name, step=2, **kw)
    return name, c


def main(skp, cap, cmu, out):
    sk = mc.Skel(pickle.load(open(skp, 'rb')))
    H, B = f'{cap}/hitting/c3d', f'{cap}/pitching/c3d'
    jobs = [(swing, (sk, H, n, *v)) for n, v in SWINGS.items()] + [(pitch, (sk, B, n, v)) for n, v in PITCHES.items()]
    jobs += [(throw, (sk, B, 'Throw', PITCHES['Pitch_C'], 0.60, 0.46, 0.36)), (throw, (sk, B, 'ThrowLong', PITCHES['Pitch_A'], 0.92, 0.70, 0.36)), (throw, (sk, B, 'ThrowSide', PITCHES['Pitch_Side'], 0.55, 0.40, 0.34))]
    jobs += [(cycles, (sk, cmu, n, *v)) for n, v in LOCO.items()]
    with ProcessPoolExecutor(4) as ex:
        C = dict(f.result() for f in [ex.submit(fn, a) for fn, a in jobs])
    C['Sprint'] = loco.push(sk, C['Run'], name='Sprint')
    print(animpack.save(out, sk.names, sk.parent, C), '바이트')


if __name__ == '__main__':
    main(*sys.argv[1:5])
