"use strict";
const assert=require("node:assert/strict"),{spawn}=require("node:child_process"),{chromium}=require("playwright-core");
(async()=>{const server=spawn(process.execPath,["tools/stage-lab/server.cjs","8880"],{stdio:"inherit"});let browser;try{for(let i=0;i<100;i++){try{if((await fetch("http://127.0.0.1:8880/")).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 const post=async(n,d)=>{const r=await fetch("http://127.0.0.1:8880/api/"+n,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(d)}),j=await r.json();assert.ok(r.ok,JSON.stringify(j));return j;};
 const d=await post("editorseed",{}),pack=await post("gamepack",{draft:d,timeline:{profiles:{movement:{type:"all"},weaponDesign:{right:{enabled:false}},feelDesign:{general:{audio:false,visual:true}}}}}),preview=await post("gamepreview",{pack});
 browser=await chromium.launch({...process.env.LAB_CHROME_EXECUTABLE?{executablePath:process.env.LAB_CHROME_EXECUTABLE}:{channel:"chrome"},headless:true,args:["--no-sandbox"]});const page=await browser.newPage({viewport:{width:414,height:896}}),errors=[];page.on("pageerror",e=>errors.push(String(e)));const keep={
  "dumshot-v010":'{"coins":987654}',
  "dumshot-lab-preview-522":'{"coins":876543}',
  "dumshot-ui-prefs-v1":'{"sfx":false}',
  "dumshot-region1-test-v2:dumshot-region-one-fun-preview-1-seed50":'{"coins":765432}',
  "dumshot-region1-test-v2:dumshot-region-one-fun-preview-1.dumshot-ui-prefs-v1":'{"sfx":false}',
  "dumshot-region1-test-v2:dumshot-region-one-fun-preview-1.dumshot.outfit":"5"
 };
 await page.addInitScript(values=>{
  const live=window.localStorage,originals={get:Storage.prototype.getItem,set:Storage.prototype.setItem,remove:Storage.prototype.removeItem,clear:Storage.prototype.clear},calls=[];
  for(const [key,value] of Object.entries(values))originals.set.call(live,key,value);
  window.readStagePackStorage=()=>({calls,values:Object.fromEntries(Object.keys(values).map(k=>[k,originals.get.call(live,k)]))});
  for(const [k,method] of [["get","getItem"],["set","setItem"],["remove","removeItem"],["clear","clear"]]){
   Storage.prototype[method]=function(...args){calls.push([method,args[0]]);return originals[k].apply(this,args);};
  }
 },keep);
 await page.goto("http://127.0.0.1:8880"+preview.url);await page.locator("#stage").waitFor({timeout:45000});
 assert.equal(await page.locator(".coinPlate").textContent(),String(require("./game-bridge.cjs").resolve(pack).prep.state.coins));
 await page.locator("#settings").click();const sfx=page.locator('[data-pref="sfx"]');await sfx.waitFor();await sfx.click();await page.keyboard.press("Escape");
 await page.locator("#stage").click();
 await page.locator("#field").waitFor({timeout:45000});await page.waitForFunction(()=>labBridge.game?.tick>30);assert.ok(await page.evaluate(()=>labBridge.game.labMovement&&labBridge.game.labWeaponProfile.right.enabled===false));assert.equal(await page.evaluate(()=>labBridge.game.hands[1].fired),0);const before=await page.evaluate(()=>labBridge.game.x);await page.keyboard.down("ArrowRight");await page.waitForTimeout(500);await page.keyboard.up("ArrowRight");assert.ok(await page.evaluate(()=>labBridge.game.x)>before);await page.locator("#pause").click();await page.locator("#quit").click();await page.locator("#packRetry").waitFor();assert.deepEqual(await page.evaluate(()=>readStagePackStorage()),{calls:[],values:keep});await page.locator("#packRetry").click();await page.locator("#field").waitFor();await page.waitForFunction(()=>labBridge.game?.tick>5);assert.deepEqual(await page.evaluate(()=>readStagePackStorage()),{calls:[],values:keep});assert.deepEqual(errors,[]);console.log("Native game UI preview passed: stage pack loaded, actual battle, keyboard control, pause, quit, retry, no live save.");
 }finally{await browser?.close();server.kill();}})().catch(e=>{console.error(e);process.exitCode=1;});
