const {open}=require('./lib'),fs=require('fs');const OUT='/home/user/gd/raw';fs.mkdirSync(OUT,{recursive:true});
(async()=>{const {b,pg}=await open(900,1100);
await pg.exposeFunction('__save',(n,s)=>fs.writeFileSync(OUT+'/'+n,Buffer.from(s,'base64')));
const http=require('http');http.createServer((q,s)=>{s.setHeader('Access-Control-Allow-Origin','*');const c=[];q.on('data',d=>c.push(d));q.on('end',()=>{fs.appendFileSync(OUT+q.url,Buffer.concat(c));s.end('ok')})}).listen(8799);
await pg.exposeFunction('__xx',(n,s)=>fs.appendFileSync(OUT+'/'+n,Buffer.from(s,'base64')));
for(const f of fs.readdirSync(OUT))fs.unlinkSync(OUT+'/'+f);
const r=await pg.evaluate(async()=>{
 const T=THREE,p=JSON.parse(JSON.stringify(GAME.get().plants[1])),S=SIM.species(p.sp);let c=0;
 for(let i=0;i<4000;i++){p.seed=(i*0.61803398)%1;p.ph=null;p.sex='f';p.hermAt=null;PHENO.assign(p,S);const f=p.ph;if((f.mut||[]).length)continue;if(f.colour!=='green')continue;if(f.form.bud.frost<1.0||!['std','emerald','dark'].includes(f.form.leafTone)||!['tower','spear','chunky'].includes(f.form.bud.type)||f.form.leafMax<7)continue;if(c++===3)break;}
 p.health=100;p.mutHidden=false;p.slot=0;p.lit=true;
 const post=(n,u)=>fetch('http://localhost:8799/'+n,{method:'POST',body:u});const b64=u8=>{let s='';for(let i=0;i<u8.length;i+=32768)s+=String.fromCharCode.apply(null,u8.subarray(i,i+32768));return btoa(s)};
 const texN=new Map(),mats=new Map(),matL=[],meshes=[];let off=0;
 const tex=async t=>{if(!t||!t.image||!t.image.toDataURL)return null;if(!texN.has(t.image)){const n='t'+texN.size+'.png';texN.set(t.image,n);await __save(n,t.image.toDataURL('image/png').split(',')[1]);}return{f:texN.get(t.image),rep:[t.repeat.x,t.repeat.y],off:[t.offset.x,t.offset.y]};};
 const mat=async m=>{if(mats.has(m))return mats.get(m);const i=matL.length;mats.set(m,i);matL.push({type:m.type,color:m.color?m.color.toArray():[1,1,1],map:await tex(m.map),bump:await tex(m.bumpMap),bs:m.bumpScale||0,rough:m.roughness,metal:m.metalness,em:m.emissive?m.emissive.toArray():null,ei:m.emissiveIntensity,emap:await tex(m.emissiveMap),side:m.side,transp:m.transparent,op:m.opacity,at:m.alphaTest,sheen:m.sheen||0,under:m.userData.under||null,vc:m.vertexColors,blend:m.blending});return i;};
 const dump=async(root,tag)=>{root.updateMatrixWorld(true);const L=[];root.traverse(o=>{if((o.isMesh||o.isPoints)&&o.visible&&!o.userData.frost)L.push(o)});if(tag==='plant'){const f=[];root.traverse(o=>{if(o.isPoints&&o.userData.frost)f.push(o)});if(f.length)await mat(f[0].material);}
  for(const o of L){const g=o.geometry,A=g.attributes,n=A.position.count,F=new Float32Array(n*12),v=new T.Vector3(),nm=new T.Matrix3().getNormalMatrix(o.matrixWorld);
   for(let i=0;i<n;i++){v.fromBufferAttribute(A.position,i).applyMatrix4(o.matrixWorld);F[i*12]=v.x;F[i*12+1]=v.y;F[i*12+2]=v.z;if(A.normal){v.fromBufferAttribute(A.normal,i).applyMatrix3(nm).normalize();F[i*12+3]=v.x;F[i*12+4]=v.y;F[i*12+5]=v.z;}if(A.uv){F[i*12+6]=A.uv.getX(i);F[i*12+7]=A.uv.getY(i);}if(A.color){F[i*12+8]=A.color.getX(i);F[i*12+9]=A.color.getY(i);F[i*12+10]=A.color.getZ(i)}else F[i*12+8]=F[i*12+9]=F[i*12+10]=1;if(A.wph)F[i*12+11]=A.wph.getX(i);}
   const I=g.index?new Uint32Array(g.index.array):o.isPoints?new Uint32Array(0):Uint32Array.from({length:n},(_,i)=>i);
   await post('geo.bin',F);await post('geo.bin',I);
   meshes.push({tag,key:o.userData.key||'',pts:!!o.isPoints,mat:await mat(o.material),nv:n,ni:I.length,off,flip:o.matrixWorld.determinant()<0,cast:o.castShadow});off+=F.byteLength+I.byteLength;}};
 const y=SIM.potH(p)-1.5;
 window.__nofrost=true;window.__rec=[];const grp=PLANT3D.build(p,S,{hi:true,inspect:true});const rec=window.__rec;window.__rec=null;for(const q of rec){const g=new Map();let v=0,t=0;for(const i of q.items){g.set(i.geo,(g.get(i.geo)||0)+1);v+=i.geo.attributes.position.count;t+=(i.geo.index?i.geo.index.count:i.geo.attributes.position.count)/3}let sh=0;for(const x of g.values())if(x>4)sh+=x;console.log('#',q.key.slice(0,50),'items',q.items.length,'geos',g.size,'sharedItems',sh,'verts',v,'tris',t|0);}grp.position.y=y;await dump(grp,'plant');
 const gid=new Map(),geos=[],batches=[];let ib=[],ioff=0;
 const addG=g=>{const id=geos.length;gid.set(g,id);const A=g.attributes,n=A.position.count,V=new Float32Array(n*10);
    for(let k=0;k<n;k++){V[k*10]=A.position.getX(k);V[k*10+1]=A.position.getY(k);V[k*10+2]=A.position.getZ(k);V[k*10+3]=A.normal.getX(k);V[k*10+4]=A.normal.getY(k);V[k*10+5]=A.normal.getZ(k);if(A.uv){V[k*10+6]=A.uv.getX(k);V[k*10+7]=A.uv.getY(k);}V[k*10+8]=A.ao?A.ao.getX(k):1;V[k*10+9]=A.tf?A.tf.getX(k):(A.uv?A.uv.getY(k):0);}
    const I=g.index?new Uint32Array(g.index.array):Uint32Array.from({length:n},(_,i)=>i);if(g.type==='LatheGeometry'&&!g.userData.nOut&&g.userData.seal){const s=g.parameters.segments+1,h=n/s,W=V.slice(),mp=k=>(k%h)*s+Math.floor(k/h);for(let k=0;k<n;k++)V.set(W.subarray(k*10,k*10+10),mp(k)*10);for(let k=0;k<I.length;k++)I[k]=mp(I[k]);}ib.push(new Uint8Array(V.buffer),new Uint8Array(I.buffer));geos.push({nv:n,ni:I.length,off:ioff,nOut:g.userData.nOut||0});ioff+=V.byteLength+I.byteLength;return id;};
 for(const L of PLANT3D._x.mouths)L.forEach((g,i)=>{if(i>8)g.userData.seal=1;addG(g)});
 for(const q of rec){const N=q.items.length;if(!N)continue;
  if(/^pist/.test(q.key)){const F=new Float32Array(N*28);for(let i=0;i<N;i++){const it=q.items[i],A=it.geo.attributes.position,W=6,R=A.count/W;F[i*28]=R;F.set(it.tint.slice(0,3),i*28+1);for(let r=0;r<R&&r<8;r++){let x=0,y=0,z=0;for(let k=0;k<5;k++){x+=A.getX(r*W+k);y+=A.getY(r*W+k);z+=A.getZ(r*W+k)}F[i*28+4+r*3]=x/5;F[i*28+5+r*3]=y/5;F[i*28+6+r*3]=z/5;}}
   batches.push({key:q.key,pist:1,mat:await mat(q.mat),n:N,off:ioff});ib.push(new Uint8Array(F.buffer));ioff+=F.byteLength;continue;}const F=new Float32Array(N*24);
  for(let i=0;i<N;i++){const it=q.items[i],g=it.geo;let id=gid.get(g);if(id==null)id=addG(g);
   F.set(it.m.elements,i*24);const t=it.tint;F[i*24+16]=t[0];F[i*24+17]=t[1];F[i*24+18]=t[2];const u=t.length===6?3:0;F[i*24+19]=t[u];F[i*24+20]=t[u+1];F[i*24+21]=t[u+2];F[i*24+22]=id;F[i*24+23]=t.length;}
  batches.push({key:q.key,mat:await mat(q.mat),n:N,off:ioff});ib.push(new Uint8Array(F.buffer));ioff+=F.byteLength;}
 {const A=new Uint8Array(ioff);let q=0;for(const u of ib){A.set(u,q);q+=u.length}window.__A=A;}
 await post('inst.bin',__A);console.log('# inst',ioff);
 const pot=PLANT3D._x.potFor(p);await dump(pot,'pot');
 // the game's tent around this one plant
 const G=GAME.get();G.tent='t80';const pt=JSON.parse(JSON.stringify(p));pt.height=2;pt.stage='seedling';pt.stageH=30;pt.ageH=60;pt.nodes=1;G.plants=[pt];G.outdoor=false;G.hour=Math.floor(G.hour/24)*24+12;const cell=G.cells[0];cell.id=(EQUIPMENT.lights.find(l=>/bar/i.test(l.name)&&l.watts<500)||{}).id||cell.id;cell.height=165;cell.dim=70;cell.on=6;cell.hours=12;G.cells=[cell];G.gear={clipfan:true};G.C=null;
 const o={view:[[0,0]],keys:new Map([[pt.id,'x']]),G0:G,focus:null,anim:false,snap:true};let err='';
 try{PLANT3D.room(G,o,900,1100,1,0);}catch(e){err=e.stack}
 const X=PLANT3D._x.scenes();if(X.rstat)await dump(X.rstat,'tent');if(X.rdyn){X.rdyn.traverse(q=>0);await dump(X.rdyn,'dyn');}
 const lights=[];X.rscene.traverse(l=>{if(l.isLight)lights.push({t:l.type,c:l.color.toArray(),i:l.intensity,p:l.position.toArray(),tp:l.target&&l.target.position.toArray(),a:l.angle,pen:l.penumbra,d:l.distance,dec:l.decay,g:l.groundColor&&l.groundColor.toArray()})});
 const cam={p:X.rcam.position.toArray(),q:X.rcam.quaternion.toArray(),fov:X.rcam.fov};
 await __save('room.png',PLANT3D.room(G,o,900,1100,1,0).canvas.toDataURL('image/png').split(',')[1]);
 window.__p=p;
 return{err,light:cell.id,H:p.height,potH:SIM.potH(p),y0:y,geos,batches,seed:p.seed,name:S.name,mats:matL,meshes,lights,cam};});
fs.writeFileSync(OUT+'/meta.json',JSON.stringify(r));console.log(r.err,r.light,r.H,r.potH,r.seed,r.name);
for(const m of r.meshes)if(m.tag==='plant'||m.nv>3000)console.log(m.tag,m.key.slice(0,60),m.pts?'PTS':'',m.nv,m.ni/3,JSON.stringify(r.mats[m.mat]).slice(0,330));
console.log(r.meshes.length,JSON.stringify(r.lights),JSON.stringify(r.cam));
for(const q of r.batches){const s=new Set();}console.log('geos',r.geos.length,r.geos.reduce((a,g)=>a+g.nv,0));for(const q of r.batches)console.log(q.key.slice(0,70),q.n,JSON.stringify(r.mats[q.mat]).slice(0,260));fs.writeFileSync('/home/user/h/p.json',await pg.evaluate(()=>JSON.stringify(__p)));await b.close();process.exit(0);})();