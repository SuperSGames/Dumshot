"use strict";
const assert=require("node:assert/strict"),L=require("./lab-core.cjs"),B=require("./game-bridge.cjs"),{dispatch}=require("./server.cjs");
const d=dispatch("editorseed",{}),before=JSON.stringify(d),timeline={profiles:{movement:{type:"all",speedFactor:.85},formation:{members:2,layout:"line",swayAmplitude:0},bossDesign:{type:"tank",soloEnabled:false},barrage:{source:"turret",cycles:2},objectDesign:{trigger:"either",chainDelay:12},weaponDesign:{left:{pierce:1},right:{enabled:false}},feelDesign:{general:{visual:false,audio:false}}}};
const fs=require("node:fs"),vm=require("node:vm"),path=require("node:path"),{root}=require("../stage-core.cjs");
const indexPath=path.join(root,"index.html"),source=fs.readFileSync(indexPath,"utf8");
const modernBoot='saveKey="dumshot-region-one-fun-preview-1-seed50",read=()=>{let x;try{x=C.migrate(JSON.parse(playtestStorage.getItem(saveKey)))}catch{x=C.blank()}if(labPreview)x.seed=50;return x},persist=()=>{try{playtestStorage.setItem(saveKey,JSON.stringify(s))}catch{}};';
const oldBoot='saveKey=labPreview?"dumshot-lab-preview-522":"dumshot-v010",read=()=>{let x;try{x=C.migrate(JSON.parse(localStorage.getItem(saveKey)))}catch{x=C.blank()}if(labPreview)x.seed=42;return x},persist=()=>{try{localStorage.setItem(saveKey,JSON.stringify(s))}catch{}};';
const currentIsModern=source.includes(modernBoot);
const localWrapper=' const playtestStorage={getItem(key){return window.localStorage.getItem("dumshot-region1-test-v2:"+key)},setItem(key,value){window.localStorage.setItem("dumshot-region1-test-v2:"+key,value)}};\n';
const toLegacy=raw=>raw.replace(localWrapper,"").replace(modernBoot,oldBoot).replaceAll("playtestStorage.","localStorage.").replace(" · 랩 스테이지 체험판"," · LAB 13판").replace('go(s.shop?(s.shop.resultPending?"result":"shop"):"map");','go(s.shop?(s.shop.resultPending?"result":"shop"):"home");');
const toModern=raw=>raw.replace(oldBoot,modernBoot).replaceAll("localStorage.","playtestStorage.").replace("(function mount(C){","(function mount(C){\n"+localWrapper).replace(" · LAB 13판"," · 랩 스테이지 체험판").replace('go(s.shop?(s.shop.resultPending?"result":"shop"):"home");','go(s.shop?(s.shop.resultPending?"result":"shop"):"map");');
function withIndex(raw,fn){
 const read=fs.readFileSync;fs.readFileSync=(p,...opts)=>p===indexPath?raw:read(p,...opts);
 try{return fn();}finally{fs.readFileSync=read;}
}
const compile=raw=>withIndex(raw,()=>B.buildPreview(B.makePack(d)));
for(const [title,raw,boot] of [["modern",currentIsModern?source:toModern(source),modernBoot],["legacy",currentIsModern?toLegacy(source):source,oldBoot]]){
 assert.ok(raw.includes(boot));
 const output=compile(raw);
 assert.ok(output.includes('s.shop=null;go("home");'),title);
 assert.ok(output.includes(' · LAB 설계 검수 (미인증)'),title);
 const mount=output.split("(function mount(C){")[1];
 const prefsCode=mount.match(/function readPrefs\(\)[^\n]+|function savePrefs\(\)[^\n]+/g);
 assert.equal(prefsCode.length,2);
 const prefsKey=mount.match(/const prefsKey=[^;]+;/)[0];
 const traces=[];
 const realStorage=new Proxy({},{get(_,key){traces.push(key);throw new Error("site storage touched: "+key);}});
 const initializer=mount.split(' let fiveBattle=')[0].split(' const money=')[0].replace(/let s=read\(\),[^;]+;/,'let s=read();');
 const state=vm.runInNewContext(initializer+'\n'+prefsKey+'\n'+prefsCode.join('\n')+'\nlet prefs=readPrefs();let first=read();first.coins=999;persist();let defaultSfx=prefs.sfx;prefs.sfx=false;savePrefs();({first:first.coins,fresh:read().coins,sfx:defaultSfx})',{document:{getElementById:()=>null},C:{migrate:()=>{throw Error("migrate called")}},window:{localStorage:realStorage},localStorage:realStorage,JSON});
 assert.equal(state.first,999,title);assert.notEqual(state.fresh,999,title);assert.equal(state.sfx,true,title);assert.deepEqual(traces,[],title);
 const stale=raw.replace(boot,boot.replace("return x", "return {...x}"));
 assert.throws(()=>compile(stale),/game bridge.*(anchor|storage)/,title+" stale boot fails closed");
 const duplicate=raw.replace(boot,boot+boot);
 assert.throws(()=>compile(duplicate),/game bridge.*(anchor|storage)/,title+" duplicate boot fails closed");
}
if(currentIsModern){
 const staleWrapper=source.replace('key,value){window.localStorage.setItem','key,value){window.sessionStorage.setItem');
 assert.notEqual(staleWrapper,source);
 assert.throws(()=>compile(staleWrapper),/game bridge.*(anchor|storage)/,"stale namespace wrapper fails closed");
}
const pack=B.makePack(d,timeline),copy=JSON.parse(JSON.stringify(pack));assert.equal(pack.digest,copy.digest);assert.equal(JSON.stringify(d),before);
assert.throws(()=>B.resolve({...copy,digest:"bad"}),/digest/);assert.throws(()=>B.resolve(copy,{revision:"other"}),/revision/);
const html=B.buildPreview(copy);assert.ok(html.includes("설계 전투 시작"));assert.ok(html.includes("labBridge.step(g,C.TICK)"));assert.ok(html.includes("persist=()=>{}"));assert.ok(html.includes("저장·보상·진행도 미반영"));const script=html.split("<script>")[1].split("</script>")[0];new Function(script);
const game=new Function(B.buildRuntime(copy)+";return {C,labBridge};")(),r=L.researchAudit(d,{timeline:copy.timeline}),g=game.labBridge.start();let i=0;const route=r.route,frames=r.variant.frames;
for(let j=0;j<r.variant.ticks;j++){while(i+1<route.length&&route[i+1][0]<=g.tick)i++;g.targetX=route[i][1];g.targetY=route[i][2];game.labBridge.step(g,game.C.TICK);const f=frames.find(f=>f.t===g.tick);if(f){assert.equal(g.hp,f.hp);assert.deepEqual([g.x,g.y],f.player);assert.deepEqual(g.shots.map(b=>[b.x,b.y]),f.shots);assert.deepEqual(g.hostile.map(b=>[b.x,b.y,b.radius??2,b.id]),f.hostile);assert.deepEqual(g.enemies.map(e=>[e.x,e.y,e.type,e.hp]),f.enemies.map(e=>e.slice(0,4)));}}
assert.equal(g.result??"timeout",r.variant.result);assert.equal(g.kills,r.variant.kills);assert.equal(g.escaped,r.variant.escaped);assert.equal(g.tick,r.variant.ticks);assert.equal(game.labBridge.report().ticks,r.variant.ticks);
const g2=game.labBridge.start();assert.equal(g2.tick,0);assert.equal(g2.kills,0);assert.equal(g2.hp,g2.maxHp);assert.notEqual(g2,g);
console.log("Game pack passed: full native script parses; same seven-profile combat and projectiles at every sampled frame; restart and isolated state.");
