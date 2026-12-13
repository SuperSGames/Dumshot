"use strict";
// Lab presentation only; the shared combat engine and hit positions remain unchanged.
const labFeelImages={};for(const [k,name] of Object.entries({muzzle:"muzzle_flash_2x2.png",zombieHit:"fx_blood_clean.png",hit:"fx_hit_clean.png",wallHit:"fx_hit_clean.png",death:"fx_death_clean.png",hurt:"fx_hit_clean.png",crit:"fx_critical_clean.png",hostile:"enemy_orb.png"})){const i=new Image();i.src="/assets/effects/"+name;labFeelImages[k]=i;}
const labFeelWeapon=new Image();labFeelWeapon.src="/assets/weapons/dumshot_weapons_angular_6x6.png";
let labFeelAudio=null,labFeelLast=-1,labFeelCurrent=null,labFeelNext=0,labFeelVoices=0,labFeelSoundTicks={};
function labFeelReset(){labFeelLast=-1;labFeelCurrent=null;labFeelNext=0;labFeelSoundTicks={};}
function labFeelUnlock(){try{const A=window.AudioContext||window.webkitAudioContext;if(A){labFeelAudio??=new A();if(labFeelAudio.state==="suspended")labFeelAudio.resume().catch(()=>{});}}catch{}}
function labFeelSound(k,p){const e=p.effects[k],g=p.general;if(g.audio&&e.sound&&g.volume>0&&e.soundVolume>0&&labFeelAudio?.state==="running"&&labFeelVoices<12){const a=labFeelAudio,o=a.createOscillator(),v=a.createGain(),t=a.currentTime,len=e.soundMs/1000;labFeelVoices++;o.type=k==="muzzle"||k==="death"?"triangle":"sine";o.frequency.setValueAtTime(e.pitch,t);o.frequency.exponentialRampToValueAtTime(Math.max(30,e.pitch*.55),t+len);v.gain.setValueAtTime(Math.max(.0001,g.volume*e.soundVolume*.18),t);v.gain.exponentialRampToValueAtTime(.0001,t+len);o.connect(v);v.connect(a.destination);o.onended=()=>{labFeelVoices--;o.disconnect();v.disconnect();};o.start(t);o.stop(t+len);}
 if(g.vibration&&e.vibrationMs>0&&typeof navigator.vibrate==="function")try{navigator.vibrate(e.vibrationMs);}catch{}
}
function labFeelPreview(k,p){labFeelUnlock();labFeelSound(k,p);}
function labFeelPaint(c,f,time,data){
 if(!data)return;const p=data.profile,g=p.general,tick=time*60,events=data.events;
 if(labFeelCurrent!==data||tick<labFeelLast||tick-labFeelLast>18){labFeelCurrent=data;labFeelNext=0;labFeelSoundTicks={};while(labFeelNext<events.length&&events[labFeelNext].tick<tick-1)labFeelNext++;}
 if(playing){while(labFeelNext<events.length&&events[labFeelNext].tick<=tick){const e=events[labFeelNext++],q=p.effects[e.kind];if(e.tick>labFeelLast&&(labFeelSoundTicks[e.kind]??-Infinity)+q.soundGap<=e.tick){labFeelSound(e.kind,p);labFeelSoundTicks[e.kind]=e.tick;}}}
 labFeelLast=tick;if(!g.visual)return;
 const active=events.filter(e=>e.visible&&e.start<=tick&&e.end>tick).slice(-g.maxActive);
 const hit=events.findLast(e=>e.kind==="hurt"&&e.tick<=tick&&tick-e.tick<g.shakeTicks);
 c.save();if(hit&&g.shakePx){const a=1-(tick-hit.tick)/g.shakeTicks;c.translate(Math.sin(tick*2.3)*g.shakePx*a,Math.cos(tick*1.7)*g.shakePx*a);}
 const art={pistol:[0,37,65,157],rifle:[1,48,86,155],shotgun:[3,48,86,145]};
 if(labFeelWeapon.complete&&labFeelWeapon.naturalWidth&&f.hands)for(const w of f.hands){const a=art[w.id]??art.pistol,ev=events.findLast(e=>e.kind==="muzzle"&&e.side===w.side&&e.tick<=tick),age=ev?(tick-ev.tick)/60:99,kick=Math.max(0,(w.id==="shotgun"?7:w.id==="rifle"?2.5:4)*g.recoilFactor-age*g.recoilDecay),flip=Math.cos(w.angle)<0?-1:1,rot=w.angle+flip*.22,px=f.player[0]+(w.side?10.3:-9.6)+Math.cos(w.angle)*(18-kick*.5),py=f.player[1]+(w.side?-2.38:-3.49)+Math.sin(w.angle)*(18-kick*.5);c.save();c.translate(px,py);c.rotate(rot);c.scale(1,flip);c.drawImage(labFeelWeapon,a[0]%6*256,Math.floor(a[0]/6)*256,256,256,-a[2]*a[1]/256,-a[3]*a[1]/256,a[1],a[1]);c.restore();}
 for(const e of active){const a=(tick-e.start)/(e.end-e.start),size=e.size*(e.kind==="death"?(.65+.55*a):1),x=e.kind==="hurt"?f.player[0]:e.x,y=(e.kind==="hurt"?f.player[1]-10:e.y),img=labFeelImages[e.kind];c.save();c.globalAlpha=e.opacity*Math.max(0,1-a*.8);if(e.text!=null){c.font="bold "+Math.round(size)+"px sans-serif";c.textAlign="center";c.lineWidth=3;c.strokeStyle="#352a2a";c.fillStyle=e.kind==="playerDamage"?"#ff7373":"#fff5ce";const yy=y-g.textRise*(tick-e.start)/60,xx=x+e.drift*(tick-e.start)/60;c.strokeText(e.text,xx,yy);c.fillText(e.text,xx,yy);}else if(img?.complete&&img.naturalWidth){c.translate(x,y);c.rotate(e.angle);if(e.kind==="muzzle"){const cw=img.naturalWidth/2,ch=img.naturalHeight/2,j=Math.min(3,Math.floor(a*4));c.drawImage(img,j%2*cw,Math.floor(j/2)*ch,cw,ch,-size/2,-size/2,size,size);}else c.drawImage(img,-size/2,-size/2,size,size);}c.restore();}
 if(hit&&g.flashFactor>0){const img=labFeelImages.hurt;if(img.complete&&img.naturalWidth){c.globalAlpha=Math.min(.8,.45*g.flashFactor*(1-(tick-hit.tick)/g.shakeTicks));c.drawImage(img,f.player[0]-40,f.player[1]-40,80,80);}}c.restore();
}
