"use strict";
const fs=require("node:fs"),path=require("node:path"),os=require("node:os"),crypto=require("node:crypto");
const copy=x=>JSON.parse(JSON.stringify(x)),digest=x=>crypto.createHash("sha256").update(typeof x==="string"?x:JSON.stringify(x)).digest("hex");
const atomic=(f,x)=>{fs.mkdirSync(path.dirname(f),{recursive:true});const tmp=f+"."+process.pid+"."+crypto.randomBytes(4).toString("hex")+".tmp";fs.writeFileSync(tmp,JSON.stringify(x));fs.renameSync(tmp,f);};
function open(key,revision,options={}){
 if(!/^[a-z0-9-]+$/.test(key))throw Error("invalid learning key");
 const root=options.dir??process.env.LAB_LEARNING_DIR??path.join(os.tmpdir(),"dumshot-lab-learning"),file=path.join(root,key+".json");
 let db;try{db=JSON.parse(fs.readFileSync(file,"utf8"));if(db.schema!==1||db.key!==key)db=null;}catch{}
 if(!db){let base;try{base=JSON.parse(fs.readFileSync(path.join(__dirname,"learning-baseline.json"),"utf8")).stages[key];}catch{}db={schema:1,key,actions:base?.actions??{},frontier:[],observations:[],baseline:base?.last??null};}
 db.actions??={};db.frontier??=[];db.observations??=[];db.policy??={};db.causal??={};const Meta=require("./self-improve.cjs");
 const statsKey=(reasons,action)=>reasons.slice().sort().join("+")+"|"+action;
 const shared={};try{for(const n of fs.readdirSync(root).filter(n=>/^[a-z0-9-]+\.json$/.test(n)&&n!==key+".json")){const other=JSON.parse(fs.readFileSync(path.join(root,n),"utf8"));if(other.schema!==1)continue;for(const [k,a] of Object.entries(other.actions??{})){const t=shared[k]??={n:0,improved:0,passed:0,delta:0};for(const f of Object.keys(t))t[f]+=Number(a[f]??0);}}}catch{}
 function preference(reasons,action){const k=statsKey(reasons,action),score=a=>!a?0:(a.improved-a.n*.5+a.passed*2+a.delta*.25)/(a.n+3);return score(db.actions[k])+.25*score(shared[k])+Meta.rank(db.policy,reasons,action);}
 function causalPreference(why,action){const v=db.causal[revision+"|"+why.kind+"|"+action.replace(/^meta:/,"")];return v?(v.improved+v.passed*2-v.regressed*1.2+v.gain)/(v.n+2):0;}
 function variants(reasons,parent,proposals){return Meta.variants(db.policy,reasons,parent,proposals);}
 function seeds(){return db.frontier.slice(0,3).map(x=>copy(x.design));}
 function lookup(identity){const row=db.observations.find(x=>x.revision===revision&&x.identity===identity);if(!row)return null;try{const x=JSON.parse(fs.readFileSync(path.join(root,"measurements",revision,identity+".json"),"utf8"));return x.identity===identity&&x.revision===revision?x.evaluation:null;}catch{return null;}}
 function failure(identity){return db.observations.find(x=>x.revision===revision&&x.identity===identity&&x.flags?.some(f=>f!=="SIMILAR"))??null;}
 function measure(identity,evaluation){atomic(path.join(root,"measurements",revision,identity+".json"),{identity,revision,evaluation});}
 function learn({node,record,evaluation,parent}){
  const identity=evaluation.measurementIdentity;if(!identity||evaluation.reusedEvaluation)return;
  const existing=db.observations.some(x=>x.revision===revision&&x.identity===identity);if(existing)return;
  db.observations.push({revision,identity,action:record.action,flags:record.qualityReasons,score:record.score,hp:record.bestHp,wins:record.winCount,idle:record.idle,diagnosis:record.diagnosis??null,repairOutcome:record.repairOutcome??null,diagnostic:{idleRemaining:record.diagnostic?.idleRemaining?.slice(0,8)??[],bestDamageWindows:record.diagnostic?.bestDamageWindows??[],lostRoutes:record.diagnostic?.lostRoutes}});
  db.observations=db.observations.slice(-384);
  if(record.repairOutcome&&parent?.diagnosis){const k=revision+"|"+parent.diagnosis.kind+"|"+record.action.replace(/^meta:/,""),v=db.causal[k]??={n:0,improved:0,regressed:0,passed:0,gain:0};const o=record.repairOutcome;v.n++;v.improved+=+!!o.improved;v.regressed+=+!o.improved;v.passed+=+!record.qualityReasons.length;v.gain+=Math.max(-1,Math.min(1,(o.before-o.after))); }
  // Retain current-revision cause experience separately from stale engine results.
  db.causal=Object.fromEntries(Object.entries(db.causal).slice(-256));
  if(parent){Meta.update(db.policy,parent,record);const k=statsKey(parent.qualityReasons??[],record.action),a=db.actions[k]??={n:0,improved:0,passed:0,delta:0};a.n++;a.improved+=+(record.score>parent.score);a.passed+=+(!record.qualityReasons.length);a.delta+=Math.max(-1,Math.min(1,(record.score-parent.score)/100000));}
  const candidate={design:copy(node.design),identity,revision,score:record.score,flags:record.qualityReasons,action:record.action};
  // Keep the best measured designs as hypotheses across engine changes; never treat stale measurements as proof.
  db.frontier=[...db.frontier.filter(x=>x.identity!==identity),candidate].sort((a,b)=>Number(b.revision===revision)-Number(a.revision===revision)||a.flags.length-b.flags.length||b.score-a.score).slice(0,3);
  db.last={at:new Date().toISOString(),revision,flags:record.qualityReasons,action:record.action};
  atomic(file,db);
 }
 return {preference,causalPreference,variants,seeds,lookup,failure,measure,learn,summary:()=>({known:db.observations.length,contexts:Object.keys(db.actions).length,frontier:db.frontier.length,policyRevisions:Object.values(db.policy).reduce((n,p)=>n+p.revision,0),policyModes:Object.fromEntries(Object.entries(db.policy).map(([k,p])=>[k,p.mode]))})};
}
module.exports={open,digest};
