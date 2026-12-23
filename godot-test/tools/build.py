import sys,os,time;sys.path.insert(0,'/home/user/gd/tools')
from load import *
from PIL import Image
from scipy.cluster.vq import kmeans2
from scipy.ndimage import gaussian_filter
rng=np.random.default_rng(3);P='/home/user/gd/proj/';ao=np.load('/home/user/gd/ao.npz');t0=time.time()
blob=open(P+'data/plant.bin','wb');surf=[];off=0
def put(a):
    global off;a=np.ascontiguousarray(a);d=a.tobytes();blob.write(d);o=off;off+=len(d);return [o,len(d)]
enc=lambda c:np.sqrt(np.clip(c/1.6,0,1))
def add_mesh(name,mat,tier,pos,nrm,tan,uv,col,uv2,idx,**k):
    # winding: three is CCW front, Godot is CW
    idx=idx[:,::-1];used,inv=np.unique(idx,return_inverse=True);idx=inv.reshape(-1,3)
    f=lambda x:x[used].astype('<f4')
    uvg=f(uv).copy();uvg[:,1]=1-uvg[:,1]
    surf.append(dict(kind='mesh',name=name,mat=mat,tier=tier,nv=len(used),ni=idx.size,pos=put(f(pos)*np.float32(.01)),nrm=put(f(nrm)),tan=put(f(tan)),uv=put(uvg),uv2=put(f(uv2)),col=put(f(col)),idx=put(idx.astype('<i4')),**k))
    return len(used),idx.size//3
def tangents(v,f):
    p=v[:,:3];uv=v[:,6:8];t=np.zeros((len(v),3))
    a,b,c=f[:,0],f[:,1],f[:,2];e1=p[b]-p[a];e2=p[c]-p[a];d1=uv[b]-uv[a];d2=uv[c]-uv[a];det=d1[:,0]*d2[:,1]-d2[:,0]*d1[:,1]
    ok=np.abs(det)>1e-10;T=np.zeros_like(e1);T[ok]=(e1[ok]*d2[ok,1:2]-e2[ok]*d1[ok,1:2])/det[ok,None]
    T/=np.linalg.norm(T,axis=1,keepdims=True)+1e-12
    for i in(a,b,c):np.add.at(t,i,T)
    n=v[:,3:6];t-=n*(t*n).sum(1,keepdims=True);l=np.linalg.norm(t,axis=1,keepdims=True)
    alt=np.cross(n,[0.31,0.9,0.2]);t=np.where(l>1e-6,t/np.maximum(l,1e-9),alt/(np.linalg.norm(alt,axis=1,keepdims=True)+1e-9))
    return np.concatenate([t,-np.ones((len(v),1))],1)  # v is flipped for Godot
def grid(rows,cols,ri,ci):
    g=np.arange(rows*cols).reshape(rows,cols)[np.ix_(ri,ci)];a=g[:-1,:-1].ravel();b=g[1:,:-1].ravel();c=g[:-1,1:].ravel();d=g[1:,1:].ravel()
    return np.concatenate([np.stack([a,b,c],1),np.stack([b,d,c],1)])
def orient(v,f): # match winding with normals
    p=v[:,:3];fn=np.cross(p[f[:,1]]-p[f[:,0]],p[f[:,2]]-p[f[:,0]]);n=v[f,3:6].sum(1);s=(fn*n).sum(1)
    keep=np.linalg.norm(fn,axis=1)>1e-12
    if (s<0).sum()>(s>0).sum(): f=f[:,::-1]
    return f[keep]
