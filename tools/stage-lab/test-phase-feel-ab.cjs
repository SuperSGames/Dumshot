'use strict';
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),p=require('node:path');
const A=require('./phase-feel-ab.cjs');
// External snapshots are not committed with the tool. Running unit tests without
// them still tests the generic signal rules and strict fixture mode fails visibly.
const fixtures=process.env.DUMSHOT_FEEL_FIXTURES?JSON.parse(fs.readFileSync(process.env.DUMSHOT_FEEL_FIXTURES,'utf8')):null;
const opts=fixtures&&{integrity:true,files:fixtures.files,assets:fixtures.assets};
test('same fixed replay fingerprints both versions and detects phase deletions separately from normal impact/expiry',{skip:!opts},()=>{
 const {baseline:x,candidate:y,protected:p}=A.compare(opts);
 a.equal(x.result,'won');a.equal(y.result,'won');a.equal(x.input.sha256,y.input.sha256);a.equal(x.input.seed,50);
 a.equal(x.fingerprint,'ff5a9527');a.notEqual(y.fingerprint,x.fingerprint);
 a.deepEqual(x.phase.removed.objects.map(o=>o.kind).sort(),['concrete_barrier','turret_base']);
 a.deepEqual(y.phase.removed.objects,[]);
 a.equal(x.phase.removed.turrets.length,1);a.equal(y.phase.parked.length,1);
 a.equal(x.phase.removed.hostile.length,0,'the actual fixed path has no live bullets at handoff');a.equal(y.phase.removed.hostile.length,0);
 for(const r of [x,y]){
  a(r.destruction.barrel.length>0);a(r.effects.nonlethalEnemyFx.count>0);a.equal(r.effects.enemyKills.count,93);
  a.equal(r.projectiles.unknown.length,0);a(r.projectiles.normal.expired+r.projectiles.normal.offscreen>0);
  a(r.snapshots.some(x=>x.name==='phase-pre'));
  a.equal(r.effectSourceInfluence,'identical-engine-state');
 }
 a.deepEqual(x.boss.volleys.map(v=>v.launched),[5]);a.deepEqual(y.boss.volleys.map(v=>v.launched),[5,4]);
 a(y.boss.warnings.every(w=>w.geometry.reachableSafe>0));a.equal(p.otherStageData,514);
});
test('natural endings and terminal live bullets are never phase erase, unknown disappearance remains visible',()=>{
 const count=A.reconcile([{event:'launch',id:1},{event:'expired',id:1},{event:'launch',id:2},{event:'offscreen',id:2},
 {event:'launch',id:3},{event:'launch',id:4},{event:'launch',id:5}],[4],[5]);
 a.deepEqual(count,{launched:5,normal:{hit:0,blocked:0,expired:1,offscreen:1},phase:1,liveAtEnd:1,unknown:[3]});
});
test('safe directions account for distance budget and obstruction, no danger extrapolation beyond the visible segment',()=>{
 const geometry=A.laneGeometry({visibleSegment:(_,x,y,nx)=>nx>135},
 {x:185,y:220,stats:{speed:165}},[{x:180,y:110,toX:180,toY:380}],{y:220,ticks:22,bulletRadius:5});
 a(geometry.intersections===1&&geometry.reachableSafe>0&&geometry.widestClearance>0);
 a(geometry.checked.every(x=>x.open=== (x.x>135)));
});
test('unknown phase and Fx anchors fail closed',()=>{
 a.throws(()=>A.instrument('You cannot instrument an unknown engine.'),/anchor/);
});

test('same measurement runs five pinned native preview families without mutating their profile results',{skip:!fixtures?.packs||!fixtures?.bridge},()=>{
 const suite=A.packSuite({packs:fixtures.packs,bridge:fixtures.bridge,integrity:true});
 a.equal(suite.measured,5,JSON.stringify(suite.data.filter(x=>x.error)));
 for(const row of suite.data){
  a.equal(row.integrity,'paired-control-match');a.match(row.phaseEvidence,/not applicable/);
  a.equal(row.replay.projectiles.unknown.length,0);a(row.replay.effects.enemyKills.count>0);a(row.replay.pressure.samples>0);
 }
 const [h,f,b,r,q]=suite.data;
 a(h.replay.pressure.peakNearEnemies>20);a(f.profile.formation.dives>0);
 a.equal(b.profile.objects.blastEvents.length,2);a(r.profile.barrage.launched>0);
 a.equal(Object.keys(q.profile.boss.phaseTicks).length,2);
});
