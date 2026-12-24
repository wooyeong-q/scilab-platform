const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function setup(){
 const window={};vm.runInNewContext(fs.readFileSync('public/labs/quiz-rally/arena-runner.js','utf8'),{window});
 return window.quizRunnerArt;
}
const at=(y,z=0)=>Object.freeze({x:0,y,z,fallUntil:0,stunUntil:0});
test('stride follows distance at 30, 60 and 120 Hz and stays still on pause',()=>{
 const art=setup();
 for(const fps of [30,60,120]){
  let pose;
  for(let i=0;i<=fps;i++)pose=art.sample(fps,at(175*i/fps),i*1000/fps,false);
  assert.ok(Math.abs(pose.swing-Math.sin(175*.078)*pose.pace)<1e-8);
  assert.deepEqual(art.sample(fps,at(175),1000,false),pose);
 }
});
test('landing compresses only once and a fall, reconnect or roster change clears the motion',()=>{
 const art=setup();
 art.sample('a',at(0,30),10,false);
 art.sample('a',at(1),30,false);
 assert.ok(art.sample('a',at(1),80,false).squash>.5);
 assert.equal(art.sample('b',at(1),80,false).squash,0);
 assert.ok(art.sample('a',at(1),250,false).squash<1e-6);
 art.sample('a',at(1,14),270,false);
 art.sample('a',{...at(1),fallUntil:900},300,false);
 assert.equal(art.sample('a',at(1),345,false).impact,1);
 assert.equal(art.sample('a',at(1,18),380,false).air>0,true);
 assert.equal(art.sample('a',at(1),850,false).impact,1);
 art.reset();assert.equal(art.sample('a',at(10),860,false).pace,0);
});