def inst(v,f,tan,M,A):
    """merge instances; A = (ao0,ao1,ao2) along the part"""
    n=len(v);m=len(M);R=M[:,:12].reshape(-1,3,4)[:,:,:3];s2=np.square(np.linalg.norm(R,axis=2,keepdims=True))
    pos=np.einsum('nij,vi->nvj',R,v[:,:3])+M[:,None,12:15];nr=np.einsum('nij,vi->nvj',R/s2,v[:,3:6]);nr/=np.linalg.norm(nr,axis=2,keepdims=True)+1e-9
    tt=np.einsum('nij,vi->nvj',R,tan[:,:3]);tt/=np.linalg.norm(tt,axis=2,keepdims=True)+1e-9;tt=np.concatenate([tt,np.broadcast_to(tan[None,:,3:],(m,n,1))],2)
    k=np.where(M[:,23:24]==6,1.0,0.0)*v[None,:,9];col=(M[:,None,16:19]*(1-k[...,None])+M[:,None,19:22]*k[...,None])*v[None,:,8:9]
    ph=rng.random((m,1))*np.ones((1,n));t=np.clip(v[:,9],0,1)
    aa=np.where(t<.5,A[:,0:1]*(1-2*t)+A[:,1:2]*2*t,A[:,1:2]*(2-2*t)+A[:,2:3]*(2*t-1))
    F=(f[None]+np.arange(m)[:,None,None]*n).reshape(-1,3)
    return pos.reshape(-1,3),nr.reshape(-1,3),tt.reshape(-1,4),np.tile(v[:,6:8],(m,1)),np.concatenate([enc(col),ph[...,None]],2).reshape(-1,4),np.stack([aa.reshape(-1),np.tile(t,m)],1),F
def cat(L):
    o=0;out=[]
    for x in L:out.append(x[:-1]+(x[-1]+o,));o+=len(x[0])
    return [np.concatenate(c) for c in zip(*out)]
stat={}
def rec(t,n):stat.setdefault(t,[0,0]);stat[t][0]+=n[0];stat[t][1]+=n[1]
BT={b['key']:b for b in r['batches']}
# ---------- calyxes ----------
c=batch(BT['calyx']);A=ao['calyx'];vis=A.max(1)>0.15;print('visible calyx',vis.sum());c=c[vis];A=A[vis]
aon=np.clip(np.sort(A,1)[:,3:].mean(1)*1.55,0.06,1)
CC=c[:,12:15]
c=c.copy();g6=c[:,23]==6;c[g6,16:19]=(c[g6,16:19]+c[g6,19:22])/2;c[:,23]=3  # base-to-lip tint is done in the shader
NS=9
rows=lambda vi:11 if vi<9 else 9
K=int(np.clip(len(c)/420,30,110));cen,lab=kmeans2(CC.astype(float),K,seed=2,minit='++');print('clusters',K,np.bincount(lab,minlength=K).min(),np.bincount(lab,minlength=K).max())
# trichome bits: stalk + round head
def trich(rh,h):
    v=[];f=[]
    for j in range(3):
        a=j*2.0944;d=np.array([np.cos(a),np.sin(a),0]);v+= [np.r_[d*rh*.34,d,0,0],np.r_[d*rh*.22+[0,0,h],d,0,0]]
    for j in range(3):
        a,b,c_,d=2*j,2*j+1,(2*j+2)%6,(2*j+3)%6;f+=[[a,c_,b],[b,c_,d]]
    o=6;ring=5
    pts=[[0,0,1]]+[[np.cos(q*2*np.pi/ring)*.92,np.sin(q*2*np.pi/ring)*.92,.25] for q in range(ring)]+[[np.cos((q+.5)*2*np.pi/ring)*.72,np.sin((q+.5)*2*np.pi/ring)*.72,-.62] for q in range(ring)]
    for p in pts:n=np.array(p)/np.linalg.norm(p);v.append(np.r_[n*rh+[0,0,h+rh*.6],n,0,1])
    for q in range(ring):
        q2=(q+1)%ring;f+=[[o,o+1+q,o+1+q2],[o+1+q,o+1+ring+q,o+1+q2],[o+1+q2,o+1+ring+q,o+1+ring+q2]]
    return np.array(v),np.array(f)
