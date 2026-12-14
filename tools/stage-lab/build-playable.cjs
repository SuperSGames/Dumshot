"use strict";
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const L=require("./lab-core.cjs"),C=require("../stage-core.cjs").loadCore();
const report=require("./reports/burst-533.json");
const plan=require("./region-batches/region-1-seed-50.json");
const stages=require("./reports/burst-533-drafts.json").map(({stage,draft,fingerprint})=>{
 const row=report.rows.find(r=>r.stage===stage);
 const entry=plan.stages.find(s=>s.displayId===stage);
 assert(row?.passed&&row.fingerprint===fingerprint&&entry.id===draft.id&&C.version===report.engine);
 const {id,state,definition}=L.playtestPrepare(draft);
 assert.equal(C.fingerprint(definition),fingerprint);
 return {key:stage,name:stage+"  "+entry.concept.title,id,state,definition};
}).sort((a,b)=>a.key.localeCompare(b.key,"en",{numeric:true}));
assert.equal(new Set(stages.map(s=>s.key)).size,report.wins);
const root=path.resolve(__dirname,"../..");
let html=fs.readFileSync(path.join(root,"index.html"),"utf8")
 .replace(/<script src="assets\/lab\/five-runtime[^>]*><\/script>/,"")
 .replace(/function fiveMenu\(\).*?\n/,()=>`function fiveMenu(){
 cancelAnimationFrame(raf);screen="fiveMenu";fiveBattle=null;
 app.innerHTML='<main class="stageMap" style="padding:100px 28px 0;text-align:center"><section style="background:#201b16ed;border:3px solid #926445;border-radius:22px;padding:22px 16px;color:#ffe8ab"><h1 style="margin:0;font-size:34px">덤샷 · 1지역</h1><p style="font-size:19px;color:white">기초 검증 통과 · '+DumshotFive.stages.length+'판</p>'+DumshotFive.stages.map((s,i)=>'<button id="five'+i+'" style="font:inherit;font-size:22px;background:#ffcf78;color:#352313;border:2px solid #ad7140;border-radius:11px;width:100%;height:46px;margin:4px 0">'+s.name+'</button>').join("")+'<p style="margin:14px 0 0">드래그 이동 · 자동 사격</p><p style="font-size:16px;line-height:1.55;color:white">위로 이동해 금색 링을 채우세요.<br>적 무리에 명중하면 폭발합니다.</p></section></main>';
 DumshotFive.stages.forEach((s,i)=>bind("five"+i,()=>begin("five",s.key)));
 preparePage("battle").catch(()=>{});
}
`)
 .replace('let fiveBattle=null',()=>`globalThis.DumshotFive={stages:${JSON.stringify(stages)},create(key){
 const d=this.stages.find(x=>x.key===key);
 return {bridge:{start:()=>C.verificationStart(structuredClone(d.state),d.id,structuredClone(d.definition)),step:(g,t)=>C.step(g,t),finish(){},report:g=>({kills:g.kills,scheduled:d.definition.spawns.length,hp:g.hp,ticks:g.tick})}};
 }};
 let fiveBattle=null`)
 .replace('let s=read(),screen','let s=C.blank(),screen')
 .replace('resize();go(s.shop?(s.shop.resultPending?"result":"shop"):"home");','resize();fiveMenu();')
 .replace('"dumshot-v010"','"dumshot-offline-practice"');
if(process.argv.includes("--web")){
 html=html.replace('padding:100px 28px','padding:80px 28px')
  .replace('<section style="background:#201b16ed','<a href="./" style="position:absolute;top:22px;left:28px;background:#201b16;color:#ffe8ab;border-radius:14px;font-size:21px;text-decoration:none;padding:9px 18px">‹ 메인</a><section style="background:#201b16ed');
 fs.writeFileSync(process.argv[2],html,{flag:"wx"});
 process.exit(0);
}
const files={};
for(const [file] of html.matchAll(/assets\/[\w./-]+\.(?:png|webp|ttf|json)/g)){
 if(files[file])continue;
 const ext=file.split(".").pop(),mime=ext==="json"?"application/json":ext==="ttf"?"font/ttf":"image/"+ext;
 files[file]="data:"+mime+";base64,"+fs.readFileSync(path.join(root,file)).toString("base64");
}
html=html.replace(/<style>([\s\S]*?)<\/style>/,(_,css)=>`<script>
const resources=${JSON.stringify(files)};
const resource=s=>resources[s.split("?")[0]]||s;
const sheet=document.createElement("style");
sheet.textContent=${JSON.stringify(css)}.replace(/assets\\/[\\w./-]+(?:\\?[^")']*)?/g,resource);
document.head.appendChild(sheet);
</script>`).replace("im.src=src;","im.src=resource(src);").replace("loadingDogImage.src=dogAsset","loadingDogImage.src=resource(dogAsset)").replace('fetch("assets/characters/dumshot_players_rig_v9.json")','fetch(resource("assets/characters/dumshot_players_rig_v9.json"))');
fs.writeFileSync(process.argv[2],html,{flag:"wx"});
