/* City circuit scenery. Native Canvas geometry; decoration never changes collisions.
   The skyline is rasterized once per district/viewport, not rebuilt every frame. */
(()=>{'use strict';
// The race travels from late afternoon into the city's night shift.
const themes=[
 ['#7757cf','#ff967d','#ffce92','#343563','#51f2da','PLAZA'],
 ['#272575','#a349a5','#ff8489','#2d2b59','#ed86ff','NEON'],
 ['#3274c3','#68cae5','#fff1c0','#30476b','#91f6ff','WIND'],
 ['#533aa0','#f97982','#ffbf71','#383359','#ff9947','POWER'],
 ['#39267c','#8662d7','#ffa8c1','#312950','#cba4ff','ORBIT'],
 ['#12669d','#44caca','#ffe8ae','#234063','#55ffe3','CLOUD'],
 ['#1e185d','#6e3db3','#ff667e','#28234b','#ffe854','CORE']
].map(([high,mid,low,deck,accent,label])=>({
 sky:[high,mid,low],deck,inset:'#575d90',edge:'#f3f1ff',side:'#29284f',
 dark:'#151530',accent,roof:'#6569a3',label
}));
const theme=(M,a,y)=>themes[M.stageAt(Math.max(0,Math.min(y,a.length-1)),a).stage%7];
const noise=n=>{const v=Math.sin(n*127.1+311.7)*43758.5453;return v-Math.floor(v);};
function poly(c,points,fill,stroke,width=1){c.beginPath();points.forEach((p,i)=>i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y));c.closePath();c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}}
function line(c,a,b,color,width){c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);c.stroke();}
function ellipse(c,x,y,rx,ry,color){c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fill();}
function gradient(c,x,y,end,colors){const g=c.createLinearGradient(x,y,x,end);colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));return g;}
function block(c,P,x,y,w,d,z,colors,s,baseZ=0){
 const a=x-w/2,b=x+w/2;
 if(!baseZ)poly(c,[P(a,y),P(b,y),P(b,y+d),P(a,y+d)].map(p=>({x:p.x+12*s,y:p.y+11*s})),'#24456316');
 const top=P(x,y,z),foot=P(x,y,baseZ),front=gradient(c,0,top.y,foot.y,[colors[0],colors[1]]);
 poly(c,[P(a,y,baseZ),P(b,y,baseZ),P(b,y,z),P(a,y,z)],front);
 poly(c,[P(b,y,baseZ),P(b,y+d,baseZ),P(b,y+d,z),P(b,y,z)],colors[1]);
 poly(c,[P(a,y,z),P(b,y,z),P(b,y+d,z),P(a,y+d,z)],colors[2],'#ffffff60',s);
}
let skyLayer;
function background(c,w,h,camX,camY,M,a){
 const q=theme(M,a,camY),key=w+':'+h+':'+q.sky.join(',');
 if(skyLayer?.key!==key){
  const layer=document.createElement('canvas');layer.width=w;layer.height=h;const sky=layer.getContext('2d',{alpha:false});
  sky.fillStyle=gradient(sky,0,0,h,q.sky);sky.fillRect(0,0,w,h);
  // Screen-printed sun, wind streaks and stacked silhouettes. Cached per district.
  const radius=Math.min(h*.14,w*.078);
  sky.save();sky.translate(w*.845,h*.29);
  sky.beginPath();sky.arc(0,0,radius,0,Math.PI*2);sky.clip();
  sky.fillStyle='#fff4bc';sky.fillRect(-radius,-radius,radius*2,radius);
  for(let i=0;i<9;i++)sky.fillRect(-radius,i*radius/9,2*radius,radius/9*(.95-i*.07));
  sky.restore();
  for(let i=0;i<44;i++){
   const x=noise(913+i)*w,y=noise(481+i)*h*.52;
   sky.fillStyle='#fff6c996';sky.fillRect(x,y,2,2);
   if(i%6===0){sky.fillRect(x-3,y,8,1);sky.fillRect(x,y-3,1,8);}
  }
  const city=document.createElement('canvas');city.width=w+320;city.height=h+200;
  const bg=city.getContext('2d');
  for(let layer=0;layer<3;layer++){
   const step=34+layer*22;
   for(let i=0;i*step<city.width;i++){
    const seed=i*7+layer*347,x=i*step,bw=step+2;
    const y=100+h*(.53+layer*.19-noise(seed+3)*.32);
    const paint=['#6b408f88','#4b3576d9','#242052'][layer];
    bg.fillStyle=paint;bg.fillRect(x,y,bw,city.height-y);
    bg.fillRect(x+6,y-9,bw*.56,10);
    if(i%3===0){
     bg.fillRect(x+10,y-43,2,40);ellipse(bg,x+11,y-43,2.5,2.5,'#ffedac');
    }
    bg.fillStyle='#130f363e';bg.fillRect(x,y,bw*.27,city.height-y);
    for(let j=0;j<18;j++){
     const row=y+9+j*13;
     if(row>=city.height)break;
     for(let col=0;col<4;col++){
      const n=noise(seed*39+col*11+j);
      if(n<.5)continue;
      bg.fillStyle=n>.88?'#ffcf7e':n>.72?'#82dbeb99':'#d5b1ff66';
      bg.fillRect(x+4+col*bw*.23,row,bw*.12,4);
     }
    }
    bg.fillStyle='#ffc3ac';bg.fillRect(x,y,bw,2);
   }
  }
  bg.globalAlpha=1;
  skyLayer={key,layer,city};
 }
 c.drawImage(skyLayer.layer,0,0,w,h);
 c.drawImage(skyLayer.city,-160-camX*.12,-98+Math.sin(camY/2200)*34);
}
function scenery(c,P,M,a,near,far,t,s){
 // Foreground roofs are architectural landmarks, spaced to leave skyline visible.
 for(let high=Math.ceil((far+600)/470)*470;high>near-300;high-=470){
  for(const side of [-1,1]){
   const seed=Math.floor(high/470)*17+(side+1)*3,y=high+noise(seed)*95,road=M.trackAt(y,a),q=theme(M,a,y),stage=M.stageAt(y,a).stage;
   const x=road.center+side*(road.width/2+95+noise(seed+4)*100),kind=Math.floor(noise(seed+8)*4);
   if(side===1&&kind===0)continue;
   const podium=(width)=>{
    const p=P(x-width/2,y),depth=490*s;
    c.fillStyle=gradient(c,0,p.y,p.y+depth,[q.side,'#231c51b0','#24174400']);
    c.fillRect(p.x,p.y-1,width*s,depth);
    c.fillStyle='#a1acff26';
    for(let j=1;j<5;j++)c.fillRect(p.x+j*width*s/5,p.y,2*s,depth*.62);
   };
   if(stage===0&&(kind<2)){
    podium(64);
    block(c,P,x,y,64,48,15,[q.side,q.dark,q.edge],s);
    const p=P(x,y+24,32);line(c,P(x,y+24,15),P(x,y+24,65),'#58645e',6*s);
    poly(c,[{x:p.x-27*s,y:p.y-16*s},{x:p.x-23*s,y:p.y-51*s},{x:p.x+2*s,y:p.y-68*s},{x:p.x+31*s,y:p.y-49*s},{x:p.x+27*s,y:p.y-14*s}],'#618f81');
    poly(c,[{x:p.x+2*s,y:p.y-68*s},{x:p.x+31*s,y:p.y-49*s},{x:p.x+27*s,y:p.y-14*s},{x:p.x+2*s,y:p.y-29*s}],'#497467');
   }else if(stage===2&&kind<2){
    podium(94);
    block(c,P,x,y,94,90,28,['#7799b0','#4f738c','#d9dfde'],s);
    for(let col=0;col<3;col++)for(let row=0;row<3;row++){const xx=x-40+col*28,yy=y+8+row*25;poly(c,[P(xx,yy,34),P(xx+24,yy,34),P(xx+24,yy+21,44),P(xx,yy+21,44)],'#507da8','#bedbea',s);}
   }else if(stage===3&&kind<2){
    podium(85);
    block(c,P,x,y,85,65,56,[q.side,q.dark,'#bcc8cc'],s);
    for(const off of [-20,20]){const p=P(x+off,y+30,80),base=P(x+off,y+30,28);line(c,base,p,'#7495a6',21*s);ellipse(c,p.x,p.y,10.5*s,6*s,'#d6e4e7');line(c,{x:p.x-7*s,y:p.y+8*s},{x:p.x+7*s,y:p.y+8*s},'#ffc782',4*s);}
   }else{
    const height=55+noise(seed+30)*75,bw=61+noise(seed+31)*23,d=62+noise(seed+32)*25;
    podium(bw);
    block(c,P,x,y,bw,d,height,[q.side,q.dark,q.roof],s);
    for(let row=0;row<3;row++)for(let col=0;col<3;col++){
     const xx=x-bw/2+10+col*(bw-18)/3,z=height-16-row*24;
     if(z<13)continue;poly(c,[P(xx,y-.5,z),P(xx+7,y-.5,z),P(xx+7,y-.5,z-15),P(xx,y-.5,z-15)],noise(seed+row*3+col)>.25?(noise(seed+row+col)>.5?'#ffc681':'#91e8fe'):q.dark);
    }
    block(c,P,x+4,y+d*.45,bw*.38,20,height+10,[q.roof,q.side,q.edge],s,height);
    const mast=P(x-bw*.25,y+d*.5,height+38);line(c,P(x-bw*.25,y+d*.5,height),mast,q.dark,2*s);ellipse(c,mast.x,mast.y,3*s,3*s,q.accent);
    if(kind===3&&side===-1){const sign=P(x,y,Math.min(height-10,72));c.save();c.translate(sign.x,sign.y);c.fillStyle='#283e54';c.fillRect(-bw*s*.44,-7*s,bw*s*.88,15*s);c.fillStyle='#95d9d4';c.font=`600 ${8*s}px system-ui`;c.textAlign='center';c.fillText(q.label,0,3*s);c.restore();}
   }
  }
 }
}
function surface(c,P,M,a,near,far,t,s){
 const holes=M.gaps(a,near,far);
 for(let high=Math.ceil(far/50)*50;high>near;high-=50){
  const cuts=[high,high-50,...holes.flatMap(g=>[g.start,g.end]).filter(y=>y>high-50&&y<high)].sort((a,b)=>b-a);
  for(let i=0;i<cuts.length-1;i++){
   const y=cuts[i],low=cuts[i+1],mid=(y+low)/2;if(holes.some(g=>mid>g.start&&mid<g.end))continue;
   const q=theme(M,a,mid),top=M.trackAt(y,a),bottom=M.trackAt(low,a);
   const pts=[P(top.center-top.width/2,y),P(top.center+top.width/2,y),P(bottom.center+bottom.width/2,low),P(bottom.center-bottom.width/2,low)];
   const lower=pts.map(p=>({x:p.x,y:p.y+29*s}));poly(c,[pts[0],pts[1],lower[1],lower[0]],q.dark);
   poly(c,[pts[1],pts[2],lower[2],lower[1]],q.side);poly(c,[pts[0],pts[3],lower[3],lower[0]],q.side);
   poly(c,[pts[2],pts[3],lower[3],lower[2]],q.side);poly(c,pts,q.deck);
   for(const side of [-1,1]){
    const edge=(tr,inset)=>tr.center+side*(tr.width/2-inset);
    const strip=(l,r,color)=>poly(c,[P(edge(top,l),y),P(edge(top,r),y),P(edge(bottom,r),low),P(edge(bottom,l),low)],color);
    strip(0,27,'#151530');strip(4,8,q.accent);strip(11,23,Math.floor(mid/50)%2===0?q.edge:q.accent);
    strip(31,33,'#b6bcff80');

   }
   const inset=40,inner=[P(top.center-top.width/2+inset,y),P(top.center+top.width/2-inset,y),P(bottom.center+bottom.width/2-inset,low),P(bottom.center-bottom.width/2+inset,low)];
   c.save();c.globalAlpha=.24;poly(c,inner,q.inset);c.restore();
   if(Math.floor(mid/50)%3===0){line(c,P(bottom.center-bottom.width/2+31,low),P(bottom.center+bottom.width/2-31,low),'#182f452b',s);}
   if(Math.floor(mid/50)%3!==0)for(const off of [-.2,.2])line(c,P(top.center+top.width*off,y),P(bottom.center+bottom.width*off,low),'#dce9ee13',s);
  }
 }
 for(let y=Math.ceil(near/210)*210;y<far;y+=210){
  const road=M.trackAt(y,a),q=theme(M,a,y);if(holes.some(g=>y>g.start-25&&y<g.end+25))continue;
  for(const side of [-1,1]){
   const x=road.center+side*(road.width/2-34),p=P(x,y);ellipse(c,p.x,p.y,5*s,3*s,'#294d762f');
   const light=P(x,y,5);ellipse(c,light.x,light.y,3*s,2*s,'#f8fff2');
  }
  if(road.width>350){
   for(const offset of [0,18]){
    const x=road.center,yy=y+offset;
    poly(c,[P(x-27,yy),P(x,yy+12),P(x+27,yy),P(x+27,yy-9),P(x,yy+3),P(x-27,yy-9)],'#b3c6ff35');
   }
  }
 }
}
function details(c,P,M,a,near,far,t,s){
 for(const wall of M.barriers(a,near,far)){
  const road=M.trackAt(wall.y,a);for(const side of [-1,1]){const p=P(road.center+side*(road.width/2-43),wall.y-72);c.save();c.translate(p.x,p.y);poly(c,[{x:0,y:-10*s},{x:11*s,y:8*s},{x:-11*s,y:8*s}],'#fff0b8aa');c.fillStyle='#9e7867';c.font=`800 ${12*s}px system-ui`;c.textAlign='center';c.fillText('!',0,5*s);c.restore();}
 }
 for(const rotor of M.spinners(t,a,near,far)){
  const p=P(rotor.x,rotor.y);c.strokeStyle='#ffffff46';c.lineWidth=2*s;c.setLineDash([6*s,9*s]);c.beginPath();c.ellipse(p.x,p.y,rotor.length*s,rotor.length*s*.76,0,0,Math.PI*2);c.stroke();c.setLineDash([]);
 }
 // Small flags and inset checkpoint pads add depth without narrowing the road.
 for(const cp of M.checkpoints(a,near,far)){
  const road=M.trackAt(cp,a),q=theme(M,a,cp);
  for(const side of [-1,1]){const x=road.center+side*(road.width/2+8);block(c,P,x,cp-8,20,23,8,[q.side,q.dark,q.edge],s);const foot=P(x,cp),tip=P(x,cp,80);line(c,foot,tip,'#638593',4*s);line(c,P(x,cp,44),P(x,cp,76),'#a0eee0',5*s);}
 }
}
function supply(c,P,box,t,s,wait=0){
 const base=P(box.x,box.y),p=P(box.x,box.y,29+Math.sin(t/780+box.id*1.7)*2.5);
 if(wait>0){c.save();c.strokeStyle='#b4d3dbb0';c.lineWidth=2*s;c.setLineDash([4*s,4*s]);c.beginPath();c.ellipse(base.x,base.y,26*s,10*s,0,0,Math.PI*2);c.stroke();c.setLineDash([]);c.font=`600 ${Math.max(11,13*s)}px system-ui`;c.textAlign='left';c.fillStyle='#dfedf0';c.strokeStyle='#304b5c';c.lineWidth=3*s;const label=Math.ceil(wait/1000)+'초';c.strokeText(label,base.x+34*s,base.y+5*s);c.fillText(label,base.x+34*s,base.y+5*s);c.restore();return;}
 const wave=Math.sin(t/370+box.id);
 ellipse(c,base.x,base.y+5*s,24*s,8*s,'#12123199');
 c.save();c.translate(p.x,p.y-wave*3*s);c.scale(s,s);
 c.rotate(wave*.055);
 const plate=(y,h,r,fill,stroke)=>{
  c.beginPath();c.roundRect(-21,y,42,h,r);c.fillStyle=fill;c.fill();
  if(stroke){c.strokeStyle=stroke;c.lineWidth=3;c.stroke();}
 };
 plate(-20,46,10,'#c45120','#281936');plate(-22,41,9,'#ffc62f','#46203b');
 c.strokeStyle='#fff2a2';c.lineWidth=3;c.beginPath();c.moveTo(-16,0);c.lineTo(-16,-11);c.quadraticCurveTo(-16,-17,-10,-17);c.lineTo(9,-17);c.stroke();
 c.font='1000 33px system-ui';c.textAlign='center';c.fillStyle='#562143';c.fillText('?',0,11);
 const shine=3+3*wave;
 c.fillStyle='#fffadd';c.fillRect(20-shine,-20,2*shine,2);c.fillRect(19,-20-shine,2,2*shine);
 c.restore();
}
function wall(c,P,v,s){
 const left=v.x-v.w/2,right=v.x+v.w/2,y=v.y,z=v.height,low=z<40;
 block(c,P,v.x,y,v.w,v.depth,z,low?['#fa5746','#af2547','#ffab63']:['#bd3f61','#542447','#fc7962'],s);
 const a=P(left+10,y-.1,z-5),b=P(right-10,y-.1,z-5);line(c,a,b,'#ffdf83',4*s);
 for(let x=left+25;x<right-15;x+=62){const p=P(x,y-.2,z*.45);ellipse(c,p.x,p.y,2*s,2*s,'#bfced4b3');if(!low)line(c,P(x+12,y,12),P(x+12,y,z-16),'#20334b55',3*s);}
 if(low){for(const x of [v.x-28,v.x,v.x+28]){line(c,P(x-6,y,39),P(x,y,45),'#fff4c9',3*s);line(c,P(x,y,45),P(x+6,y,39),'#fff4c9',3*s);}}
}
function hazards(c,P,M,a,near,far,t,s){
 for(const beam of M.beams(t,a,near,far)){
  const left=beam.x-beam.w/2,right=beam.x+beam.w/2,color=beam.state===2?'#ff7391':beam.state===1?'#ffe69a':'#83b5c5';
  c.save();c.setLineDash([7*s,8*s]);line(c,P(left,beam.y),P(right,beam.y),beam.state===1?'#ffe69aaa':'#b2d5df55',3*s);c.setLineDash([]);
  for(const x of [left,right]){block(c,P,x,beam.y-12,22,24,42,['#496979','#253c50','#b8d7dc'],s);const lamp=P(x,beam.y,39);ellipse(c,lamp.x,lamp.y,5*s,4*s,color);}
  if(beam.state){const p=P(left,beam.y,26),q=P(right,beam.y,26);c.globalAlpha=beam.state===2?.3:.35+.25*Math.sin(t/85);line(c,p,q,color,(beam.state===2?17:4)*s);c.globalAlpha=1;if(beam.state===2){line(c,p,q,color,6*s);line(c,p,q,'#fff3ed',2*s);}}
  const label=P(beam.x,beam.y-56);c.font=`700 ${Math.max(10,11*s)}px system-ui`;c.textAlign='center';c.fillStyle=color;c.lineWidth=3;c.strokeStyle='#181834';const warning=beam.state===1?'곧 켜짐 · 점프':beam.state===2?'점프해서 통과':'꺼짐 · 지나가세요';c.strokeText(warning,label.x,label.y);c.fillText(warning,label.x,label.y);c.restore();
 }
}

