#!/usr/bin/env python3
"""Builds the game's people as skinned glTF (GLB) from the CC0 MakeHuman base mesh.
Usage: build_humans.py <makehuman/data dir> <out dir>
Bodies are blended from MakeHuman's CC0 targets; clothes are cut from the CC0
'tights'/'skirt' helper geometry, then draped and wrinkled here; hair is original."""
import sys, json, struct, os
import numpy as np
D, OUT = sys.argv[1], sys.argv[2]
rng = np.random.default_rng(7)

# ---------- base mesh ----------
V, VT, F, FT, G = [], [], [], [], []
g = None; groups = {}
for l in open(f'{D}/3dobjs/base.obj'):
    s = l.split()
    if not s: continue
    if s[0] == 'v': V.append([float(x) for x in s[1:4]])
    elif s[0] == 'vt': VT.append([float(x) for x in s[1:3]])
    elif s[0] == 'g': g = s[1]
    elif s[0] == 'f':
        c = [p.split('/') for p in s[1:5]]
        if len(c) == 3: c.append(c[2])
        groups.setdefault(g, []).append(len(F))
        F.append([int(p[0]) - 1 for p in c]); FT.append([int(p[1]) - 1 for p in c])
V = np.array(V); VT = np.array(VT); F = np.array(F); FT = np.array(FT)

def target(name):
    d = np.zeros_like(V)
    for l in open(f'{D}/targets/{name}.target'):
        if l[0] in '#\n': continue
        s = l.split(); d[int(s[0])] = [float(x) for x in s[1:4]]
    return d

# ---------- skeleton ----------
sk = json.load(open(f'{D}/rigs/default.mhskel'))
W = json.load(open(f'{D}/rigs/default_weights.mhw'))['weights']
BONES = [('hips',None,'root'),('spine1','hips','spine05'),('spine2','spine1','spine03'),('chest','spine2','spine01'),
 ('neck','chest','neck01'),('head','neck','head'),('jaw','head','jaw')]
for S in 'LR':
    BONES += [(f'eye{S}','head',f'eye.{S}'),(f'lid{S}','head',f'eye.{S}'),
     (f'clav{S}','chest',f'clavicle.{S}'),(f'uarm{S}',f'clav{S}',f'upperarm01.{S}'),(f'farm{S}',f'uarm{S}',f'lowerarm01.{S}'),
     (f'hand{S}',f'farm{S}',f'wrist.{S}'),(f'finA{S}',f'hand{S}',f'finger3-1.{S}'),(f'finB{S}',f'finA{S}',f'finger3-2.{S}'),
     (f'thA{S}',f'hand{S}',f'finger1-1.{S}'),(f'thB{S}',f'thA{S}',f'finger1-2.{S}'),
     (f'thigh{S}','hips',f'upperleg01.{S}'),(f'shin{S}',f'thigh{S}',f'lowerleg01.{S}'),(f'foot{S}',f'shin{S}',f'foot.{S}'),(f'toe{S}',f'foot{S}',f'toe2-1.{S}')]
names = [b[0] for b in BONES]; BI = {n:i for i,n in enumerate(names)}
def reduce(b):
    p = b.split('.'); S = p[1] if len(p) > 1 else ''; n = p[0]
    if n in ('root','pelvis'): return 'hips'
    if n in ('spine05','spine04'): return 'spine1'
    if n in ('spine03','spine02'): return 'spine2'
    if n in ('spine01','breast'): return 'chest'
    if n in ('neck01','neck02'): return 'neck'
    if n == 'eye': return 'eye'+S
    if n == 'orbicularis03': return 'lid'+S
    if n in ('clavicle','shoulder01'): return 'clav'+S
    if n.startswith('upperarm'): return 'uarm'+S
    if n.startswith('lowerarm'): return 'farm'+S
    if n == 'wrist' or n.startswith('metacarpal'): return 'hand'+S
    if n == 'finger1-1': return 'thA'+S
    if n.startswith('finger1'): return 'thB'+S
    if n.startswith('finger'): return ('finA' if n.endswith('-1') else 'finB')+S
    if n.startswith('upperleg'): return 'thigh'+S
    if n.startswith('lowerleg'): return 'shin'+S
    if n == 'foot': return 'foot'+S
    if n.startswith('toe'): return 'toe'+S
    a = b
    while a:
        if a in ('jaw',) or a.startswith('tongue') : return 'jaw'
        if a == 'head' : break
        a = sk['bones'][a]['parent']
    return 'head'
WM = np.zeros((len(V), len(names)))
for b, lst in W.items():
    k = BI[reduce(b)]
    for i, w in lst: WM[i, k] += w
s = WM.sum(1, keepdims=True); WM = np.where(s > 0, WM / np.maximum(s, 1e-9), 0)

# ---------- helpers ----------
def tris(q):
    t = np.concatenate([q[:, [0,1,2]], q[:, [0,2,3]]]); 
    return t[(t[:,0]!=t[:,1])&(t[:,1]!=t[:,2])&(t[:,0]!=t[:,2])]
