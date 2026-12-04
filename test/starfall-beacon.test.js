"use strict";
const assert=require("node:assert/strict");
const {test}=require("node:test");
const vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
const source=fs.readFileSync(path.join(__dirname,"../arcade-online.js"),"utf8");
const {fresh,tick}=vm.runInNewContext(source+"\n({fresh,tick})",{require,module:{exports:{}},setInterval,clearInterval});
const room=(mode="expedition")=>({game:"meteor",mode,rev:0,state:fresh("meteor",0,mode),players:[{input:{}},{input:{}}]});
function advance(r,count=1){
 for(let i=0;i<count;i++){r.state.spawn=999;tick(r)}
}
function approach(r,seat){
 r.players[seat].input.up=true;advance(r,20);r.players[seat].input.up=false;
}
test("either pilot can lure a guardian; actual partner input earns the same reward",()=>{
 for(const scanner of [0,1]){
  const r=room(),s=r.state,b=s.mission.beacon;
  approach(r,scanner);
  assert.equal(b.status,"charging");
  assert.equal(b.scanner,scanner);
  advance(r,30);
  assert.equal(b.status,"open");
  r.players[1-scanner].input.fire=true;advance(r,48);
  assert.equal(b.status,"won");assert.equal(s.score,35);
  r.players[1-scanner].input.fire=false;
  advance(r,225-s.tick);
  assert.equal(s.mission.phase,"warden");
  assert.equal(s.mission.boss.hp,12);assert.equal(s.mission.boss.maxHp,16);
  assert.equal(s.lives,5);
 }
});
test("firing ends the lure; partner can switch roles and charge from the other ring",()=>{
 const r=room(),s=r.state,b=s.mission.beacon;
 approach(r,0);advance(r,30);
 assert.equal(b.status,"open");
 r.players[0].input.fire=true;advance(r);
 assert.equal(b.status,"seeking");assert.equal(b.scanner,null);assert.equal(b.charge,0);
 approach(r,1);advance(r,30);
 assert.equal(b.status,"open");assert.equal(b.scanner,1);assert.equal(b.target.x,307);
 advance(r,40);assert.equal(b.status,"won");
});
test("only a fresh individual partner shot scores; scanner, premature and linked bolts are blocked",()=>{
 const r=room(),s=r.state,b=s.mission.beacon;
 approach(r,0);advance(r,30);
 for(const [owner,fired,plasma] of [[0,b.lockedAt+1,false],[1,b.lockedAt,false],[undefined,undefined,true]]){
  s.bullets=[{x:b.target.x,y:b.target.y+(plasma?15:11),owner,fired,plasma}];advance(r);
  assert.equal(b.status,"open");assert.equal(b.blockedAt,s.tick);assert.equal(s.score,0);
 }
 assert.equal(s.bullets.length,0);
});
test("missed opening fails forward without damage; classic has no guardian",()=>{
 const r=room(),s=r.state,b=s.mission.beacon;
 r.players[0].input.fire=r.players[1].input.fire=true;
 approach(r,0);advance(r,339);
 assert.equal(b.status,"seeking");assert.equal(s.mission.phase,"approach");
 advance(r);assert.equal(b.status,"missed");
 assert.equal(s.mission.phase,"warden");assert.equal(s.mission.boss.hp,16);
 assert.equal(s.lives,5);assert.equal(s.score,0);
 assert.equal(room("classic").state.mission,null);
});
