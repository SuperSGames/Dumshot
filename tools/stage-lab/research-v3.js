"use strict";
// Research-only UI; uses the existing editor, server, and real engine replay.
let researchCat=null,researchHost=null,researchBaseline=null,researchGeneration=0,researchRenderGeneration=0;
function researchChanged(){researchGeneration++;researchBaseline=null;if(researchHost?.isConnected){researchHost.querySelector("[data-research-output]")?.replaceChildren(txt("p","초안 변경 — 새로 측정하세요.","note"));}}
async function renderResearch(host){
 researchHost=host;++researchGeneration;const generation=++researchRenderGeneration;
 host.replaceChildren(txt("p","V3.03 · 실험 전용 / 기존 인증과 게임 데이터 변경 없음","note"));
 const main=txt("div");host.append(main);
 try{researchCat??=await api("researchcatalog");if(generation!==researchRenderGeneration||!host.isConnected||tab!=="research")return;
 const sections=txt("div","","buttons"),description=txt("p","","note"),controls=txt("div"),output=txt("div");output.dataset.researchOutput="1";
 main.append(sections,description,controls,output);
 let selectedDomain=researchCat.domains[0],patches=[];
 const options=(values)=>{const s=document.createElement("select");for(const [v,l] of values){const o=txt("option",l);o.value=v;s.append(o);}return s;};
 const line=(parent,title,node)=>label(parent,title,node);
 const modes=options([["primary","실제 선택 성장"],["minimum","최저 성장"]]),policy=options([["authored","현재 공략"],["idle","실제 무조작"],["horizontal","좌우 왕복"],["vertical","상하 이동"],["orbit","순환 몰이"],["cutback","교차 이동"],["edge","가장자리"]]);
 function domainUI(){
  controls.replaceChildren();patches=[];description.textContent=selectedDomain[2]+" · 미지원: "+selectedDomain[5];
  line(controls,"장비",modes);line(controls,"독립 입력 / 기존 경로",policy);
  const patchPanel=txt("div"),add=txt("button","+ 비교 변수"),patchList=txt("div");
  const drawPatches=()=>{patchList.replaceChildren();for(const [i,p] of patches.entries()){
   const box=txt("div","","buttons"), group=options(selectedDomain[3].filter(k=>k==="environment"?draft.environment:draft[k]?.length).map(k=>[k,k]));group.value=p.group;
   const index=options((p.group==="environment"?(draft.environment?[draft.environment]:[]):draft[p.group]).map((v,n)=>[String(n),String(n+1)+" · "+(v.type??v.kind??"환경")]));index.value=String(p.index);
   const keys=options(Object.keys(researchCat.fields[p.group]).map(k=>[k,k]));keys.value=p.key;
   const spec=researchCat.fields[p.group][p.key];let value;
   if(Array.isArray(spec[0])){value=options(spec[0].map(v=>[v,v]));value.value=String(p.value??spec[0][0]);value.onchange=()=>p.value=value.value;}
   else{value=document.createElement("input");value.type="number";value.min=spec[0];value.max=spec[1];value.step="any";value.value=p.value??"";value.title=spec[2]??"";value.onchange=()=>p.value=value.value===""?null:Number(value.value);}
   const refresh=()=>{const obj=p.group==="environment"?draft.environment:draft[p.group][p.index];const s=researchCat.fields[p.group][p.key];p.value=obj?.[p.key]??(Array.isArray(s[0])?s[0][0]:s[0]);drawPatches();};
   group.onchange=()=>{p.group=group.value;p.index=0;p.key=Object.keys(researchCat.fields[p.group])[0];refresh();};index.onchange=()=>{p.index=Number(index.value);refresh();};keys.onchange=()=>{p.key=keys.value;refresh();};
   const remove=txt("button","삭제");remove.onclick=()=>{patches.splice(i,1);drawPatches();};box.append(group,index,keys,value,remove);patchList.append(box);
  }};
  if(selectedDomain[3].length){add.onclick=()=>{if(patches.length>=12)return;const group=selectedDomain[3].find(k=>k==="environment"?draft.environment:draft[k]?.length);if(!group){msg("편집 가능한 개체 없음");return;}const key=Object.keys(researchCat.fields[group])[0],obj=group==="environment"?draft.environment:draft[group][0];patches.push({group,index:0,key,value:obj?.[key]??researchCat.fields[group][key][0]});drawPatches();};patchPanel.append(add,patchList);controls.append(patchPanel);}
  const run=txt("button","실제 엔진 측정"),ab=txt("button","A/B 비교"),growth=txt("button","최저 ↔ 실제 성장 비교"),probe=txt("button","독립 입력 6종 비교");
  const actions=txt("div","","buttons");actions.append(run,ab,growth,probe);controls.append(actions);
  const expBox=txt("details"),expSummary=txt("summary","신규 전투 규칙 실험 (정식 인증 불가)"),expSelect=options(Object.keys(researchCat.experimentalPresets).map(k=>[k,k])),expText=txt("textarea",""),expRun=txt("button","신규 규칙 A/B 실행");
  expText.rows=10;expText.value=JSON.stringify(researchCat.experimentalPresets[expSelect.value],null,2);expSelect.onchange=()=>expText.value=JSON.stringify(researchCat.experimentalPresets[expSelect.value],null,2);expBox.append(expSummary,txt("p","같은 게임 엔진으로 시험하되 신규 규칙은 연구 전용입니다. 복합 설정은 JSON에서 개별 수치를 변경하세요. 초안·배포에 반영되지 않습니다.","warn"),expSelect,expText,expRun);controls.append(expBox);expRun.onclick=()=>execute("experimental");
  const auditBox=txt("details"),auditSummary=txt("summary","회피 시험 / 생성 다양성"),tick=field("number",60,()=>{},{min:0,step:1}),horizon=options([["30","0.5초"],["60","1초"],["120","2초"]]),delay=options([["0","즉시"],["9","150ms"],["15","250ms"],["21","350ms"]]),safe=txt("button","9방향 회피 시험"),count=field("number",12,()=>{},{min:1,max:100,step:1}),sample=field("number",3,()=>{},{min:0,max:8,step:1}),div=txt("button","비저장 후보 분포 분석");
  auditBox.append(auditSummary);line(auditBox,"시험 시점 (tick)",tick);line(auditBox,"시험 길이",horizon);line(auditBox,"반응 지연",delay);auditBox.append(safe);line(auditBox,"후보 수",count);line(auditBox,"실제 재생 최대 수",sample);auditBox.append(div);controls.append(auditBox);
  safe.onclick=()=>execute("safety");
  div.onclick=()=>task(async()=>{const snapshot=JSON.stringify(draft),token=researchGeneration;output.replaceChildren(txt("p","저장하지 않는 후보 생성 및 분포 분석 중…"));const r=await api("researchdiversity",{draft:JSON.parse(snapshot),options:{count:Number(count.value),replayCount:Number(sample.value)}});if(token!==researchGeneration||snapshot!==JSON.stringify(draft))return;output.replaceChildren(txt("h3","생성 분포"),txt("p",r.summary.scope,"note"),txt("p","전체 "+r.summary.total+" / 컴파일 "+r.summary.compiled+" / 출현 통과 "+r.summary.placementPassed+" / 실제 재생 "+r.summary.replayed+" / 승리 "+r.summary.won),txt("p","유형 수: 생성 "+r.summary.compiledShapes+" → 출현 통과 "+r.summary.placementShapes+" → 재생 "+r.summary.replayedShapes));for(const q of r.rows)output.append(txt("p","seed "+q.seed+" · "+(q.error??(q.replay?q.replay.result:"출현 통과"))));const b=txt("button","분포 JSON 저장");b.onclick=()=>researchDownload(r);output.append(b);});
  const execute=(kind)=>task(async()=>{const snapshot=JSON.stringify(draft),token=researchGeneration;
   const options={mode:modes.value,policy:policy.value};if(kind==="ab"){if(!patches.length)throw Error("비교 변수를 추가하세요");options.patches=JSON.parse(JSON.stringify(patches));}if(kind==="growth")options.compareMode=options.mode==="primary"?"minimum":"primary";if(kind==="experimental")options.experimental=JSON.parse(expText.value);if(kind==="safety")options.safety={atTick:Number(tick.value),horizon:Number(horizon.value),delay:Number(delay.value)};
   output.replaceChildren(txt("p","실제 엔진 재생 중…"));
   const r=await api("researchaudit",{draft:JSON.parse(snapshot),options});
   if(token!==researchGeneration||snapshot!==JSON.stringify(draft))return;
   researchBaseline=r;showResearchReport(output,r,snapshot,options);
  });
  run.onclick=()=>execute("run");ab.onclick=()=>execute("ab");growth.onclick=()=>execute("growth");
  probe.onclick=()=>task(async()=>{const snapshot=JSON.stringify(draft),token=researchGeneration;output.replaceChildren(txt("p","독립 입력 정책 재생 중…"));const rows=[];
   for(const p of ["idle","horizontal","vertical","orbit","cutback","edge"]){const r=await api("researchaudit",{draft:JSON.parse(snapshot),options:{mode:modes.value,policy:p}});if(token!==researchGeneration||snapshot!==JSON.stringify(draft))return;rows.push(r.baseline);}
   output.replaceChildren(txt("h3","독립 입력 정책 비교"),txt("p","정답을 참고하지 않는 고정 입력 표본. 실패는 공략 불가능의 증명이 아님.","note"));for(const r of rows)output.append(txt("p",r.policy+" · "+r.result+" · HP "+r.hp+" · 처치 "+r.kills+"/"+r.scheduled+" · 이동 "+r.travel+"px"));
   const save=txt("button","비교 JSON 저장");save.onclick=()=>researchDownload({rows,mode:modes.value,draft:JSON.parse(snapshot)});output.append(save);
  });
 }
 for(const d of researchCat.domains){const b=txt("button",d[1]);b.onclick=()=>{if(busy)return;researchGeneration++;selectedDomain=d;output.replaceChildren();domainUI();};sections.append(b);}domainUI();
 }catch(e){if(host.isConnected)main.replaceChildren(txt("p",e.message,"warn"));}
}
function researchDownload(data){const u=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"})),a=document.createElement("a");a.href=u;a.download="dumshot-lab-v3-research.json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
function showResearchReport(out,r,snapshot,options){
 out.replaceChildren(txt("h3","실측 결과 — 미인증"),txt("p",r.baseline.scope,"note"));
 const rows=[["결과",r.baseline.result,r.variant?.result],["HP",r.baseline.hp,r.variant?.hp],["처치",r.baseline.kills,r.variant?.kills],["첫 처치(초)",r.baseline.firstKill,r.variant?.firstKill],["첫 대형(초)",r.baseline.firstLarge,r.variant?.firstLarge],["첫 포탑 파괴(초)",r.baseline.firstTurret,r.variant?.firstTurret],["최대 동시 적",r.baseline.peakAlive,r.variant?.peakAlive],["1초 최고 처치",r.baseline.peakKillsPerSecond,r.variant?.peakKillsPerSecond],["최대 적탄",r.baseline.peakBullets,r.variant?.peakBullets],["최장 무위협 공백(초)",r.baseline.longestQuiet,r.variant?.longestQuiet],["대형+잡몹(초)",r.baseline.mixedSeconds,r.variant?.mixedSeconds],["대형 단독(초)",r.baseline.soloSeconds,r.variant?.soloSeconds],["대형전 최소 오브제",r.baseline.coverMin,r.variant?.coverMin],["관측 적 HP 유입",r.baseline.observedSpawnHp,r.variant?.observedSpawnHp],["관측 적 HP 감소",r.baseline.observedEnemyDamage,r.variant?.observedEnemyDamage],["관측 대형 HP 감소",r.baseline.observedLargeDamage,r.variant?.observedLargeDamage],["관측 포탑 HP 감소",r.baseline.observedTurretDamage,r.variant?.observedTurretDamage],["이동 거리",r.baseline.travel,r.variant?.travel]];
 const table=(head,data)=>{const t=txt("table"),tr=txt("tr");head.forEach(x=>tr.append(txt("th",x)));t.append(tr);for(const row of data){const tr=txt("tr");row.forEach(x=>tr.append(txt("td",x??"—")));t.append(tr);}return t;};
 out.append(table(r.variant?["측정","A","B"]:["측정","A"],rows.map(x=>r.variant?x:x.slice(0,2))));
 if(options.safety){const q=r.baseline.safety;if(q)out.append(txt("h4","9방향 실제 회피 시험 · "+q.safeSamples+"/9"),txt("p",q.scope,"note"),table(["방향","도착 위치","HP 손실","적탄 피격","시험 결과"],q.rows.map(x=>[x.direction,x.end.join(", "),x.loss,x.hits,x.observedSafe?"무피해 표본":x.result])));else out.append(txt("p","해당 시점 이전에 전투 종료 — 회피 시험 미실행","warn"));}if(r.experimentalOnly)out.append(txt("p","B는 신규 규칙 연구 전용이며 현재 게임의 정식 지원·인증 대상이 아닙니다.","warn"));const selected=options.compareMode?["A","B (성장)"]:r.variant?["A","B"]:["A"];
 for(const [i,key] of selected.entries()){const q=i?r.variant:r.baseline;const detail=txt("details"),summary=txt("summary",key+" · 시간별 전투 / 공격원 / 피격 위치");detail.append(summary);
 detail.append(table(["초","등장","처치","생존 평균","적탄 최고","HP 유입","피해","남은 예약"],q.rows.map(x=>[(x.endTick/60).toFixed(1),x.spawned,x.kills,x.meanAlive,x.peakBullets,x.hpIn,x.hpLoss,x.pending])));
 if(q.experimentEvents?.length)detail.append(txt("h4","신규 규칙 이벤트"),table(["틱","종류","내용"],q.experimentEvents.slice(0,100).map(e=>[e.tick,e.type,JSON.stringify(e)])));detail.append(txt("h4","공격원별 기록"),table(["공격원","종류","예고","발사","피격"],q.sources.map(x=>[x.id,x.kind,x.warnings,x.launches,x.hits])));
 detail.append(txt("h4","피해 위치 (32px 셀 · 관측 노출 보정)"));const grid=txt("table");const cells=new Map(q.cells.map(x=>[x.key,x]));for(let y=0;y<22;y++){const row=txt("tr");for(let x=0;x<13;x++){const c=cells.get(x+","+y),td=txt("td",c?.netDamage?String(Math.round(c.netDamage)):"·");td.title=c?("노출 "+c.ticks+"틱 / HP 감소 "+c.netDamage):"미방문";if(c?.netDamage)td.style.background="#8a4037";else if(c)td.style.background="#324b42";row.append(td);}grid.append(row);}detail.append(grid);out.append(detail);
 }
 const actions=txt("div","","buttons"),save=txt("button","측정 JSON 저장");save.onclick=()=>researchDownload({...r,draft:JSON.parse(snapshot),options});actions.append(save);
 if(options.policy!=="idle"){for(const v of r.variant&&!r.variantDraft&&!r.experimentalOnly?["A","B"]:["A"]){const b=txt("button",v+" 실제 리플레이");b.onclick=()=>task(async()=>{if(JSON.stringify(draft)!==snapshot)throw Error("초안이 변경됨");const d=v==="B"&&r.variantDraft?r.variantDraft:JSON.parse(snapshot);const mode=v==="B"&&r.compareMode?r.compareMode:r.mode;replay=await api("replay",{draft:d,route:r.route,mode});$("mode").value="replay";$("time").max=replay.frames.at(-1).t/60;$("time").value=0;playing=true;paint();});actions.append(b);}}
 if(r.variantDraft){const apply=txt("button","B를 현재 초안에 적용 (재검증 필요)");apply.onclick=()=>task(async()=>{if(JSON.stringify(draft)!==snapshot)throw Error("초안이 변경됨");await api("compile",{draft:r.variantDraft});setDraft(r.variantDraft);msg("B 초안 적용 · 기존 인증 무효 / 게임 미반영");});actions.append(apply);}
 out.append(actions);
}
