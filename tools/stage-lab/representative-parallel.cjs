"use strict";
const fs=require("node:fs"),path=require("node:path"),os=require("node:os"),crypto=require("node:crypto"),{Worker}=require("node:worker_threads");
const S=require("./representative-stages.cjs"),B=require("./game-bridge.cjs");
// Cache only complete passing stage measurements, with an exact engine/rules fingerprint.
function fingerprint(){const hash=crypto.createHash("sha256");hash.update(process.version);hash.update(S.learningRevision());const root=path.resolve(__dirname,"../..");for(const name of ["index.html","tools/stage-core.cjs","tools/verify-stages.cjs","tools/combat-memo.cjs","tools/stage-lab/STAGE_DESIGN_SPEC.md",...fs.readdirSync(__dirname).filter(n=>/\.cjs$/.test(n)&&!/^test-|^server\.|^publish-progress\./.test(n)).sort().map(n=>"tools/stage-lab/"+n)]){hash.update(name+"\0");hash.update(fs.readFileSync(path.join(root,name)));}return hash.digest("hex");}
function load(dir,key,fp){if(!dir)return null;try{const x=JSON.parse(fs.readFileSync(path.join(dir,key+".json"),"utf8"));const s=x.stage;if(x.fingerprint!==fp||s.key!==key||s.flags.length||s.runs.length!==7||s.best.result!=="won"||s.idle.result!=="lost"||s.idle.hp!==0||s.winCount<(key==="boss"?1:2)||s.best.hp/s.best.maxHp<.25||s.easiest>.85)return null;B.resolve(s.pack);return s;}catch{return null;}}
function save(dir,stage,fp){if(!dir||stage.flags.length)return;fs.mkdirSync(dir,{recursive:true});const f=path.join(dir,stage.key+".json"),tmp=f+"."+process.pid+".tmp";fs.writeFileSync(tmp,JSON.stringify({fingerprint:fp,stage}));fs.renameSync(tmp,f);}
function one(recipe,onProgress,neighbors=[]){return new Promise((resolve,reject)=>{const w=new Worker('const {parentPort,workerData}=require("node:worker_threads");try{const S=require(workerData.module);const s=S.buildStage(S.recipes.find(r=>r.key===workerData.key),e=>parentPort.postMessage({event:e}),workerData.neighbors);parentPort.postMessage({stage:s});}catch(e){parentPort.postMessage({error:String(e.stack||e)});}',{eval:true,workerData:{module:require.resolve("./representative-stages.cjs"),key:recipe.key,neighbors}});let settled=false;w.on("message",m=>{if(m.event)onProgress(m.event);if(m.error){settled=true;reject(Error(m.error));}if(m.stage){settled=true;resolve(m.stage);}});w.on("error",reject);w.on("exit",code=>{if(!settled)reject(Error("stage worker exited "+code));});});}
async function buildParallel(onProgress=()=>{},options={}){
 const fp=fingerprint(),dir=options.cacheDir??process.env.LAB_STAGE_CACHE_DIR??path.join(os.tmpdir(),"dumshot-lab-passing-cache"),limit=Math.max(1,Math.min(5,options.workers??S.recipes.length)),stages=new Array(S.recipes.length),pending=[];
 for(let i=0;i<S.recipes.length;i++){const recipe=S.recipes[i],s=load(dir,recipe.key,fp);if(s){stages[i]=s;onProgress({type:"stage-done",key:s.key,attempt:0,budget:recipe.key==="boss"?16:36,flags:[],best:s.best.result,winCount:s.winCount,reused:true});}else pending.push(i);}
 let next=0;await Promise.all(Array.from({length:Math.min(limit,pending.length)},async()=>{while(next<pending.length){const i=pending[next++];stages[i]=await one(S.recipes[i],onProgress);}}));
 // Recheck all 10 cross-stage comparisons, including cached designs. Similarity is never waived.
 // Repair conflicts using the same neighbor-aware search, but only for the later conflicting stage.
 let result=S.finalize(stages,onProgress);
 const conflicts=new Set(result.diversity.pairs.filter(p=>p.flags.includes("SIMILAR_STRUCTURE")||p.flags.includes("SIMILAR_PLAYBACK")).map(p=>Math.max(S.recipes.findIndex(r=>r.key===p.a),S.recipes.findIndex(r=>r.key===p.b))));
 for(const i of [...conflicts].sort((a,b)=>a-b)){if(i<0)continue;const neighbors=stages.filter((_,j)=>j!==i);stages[i]=await one(S.recipes[i],e=>onProgress({...e,repair:true}),neighbors);}
 if(conflicts.size){for(const s of stages)s.flags=s.flags.filter(f=>!f.startsWith("SIMILAR_TO_"));result=S.finalize(stages,onProgress);}
 for(const s of result.stages)save(dir,s,fp);
 return result;
}
module.exports={buildParallel,fingerprint,load,save};
