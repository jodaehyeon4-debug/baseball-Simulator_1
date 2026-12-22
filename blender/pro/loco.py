"""달리기·걷기·옆걸음 순환 동작: CMU 캡처에서 한 걸음 주기를 잘라 제자리 순환으로 만든다."""
import numpy as np
from scipy.spatial.transform import Rotation as Rot
import mocap as mc
import bvh
import animpack


def yaw_mat(a):
    return Rot.from_euler('z', a).as_matrix()


def spin(P, a, c=(0, 0)):
    """동작 전체를 Z축으로 a만큼 돌림(월드)"""
    R = yaw_mat(a)
    for k in P.W:
        P.W[k] = R @ P.W[k]
    P.pel = (P.pel - [c[0], c[1], 0]) @ R.T
    P.H = {}


def contacts(P, c, h=0.035):
    """발 앞꿈치와 뒤꿈치 가운데 낮은 쪽이 땅에 붙은 프레임"""
    z = np.minimum(P.head(f'ball_{c}')[:, 2] - P.sk.h(f'ball_{c}')[2], P.head(f'foot_{c}')[:, 2] - P.sk.h(f'foot_{c}')[2])
    return z < np.percentile(z, 4) + h


def cycle(sk, path, side='r', move=(0, -1), pick=None, fps=30, tol=0.45, step=1, name=''):
    """move: 몸 기준 나아가는 방향(앞 = (0,-1)). pick: 쓸 주기의 순번(기본: 이음매가 가장 고운 것)"""
    B = bvh.load(path, step)
    P, info = bvh.retarget(sk, B)
    fs = info['fs']
    P.fill_rest()
    # 첫 프레임(T자세) 버리기
    n = P.n
    v = np.gradient(mc.lowpass(P.pel, 1.2, fs), axis=0) * fs
    con = contacts(P, side)
    on = np.flatnonzero(con[1:] & ~con[:-1]) + 1
    on = [k for i, k in enumerate(on) if k > 3 and (i == 0 or k - on[i - 1] > 0.18 * fs)]
    q, _ = P.locals()
    best = None
    out = []
    for i in range(len(on)):
        for j in range(i + 1, min(i + 2, len(on))):
            # 가장 비슷한 끝 프레임을 앞뒤로 조금 찾아봄
            for a in range(max(2, on[i] - 6), min(on[i] + 7, n - 2), 2):
                for b in range(max(a + int(.3 * fs), on[j] - 6), min(on[j] + 7, n - 2), 1):
                    e = np.degrees(2 * np.arccos(np.clip(np.abs((q[a] * q[b]).sum(-1)), 0, 1)))[:40].mean() + 30 * abs(P.pel[a, 2] - P.pel[b, 2])
                    out.append((e, a, b, i))
    out = [o for o in out if pick is None or o[3] == pick]
    if not out:
        raise SystemExit(f'{path}: 주기를 못 찾음 on={on}')
    e, a, b, i = min(out)
    d = P.pel[b, :2] - P.pel[a, :2]
    T = (b - a) / fs
    sp = np.linalg.norm(d) / T
    # 나아가는 방향을 move로
    ang = np.arctan2(move[1], move[0]) - np.arctan2(d[1], d[0])
    spin(P, ang, P.pel[a, :2])
    P.locals()
    q, p = P.locals()
    q, p = q[a:b + 1].copy(), p[a:b + 1].copy()
    m = len(p)
    t = np.arange(m) / fs
    u = (t / T)[:, None]
    p[:, :2] -= (p[-1, :2] - p[0, :2]) * u + p[0, :2]
    # 이음매 닫기: 끝과 처음의 차이를 주기 전체에 나눠 줌
    p[:, 2:] -= (p[-1, 2:] - p[0, 2:]) * (u - 0.5)
    p[:, :2] -= p[:, :2].mean(0)
    for k in range(q.shape[1]):
        r0, r1 = Rot.from_quat(q[0, k]), Rot.from_quat(q[-1, k])
        dr = (r1.inv() * r0).as_rotvec()
        w = (u[:, 0] - 0.5)
        q[:, k] = (Rot.from_quat(q[:, k]) * Rot.from_rotvec(dr * w[:, None])).as_quat()
        for f in range(1, m):
            if (q[f, k] * q[f - 1, k]).sum() < 0:
                q[f, k] *= -1
    # 왼발·오른발 디딤 구간(주기 비율)
    st = {}
    for c in 'lr':
        cc = contacts(P, c)[a:b]
        st[c] = [round(float(x), 3) for x in (np.flatnonzero(cc & ~np.roll(cc, 1))[:1].tolist() + np.flatnonzero(~cc & np.roll(cc, 1))[:1].tolist())] if cc.any() and not cc.all() else []
        st[c] = [round(x / (b - a), 3) for x in st[c]]
    ks = animpack.reduce_keys(t, q, p, tol, 0.002, 0.12)
    print(f'{name:9s} {path.split("/")[-1]} 이음매 {e:.1f}도 주기 {T:.3f}s 속도 {sp:.2f} m/s 걸음 {sp*T:.2f} m 키 {len(ks)} 디딤 {st}')
    return dict(t=t[ks], q=q[ks], p=p[ks], loop=1, speed=round(float(sp), 3), foot=st)


