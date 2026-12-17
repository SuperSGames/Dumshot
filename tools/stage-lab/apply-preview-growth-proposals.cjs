// The lab composes only its proven, source-bound proposals. This command never publishes.
const fs=require('node:fs'),a=require('node:assert/strict');
const [source,dest,...paths]=process.argv.slice(2);
a(source&&dest&&source!==dest&&paths.length);
let src=fs.readFileSync(source,'utf8');
const mark='  const playtestFingerprints=';
a.equal(src.split(mark).length,2);
const chosen=paths.map(path=>JSON.parse(fs.readFileSync(path,'utf8')));
a(new Set(chosen.map(x=>x.rawId)).size===chosen.length);
let block='  // Growth Lab selected candidates; install only onto matching verified preview input.\n';
for(const {rawId,base,candidate,stage} of chosen){
 a(/^\d+-[0-4]$/.test(rawId)&&/^[a-f0-9]{8}$/.test(base)&&/^1-\d+$/.test(stage));
 a.equal(candidate.pass,true);
 a.deepEqual(candidate.rows.map(r=>r.policy).sort(),['pistol-skills','save']);
 a(candidate.rows.every(r=>r.answer.result==='won'&&r.idle.result==='lost'));
 const {spawns,design,bossEncounter}=candidate.definition;
 const id=JSON.stringify(rawId),hash=JSON.stringify(base);
 block+=`  if(labPreviewMode&&labPreviewFingerprints[${id}]===${hash}&&fingerprint(stageData[${id}])===${hash}){\n   const next={...stageData[${id}],... ${JSON.stringify({spawns,design,...(bossEncounter===undefined?{}:{bossEncounter})})}};\n   stageData[${id}]=next;labPreviewFingerprints[${id}]=fingerprint(next);\n  }\n`;
}
let text=src.replace(mark,block+mark);
const versions=[...text.matchAll(/const version="(\d+)\.(\d+)";/g)];
a.equal(versions.length,1);
const [declaration,major,minor]=versions[0], next=process.env.DUMSHOT_RELEASE_VERSION??major+'.'+(Number(minor)+1);
a(/^\d+\.\d+$/.test(next)&&next!==major+'.'+minor,'Supply a new numeric preview version');
text=text.replace(declaration,'const version="'+next+'";');
fs.writeFileSync(dest,text,{flag:'wx'});