def vnorm(v, t):
    n = np.zeros_like(v); fn = np.cross(v[t[:,1]]-v[t[:,0]], v[t[:,2]]-v[t[:,0]])
    for k in range(3): np.add.at(n, t[:,k], fn)
    return n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-9)
def compact(v, w, q, extra=()):
    u, inv = np.unique(q, return_inverse=True)
    return (v[u], w[u], inv.reshape(q.shape)) + tuple(e[u] for e in extra)
def subdivide(v, w, q):
    """one Catmull-Clark-ish step on quads: smooth, then keep the quads"""
    nf = len(q); fc = v[q].mean(1); fw = w[q].mean(1)
    e = np.concatenate([q[:,[0,1]],q[:,[1,2]],q[:,[2,3]],q[:,[3,0]]]); es = np.sort(e,1)
    ue, ei, cnt = np.unique(es, axis=0, return_inverse=True, return_counts=True); ei = ei.reshape(-1)
    efc = np.zeros((len(ue),3)); np.add.at(efc, ei, np.tile(fc,(4,1)))
    mid = v[ue].mean(1); bd = cnt == 1
    ep = np.where(bd[:,None], mid, (v[ue].sum(1)+efc)/np.maximum(2+cnt,1)[:,None]); ew = w[ue].mean(1)
    n = np.zeros(len(v)); np.add.at(n, q.ravel(), 1)
    Fv = np.zeros_like(v); 
    for k in range(4): np.add.at(Fv, q[:,k], fc)
    Fv /= np.maximum(n,1)[:,None]
    ne = np.zeros(len(v)); R = np.zeros_like(v)
    for k in range(2): np.add.at(R, ue[:,k], mid); np.add.at(ne, ue[:,k], 1)
    R /= np.maximum(ne,1)[:,None]; nn = np.maximum(n,3)[:,None]
    nv = (Fv + 2*R + (nn-3)*v)/nn
    isb = np.zeros(len(v),bool); isb[ue[bd].ravel()] = True
    B = np.zeros_like(v); 
    for a,b in ((0,1),(1,0)): np.add.at(B, ue[bd][:,a], v[ue[bd][:,b]])
    nv = np.where(isb[:,None], v*.75+B*.125, nv)
    o = len(v); p = o+len(ue); ei4 = ei.reshape(4,nf)
    quads = [np.stack([q[:,k], o+ei4[k], p+np.arange(nf), o+ei4[(k+3)%4]],1) for k in range(4)]
    return np.concatenate([nv,ep,fc]), np.concatenate([w,ew,fw]), np.concatenate(quads)
def bedges(q):
    e = np.concatenate([q[:,[0,1]],q[:,[1,2]],q[:,[2,3]],q[:,[3,0]]]); e = e[e[:,0]!=e[:,1]]
    es = np.sort(e,1); u, i, c = np.unique(es,axis=0,return_inverse=True,return_counts=True)
    return e[c[i.reshape(-1)]==1]
def hem(v, w, q, depth=.018, thick=.005):
    """turn raw cloth edges inwards so a hem has real thickness"""
    n = vnorm(v, tris(q)); e = bedges(q); b = np.unique(e); m = {x:i for i,x in enumerate(b)}
    # inward (into garment) direction from neighbours
    inn = np.zeros_like(v); c = v[q].mean(1); cnt = np.zeros(len(v))
    for k in range(4): np.add.at(inn, q[:,k], c); np.add.at(cnt, q[:,k], 1)
    d = inn[b]/cnt[b][:,None]-v[b]; d /= np.maximum(np.linalg.norm(d,axis=1,keepdims=True),1e-6)
    r1 = v[b]-n[b]*thick-d*.002; r2 = r1+d*depth-n[b]*thick*.4
    o = len(v); k = len(b); idx = np.array([m[x] for x in e.ravel()]).reshape(e.shape)
    q1 = np.stack([e[:,1],e[:,0],o+idx[:,0],o+idx[:,1]],1); q2 = np.stack([o+idx[:,1],o+idx[:,0],o+k+idx[:,0],o+k+idx[:,1]],1)
    return np.concatenate([v,r1,r2]), np.concatenate([w,w[b],w[b]]), np.concatenate([q,q1,q2])
def fold(p, f, seed):
    """directional cloth folds, cheap layered sines warped by each other"""
    r = np.random.default_rng(seed); s = 0
    for a in (1,.6,.35):
        d = r.normal(size=3); d /= np.linalg.norm(d); d2 = r.normal(size=3)*f*.35
        s = s + a*np.sin(p@d*f/a**.8 + 1.7*np.sin(p@d2 + r.random()*6) + r.random()*6)
    return s/1.95

LIP = np.linalg.norm(target('mouth/mouth-upperlip-volume-incr'),axis=1)+np.linalg.norm(target('mouth/mouth-lowerlip-volume-incr'),axis=1)
LIP = np.clip(LIP/LIP.max()*2.2,0,1)
def tmask(files, k=1.6):
    m = sum(np.linalg.norm(target(f),axis=1) for f in files); return np.clip(m/m.max()*k,0,1)