def hairy(v,f,n,seed):
    g=np.random.default_rng(seed);ff=f[(f<144).all(1)];p=v[:,:3];ar=np.linalg.norm(np.cross(p[ff[:,1]]-p[ff[:,0]],p[ff[:,2]]-p[ff[:,0]]),axis=1);out=[v];of=[f];kind=[np.zeros(len(v))];o=len(v)
    out[0]=np.concatenate([v[:,:6],v[:,6:10]],1)
    cand=g.choice(len(ff),n*5,p=ar/ar.sum());got=[]
    for t in cand:
        w=g.dirichlet((1,1,1));q=w@v[ff[t]]
        if q[1]<-.55 or q[5]<-.45: continue
        if any(np.linalg.norm(q[:3]-z)<.09 for z in got):continue
        got.append(q[:3]);
        if len(got)>n:break
        N=q[3:6]/np.linalg.norm(q[3:6]);X=np.cross(N,[.3,.8,.5]);X/=np.linalg.norm(X);Y=np.cross(N,X);tl=g.normal(size=2)*.18
        Rm=np.stack([X,Y,(N+X*tl[0]+Y*tl[1])]);tv,tf=trich(.033*g.uniform(.7,1.3),.085*g.uniform(.4,1.5))
        z=np.zeros((len(tv),10));z[:,:3]=q[:3]-N*.01+tv[:,:3]@Rm;z[:,3:6]=tv[:,3:6]@Rm;z[:,6:8]=q[6:8];z[:,8]=1;z[:,9]=q[9]
        out.append(z);of.append(tf+o);kind.append(tv[:,7]+1);o+=len(tv)
    return np.concatenate(out),np.concatenate(of),np.concatenate(kind)
geos={}
for vi in range(NS):
    for tier,gi in(('hi',vi),('mid',9+vi)):
        v,f=geo(gi);v=v.astype(float);f=orient(v,f);v[:,9]=np.clip((v[:,1]+1)/2.2,0,1)
        kind=np.zeros(len(v));geos[tier,vi]=(v,f)
        L=[(tier,v,f,kind)]
        if tier=='hi':
            hv,hf,hk=hairy(v,f,34,vi);L.append(('macro',hv,hf,hk))
        for nm,v2,f2,k2 in L:
            tg=tangents(v2,f2);rec('geo_'+nm,(len(v2),len(f2)))
            col=np.stack([v2[:,8],k2/2,v2[:,9],np.zeros(len(v2))],1)
            add_mesh(f'cal_{nm}_{vi}','calyx_i',nm,v2[:,:3]*1.0,v2[:,3:6],tg,v2[:,6:8],col,np.stack([v2[:,9],k2/2],1),f2,shape=1)
hv,_=geos['hi',0];W=16
for k in range(K):
    m=lab==k;C=c[m];an=aon[m]
    L=[]
    for vi in range(NS):
        q=C[:,22]==vi
        if not q.any():continue
        S=C[q];R=S[:,:12].reshape(-1,3,4)[:,:,:3].transpose(0,2,1) # columns
        T34=np.concatenate([R,S[:,12:15,None]],2)*0.01 # cm unit mesh was scaled .01 too -> undo below
        T34[:,:,:3]*=100
        cu=np.concatenate([enc(S[:,16:19]),an[q][:,None]],1)
        buf=np.concatenate([T34.reshape(-1,12),cu],1).astype('<f4')
        surf.append(dict(kind='mm',cluster=k,shape=vi,n=int(q.sum()),buf=put(buf),center=(cen[k]*.01).tolist()))
        # far tier: 25-tri calyx, only the ones you can really see
        qf=q&(A[m].max(1)>0.25)
        if qf.any():
            v,_=geos['hi',vi];f=orient(v,grid(rows(vi),W,[0,5,10],[0,3,6,9,12,15]));L.append(inst(v,f,tangents(v,geos['hi',vi][1]),C[qf],np.stack([an[qf]*.5,an[qf]*.85,an[qf]],1)))
    if L:
        o=cat(L);rec('calyx_far',add_mesh(f'calfar_{k}','calyx_m','far',*o[:6],o[6],center=(cen[k]*.01).tolist()))
