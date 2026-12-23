# small picture helpers for the fish (fish_top, fish_map, fish_hero)
import numpy as np
from PIL import Image
def box(a,r):
    r=int(max(1,r))
    for ax in (0,1):
        p=[(0,0)]*a.ndim; p[ax]=(r+1,r); c=np.cumsum(np.pad(a,p,mode='edge'),axis=ax,dtype='float64')
        i1=[slice(None)]*a.ndim; i0=list(i1); i1[ax]=slice(2*r+1,None); i0[ax]=slice(0,-(2*r+1)); a=((c[tuple(i1)]-c[tuple(i0)])/(2*r+1)).astype('float32')
    return a
def rs(a,w,h):
    if a.ndim==2: return np.asarray(Image.fromarray(a.astype('float32')).resize((w,h),Image.BICUBIC))
    return np.stack([np.asarray(Image.fromarray(a[...,i].astype('float32')).resize((w,h),Image.BICUBIC)) for i in range(a.shape[2])],2)
def blur(a,s):
    if s<.6: return a
    h,w=a.shape[:2]; k=max(1,int(s/5)); q=a
    if k>1: h2,w2=h//k*k,w//k*k; q=a[:h2,:w2].reshape((h2//k,k,w2//k,k)+a.shape[2:]).mean((1,3))
    r=s/k*.75
    for _ in range(5): q=box(q,round(r))
    return rs(q,w,h) if k>1 else q
s2l=lambda c: np.where(c<=.04045,c/12.92,((np.maximum(c,1e-6)+.055)/1.055)**2.4)
l2s=lambda c: np.where(c<=.0031308,c*12.92,1.055*np.maximum(c,1e-6)**(1/2.4)-.055)
def tone(c): # ACES-like
    return np.clip(c*(2.51*c+.03)/(c*(2.43*c+.59)+.14),0,1)
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def hdr(p): h=np.asarray(Image.open(p).convert('RGB')).astype('float32')/255; return h*h*8