CHEEK = tmask(['cheek/l-cheek-volume-incr','cheek/r-cheek-volume-incr'],1.2)
NOSE = tmask(['nose/nose-volume-incr'],1.0)
BROW = tmask([f'eyebrows/{x}' for x in sorted(y[:-7] for y in os.listdir(f'{D}/targets/eyebrows') if y.endswith('.target')) if 'trans-up' in x],1.0)

BODIES = {
 # name: (gender mix f/m, age old amt, weight, muscle, ethnic mix (af,as,ca), height scale, extra)
 'f1': dict(f=1, old=.1, wt=0, mu=0, eth=(.45,.2,.35), h=.98, x={'nose/nose-scale-horiz-incr':.2,'mouth/mouth-scale-horiz-incr':.3}),
 'm1': dict(f=0, old=.18, wt=-.15, mu=.1, eth=(.1,.15,.75), h=1.0, x={'nose/nose-hump-incr':.5,'chin/chin-prominent-incr':.3}),
 'm2': dict(f=0, old=.75, wt=.75, mu=0, eth=(.15,.1,.75), h=1.01, x={'nose/nose-volume-incr':.6,'head/head-fat-incr':.4}),
 'f2': dict(f=1, old=.8, wt=-.1, mu=0, eth=(.15,.35,.5), h=.95, x={'nose/nose-point-down':.4,'head/head-oval':.5}),
 'm3': dict(f=0, old=.05, wt=-.45, mu=0, eth=(.15,.75,.1), h=1.04, x={'head/head-rectangular':.4}),
 'f3': dict(f=1, old=.2, wt=.8, mu=.2, eth=(.8,.05,.15), h=1.0, x={'head/head-round':.6}),
}
def morph(c):
    d = np.zeros_like(V); A = {'young':1-c['old'],'old':c['old']}
    for gn, gw in (('female',c['f']),('male',1-c['f'])):
        if not gw: continue
        for a, aw in A.items():
            for e, ew in zip(('african','asian','caucasian'), c['eth']): d += target(f'macrodetails/{e}-{gn}-{a}')*gw*aw*ew
            wt = c['wt']; mu = c['mu']
            for wn, ww in (('averageweight',1-abs(wt)),('maxweight',max(wt,0)),('minweight',max(-wt,0))):
                for mn, mw in (('averagemuscle',1-abs(mu)),('maxmuscle',max(mu,0)),('minmuscle',max(-mu,0))):
                    if ww*mw > 1e-3:
                        try: d += target(f'macrodetails/universal-{gn}-{a}-{mn}-{wn}')*gw*aw*ww*mw
                        except FileNotFoundError: pass
    for k, w in c['x'].items(): d += target(k)*w
    return V + d

class GLB:
    def __init__(s): s.b = bytearray(); s.j = dict(asset=dict(version='2.0',generator='build_humans.py (MakeHuman CC0 base)'),buffers=[],bufferViews=[],accessors=[],meshes=[],nodes=[],skins=[],scenes=[dict(nodes=[])],scene=0,materials=[],extensionsUsed=['KHR_mesh_quantization'],extensionsRequired=['KHR_mesh_quantization'])
    def acc(s, a, ct, ty, norm=False, tgt=34962, mm=False):
        while len(s.b)%4: s.b.append(0)
        raw = a.tobytes(); s.j['bufferViews'].append(dict(buffer=0,byteOffset=len(s.b),byteLength=len(raw),**({'target':tgt} if tgt else {})))
        s.b += raw; d = dict(bufferView=len(s.j['bufferViews'])-1,componentType=ct,count=len(a),type=ty)
        if norm: d['normalized']=True
        if mm: d['min']=a.min(0).tolist(); d['max']=a.max(0).tolist()
        s.j['accessors'].append(d); return len(s.j['accessors'])-1
    def mesh(s, name, v, w, t, uv=None, col=None, n=None):
        n = vnorm(v,t) if n is None else n
        o = np.argsort(-w,axis=1)[:,:4]; ww = np.take_along_axis(w,o,1); ww /= np.maximum(ww.sum(1,keepdims=True),1e-9)
        wi = np.round(ww*255).astype(int); wi[:,0] += 255-wi.sum(1); o = np.where(wi>0,o,0)
        at = dict(POSITION=s.acc(v.astype('<f4'),5126,'VEC3',mm=True))
        ni = np.zeros((len(n),4),'i1'); ni[:,:3] = np.round(n*127)
        a = s.acc(ni,5120,'VEC3',True); s.j['bufferViews'][-1]['byteStride']=4; at['NORMAL']=a
        at['JOINTS_0']=s.acc(o.astype('u1'),5121,'VEC4'); at['WEIGHTS_0']=s.acc(wi.astype('u1'),5121,'VEC4',True)
        if uv is not None: at['TEXCOORD_0']=s.acc(uv.astype('<f4'),5126,'VEC2')
        if col is not None:
            c = np.ones((len(v),4)); c[:,:3]=col; at['COLOR_0']=s.acc(np.round(np.clip(c,0,1)*255).astype('u1'),5121,'VEC4',True)
        idx = t.ravel(); ia = s.acc(idx.astype('<u2') if len(v)<65536 else idx.astype('<u4'),5123 if len(v)<65536 else 5125,'SCALAR',tgt=34963)
        s.j['meshes'].append(dict(name=name,primitives=[dict(attributes=at,indices=ia)]))
        s.j['nodes'].append(dict(name=name,mesh=len(s.j['meshes'])-1,skin=0)); s.j['scenes'][0]['nodes'].append(len(s.j['nodes'])-1)
    def write(s, fn):
        while len(s.b)%4: s.b.append(0)
        s.j['buffers']=[dict(byteLength=len(s.b))]; del s.j['materials']
        js = json.dumps(s.j,separators=(',',':')).encode(); js += b' '*(-len(js)%4)
        open(fn,'wb').write(struct.pack('<III',0x46546C67,2,28+len(js)+len(s.b))+struct.pack('<II',len(js),0x4E4F534A)+js+struct.pack('<II',len(s.b),0x004E4942)+bytes(s.b))

