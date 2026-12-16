'use strict';
const A=require('node:assert/strict');
const window=60,eps=1e-6;
function classify(rows){
 if(rows.length<window)return {result:'insufficient-samples'};
 const sample=rows.slice(0,window);
 for(let i=0;i<window;i++){
  const r=sample[i];
  A(['tick','arena','d0','d','x0','x','y','targetY','spent','capacity'].every(k=>Number.isFinite(r[k]))&&r.spent>=0&&r.capacity>0,'invalid scroll sample');
  A(Number.isSafeInteger(r.tick)&&Number.isSafeInteger(r.arena)&&(!i||r.tick===sample[i-1].tick+1),'consecutive ticks required');
 }
 const detail=(result,fields={})=>({result,tick:sample[0].tick,through:sample.at(-1).tick,...fields});
 if(sample.some(r=>r.tick>=r.arena))return detail('arena-locked');
 if(sample.some(r=>Math.abs(r.d-r.d0)>eps||Math.abs(r.d-sample[0].d)>eps))return detail('camera-advances');
 if(sample.some(r=>r.y<660||r.targetY>=r.y-70))return detail('no-upward-input');
 let direction=0,reversals=0,spent=0;
 for(const r of sample){
  const dx=r.x-r.x0,sign=Math.abs(dx)<eps?0:Math.sign(dx);
  if(sign&&direction&&sign!==direction)reversals++;
  if(sign)direction=sign;
  if(r.spent+eps>=r.capacity)spent++;
 }
 const xs=sample.flatMap(r=>[r.x0,r.x]),span=Math.max(...xs)-Math.min(...xs);
 return detail(reversals>=20&&span<=12&&spent>=48?'bottom-scroll-pin':'bottom-scroll-hold',{reversals,span,fullBudgetTicks:spent});
}
module.exports={classify};
function main([html,assets,input,out]){
 const fs=require('node:fs'),crypto=require('node:crypto'),runtime=require('./late-detour.cjs');
 const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
 A(html&&assets&&input&&out,'Usage: node tools/stage-lab/scroll-pin.cjs EXACT_HTML ASSET_ROOT ATTAINED_TAPE.json NEW_RECEIPT.json');
 A(!fs.existsSync(out),'will not overwrite output');
 const raw=fs.readFileSync(input),w=JSON.parse(raw);
 const {C,catalog}=runtime.readRuntime(html,assets);
 const h=fs.readFileSync(html);A.equal(w.source,crypto.createHash('sha1').update('blob '+h.length+'\0').update(h).digest('hex'));
 A.deepEqual(w.catalog,catalog,'exact catalog required');A.equal(w.seed,w.state.seed);
 const n=C.atlasGrow(w.seed,180,0,18).items.find(x=>x.n.id===w.id)?.n;
 A(n&&C.selectable(w.state,n),'attained stage required');
 const g=C.start(structuredClone(w.state),'stage',n);
 A(g&&C.fingerprint(g.definition)===w.fingerprint,'compiled stage mismatch');g.labNoFX=true;
 let i=0,prev=-1,samples=[],held=null,pin=null,started=Date.now();
 A(Array.isArray(w.tape)&&w.tape[0][0]===0,'tape must start at 0');
 for(const row of w.tape){
  A(row.length===3&&row.every(Number.isFinite)&&Number.isSafeInteger(row[0])&&row[0]>prev&&row[0]<=10000&&row[1]>=12&&row[1]<=402&&row[2]>=12&&row[2]<=668,'invalid replay tape');
  prev=row[0];
 }
 while(!g.result&&g.tick<g.arenaTick-1&&g.tick<=prev){
  if(w.tape[i]?.[0]===g.tick)[,g.targetX,g.targetY]=w.tape[i++];
  const x0=g.x,d0=g.distance,targetY=g.targetY,capacity=g.stats.speed*C.TICK;
  C.step(g,C.TICK);
  if(g.y<660||targetY>=g.y-70||Math.abs(g.distance-d0)>eps){samples=[];continue;}
  samples.push({tick:g.tick,arena:g.arenaTick,x0,d0,d:g.distance,x:g.x,y:g.y,targetY,capacity,spent:Math.max(0,capacity-g.moveBudget)});
  if(samples.length>window)samples.shift();
  if(samples.length===window){const r=classify(samples);held??=r;if(r.result==='bottom-scroll-pin'){pin=r;break;}}
 }
 const receipt={source:w.source,catalog,fingerprint:w.fingerprint,id:w.id,label:n.displayId,tool:sha(fs.readFileSync(__filename)),runtime:sha(fs.readFileSync(require.resolve('./late-detour.cjs'))),loader:sha(fs.readFileSync(require.resolve('../stage-core.cjs'))),witness:sha(raw),replays:1,elapsedMs:Date.now()-started,decision:pin??held??{result:'not-observed'},sample:pin?samples:undefined,last:{tick:g.tick,d:g.distance,hp:g.hp,kills:g.kills,result:g.result??null}};
 fs.writeFileSync(out,JSON.stringify(receipt,null,2)+'\n',{flag:'wx'});
 console.log(JSON.stringify({...receipt,sample:undefined}));return receipt;
}
if(require.main===module)main(process.argv.slice(2));
