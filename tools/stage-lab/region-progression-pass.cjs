"use strict";
const copy=x=>JSON.parse(JSON.stringify(x));
function walk(C,L,E,blueprint,proposals,{policy="mixed",shopSeed=42,maxAttempts=2}={}){
 const known=new Map(proposals.filter(p=>p.draft).map(p=>[p.id,{p,d:p.draft,def:L.compile(p.draft).definition}]));
 const entries=new Map(blueprint.entries.map(e=>[e.id,e])),seen=new Map(),results=[],frontier=[];
 const s=C.blank();s.seed=blueprint.mapSeed;s.labEconomy=C.validateEconomy(known.get(blueprint.entry).d.progression.policy??C.economyPolicy);
 frontier.push({id:blueprint.entry,state:s,path:[],rng:shopSeed>>>0});
 function purchases(s){const out=[],buy=(kind,id,side)=>{const before=s.coins,ok=kind==="skill"?C.buySkill(s,id):C.buyWeapon(s,side,id,true);if(ok)out.push({kind,id,side,level:kind==="skill"?s.skills[id]:s.hands[side].owned[id],price:before-s.coins});return ok;};
 if(["skill","mixed"].includes(policy)){const priorities=["power","rapid","multi","armor","health","regen","crit","speed"];for(const id of priorities)if(s.shop?.offers.includes(id)&&buy("skill",id))break;}
 if(["weapon","mixed","shotgun","rifle","split"].includes(policy))for(let i=0;i<(policy==="mixed"?2:40);i++){const candidates=[0,1].map(side=>({side,id:policy==="shotgun"?"shotgun":policy==="rifle"?"rifle":policy==="split"||policy==="mixed"?(side===0?"shotgun":"rifle"):s.hands[side].equipped})).filter(x=>(s.hands[x.side].owned[x.id]||0)<s.labEconomy.weaponLevelCap&&C.weaponPrice(s,x.side,x.id)<=s.coins).sort((a,b)=>C.weaponPrice(s,a.side,a.id)-C.weaponPrice(s,b.side,b.id));const x=candidates[0];if(!x||!buy("weapon",x.id,x.side))break;}return out;}
 const success=new Set();
 while(frontier.length){const item=frontier.shift(),{id}=item;if(success.has(id)||(seen.get(id)??0)>=maxAttempts||!known.has(id))continue;
 const s=copy(item.state),{d,def}=known.get(id),node=C.node(s.seed,...id.split("-").map(Number));if(!C.pathOpen(s,node))continue;seen.set(id,(seen.get(id)??0)+1);
 const idle=L.idleDeathTest(d,def,s),rhythm=L.combatRhythm(d,def,s),row={id,displayId:entries.get(id).displayId,path:item.path,coins:s.coins,build:E.build(s),idle:idle.result,idleReason:idle.reason,answer:rhythm.result,hp:rhythm.hp,flags:rhythm.flags,passed:idle.passed&&rhythm.passed};results.push(row);
 // Carry forward only actual collision-free clears. A failed quality gate is still reported,
 // but does not falsely erase legal player progression after a real victory.
 const g=C.verificationStart(copy(s),id,def);let i=0,overlap=0;
 while(!g.result&&g.tick<(def.duration+45)*60){while(i+1<def.route.length&&def.route[i+1][0]<=g.tick)i++;g.targetX=def.route[i][1];g.targetY=def.route[i][2];C.step(g,C.TICK);if(C.blocked(g,g.x,g.y)||g.enemies.some(e=>C.blocked(g,e.x,e.y,e.type==="boss"?24:12)))overlap++;}
 if(g.result!=="won"||overlap||(def.bossEncounter?!g.bossKilled:g.escaped||g.kills!==def.spawns.length)){row.progressionBlocked=true;row.overlap=overlap;continue;}
 let rng=item.rng;const random=()=>{rng=(Math.imul(rng,1664525)+1013904223)>>>0;return rng/4294967296;};const old=C.stageData[id];C.stageData[id]=def;const before=s.coins;try{if(!C.finish(s,g,true,random)){row.progressionBlocked=true;continue;}}finally{if(old===undefined)delete C.stageData[id];else C.stageData[id]=old;}
 row.reward=s.coins-before;row.offers=s.shop?.offers??[];row.slot=copy(s.shop?.slot??null);row.purchases=purchases(s);row.after={coins:s.coins,build:E.build(s)};s.shop=null;s.discount=null;success.add(id);
 for(const next of entries.get(id).links)if(entries.has(next)&&!success.has(next)&&(seen.get(next)??0)<maxAttempts)frontier.push({id:next,state:copy(s),path:[...item.path,id],rng});
 }
 const untested=blueprint.entries.filter(e=>!seen.has(e.id)).map(e=>e.displayId);
 return {policy,shopSeed,results,untested,summary:{total:blueprint.entries.length,tested:seen.size,actualClears:success.size,attempts:results.length,qualityPassed:new Set(results.filter(r=>r.passed).map(r=>r.id)).size,upgradedTested:new Set(results.filter(r=>r.build.leftLevel>1||r.build.rightLevel>1||r.build.left!=="pistol"||r.build.right!=="pistol"||Object.values(r.build.skills).some(v=>v>0)).map(r=>r.id)).size},scope:"bounded reachable first-clear paths; actual slot rewards and legal purchases; not exhaustive regional certification"};
}
module.exports={walk};
if(require.main===module){const fs=require("node:fs"),path=require("node:path"),{loadCore}=require("../stage-core.cjs"),L=require("./lab-core.cjs"),E=require("./economy.cjs");const region=Number(process.argv[2]??1),seed=Number(process.argv[3]??42),policy=process.argv[4]??"mixed",shopSeed=Number(process.argv[5]??42),root=path.resolve(__dirname,"../.."),b=JSON.parse(fs.readFileSync(path.join(__dirname,"region-batches","region-"+region+"-seed-"+seed+".json"),"utf8")),p=JSON.parse(fs.readFileSync(path.join(root,"data","stage-drafts","region-"+region+"-v518-layout-proposals.json"),"utf8"));console.log(JSON.stringify(walk(loadCore(),L,E,b.blueprint,p.proposals,{policy,shopSeed}),null,2));}
