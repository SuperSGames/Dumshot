'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{createHash}=require('node:crypto'),{spawnSync}=require('node:child_process');
const {loadCore,root}=require('../stage-core.cjs');
const {run}=require('./playcheck.cjs');
const cli=path.join(__dirname,'playcheck-compare.cjs'),work=fs.mkdtempSync(path.join(os.tmpdir(),'dumshot-compare-test-'));
const put=(p,x)=>fs.writeFileSync(p,JSON.stringify(x,null,2)+'\n');
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const assets=[...html.matchAll(/<script src="\/(assets\/lab\/region-catalog-506-v1\/[^"]+)"/g)].map(x=>x[1]);
const rows=assets.flatMap(p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8').trimEnd().slice('(globalThis.DumshotCatalog506??=[]).push(...'.length,-2)));
globalThis.DumshotCatalog506=rows;
let C;try{C=loadCore(html);}finally{delete globalThis.DumshotCatalog506;}
assert.ok(C.playtestHasCatalog);
const save=path.join(work,'fixture.json'),locked=path.join(work,'locked.json'),plan=path.join(work,'plan.json'),pkg=path.join(work,'target.json'),base=path.join(work,'base.json'),cand=path.join(work,'candidate.json');
function invoke({candidate=cand,live=base,limits=[1,1]}={}){
 const r=spawnSync(process.execPath,[cli,plan,pkg,live,candidate,...limits.map(String)],{encoding:'utf8'});
 return {code:r.status,error:r.stderr,data:r.status===0?JSON.parse(r.stdout):null};
}
try{
 const a=C.atlasGrow(50,0,0,2),r=a.regions[1],n=r.start.n,stage=n.displayId;
 const from=r.gates.flatMap(g=>g.links).find(id=>a.byId.get(id)?.n.chapter===1);
 const raw=C.blank();raw.seed=50;raw.coins=298765;put(locked,raw);
 // Synthetic unit fixture only; the CLI itself must never grant access to either save.
 raw.cleared=[from];put(save,raw);assert.ok(C.start(structuredClone(raw),'stage',n));
 const d=C.stageData[n.id],one=structuredClone(d),two=structuredClone(d);
 one.spawns.splice(one.spawns.findIndex(x=>x[1]==='walker'),1);
 two.spawns.splice(two.spawns.findIndex(x=>x[1]==='runner'),1);
 const candidate=definition=>({schema:1,stage,id:n.id,beforeSha256:hash(d),candidateSha256:hash(definition),definition});
 const jobs=[{stage,save:'bank',input:'authored',maxTicks:90},{stage,save:'bank',input:'idle',maxTicks:90},{stage,save:'closed',input:'idle',maxTicks:60}];
 const spec={schema:1,saves:{bank:'fixture.json',closed:'locked.json'},jobs};
 put(plan,spec);put(pkg,candidate(one));
 const bytes=fs.readFileSync(save,'utf8');
 const prior=run(plan,base,3);assert.equal(prior.simulated,2);assert.equal(prior.rows[2].value.result,'not-reachable');
 const baselineBytes=fs.readFileSync(base,'utf8');
 const first=invoke();assert.equal(first.code,0,first.error);
 assert.deepEqual([first.data.live.reused,first.data.live.simulated,first.data.candidate.simulated,first.data.pending],[3,0,1,2]);
 assert.deepEqual(first.data.pairs[0].outcome,{live:'bounded-open',candidate:'bounded-open'});
 assert.equal(first.data.pairs[0].delta.scheduled,-1,"Comparison must use the actual changed definition");
 assert.equal(first.data.pairs[0].delta.ticks,0);
 const full=invoke({limits:[0,2]});assert.equal(full.code,0,full.error);
 assert.deepEqual([full.data.live.reused,full.data.live.simulated,full.data.candidate.reused,full.data.candidate.simulated,full.data.pending],[3,0,1,1,0]);
 assert.deepEqual(full.data.pairs[2].outcome,{live:'not-reachable',candidate:'not-reachable'});
 assert.equal(full.data.pairs[2].delta,null);
 const repeat=invoke({limits:[0,1]});assert.equal(repeat.code,0,repeat.error);
 assert.deepEqual([repeat.data.live.simulated,repeat.data.candidate.simulated],[0,0]);
 const candidateBytes=fs.readFileSync(cand,'utf8');
 put(pkg,candidate(two));
 const mismatch=invoke();assert.notEqual(mismatch.code,0);assert.match(mismatch.error,/different inputs/);
 assert.equal(fs.readFileSync(cand,'utf8'),candidateBytes);
 const second=invoke({candidate:path.join(work,'candidate-2.json'),limits:[0,1]});assert.equal(second.code,0,second.error);
 assert.deepEqual([second.data.live.reused,second.data.live.simulated,second.data.candidate.simulated],[3,0,1]);
 assert.notEqual(second.data.candidate.engine,full.data.candidate.engine);
 assert.equal(second.data.live.engine,full.data.live.engine);
 const wrong=structuredClone(one);wrong.route[0][1]=206;put(pkg,candidate(wrong));
 const wrongRoute=invoke();assert.notEqual(wrongRoute.code,0);assert.match(wrongRoute.error,/protected fields/);
 put(pkg,{...candidate(one),candidateSha256:'0'.repeat(64)});
 const wrongDigest=invoke();assert.notEqual(wrongDigest.code,0);assert.match(wrongDigest.error,/candidate checksum/);
 put(pkg,{...candidate(one),beforeSha256:'0'.repeat(64)});
 const stale=invoke();assert.notEqual(stale.code,0);assert.match(stale.error,/live definition changed/);
 put(pkg,{...candidate(one),id:rows.find(x=>x[0]!==n.id)[0]});
 const alien=invoke();assert.notEqual(alien.code,0);
 assert.equal(fs.readFileSync(base,'utf8'),baselineBytes);
 assert.equal(fs.readFileSync(save,'utf8'),bytes);
 assert.ok(!JSON.stringify(full.data).includes('298765')&&!JSON.stringify(full.data).includes(work));
 console.log('Candidate A/B CLI: old live checkpoint reused, caps independent, changed definition runs, no unlock, zero duplicate, changed candidate and stale/invalid anchors rejected.');
}finally{fs.rmSync(work,{recursive:true,force:true});}
