'use strict';
const a=require('node:assert/strict'),test=require('node:test');
const {generateMovementRoutes}=require('./movement-route-candidates.cjs');
const route=[[0,160,150],[35,160,240],[85,245,240],[145,300,260],[220,300,340]];
const bounds={minX:12,maxX:402,minY:12,maxY:668};
const danger={tick:83,x:180,y:235,vx:0,vy:100,weight:32};
const make=(x={})=>generateMovementRoutes({route,trace:[danger],bounds,...x});
test('observed projectile produces lateral pivots and local earlier/later variants, never edits the input',()=>{
 const snapshot=structuredClone(route);const rows=make();
 a.deepEqual(new Set(rows.map(r=>r.kind)),new Set(['pivot-left','pivot-right','earlier','later']));
 a.deepEqual(route,snapshot);a.deepEqual(rows,make());
 for(const r of rows){a.equal(r.observedTick,83);a.deepEqual(r.route[0],route[0]);
  a(r.route.every((point,i)=>i===0||point[0]>r.route[i-1][0]));
  if(r.kind.startsWith('pivot')){
   const branch=r.route.find(q=>!route.some(p=>p.join()===q.join()));a(branch[0]<83);a.equal(branch[2],235);
   a(Math.abs(branch[1]-180)<=3*(83-branch[0]));
   for(const p of route)a(r.route.some(q=>q.join()===p.join()));
  }
 }
 a(rows.find(x=>x.kind==='earlier').route[2][0]<85);a(rows.find(x=>x.kind==='later').route[2][0]>85);
});
test('only the inward lateral path can be considered near an arena wall, with no coordinate clamp',()=>{
 const rows=make({trace:[{...danger,x:13}]});
 const pivots=rows.filter(r=>r.kind.startsWith('pivot'));a.equal(pivots.length,1);
 for(const r of rows)for(const [,x,y] of r.route)a(x>=bounds.minX&&x<=bounds.maxX&&y>=bounds.minY&&y<=bounds.maxY);
});
test('reject blocked segments, unrealistic moves, invalid telemetry and bad authored routes',()=>{
 a.deepEqual(make({canTraverse:()=>false}),[]);
 a.equal(make({speedPerTick:.5}).filter(r=>r.kind.startsWith('pivot')).length,0);
 a.deepEqual(make({trace:[{...danger,x:10000},{...danger,y:NaN},{...danger,tick:-1},{...danger,tick:7201}]}),[]);
 a.throws(()=>make({route:[[0,12,20],[0,18,25]]}),/authored route/);
 a.throws(()=>make({route:[[0,-1,20],[12,18,25]]}),/authored route/);
 a.throws(()=>make({limit:13}),/limit/);
});
test('actual earlier origin and map collision callback can veto otherwise possible pivots',()=>{
 const rows=make({trace:[{...danger,origin:{tick:58,x:310,y:235}}]});
 a.equal(rows.filter(r=>r.kind.startsWith('pivot')).length,0);
 const ret=make({canTraverse:(from,to)=>!(from[1]===180&&to[1]<180)});
 a(!ret.some(r=>r.kind.startsWith('pivot')&&r.route.some(([t,x,y])=>t<83&&x<180&&y===235)));
 a(ret.some(r=>r.kind.startsWith('pivot')));
});
test('deduplication is independent of telemetry order and enforces the configured budget',()=>{
 const trace=[danger,{...danger},{...danger,tick:84,weight:20},{...danger,tick:142,x:190,weight:50}];
 const x=make({trace,limit:3});a.equal(x.length,3);
 a.deepEqual(x,make({trace:trace.slice().reverse(),limit:3}));
 a.equal(new Set(x.map(r=>JSON.stringify(r.route))).size,x.length);
 a(x.some(r=>r.observedTick===142));a.deepEqual(make({limit:0}),[]);
});
test('restores the original held target after a short pivot, never issues an appended forever detour',()=>{
 const rows=make({trace:[{...danger,tick:246,y:340,x:300}]});
 const d=rows.find(r=>r.kind.startsWith('pivot'));a(d);
 a.deepEqual(d.route.at(-1).slice(1),route.at(-1).slice(1));a(d.route.at(-1)[0]>246&&d.route.at(-1)[0]<=258);
});
