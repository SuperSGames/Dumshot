"use strict";
const http=require("node:http"),fs=require("node:fs"),path=require("node:path");
const L=require("./lab-core.cjs"),R=require("./region-batch.cjs").factory(L);
const root=path.resolve(__dirname,"../.."),draftDir=path.join(__dirname,"drafts"),bridge=require("./game-bridge.cjs"),crypto=require("node:crypto");
const previews=new Map();function addPreview(pack){const html=bridge.buildPreview(pack),token=crypto.randomBytes(18).toString("hex");while(previews.size>=4)previews.delete(previews.keys().next().value);previews.set(token,{html,expires:Date.now()+3600000});return {url:"/game-preview/"+token,expiresIn:3600};}
const catalog=()=>Object.fromEntries(["TYPES","FORMATIONS","MOTIONS","TURRETS","FIRE","THEMES","PATTERNS","OBSTACLES","LIMITS"].map(k=>[k,L[k]]));
function list(){if(!fs.existsSync(draftDir))return [];return fs.readdirSync(draftDir).filter(n=>/^[1-9][0-9]*-[0-4]-r[1-9][0-9]*\.json$/.test(n)).sort();}
function fileName(n){if(typeof n!=="string"||!/^[1-9][0-9]*-[0-4]-r[1-9][0-9]*\.json$/.test(n))throw Error("invalid draft filename");return path.join(draftDir,n);}
function read(n){return JSON.parse(fs.readFileSync(fileName(n),"utf8"));}
function save(d){const q=L.mandatoryGate(d);if(!q.passed)throw Error("필수 검증 탈락: "+q.flags.join(", "));if(!Number.isInteger(d.revision)||d.revision<1||d.revision>9999)throw Error("invalid revision");fs.mkdirSync(draftDir,{recursive:true});const n=d.id+"-r"+d.revision+".json";fs.writeFileSync(fileName(n),JSON.stringify(d,null,2)+"\n",{flag:"wx"});return {name:n};}
function duplicates(d){const s=L.signature(d),out=[];for(const n of list()){try{const other=read(n);if(other.id!==d.id&&L.signature(other)===s)out.push(n);}catch{}}return out;}
const policyFile=path.join(draftDir,"economy-policy.json");
function getPolicy(){return fs.existsSync(policyFile)?L.policyPreview(JSON.parse(fs.readFileSync(policyFile,"utf8"))).policy:L.growthCatalog().policy;}
function savePolicy(policy){const p=L.policyPreview(policy).policy;fs.mkdirSync(draftDir,{recursive:true});const tmp=policyFile+".tmp";fs.writeFileSync(tmp,JSON.stringify(p,null,2)+"\n");fs.renameSync(tmp,policyFile);return p;}
function settingsWithPolicy(p){return {...p,progression:{...(p.progression??{}),policy:p.progression?.policy??getPolicy()}};}
const batchDir=path.join(__dirname,"region-batches");
function batchFile(p){const region=Number(p.region??1),seed=Number(p.mapSeed??42);if(!Number.isInteger(region)||region<1||region>100||!Number.isInteger(seed)||seed<0||seed>2147483647)throw Error("invalid region/map seed");return path.join(batchDir,"region-"+region+"-seed-"+seed+".json");}
function checkpoint(f,b){fs.mkdirSync(batchDir,{recursive:true});fs.writeFileSync(f+".tmp",JSON.stringify(b,null,2)+"\n");fs.renameSync(f+".tmp",f);}
function regionCommand(p){const f=batchFile(p);let b=fs.existsSync(f)?JSON.parse(fs.readFileSync(f,"utf8")):null;
 if(p.action==="start"){if(b&&(b.schema!==3||b.productionRevision!==522)){fs.renameSync(f,f+".pre-v522-"+Date.now());b=null;}if(!b){const region=Number(p.region??1);const priorDrafts=r=>{const prior=batchFile({...p,region:r});if(!fs.existsSync(prior))throw Error("이전 지역 제작부터 완료하세요");return R.exportBundle(JSON.parse(fs.readFileSync(prior,"utf8"))).stages.map(s=>s.draft);};b=R.init({...p,policy:getPolicy(),previous:region>1?priorDrafts(region-1):[],older:region>2?priorDrafts(region-2):[]});
   const saved=path.join(root,"data","stage-drafts");if(fs.existsSync(saved))for(const name of fs.readdirSync(saved).filter(x=>/^[1-9][0-9]*-[0-4]-lab-v516-candidate\.json$/.test(x)).sort()){try{const q=JSON.parse(fs.readFileSync(path.join(saved,name),"utf8"));if(q.screen?.passed&&q.draft)R.adoptCandidate(b,q.draft);}catch(e){console.warn("candidate import:",name,e.message);}}
   checkpoint(f,b);}
   // Import tested encounters even into an existing incomplete checkpoint. They still face every gate.
   if(b.region===1&&b.mapSeed===42&&b.phase!=="COMPLETE"&&!b.hordeSeed522Imported){
    const seedFile=path.join(root,"data","stage-drafts","1-1-horde-v522-seed.json");
    if(fs.existsSync(seedFile)){const q=JSON.parse(fs.readFileSync(seedFile,"utf8"));const s=b.stages.find(x=>x.id===q.draft.id);if(s&&!s.local?.passed){
     const d=q.draft;d.progression={...d.progression,policy:b.policy,mapSeed:b.mapSeed};
     L.compile(d);s.seedCandidate=d;s.prototype={draft:d,next:0,limit:36};s.attempts=Math.min(s.attempts,b.budget-1);s.history.push({phase:"IMPORT",action:"REUSE_TESTED_HORDE_LAYOUT"});b.phase="BUILD";b.blocker=null;
    }b.hordeSeed522Imported=true;checkpoint(f,b);}
   }if(R.upgradeAudit(b))checkpoint(f,b);return R.summary(b);}
 if(!b)throw Error("region batch has not been started");
 if(b.productionRevision!==522)throw Error("최신 제작 규칙으로 시작/불러오기 실행 필요");
 if(p.action==="status")return R.summary(b);
 if(p.action==="step"){const r=R.step(b);checkpoint(f,b);return r;}
 if(p.action==="extend"){const r=R.extend(b,Number(p.more??100));checkpoint(f,b);return r;}
 if(p.action==="recycle"){const r=R.recycle(b);checkpoint(f,b);return r;}
 if(p.action==="export")return R.exportBundle(b);
 throw Error("invalid batch action");
}
// Keep long running representative analysis off the HTTP thread so live status stays responsive.
const representative=require("./representative-stages.cjs");
const {Worker}=require("node:worker_threads");
let repWorker=null,repResult=null,repStatus={state:"idle",stages:[],startedAt:null,endedAt:null,error:null};
function representativeStatus(){const rows=repStatus.stages,finished=rows.filter(x=>x.state==="done").length,passed=rows.filter(x=>x.state==="done"&&!x.flags.length).length;
 return {...repStatus,finished,passed,total:5,attempts:rows.reduce((n,x)=>n+x.attempt,0),budget:rows.reduce((n,x)=>n+x.budget,0),qualityPercent:passed*20,progressPercent:repStatus.state==="done"?100:Math.min(99,Math.floor(100*(rows.reduce((n,x)=>n+(x.state==="done"?1:x.state==="running"?x.attempt/x.budget:0),0)/6+(repStatus.state==="diversity"?0.1:0))))};}
