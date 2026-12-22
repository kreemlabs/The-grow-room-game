const {open}=require('./lib'),fs=require('fs');(async()=>{const {b,pg}=await open(900,1100);
await pg.evaluate(p=>{window.__p=JSON.parse(p)},fs.readFileSync('/home/user/h/p.json','utf8'));
// reference shots of the same plant in the web game
await pg.evaluate(()=>{const d=document.getElementById('shot');PLANT3D.inspectOpen(d,__p,SIM.species(__p.sp),()=>{});});
for(const[k,v]of Object.entries({whole:[0.6,0.16,1.0,0.5],buds:[1.3,0.3,0.33,0.86],macro:[1.3,0.2,0.12,0.9]})){await pg.evaluate(v=>PLANT3D.inspectView(...v,false),v);await pg.waitForTimeout(2500);await pg.screenshot({path:`/tmp/shots/web_${k}.png`,timeout:180000});}

await b.close();})();