BODYF = F[groups['body']]; TIGHTS = F[groups['helper-tights']]; SKIRT = F[groups['helper-skirt']]
def along(v, a, b): d = b-a; return ((v-a)@d)/(d@d)

for name, c in BODIES.items():
    v = morph(c)/10*c['h']
    J = {}
    for n,_,src in BONES:
        J[n] = v[sk['joints'][sk['bones'][src]['head']]].mean(0) if sk['bones'][src]['head'] in sk['joints'] else v[sk['joints'][src+'____head']].mean(0)
    for S in 'LR': J['tip'+S] = v[sk['joints'][sk['bones'][f'finger3-3.{S}']['tail']]].mean(0)
    J['top'] = np.array([0, v[BODYF].max((0,1))[1], 0])
    foot = v[BODYF][:,:,1].min(); v[:,1] -= foot
    for k in J: J[k] = J[k]-[0,foot,0]
    g = GLB(); ch = {n:[] for n in names}
    for n,p,_ in BONES:
        if p: ch[p].append(BI[n])
    for i,(n,p,_) in enumerate(BONES):
        nd = dict(name=n, translation=(J[n]-(J[p] if p else 0)).tolist())
        if ch[n]: nd['children']=ch[n]
        g.j['nodes'].append(nd)
    g.j['scenes'][0]['nodes'].append(0)
    ibm = np.tile(np.eye(4),(len(names),1,1))
    for i,n in enumerate(names): ibm[i,3,:3] = -J[n]
    ia = g.acc(ibm.astype('<f4').reshape(-1,16),5126,'MAT4',tgt=None)
    g.j['skins'].append(dict(joints=list(range(len(names))),inverseBindMatrices=ia,skeleton=0))
    g.j['scenes'][0]['extras'] = dict(tips={S:J['tip'+S].tolist() for S in 'LR'}, height=float(J['top'][1]))
    # ----- skin -----
    n0 = vnorm(v, tris(BODYF)); hc = (J['eyeL']+J['eyeR'])/2; hc = np.array([0,hc[1]+.015,hc[2]-.085*c['h']])
    d = v-hc; r = np.linalg.norm(d,axis=1); dn = d/np.maximum(r,1e-6)[:,None]
    line = np.interp(dn[:,2],[-1,-.5,-.1,.15,.35,.6,.85,1],[-.62,-.55,-.25,.10,.30,.44,.52,.56])
    scalp = np.clip((dn[:,1]-line)/.10,0,1)*(WM[:,BI['head']]>.4)
    adj = np.concatenate([BODYF[:,[0,1]],BODYF[:,[1,2]],BODYF[:,[2,3]],BODYF[:,[3,0]]])
    L = np.zeros_like(v); cn = np.zeros(len(v))
    for a,b in ((0,1),(1,0)): np.add.at(L,adj[:,a],v[adj[:,b]]-v[adj[:,a]]); np.add.at(cn,adj[:,a],1)
    conc = ((L/np.maximum(cn,1)[:,None])*n0).sum(1); ao = np.clip(1-np.clip(conc*260,0,1)*.55,0,1)
    col = np.ones((len(v),3))*ao[:,None]
    lip = LIP[:,None]*(.75 if c['f'] else .45); col = col*(1-lip)+col*np.array([.80,.46,.46])*lip
    red = np.clip(CHEEK*.3+NOSE*.4,0,.4)[:,None]; col = col*(1-red)+col*np.array([1,.80,.76])*red
    if not c['f']:
        beard = np.clip(WM[:,BI['jaw']]*1.3,0,1)*np.clip((dn[:,2]+.1)*2,0,1)*(1-LIP); col *= (1-.24*beard)[:,None]*np.array([1,1,1.0])
    # near-surface points of the eyes tell us where the lids crease
    for S in 'LR':
        e = np.linalg.norm(v-J['eye'+S],axis=1); m = np.clip(1-(e-.016)/.014,0,1)*(dn[:,2]>.3); col *= (1-.22*m)[:,None]
    # ----- clothes masks on the tights -----
    tq = TIGHTS; tv = v.copy(); arm = WM[:,[BI[x+S] for x in ('uarm','farm','hand') for S in 'LR']].sum(1)
    ta = np.zeros(len(v)); tl = np.zeros(len(v))
    for S,sg in (('L',1),('R',-1)):
        m = v[:,0]*sg > 0
        a = np.where(along(v,J['farm'+S],J['hand'+S])>0, 1+along(v,J['farm'+S],J['hand'+S]), along(v,J['uarm'+S],J['farm'+S])); ta = np.where(m,a,ta)
        l = np.where(v[:,1]<J['shin'+S][1],1+along(v,J['shin'+S],J['foot'+S]),along(v,J['thigh'+S],J['shin'+S])); tl = np.where(m,l,tl)
    ny = J['neck'][1]; waist = J['spine1'][1]+.02; hipy = J['hips'][1]
    chestr = None
    def garment(sel, loose, drape=0, flare=0, folds=.004, ff=38, seed=1, hemd=.018, sub=1):
        gv, gw, gq = compact(v, WM, tq[sel])
        e = bedges(gq)
        for _ in range(14):   # a sewn hem is a smooth curve, not a staircase of quads
            s_ = np.zeros_like(gv); k_ = np.zeros(len(gv))
            for x,y in ((0,1),(1,0)): np.add.at(s_,e[:,x],gv[e[:,y]]); np.add.at(k_,e[:,x],1)
            m_ = k_>0; gv[m_] = gv[m_]*.45+.55*s_[m_]/k_[m_][:,None]
            adj_ = np.concatenate([gq[:,[0,1]],gq[:,[1,2]],gq[:,[2,3]],gq[:,[3,0]]]); s2 = np.zeros_like(gv); k2 = np.zeros(len(gv))
            for x,y in ((0,1),(1,0)): np.add.at(s2,adj_[:,x],gv[adj_[:,y]]); np.add.at(k2,adj_[:,x],1)
            near = np.zeros(len(gv),bool); near[adj_[m_[adj_[:,0]]][:,1]] = True; near[adj_[m_[adj_[:,1]]][:,0]] = True; near &= ~m_
            gv[near] = gv[near]*.8+.2*s2[near]/k2[near][:,None]
        n = vnorm(gv, tris(gq)); arms = gw[:,[BI[x+S] for x in ('uarm','farm','hand') for S in 'LR']].sum(1)
        out = gv + n*loose
        if drape:   # cloth hangs from the widest point of the chest rather than clinging to the belly
            cz = J['spine2'][2]; ang = np.arctan2(gv[:,0], gv[:,2]-cz); rad = np.hypot(out[:,0], out[:,2]-cz); tor = arms<.25
            bins = ((ang+np.pi)/(2*np.pi)*24).astype(int)%24; band = tor&(gv[:,1]>J['chest'][1]-.13)&(gv[:,1]<J['chest'][1]+.05); R = np.zeros(24)
            np.maximum.at(R, bins[band], rad[band]); R = np.maximum(R, (np.roll(R,1)+np.roll(R,-1))/2); 
            for _ in range(3): R = (np.roll(R,1)+2*R+np.roll(R,-1))/4
            b = (ang+np.pi)/(2*np.pi)*24-.5; b0 = np.floor(b).astype(int); fr = b-b0; Ri = R[b0%24]*(1-fr)+R[(b0+1)%24]*fr
            k = np.clip((J['chest'][1]-.06-gv[:,1])/.12,0,1)*drape*tor; nr = np.maximum(rad, Ri*(.97))
            sc = 1+(nr/np.maximum(rad,1e-3)-1)*k; out[:,0]*=sc; out[:,2]=cz+(out[:,2]-cz)*sc
        if flare:   # sleeves and trouser legs widen towards the hem
            for S in 'LR':
                for bone,nx,up in (('thigh','shin',0),('shin','foot',1),('uarm','farm',0),('farm','hand',1)):
                    a,b = J[bone+S],J[nx+S]; t = along(gv,a,b); m = (gw[:,BI[bone+S]]>.5)&(np.sign(gv[:,0])==(1 if S=='L' else -1)); 
                    p = a+np.clip(t,0,1)[:,None]*(b-a); k = flare*(np.clip(t,0,1)+up)*.5; k = k*(.5 if 'arm' in bone else 1)
                    out = np.where(m[:,None], out+(out-p)*k[:,None], out)
        w = gw; q = gq
        for _ in range(sub): out, w, q = subdivide(out, w, q)
        n = vnorm(out, tris(q)); a = .55+.45*np.clip(fold(out,9,seed+9),-1,1)
        out = out + n*(fold(out*np.array([1,.55,1]),ff,seed)*folds*a)[:,None]
        # bunch at elbows, knees and waist
        for S in 'LR':
            for jn in ('farm','shin'):
                dd = np.linalg.norm(out-J[jn+S],axis=1); m = np.clip(1-dd/.13,0,1); out = out+n*(np.sin((out[:,1])*170+out[:,2]*60)*.0035*m)[:,None]
        return hem(out, w, q, hemd)
    fc = lambda x: x[tq].mean(1)
    fy, farmw, fa, fl, fz, fx = fc(v[:,1]), fc(arm), fc(ta), fc(tl), fc(v[:,2]), np.abs(fc(v[:,0]))
    torso = (farmw<.5)
    upper = lambda lo: (torso&(fy>lo)&(fy<ny+.035))
    sleeve = lambda k: (farmw>=.5)&(fa<k)
    G_ = {}
    G_['top_tee'] = garment(upper(hipy-.06)|sleeve(.62), .012, 1, .3, .0045, seed=3)
    G_['top_long'] = garment(upper(hipy-.09)|sleeve(1.93), .014, 1, .16, .006, seed=5)
    G_['top_tank'] = garment(torso&(fy>hipy-.03)&((fy<ny-.05)|((fx>.055)&(fy<ny+.03)))&(fx<.125*c['h']+(.02 if not c['f'] else 0)), .009, .8, 0, .003, seed=6)
    front = (fz>J['spine2'][2]+.02)&(fx<np.interp(fy,[hipy-.2,ny-.12,ny+.04],[.085,.07,.045]))
    G_['top_vest'] = garment(torso&(fy>waist-.08)&(fy<ny+.02)&(fx<.17*c['h'])&~front, .021, .9, 0, .004, seed=8, hemd=.025)
    G_['top_coat'] = garment((upper(hipy-.09)|sleeve(1.9))&~front, .028, 1, .22, .008, 30, seed=9, hemd=.03)
    legs = (farmw<.5)&(fy<waist+.035)
    G_['bot_pants'] = garment(legs&(fl<1.86), .011, 0, .34, .007, seed=11)
    G_['bot_shorts'] = garment(legs&(fl<.72), .012, 0, .42, .005, seed=12)
    # skirt / kilt / coat tail from the skirt helper
    sv, sw, sq = compact(v, WM, SKIRT); top = sv[:,1].max()
    for nm, ln, lo in (('bot_kilt',.40,.012),('bot_skirt',.80,.016)):
        keep = sv[sq][:,:,1].mean(1) > top-ln*c['h']
        a,w,q = compact(sv,sw,sq[keep]); n = vnorm(a,tris(q)); 
        if (n*(a-[0,0,J['hips'][2]]))[:,[0,2]].sum()<0: q = q[:,::-1]; n=-n
        a = a+n*lo; a,w,q = subdivide(a,w,q); ang = np.arctan2(a[:,0],a[:,2]-J['hips'][2]); t = np.clip((top-a[:,1])/(ln*c['h']),0,1)
        n = vnorm(a,tris(q)); hx = n.copy(); hx[:,1]=0; a = a+hx*((np.sin(ang*(26 if nm=='bot_kilt' else 17)+3*np.sin(a[:,1]*4))*.012*t+.02*t))[:,None]
        # legs carry the cloth: blend thigh weights by side
        w = w.copy(); s = np.clip(a[:,0]/.10,-1,1)*.5+.5; k = np.clip(t*1.1,0,.92); w[:] = 0; w[:,BI['hips']]=1-k; 
        kn = np.clip((J['shinL'][1]-a[:,1])/.18,0,1)*.7
        for S,x in (('L',s),('R',1-s)): w[:,BI['thigh'+S]]=k*x*(1-kn); w[:,BI['shin'+S]]=k*x*kn
        G_[nm] = hem(a,w,q)
    # boots: grown from the feet
    bf = v[BODYF]; by = bf[:,:,1].mean(1); lg = WM[:,[BI[x+S] for x in ('shin','foot','toe') for S in 'LR']].sum(1)[BODYF].mean(1)>.5
    bq = BODYF[lg&(by<J['footL'][1]+.145)]; a,w,q = compact(v,WM,bq)
    for _ in range(7):  # melt the toes together
        adjq = np.concatenate([q[:,[0,1]],q[:,[1,2]],q[:,[2,3]],q[:,[3,0]]]); s = np.zeros_like(a); k = np.zeros(len(a)); 
        for x,y in ((0,1),(1,0)): np.add.at(s,adjq[:,x],a[adjq[:,y]]); np.add.at(k,adjq[:,x],1)
        low = np.clip((J['footL'][1]+.02-a[:,1])/.05,0,1)[:,None]; a = a*(1-.6*low)+.6*low*s/k[:,None]
    n = vnorm(a,tris(q)); a = a+n*(.013+.006*np.clip(fold(a,60,4),0,1)*(a[:,1]>.07))[:,None]; a[:,1] = np.maximum(a[:,1],.004)
    a = np.where((a[:,1]<.045)[:,None], a+n*np.array([1,0,1])*.007, a)
    G_['boots'] = hem(a,w,q,.03,.008)
    tex = VT
    for nm,(a,w,q) in G_.items():
        t = tris(q); n = vnorm(a,t)
        # cylindrical-ish uv in metres so weave has a constant scale
        dom = np.abs(n); uv = np.stack([np.where(dom[:,0]>dom[:,2],a[:,2],a[:,0]),a[:,1]],1)
        L = np.zeros_like(a); k = np.zeros(len(a)); ed = np.concatenate([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]])
        for x,y in ((0,1),(1,0)): np.add.at(L,ed[:,x],a[ed[:,y]]-a[ed[:,x]]); np.add.at(k,ed[:,x],1)
        cc = ((L/np.maximum(k,1)[:,None])*n).sum(1); sh = np.clip(1-np.clip(cc*420,-.25,1)*.45,0,1)
        g.mesh(nm,a,w,t,uv,np.repeat(sh[:,None],3,1),n)
    # ----- body, split so covered skin can be hidden -----
    by, ba, bl = v[BODYF][:,:,1].mean(1), arm[BODYF].mean(1), tl[BODYF].mean(1); bta = ta[BODYF].mean(1)
    fing = WM[:,[BI[x+S] for x in ('finA','finB','thA','thB') for S in 'LR']].sum(1)[BODYF].mean(1); ba = ba+fing; bta = np.maximum(bta, (fing>.02)*2.)  # fingers belong to the arm
    sets = {'skin_head': by>ny-.02, 'skin_arms_lo': (ba>=.5)&(bta>.5), 'skin_chest': None, 'skin_legs_lo': None}
    legf = (ba<.5)&(by<hipy-.02)
    sets['skin_head'] &= ba<.5; sets['skin_chest'] = ~sets['skin_head']&~sets['skin_arms_lo']&~(legf&(bl>.6)); sets['skin_legs_lo'] = legf&(bl>.6)&(by>J['footL'][1]+.03)
    for nm,m in sets.items():
        q = BODYF[m]; qt = FT[groups['body']][m]
        key = np.stack([q.ravel(),qt.ravel()],1); u,inv = np.unique(key,axis=0,return_inverse=True); inv = inv.reshape(q.shape)
        sc = scalp[u[:,0]]; g.mesh(nm,v[u[:,0]],WM[u[:,0]],tris(inv),np.stack([VT[u[:,1],0],1-sc],1),col[u[:,0]],n0[u[:,0]])
    # ----- eyes (helper spheres): vertex colour paints iris and pupil -----
    for S,gr in (('L','helper-l-eye'),('R','helper-r-eye')):
        a,w,q = compact(v,WM,F[groups[gr]]); w = np.zeros_like(w); w[:,BI['eye'+S]]=1
        for _ in range(2): a,w,q = subdivide(a,w,q)
        cen = (a.max(0)+a.min(0))/2; n = a-cen; R = np.linalg.norm(n,axis=1,keepdims=True); n/=R; an = np.degrees(np.arccos(np.clip(n[:,2],-1,1)))
        cl = np.ones((len(a),3))*[.86,.82,.78]; cl[an<30] = [.30,.17,.09]; cl[an<13] = [.012,.01,.01]; ring=(an>=25)&(an<31); cl[ring]=[.09,.05,.03]
        g.mesh('orb'+S,a,w,tris(q),None,cl,n)
    # ----- brows, lashes and hair as cards -----
    ht = tris(BODYF); hv = v; headf = ht[(scalp[ht].mean(1)>.45)]
    def cards(roots, nrm, comb, length, width, segs, stiff, grav, curl, bone=None, colr=(1,1), taper=.35, inflate=.006, jitter=.25):
        P=[];U=[];Wt=[];T=[];N=[];C=[]
        for i,(p,nn) in enumerate(zip(roots,nrm)):
            dr = nn*stiff+comb(p,nn)+rng.normal(size=3)*jitter; dr/=np.linalg.norm(dr); L=length(p,nn)*(.8+.4*rng.random()); q=p.copy()+nn*.001; st=L/segs; ph=rng.random()*6; u0=rng.integers(0,4)/4; sh=.7+.45*rng.random(); base=len(P)
            for k in range(segs+1):
                rr=q-hc; o=rr/np.linalg.norm(rr); side=np.cross(dr,o); side/=max(np.linalg.norm(side),1e-6); wd=width*(1-(1-taper)*k/segs)
                P+= [q-side*wd/2,q+side*wd/2]; U+=[[u0+.01,k/segs],[u0+.24,k/segs]]; nm=(o*.8+np.cross(side,dr)*0+.25*nn); nm/=np.linalg.norm(nm); N+=[nm,nm]; s=sh*(.55+.45*min(1,k/segs*2.5)); C+=[[s]*3]*2
                ws=np.zeros(len(names)); below=np.clip((J['neck'][1]+.05-q[1])/.12,0,1); ws[BI['head']]=1-below; ws[BI['chest']]=below; Wt+=[ws,ws]
                if k: a=base+2*(k-1); T+=[[a,a+1,a+2],[a+1,a+3,a+2]]
                dr=dr+np.array([0,-grav,0])*st*75+curl*np.array([np.sin(ph+k*1.9),np.cos(ph*1.3+k*1.7),np.sin(ph*2+k*2.3)]); 
                dr/=np.linalg.norm(dr); q=q+dr*st
                # stay outside skull and shoulders
                e=(q-hc)/np.array([.082,.112,.103])/c['h']; en=np.linalg.norm(e)
                if en<1.03+inflate*7 and q[1]>hc[1]-.10: q=hc+(q-hc)*(1.03+inflate*7)/en; u_=(q-hc)/np.linalg.norm(q-hc); dr=dr-u_*max(0,dr@u_)-u_*.12; dr/=np.linalg.norm(dr)
                elif q[1]<ny+.03:
                    ax=np.array([0,q[1],J['neck'][2]-.02]); f=q-ax; rad=np.hypot(f[0],f[2]); need=.075+np.clip((ny+.03-q[1])/.10,0,1)*.085
                    if rad<need: q=ax+f*need/max(rad,1e-3)
        return np.array(P),np.array(Wt),np.array(T),np.array(U),np.array(C),np.array(N)
    def scat(faces, k):
        ar=np.linalg.norm(np.cross(hv[faces[:,1]]-hv[faces[:,0]],hv[faces[:,2]]-hv[faces[:,0]]),axis=1); f=faces[rng.choice(len(faces),k,p=ar/ar.sum())]; b=rng.dirichlet([1,1,1],k)
        p=(hv[f]*b[:,:,None]).sum(1); n=(n0[f]*b[:,:,None]).sum(1); return p,n/np.linalg.norm(n,axis=1,keepdims=True)
    back=lambda p,n: np.array([n[0]*.5,-.15,-.9]); down=lambda p,n: np.array([(np.sign(p[0]) if abs(p[0])>.012 else rng.choice([-1,1]))*.6,-.35,-.25])
    HS = {
     'hair_short': (520,back,lambda p,n:.045,.016,3,.55,.02,.10,.006),
     'hair_bob': (760,down,lambda p,n:.17+.05*(n[2]<0),.020,8,.08,.10,.05,.008),
     'hair_long': (760,down,lambda p,n:.34,.022,12,.08,.09,.07,.008),
     'hair_curly': (900,lambda p,n:n*.4,lambda p,n:.10,.022,5,.9,.02,.55,.012),
     'hair_hawk': (360,lambda p,n:np.array([-p[0]*6,.9,-.35]),lambda p,n:.13 if abs(p[0])<.022 else .012,.018,4,.4,.0,.05,.0),
    }
    for nm,(k,comb,ln,wd,sg,st,gr,cu,infl) in HS.items():
        p,n=scat(headf,k); a,w,t,uv,cl,nn=cards(p,n,comb,ln,wd,sg,st,gr,cu,inflate=infl,jitter=.18 if nm!='hair_curly' else .5); g.mesh(nm,a,w,t,uv,cl,nn)
    # brow arches: sample the raised part of the brow target just above each eye
    p,n,cb=[],[],[]
    for S,sg in (('L',1),('R',-1)):
        e=J['eye'+S]; m=(BODYF[:,0]>=0); face=ht[(np.abs(v[ht][:,:,0].mean(1)-e[0])<.027)&(v[ht][:,:,2].mean(1)>e[2]-.012)]
        cx=v[face].mean(1)
        for i in range(46):
            tt=i/45; x=e[0]+sg*(-.021+.046*tt); y=e[1]+.0205+.0055*np.sin(tt*2.5)-.0045*tt+rng.normal()*.0013; j=np.argmin((cx[:,0]-x)**2+(cx[:,1]-y)**2); f=face[j]
            nn=n0[f].mean(0); nn/=np.linalg.norm(nn); q=np.array([x,y,cx[j,2]]); q[2]-=((np.array([x-cx[j,0],y-cx[j,1]])@nn[:2])/max(nn[2],.3)); p.append(q+nn*.0012); n.append(nn); cb.append(np.array([sg*(.5+tt),.75-tt*.9,0]))
    k=[0]
    def bc(pp,nn): r=cb[k[0]]; k[0]+=1; return r
    hs=hc; a,w,t,uv,cl,nn=cards(np.array(p),np.array(n),bc,lambda p,n:.0085,.0024,2,.10,0,0,inflate=-.05,jitter=.05); w[:]=0; w[:,BI['head']]=1; g.mesh('brows',a,w,t,uv,cl*.8,nn)
    if not c['f']:
        jaw=ht[(WM[ht][:,:,BI['jaw']].mean(1)>.35)&(LIP[ht].mean(1)<.12)&(dn[ht][:,:,2].mean(1)>-.05)&(v[ht][:,:,1].mean(1)<J['eyeL'][1]-.045)&(v[ht][:,:,1].mean(1)>ny+.022)&(n0[ht][:,:,1].mean(1)>-.8)]
        mo=ht[(np.abs(v[ht][:,:,0].mean(1))<.030)&(v[ht][:,:,1].mean(1)<J['eyeL'][1]-.052)&(v[ht][:,:,1].mean(1)>J['eyeL'][1]-.066)&(dn[ht][:,:,2].mean(1)>.5)&(LIP[ht].mean(1)<.3)]; p,n=scat(np.concatenate([jaw,mo,mo]),900)
        a,w,t,uv,cl,nn=cards(p,n,lambda p,n:np.array([0,-1.0,.1]),lambda p,n:(.02 if p[1]>J['eyeL'][1]-.07 and abs(p[0])<.031 else .055) if name=='m2' else .010,.007,3,.35,.02,.12,inflate=-.05,jitter=.2); w[:]=0; w[:,BI['jaw']]=1; g.mesh('beard',a,w,t,uv,cl,nn)
    g.write(f'{OUT}/{name}.glb'); print(name, len(g.b)//1024,'KB', {m['name']:g.j['accessors'][m['primitives'][0]['indices']]['count']//3 for m in g.j['meshes']}, 'h=%.2f'%J['top'][1])
