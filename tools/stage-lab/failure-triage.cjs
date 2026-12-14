"use strict";

// Cheap, deterministic triage. This is deliberately independent of the
// combat engine so workers can classify failures before spending another
// full replay on a repair candidate.
const RULES=[
  [/STUCK|BLOCKED|OVERLAP|SPAWN|CROWD|ENTRY_|CORRIDOR/i,"navigation",["repair-crowd","repair-entry"]],
  [/IDLE_CLEAR|IDLE_TIMEOUT|IDLE_SURVIVED|SIMPLE_ROUTE|NO_ESSENTIAL_ACTION/i,"pressure",["repair-pressure","repair-terminal"]],
  [/INPUT|DODGE|PRECISION|HP_MARGIN|ANSWER|PLAYTEST/i,"playability",["repair-window","repair-telegraph"]],
  [/RHYTHM|SPARSE|QUIET/i,"rhythm",["repair-tempo","repair-contrast"]],
  [/DUPLICATE|SIMILAR/i,"diversity",["repair-diversity"]]
];
function triage(flags=[],detail={}){
 detail??={};
 const list=[...new Set(flags.map(String))];
 const hit=RULES.find(([re])=>list.some(f=>re.test(f)));
 const evidence=detail.evidence??detail.witness??{};
 const source=Object.entries(evidence.damageByCause??{}).sort((a,b)=>(b[1]?.amount??0)-(a[1]?.amount??0))[0];
 return {family:hit?.[1]??"design",flags:list,cause:source?.[0]??(list.some(f=>/IDLE_CLEAR|IDLE_TIMEOUT|IDLE_SURVIVED/.test(f))?"idle-survivor":"unattributed"),strategies:hit?.[2]??["repair-design"],witness:detail.witness??null};
}
function nextStrategy(diagnosis,tried=[]){
 const used=new Set(tried);return diagnosis.strategies.find(x=>!used.has(x))??null;
}
if(require.main===module){
 const assert=require("node:assert/strict"),d=triage(["MONSTER_STUCK"],{witness:{tick:4}});
 assert.equal(d.family,"navigation");assert.equal(nextStrategy(d,[]),"repair-crowd");assert.equal(nextStrategy(d,["repair-crowd","repair-entry"]),null);
 assert.equal(triage(["IDLE_CLEAR"]).family,"pressure");
 assert.equal(triage(["ALL_KILLS_PLAYTEST_FAILED"],{idle:[]}).cause,"unattributed");
 console.log("Failure triage regression passed");
}
module.exports={triage,nextStrategy};
