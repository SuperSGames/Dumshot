"use strict";
// Reuse only complete, checksum-checked exact replay rows for the current
// deterministic revision. Never transfer local passes or partial battle state.
const fs=require("node:fs"),path=require("node:path"),J=require("./replay-journal.cjs");
function transfer(source,destination,revision=J.revision("raw")){
 const src=path.resolve(source),dst=path.resolve(destination);
 const result={revision,copied:0,reused:0,invalid:0,conflicts:0};
 if(src===dst||!fs.existsSync(path.join(src,revision)))return result;
 const a=J.open({directory:src,revision}),b=J.open({directory:dst,revision});
 for(const entry of fs.readdirSync(path.join(src,revision),{withFileTypes:true})){
  if(!entry.isFile()||!/^[a-f0-9]{64}-\d+\.json$/.test(entry.name))continue;
  const id=entry.name.replace(/-(\d+)\.json$/,":$1"),row=a.read(id);
  if(!row){result.invalid++;continue;}
  const previous=b.read(id),write=b.write(id,row.value);
  if(write?.conflict){
   result.conflicts++;
   const f=path.join(dst,revision,entry.name);
   fs.renameSync(f,f+".conflict-"+Date.now());
   // Do not silently choose between conflicting deterministic replays.
   throw Error("conflicting exact replay during cache transfer: "+id);
  }
  if(write?.ioError){result.invalid++;continue;}
  if(previous)result.reused++;else result.copied++;
 }
 J.prune(dst);return result;
}
const directory=checkpoint=>path.join(path.dirname(path.resolve(checkpoint)),".cache","replay-proof");
module.exports={transfer,directory};
