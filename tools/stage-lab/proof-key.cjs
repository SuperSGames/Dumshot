"use strict";
// Canonical value identity, independent of object insertion order or whether
// equal subobjects share a reference. Distinguish missing/undefined, -0,
// non-finite numbers and array holes; never silently collapse unknown types.
const crypto=require("node:crypto");
function canonical(value,ancestors=new Set()){
 if(value===null)return "null";
 switch(typeof value){
  case "undefined":return "~undefined";
  case "boolean":return value?"true":"false";
  case "string":return JSON.stringify(value);
  case "number":return Object.is(value,-0)?"~-0":Number.isFinite(value)?String(value):"~"+String(value);
  case "object":{
   if(ancestors.has(value))throw Error("cyclic replay value");ancestors.add(value);
   let result;
   if(Array.isArray(value))result="["+Array.from({length:value.length},(_,i)=>Object.hasOwn(value,i)?canonical(value[i],ancestors):"~hole").join(",")+"]";
   else{
    if(Object.prototype.toString.call(value)!=="[object Object]")throw Error("unsupported replay value type");
    result="{"+Object.keys(value).sort().map(k=>JSON.stringify(k)+":"+canonical(value[k],ancestors)).join(",")+"}";
   }
   ancestors.delete(value);return result;
  }
  default:throw Error("unsupported replay value type "+typeof value);
 }
}
const hash=value=>crypto.createHash("sha256").update(canonical(value)).digest("hex");
module.exports={canonical,hash};