def cut(sk, path, t0, t1, move=(0, -1), step=1, root='a', tol=0.5, name='', dirwin=None):
    """한 번 하는 동작: 구간을 자르고, 시작 자리를 원점으로. dirwin: 방향을 잴 구간(초)"""
    B = bvh.load(path, step)
    P, info = bvh.retarget(sk, B)
    fs = info['fs']
    P.fill_rest()
    a, b = int(t0 * fs), min(P.n - 1, int(t1 * fs))
    w = [a, b] if dirwin is None else [int(x * fs) for x in dirwin]
    d = P.pel[min(w[1], P.n - 1), :2] - P.pel[w[0], :2]
    spin(P, np.arctan2(move[1], move[0]) - np.arctan2(d[1], d[0]), P.pel[a, :2])
    q, p = P.locals()
    q, p, t = q[a:b + 1], p[a:b + 1], np.arange(b - a + 1) / fs
    ks = animpack.reduce_keys(t, q, p, tol, 0.002, 0.12)
    print(f'{name:9s} {path.split("/")[-1]} {t[-1]:.2f}s 옮겨 감 {p[-1, :2] - p[0, :2]} 키 {len(ks)}')
    return dict(t=t[ks], q=q[ks], p=p[ks])


def fk(sk, q, p):
    """부모 기준 회전 → 월드 회전·관절 위치"""
    n, m = q.shape[:2]
    L = Rot.from_quat(q.reshape(-1, 4)).as_matrix().reshape(n, m, 3, 3)
    W = np.zeros_like(L)
    X = np.zeros((n, m, 3))
    for i, par in enumerate(sk.parent):
        if par < 0:
            W[:, i], X[:, i] = L[:, i], p
        else:
            W[:, i] = W[:, par] @ L[:, i]
            X[:, i] = X[:, par] + np.einsum('nij,j->ni', W[:, par], sk.R[par].T @ (sk.head[i] - sk.head[par]))
    return W, X


def dense(c, n):
    """키 줄인 순환을 고르게 n칸으로"""
    from scipy.spatial.transform import Slerp
    t = np.linspace(0, c['t'][-1], n + 1)
    q = np.stack([Slerp(c['t'], Rot.from_quat(c['q'][:, k]))(t).as_quat() for k in range(c['q'].shape[1])], 1)
    p = np.stack([np.interp(t, c['t'], c['p'][:, k]) for k in range(3)], 1)
    return t, q, p


def push(sk, c, k_leg=1.2, k_arm=1.25, lean=6.0, rate=1.35, bounce=0.8, name='', n=48):
    """전력 질주: 달리기의 다리·팔 흔들기를 키우고 몸을 앞으로 기울이고 빠르게"""
    t, q, p = dense(c, n)
    I = sk.ix
    up = {**{f'{b}_{s}': k_leg for b in ('thigh', 'shin') for s in 'lr'}, **{f'{b}_{s}': k_arm for b in ('uparm',) for s in 'lr'}}
    for b, k in up.items():
        i = I[b]
        m = Rot.from_quat(q[:-1, i]).mean()
        d = (m.inv() * Rot.from_quat(q[:, i])).as_rotvec()
        q[:, i] = (m * Rot.from_rotvec(d * k)).as_quat()
    # 앞으로 기울이기: 골반은 조금, 허리·가슴이 나머지. 머리는 되돌려 앞을 봄
    def world_turn(names, deg):
        nonlocal q
        for b, a in zip(names, deg):
            W, X = fk(sk, q, p)
            i, par = I[b], sk.parent[I[b]]
            Wn = Rot.from_euler('x', np.radians(a)).as_matrix() @ W[:, i]          # +X 둘레 = 앞으로(−Y) 숙임
            L = Wn if par < 0 else np.swapaxes(W[:, par], -1, -2) @ Wn
            q[:, i] = Rot.from_matrix(L).as_quat()
    world_turn(['spine1', 'spine2', 'neck', 'head'], [lean * .5, lean * .5, -lean * .4, -lean * .6])
    p[:, 2] = p[:, 2].mean() + (p[:, 2] - p[:, 2].mean()) * bounce
    # 디딤발이 땅에 닿도록 골반 높이를 맞춤
    W, X = fk(sk, q, p)
    z = np.minimum(X[:, I['ball_l'], 2] - sk.h('ball_l')[2], X[:, I['ball_r'], 2] - sk.h('ball_r')[2])
    z2 = np.minimum(X[:, I['foot_l'], 2] - sk.h('foot_l')[2], X[:, I['foot_r'], 2] - sk.h('foot_r')[2])
    z = np.minimum(z, z2)
    on = np.zeros(n + 1, bool)
    for s in 'lr':
        a, b = c['foot'][s]
        u = np.linspace(0, 1, n + 1)
        on |= (u >= a) & (u <= b) if a < b else (u >= a) | (u <= b)
    k = np.flatnonzero(on[:-1])
    corr = np.interp(np.arange(n + 1), np.r_[k - n, k, k + n], np.tile(-z[k], 3))
    from scipy.ndimage import gaussian_filter1d
    corr = gaussian_filter1d(corr[:-1], 1.5, mode='wrap')
    p[:, 2] += np.r_[corr, corr[0]]
    T = c['t'][-1] / rate
    sp = c['speed'] * k_leg * rate
    ks = animpack.reduce_keys(t / rate, q, p, 0.45, 0.002, 0.12)
    print(f'{name:9s} 주기 {T:.3f}s 속도 {sp:.2f} m/s 키 {len(ks)}')
    return dict(t=(t / rate)[ks], q=q[ks], p=p[ks], loop=1, speed=round(float(sp), 3), foot=c['foot'])
