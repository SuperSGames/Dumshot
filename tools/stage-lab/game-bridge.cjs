"use strict";
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto"),{root}=require("../stage-core.cjs"),L=require("./lab-core.cjs"),TL=require("./research-timeline.cjs");
const dir=__dirname,modules=["research-movement","research-formation","research-boss","research-barrage","research-objects","research-weapons","research-feel","research-fun","research-timeline"];
const cp=x=>JSON.parse(JSON.stringify(x)),hash=x=>crypto.createHash("sha256").update(x).digest("hex"),fail=(v,m)=>{if(!v)throw Error(m)};
const json=x=>JSON.stringify(x).replace(/</g,"\\u003c").replace(/\u2028/g,"\\u2028").replace(/\u2029/g,"\\u2029");
function sources(){const html=fs.readFileSync(path.join(root,"index.html"),"utf8"),files=Object.fromEntries(modules.map(k=>["./"+k+".cjs",fs.readFileSync(path.join(dir,k+".cjs"),"utf8")]));return {html,files,revision:hash(JSON.stringify({html,files,bridge:fs.readFileSync(__filename,"utf8")}))};}
function makePack(d,timeline={},mode="primary"){const src=sources(),prep=L.playtestPrepare(d,mode),exp=TL.prepare(prep.definition,timeline);const payload={schema:1,kind:"dumshot-stage-pack",status:"UNAPPROVED_GAME_TEST",engineRevision:src.revision,gameVersion:prep.version,id:prep.id,mode,draft:cp(d),timeline:exp.normalized,compiledDigest:hash(JSON.stringify(exp.definition)),buildDigest:hash(JSON.stringify(prep.state))};return {...payload,digest:hash(JSON.stringify(payload))};}
function resolve(pack,src=sources()){fail(pack&&pack.schema===1&&pack.kind==="dumshot-stage-pack"&&pack.status==="UNAPPROVED_GAME_TEST","invalid stage pack");const {digest,...payload}=pack;fail(digest===hash(JSON.stringify(payload)),"stage pack digest mismatch");fail(pack.engineRevision===src.revision,"engine revision changed; export again from current Lab");const prep=L.playtestPrepare(pack.draft,pack.mode),exp=TL.prepare(prep.definition,pack.timeline);fail(prep.id===pack.id&&prep.version===pack.gameVersion&&hash(JSON.stringify(exp.definition))===pack.compiledDigest&&hash(JSON.stringify(prep.state))===pack.buildDigest,"stage pack compilation mismatch");return {prep,exp,src};}
function bridgeRuntime(C,TL,compiled,state,id,mode){
 const clone=x=>JSON.parse(JSON.stringify(x)),limit=Math.ceil((compiled.definition.duration+45)/C.TICK);
 let hold=false,current=null,hook=null,inputs=[],finished=false,visual=[],lastMuzzle=[],lastHurt=-Infinity,audio=null,voices=0,soundTicks={},soundAllowed=true,vibrateAllowed=true;
 function start(){hook=TL.hooks(clone(compiled));const g=C.verificationStart(hook.prepareState(clone(state)),id,clone(compiled.definition));g.trace=[];hook.start(g);current=g;inputs=[];finished=false;visual=[];lastMuzzle=[];lastHurt=-Infinity;soundTicks={};return g;}
 function step(g,dt){if(hold||g!==current||g.result||finished)return;const x=g.targetX,y=g.targetY,last=inputs.at(-1);if(!last||last[1]!==x||last[2]!==y)inputs.push([g.tick,x,y]);hook.before(g);C.step(g,dt);hook.after(g);if(!g.result&&g.tick>=limit)g.result="timeout";if(g.result)finish(g);}
 function finish(g){if(g!==current||finished)return;hook.finish(g);finished=true;}
 function report(g=current){if(!g)return null;return {id,mode,result:g.result??"stopped",ticks:g.tick,hp:g.hp,kills:g.kills,escaped:g.escaped,spawned:g.spawnIndex,scheduled:g.definition.spawns.length,route:clone(inputs),metrics:{movement:g.labMovementMetrics??null,formation:g.labFormationMetrics??null,boss:g.labBossMetrics??null,barrage:g.labBarrageMetrics??null,objects:g.labObjectMetrics??null,weapons:g.labWeaponMetrics??null,feel:g.labFeelMetrics??null,timeline:g.labTimelineMetrics??null}};}
 function unlock(prefs){soundAllowed=prefs?.sfx!==false;vibrateAllowed=prefs?.vibration!==false;try{const A=globalThis.AudioContext||globalThis.webkitAudioContext;if(A&&soundAllowed){audio??=new A();if(audio.state==="suspended")audio.resume().catch(()=>{});}}catch{}}
 function sound(g,k,p){const e=p.effects[k],v=p.general;if(!e||g.tick<(soundTicks[k]??-Infinity)+e.soundGap)return;soundTicks[k]=g.tick;
  if(soundAllowed&&v.audio&&e.sound&&v.volume>0&&e.soundVolume>0&&audio?.state==="running"&&voices<12)try{const o=audio.createOscillator(),gain=audio.createGain(),t=audio.currentTime,d=e.soundMs/1000;voices++;o.type=k==="muzzle"||k==="death"?"triangle":"sine";o.frequency.setValueAtTime(e.pitch,t);o.frequency.exponentialRampToValueAtTime(Math.max(30,e.pitch*.55),t+d);gain.gain.setValueAtTime(Math.max(.0001,v.volume*e.soundVolume*.18),t);gain.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(gain);gain.connect(audio.destination);o.onended=()=>{voices--;o.disconnect();gain.disconnect();};o.start(t);o.stop(t+d);}catch{}
  if(vibrateAllowed&&v.vibration&&e.vibrationMs>0)try{globalThis.navigator?.vibrate?.(e.vibrationMs);}catch{}
 }
 function recordFX(g,f){const p=g.labFeelProfile;if(g!==current||!p||!f)return;const e=p.effects[f.kind];if(!e)return;if(f.kind==="muzzle")lastMuzzle[f.side]=g.tick;if(f.kind==="hurt")lastHurt=g.tick;sound(g,f.kind,p);if(!p.general.visual||!e.enabled||e.opacity<=0)return;visual.push({...f,size:(f.size??24)*e.sizeFactor,life:Math.max(C.TICK,f.life*e.lifeFactor),age:f.age-e.delayTicks*C.TICK,labOpacity:e.opacity});if(visual.length>p.general.maxActive)visual.splice(0,visual.length-p.general.maxActive);}
 function advanceVisual(g,dt,scroll){const p=g.labFeelProfile;if(g!==current||!p)return;for(const f of visual){f.age+=dt;if(f.kind==="muzzle"){const w=g.hands[f.side];if(w){const q=pose(g,w);f.angle=w.angle;f.x=q.mx;f.y=q.my;}}else if(f.kind==="hurt"){f.x=g.x+(f.ox??0);f.y=g.y+(f.oy??0);}else{f.y+=scroll;if(["crit","damage","playerDamage"].includes(f.kind)){f.y-=p.general.textRise*dt;f.x+=(f.drift??0)*dt;}}}visual=visual.filter(f=>f.age<f.life);}
 function effects(g){return g.labFeelProfile?visual:g.fx;}
 function recoil(g,w){const p=g.labFeelProfile;if(!p)return w.recoil||0;const base=w.id==="shotgun"?7:w.id==="rifle"?2.5:4;return Math.max(0,base*p.general.recoilFactor-(g.tick-(lastMuzzle[w.side]??-9999))*p.general.recoilDecay/60);}
 function pose(g,w,x=g.x,y=g.y){return C.weaponPose(g,g.labFeelProfile?{...w,recoil:recoil(g,w)}:w,x,y);}
 function shake(g){const p=g.labFeelProfile;if(!p)return [0,0];const a=Math.max(0,1-(g.tick-lastHurt)/p.general.shakeTicks)*p.general.shakePx;return [Math.sin(g.tick*2.3)*a,Math.cos(g.tick*1.7)*a];}
 function flash(g){return g.playerFlash*(g.labFeelProfile?.general.flashFactor??1);}
 function cueWarnings(g){return Object.values(g.labTimelineMetrics?.cues??{}).filter(c=>c.status==="warned").map(c=>{const s=[...g.enemies,...g.turrets].find(e=>e.labTimelineId===c.source&&e.hp>0);return s?{q:g.turrets.includes(s)?C.turretCenter(g,s):s,angle:c.angle}:null;}).filter(Boolean);}
 return {armTestStart(){hold=true;},releaseTestStart(){hold=false;},start,step,finish,report,unlock,recordFX,advanceVisual,effects,recoil,pose,shake,flash,cueWarnings,get game(){return current;}};
}
function runtime(res){const {prep,exp,src}=res;
 const factories=Object.entries(src.files).map(([k,v])=>json(k)+":function(module,exports,require){\n"+v+"\n}").join(",\n");
 fail(!/<\/script/i.test(factories),"unsafe embedded runtime");
 return "const labBridge=(()=>{const factories={"+factories+"},cache={};function require(k){if(k==='node:fs'||k==='node:path'||k==='../stage-core.cjs')return {};if(cache[k])return cache[k].exports;if(!factories[k])throw Error('unsupported runtime module '+k);const m=cache[k]={exports:{}};factories[k](m,m.exports,require);return m.exports;}return ("+bridgeRuntime.toString()+")(C,require('./research-timeline.cjs'),"+json(exp)+","+json(prep.state)+","+json(prep.id)+","+json(prep.mode)+");})();";
}
function buildPreview(pack,{baseHref="/"}={}){
 const res=resolve(pack);let html=TL.instrument(res.src.html);
 // The live game has a temporary five-stage menu; Lab previews must run only their own pack.
 if(html.includes('fiveBattle=mode==="five"?')){
  html=html.replace('bind("stage",()=>location.assign("./play.html"));','bind("stage",()=>globalThis.DumshotFive?fiveMenu():go("map"));');
  html=html.replace(/<script src="assets\/lab\/five-runtime\.js[^"]*"><\/script>\s*/,"");
  const normalize=(a,b)=>{fail(html.includes(a),"integrated game preview anchor changed: "+a.slice(0,80));html=html.replace(a,b);};
  normalize('bind("stage",()=>globalThis.DumshotFive?fiveMenu():go("map"));','bind("stage",()=>go("map"));');
  normalize('fiveBattle=mode==="five"?globalThis.DumshotFive.create(n):null;fiveKey=mode==="five"?n:null;const battle=fiveBattle?fiveBattle.bridge.start():C.start(s,mode,n);','const battle=C.start(s,mode,n);');
  normalize('(fiveBattle?fiveBattle.bridge.step(g,C.TICK):C.step(g,C.TICK));if(releasePending)','C.step(g,C.TICK);if(releasePending)');
  normalize('const title=fiveBattle?globalThis.DumshotFive.stages.find(x=>x.key===fiveKey).name:mode==="stage"?"스테이지 "+battle.node.displayId:"무한 모드";','const title=mode==="stage"?"스테이지 "+battle.node.displayId:"무한 모드";');
  const from=html.indexOf(" function end(won){cancelAnimationFrame(raf);if(fiveBattle)"),to=html.indexOf("\n function battleResult(){",from);
  fail(from>=0&&to>from,"integrated game result anchor changed");
  html=html.slice(0,from)+' function end(won){cancelAnimationFrame(raf);if(!C.finish(s,g,won))return;persist();go("result");}'+html.slice(to);
 }
 const patch=(a,b)=>{const i=html.indexOf(a);fail(i>=0&&html.indexOf(a,i+a.length)===-1,"game bridge anchor changed: "+a.slice(0,100));html=html.slice(0,i)+b+html.slice(i+a.length);};
 fail(baseHref==="/"||baseHref==="./","invalid base href");
 patch("<head>","<head><base href=\""+baseHref+"\">");
 // The Lab preview never reads or writes live or playtest progression, preferences, or appearance.
 const legacyRead='saveKey=labPreview?"dumshot-lab-preview-522":"dumshot-v010",read=()=>{let x;try{x=C.migrate(JSON.parse(localStorage.getItem(saveKey)))}catch{x=C.blank()}if(labPreview)x.seed=42;return x},persist=()=>{try{localStorage.setItem(saveKey,JSON.stringify(s))}catch{}};';
 const playtestRead='saveKey="dumshot-region-one-fun-preview-1-seed50",read=()=>{let x;try{x=C.migrate(JSON.parse(playtestStorage.getItem(saveKey)))}catch{x=C.blank()}if(labPreview)x.seed=50;return x},persist=()=>{try{playtestStorage.setItem(saveKey,JSON.stringify(s))}catch{}};';
 const modern=html.includes(playtestRead),storage=modern?"playtestStorage":"labPackStorage";
 fail(modern!==html.includes(legacyRead),"game bridge storage anchor changed or ambiguous");
 patch(modern?playtestRead:legacyRead,"saveKey='dumshot-stage-pack-ephemeral',read=()=>JSON.parse("+json(JSON.stringify(res.prep.state))+"),persist=()=>{};");
 const ephemeral="const "+storage+"={getItem(){return null;},setItem(){}};";
 if(modern){
  patch('const playtestStorage={getItem(key){return window.localStorage.getItem("dumshot-region1-test-v2:"+key)},setItem(key,value){window.localStorage.setItem("dumshot-region1-test-v2:"+key,value)}};',ephemeral);
 }else{
  patch("})();(function mount(C){","})();(function mount(C){"+ephemeral);
  html=html.replace(/(?<![.\w])localStorage\.(getItem|setItem)\(/g,storage+".$1(");
 }
 fail(!/\b(?:localStorage|sessionStorage|indexedDB)\b/.test(html),"game bridge storage anchor changed: unisolated browser storage");
 patch('function savePrefs(){try{'+storage+'.setItem(prefsKey,JSON.stringify(prefs));}catch{}}','function savePrefs(){}');
 patch('const battle=C.start(s,mode,n);','const battle=labBridge.start();');
 patch('C.step(g,C.TICK);if(releasePending)','labBridge.step(g,C.TICK);if(releasePending)');
 patch('bind("stage",()=>go("map"));','bind("stage",()=>{labBridge.unlock(prefs);begin("stage",null);});');
 patch('>스테이지</button><button id="endless"','>설계 전투 시작</button><button id="endless"');
 patch('bind("endless",()=>{cancelAnimationFrame(raf);begin("endless");});','$("endless").hidden=true;');
 patch('bind("resetTest",()=>{','$("resetTest").hidden=true;bind("resetTest",()=>{');
 patch("C.version+(labPreview?' · "+(modern?"랩 스테이지 체험판":"LAB 13판")+"':'')",'C.version+" · LAB 설계 검수 (미인증)"');
 patch('const title=mode==="stage"?"스테이지 "+battle.node.displayId:"무한 모드";','const title="설계 검수 "+battle.node.displayId;');
 patch('function end(won){cancelAnimationFrame(raf);if(!C.finish(s,g,won))return;persist();go("result");}',`function end(won){cancelAnimationFrame(raf);labBridge.finish(g);const q=labBridge.report(g);screen="packResult";app.innerHTML='<main class="battleResult" data-won="'+won+'" aria-label="설계 검수 결과"><div class="resultStage">LAB · 미인증</div><h1>'+(won?"전투 성공!":q.result==="timeout"?"시간 한계":"전투 종료")+'</h1><section class="resultPanel"><div class="resultStat"><span>몬스터 처치</span><b>'+q.kills+'/'+q.scheduled+'</b></div><div class="resultStat"><span>전투 시간</span><b>'+(q.ticks/60).toFixed(1)+'초</b></div><div class="resultStat"><span>잔여 체력</span><b>'+Math.ceil(q.hp)+'</b></div></section><div class="resultActions"><button class="rasterButton" data-art="upgrade" id="packRetry">다시 도전</button><button class="rasterButton" data-art="neutral" id="packReport">검수 JSON</button><button class="rasterButton" data-art="neutral" id="packHome">메인</button></div><small class="resultVersion">저장·보상·진행도 미반영</small></main>';const root=app.querySelector(".battleResult");bind("packRetry",()=>begin("stage",null));bind("packHome",()=>go("home"));bind("packReport",()=>{const a=document.createElement("a"),u=URL.createObjectURL(new Blob([JSON.stringify(q,null,2)],{type:"application/json"}));a.href=u;a.download="dumshot-game-preview-result.json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);});mainArt().then(a=>{if(root.isConnected)applyMainArt(root,a);}).catch(()=>{});}`);
 patch('go(s.shop?(s.shop.resultPending?"result":"shop"):"'+(modern?'map':'home')+'");','s.shop=null;go("home");');
 // Presentation-only buffer; original emit/advance and combat pose are preserved.
 patch('g.fx.push({kind,x,y,age:0,life,id:++g.fxId,...opts});','g.fx.push({kind,x,y,age:0,life,id:++g.fxId,...opts});labBridge.recordFX(g,g.fx.at(-1));');
 patch('g.fx=g.fx.filter(f=>f.age<f.life);\n    g.playerFlash','g.fx=g.fx.filter(f=>f.age<f.life);labBridge.advanceVisual(g,dt,scroll);\n    g.playerFlash');
 patch('for(const f of g.fx){\n   if(f.age<0)continue;','for(const f of labBridge.effects(g)){\n   if(f.age<0)continue;');
 patch('ctx.globalAlpha=p<.45?1:Math.max(0,(1-p)/.55);','ctx.globalAlpha=(f.labOpacity??1)*(p<.45?1:Math.max(0,(1-p)/.55));');
 patch('ctx.globalAlpha=1;ctx.translate(ox+','ctx.globalAlpha=f.labOpacity??1;ctx.translate(ox+');
 patch('C.weaponPose(g,g.hands[f.side],pose?.renderX??g.x,pose?.renderY??g.y)','labBridge.pose(g,g.hands[f.side],pose?.renderX??g.x,pose?.renderY??g.y)');
 patch('if(game.playerFlash>0)ctx.filter="brightness(1.75) saturate(1.3)";','if(labBridge.flash(game)>0)ctx.filter="brightness("+(1+Math.min(1.5,.75*(game.labFeelProfile?.general.flashFactor??1)))+") saturate(1.3)";');
 patch('p=C.weaponPose(game,hand,0,0)','p=labBridge.pose(game,hand,0,0)');
 patch('kick=Math.min(2.5,(hand.recoil||0)*.5);','kick=Math.min(2.5,labBridge.recoil(game,hand)*.5);');
 patch('drawBattleWeapon(ctx,w,C.weaponPose(game,w,pose.renderX??game.x,pose.renderY??game.y))','drawBattleWeapon(ctx,w,labBridge.pose(game,w,pose.renderX??game.x,pose.renderY??game.y))');
 patch('ctx.imageSmoothingQuality="high";paintGround(ctx,g);','ctx.imageSmoothingQuality="high";paintGround(ctx,g);ctx.translate(...labBridge.shake(g));');
 patch('drawFX(ctx,g,"front",pose);','for(const w of labBridge.cueWarnings(g))token("!",w.q.x+Math.cos(w.angle)*30,w.q.y+Math.sin(w.angle)*30,"#ff9060",19);drawFX(ctx,g,"front",pose);');
 patch('for(const f of g.fx)f.age+=dt;g.fx=g.fx.filter(f=>f.age<f.life);raf=','for(const f of g.fx)f.age+=dt;g.fx=g.fx.filter(f=>f.age<f.life);labBridge.advanceVisual(g,dt,0);raf=');
 patch("})();(function mount(C){","})();\n/* DUMSHOT_BRIDGE_START */\n"+runtime(res)+"\n/* DUMSHOT_BRIDGE_END */\n(function mount(C){");
 return html;
}
function buildRuntime(pack){const res=resolve(pack),html=TL.instrument(res.src.html),core=html.split("<script>")[1].split("})();(function mount(C)")[0]+"})();";return core.replace("g.fx.push({kind,x,y,age:0,life,id:++g.fxId,...opts});","g.fx.push({kind,x,y,age:0,life,id:++g.fxId,...opts});labBridge.recordFX(g,g.fx.at(-1));")+"\n"+runtime(res);}
module.exports={makePack,resolve,buildPreview,buildRuntime};
if(require.main===module){const [input,output]=process.argv.slice(2);fail(input&&output,"usage: node tools/stage-lab/game-bridge.cjs pack.json preview.html");const target=path.resolve(output);fail(target!==path.join(root,"index.html"),"refusing to overwrite production index.html");fs.writeFileSync(target,buildPreview(JSON.parse(fs.readFileSync(input,"utf8")),{baseHref:"./"}),{flag:"wx"});console.log("Unapproved real-game preview built:",target);}