function startRepresentative(){
 if(repWorker||repResult)return representativeStatus();
 repStatus={state:"running",startedAt:new Date().toISOString(),endedAt:null,error:null,stages:representative.recipes.map(x=>({key:x.key,name:x.name,state:"pending",attempt:0,budget:x.key==="boss"?1:36,flags:[],best:null,winCount:0,last:null}))};
 const source='const {parentPort,workerData}=require("node:worker_threads");(async()=>{try{const R=require(workerData);const result=await R.buildParallel(event=>parentPort.postMessage({event}));parentPort.postMessage({result});}catch(e){parentPort.postMessage({error:String(e.stack||e)});}})();';
 let worker;try{worker=new Worker(source,{eval:true,workerData:require.resolve("./representative-parallel.cjs")});}catch(e){repStatus.state="error";repStatus.error=e.message;repStatus.endedAt=new Date().toISOString();return representativeStatus();}
 repWorker=worker;
 const fail=error=>{if(repWorker!==worker)return;repWorker=null;repStatus.state="error";repStatus.error=String(error);repStatus.endedAt=new Date().toISOString();};
 worker.on("message",m=>{if(repWorker!==worker)return;if(m.error){fail(m.error);return;}
  if(m.result){repResult=m.result;for(const row of repStatus.stages){const stage=repResult.stages.find(x=>x.key===row.key);Object.assign(row,{state:"done",flags:stage.flags,best:stage.best.result,winCount:stage.winCount,attempt:row.reused?0:stage.search.attempted});}repStatus.state="done";repStatus.endedAt=new Date().toISOString();repWorker=null;return;}
  const e=m.event;if(!e)return;if(e.type==="diversity"){repStatus.state="diversity";return;}
  const row=repStatus.stages.find(x=>x.key===e.key);if(!row)return;if(e.type==="stage-start"){row.state="running";row.attempt=0;row.budget=e.budget;if(e.repair)repStatus.state="running";}
  if(e.type==="attempt"){row.attempt=e.attempt;row.last={action:e.record.action,reason:e.record.reason,qualityReasons:e.record.qualityReasons??[],error:e.record.error??null,best:e.record.best,winCount:e.record.winCount};}
  if(e.type==="stage-done")Object.assign(row,{state:"done",attempt:e.attempt,flags:e.flags,best:e.best,winCount:e.winCount,reused:!!e.reused});
 });
 worker.on("error",e=>fail(e.message));worker.on("exit",code=>{if(repWorker===worker)fail("worker exited before result: "+code);});
 return representativeStatus();
}
function representativeResult(){if(repWorker)throw Error("대표판 검수 진행 중");return repResult??representative.build();}
function dispatch(endpoint,p){
 if(endpoint==="catalog")return catalog();
 if(endpoint==="researchcatalog")return L.researchCatalog();
 if(endpoint==="representativestart")return startRepresentative();
 if(endpoint==="representativestatus")return representativeStatus();
 if(endpoint==="representativestages")return representative.list(representativeResult());
 if(endpoint==="representativepack")return representative.get(p.key,representativeResult()).pack;
 if(endpoint==="representativepreview")return addPreview(representative.get(p.key,representativeResult()).pack);
 if(endpoint==="gamepack")return bridge.makePack(p.draft,p.timeline??{},p.mode??"primary");
 if(endpoint==="gamepreview")return addPreview(p.pack??bridge.makePack(p.draft,p.timeline??{},p.mode??"primary"));
 if(endpoint==="researchaudit")return L.researchAudit(p.draft,p.options??{});
 if(endpoint==="researchtimelineplan")return L.researchTimelinePlan(p.draft);
 if(endpoint==="researchdiversity")return L.researchDiversity(p.draft,p.options??{});
 if(endpoint==="researchstagediversity"){
  const source=p.source??"region";let entries=[];
  if(source==="region"){const f=batchFile(p);if(!fs.existsSync(f))throw Error("지역 체크포인트 없음 — 제작 또는 불러오기부터");const b=JSON.parse(fs.readFileSync(f,"utf8"));entries=b.stages.map(x=>({id:x.id,displayId:x.displayId,source:"region",status:x.strict?.passed?"QUALIFIED":x.growth?.passed?"GROWTH_PASSED":x.local?.passed?"LOCAL_ONLY":"PENDING",draft:x.draft??null}));}
  else if(source==="saved"){const latest=new Map();for(const n of list()){const m=/^(.+)-r(\d+)\.json$/.exec(n),old=latest.get(m[1]);if(!old||Number(m[2])>old.revision)latest.set(m[1],{name:n,revision:Number(m[2])});}entries=[...latest.values()].map(x=>({draft:read(x.name),source:"saved",status:"saved draft"}));}
  else if(source==="import"){if(!Array.isArray(p.drafts)||p.drafts.length>32)throw Error("최대 32개 초안 JSON");entries=p.drafts.map(x=>({draft:x,source:"import",status:"unverified"}));}
  else if(source==="candidates"){const count=Number(p.count??12);if(!Number.isInteger(count)||count<2||count>32)throw Error("2..32 candidates");for(let i=0;i<count;i++){try{const d=L.draftCandidate({...p.draft,seed:(p.draft.seed+i)%2147483648,attempt:(p.draft.attempt+i)%100,authoredRoute:p.draft.route});entries.push({draft:d,source:"candidate",status:"not saved"});}catch(e){entries.push({id:"candidate-"+i,source:"candidate",status:"generation error: "+e.message,draft:null});}}}
  else throw Error("invalid diversity source");
  if(entries.length>32)throw Error("32개 초과 — 지역 단위 또는 선택 JSON으로 분석하세요");
  return {...L.researchStageDiversity(entries,p.options??{}),source};
 }
 if(endpoint==="regionbatch")return regionCommand(p);
 if(endpoint==="editorseed")return L.draftCandidate(settingsWithPolicy({displayId:"1-1",seed:42,duration:34,difficulty:3,turretCount:1}));
 if(endpoint==="list")return list();
 if(endpoint==="load")return read(p.name);
 if(endpoint==="save")return save(p.draft);
 if(endpoint==="generate")return L.newDraft(settingsWithPolicy(p));
 if(endpoint==="policyget")return getPolicy();
 if(endpoint==="policysave")return savePolicy(p.policy);
 if(endpoint==="compile")return L.compile(p.draft);
 if(endpoint==="verify"){const report=L.assess(p.draft),dupes=duplicates(p.draft),similar=L.similarities(p.draft,list().flatMap(n=>{try{const d=read(n);L.compile(d);return [d];}catch{return [];}})),near=similar.filter(q=>q.score>=.85);return {...report,similar,duplicates:[...dupes,...near.map(q=>"유사 공략 "+q.id+" "+Math.round(q.score*100)+"%")],qualityPassed:report.qualityPassed&&!dupes.length&&!near.length,status:dupes.length||near.length?"DUPLICATE":report.status};}
 if(endpoint==="replay")return L.replay(p.draft,p.route,p.mode??"primary");
 if(endpoint==="solver")return L.solverAudit(p.draft,p.mode??"minimum",p.level??"deep");
 if(endpoint==="curve")return L.curve(p.draft,p.trials??100);
 if(endpoint==="audit")return L.audit(p.draft,p.route);
 if(endpoint==="precision")return L.precisionAudit(p.draft,p.full!==false);
 if(endpoint==="reaction")return L.reactionAudit(p.draft);
 if(endpoint==="rhythmpreview"){const prep=L.playtestPrepare(p.draft);return require("./experience.cjs").rhythmPreview(prep.id,prep.definition,prep.state,p.draft.experience);}
 if(endpoint==="experience")return L.experienceAudit(p.draft);
 if(endpoint==="investment")return L.investmentAudit(p.draft,p.options??{});
 if(endpoint==="pacingrepair")return L.pacingRepair(p.draft);
 if(endpoint==="playtestprepare")return L.playtestPrepare(p.draft,p.mode);
 if(endpoint==="playtestreview")return L.playtestReview(p.draft,p.mode,p.route,p.stopTick,p.claimed);
 if(endpoint==="corridor")return L.corridorAudit(p.draft,p.budget??96);
 if(endpoint==="similarity")return L.similarities(p.draft,list().flatMap(n=>{try{const d=read(n);L.compile(d);return [d];}catch{return [];}}));
 if(endpoint==="rewardaudit")return L.rewardAudit(p.draft,p.options??{});
 if(endpoint==="spatial")return L.spatialAudit(p.draft,p.radius??48);
 if(endpoint==="growthprecision")return L.growthPrecision(p.draft);
 if(endpoint==="refine")return L.refineDraft(p.draft,p.budget??36);
 if(endpoint==="economy")return L.economyQuote(p.draft);
 if(endpoint==="growth")return L.growthCompare(p.draft);
 if(endpoint==="growthcatalog")return L.growthCatalog();
 if(endpoint==="policypreview")return L.policyPreview(p.policy);
 if(endpoint==="endlesstest")return L.endlessTest(p.policy,p.runs);
 if(endpoint==="search")return L.search(settingsWithPolicy(p.settings),p.attempts);
 throw Error("unknown endpoint");
}
const staticFiles=new Map([["/","index.html"],["/app.js","app.js"],["/style.css","style.css"],["/playtest.js","playtest.js"],["/research-v3.js","research-v3.js"],["/research-feel.js","research-feel.js"]]);
const assets=new Set(["/assets/obstacles/obstacles_1x1_3x3.png","/assets/obstacles/obstacles_2x1_3x2.png","/assets/obstacles/attack_turrets_3x3.png","/assets/terrain/dumshot_terrain_72_runtime.png","/assets/effects/muzzle_flash_2x2.png","/assets/effects/fx_blood_clean.png","/assets/effects/fx_hit_clean.png","/assets/effects/fx_death_clean.png","/assets/effects/fx_critical_clean.png","/assets/effects/enemy_orb.png","/assets/weapons/dumshot_weapons_angular_6x6.png"]);
function respond(res,status,data){res.writeHead(status,{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"});res.end(JSON.stringify(data));}
function handler(req,res){const host=String(req.headers.host||"");if(!/^(localhost|127\.0\.0\.1)(:[0-9]+)?$/.test(host))return respond(res,403,{error:"local only"});const u=new URL(req.url,"http://localhost");if(req.method==="GET"&&/^\/game-preview\/[a-f0-9]{36}$/.test(u.pathname)){const key=u.pathname.split("/").at(-1),p=previews.get(key);if(!p||p.expires<Date.now()){previews.delete(key);return respond(res,404,{error:"preview expired; open again from Lab"});}res.writeHead(200,{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"});res.end(p.html);return;}if(req.method==="GET"&&u.pathname.startsWith("/assets/")&&!assets.has(u.pathname)){try{const f=fs.realpathSync(path.join(root,decodeURIComponent(u.pathname).slice(1))),base=fs.realpathSync(path.join(root,"assets"))+path.sep,types={".png":"image/png",".webp":"image/webp",".jpg":"image/jpeg",".jpeg":"image/jpeg",".json":"application/json",".woff":"font/woff",".woff2":"font/woff2",".ttf":"font/ttf",".mp3":"audio/mpeg",".ogg":"audio/ogg",".wav":"audio/wav"},type=types[path.extname(f).toLowerCase()];if(!f.startsWith(base)||!type||!fs.statSync(f).isFile())return respond(res,404,{error:"asset unavailable"});res.writeHead(200,{"Content-Type":type,"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"});fs.createReadStream(f).pipe(res);}catch{respond(res,404,{error:"asset unavailable"});}return;}if(req.method==="GET"&&u.pathname==="/game-core.js"){try{const html=fs.readFileSync(path.join(root,"index.html"),"utf8"),src=html.split("<script>")[1].split("})();(function mount(C)")[0]+"})();";res.writeHead(200,{"Content-Type":"text/javascript; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"});res.end(src);}catch(e){respond(res,500,{error:e.message});}return;}if(req.method==="GET"&&(staticFiles.has(u.pathname)||assets.has(u.pathname))){const f=staticFiles.has(u.pathname)?path.join(__dirname,staticFiles.get(u.pathname)):path.join(root,u.pathname.slice(1));try{const b=fs.readFileSync(f),ext=path.extname(f);res.writeHead(200,{"Content-Type":{".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".png":"image/png"}[ext],"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"});res.end(b);}catch{respond(res,404,{error:"file missing"});}return;}
 if(req.method!=="POST"||!/^\/api\/[a-z]+$/.test(u.pathname))return respond(res,404,{error:"not found"});
 if(req.headers.origin&&req.headers.origin!=="http://"+host)return respond(res,403,{error:"same origin only"});
 if(!String(req.headers["content-type"]||"").startsWith("application/json"))return respond(res,415,{error:"JSON required"});
 let body="",tooLarge=false;req.setEncoding("utf8");req.on("data",s=>{if(tooLarge)return;body+=s;if(Buffer.byteLength(body)>1024*1024){tooLarge=true;respond(res,413,{error:"body too large"});}});req.on("end",()=>{if(tooLarge)return;try{respond(res,200,dispatch(u.pathname.slice(5),JSON.parse(body||"{}")));}catch(e){respond(res,400,{error:e.message});}});
}
if(require.main===module){const port=Number(process.argv[2]||8787);if(!Number.isInteger(port)||port<1024||port>65535)throw Error("invalid port");http.createServer(handler).listen(port,"127.0.0.1",()=>console.log("Dumshot Stage Lab: http://127.0.0.1:"+port));}
module.exports={dispatch,handler};
