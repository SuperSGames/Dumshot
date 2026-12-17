const fs=require('fs'),a=require('assert/strict');
const s=fs.readFileSync(process.argv[2]||require('path').join(__dirname,'../../index.html'),'utf8');
const f=s.slice(s.indexOf(' function regionGround(ctx,game){'),s.indexOf(' function paintGround(ctx,game){'));
const im={naturalWidth:1152,naturalHeight:768,getAttribute:()=> 'loaded'};
const recipes={"1-2":[3,2,79,0],"1-24":[4,5,112,0]};
const draw=new Function("regionOneScenes","regionOneAtlas","imageReady",f+";return regionGround;")(recipes,im,()=>true);
function position(id,distance,opts={}){
 const out=[];let y0=0,scale=1;const stack=[];
 const ctx={globalAlpha:1,save(){stack.push([y0,scale]);},restore(){[y0,scale]=stack.pop();},translate(x,y){y0+=y*scale;},scale(x,y){scale*=y;},drawImage(img,x,y,w,h,dx,dy,dw,dh){out.push({id:x/384+y/384*3,top:y0+dy*scale,scale});}};
 a(draw(ctx,{mode:'stage',node:{displayId:id},distance,arenaTick:1800,tick:300,...opts}));return out;
}
const start=position("1-2",100),next=position("1-2",125);
a.equal(next[0].top-start[0].top,25,"texture must travel the same distance as props");
a.deepEqual(position("1-2",1600).map(x=>x.id),[3,3,3],"no mid-fight material change");
const waiting=position("1-24",500,{galagaReadyAt:1800,tick:1758}),fight=position("1-24",500,{galagaReadyAt:1800,tick:1910});
a.deepEqual(waiting,fight,"boss wait and fire do not move or swap the frozen backdrop");
a(waiting.every(x=>x.id===5),"foundry visible before the boss appears");
a(s.includes('const regionOneAtlas=battleImage('),"floor must be in the battle preload, not lazily swapped after entry");
console.log('PASS: exact movement with props, texture stable throughout each stage, boss freeze and preload');
