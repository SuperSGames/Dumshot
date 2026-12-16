'use strict';
const A=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {loadCore}=require('../stage-core.cjs');
const pin='fd3a115f4a3c1ae7ceb0049e338435f295f7b4b0',sha=x=>crypto.createHash('sha256').update(x).digest('hex');
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function classify(direct,detour,exit){
 if(direct.length<61||detour.length<61||!exit)return 'insufficient-data';
 const a=direct[0],b=detour[0];
 if(!['tick','arena','d','x','y','kills','hp'].every(k=>a[k]===b[k]))return 'prefix-mismatch';
 if(a.tick<a.arena||[...direct,...detour,exit].some(r=>r.d!==a.d))return 'outside-locked-camera';
 if(a.y<630||direct.slice(1,61).some(r=>r.targetY>=a.y-70))return 'no-directed-pressure';
 if(direct.some(r=>dist(a,r)>6))return 'no-stationary-contact';
 return exit.y<a.y-120&&Math.abs(exit.x-a.x)>26&&exit.hp>0?'detour':'unresolved';
}
function readRuntime(file,root){
 const html=fs.readFileSync(file,'utf8');
 A.equal(crypto.createHash('sha1').update('blob '+Buffer.byteLength(html)+'\0').update(html).digest('hex'),pin);
 const files=[...html.matchAll(/<script src="\/(assets\/lab\/region-catalog-506-v1\/[A-Za-z0-9_-]+\.js)"\s*><\/script>/g)].map(m=>m[1]);
 A.equal(files.length,6);A.equal(new Set(files).size,6);
 const prefix='(globalThis.DumshotCatalog506??=[]).push(...', global=Object.getOwnPropertyDescriptor(globalThis,'DumshotCatalog506');
 const parts=files.map(f=>{const x=fs.readFileSync(path.resolve(root,f)),r=x.toString('utf8').trimEnd();A(r.startsWith(prefix)&&r.endsWith(');'));return {sha:sha(x),rows:JSON.parse(r.slice(prefix.length,-2))};});
 let C;
 try{
  Object.defineProperty(globalThis,'DumshotCatalog506',{configurable:true,writable:true,value:parts.flatMap(r=>r.rows)});
  C=loadCore(html);A.equal(C.version,'5.44');A(C.playtestHasCatalog);
 }finally{delete globalThis.DumshotCatalog506;if(global)Object.defineProperty(globalThis,'DumshotCatalog506',global);}
 return {C,catalog:parts.map((r,i)=>[files[i],r.sha])};
}
const take=g=>({tick:g.tick,arena:g.arenaTick,d:g.distance,x:g.x,y:g.y,hp:g.hp,kills:g.kills,targetX:g.targetX,targetY:g.targetY,result:g.result??null,coins:g.earned});
function tape(t,lo,hi){
 A(Array.isArray(t)&&t.length>0&&t[0][0]===lo);
 let prev=lo-1;
 for(const r of t){
  A(r.length===3&&r.every(Number.isFinite));
  const [time,x,y]=r;A(Number.isSafeInteger(time)&&time>prev&&time<hi&&x>=12&&x<=402&&y>=12&&y<=668);prev=time;
 }
}
function branch(C,n,w,suffix,end){
 const s=structuredClone(w.state);A.equal(s.seed,w.seed);A(C.selectable(s,n),'not an attained stage');
 const g=C.start(s,'stage',n);A(g);g.labNoFX=true;A.equal(C.fingerprint(g.definition),w.fingerprint);
 const inputs=w.prefix.concat(suffix);let i=0;const observed=[];
 while(!g.result&&g.tick<end){
  if(g.tick>=w.split)observed.push(take(g));
  if(inputs[i]?.[0]===g.tick)[,g.targetX,g.targetY]=inputs[i++];
  C.step(g,C.TICK);
 }
 const finish=take(g);observed.push(finish);return {observed,finish};
}
function main([html,assets,input,out]){
 A(html&&assets&&input&&out,'Usage: node tools/stage-lab/late-detour.cjs EXACT_HTML ASSET_ROOT WITNESS.json NEW_RECEIPT.json');
 A(!fs.existsSync(out),'will not overwrite existing output');const raw=fs.readFileSync(input),w=JSON.parse(raw);
 A.equal(w.source,pin);A(Number.isSafeInteger(w.seed));A(Number.isSafeInteger(w.split)&&w.split>=61&&w.split<=10000);
 const {C,catalog}=readRuntime(html,assets);
 A.deepEqual(w.catalog,catalog,'exact catalog required');
 const n=C.atlasGrow(w.seed,180,0,18).items.find(r=>r.n.id===w.id)?.n;A(n);
 A(Number.isSafeInteger(w.exit)&&w.exit>=w.split+60&&w.exit<w.end&&w.end<=w.split+1000);
 tape(w.prefix,0,w.split);tape(w.direct,w.split,w.end);tape(w.detour,w.split,w.end);
 const started=Date.now(),base=branch(C,n,w,w.direct,w.end),back=branch(C,n,w,w.detour,w.end);
 for(const [k,v] of Object.entries(w.start))A.equal(base.observed[0]?.[k],v,'prefix does not match witness');
 const at=back.observed.find(r=>r.tick===w.exit);
 const decision=classify(base.observed.slice(0,61),back.observed.slice(0,61),at);
 const receipt={source:pin,catalog,tool:sha(fs.readFileSync(__filename)),loader:sha(fs.readFileSync(require.resolve('../stage-core.cjs'))),witness:sha(raw),id:w.id,label:n.displayId,fingerprint:w.fingerprint,replays:2,elapsedMs:Date.now()-started,decision,start:base.observed[0],direct:base.finish,detourAtExit:at,detour:back.finish};
 fs.writeFileSync(out,JSON.stringify(receipt,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(receipt));return receipt;
}
module.exports={classify,readRuntime};
if(require.main===module)main(process.argv.slice(2));