# ---------- stigmas ----------
b=[b for b in r['batches'] if b.get('pist')][0];p=batch(b);n=p[:,0].astype(int);C=p[:,4:].reshape(-1,8,3);pa=ao['pist'];keep=pa.max(1)>.28;p,n,C,pa=p[keep],n[keep],C[keep],pa[keep];print('stigmas',len(p))
pl=((C[:,1][:,None]-cen[None])**2).sum(2).argmin(1)
def strands(sel,rs,sides,r0,r1):
    c0=C[sel];nn=n[sel];nr=len(rs)
    idx=np.round(np.array(rs)[None]*(nn[:,None]-1)).astype(int);Q=np.take_along_axis(c0,idx[...,None],1)
    T=np.gradient(Q,axis=1);T/=np.linalg.norm(T,axis=2,keepdims=True)+1e-9;ref=np.array([.3,.9,.1]);X=np.cross(T,ref);X/=np.linalg.norm(X,axis=2,keepdims=True)+1e-9;Y=np.cross(T,X)
    rad=(r0+(r1-r0)*np.array(rs))[None,:,None,None];an=np.arange(sides)*2*np.pi/sides if sides>2 else np.array([0,np.pi])
    d=X[:,:,None]*np.cos(an)[None,None,:,None]+Y[:,:,None]*np.sin(an)[None,None,:,None];pos=Q[:,:,None]+d*rad
    if sides==2:d=np.broadcast_to(Y[:,:,None],d.shape)
    m=len(c0);nv=nr*sides;f=[]
    for i in range(nr-1):
        for j in range(sides if sides>2 else 1):
            a=i*sides+j;b_=i*sides+(j+1)%sides;f+=[[a,b_,a+sides],[b_,b_+sides,a+sides]]
    f=np.array(f);F=(f[None]+np.arange(m)[:,None,None]*nv).reshape(-1,3)
    t=np.broadcast_to(np.array(rs)[None,:,None],(m,nr,sides));aa=np.clip(pa[sel].max(1)*1.5,.15,1)
    col=np.broadcast_to(enc(p[sel,1:4])[:,None,None],(m,nr,sides,3));ph=np.broadcast_to(rng.random((m,1,1,1)),(m,nr,sides,1))
    return pos.reshape(-1,3),d.reshape(-1,3),np.concatenate([np.repeat(T[:,:,None],sides,2),np.ones((m,nr,sides,1))],3).reshape(-1,4),np.stack([t*0,t],3).reshape(-1,2),np.concatenate([col,ph],3).reshape(-1,4),np.stack([np.repeat(aa,nv),t.reshape(-1)],1),F
for k in range(K):
    s=np.where(pl==k)[0]
    if not len(s):continue
    o=strands(s,[.12,.42,.74,1],3,.0155,.005);rec('pist_near',add_mesh(f'pn_{k}','pistil','near',*o[:6],o[6],center=(cen[k]*.01).tolist()))
    s2=s[pa[s].max(1)>.42];s2=s2[::1]
    if len(s2):o=strands(s2,[.14,.5,1],2,.034,.012);rec('pist_far',add_mesh(f'pf_{k}','pistil','far',*o[:6],o[6],center=(cen[k]*.01).tolist()))
