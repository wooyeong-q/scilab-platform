/* Runner animation is visual only. Positions and contact times come from the race clock. */
(()=>{
'use strict';
const poses=new Map(),sprites=new Map();
const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)');
const clamp=x=>Math.max(0,Math.min(1,x));
function sprite(player){
 const key=JSON.stringify(player.robot||player.avatar);
 if(!sprites.has(key)){
  const img=new Image();
  const art=window.quizRobot.art(player);
  // One cached atlas per outfit. Keep the original hand, wrench and boots.
  // The first 120 units contain the body. The next 90 contain the same
  // character's articulated parts, in the workbench's coordinate system.
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="420" height="288" viewBox="-19 -20 210 144">
   <style>
    .body>ellipse,.body .crew-legs,.body .crew-arm-left,.body .crew-arm-right{display:none}
    .limbs .crew-legs{transform:translateY(14px)}
    .limbs>ellipse,.limbs [data-part]{display:none}
   </style>
   <g class="body">${art}</g><g class="limbs" transform="translate(106 0)">${art}</g></svg>`;
  // Rasterize once per outfit instead of replaying the SVG for every limb.
  img.onload=()=>{
   if(sprites.get(key)!==img)return;
   const sheet=document.createElement('canvas');
   sheet.width=img.naturalWidth;sheet.height=img.naturalHeight;
   const ctx=sheet.getContext('2d');
   if(!ctx)return;
   ctx.drawImage(img,0,0);
   sprites.set(key,sheet);
  };
  img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
  if(sprites.size>=96)sprites.delete(sprites.keys().next().value);
  sprites.set(key,img);
 }
 return sprites.get(key);
}
function sample(id,q,t,dash){
 let a=poses.get(id);
 if(!a||t<a.time||t-a.time>350){
  a={time:t,phase:0,lean:0,pace:0,land:-1000,z:q.z,x:q.x,y:q.y};
  poses.set(id,a);
 }
 const dt=t-a.time,dx=q.x-a.x,dy=q.y-a.y,travel=Math.hypot(dx,dy);
 const stunned=t<q.stunUntil,fall=!!q.fallUntil;
 if(dt>0){
  const stride=travel<dt*.65&&!stunned&&!fall&&!q.open?travel:0;
  const blend=1-Math.exp(-dt/65);
  a.pace+=(clamp(stride*7/dt)-a.pace)*blend;
  a.lean+=(Math.max(-1,Math.min(1,dx*5/dt))-a.lean)*blend;
  if(q.z<1)a.phase+=stride*(dash ? .065 : .078);
  if(a.z>0&&q.z===0&&!fall&&!stunned)a.land=t;
  a.x=q.x;a.y=q.y;a.z=q.z;a.time=t;
 }
 const air=clamp(q.z/23),swing=Math.sin(a.phase)*a.pace*(1-air);
 const impact=clamp((t-a.land)/190);
 const squash=impact===1?0:Math.sin(impact*Math.PI)*Math.exp(-impact*2)*2;
 const bob=(Math.abs(Math.sin(a.phase))*1.85*a.pace+Math.sin(t*.003)*.5*(1-a.pace))*(1-air);
 return {swing,air,impact,squash,bob,lean:a.lean,stunned,fall,pace:a.pace};
}
function joint(c,points,width,ink){
 c.beginPath();c.moveTo(...points[0]);for(let i=1;i<points.length;i++)c.lineTo(...points[i]);
 c.strokeStyle=ink;c.lineWidth=width;c.stroke();
}
function oval(c,x,y,w,h,ink){
 c.fillStyle=ink;c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);c.fill();
}
function draw(c,p,q,foot,top,t,s,mine,dash){
 const pose=sample(p.id,q,t,dash);
 const {swing,air,impact,stunned,fall}=pose,quiet=reduced?.matches;
 const land=quiet?0:pose.squash,lean=quiet?0:pose.lean;
 const lift=quiet?0:pose.bob;
 const white='#f7fafb',trim=mine?'#64ffe7':'#acb5dc';
 c.save();c.translate(foot.x,foot.y);c.scale(s,s);
 if(!fall){
  oval(c,0,1,24-air*6,9-air*2,'#0b103ea6');
  if(mine){
   c.beginPath();c.ellipse(0,0,27-air*4,10-air,0,0,Math.PI*2);
   c.strokeStyle=trim;c.lineWidth=2.5;c.stroke();
  }
  if(impact<1&&!quiet){
   c.save();c.globalAlpha=1-impact;
   for(const side of [-1,1])for(let i=0;i<3;i++){
    const x=side*(14+(19+i*10)*impact),y=3-i*4-Math.sin(impact*Math.PI)*(6+i*3);
    oval(c,x,y,7-i,4-i*.7,i===1?trim:white);
   }
   c.restore();
  }
 }
 c.restore();
 c.save();c.translate(top.x,top.y);c.scale(s,s);
 c.lineJoin='round';c.lineCap='round';
 if(dash&&!fall&&!quiet&&pose.pace>.1){
  c.save();c.translate(0,-20);c.rotate(Math.atan2(q.fx,q.fy*.76));
  for(let i=-2;i<=2;i++){
   const u=(t/190+i*.37+1)%1;
   c.globalAlpha=(1-u)*.85;
   joint(c,[[i*10,10+u*26],[i*12,27+u*50]],i%2?4:2,i%2?trim:white);
  }
  c.restore();
 }
 if(fall){c.translate(0,-30);if(!quiet)c.rotate(t/135);c.scale(.72,.72);c.translate(0,30);}
 const bank=stunned?(quiet ? .08 : Math.sin(t/64)*.12):lean*.105+swing*.025;
 const img=sprite(p);
 if(!(img instanceof Image)||(img.complete&&img.naturalWidth)){
  // Work in the 82 x 100 coordinates of the original robot illustration.
  c.scale(.7,.7);
  const hipY=-18-lift+land*2;
  const stride=quiet?0:swing;
  const ascent=air*clamp(.5+(q.vz||0)/480);
  for(const side of [-1,1]){
   const step=stride*side;
   const raise=Math.max(0,step)*5+air*(side>0?3:1)+ascent*(side>0?2:0);
   const x=side*(10+air*1.5)+1-lean*step*3;
   const tilt=-side*(air*.20+Math.max(0,step)*.14);
   c.save();c.translate(x,-raise);c.rotate(tilt);
   // Boot soles pivot at the ankle. A short axle keeps each boot attached.
   c.fillStyle='#22445d';c.fillRect(-4,Math.min(-13,hipY+raise),8,11);
   const left=side===-1;
   c.drawImage(img,(125+(left?19:45))*2,232,40,40,-10,-18,20,20);
   c.restore();
  }
  c.translate(0,hipY);c.rotate(bank);c.scale(1+land*.035,1-land*.055);
  c.drawImage(img,0,0,240,256,-60,-105,120,128);
  for(const side of [-1,1]){
   const left=side===-1;
   const forward=side*stride;
   const spread=.045+air*.32+ascent*.14+(stunned ? .25 : 0);
   c.save();c.translate(left?-20:21,left?-24:-23);
   c.rotate(-side*(spread+forward*.30));
   // A foreshortened forward stroke keeps the elbows close to the torso.
   c.scale(1,1-Math.max(0,forward)*.22);
   c.drawImage(img,(125+(left?6:56))*2,150,44,76,left?-15:-6,left?-6:-7,22,38);
   c.restore();
  }
  c.scale(1/.7,1/.7);
 }
 if(stunned)for(let i=0;i<3;i++){
  const angle=i*Math.PI*2/3+(quiet?0:t/190);
  c.fillStyle='#ffe048';c.font='bold 16px system-ui';c.textAlign='center';
  c.fillText('✦',Math.cos(angle)*21,-62+Math.sin(angle)*6);
 }
 c.restore();
}
function prune(t){for(const [id,a] of poses)if(t-a.time>1500||a.time>t)poses.delete(id);}
window.quizRunnerArt={draw,sample,prune,reset:()=>poses.clear()};
})();
