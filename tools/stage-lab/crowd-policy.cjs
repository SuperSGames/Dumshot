"use strict";
// A short line of pursuing zombies can create a readable dodge/burst window.
// Persistently channelled mobs are still a design defect. Collision, stuck,
// overlap and actual defeats remain independent hard gates.
function classify({samples,overlapSamples,chainSamples,maxOverlapRun,maxChainRun}){
 const ratio=chainSamples/Math.max(1,samples),flags=[],advisories=[];
 if(maxOverlapRun>=4||overlapSamples/Math.max(1,samples)>.12)flags.push("CROWD_OVERLAP");
 if(maxChainRun>=16||ratio>.18)flags.push("CROWD_SINGLE_FILE");
 else if(maxChainRun>=6)advisories.push("TEMPORARY_PURSUIT_CHAIN");
 return {flags,advisories,chainRatio:ratio};
}
module.exports={classify};