// Warning footprint stays fixed while the ram moves along the vertical axis.
function press(c,P,v,t,s){
 const ground=P(v.x,v.y),head=P(v.x,v.y,v.lift+24),r=v.r*s;
 const light=['#a1b8ef','#ffe55a','#ff4f56'][v.state];
 c.save();c.translate(ground.x,ground.y);
 ellipse(c,0,0,r,r*.76,['#211d41aa','#ffb44b55','#ff384761'][v.state]);
 c.strokeStyle=light;c.lineWidth=3*s;c.setLineDash([8*s,6*s]);c.stroke();c.setLineDash([]);
 if(v.state===1){
  c.fillStyle=light;c.textAlign='center';c.font='900 '+Math.round(36*s)+'px system-ui';c.fillText('!',0,12*s);
 }
 c.translate(0,head.y-ground.y);
 c.fillStyle='#261e44';c.fillRect(-r,0,2*r,20*s);
 ellipse(c,0,20*s,r,r*.48,'#261e44');
 for(let i=-3;i<=3;i++){
  const x=i*r/4,y=Math.sqrt(r*r-x*x)*.48;
  c.fillStyle=i%2?'#ff9051':'#fdcb63';c.fillRect(x-r*.08,y,r*.16,16*s);
 }
 ellipse(c,0,0,r,r*.5,'#8b8dcc');c.lineWidth=3*s;c.strokeStyle='#181a39';c.stroke();
 ellipse(c,0,-s,r*.76,r*.37,'#313057');
 ellipse(c,0,-s,r*.59,r*.28,light);
 c.lineWidth=5*s;c.strokeStyle='#322045';c.beginPath();c.moveTo(-r*.22,-r*.08);c.lineTo(0,r*.08);c.lineTo(r*.22,-r*.08);c.stroke();
 c.restore();
}
function bumper(c,P,b,t,s){
 const p=P(b.x,b.y,b.r*.6),r=b.r*s;
 c.save();c.translate(p.x,p.y);
 ellipse(c,0,r*.84,r*1.05,r*.42,'#11153580');
 ellipse(c,0,0,r,r,'#231838');
 ellipse(c,0,-r*.08,r*.91,r*.91,b.spring?'#de3756':'#b45130');
 ellipse(c,0,-r*.16,r*.84,r*.78,b.spring?'#ff776b':'#f89842');
 if(b.spring){
  ellipse(c,0,-r*.14,r*.66,r*.60,'#47203c');
  c.scale(b.travel?b.direction:1,1);
  if(!b.travel)c.rotate(-.65);
  c.lineWidth=r*.17;c.lineCap='round';c.lineJoin='round';c.strokeStyle='#fff8c1';
  c.beginPath();c.moveTo(-r*.31,-r*.12);c.lineTo(r*.29,-r*.12);
  c.moveTo(r*.05,-r*.38);c.lineTo(r*.31,-r*.12);c.lineTo(r*.05,r*.14);c.stroke();
 }else{
  c.rotate(t/440);c.fillStyle='#ffdc79';c.fillRect(-r*.69,-r*.12,1.38*r,r*.24);
  ellipse(c,0,0,r*.4,r*.4,'#6e2a40');
 }
 c.restore();
}
// A small looping illustration for the entry page. Its performers never join a room.
function preview(canvas){
 if(!canvas)return;
 const c=canvas.getContext('2d'),M=window.quizArenaModel;
 const a={version:2,length:27000,seed:4,course:5};
 const runners=[{id:'demo-a',avatar:4},{id:'demo-b',avatar:1},{id:'demo-c',avatar:2}];
 const still=window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
 let last=-100,loaded=false;
 function loop(now){
  if(!canvas.isConnected)return;
  const t=still?60:now-start;
  if(now-last>=40){
   last=now;
   const rect=canvas.getBoundingClientRect();
   if(rect.bottom>=0&&rect.top<window.innerHeight){
    c.save();c.scale(1.5,1.5);
    background(c,720,400,0,650,M,a);
    // Three-quarter view of a rooftop viaduct.
    c.save();c.translate(360,310);c.rotate(-.19);
    c.fillStyle='#141831';c.fillRect(-440,-83,880,248);
    c.fillStyle='#474375';c.fillRect(-440,-72,880,208);
    const scroll=(t*.22)%100;
    for(let i=-5;i<6;i++){
     const x=i*100-scroll;
     for(const edge of [-80,127]){
      c.fillStyle='#42e7d1';c.fillRect(x,edge,50,17);
      c.fillStyle='#f0eeff';c.fillRect(x+50,edge,50,17);
     }
     c.fillStyle='#b1b9ff65';c.fillRect(x,-2,46,4);c.fillRect(x,80,46,4);
    }
    c.restore();
    for(let i=0;i<3;i++){
     const x=[158,370,534][i]+Math.sin(t/600+i*3)*9,y=[318,301,308][i];
     const phase=(t/1700+i*.26)%1,z=i===1?Math.max(0,Math.sin(phase*4.8))*99:0;
     const q={x:t*.21+i*13,y:i*8,z,vz:Math.cos(phase*4.8),fx:1,fy:.2};
     window.quizRunnerArt.draw(c,runners[i],q,{x,y},{x,y:y-z},t,[1.47,2.22,1.55][i],i===1,true);
    }
    supply(c,(x,y,z=0)=>({x,y:y-z}),{x:655,y:227,id:5},t,1.22);
    c.restore();loaded=true;
   }
  }
  if(!still||!loaded||now-start<1200)requestAnimationFrame(loop);
 }
 const start=performance.now();
 requestAnimationFrame(loop);
}
window.quizArenaScene={preview,press,bumper,background,scenery,surface,details,supply,wall,hazards};
})();
