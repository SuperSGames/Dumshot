'use strict';
const fs=require('node:fs'),p=require('node:path'),A=require('node:assert/strict'),crypto=require('node:crypto'),{performance}=require('node:perf_hooks');
const {loadCore,root}=require('../stage-core.cjs');
let base,B,catalog;
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
function initialize(file,assetRoot){
 base=fs.readFileSync(file,'utf8');
 A.equal(hash(base),'d16683bb19a0803e9f96993772ef0d7e5ddd2dace8f6f03f9db6d624970b47c5','untested HTML: no outputs written');
 const names=[...base.matchAll(/<script src="\/(assets\/lab\/region-catalog-506-v1\/[A-Za-z0-9_-]+\.js)"\s*><\/script>/g)].map(m=>m[1]);
 A.equal(names.length,6);A.equal(new Set(names).size,6);
 const prefix='(globalThis.DumshotCatalog506??=[]).push(...';
 catalog=names.map(name=>{
  const raw=fs.readFileSync(p.join(assetRoot,name)),s=raw.toString('utf8').trimEnd();
  A(s.startsWith(prefix)&&s.endsWith(');'),'unknown catalog format');
  const rows=JSON.parse(s.slice(prefix.length,-2));
  return {name,rows,sha:hash(raw)};
 });
 B=core(base);
}
function core(html){
 const prev=Object.getOwnPropertyDescriptor(globalThis,'DumshotCatalog506');
 try{
  Object.defineProperty(globalThis,'DumshotCatalog506',{configurable:true,writable:true,value:catalog.flatMap(x=>x.rows)});
  const C=loadCore(html);A(C.playtestHasCatalog);return C;
 }finally{delete globalThis.DumshotCatalog506;if(prev)Object.defineProperty(globalThis,'DumshotCatalog506',prev);}
}
const once=(s,a,v)=>{A.equal(s.split(a).length,2,a.slice(0,85));return s.replace(a,()=>v);};
function pack(ids,version=false){
 A.equal(new Set(ids).size,ids.length);A(ids.every(id=>id!=='1-1'&&B.stageData[id]&&!B.stageData[id].design?.normalPropExit));
 let h=once(base,'if(!introRead(g)||g.labNoFX)return;\n    const queue=g.introDebris??=[];', "if((!introRead(g)&&g.definition?.design?.normalPropExit!==1)||g.labNoFX)return;\n    const queue=g.introDebris??=[];");
 const rows=ids.map(id=>{const d=B.stageData[id],v={...d,design:{...d.design,normalPropExit:1}};return [id,B.fingerprint(d),B.fingerprint(v)];});
 const anchor='  delete globalThis.DumshotCatalog506;';
 h=once(h,anchor,anchor+'\n  for(const [id,before,after] of '+JSON.stringify(rows)+'){\n   if(fingerprint(stageData[id])!==before)continue;\n   const d={...stageData[id],design:{...stageData[id].design,normalPropExit:1}};\n   if(fingerprint(d)===after){stageData[id]=d;labPreviewFingerprints[id]=after;}\n  }');
 if(version)h=once(h,'  const version="5.43";','  const version="5.44";');
 return h;
}
function instrument(s){
 const key='  function introDebris(g,kind,o){';
 return once(s,key,key+'\n    g.labPropDamage?.push({kind,o,at:g.tick});');
}
function classify(kind,rect,damage,phase){
 if(!damage)return phase?'existing-phase-exit':'unexplained-removal';
 if(!['barrel','turret_base'].includes(kind))return 'unexplained-removal';
 return rect.x<414&&rect.x+rect.w>0&&rect.y<680&&rect.y+rect.h>0?'visible-destruction':'offscreen-destruction';
}
function validate(before,after){
 const out=[],strip=r=>r.changes.map(({debris,...v})=>v);
 if(before.state!==after.state||JSON.stringify(strip(before))!==JSON.stringify(strip(after)))out.push('gameplay-drift');
 if(before.result!=='won'||after.result!=='won')out.push('not-paired-win');
 if(before.changes.concat(after.changes).some(r=>r.why==='unexplained-removal'))out.push('unexplained-removal');
 const newVisible=after.changes.filter(x=>x.why==='visible-destruction');
 if(!newVisible.length||newVisible.some(x=>!x.debris)||before.changes.some(x=>x.why==='visible-destruction'&&x.debris))out.push('missing-visible-remnant');
 return out;
}
const kos=o=>o.kind+'@'+o.col+','+o.row;
function run(C,id,mode='route'){
 const d=C.stageData[id],s=C.blank();s.seed=50;
 const g=C.verificationStart(s,id,d),probe=[];g.labPropDamage=probe;g.trace=[];
 const all=crypto.createHash('sha256'),changes=[];
 let i=0,props=new Map(g.obstacles.map(o=>[kos(o),o])),seen=0;
 while(!g.result&&g.tick<3800){
  if(mode==='route'){while(d.route[i+1]&&d.route[i+1][0]<=g.tick)i++;[,g.targetX,g.targetY]=d.route[i];}
  C.step(g,C.TICK);
  const keys=new Map(g.obstacles.map(o=>[kos(o),o])),fresh=probe.slice(seen);seen=probe.length;
  const fromDamage=(r,o)=>r.at===g.tick&&r.o.col===o.col&&r.o.row===o.row&&(o.kind==='barrel'?r.kind==='barrel':o.kind==='turret_base'&&r.kind==='turret');
  for(const [key,o] of props)if(!keys.has(key)){
   const k={kind:o.kind,id:key,tick:g.tick,why:classify(o.kind,C.obstacleRect(g,o),fresh.some(r=>fromDamage(r,o))),debris:(g.introDebris??[]).some(r=>fromDamage(r,o))};changes.push(k);
  }
  props=keys;
  const snapshot=[g.result,g.tick,g.hp,g.earned,g.kills,g.x,g.y,g.escaped,g.barrelBlasts,g.barrelKills,g.lureState&&Object.entries(g.lureState).map(([k,v])=>[k,v.openUntil,v.used]),[...keys.keys()],
    g.turrets.map(t=>[t.id,t.hp,t.warning,t.nextTick]),g.enemies.map(e=>[e.uid,e.x,e.y,e.hp]),g.hostile.map(e=>[e.id,e.x,e.y,e.life])];
  all.update(JSON.stringify(snapshot));
 }
 all.update(JSON.stringify(g.trace));
 return {result:g.result??'timeout',hp:g.hp,coins:g.earned,kills:g.kills,tick:g.tick,state:all.digest('hex'),changes};
}
function main(args=process.argv.slice(2)){
 const [out,...rest]=args;
 A(out,'Usage: node tools/stage-lab/prop-receipts.cjs NEW_OUT_DIR --html EXACT_V543.html --assets ROOT DISPLAY_ID ...');
 let file=p.join(root,'index.html'),assetRoot=root;const labels=[];
 for(let i=0;i<rest.length;i++){
  if(rest[i]==='--html'||rest[i]==='--assets'){
   const opt=rest[i];A(rest[i+1]&&!rest[i+1].startsWith('--'),'missing '+opt+' value');
   if(opt==='--html')file=rest[++i];else assetRoot=rest[++i];
  }else{A(/^\d+-\d+$/.test(rest[i]),'unknown display id');labels.push(rest[i]);}
 }
 A(labels.length&&new Set(labels).size===labels.length,'specify distinct display IDs');
 initialize(file,assetRoot);
 for(const name of ['index.html','engine-evidence.json'])A(!fs.existsSync(p.join(out,name)),'choose a new output directory');

 const atlas=B.atlasGrow(50,180,0,18).items.map(r=>r.n);A.equal(atlas.length,506);
 const tm=performance.now();const ids=labels.map(l=>{const n=atlas.find(n=>n.displayId===l);A(n,l);return n.id;});
 const A0=core(instrument(base)),A1=core(instrument(pack(ids))),R=[];
 for(const id of ids){
  const start=performance.now(),a=run(A0,id),b=run(A1,id),oldIdle=run(A0,id,'idle'),newIdle=run(A1,id,'idle');
  const why=validate(a,b);if(oldIdle.state!==newIdle.state)why.push('idle-drift');
  const r={id,label:atlas.find(n=>n.id===id).displayId,why,a,b,oldIdle,newIdle,ms:Math.round(performance.now()-start)};R.push(r);
  console.log(r.label,why.join(',')||'candidate',r.ms,a.result,b.result,b.changes.filter(v=>v.why==='visible-destruction').length);
 }
 const accepted=R.filter(x=>!x.why.length).map(x=>x.id);
 const cand=pack(accepted,true),C=core(cand);A.equal(C.version,'5.44');
 for(const [id,d] of Object.entries(B.stageData)){
  const next=structuredClone(C.stageData[id]);if(accepted.includes(id)){A.equal(next.design.normalPropExit,1);delete next.design.normalPropExit;}
  A.deepEqual(next,d,id);
 }
 A.deepEqual(C.economyPolicy,B.economyPolicy);
 fs.mkdirSync(out,{recursive:true});
 if(accepted.length)fs.writeFileSync(p.join(out,'index.html'),cand,{flag:'wx'});
 fs.writeFileSync(p.join(out,'engine-evidence.json'),JSON.stringify({source:hash(base),catalog:catalog.map(x=>[x.name,x.sha]),loader:hash(fs.readFileSync(require.resolve('../stage-core.cjs'))),algorithm:hash(fs.readFileSync(__filename)),candidate:accepted.length?hash(cand):null,accepted,R,ms:Math.round(performance.now()-tm)},null,1),{flag:'wx'});
}
module.exports={pack,instrument,run,validate,classify,initialize,main};
if(require.main===module)main();
