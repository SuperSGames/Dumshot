'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const {warningRoom}=require('./warning-room.cjs');
test('only finds reachable straight options in bounds and rejects a wall before an open endpoint',()=>{
 const w={event:'warning',source:'fixture',tick:20,fireTick:50};
 const g={tick:20,x:40,y:40,stats:{speed:120},arenaTick:0};
 const out=warningRoom(w,g,(x,y)=>x>50&&x<57);
 a(out.options.some(o=>o.dx<0));a(!out.options.some(o=>o.dx>0));a(out.options.every(o=>o.length<=48));
 a.equal(out.settledArena,true);
});
test('fails closed for old telemetry or not enough reaction time',()=>{
 const w={event:'warning',source:'source',tick:10,fireTick:18};
 const g={tick:10,x:40,y:40,stats:{speed:120},arenaTick:40};
 const r=warningRoom(w,g,()=>true);a.equal(r.options.length,0);a.equal(r.settledArena,false);
 a.equal(warningRoom(w,{...g,tick:11},()=>true),null);
});
