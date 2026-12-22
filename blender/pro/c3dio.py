"""C3D 마커를 읽어 딕셔너리로 (N,3) m, 빈 구간은 보간"""
import ezc3d, numpy as np
def load(f):
    c=ezc3d.c3d(f); L=[l.strip() for l in c['parameters']['POINT']['LABELS']['value']]; P=c['data']['points'][:3]
    u=c['parameters']['POINT']['UNITS']['value'][0]; s=0.001 if u=='mm' else 1.0
    out={}
    for i,l in enumerate(L):
        a=P[:,i].T*s
        bad=~np.isfinite(a[:,0])|(np.abs(a).sum(1)<1e-9)
        if bad.any() and (~bad).sum()>4:
            t=np.arange(len(a))
            for k in range(3): a[bad,k]=np.interp(t[bad],t[~bad],a[~bad,k])
        out[l]=a
    return out, float(c['parameters']['POINT']['RATE']['value'][0])
