"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const {test}=require("node:test");
const source=fs.readFileSync(path.join(__dirname,"../arcade-online.js"),"utf8");
const {fresh,tick,finish,handler}=vm.runInNewContext(source+"\n({fresh,tick,finish,handler:module.exports});",
 {require,module:{exports:{}},setInterval:()=>({unref(){}}),clearInterval(){}});
const room=(game,mode,id=0)=>({game,mode,state:fresh(game,id,mode),rev:0,players:[{input:{}},{input:{}}]});
test("Ricochet rewards the last striker only on a bank shot and once per rally",()=>{
 for(const striker of [0,1]){
  const r=room("pong","ricochet"),s=r.state,g=s.gate;
  s.serve=0;
  const cross=()=>{Object.assign(s.ball,{x:striker?483:477,y:g.y,vx:striker?-8:8,vy:0});tick(r)};
  g.banks=1;cross();assert.deepEqual([...s.score],[0,0]);
  g.striker=striker;g.banks=0;cross();assert.deepEqual([...s.score],[0,0]);
  g.banks=1;cross();cross();assert.equal(s.score[striker],2);assert.equal(s.score[1-striker],0);
  Object.assign(s.ball,{x:-2,y:200,vx:-7,vy:0});tick(r);
  assert.equal(s.gate.hit,false);assert.equal(s.gate.index,1);
 }
 assert.equal(room("pong","classic").state.gate,undefined);
});
test("Territory pads are centered and clear on all three maps; simultaneous claim, capture, scoring and counterplay",()=>{
 for(let i=0;i<3;i++){
  const r=room("snake","territory",i),s=r.state;
  const pad=s.territory.pads[0];
  assert.equal(s.territory.pads.length,3);
  assert.ok(s.territory.pads.every(p=>p.x*2+2===s.grid.w&&!s.walls.some(w=>w.y===p.y&&(w.x===p.x||w.x===p.x+1))));
  const place=(seat,x,y)=>{
   const d=seat===0?-1:1;
   s.snakes[seat].body=[{x,y},{x:x+d,y},{x:x+2*d,y}];
   s.snakes[seat].dir=seat===0?"R":"L";
  };
  place(0,pad.x-1,pad.y);place(1,pad.x+2,pad.y);
  s.tick=5;tick(r);assert.equal(pad.owner,-1);
  place(0,pad.x-1,pad.y);place(1,38,12);
  s.tick=11;tick(r);assert.equal(pad.owner,0);
  assert.deepEqual([...s.score],[0,0]);
  place(0,5,12);place(1,pad.x+2,pad.y);
  s.tick=17;tick(r);assert.equal(pad.owner,0,"defender's short lock holds");
  place(0,5,12);place(1,38,12);s.tick=71;tick(r);assert.equal(s.score[0],1);
  place(0,5,12);place(1,pad.x+2,pad.y);s.tick=77;tick(r);assert.equal(pad.owner,1);
  place(0,5,12);place(1,38,12);s.tick=137;tick(r);assert.equal(s.score[1],1);
  s.score[1]=24;place(0,5,12);place(1,38,12);s.tick=197;tick(r);
  assert.equal(r.winner,1);assert.equal(r.ended,true);
 }
});
async function call(action,data){
 const req={method:"POST",async *[Symbol.asyncIterator](){yield JSON.stringify({action,...data});}};
 return await new Promise((resolve,reject)=>{
  const res={writeHead(status){this.status=status;},end(payload){resolve({status:this.status,...JSON.parse(payload)});}};
  handler(req,res).catch(reject);
 });
}
test("arcade mode is chosen once by host and shared with the guest; legacy creates stay classic",async()=>{
 assert.equal((await call("create",{game:"snake",mode:"ricochet"})).status,400);
 for(const [game,mode] of [["pong","ricochet"],["snake","territory"],["meteor","expedition"],["pong",undefined]]){
  const a=await call("create",{game,mode});
  assert.equal(a.state.mode,mode??"classic");
  const g=await call("join",{code:a.state.code,mode:"classic"});
  assert.equal(g.state.mode,mode??"classic");
  assert.equal(g.state.state.mode,mode??"classic");
  await call("leave",{code:a.state.code,token:a.token});
 }
});
