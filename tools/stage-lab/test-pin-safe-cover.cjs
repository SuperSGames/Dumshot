"use strict";
const assert=require("node:assert/strict"),L=require("./lab-core.cjs"),P=require("./design-priors.cjs"),Q=require("./candidate-policy.cjs"),R=require("./region-batch.cjs").factory(L);
const b=R.init({mapSeed:50});
function recipe(s){const pr=P.select(s,0,[]);return {pr,input:{...s.settings,tuning:pr.tuning,seed:s.settings.seed}};}
function create(s,enabled){const {pr,input}=recipe(s),d=L.draftCandidate({...input,...(enabled?{pinSafeCover:true}:{})}),w=d.waves.find(w=>w.screenPattern);if(w&&pr.cadence&&pr.damageFactor){w.cooldown=pr.cadence;w.damageFactor=pr.damageFactor;}P.transferTiming(d,pr);return d;}
function placement(d,others=[]){const c=L.compile(d),sp=L.spawnQuality(c.definition),den=L.densityQuality(d,c.definition),composition=L.requiredComposition(d,c.definition);
 const flags=[...c.unsupported,...sp.flags,...den.flags,...composition];return {passed:!flags.length&&sp.passed&&den.passed,flags};}
for(const id of ["1-3","1-8","1-9","1-11","1-14","1-16","1-21","1-23","1-19"]){
 const s=b.stages.find(x=>x.displayId===id),old=create(s,false),safe=create(s,true);
 assert(placement(old).passed);assert(placement(safe).passed);
 for(const k of ["id","displayId","tier","duration","difficulty","pattern","terrain","progression","tuning","turrets","criteria","rewards"])assert.deepEqual(safe[k],old[k],id+" plan "+k);
 assert.deepEqual(safe.waves.map(w=>[w.type,w.count,w.screenPattern]),old.waves.map(w=>[w.type,w.count,w.screenPattern]),id+" population");
 assert(!safe.obstacles.some(o=>o.col<=2&&o.col+(L.OBSTACLES[o.kind]??1)>2),id+" center");
 if(["stone","asphalt"].includes(s.settings.terrain))assert.deepEqual(safe,old,id+" already-safe street recipe changed");
}
console.log("Nine actual recipes preserve plan and encounter population; four street controls exactly unchanged");
function mocked({drift=100,altPass=true,altAllPass=true,terrain="grass",variant=0,baselinePass=false,duplicate=false}={}){
 const stage={id:"mock",tier:1,duration:30,difficulty:3,attempts:0,settings:{seed:123,terrain}},calls={raw:[],trace:0,route:0,repair:0,exact:0};
 const engine={
  draftCandidate:i=>{calls.raw.push(!!i.pinSafeCover);return {...i,duration:30,terrain,obstacles:[{col:i.pinSafeCover?1:2,row:-5,kind:"crate"}],waves:[],route:[[0,207,460]]};},
  previewIdle:(d,scenario)=>{if(scenario){assert.deepEqual(scenario,{seed:1,mode:"real-no-input",minimum:false});calls.exact++;}return d.pinSafeCover||baselinePass?{passed:d.pinSafeCover?(scenario?altPass:altAllPass&&altPass):true,reason:altPass&&altAllPass?null:"MONSTER_STUCK"}:{passed:false,reason:"MONSTER_STUCK",seed:1,mode:"real-no-input"};},
  previewCameraTrace:()=>{calls.trace++;return {passed:false,reason:"MONSTER_STUCK",camera:{maxDrift:drift}};},
  previewRoute:d=>{assert(d.pinSafeCover||baselinePass,"must not route a failed exact candidate");calls.route++;return {...d,route:[[0,207,460],[60,250,400]]};},
  repairCombatCandidate:()=>{calls.repair++;return null;},
  previewMargin:()=>50,similarities:d=>duplicate&&d.pinSafeCover?[{score:.9}]:[]
 };
 const row=Q.propose(engine,stage,variant,[],()=>({passed:true}),{profiles:[]});
 return {row,calls};
}
let x=mocked();assert.equal(x.row.strategy,"pin-safe-redesign");assert(x.row.pinTrial.accepted);assert.equal(x.row.pinTrial.maxDrift,100);assert.deepEqual(x.calls.raw,[false,true]);assert.equal(x.calls.trace,1);assert.equal(x.calls.exact,1);assert.equal(x.calls.route,1);assert.equal(x.calls.repair,0);
x=mocked({altPass:false});assert.notEqual(x.row.strategy,"pin-safe-redesign");assert.equal(x.calls.route,0);assert.equal(x.calls.repair,1);
x=mocked({altPass:true,altAllPass:false});assert.notEqual(x.row.strategy,"pin-safe-redesign");assert.equal(x.calls.exact,1);assert.equal(x.calls.route,0);assert.equal(x.calls.repair,1);
x=mocked({drift:10});assert.deepEqual(x.calls.raw,[false]);assert.equal(x.calls.route,0);assert.equal(x.calls.trace,1);
x=mocked({terrain:"stone"});assert.equal(x.calls.trace,0);assert.deepEqual(x.calls.raw,[false]);
x=mocked({variant:1});assert.equal(x.calls.trace,0);assert.deepEqual(x.calls.raw,[false]);
x=mocked({baselinePass:true});assert.equal(x.calls.trace,0);assert.equal(x.calls.route,1);
x=mocked({duplicate:true});assert.notEqual(x.row.strategy,"pin-safe-redesign");assert.equal(x.calls.route,0);
console.log("Measured one-alternate selection, exact replay, no route before idle, duplication, fallback, unaffected controls passed");

const trial={method:"pin-safe-redesign",flags:["MONSTER_STUCK"],accepted:true};
const route={method:"alternate-route",flags:["INPUT_SENSITIVE"],accepted:true};
const stageWith=(pinTrial,revisionTrial,passed)=>({lastChoice:{key:Q.revision+"/initial/unknown/learned-0",pinTrial,revisionTrial,passed},local:{passed}});
const outcomes=Q.trialOutcomes([
 stageWith(trial,trial,true),
 stageWith({...trial,accepted:false},route,true),
 stageWith(trial,route,false)
]);
assert.deepEqual(outcomes["regular/pin-safe-redesign/MONSTER_STUCK"],{attempts:3,wins:1});
assert.deepEqual(outcomes["regular/alternate-route/INPUT_SENSITIVE"],{attempts:2,wins:1});
console.log("Independent pin and route outcome accounting, exact deduplication and verified wins passed");
