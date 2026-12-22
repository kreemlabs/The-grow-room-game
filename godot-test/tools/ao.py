import sys,time;sys.path.insert(0,'/home/user/gd/tools')
from load import *
import trimesh
from trimesh.ray.ray_pyembree import RayMeshIntersector
from scipy.spatial import cKDTree
rng=np.random.default_rng(1);t0=time.time()
def inst(gi_v,gi_f,M):
    P=gi_v[:,:3];n=len(P);R=M[:,:12].reshape(-1,3,4)[:,:,:3];T=M[:,12:15]
    V=np.einsum('nij,vi->nvj',R,P)+T[:,None,:]
    F=(gi_f[None]+np.arange(len(M))[:,None,None]*n).reshape(-1,3);return V.reshape(-1,3),F
Vs,Fs=[],[];o=0
def add(V,F):
    global o;Vs.append(V.astype(np.float32));Fs.append(F+o);o+=len(V)
B={}
for b in r['batches']:
    if b.get('pist'):continue
    a=batch(b);B[b['key']]=a
    ids=a[:,22].astype(int)
    for i in np.unique(ids):
        v,f=geo(i)
        if b['key']=='calyx': v,f=geo(34+i)
        elif len(v)==627: g=np.arange(627).reshape(-1,19) if True else 0; 
        if len(v)==627:
            k=g[::4,::6]; # grid subsample
            h,w=k.shape;q=np.array([[k[y,x],k[y+1,x],k[y,x+1],k[y+1,x],k[y+1,x+1],k[y,x+1]] for y in range(h-1) for x in range(w-1)]).reshape(-1,3)
            # shrink: leaf cards cover more than the painted leaf
            u,inv=np.unique(q,return_inverse=True);v=v[u];f=inv.reshape(-1,3)
        add(*inst(v,f,a[ids==i]))
V=np.concatenate(Vs);F=np.concatenate(Fs)
# soil disc
s=trimesh.creation.cylinder(18,1);add(np.asarray(s.vertices)[:,[0,2,1]]+[0,-1,0],np.asarray(s.faces));V=np.concatenate(Vs);F=np.concatenate(Fs)
print('scene',len(F),time.time()-t0,flush=True)
I=RayMeshIntersector(trimesh.Trimesh(V,F,process=False));print('bvh',time.time()-t0,flush=True)
def ao(P,N,nr=24,eps=0.02,far=25,up=0.0):
    out=np.zeros(len(P))
    D=rng.normal(size=(nr,3));D/=np.linalg.norm(D,axis=1,keepdims=True)
    for a in range(0,len(P),200000):
        p=np.repeat(P[a:a+200000],nr,0);n=np.repeat(N[a:a+200000],nr,0);d=np.tile(D,(len(p)//nr,1))+n*1.001;d/=np.linalg.norm(d,axis=1,keepdims=True)+1e-9
        h=I.intersects_first(p+n*eps,d); out[a:a+200000]=(h<0).reshape(-1,nr).mean(1)
    return out
res={}
# calyx: 7 surface samples
a=B['calyx'];
A=np.zeros((len(a),8))
for i in range(17):
    m=a[:,22]==i;vv,_=geo(17+i);pick=np.linspace(6,59,8).astype(int) if i<9 else np.linspace(12,64,8).astype(int);S=a[m];R=S[:,:12].reshape(-1,3,4)[:,:,:3]
    P=np.einsum('nij,vi->nvj',R,vv[pick,:3])+S[:,12:15][:,None]
    N=np.einsum('nij,vi->nvj',R/np.square(np.linalg.norm(R,axis=2,keepdims=True)),vv[pick,3:6]);N/=np.linalg.norm(N,axis=2,keepdims=True)
    A[m]=ao(P.reshape(-1,3),N.reshape(-1,3),16).reshape(-1,8)
res['calyx']=A;print('calyx',time.time()-t0,A.mean(),[(t,(A.max(1)<=t).mean().round(3)) for t in(0,.07,.13,.2,.3)],flush=True)
for k,a in B.items():
    if k=='calyx':continue
    if k=='stem':continue
    ids=a[:,22].astype(int);R=a[:,:12].reshape(-1,3,4)[:,:,:3];out=np.zeros((len(a),3))
    for j,q in enumerate((0.2,0.5,0.85)):
        P=[];N=[]
        for n in range(len(a)):
            vv,_=geo(ids[n]);c=vv[int(q*(len(vv)-1))] if len(vv)!=627 else vv[int(q*32)*19+9]
            P.append(c[:3]@R[n]+a[n,12:15]);N.append(c[3:6]@R[n])
        P=np.array(P);N=np.array(N);N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-9
        out[:,j]=(ao(P,N,24,.05)+ao(P,-N,24,.05))/1.3
    res[k]=np.clip(out,0,1)
b=[b for b in r['batches'] if b.get('pist')][0];p=batch(b);n=p[:,0].astype(int);tip=p[np.arange(len(p)),:][:,4:].reshape(-1,8,3);T=tip[np.arange(len(p)),n-1]
mid=tip[np.arange(len(p)),np.minimum(n-1,n//2+1)]
Z=np.zeros_like(T);res['pist']=np.stack([ao(T,Z,16,0),ao(mid,Z,16,0)],1)
print('pist',time.time()-t0,(res['pist'].max(1)<.07).mean())
pt=mesh(r['meshes'][0])[0][:,:3].copy();pt[:,1]-=r['y0'];
res['glint']=ao(pt.astype(np.float64),np.zeros_like(pt),12,0);print('glint',(res['glint']<.1).mean(),time.time()-t0)
v=[];nn=[]
for n in B['stem']: g,_=geo(int(n[22]));v.append(g[:,:3]);nn.append(g[:,3:6])
v=np.concatenate(v);nn=np.concatenate(nn);res['stem']=ao(v+0.03*nn,nn,16,.05);print('stem',res['stem'].mean(),time.time()-t0)
np.savez('/home/user/gd/ao.npz',**res)
