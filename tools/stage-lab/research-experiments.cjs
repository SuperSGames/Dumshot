"use strict";
function experimentalFactory(C){
 const copy=x=>JSON.parse(JSON.stringify(x)),fail=(x,m)=>{if(!x)throw Error(m)},n=(x,a,b)=>typeof x==="number"&&Number.isFinite(x)&&x>=a&&x<=b,integer=(x,a,b)=>Number.isInteger(x)&&n(x,a,b);
 const schema={
  crowd:{maxAlive:[1,100,true],retryTicks:[1,60,true]},
  actor:{type:["walker","runner","animal","clown"],motion:["chase","straight","zigzag","curve","dash","stationary","escort"],heading:[0,360],speedFactor:[.2,3],amplitude:[0,160],period:[.5,10],activeSeconds:[.25,15],windup:[.25,3],groupSize:[1,24,true],hpFactor:[.25,4],damageFactor:[.1,3],commanderDamage:[0,200],commanderRadius:[10,220]},
  weapon:{side:["0","1","both"],damageFactor:[.1,3],delayFactor:[.25,3],countAdd:[-2,6,true],spread:[0,180]},
  feedback:{noFX:[true,false]},
  boss:{thresholdA:[.1,.95],thresholdB:[.05,.9]}
 };
 const phaseSchema={attack:["aimed","fan","radial","cross"],count:[1,12,true],spread:[0,180],cooldown:[.3,8],windup:[.25,3],bulletSpeed:[40,450],radius:[1,8],life:[.25,5],damageFactor:[.1,3],motion:["stationary","zigzag","curve"],amplitude:[0,160],period:[.5,10]};
 const presets={"군집 밀도 제한":{crowd:{maxAlive:25,retryTicks:15}},"직선 쇄도":{actor:{type:"animal",motion:"straight",heading:90,speedFactor:1.2,activeSeconds:2,groupSize:4}},"빠른 좀비 돌진":{actor:{type:"runner",motion:"dash",speedFactor:1.2,activeSeconds:2.5,windup:.65}},"호위·지휘관 피해":{actor:{type:"walker",motion:"escort",activeSeconds:2.5,groupSize:5,commanderDamage:30,commanderRadius:100}},"대형 체력·단독 단계":{boss:{thresholdA:.7,thresholdB:.35,phaseA:{attack:"fan",count:3,spread:50,cooldown:2.2},phaseB:{attack:"cross",count:4,cooldown:2.5},phaseC:{attack:"fan",count:5,spread:85,cooldown:1.8},solo:{attack:"fan",count:3,spread:65,cooldown:1.8}}},"왼손 화력·연사":{weapon:{side:"0",damageFactor:1.2,delayFactor:.85,countAdd:0}},"이펙트 미사용 비교":{feedback:{noFX:true}}};
 const obj=x=>x&&typeof x==="object"&&!Array.isArray(x);
 function validateFields(o,s,label){fail(obj(o),label+" object required");for(const [k,v] of Object.entries(o)){fail(Object.hasOwn(s,k),"unknown "+label+"."+k);const f=s[k];fail(typeof f[0]==="number"?(f[2]?integer(v,f[0],f[1]):n(v,f[0],f[1])):f.includes(v),"invalid "+label+"."+k);}}
 function validate(input){fail(obj(input)&&Object.keys(input).length>0,"empty experiment");for(const [k,v] of Object.entries(input)){fail(Object.hasOwn(schema,k),"unknown experiment "+k);if(k==="boss"){fail(obj(v),"boss object required");for(const [key,val] of Object.entries(v)){if(["phaseA","phaseB","phaseC","solo"].includes(key))validateFields(val,phaseSchema,"phase");else validateFields({[key]:val},schema.boss,"boss");}fail((v.thresholdB??.35)<(v.thresholdA??.7),"boss phase threshold order");fail(v.phaseA||v.phaseB||v.phaseC||v.solo,"no boss phases");}else validateFields(v,schema[k],k);}
 if(input.crowd)fail(integer(input.crowd.maxAlive,1,100),"maxAlive required");if(input.actor)fail(schema.actor.type.includes(input.actor.type),"actor type required");if(input.weapon)fail(schema.weapon.side.includes(input.weapon.side),"hand required");if(input.feedback)fail(typeof input.feedback.noFX==="boolean","noFX required");return copy(input);}
 function prepare(def,config){
  const p=validate(config),d=copy(def),events=[],seen=new Set(),phases=new Map(),dead=new Set();let prior=[];
  const large=e=>e.type==="tank"||e.type==="boss"||e.behavior?.screenPattern;
  const log=(g,type,x)=>{if(events.length<3000)events.push({tick:g.tick,type,...x});};
  if(p.actor){const a=p.actor;let i=0;for(const e of d.spawns){if(e[1]!==a.type)continue;const size=a.groupSize??4,b={motion:a.motion??"chase",attack:"native",group:"v3-"+Math.floor(i/size),member:i++%size,heading:a.heading??90,speedFactor:a.speedFactor??1,amplitude:a.amplitude??35,period:a.period??2,activeSeconds:a.activeSeconds??2,windup:a.windup??.6,cooldown:2,count:1,spread:0,bulletSpeed:90,radius:2,life:3,damageFactor:1,aimMode:"track",aimAngle:90,range:260};C.validateBehavior(b);e[4]=b;}}
  function start(g){if(p.feedback)g.labNoFX=p.feedback.noFX;if(p.weapon){const a=p.weapon;for(const w of g.hands){if(a.side!=="both"&&String(w.side)!==a.side)continue;w.damage*=a.damageFactor??1;w.delay*=a.delayFactor??1;w.count=Math.max(1,Math.min(16,w.count+(a.countAdd??0)));if(a.spread!==undefined)w.spread=a.spread*Math.PI/180;log(g,"weapon-experiment",{side:w.side,damage:w.damage,delay:w.delay,count:w.count,spread:w.spread});}}}
  function before(g){
   if(p.crowd){let slots=Math.max(0,p.crowd.maxAlive-g.enemies.filter(e=>e.hp>0&&!large(e)).length),delayed=0;const pending=d.spawns.slice(g.spawnIndex);for(const e of pending){if(e[0]>g.tick+1||["tank","boss"].includes(e[1]))continue;if(slots>0)slots--;else{e[0]=g.tick+1+(p.crowd.retryTicks??15);delayed++;}}if(delayed){pending.sort((a,b)=>a[0]-b[0]);d.spawns.splice(g.spawnIndex,pending.length,...pending);log(g,"deferred-spawns",{count:delayed});}}
   if(p.boss){const a=p.boss,ordinary=g.enemies.some(e=>e.hp>0&&!large(e)),future=d.spawns.slice(g.spawnIndex).some(e=>!["tank","boss"].includes(e[1]));for(const e of g.enemies){if(!large(e)||e.hp<=0||!e.behavior?.screenPattern||e.locked!=null)continue;const ratio=e.hp/Math.max(1,e.maxHp),key=!ordinary&&!future&&a.solo?"solo":ratio<=(a.thresholdB??.35)?"phaseC":ratio<=(a.thresholdA??.7)?"phaseB":"phaseA";if(!a[key]||phases.get(e.uid)===key)continue;const b={...e.behavior,...a[key]};C.validateBehavior(b);e.behavior=b;phases.set(e.uid,key);log(g,"boss-phase",{id:e.uid,phase:key,ratio,attack:b.attack,count:b.count});}}
   prior=g.enemies.slice();
  }
  function after(g){if(!p.actor)return;const a=p.actor;for(const e of g.enemies){if(e.type!==a.type||seen.has(e.uid))continue;seen.add(e.uid);if((a.motion??"chase")==="chase")e.speed*=a.speedFactor??1;if(a.hpFactor!==undefined){e.hp*=a.hpFactor;e.maxHp*=a.hpFactor;}if(a.damageFactor!==undefined)e.damage*=a.damageFactor;log(g,"actor-config",{id:e.uid,type:e.type,speed:e.speed,hp:e.hp});}
   if((a.commanderDamage??0)>0&&!g.result){for(const c of prior){if(c.type!==a.type||c.hp>0||c.behavior?.member!==0||dead.has(c.uid))continue;dead.add(c.uid);for(const e of g.enemies){if(e.hp<=0||e.behavior?.group!==c.behavior.group||Math.hypot(e.x-c.x,e.y-c.y)>(a.commanderRadius??100))continue;const damage=Math.min(e.hp,a.commanderDamage);e.hp-=damage;log(g,"commander-damage",{source:c.uid,target:e.uid,damage});}}}}
  return {definition:d,config:p,hooks:{start,before,after,events}};
 }
 return {catalog:()=>copy(presets),validate,prepare};
}
module.exports={factory:experimentalFactory};
