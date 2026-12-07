"use strict";
const assert=require("node:assert/strict");
const {test}=require("node:test");
const fs=require("node:fs");
const vm=require("node:vm");
const path=require("node:path");
const source=fs.readFileSync(path.join(__dirname,"../arcade-online.js"),"utf8");
const {fresh,tick,finish,rooms,handler}=vm.runInNewContext(source+
 "\n({fresh,tick,finish,rooms,handler:module.exports});",
 {require,module:{exports:{}},setInterval:()=>({unref(){}}),clearInterval(){}});

test("Neon Rally counts down, alternates receiver and rewards angled paddle movement",()=>{
 const r={game:"pong",state:fresh("pong",0),ended:false,rev:0,players:[{input:{up:true}},{input:{}}]};
 const s=r.state;
 const first=Math.sign(s.ball.vx);
 for(let i=0;i<42;i++)tick(r);
 assert.equal(s.ball.x,480);
 assert.equal(s.serve,0);
 tick(r);
 assert.equal(Math.sign(s.ball.x-480),first);
 s.paddles[0]=270;
 Object.assign(s.ball,{x:51,y:265,vx:-12,vy:0});
 tick(r);
 assert.ok(s.ball.vx>0 && s.ball.vy<0,"paddle movement adds an angle");
 assert.equal(s.rally,1);
 Object.assign(s.ball,{x:1,y:180,vx:-12,vy:0});
 tick(r);
 assert.equal(s.serve,30);
 assert.equal(s.ball.x,480);
 assert.equal(Math.sign(s.ball.vx),-first);
 assert.equal(s.score[1],1);
 assert.equal(s.bestRally,1);
});

async function call(action,data){
 const req={method:"POST",async *[Symbol.asyncIterator](){yield JSON.stringify({action,...data});}};
 return await new Promise((resolve,reject)=>{
  const res={writeHead(status){this.status=status;},end(payload){resolve({status:this.status,...JSON.parse(payload)});}};
  handler(req,res).catch(reject);
 });
}
test("Arcade rematch needs both seats, rotates maps, rejects stale round input and keeps the same room",async()=>{
 for(const game of ["pong","snake","meteor"]){
  const a=await call("create",{game,name:"Host"});
  const code=a.state.code;
  const g=await call("join",{code,name:"Guest"});
  const room=rooms.get(code), priorMap=room.state.map.id;
  assert.equal(g.state.round,1);
  assert.equal((await call("rematch",{code,token:"not-seat",round:1})).status,400);
  assert.equal((await call("rematch",{code,token:a.token,round:1})).state.players[0].rematch,false);
  finish(room,-1);
  const one=await call("rematch",{code,token:a.token,round:1});
  assert.equal(one.state.ended,true);
  assert.equal(one.state.players[0].rematch,true);
  assert.equal((await call("rematch",{code,token:a.token,round:1})).state.round,1);
  assert.equal((await call("rematch",{code,token:g.token,round:0})).state.round,1);
  const two=await call("rematch",{code,token:g.token,round:1});
  assert.equal(two.state.ended,false);
  assert.equal(two.state.round,2);
  assert.equal(two.state.code,code);
  assert.equal(two.state.state.map.id,(priorMap+1)%3);
  assert.ok(two.state.players.every(p=>!p.rematch));
  await call("sync",{code,token:a.token,round:1,input:{up:true}});
  assert.ok(!room.players[0].input.up);
  const synced=await call("sync",{code,token:a.token,round:2,input:{down:true}});
  assert.equal(synced.state.seat,0);
  assert.equal(room.players[0].input.down,true);
  await call("leave",{code,token:g.token});
 }
});

test("Arcade stops held input when a player's input polling stops",async()=>{
 const host=await call("create",{game:"meteor",name:"Host"});
 const code=host.state.code;
 const guest=await call("join",{code,name:"Guest"});
 await call("sync",{code,token:host.token,round:1,input:{left:true,fire:true}});
 const room=rooms.get(code), hostPlayer=room.players[0], ship=room.state.players[0];
 assert.ok(hostPlayer.inputUntil>Date.now());
 const initialX=ship.x;
 tick(room);
 assert.ok(ship.x<initialX);
 const beforeTimeout=ship.x;
 hostPlayer.inputUntil=Date.now()-1;
 await call("sync",{code,token:guest.token,round:1,input:{right:true}});
 tick(room);
 assert.equal(ship.x,beforeTimeout);
 assert.deepEqual(Object.keys(hostPlayer.input),[]);
 assert.equal(room.players[1].input.right,true);
 await call("leave",{code,token:guest.token});
});