# ---------- leaves ----------
lk=[b for b in r['batches'] if '|lance|' in b['key'] or '|sugar|' in b['key']];allp=np.concatenate([batch(b)[:,12:15] for b in lk]);lc,_=kmeans2(allp.astype(float),12,seed=1,minit='++')
leafm=[]
for bi,b in enumerate(lk):
    a=batch(b);AA=np.clip(ao[b['key']]*1.25,.08,1);ids=a[:,22].astype(int);sug='|sugar|' in b['key'];lb=((a[:,None,12:15]-lc[None])**2).sum(2).argmin(1);leafm.append(b['mat'])
    far=[];near=[[] for _ in range(12)]
    for i in np.unique(ids):
        v,f0=geo(i);v=v.astype(float);v[:,9]=v[:,7];tg=tangents(v,f0)
        w=7 if sug else 19;h=len(v)//w;assert h*w==len(v)
        fl=lambda ri,ci:(lambda f:f[:,::-1] if (np.cross(v[f0[:,1],:3]-v[f0[:,0],:3],v[f0[:,2],:3]-v[f0[:,0],:3])*v[f0[:,0],3:6]).sum()<0 else f)(orient(v,grid(h,w,ri,ci)))
        fn=fl(range(0,h,1),range(0,7,1) if not sug else range(0,7,2)) if sug else fl([0,2,4,7,10,13,16,19,22,25,28,30,32],range(0,19,3))
        ff=fl(range(0,h,4),(0,3,6)) if sug else fl(range(0,33,4),(0,5,9,13,18))
        q=ids==i;far.append(inst(v,ff,tg,a[q],AA[q]))
        for z in range(12):
            q2=q&(lb==z)
            if q2.any():near[z].append(inst(v,fn,tg,a[q2],AA[q2]))
    o=cat(far);rec('leaf_far',add_mesh(f'lf_{bi}',f'leaf_{b["mat"]}','far',*o[:6],o[6],center=[0,.45,0],whole=1))
    for z in range(12):
        if near[z]:o=cat(near[z]);rec('leaf_near',add_mesh(f'ln_{bi}_{z}',f'leaf_{b["mat"]}','near',*o[:6],o[6],center=(lc[z]*.01).tolist()))
# ---------- stems, bud bodies ----------
a=batch(BT['stem']);L=[];o=0
for q in range(len(a)):
    v,f=geo(int(a[q,22]));v=v.astype(float);f=orient(v,f);x=list(inst(v,f,tangents(v,f),a[q:q+1],np.ones((1,3))));x[5]=np.stack([np.clip(ao['stem'][o:o+len(v)]*1.5,.06,1),v[:,9]],1);x[4][:,3]=0;o+=len(v);L.append(tuple(x))
o=cat(L);rec('stem',add_mesh('stem','stem','all',*o[:6],o[6],center=[0,.4,0]))
stemmesh=o
import fast_simplification as fs
from scipy.spatial import cKDTree
a=batch(BT['bbody']);L=[];bb=ao['bbody']
for i in np.unique(a[:,22].astype(int)):
    v,f=geo(i);v=v.astype(float)
    # weld and simplify, then re-attach the nearest original vertex data
    vp,ff=fs.simplify(v[:,:3].astype(np.float32),f.astype(np.int32),0.8);from scipy.spatial import cKDTree
    j=cKDTree(v[:,:3]).query(vp)[1];v2=v[j].copy();v2[:,:3]=vp;ff=orient(v2,ff.astype(int));q=a[:,22]==i;L.append(inst(v2,ff,tangents(v2,ff),a[q],np.full((q.sum(),3),.22)))
o=cat(L);rec('body',add_mesh('body','body','all',*o[:6],o[6],center=[0,.4,0]))
bodymesh=o
# ---------- shadow stand-in (no wind, so the shadow is drawn once) ----------
v,f=geos['hi',0];q=rng.random(len(c))<.11
ff=orient(v,grid(11,W,[0,4,8],[0,5,10,15]));sc=c[q].copy();sc[:,:3]*=2.2;sc[:,8:11]*=2.2;s1=inst(v,ff,tangents(v,f),sc,np.ones((q.sum(),3)))
o=cat([s1,tuple(stemmesh),tuple(bodymesh)]);rec('shadow',add_mesh('shadow_solid','shadow','shadow',*o[:6],o[6],center=[0,.4,0]))
# ---------- pot, tent, lamp ----------
import load as _l
r2=json.load(open('/home/user/gd/raw2/meta.json'));gb2=np.fromfile('/home/user/gd/raw2/geo.bin',np.uint8)
def mesh(m):
    n=m['nv']*48;o=m['off'];return gb2[o:o+n].view(np.float32).reshape(-1,12), gb2[o+n:o+n+m['ni']*4].view(np.uint32).reshape(-1,3).astype(np.int64)
