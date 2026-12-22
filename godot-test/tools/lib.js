const { chromium } = require('playwright'); const fs=require('fs');
exports.open = async (W=700,H=900) => {
  const save = fs.readFileSync('/home/user/h/save.json','utf8');
  const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport:{width:W,height:H} });
  pg.on('pageerror', e=>console.log('ERR',e.message)); pg.on('console',m=>{ if(m.type()==='log'&&m.text().startsWith('#'))console.log(m.text()); });
  await pg.addInitScript(s=>{ window.__noCel=true;window.__noMini=true;
    Object.defineProperty(navigator,'deviceMemory',{get:()=>8});Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>8});
    localStorage.setItem('growroom.save.v4',s);sessionStorage.setItem('growroom.enter','1');let r=777;Math.random=()=>(r=(r*16807)%2147483647)/2147483647;
    window.__scenes=[]; let v; Object.defineProperty(window,'THREE',{configurable:true,get:()=>v,set:x=>{v=x;} });
    addEventListener('DOMContentLoaded',()=>{}); }, save);
  await pg.route('**/js/plant3d.js*', async r=>{ let t=fs.readFileSync('/home/user/v140/js/plant3d.js','utf8');
    for(const [a,b] of [['INSP && !(LOWMEM || COARSE_DEVICE) ? 4 : 3','3'],['LOWMEM || COARSE_DEVICE ? 15 : 20','15'],['LEAF_HD ? 24 : 8','LEAF_HD ? 18 : 8'],['LEAF_HD ? 44 : 16','LEAF_HD ? 32 : 16']]){if(!t.includes(a))throw a;t=t.replace(a,b)} t=t.replace('window.PLANT3D = { ok: true,','window.PLANT3D = { ok: true, _x:{ setS:v=>{ROOM_BUDGET_SCALE=v}, layoutOf, mouths:[[...mouthHi,...sealHi],[...mouthMid,...sealMid],[...mouthLo,...sealLo]], scenes:()=>({rscene,iscene,rcam,icam,rstat,rdyn,igrp}), build, WIND, potFor, col3 },'); t=t.replace('const geo = merge(b.items);','if (window.__rec) { window.__rec.push({ key, mat: b.mat, items: b.items }); continue; } const geo = merge(b.items);'); r.fulfill({contentType:'application/javascript',body:t}); });
  await pg.goto('http://localhost:8765/index.html',{timeout:180000}); await pg.waitForTimeout(3000);
  await pg.evaluate(()=>{const d=document.createElement('div');d.id='shot';d.style.cssText='position:fixed;inset:0;z-index:99999;background:#000';document.body.appendChild(d);});
  return {b,pg};
};
