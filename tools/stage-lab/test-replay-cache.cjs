'use strict';
const A=require('node:assert/strict'),fs=require('node:fs'),p=require('node:path'),os=require('node:os'),R=require('./replay-cache.cjs');
const src=version=>'const a=1;\n  const version="'+version+'";\n  const playtestFingerprints={};\n';
const overlay='  // Growth Lab selected candidates; install only onto matching verified preview input.\n  if(labPreviewMode&&labPreviewFingerprints["1-3"]==="ffffeeee"&&fingerprint(stageData["1-3"])==="ffffeeee"){\n   const next={...stageData["1-3"],... {"route":[[0,207,460]]}};\n   stageData["1-3"]=next;labPreviewFingerprints["1-3"]=fingerprint(next);\n  }\n';
const variant=src('5.97').replace('  const playtestFingerprints',overlay+'  const playtestFingerprints');
A.equal(R.stableEngine(variant),R.stableEngine(src('5.96')));
A.notEqual(R.stableEngine(variant.replace('{"route":[[0,207,460]]}','computeVariant()')),R.stableEngine(src('5.96')));
A.notEqual(R.scope(src('5.96'),[['atlas','a']],'replay-v1'),R.scope(src('5.96'),[['atlas','b']],'replay-v1'));
A.notEqual(R.scope(src('5.96'),[['atlas','a']],'replay-v1'),R.scope(src('5.96'),[['atlas','a']],'replay-v2'));
const tmp=fs.mkdtempSync(p.join(os.tmpdir(),'dumshot-replay-'));
try{
 const id=R.scope(src('5.96'),[],'v1'),a=R.store(tmp,id),one='same stage, exact runtime state',b=()=>R.store(tmp,id);
 A.equal(a.get(one),null);
 const output={stage:'1-3',victory:true,size:53,tick:2300,min:71,remaining:74,shots:10};
 a.set(one,output);
 A.deepEqual(a.get(one),{where:'memory',value:output});
 A.deepEqual(b().get(one),{where:'disk',value:output});
 A.equal(b().get('definition or equipment changed'),null);
 const dir=p.join(tmp,id),file=p.join(dir,fs.readdirSync(dir)[0]);
 fs.writeFileSync(file,'{"broken":');
 A.equal(b().get(one),null);
}finally{fs.rmSync(tmp,{recursive:true,force:true});}
console.log('PASS scope invalidations, guarded overlay, cross-process cache, altered state miss, corrupted data fallback');
