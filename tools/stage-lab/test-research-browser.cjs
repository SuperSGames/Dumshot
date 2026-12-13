"use strict";
const assert=require("node:assert/strict"),{spawn}=require("node:child_process"),{chromium}=require("playwright-core");
(async()=>{
 const server=spawn(process.execPath,["tools/stage-lab/server.cjs","8879"],{stdio:"inherit"});let browser;
 try{
  for(let i=0;i<100;i++){try{if((await fetch("http://127.0.0.1:8879/")).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
  browser=await chromium.launch({channel:"chrome",headless:true,args:["--no-sandbox"]});
  const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on("pageerror",e=>errors.push(String(e)));await page.goto("http://127.0.0.1:8879/");
  const editor=page.locator("#editor"),btn=name=>editor.getByRole("button",{name,exact:true});
  await btn("몬스터·군집").waitFor({timeout:30000});
  for(const [name,heading] of [["편대","갤러그식 편대 설계"],["대형·보스","정밀 보스 행동 설계"],["탄막","초정밀 탄막 제작기"],["전투 공간","정밀 오브제 설계"],["양손·성장","무기·스킬 정밀 연구"],["조작·타격감","정밀 타격감 설계"],["재미 분석","재미 분석 연구실"],["공략·다양성","스테이지 다양성 연구실"],["몬스터·군집","정밀 몬스터 이동 설계"]]){
   await btn(name).click();await editor.getByText(heading,{exact:true}).waitFor();await page.waitForFunction(()=>!busy);}
  await btn("이동 프로필 A/B 실측").click();await btn("이 프로필을 통합 타임라인에 가져오기").waitFor({timeout:90000});await page.waitForFunction(()=>!busy);await btn("이 프로필을 통합 타임라인에 가져오기").click();
  await btn("통합 타임라인").click();await btn("통합 타임라인 A/B 실측").waitFor({timeout:30000});await page.waitForFunction(()=>!busy);assert.ok(await page.evaluate(()=>timelineEditor.config.profiles.movement));
  const profileBox=editor.locator("details").filter({has:editor.getByText("연구 프로필 조합",{exact:true})}).first();const selects=profileBox.locator("select");await selects.nth(6).selectOption({label:"무연출 대조"});assert.ok(await page.evaluate(()=>timelineEditor.config.profiles.feelDesign));
  await btn("통합 타임라인 A/B 실측").click();await editor.getByText("재미 대리지표 A/B",{exact:true}).waitFor({timeout:90000});await page.waitForFunction(()=>!busy);assert.ok(await page.evaluate(()=>researchBaseline.variant.funMetrics&&researchBaseline.variant.movementMetrics&&researchBaseline.variant.feelMetrics));await editor.getByText("정밀 이동 실측",{exact:true}).waitFor();await btn("B 통합 전투 리플레이").click();await page.waitForFunction(()=>replay?.feel&&document.getElementById("mode").value==="replay");await page.waitForTimeout(250);assert.deepEqual(errors,[]);console.log("Browser integration passed: domains, profile import, integrated execution, metrics, FX replay.");
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
