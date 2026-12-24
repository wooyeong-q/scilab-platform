/* Manual movement, a full-screen arena and question-only modal. */
(()=>{'use strict';
const M=window.quizArenaModel,N=window.quizArenaSync,FX=window.quizArenaFX,SCN=window.quizArenaScene,esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let state=null,root,send,isBusy,questionHTML,received=0,canvas,ctx,raf=0,lastDraw=0,local=null,visual=null,keyboard=new N.Keyboard(),touch={x:0,y:0},dashLocked=false,lastSend=0,lastInput='',seq=0,queuedUse=null,usingItem=null,queuedClose=false,picking=-1,pickAt=0,focus='',room='',role='',popupKey='',lastStage=-1,bannerUntil=0,rosterAt=0,camY=0,camX=0;
const ownView=new window.quizArenaMotion.LocalView(),effectView=new window.quizArenaMotion.EffectView();let effectsDirty=false,lastHitQueued='';
let simulated=new Map(),pending=[],timeline=new N.Timeline(),lastQueued=0,lastAck=0,connectionLost=false,renderDt=16;let liveConnected=false,liveFast=false;const remoteTracks=new Map(),remoteAnchors=new Map();const dialog=document.createElement('dialog');dialog.id='arena-question';dialog.className='arena-question-popup';dialog.setAttribute('aria-labelledby','question-title');document.body.append(dialog);
function clock(){return Math.min(state.durationSeconds*1000,timeline.now());}
function predicted(p,t=clock()){return M.advanceRunner(p.runner,t,state.arena,state.arenaEffects,p.id);}
function clearControls(reason){dashLocked=false;keyboard.clear();touch={x:0,y:0};padPointer=null;root?.querySelector('[data-arena-pad] i')?.style.setProperty('transform','translate(0,0)');lastInput='';queuedUse=null;}
function controls(){const k=keyboard.controls();return{x:touch.x+k.x,y:-touch.y+k.y,dash:dashLocked||k.dash};}
function clamp(v){return Math.max(-1,Math.min(1,v));}
let ownPredictions=new Set();
function ownEffects(s=state){ownPredictions=new Set();if(!s?.player||s.realtime)return s?.arenaEffects||[];const effects=M.localCombatEffects(s.player.id,local||s.player.runner,s.ranking,s.arenaEffects);ownPredictions=new Set(effects.filter((e,i)=>s.arenaEffects[i].shared&&!e.shared).map(e=>e.id));return effects;}
function nudge(j=false,heartbeat=false){if(!local||!state||state.status!=='running'||state.player?.finish||dialog.open||connectionLost)return;const c=controls(),dx=Math.round(clamp(c.x)*100)/100,dy=Math.round(clamp(c.y)*100)/100,d=c.dash,input=dx+','+dy+','+Number(d);if(!j&&!heartbeat&&input===lastInput)return;const at=Math.round(clock()),event={dx,dy,jump:j,dash:d,at,seq:++seq};lastInput=input;lastQueued=performance.now();pending.push(event);window.quizArena.sendInput?.(event);if(pending.length>96)pending=pending.slice(-96);local=M.control(M.advanceRunner(local,at,state.arena,ownEffects(),state.player.id),dx,dy,j,d,at,event.seq);}
function ranked(){const t=clock();return N.orderPlayers(state.ranking.map(p=>{
 const mine=p.id===state.player?.id,track=remoteTracks.get(p.id);
 // Server poses already contain settled movement and collisions. Replaying
 // stale peer runners here duplicates physics and stalls rendering on effects.
 const streamed=!mine&&state.realtime?track?.sample(M,t,state.arena,state.arenaEffects,p.id):null;
 const previous=simulated.get(p.id)||p.runner,r=mine&&local?local:streamed||(t-previous.t<100?previous:M.advanceRunner(previous,t,state.arena,state.arenaEffects,p.id));
 simulated.set(p.id,r);const shown=mine?r:streamed||track?.sample(M,t,state.arena,state.arenaEffects,p.id)||r;
 return {p,r,shown,hitHints:remoteTracks.get(p.id)?.hitHints};
}),state.liveRanks||state.ranking.map(p=>p.id));}
function shell(s){const student=!!s.player;return `<section class="arena-shell"><canvas class="arena-canvas" tabindex="-1" aria-label="자유롭게 이동하고 점프하는 입체 장애물 경기장"></canvas><div class="arena-top"><div class="arena-rank"><small>${student?'현재 순위':'학급 라이브'}</small><strong data-arena-rank>출발 준비</strong></div><div class="arena-stage-name"><span>SKY RUN · ${esc(s.code)}</span><b data-arena-stage>출발 광장</b><em data-arena-progress>0%</em><small data-arena-distance>코스 진행 상황</small></div><div class="arena-top-right"><div class="arena-clock"><small>남은 시간</small><b data-timer>--:--</b></div>${window.quizAudio?.button()||''}<button data-arena-action="fullscreen" aria-label="경기장 전체 화면"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/></svg></button><button data-arena-action="roster" aria-label="우리 반 순위"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M9 5h11M9 12h11M9 19h11M3 5h2M3 12h2M3 19h2"/></svg></button></div></div><div class="arena-banner" data-arena-banner hidden></div><div class="arena-state-bubble" data-arena-state hidden></div><div class="arena-leaderboard" data-arena-roster hidden></div><div class="arena-course-progress"><div data-arena-dots></div><span>START</span><span>FINISH</span></div>${s.arena.energy?`<div class="arena-energy" data-arena-energy-panel><div><span class="arena-energy-symbol" aria-hidden="true">ϟ</span><b>에너지</b><output data-arena-energy>100</output></div><progress data-arena-energy-bar max="100" value="100" aria-label="로봇 에너지"></progress><small><span data-arena-energy-speed>속도 100%</span><span data-arena-energy-drain>정답 +45</span></small></div>`:''}${student?`<div class="arena-key-guide" aria-label="조작 안내와 현재 입력"><span class="arena-direction-keys" aria-label="이동 키"><kbd data-arena-key="up">W ↑</kbd><kbd data-arena-key="left">A ←</kbd><kbd data-arena-key="down">S ↓</kbd><kbd data-arena-key="right">D →</kbd></span><span><kbd data-arena-key="dash">Shift</kbd> 대시</span><button class="arena-dash-lock" data-arena-action="dash-lock" aria-pressed="false" aria-keyshortcuts="E" title="한 번 켜면 Shift 없이 방향키만으로 대시합니다"><kbd>E</kbd><span data-arena-dash-lock-label>대시 고정 끔</span></button><button class="arena-jump-button" data-arena-action="jump" aria-keyshortcuts="Space J" title="Space 또는 J 키, 이 버튼으로 점프합니다"><kbd>Space / J</kbd> 점프 · 클릭</button><span>1·2·3 아이템</span></div><div class="arena-inventory" aria-label="경기 아이템"><div class="arena-inventory-label"><b>내 아이템</b><span data-arena-help>1·2·3키 또는 눌러 사용</span></div><div class="arena-slots" data-arena-slots></div></div><div class="arena-touch-pad" data-arena-pad role="group" aria-label="이동 조이스틱"><span>이동</span><i></i></div><div class="arena-touch-actions"><button data-arena-action="dash" aria-pressed="false" aria-label="대시 켜기, 다시 누르면 끄기">대시<small>눌러 켜기</small></button><button data-arena-action="jump">점프</button></div><div class="arena-finish-note" data-arena-finish hidden></div>`:`<div class="arena-teacher-controls"><button data-action="${s.status==='paused'?'resume':'pause'}" data-mutate>${s.status==='paused'?'계속하기 ▶':'잠깐 멈추기 Ⅱ'}</button><button data-action="manage">참여자</button><button data-action="confirm-end">경기 종료</button></div><div class="arena-observer-note">순위에서 친구를 누르면 그 친구를 따라갑니다.</div>`}<div class="arena-pause" data-arena-pause hidden><b>경기 일시 정지</b><span>선생님이 다시 시작할 때까지 기다려 주세요.</span></div></section>`;}
function result(s){const me=s.player;return `<section class="arena-results"><span class="eyebrow">SKY RUN · FINISH</span><h1>${me?me.finish?`최종 ${me.finish.place}등 완주!`:'이번 경주가 끝났어요':'우리 반 최종 도착 순위'}</h1><p>결승선에 도착한 순서로 등수가 정해집니다. 미완주는 종료 시 위치로 표시합니다.</p><div class="arena-result-list">${s.ranking.map((p,i)=>{const r=p.runner;return `<article>${window.quizCrew.icon(p)}<strong>${p.finish?p.finish.place+'등':'미완주'}</strong><span>${esc(p.nickname)}<small>${p.finish?'결승선 통과':`진행 ${Math.floor(r.y/s.arena.length*100)}% · 위치 ${i+1}위`}</small></span><span class="arena-learning">정답 ${p.correct} / 도전 ${p.attempted}</span></article>`;}).join('')}</div>${me?.review?.length?`<section class="arena-review"><h2>한 번 더 살펴보기</h2>${me.review.map(q=>`<details><summary>${esc(q.prompt)}</summary><p>${esc(q.answer)} · ${esc(q.explanation)}</p></details>`).join('')}</section>`:''}<div class="center-actions">${!me?'<button class="button primary" data-arena-action="csv">결과 CSV 저장</button><button class="button secondary" data-action="new-game">새 경기 만들기</button>':'<button class="button primary" data-action="home">다음 경기 참여</button>'}</div></section>`;}
function sync(el,s,act,busy,qHTML){const currentRole=s.player?'student':'teacher',different=room!==s.code||role!==currentRole;if(different){window.quizRunnerArt.reset();checkpointOwner=null;effectView.clear();effectsDirty=false;lastHitQueued='';ownView.reset();room=s.code;role=currentRole;canvas=null;clearControls('room');local=null;visual=null;usingItem=null;queuedClose=false;focus='';picking=-1;lastStage=-1;popupKey='';pending=[];seq=0;timeline=new N.Timeline();remoteTracks.clear();remoteAnchors.clear();}
 // A poll started before a push must not replace a newer peer anchor.
 if(state&&state.code===s.code&&state.roomRevision===s.roomRevision&&state.arenaRevision===s.arenaRevision){const previous=new Map(state.ranking.map(p=>[p.id,p]));s.ranking=s.ranking.map(p=>p.id!==s.player?.id&&(previous.get(p.id)?.version||0)>(p.version||0)?previous.get(p.id):p);}
 const previousClock=local&&state?clock():null;
 state=s;if(s.status!=='running'||s.player?.runner.open||s.player?.finish)queuedUse=null;root=el;send=act;isBusy=busy;questionHTML=qHTML;received=performance.now();lastAck=received;connectionLost=false;timeline.sync(s.raceClock,s.status,s._transitMs||0,received,!!s.realtime&&!!s.player&&!s.player.finish);const nextSimulated=new Map();for(const p of s.ranking){const r=p.runner,key=[r.seq,r.t,r.open,r.boostUntil,r.shieldUntil,r.finishAt,s.arenaRevision,s.status].join(':');nextSimulated.set(p.id,remoteAnchors.get(p.id)===key&&simulated.has(p.id)?simulated.get(p.id):r);remoteAnchors.set(p.id,key);if(p.id!==s.player?.id){let track=remoteTracks.get(p.id);if(!track){track=new N.RemoteTrack();track.setLive(liveConnected);remoteTracks.set(p.id,track);}track.push(r,clock());}}for(const id of remoteTracks.keys())if(!nextSimulated.has(id))remoteTracks.delete(id);simulated=nextSimulated;document.body.classList.toggle('arena-mode',!!s.arena&&s.status!=='lobby');document.body.classList.remove('course-mode');if(!s.arena||s.status==='lobby'){if(dialog.open)dialog.close();return;}
 if(s.status==='ended'){if(dialog.open)dialog.close();root.innerHTML=result(s);return;}
 if(!canvas?.isConnected){root.innerHTML=shell(s);canvas=root.querySelector('canvas');ctx=canvas.getContext('2d');}
 if(s.player){seq=Math.max(seq,s.player.runner.seq);pending=pending.filter(e=>e.seq>s.player.runner.seq);if(s.player.runner.open||s.player.finish||s.status!=='running')pending=[];const before=local?M.advanceRunner(local,previousClock??clock(),s.arena,ownEffects(s),s.player.id):null;timeline.ensureAtLeast(s.player.runner.t);const at=clock();local=N.reconcile(M,s.player.runner,pending,at,s.arena,ownEffects(s),s.player.id,before);ownView.correct(before,local,previousClock!==null&&Math.abs(at-previousClock)>1);
  if(s.player.runner.open&&s.status==='running'&&!s.player.finish){clearControls('question');dialog.removeAttribute('aria-busy');delete dialog.dataset.pending;const key=JSON.stringify(s.player.turn);if(key!==popupKey){popupKey=key;dialog.innerHTML=`<div class="arena-popup-top"><span>문제 풀기 · 에너지 충전</span><button data-arena-action="close-question" aria-label="문제 닫고 경기로 돌아가기">✕</button></div><p class="arena-popup-rule">문제를 푸는 동안 내 로봇은 멈추고 보호됩니다.</p>${questionHTML(s)}`;}if(!dialog.open)dialog.showModal();}
  else if(dialog.open){dialog.close();popupKey='';canvas?.focus({preventScroll:true});}
  renderBag();
  const finish=root.querySelector('[data-arena-finish]');finish.hidden=!s.player.finish;if(s.player.finish)finish.innerHTML=`<strong>🏁 ${s.player.finish.place}등 완주!</strong><span>친구들의 경주를 관전하고 있어요.</span>`;
 }
 const pause=root.querySelector('[data-arena-pause]');pause.hidden=s.status!=='paused';if(s.status==='paused'){clearControls('pause');const b=root.querySelector('.arena-teacher-controls [data-action]');if(b){b.dataset.action='resume';b.textContent='계속하기 ▶';}if(dialog.open)dialog.close();}else{const b=root.querySelector('.arena-teacher-controls [data-action]');if(b){b.dataset.action='pause';b.textContent='잠깐 멈추기 Ⅱ';}}
 if(!raf)raf=requestAnimationFrame(frame);
}
function renderInputGuide(){const guide=root?.querySelector('.arena-key-guide');if(!guide)return;const k=keyboard.keys,held={up:k.has('w')||k.has('ArrowUp'),left:k.has('a')||k.has('ArrowLeft'),down:k.has('s')||k.has('ArrowDown'),right:k.has('d')||k.has('ArrowRight'),dash:keyboard.shift},signature=Object.values(held).map(Number).join('')+':'+Number(dashLocked);if(guide.dataset.input===signature)return;guide.dataset.input=signature;for(const el of guide.querySelectorAll('[data-arena-key]')){const active=held[el.dataset.arenaKey];el.dataset.active=String(active);el.setAttribute('aria-label',el.textContent+(active?' 눌림':' 해제'));}guide.querySelector('[data-arena-action="dash-lock"]').setAttribute('aria-pressed',String(dashLocked));guide.querySelector('[data-arena-dash-lock-label]').textContent=dashLocked?'대시 고정 켬':'대시 고정 끔';}
function toggleDashLock(){if(!state?.player||state.status!=='running'||state.player.finish||dialog.open||document.querySelector('#dialog[open]'))return;dashLocked=!dashLocked;renderInputGuide();nudge();}
function canUseItem(){return !!(canvas?.isConnected&&state?.arena&&state.status==='running'&&state.player&&!state.player.finish&&!state.player.runner.open&&!dialog.open&&!document.querySelector('#dialog[open]')&&!connectionLost&&!(local||state.player.runner).fallUntil&&clock()>=M.COUNTDOWN);}
function renderBag(){const holder=root?.querySelector('[data-arena-slots]');if(!holder||!state?.player)return;const gear=state.player.gear,request=queuedUse||usingItem,blocked=!canUseItem()||!!request;const html=[0,1,2].map(i=>`<button data-arena-slot="${i}" class="${request?.slot===i?'using':''}" ${gear[i]&&!blocked?'':'disabled'} aria-keyshortcuts="${i+1}" aria-label="${i+1}번 ${gear[i]?esc(M.GEAR_NAMES[gear[i]])+' 사용':'빈 칸'}" title="${gear[i]?esc(M.GEAR_HELP[gear[i]])+' · '+(i+1)+'키 또는 눌러 사용':'문제 상자에서 아이템을 얻으세요'}"><kbd>${i+1}</kbd><span>${gear[i]?FX.icon(gear[i]):'?'}</span><b>${gear[i]?M.GEAR_NAMES[gear[i]]:'빈 칸'}</b></button>`).join('');if(holder._html!==html){holder.innerHTML=html;holder._html=html;}const help=root.querySelector('[data-arena-help]');if(help)help.textContent=request?'사용 중…':gear.length?'1·2·3키 또는 눌러 사용':'정답을 맞히면 아이템 획득';}
function text(t,x,y,size=18,color='#163550',align='center'){ctx.font=`800 ${size}px system-ui,"Noto Sans KR",sans-serif`;ctx.fillStyle=color;ctx.textAlign=align;ctx.fillText(t,x,y);}
function polygon(points,fill,stroke){ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=2;ctx.stroke();}}
const colors=[['#67d5c7','#329f9c'],['#f7d767','#dba644'],['#e8a8dc','#b979b9'],['#bab1fa','#847cc8'],['#b9dd78','#81ac4a'],['#8ccbee','#519ecb'],['#f5b48d','#cf815d']];
function draw(r,players,lead,t){const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio||1,2);if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
 const scale=Math.min(w/830,h/590,1.4),tilt=.76,a=1-Math.exp(-renderDt/85),mine=state.player?.id===lead.id;if(!visual||Math.hypot(r.x-visual.x,r.y-visual.y)>900){visual={x:r.x,y:r.y,z:r.z};camY=r.y;camX=M.center(r.y);}visual=mine?ownView.sample(r,renderDt):{x:r.x,y:r.y,z:r.z};camY=mine?visual.y:camY+(visual.y-camY)*a;camX+=(M.center(visual.y)-camX)*(1-Math.exp(-renderDt/160));const P=(x,y,z=0)=>({x:w/2+(x-camX)*scale,y:h*.67-(y-camY)*scale*tilt-z*scale});
 const near=Math.max(5,camY-(h*.5/scale)),far=Math.min(state.arena.length+170,camY+(h*.9/scale)),holes=M.gaps(state.arena,near,far);
 SCN.background(ctx,w,h,camX,camY,M,state.arena);SCN.scenery(ctx,P,M,state.arena,near,far,t,scale);SCN.surface(ctx,P,M,state.arena,near,far,t,scale);SCN.details(ctx,P,M,state.arena,near,far,t,scale);
 for(const cp of M.checkpoints(state.arena,near,far)){if(cp<near||cp>far)continue;const road=M.trackAt(cp,state.arena),a=P(road.center-road.width/2+10,cp),b=P(road.center+road.width/2-10,cp);ctx.strokeStyle='#71ffe8c0';ctx.setLineDash([10*scale,9*scale]);ctx.lineWidth=3*scale;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();ctx.setLineDash([]);const f=P(road.center-road.width/2+30,cp,26);text(cp===100?'START':'CHECKPOINT',f.x,f.y,Math.max(10,12*scale),'#99fff2','left');}
 // Gaps retain visible edges so jumping has a clear take-off point.
 for(const y of holes.flatMap(g=>[g.start,g.end])){if(y<near||y>far)continue;const road=M.trackAt(y,state.arena),a=P(road.center-road.width/2,y),b=P(road.center+road.width/2,y);ctx.strokeStyle='#ecc18c';ctx.lineWidth=7*scale;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();}
 for(const belt of M.conveyors(state.arena,near,far))for(let y=Math.max(belt.start,near);y<belt.end&&y<far;y+=62){const road=M.trackAt(y,state.arena),dir=state.arena.version===1?(Math.floor((y-belt.start)/110)%2?1:-1):Math.sign(belt.vx);for(let x=-road.width/2+55;x<road.width/2-25;x+=100){const p=P(road.center+x+((t/18)%35)*dir,y);text(dir>0?'››':'‹‹',p.x,p.y,30*scale,'#c6d8dc7a');}}
 for(const wind of M.fans(state.arena,near,far)){const y=(Math.max(near,wind.start)+Math.min(far,wind.end))/2,road=M.trackAt(y,state.arena),side=wind.force>0?-1:1,origin=P(road.center+side*(road.width/2+32),y,24);ctx.save();ctx.translate(origin.x,origin.y);ctx.strokeStyle='#375364';ctx.lineWidth=5*scale;ctx.beginPath();ctx.arc(0,0,24*scale,0,Math.PI*2);ctx.stroke();ctx.rotate(t/240);for(let i=0;i<3;i++){ctx.rotate(Math.PI*2/3);polygon([{x:0,y:0},{x:7*scale,y:-20*scale},{x:-7*scale,y:-16*scale}],'#c4d4d9','#486775');}ctx.restore();for(let line=0;line<6;line++){const yy=Math.max(near,wind.start)+((line*67+t/20)%(Math.max(1,Math.min(far,wind.end)-Math.max(near,wind.start)))),track=M.trackAt(yy,state.arena),xx=track.center+(((t/8+line*71)%track.width)-track.width/2)*-side,p=P(xx,yy);ctx.strokeStyle='#f4ffff99';ctx.lineWidth=2*scale;ctx.beginPath();ctx.moveTo(p.x-side*30*scale,p.y);ctx.lineTo(p.x+side*14*scale,p.y);ctx.stroke();}}
 for(const tile of M.tileRows(state.arena,near,far))for(let col=0;col<5;col++){const y=tile.y,road=M.trackAt(y+45,state.arena),tw=road.width/5,x=road.center-road.width/2+col*tw,kind=M.tileDanger(x+tw/2,y+40,t,state.arena),pts=[P(x+2,y),P(x+tw-2,y),P(x+tw-2,y+93),P(x+2,y+93)];polygon(pts,kind===2?'#293847':kind===1?'#dca562':'#94a1a7',kind===2?'#536775':'#c6d5d980');if(kind===1){const p=P(x+tw/2,y+45);text('!',p.x,p.y,25*scale,'#86592d');}if(kind===2){const a=P(x+7,y+6),b=P(x+tw-7,y+6);ctx.strokeStyle='#25385a';ctx.lineWidth=6*scale;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();}}
 function post(x,y,z,fill,radius=14){const p=P(x,y),top=P(x,y,z);ctx.fillStyle='#15396725';ctx.beginPath();ctx.ellipse(p.x,p.y+8*scale,radius*scale,7*scale,0,0,Math.PI*2);ctx.fill();ctx.strokeStyle=fill;ctx.lineWidth=radius*2*scale;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(top.x,top.y);ctx.stroke();ctx.lineCap='butt';return top;}
 for(const g of M.gates(t,state.arena,near,far)){if(g.y<near||g.y>far)continue;const road=M.trackAt(g.y,state.arena),left=road.center-road.width/2,right=road.center+road.width/2,half=g.width/2;for(const [a,b] of [[left,g.gap-half],[g.gap+half,right]]){const pts=[P(a,g.y,65),P(b,g.y,65),P(b,g.y),P(a,g.y)];polygon(pts,'#e54844','#481c40');polygon([P(a,g.y,65),P(b,g.y,65),P(b,g.y+28,65),P(a,g.y+28,65)],'#ffae5d');for(let x=a+18;x<b-8;x+=42){const end=Math.min(x+12,b-4);polygon([P(x,g.y,15),P(end,g.y,15),P(end-6,g.y,34),P(x-6,g.y,34)],'#394957');}}post(g.gap-half-2,g.y,78,'#526a78',9);post(g.gap+half+2,g.y,78,'#526a78',9);}
 for(const wall of M.barriers(state.arena,near,far))SCN.wall(ctx,P,wall,scale);
 for(const s of M.spinners(t,state.arena,near,far)){post(s.x,s.y,30,'#34566a',22);for(let arm=0;arm<s.arms;arm++){const angle=s.angle+arm*Math.PI/2,a=Math.cos(angle)*s.length,b=Math.sin(angle)*s.length,p1=P(s.x-a,s.y-b,20),p2=P(s.x+a,s.y+b,20);ctx.strokeStyle=arm?'#ff4b68':'#ff653c';ctx.lineWidth=29*scale;ctx.lineCap='butt';ctx.beginPath();ctx.moveTo(p1.x,p1.y);ctx.lineTo(p2.x,p2.y);ctx.stroke();ctx.strokeStyle='#ffcf78';ctx.lineWidth=5*scale;ctx.beginPath();ctx.moveTo(p1.x,p1.y-5*scale);ctx.lineTo(p2.x,p2.y-5*scale);ctx.stroke();ctx.lineCap='butt';
  ctx.save();ctx.translate((p1.x+p2.x)/2,(p1.y+p2.y)/2);ctx.rotate(Math.atan2(p2.y-p1.y,p2.x-p1.x));
  const len=Math.hypot(p2.x-p1.x,p2.y-p1.y);
  for(const side of [-1,1])for(let i=0;i<3;i++){ctx.fillStyle='#271d48';ctx.fillRect(side*(len/2-(25+i*14)*scale)-3*scale,-14*scale,7*scale,28*scale);}
  ctx.restore();for(const p of [p1,p2]){ctx.fillStyle='#ffda62';ctx.strokeStyle='#452345';ctx.lineWidth=4*scale;ctx.beginPath();ctx.arc(p.x,p.y,14*scale,0,Math.PI*2);ctx.fill();ctx.stroke();}}}
 for(const press of M.pistons(t,state.arena,near,far))SCN.press(ctx,P,press,t,scale);
 for(const b of [...M.balls(t,state.arena,near,far),...M.bumpers(state.arena,near,far,t)]){
  if(b.y<near||b.y>far)continue;
  if(b.travel){
   const left=P(b.origin-b.travel,b.y),right=P(b.origin+b.travel,b.y);
   ctx.save();ctx.lineCap='round';ctx.beginPath();ctx.moveTo(left.x,left.y);ctx.lineTo(right.x,right.y);
   ctx.strokeStyle='#21465e';ctx.lineWidth=9*scale;ctx.stroke();
   ctx.strokeStyle='#ffaf91';ctx.lineWidth=3*scale;ctx.setLineDash([6*scale,5*scale]);ctx.stroke();ctx.restore();
  }
  SCN.bumper(ctx,P,b,t,scale);
 }
 SCN.hazards(ctx,P,M,state.arena,near,far,t,scale);
 for(const box of M.boxes(state.arena,near,far))SCN.supply(ctx,P,box,t,scale,M.boxWait(r,box.id,t));
 effectView.begin(t,players,state.player&&!state.player.finish?{id:state.player.id,r,predictions:ownPredictions}:null);
 for(const source of state.arenaEffects){const shown=effectView.sample(source);if(!shown)continue;const e=shown.effect,at=shown.time,pos=M.effectPosition(e,shown.positionAt);if(pos.y<near-170||pos.y>far+170)continue;if(shown.burst){FX.burst(ctx,P,{...e,...pos},at,scale);continue;}if(e.type==='field')FX.field(ctx,P,e,at,scale);else if(e.type==='missile')FX.missile(ctx,P,e,at,scale,pos);else if(e.type==='mine'||e.type==='banana')FX.trap(ctx,P,e,at,scale);}
 if(state.player?.id===lead.id&&state.player.gear.includes('missile')&&!r.open){const start=P(visual.x,visual.y+45,18),end=P(visual.x,visual.y+280,18);ctx.strokeStyle='#fff7cd9c';ctx.lineWidth=2*scale;ctx.setLineDash([8*scale,9*scale]);ctx.beginPath();ctx.moveTo(start.x,start.y);ctx.lineTo(end.x,end.y);ctx.stroke();ctx.setLineDash([]);ctx.beginPath();ctx.moveTo(end.x-7*scale,end.y+12*scale);ctx.lineTo(end.x,end.y);ctx.lineTo(end.x+7*scale,end.y+12*scale);ctx.stroke();}
 const fy=state.arena.length;if(fy>near&&fy<far){for(let col=0;col<16;col++)for(let row=0;row<2;row++){const x=M.center(fy)-310+col*38.75;polygon([P(x,fy+row*22),P(x+38.75,fy+row*22),P(x+38.75,fy+(row+1)*22),P(x,fy+(row+1)*22)],(row+col)%2?'#ffffff':'#4c6683');}const a=post(M.center(fy)-285,fy,180,'#375568',16),b=post(M.center(fy)+285,fy,180,'#375568',16);ctx.strokeStyle='#254959';ctx.lineWidth=55*scale;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();text('FINISH',w/2,a.y+13*scale,36*scale,'#b9f1df');}
 window.quizRunnerArt.prune(t);
 const crowd=players.filter(o=>Math.abs(o.shown.y-camY)<far-near).sort((a,b)=>b.shown.y-a.shown.y);for(const o of crowd){if(o.p.id!==lead.id)robot(o.p,o.shown,false);}
 robot(lead,{...r,...visual},true);
 function robot(p,q,mine){
  const foot=P(q.x,q.y),top=P(q.x,q.y,q.z),s=Math.max(.64,Math.min(1.08,scale*.86))*(mine ? 1 : .86);
  FX.shield(ctx,top,q,t,s,false);
  window.quizRunnerArt.draw(ctx,p,q,foot,top,t,s,mine,M.isDashing(q,state.arena,t));
  FX.shield(ctx,top,q,t,s,true);if(q.open){ctx.strokeStyle='#faf8ff';ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(top.x,top.y-26*s,37*s,47*s,0,0,Math.PI*2);ctx.stroke();}if(mine||players.length<12){ctx.strokeStyle='#111634';ctx.lineWidth=4;ctx.font=`800 ${mine?14:12}px system-ui,"Noto Sans KR",sans-serif`;ctx.textAlign='center';ctx.strokeText(p.nickname+(mine?' · 나':''),top.x,top.y-89*s);text(p.nickname+(mine?' · 나':''),top.x,top.y-89*s,mine?14:12,mine?'#e3fffa':'#d1e7ee');}}
}
let checkpointOwner=null, savedCheckpoint=0, checkpointUntil=0;
function checkpointNotice(own){
 if(!own||own.finish||state.status!=='running'){checkpointOwner=null;return '';}
 const checkpoint=own.runner.checkpoint;
 if(checkpointOwner!==own.id){
  checkpointOwner=own.id;
  savedCheckpoint=checkpoint;
  checkpointUntil=0;
 }else if(checkpoint>savedCheckpoint){
  savedCheckpoint=checkpoint;
  checkpointUntil=performance.now()+1400;
 }
 return performance.now()<checkpointUntil?'체크포인트 통과!':'';
}
function frame(){raf=0;if(!state?.arena||!canvas?.isConnected||state.status==='ended'||state.status==='lobby')return;renderDt=Math.min(250,performance.now()-lastDraw);lastDraw=performance.now();const t=clock();if(effectsDirty){effectsDirty=false;simulated=new Map(state.ranking.map(p=>[p.id,p.runner]));if(state.player&&local){const before=M.advanceRunner(local,t,state.arena,ownEffects(),state.player.id);local=N.reconcile(M,state.player.runner,pending,t,state.arena,ownEffects(),state.player.id,before);ownView.correct(before,local);}}const own=state.player;if(own&&!own.finish&&local)local=M.advanceRunner(local,t,state.arena,ownEffects(),own.id);const players=ranked(),lead=own&&!own.finish?own:players.find(o=>o.p.id===focus)?.p||players.find(o=>!o.p.finish)?.p||players[0]?.p;if(!lead){raf=requestAnimationFrame(frame);return;}
 const r=own&&!own.finish?local:(players.find(o=>o.p.id===lead.id)?.shown||predicted(lead,t));if(own&&!own.finish&&state.status==='running')window.quizAudio?.runner(room,own.id,r,t,M.isDashing(r,state.arena,t));draw(r,players,lead,t);
 const set=(q,v)=>{const el=root.querySelector(q);if(el&&el.textContent!==String(v))el.textContent=v;};const index=players.findIndex(o=>o.p.id===(own?.id||lead.id));set('[data-arena-rank]',own?.finish?own.finish.place+'등 완주':`${index+1} / ${players.length}위`);const segment=M.stageAt(Math.min(r.y,state.arena.length-1),state.arena),stage=segment.stage,rounds=Math.ceil(state.arena.length/M.ROUND_LENGTH);set('[data-arena-stage]',state.arena.version===2?segment.name:`${segment.round+1} / ${rounds}코스 · ${segment.name}`);set('[data-arena-distance]',own?.finish?'친구 관전 중':`${Math.max(0,Math.floor(r.y/state.arena.length*100))}% · ${own?segment.hint:'관전 '+lead.nickname}`);
 set('[data-arena-progress]',`${Math.max(0,Math.floor(r.y/state.arena.length*100))}%`);if(lastStage!==segment.index){if(lastStage<0||segment.index>lastStage)bannerUntil=performance.now()+2600;lastStage=segment.index;}const banner=root.querySelector('[data-arena-banner]');const hideBanner=performance.now()>bannerUntil;
 if(banner.hidden!==hideBanner)banner.hidden=hideBanner;
 if(!hideBanner&&banner.dataset.segment!==String(segment.index)){
  banner.dataset.segment=String(segment.index);
  banner.innerHTML=`<b>${segment.name}</b><small>${segment.hint}</small>`;}
 const energyPanel=root.querySelector('[data-arena-energy-panel]');if(energyPanel){const charge=M.energyValue(r);set('[data-arena-energy]',Math.ceil(charge));const dashing=M.isDashing(r,state.arena,t);set('[data-arena-energy-speed]',!M.isMoving(r,t)?'정지 · 소모 없음':`${dashing?'대시':'속도'} ${Math.round(Math.min(1,Math.hypot(r.dx,r.dy))*M.energySpeed(r,state.arena)*(dashing?M.DASH_SPEED:1)*(t<r.boostUntil?2:1)*100)}%`);set('[data-arena-energy-drain]',dashing?'−'+M.DASH_ENERGY_DRAIN+'/초':'정답 +45');if(energyPanel.dataset.dash!==String(dashing))energyPanel.dataset.dash=String(dashing);
  if(energyPanel.dataset.low!==String(charge<25))energyPanel.dataset.low=String(charge<25);
  const meter=energyPanel.querySelector('progress');
  if(meter.value!==charge)meter.value=charge;}
 const bubble=root.querySelector('[data-arena-state]'),notice=checkpointNotice(own);let message=connectionLost?'연결 확인 중…':own&&!own.finish&&r.finishAt!==undefined?'결승선 통과 확인 중…':t<M.COUNTDOWN?String(Math.ceil((M.COUNTDOWN-t)/1000)):r.fallUntil?'체크포인트로 돌아가는 중!':t<r.stunUntil?'앗! 다시 일어나는 중':r.open?'문제 푸는 중 · 보호 중':t<r.boostUntil?'질주!':t<r.shieldUntil?'보호막 작동 중':notice;
 if(bubble.hidden!==!message)bubble.hidden=!message;
 if(bubble.textContent!==message)bubble.textContent=message;
 if(performance.now()-rosterAt>500){rosterAt=performance.now();const holder=root.querySelector('[data-arena-roster]');if(!holder.hidden)holder.innerHTML='<h2>우리 반 도착 순위</h2>'+players.map((o,i)=>`<button data-arena-focus="${esc(o.p.id)}"><b>${o.p.finish?o.p.finish.place:i+1}</b>${window.quizCrew.icon(o.p)}<span>${esc(o.p.nickname)}<small>${o.p.finish?'완주':Math.max(0,Math.floor(o.shown.y/state.arena.length*100))+'%'}</small></span></button>`).join('');const dots=root.querySelector('[data-arena-dots]');dots.innerHTML=players.map((o,i)=>`<i style="left:${Math.max(0,Math.min(100,o.shown.y/state.arena.length*100))}%;top:${(i%3)*5}px" class="${o.p.id===own?.id?'mine':''}" title="${esc(o.p.nickname)}"></i>`).join('');}
 if(own&&!own.finish){renderInputGuide();}
 const dashButton=root.querySelector('[data-arena-action="dash"]');if(dashButton){const on=controls().dash;if(dashButton.dataset.active!==String(on)){dashButton.dataset.active=String(on);dashButton.setAttribute('aria-pressed',String(on));dashButton.setAttribute('aria-label',on?'대시 끄기':'대시 켜기, 에너지 소모 증가');const label=dashButton.querySelector('small'),value=on?'눌러 끄기':'눌러 켜기';if(label.textContent!==value)label.textContent=value;}}
 if(own?.runner.open){for(const b of dialog.querySelectorAll('[data-choice]'))b.disabled=isBusy()||own.turn.eliminated.includes(Number(b.dataset.choice))||(own.turn.answered&&!own.turn.canRetry)||clock()<own.answerAt;}
 if(own&&!own.finish&&state.status==='running'){
  // An idle victim still acknowledges a predicted hit. Otherwise the server
  // would not commit the collision until their next movement or item action.
  const hit=r.hits.at(-1);if(hit&&hit.id!==lastHitQueued&&!own.runner.usedEffects.includes(hit.id)){lastHitQueued=hit.id;nudge(false,true);}
  const c=controls();if(!r.open&&(lastInput!==Math.round(clamp(c.x)*100)/100+','+Math.round(clamp(c.y)*100)/100+','+Number(c.dash)||performance.now()-lastQueued>(liveFast?250:650)))nudge(false,true);
  if(!connectionLost&&performance.now()-lastAck>6000&&local){clearControls('connection');nudge();connectionLost=true;}
  if(!isBusy()){
   if(queuedClose){queuedClose=false;clearControls('close-question');pending=[];send('arena-close');}
   else if(queuedUse!==null){const request=queuedUse;queuedUse=null;
    if(canUseItem()&&state.player.gear.join(',')===request.gear){usingItem=request;renderBag();Promise.resolve(send('arena-use',{slot:request.slot,gear:request.gear,inputs:pending.slice(0,96)})).finally(()=>{if(usingItem===request){usingItem=null;renderBag();}});}else renderBag();
   }
   else if(!r.open&&t>=M.COUNTDOWN){const box=M.boxes(state.arena,r.y-65,r.y+65).find(b=>M.boxWait(r,b.id,t)===0&&Math.hypot(r.x-b.x,r.y-b.y)<64);if(box&&pending.length<24&&!r.fallUntil&&r.z<=2&&r.vz===0&&(picking!==box.id||performance.now()-pickAt>1800)){picking=box.id;pickAt=performance.now();clearControls('collect');nudge();send('arena-collect',{box:box.id,inputs:pending.slice(0,24)});}
    else if(pending.length&&!(state.realtime&&liveFast)&&(!liveFast||performance.now()-lastSend>650||pending.length>=24)){lastSend=performance.now();send('arena-input',{inputs:pending.slice(0,24)});}
   }
  }
 }
 raf=requestAnimationFrame(frame);
}
function use(slot){if(!canUseItem()||queuedUse||usingItem||!Number.isInteger(slot)||slot<0||slot>2||!state.player.gear[slot])return;nudge(false,true);queuedUse={slot,gear:state.player.gear.join(',')};renderBag();}
document.addEventListener('keydown',e=>{const blocked=e.ctrlKey||e.metaKey||e.altKey||!canvas?.isConnected||!state?.arena||state.status!=='running'||!state.player||state.player.finish||dialog.open||document.querySelector('#dialog[open]')||/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName||'');if(blocked)return;
 const moving=keyboard.update(e,true),shift=e.code==='ShiftLeft'||e.code==='ShiftRight'||e.key==='Shift',toggle=e.code==='KeyE'||(!e.code&&e.key.toLowerCase()==='e');
 if(moving||shift||toggle)e.preventDefault();if(toggle&&!e.repeat)toggleDashLock();else nudge();
 const jump=e.code==='Space'||e.code==='KeyJ'||(!e.code&&(e.key===' '||e.key.toLowerCase()==='j'));if(jump)e.preventDefault();if(e.repeat)return;
 if(jump)nudge(true);
 const digit=/^Digit([1-3])$/.exec(e.code)?.[1]||(/^[1-3]$/.test(e.key)?e.key:'');if(digit){e.preventDefault();use(Number(digit)-1);}
});
document.addEventListener('keyup',e=>{keyboard.update(e,false);nudge();});
window.addEventListener('blur',()=>{clearControls('blur');nudge();});document.addEventListener('visibilitychange',()=>{if(document.hidden){clearControls('hidden');nudge();}});
dialog.addEventListener('cancel',e=>{e.preventDefault();queuedClose=true;});
document.addEventListener('click',async e=>{const slot=e.target.closest('[data-arena-slot]');if(slot){if(!slot.disabled)use(Number(slot.dataset.arenaSlot));return;}const who=e.target.closest('[data-arena-focus]');if(who){focus=who.dataset.arenaFocus;visual=null;return;}const b=e.target.closest('[data-arena-action]');if(!b)return;const a=b.dataset.arenaAction;if(a==='dash-lock'||a==='dash'&&e.detail===0)toggleDashLock();if(a==='close-question')queuedClose=true;if(a==='roster'){const el=root.querySelector('[data-arena-roster]');el.hidden=!el.hidden;}if(a==='jump'&&e.detail===0){nudge(true);}if(a==='fullscreen'){try{document.fullscreenElement?await document.exitFullscreen():await document.documentElement.requestFullscreen();}catch{document.body.classList.toggle('arena-expanded');}}if(a==='csv')download();});
let padPointer=null;document.addEventListener('pointerdown',e=>{if(e.target.closest('[data-arena-action="jump"]')){e.preventDefault();nudge(true);return;}const dash=e.target.closest('[data-arena-action="dash"]');if(dash){e.preventDefault();toggleDashLock();return;}const pad=e.target.closest('[data-arena-pad]');if(!pad||padPointer!==null||dialog.open||state?.status!=='running'||state.player?.finish)return;e.preventDefault();padPointer=e.pointerId;pad.setPointerCapture(e.pointerId);setPad(pad,e);});
document.addEventListener('pointermove',e=>{if(e.pointerId===padPointer){e.preventDefault();setPad(e.target.closest('[data-arena-pad]'),e);}});
function setPad(pad,e){if(!pad)return;const rect=pad.getBoundingClientRect(),dx=e.clientX-rect.left-rect.width/2,dy=e.clientY-rect.top-rect.height/2,vector=N.touchVector(dx,dy);touch=vector;pad.querySelector('i').style.transform=`translate(${touch.x*30}px,${touch.y*30}px)`;nudge();}
function releasePad(e){if(e.pointerId===padPointer){padPointer=null;touch={x:0,y:0};root?.querySelector('[data-arena-pad] i')?.style.setProperty('transform','translate(0,0)');nudge();}}
document.addEventListener('pointerup',releasePad);document.addEventListener('pointercancel',releasePad);document.addEventListener('lostpointercapture',releasePad);
function download(){const rows=[['등수','닉네임','완주 여부','진행률','정답 수','도전 수','넘어진 횟수'],...state.ranking.map((p,i)=>[p.finish?p.finish.place:i+1,p.nickname,p.finish?'완주':'미완주',Math.floor(p.runner.y/state.arena.length*100)+'%',p.correct,p.attempted,p.runner.falls])];const csv='\ufeff'+rows.map(row=>row.map(v=>'"'+String(v).replace(/^[=+\-@]/,"'$&").replace(/"/g,'""')+'"').join(',')).join('\r\n'),url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='장애물레이스-'+state.code+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function answerPending(){dialog.dataset.pending='true';dialog.setAttribute('aria-busy','true');}
function liveStatus(connected,fast=false){liveConnected=connected;liveFast=connected&&fast;for(const track of remoteTracks.values())track.setLive(connected);if(connected&&fast&&state?.status==='running'&&pending.length)window.quizArena.sendInputs?.(pending);}
function liveMotion(event){
 if(!state?.arena||state.status!=='running'||event.code!==room||!['motion','frame','world','effects'].includes(event.type))return false;
 if(event.type==='world'&&event.authoritative){
  if(event.roomRevision!==state.roomRevision)return false;
  if(event.arenaRevision>state.arenaRevision){state.arenaEffects=event.arenaEffects||[];state.arenaRevision=event.arenaRevision;effectsDirty=true;}
  const byId=new Map(state.ranking.map(p=>[p.id,p]));
  for(const change of event.changes||[]){
   if(change.id===state.player?.id)continue;
   const player=byId.get(change.id);if(!player||change.version<(player.version||0))continue;
   player.correct=change.correct;player.attempted=change.attempted;player.activity=change.activity;player.version=change.version;
   if(change.runner){player.runner=change.runner;simulated.delete(player.id);}
  }
  if(event.ranking&&event.at>=(state.liveRankAt||0)){state.liveRanks=event.ranking;state.liveRankAt=event.at;}
  const previousClock=clock(),before=state.player&&local?M.advanceRunner(local,previousClock,state.arena,ownEffects(),state.player.id):null;
  timeline.sync(event.at,'running',event.transitMs||0,performance.now(),!!state.player&&!state.player.finish);lastAck=performance.now();connectionLost=false;
  const me=state.player,ack=event.self;
  if(me&&ack&&ack.version>=Math.max(me.version||0,me.motionVersion||0)){
   timeline.ensureAtLeast(ack.runner.t);
   me.runner=ack.runner;me.motionVersion=ack.version;seq=Math.max(seq,ack.runner.seq);pending=pending.filter(e=>e.seq>ack.runner.seq);
   const rankedMe=byId.get(me.id);if(rankedMe){rankedMe.runner=ack.runner;rankedMe.motionVersion=ack.version;}
   local=N.reconcile(M,ack.runner,pending,clock(),state.arena,ownEffects(),me.id,before);ownView.correct(before,local,Math.abs(clock()-previousClock)>1);
  }
 }
 if(event.type==='effects'){
  if(event.roomRevision!==state.roomRevision)return false;
  if(event.arenaRevision<=state.arenaRevision)return true;
  if(event.arenaRevision!==state.arenaRevision+1||!event.delta)return false;
  state.arenaEffects=window.quizArenaMotion.mergeEffects(state.arenaEffects,event.delta);state.arenaRevision=event.arenaRevision;effectsDirty=true;
  // Keep rendering while the committed item delta arrives; no full-room poll.
  if(event.id&&event.id!==state.player?.id)liveMotion({...event,type:'motion'});
  return true;
 }
 if(event.roomRevision!==state.roomRevision||event.arenaRevision>state.arenaRevision||event.type==='motion'&&event.status!==state.status)return false;
 if(event.type==='world'){for(const entry of event.players||[])if(entry.id!==state.player?.id){const track=remoteTracks.get(entry.id);if(track)track.pushPose(entry.pose,clock(),[],event.through??event.at,event.authoritative===true);}return true;}
 if(event.arenaRevision<state.arenaRevision)return true;
 if(event.id===state.player?.id)return true;
 const player=state.ranking.find(p=>p.id===event.id);if(!player)return false;
 if(event.type==='frame'){const track=remoteTracks.get(player.id);if(!track)return false;track.pushPose(event.pose,clock(),event.hits||[]);return true;}
 if(!event.runner)return false;
 if(event.version<=(player.version||0))return true;
 const r={...event.runner,boxes:[],boxReadyAt:{}};player.runner=r;player.version=event.version;
 simulated.set(player.id,r);remoteAnchors.delete(player.id);
 let track=remoteTracks.get(player.id);if(!track){track=new N.RemoteTrack();track.setLive(liveConnected);remoteTracks.set(player.id,track);}track.push(r,clock());return true;
}
function stop(){window.quizRunnerArt.reset();checkpointOwner=null;window.quizAudio?.reset();effectView.clear();effectsDirty=false;lastHitQueued='';ownView.reset();state=null;remoteTracks.clear();remoteAnchors.clear();pending=[];usingItem=null;queuedClose=false;timeline=new N.Timeline();if(dialog.open)dialog.close();clearControls('stop');if(raf)cancelAnimationFrame(raf);raf=0;}window.quizArena={sync,result,stop,liveStatus,liveMotion,answerPending,actionTime:()=>state?.status==='running'?Math.round(clock()):undefined};
})();

