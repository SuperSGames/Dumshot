'use strict';
const A=require('node:assert/strict'),fs=require('node:fs'),P=require('node:path');
const {loadCore,root}=require('../stage-core.cjs');
const htmlPath=process.argv[2]||P.resolve(root,'index.html');
const assetsRoot=process.argv[3]||P.dirname(htmlPath);
const html=fs.readFileSync(htmlPath,'utf8');
const prop='DumshotCatalog506';
const prev=Object.getOwnPropertyDescriptor(globalThis,prop);
const stage='13-1',original='48520e2b',rebuilt='7ce2c096';
function boot(rows){
 Object.defineProperty(globalThis,prop,{value:rows,writable:true,configurable:true});
 return loadCore(html);
}
try{
 const none=boot(undefined);
 A.equal(none.playtestHasCatalog,false);A.equal(none.stageData[stage],undefined);
 A(none.stageData['1-1'],'catalog-free tools still need region one');
 const assets=[...html.matchAll(/<script src="\/(assets\/lab\/region-catalog-506-v1\/[A-Za-z0-9_-]+\.js)"\s*><\/script>/g)].map(x=>x[1]);
 A.equal(assets.length,6);
 const prefix='(globalThis.DumshotCatalog506??=[]).push(...';
 const rows=assets.flatMap(a=>{const src=fs.readFileSync(P.resolve(assetsRoot,a),'utf8').trimEnd();A(src.startsWith(prefix)&&src.endsWith(');'));return JSON.parse(src.slice(prefix.length,-2));});
 const at=rows.findIndex(row=>row[0]===stage);A(at>=0);A.equal(rows[at][1],original);
 const good=boot(structuredClone(rows));A(good.playtestHasCatalog);A.equal(good.fingerprint(good.stageData[stage]),rebuilt);
 const modified=structuredClone(rows);modified[at][2].design={...modified[at][2].design,revision:521};modified[at][1]=good.fingerprint(modified[at][2]);
 const different=boot(modified);A(different.playtestHasCatalog);A.equal(different.fingerprint(different.stageData[stage]),modified[at][1]);
 const corrupt=structuredClone(rows);corrupt[at][1]='not-a-hash';
 const invalid=boot(corrupt);A.equal(invalid.playtestHasCatalog,false);A.equal(invalid.stageData[stage],undefined);
 console.log('Catalog-free, pinned, independently revised and invalid 2-11 core boots passed');
}finally{delete globalThis[prop];if(prev)Object.defineProperty(globalThis,prop,prev);}