R=r2['meshes'];RM=r2['mats'];by={}
def edges(M):return M.get('map') and M['map']['rep'] or [1,1]
for mi,m in enumerate(R):
    if m['tag'] in('plant','pot'):continue
    M=RM[m['mat']];V,I=mesh(m);
    if M['blend']==2:continue
    key=(m['mat']);by.setdefault(key,[]).append((V.astype(float),I[:,::-1] if m['flip'] else I))
room=[]
for mt,L in by.items():
    M=RM[mt];rp=(M['map'] or M['bump'] or {'rep':[1,1]})['rep'];out=[]
    for V,I in L:
        g=np.concatenate([V[:,:8],np.ones((len(V),1)),np.zeros((len(V),1))],1);g[:,6]*=rp[0];g[:,7]*=rp[1];out.append((V[:,:3],V[:,3:6],tangents(g,I),g[:,6:8],np.concatenate([enc(V[:,8:11]),V[:,11:12]],1),np.ones((len(V),2)),I))
    o=cat(out);n=add_mesh(f'room_{mt}',f'room_{mt}','room',*o[:6],o[6],center=[0,0,0]);rec('room',n);room.append(mt)

# ---------- light versions of the whole plant for a full warehouse ----------
allleaf=[b for b in lk if '|lance|' in b['key']]
def lodplant(nm,frac,scale,ri,ci,lri,lci,stemk,sugar):
    L=[];vis2=A.max(1)>.2;score=rng.random(len(c));q=vis2&(score<frac);v,f=geos['hi',0]
    ff=orient(v,grid(11,W,ri,ci));C=c[q].copy();C[:,:3]*=scale;C[:,4:7]*=1+(scale-1)*.6;C[:,8:11]*=scale;an=aon[q]
    x=list(inst(v,ff,tangents(v,f),C,np.stack([an*.45,an*.8,an],1)));bc=np.array(r['mats'][BT['calyx']['mat']]['color'])*.72
    cc=cen[lab[q]];nout=np.repeat(C[:,12:15]-cc,len(v),0);nout/=np.linalg.norm(nout,axis=1,keepdims=True)+1e-6;x[1]=x[1]*.7+nout*.45;x[1]/=np.linalg.norm(x[1],axis=1,keepdims=True)+1e-9
    col=np.square(x[4][:,:3])*1.6*bc;fr=np.array([.50,.55,.44]);col=col*.86+fr*.14
    # a dash of the stigma colour, so distant buds keep their warm speckle
    w=(rng.random(len(C))<.22)[:,None];pc=np.repeat(w,len(v),0)*(x[5][:,1:2]>.7);col=np.where(pc,col*.45+np.array([.62,.30,.22])*.55,col);x[4][:,:3]=enc(col);L.append(tuple(x))
    P_=np.asarray(stemmesh[0]);F_=np.asarray(stemmesh[6]);vp,sf=fs.simplify(P_.astype(np.float32),F_.astype(np.int32),stemk);j=cKDTree(P_).query(vp)[1]
    sc=np.square(stemmesh[4][j,:3])*1.6*np.array(r['mats'][BT['stem']['mat']]['color'])*.8;L.append((vp.astype(float),stemmesh[1][j],stemmesh[2][j],stemmesh[3][j],np.concatenate([enc(sc),np.zeros((len(j),1))],1),stemmesh[5][j],sf.astype(int)))
    o=cat(L);n1=add_mesh(nm+'_solid','lod_solid','lod',*o[:6],o[6],shape=1);L=[]
    for b in (lk if sugar else allleaf):
        a=batch(b);AA=np.clip(ao[b['key']]*1.25,.08,1);ids=a[:,22].astype(int);sg='|sugar|' in b['key']
        for i in np.unique(ids):
            v,f0=geo(i);v=v.astype(float);v[:,9]=v[:,7];wd=7 if sg else 19;h=len(v)//wd
            fl=orient(v,grid(h,wd,[0,h//2,h-1] if sg else lri,(0,6) if sg else lci));q=ids==i
            if (np.cross(v[f0[:,1],:3]-v[f0[:,0],:3],v[f0[:,2],:3]-v[f0[:,0],:3])*v[f0[:,0],3:6]).sum()<0:fl=fl[:,::-1]
            if sg:q=q&(rng.random(len(a))<.5)
            if q.any():L.append(inst(v,fl,tangents(v,f0),a[q],AA[q]))
    o=cat(L);n2=add_mesh(nm+'_leaf','lod_leaf','lod',*o[:6],o[6],shape=1);print(nm,n1,n2)
lodplant('lodA',.16,2.0,[0,4,8],[0,5,10,15],[0,10,21,32],(0,9,18),.75,True)
lodplant('lodB',.045,3.1,[0,5,8],[0,5,10,15],[0,16,32],(0,18),.95,False)
# the warehouse room itself
r3=json.load(open('/home/user/gd/raw3/meta.json'));gb2=np.fromfile('/home/user/gd/raw3/geo.bin',np.uint8);RM3=r3['mats'];by={}
for m in r3['meshes']:
    M=RM3[m['mat']]
    if m['tag'] in('plant','pot') or M['blend']==2:continue
    V,I=mesh(m);k=json.dumps([M['type'],M['color'],'soil' if M.get('rough')==.97 else M.get('map'),M.get('bump'),M.get('rough'),M.get('metal'),M.get('em'),M.get('ei'),M['side'],M['op']]);by.setdefault(k,[m['mat'],[]])[1].append((V.astype(float),I[:,::-1] if m['flip'] else I))
wroom=[]
for mt,L in by.values():
    M=RM3[mt];rp=(M.get('map') or M.get('bump') or {'rep':[1,1]})['rep'];out=[]
    for V,I in L:
        g=np.concatenate([V[:,:8],np.ones((len(V),1)),np.zeros((len(V),1))],1);g[:,6]*=rp[0];g[:,7]*=rp[1];out.append((V[:,:3],V[:,3:6],tangents(g,I),g[:,6:8],np.concatenate([enc(V[:,8:11]),V[:,11:12]],1),np.ones((len(V),2)),I))
    o=cat(out);rec('warehouse',add_mesh(f'wh_{mt}',f'wh_{mt}','wh',*o[:6],o[6],center=[0,0,0]));wroom.append(mt)
# ---------- textures ----------
SRC=RAW
def tex(f,out):
    im=Image.open(SRC+f);im.save(P+'tex/'+out);return out
def nmap(f,out,rms,blur=.8):
    h=np.asarray(Image.open(SRC+f).convert('L')).astype(np.float32)/255;w='wrap';h=gaussian_filter(h,blur,mode=w);gx=(np.roll(h,-1,1)-np.roll(h,1,1))/2;gy=(np.roll(h,-1,0)-np.roll(h,1,0))/2
    s=np.sqrt((gx**2+gy**2).mean());k=rms/max(s,1e-6);gx=np.clip(gx*k,-2.5,2.5);gy=np.clip(gy*k,-2.5,2.5);N=np.stack([-gx,gy,np.ones_like(gx)],2);N/=np.linalg.norm(N,axis=2,keepdims=True)
    Image.fromarray(((N*.5+.5)*255).round().astype(np.uint8)).save(P+'tex/'+out)
def dil(f,out): # bleed leaf colour past its edge so mip levels stay green
    im=np.asarray(Image.open(RAW+f).convert('RGBA')).astype(np.float32);a=im[...,3:]/255;c_=im[...,:3]*a;w=a.copy();acc=c_.copy()
    for s in(2,6,18):
        cb=np.stack([gaussian_filter(c_[...,i],s) for i in range(3)],2);wb=gaussian_filter(a[...,0],s)[...,None];acc=np.where(w>.99,acc,acc+(1-np.minimum(w,1))*cb/np.maximum(wb,1e-4)*(wb>1e-3));w=np.minimum(1,w+(wb>1e-3))
    Image.fromarray(np.concatenate([np.clip(acc,0,255),im[...,3:]],2).astype(np.uint8)).save(P+'tex/'+out)
mats={};BND={}
for mt in sorted(set(leafm)):
    M=r['mats'][mt];dil(M['map']['f'],f'leaf{mt}.png');bn='leafn_'+M['bump']['f'];bn='leafn_s.png' if mt in (18,19) else 'leafn_l.png';(os.path.exists(P+'tex/'+bn) and BND.get(bn)) or nmap(M['bump']['f'],bn,.22);BND[bn]=1;mats[f'leaf_{mt}']=dict(map=f'leaf{mt}.png',nrm=bn,rough=M['rough'],under=M['under'])
def solid(nm,key,rms):
    M=r['mats'][BT[key]['mat']];tex(M['map']['f'],nm+'.png');nmap(M['bump']['f'],nm+'_n.png',rms);mats[nm]=dict(map=nm+'.png',nrm=nm+'_n.png',rough=M['rough'],color=M['color'],rep=M['map']['rep'])
solid('calyx','calyx',.09);solid('body','bbody',.5);solid('stem','stem',.3)
SRC='/home/user/gd/raw2/'
for mt in room:
    M=RM[mt];d=dict(color=M['color'],rough=M.get('rough',1),metal=M.get('metal',0) or 0,em=M.get('em'),ei=M.get('ei',0),basic=M['type']=='MeshBasicMaterial',side=M['side'])
    if M['map']:d['map']=tex(M['map']['f'],f'room{mt}.png')
    if M.get('emap'):d['emap']=tex(M['emap']['f'],f'room{mt}e.png')
    if M.get('bump'):nmap(M['bump']['f'],f'room{mt}n.png',.35 if 'color' in d and d['metal'] else .45);d['nrm']=f'room{mt}n.png'
    mats[f'room_{mt}']=d
SRC='/home/user/gd/raw3/'
for mt in wroom:
    M=RM3[mt];d=dict(color=M['color'],rough=M.get('rough',1),metal=M.get('metal',0) or 0,em=M.get('em'),ei=M.get('ei',0),basic=M['type']=='MeshBasicMaterial',side=M['side'],op=M['op'])
    if M.get('map'):d['map']=tex(M['map']['f'],f'wh{mt}.png')
    if M.get('emap'):d['emap']=tex(M['emap']['f'],f'wh{mt}e.png')
    if M.get('bump'):nmap(M['bump']['f'],f'wh{mt}n.png',.3);d['nrm']=f'wh{mt}n.png'
    mats[f'wh_{mt}']=d
import hashlib
seen={}  # identical textures are shipped once
for m in mats.values():
    for k in('map','nrm','emap'):
        if m.get(k):h=hashlib.md5(open(P+'tex/'+m[k],'rb').read()).hexdigest()+k;m[k]=seen.setdefault(h,m[k])
use={m[k] for m in mats.values() for k in('map','nrm','emap') if m.get(k)}
for f in os.listdir(P+'tex'):
    if f.replace('.import','') not in use:os.remove(P+'tex/'+f)
json.dump(dict(slots=r3['lay']['pos'],benchy=r3['lay']['y']*.01,surf=surf,mats=mats,K=K,lights=r2['lights'],cam=r2['cam'],y0=r['y0']*.01),open(P+'data/plant.json','w'))
for k,v in stat.items():print(k,v)
print('bytes',off/1e6,time.time()-t0)
