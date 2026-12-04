"use strict";
const assert=require("node:assert/strict");
const {test}=require("node:test");
const vm=require("node:vm"), fs=require("node:fs"), path=require("node:path");
const source=fs.readFileSync(path.join(__dirname,"../arcade-online.js"),"utf8");
const {fresh,tick}=vm.runInNewContext(source+"\n({fresh,tick})",{require,module:{exports:{}},setInterval,clearInterval});
const room=(mode="expedition")=>({game:"meteor",mode,rev:0,state:fresh("meteor",0,mode),players:[{input:{}},{input:{}}]});
function advance(r,count=1){
 for(let i=0;i<count;i++){r.state.spawn=999;tick(r)}
}
function enterExtraction(){
 const r=room(),s=r.state;
 assert.equal(s.mission.phase,"approach");
 advance(r,360);
 assert.equal(s.mission.phase,"warden");
 assert.equal(s.mission.boss.hp,16);
 const hit=()=>{
  const elapsed=s.tick+1-s.mission.phaseAt;
  s.bullets=[{x:480+Math.sin(elapsed/50)*210,y:107+19+15,plasma:true}];
  advance(r);
 };
 hit();assert.equal(s.mission.boss.hp,16,"armored hull deflects core shots");
 advance(r,39);
 while(s.mission.phase==="warden")hit();
 assert.equal(s.mission.pads.length,2);
 return r;
}
function moveSeat(s,seat,pad){Object.assign(s.players[seat],{x:pad.x,y:pad.y})}

test("expedition goes from approach through a real shield-window boss to two pilot extraction",()=>{
 const r=enterExtraction(), s=r.state;
 const [safe,salvage]=s.mission.pads;
 moveSeat(s,0,safe);moveSeat(s,1,salvage);
 advance(r,95);assert.equal(s.mission.hold,0);
 moveSeat(s,1,safe);
 advance(r,40);assert.equal(s.mission.hold,40);
 moveSeat(s,1,salvage);
 advance(r);assert.equal(s.mission.hold,0);
 moveSeat(s,1,safe);
 advance(r,74);assert.equal(s.mission.phase,"extract");
 advance(r);assert.equal(s.mission.phase,"won");assert.equal(s.score,175);
 assert.equal(r.ended,true);assert.equal(s.mission.loot,false);
});

test("premium extraction demands 135 uninterrupted ticks and extra reward",()=>{
 const r=enterExtraction(), s=r.state;
 for(let i=0;i<2;i++)moveSeat(s,i,s.mission.pads[1]);
 advance(r,134);assert.equal(s.mission.phase,"extract");
 advance(r);assert.equal(s.mission.phase,"won");assert.equal(s.score,300);
 assert.equal(s.mission.loot,true);
});

test("time expiry and destruction win precedence over completed extraction",()=>{
 const r=enterExtraction(), s=r.state;
 for(let i=0;i<2;i++)moveSeat(s,i,s.mission.pads[0]);
 advance(r,74);s.tick=2999;
 advance(r);assert.equal(s.mission.phase,"lost");assert.equal(r.ended,true);
 const r2=enterExtraction(), s2=r2.state;
 for(let i=0;i<2;i++)moveSeat(s2,i,s2.mission.pads[0]);
 advance(r2,74);s2.lives=1;
 s2.rocks.push({x:s2.players[0].x,y:s2.players[0].y,dx:0,speed:1,r:16,hp:2});
 advance(r2);assert.equal(s2.mission.phase,"lost");assert.equal(r2.ended,true);
 assert.equal(room().state.mission.phase,"approach");
 assert.equal(room("classic").state.mission,null);
});

test("missed meteors penalize classic but not Expedition pilots who dodge",()=>{
 for(const [mode,lives] of [["classic",4],["expedition",5]]){
  const r=room(mode);
  r.state.rocks.push({x:400,y:570,dx:0,speed:1,r:16,hp:2});
  advance(r);
  assert.equal(r.state.lives,lives);
 }
});
