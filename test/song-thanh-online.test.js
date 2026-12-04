'use strict';

const assert=require('node:assert/strict');
const http=require('node:http');
const test=require('node:test');
const online=require('../song-thanh-online');
const {length,TROOPS}=require('../song-thanh-simulation');

test('Crownward Siege keeps both clients in one authoritative match across turns and reconnections',async t=>{
  let now=Date.now();
  t.mock.method(Date,'now',()=>now);
  const server=http.createServer(online);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve())));
  const api=async(action,fields={},status=200)=>{
    const response=await fetch('http://127.0.0.1:'+server.address().port,{
      method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action,...fields})
    });
    assert.equal(response.status,status);
    return response.json();
  };
  const first=await api('create',{name:'Lam'});
  const code=first.state.code, round=first.state.round;
  const blue={code,token:first.token}, red={code,token:(await api('join',{code:code.toUpperCase(),name:'Đỏ'})).token};
  assert.equal(first.state.you,0);
  assert.equal(first.state.match.sides[1].hp,null);
  assert.equal('gold' in first.state.match.sides[1],false);
  assert.equal('noticeText' in first.state.match.sides[1],false);
  assert.ok(first.state.match.sides[1].mines.every(mine=>mine===null));
  assert.ok(first.state.match.sides[1].gates.every(gate=>gate===null));
  assert.equal((await api('state',red)).state.you,1);
  await api('join',{code,name:'Thứ ba'},409);
  await api('state',{code,token:'invalid'},403);
  const ready=await api('ready',{...blue,round});
  assert.equal(ready.state.phase,'waiting');
  const start=await api('ready',{...red,round});
  assert.equal(start.state.phase,'countdown');
  const preStart=await api('command',{...red,round,seq:0,id:0,slot:0});
  assert.equal(preStart.state.match.sides[1].gold,180);
  now+=3000;
  const built=await api('command',{...blue,round,seq:0,id:0,slot:0,index:1});
  assert.equal(built.state.match.sides[0].towers[0].type,0);
  assert.equal(built.state.match.sides[1].towers[0],null);
  const beforeAttack=await api('state',red);
  assert.equal(beforeAttack.state.match.sides[0].towers[0],null);
  const sent=await api('command',{...red,round,seq:0,id:3,slot:0});
  assert.equal(sent.state.match.sides[0].units.length,1);
  assert.deepEqual(sent.state.match.sides[0].towers[0],{type:0,level:1,hp:92});
  assert.equal(sent.state.match.sides[0].hp,null);
  const duplicate=await api('command',{...red,round,seq:0,id:3,slot:0});
  assert.equal(duplicate.state.match.sides[1].gold,150);
  const rejoined=await api('join',red);
  assert.equal(rejoined.token,red.token);
  assert.equal(rejoined.state.commandSeq,0);
  now+=2000;
  const damaged=await api('state',red);
  assert.ok(damaged.state.match.sides[0].towers[0].hp<92);
  now+=750;
  const combat=await api('state',red);
  const casualty=combat.state.match.sides[0].effects.find(effect=>effect.type===2);
  assert.ok(casualty);
  assert.equal('reward' in casualty,false);
  now+=1000;
  const killed=await api('state',blue);
  assert.equal(killed.state.match.sides[0].units.length,0);
  assert.equal(killed.state.match.sides[0].gold,141);
  const afterAttack=await api('state',red);
  assert.equal(afterAttack.state.match.elapsed,killed.state.match.elapsed);
  assert.equal(afterAttack.state.match.sides[0].towers[0],null);
  assert.equal('gold' in afterAttack.state.match.sides[0],false);
  const upgraded=await api('command',{...blue,round,seq:1,id:2,slot:0});
  assert.equal(upgraded.state.match.sides[0].towers[0].level,2);
  assert.equal(upgraded.state.match.sides[0].towers[0].hp,103);
  for(let i=0;i<5;i++){now+=2000;await api('state',blue);}
  for(let i=0;i<5;i++){
    now+=2000;
    await api('command',{...blue,round,seq:2+i,id:3,slot:0});
  }
  for(let i=0;i<Math.ceil(length/TROOPS[0].speed/2)+1;i++){
    now+=2000;
    await api('state',blue);
  }
  const beforeFinal=await api('state',red);
  assert.equal(beforeFinal.state.match.sides[1].hp,1);
  now+=2000;
  await api('command',{...blue,round,seq:7,id:3,slot:0});
  for(let i=0;i<Math.ceil(length/TROOPS[0].speed/2)+1;i++){now+=2000;await api('state',blue);}
  const outcome=await api('state',red);
  assert.equal(outcome.state.phase,'ended');
  assert.equal(outcome.state.match.winner,0);
  assert.equal(outcome.state.match.sides[1].hp,0);
  const rematch=await api('next',{...red,round});
  assert.equal(rematch.state.round,round+1);
  assert.equal(rematch.state.phase,'waiting');
  assert.deepEqual(rematch.state.match.sides.map(side=>side.hp),[null,6]);
  await api('ready',{...blue,round});
  assert.equal((await api('state',red)).state.players[0].ready,false);
  const next=rematch.state.round;
  await api('ready',{...blue,round:next});
  await api('ready',{...red,round:next});
  now+=3000;
  await api('command',{...red,round:next,seq:0,id:0,slot:0});
  await api('command',{...red,round:next,seq:1,id:0,slot:5});
  for(let i=0;i<5;i++){now+=2000;await api('state',red);}
  const village=await api('command',{...red,round:next,seq:2,id:11,slot:1});
  assert.equal(village.state.match.sides[1].gates[0].hp,130);
  const beforeScouting=await api('state',blue);
  assert.ok(beforeScouting.state.match.sides[1].gates.every(gate=>gate===null));
  const scouting=await api('command',{...blue,round:next,seq:0,id:5,slot:0});
  assert.deepEqual(scouting.state.match.sides[1].towers[0],{type:0,level:1,hp:92});
  assert.equal(scouting.state.match.sides[1].towers[5],null);
  assert.equal(scouting.state.match.sides[1].hp,null);
  await api('leave',red);
  assert.equal((await api('state',blue)).state.players[1],null);
  await api('leave',blue);
  await api('state',blue,404);
});

test('Frost, siege and Arrow Volley interact with the match economy and base health',()=>{
  const {createMatch,command,simulate,unitSpeed,VOLLEY}=require('../song-thanh-simulation');
  const step=1/60;
  const match=createMatch();
  const [blue,red]=match.sides;
  assert.equal(command(match,0,6,0),true);
  assert.equal(command(match,0,8,0),false);
  assert.equal(blue.gold,85);
  assert.equal(command(match,1,7,0),true);
  assert.equal(red.stats.sent,1);
  for(let i=0;i<85;i++)simulate(match,step);
  const siege=blue.units[0];
  assert.ok(siege.slow>0);
  assert.equal(unitSpeed(siege),TROOPS[3].speed*.60);
  const hp=siege.hp, balance=blue.gold;
  assert.equal(command(match,0,8,0),true);
  assert.equal(blue.gold,balance-VOLLEY.cost);
  assert.equal(siege.hp,hp-VOLLEY.damage);
  assert.equal(command(match,0,8,0),false);
  assert.equal(blue.volleyReady,match.elapsed+VOLLEY.cooldown);
  const unguarded=createMatch();
  assert.equal(command(unguarded,0,7,0),true);
  for(let i=0;i<=Math.ceil(length/TROOPS[3].speed/step);i++)simulate(unguarded,step);
  assert.equal(unguarded.sides[1].hp,4);
  assert.equal(unguarded.sides[0].stats.breaches,2);
});

test('War Horn boosts only troops already deployed and respects the cooldown',()=>{
  const {createMatch,command,simulate,unitSpeed,RUSH}=require('../song-thanh-simulation');
  const match=createMatch();
  const [blue,red]=match.sides;
  assert.equal(command(match,0,9,0),false);
  assert.equal(blue.gold,180);
  assert.equal(command(match,0,3,0),true);
  assert.equal(command(match,1,3,0),true);
  assert.equal(command(match,0,9,0),true);
  assert.equal(blue.gold,180-TROOPS[0].cost-RUSH.cost);
  assert.equal(unitSpeed(red.units[0]),TROOPS[0].speed*RUSH.multiplier);
  assert.equal(unitSpeed(blue.units[0]),TROOPS[0].speed);
  for(let i=0;i<24;i++)simulate(match,1/60);
  assert.equal(command(match,0,4,0),true);
  assert.equal(red.units[1].rush,0);
  assert.equal(command(match,0,9,0),false);
  for(let i=0;i<360;i++)simulate(match,1/60);
  assert.equal(unitSpeed(red.units[0]),TROOPS[0].speed);
  assert.ok(match.elapsed<blue.rushReady);
  assert.equal(command(match,0,9,0),false);
});

test('Village buildings pay income, stop raiders and can be destroyed for loot',()=>{
  const {createMatch,command,simulate,position,unitPosition,villageIncome,GATES,MINE,GATE}=require('../song-thanh-simulation');
  const match=createMatch(), [attacker,defender]=match.sides;
  const step=1/60, site=GATES[0];
  assert.equal(command(match,1,11,0),false);
  assert.equal(command(match,1,10,site.slot),true);
  assert.equal(command(match,1,0,site.slot),false);
  assert.equal(villageIncome(defender),10);
  assert.equal(command(match,1,2,site.slot),true);
  assert.equal(defender.mines[site.slot].hp,MINE.hp+MINE.hpPerLevel);
  assert.equal(villageIncome(defender),12);
  for(let i=0;i<300;i++)simulate(match,step);
  assert.equal(defender.gold,100);
  assert.equal(command(match,1,11,site.slot),true);
  assert.equal(defender.gates[0].hp,GATE.hp);
  assert.equal(command(match,0,7,0),true);
  for(let i=0;i<Math.ceil((site.progress-.38)/TROOPS[3].speed/step)+2;i++)simulate(match,step);
  const ram=defender.units[0];
  assert.ok(ram.engaged);
  assert.ok(ram.progress<site.progress);
  assert.ok(defender.gates[0].hp>0&&defender.gates[0].hp<GATE.hp);
  let leftRoad=false,retreated=false,leveledLoot=0;
  for(let i=0;i<Math.ceil((length/TROOPS[3].speed+10)/step)&&defender.hp===6;i++){
    simulate(match,step);
    const road=position(ram.progress), actual=unitPosition(ram);
    leftRoad ||= Math.hypot(road.x-actual.x,road.z-actual.z)>.8;
    retreated ||= ram.retreating;
    leveledLoot=attacker.stats.loot;
  }
  assert.ok(leftRoad&&retreated);
  assert.equal(defender.gates[0].hp,0);
  assert.equal(defender.mines[site.slot],null);
  assert.equal(villageIncome(defender),7);
  assert.equal(attacker.stats.demolished,2);
  assert.equal(leveledLoot,MINE.loot+10);
  assert.equal(defender.hp,4);
  assert.equal(command(match,1,11,site.slot),false);
});

test('Expanded Ironwater Valley has a defendable Eastern Pass and all three bridges',()=>{
  const {MAP,PADS,CROSSINGS,GATES,segments,TOWERS,BASE,ROUTE}=require('../song-thanh-simulation');
  const routeDistance=([x,z])=>Math.min(...segments.map(s=>{
    const dx=s.endX-s.x,dz=s.endZ-s.z;
    const t=Math.max(0,Math.min(1,((x-s.x)*dx+(z-s.z)*dz)/(s.run*s.run)));
    return Math.hypot(x-s.x-t*dx,z-s.z-t*dz);
  }));
  assert.ok(MAP.width*MAP.depth>710);
  assert.ok(BASE[0]>29&&BASE[1]>19);
  assert.ok(ROUTE.some(([x,z])=>x>28&&z<16));
  assert.equal(PADS.length,14);
  assert.deepEqual(GATES.map(gate=>gate.slot+1),[2,4,7,10,14]);
  assert.equal(CROSSINGS.length,3);
  assert.ok(CROSSINGS.every(bridge=>routeDistance([bridge.x,bridge.z])<.001));
  for(const pad of PADS){
    const clearance=routeDistance(pad);
    assert.ok(clearance>1.1&&clearance<TOWERS[0].range);
  }
});

test('Practice AI spends its own seven-per-second income and builds and sends troops without user commands',()=>{
  const {createMatch,createPracticeBot,stepPracticeBot,simulate,BASE_INCOME}=require('../song-thanh-simulation');
  const match=createMatch(), bot=createPracticeBot();
  const [blue,red]=match.sides;
  for(let i=0;i<480;i++){
    stepPracticeBot(match,bot);
    simulate(match,1/60);
  }
  assert.equal(BASE_INCOME,7);
  assert.equal(blue.gold,180+8*7);
  assert.equal(blue.stats.sent,0);
  assert.equal(blue.stats.built,0);
  assert.ok(red.stats.built>=1);
  assert.ok(red.stats.sent>=1);
  assert.ok(blue.units.length>=1);
  assert.ok(red.gold>=0&&red.gold<blue.gold);
});


test('A fourth-level tower can be destroyed and its pad can be rebuilt',()=>{
  const {createMatch,command,simulate,towerHealth}=require('../song-thanh-simulation');
  const match=createMatch(), [defender,attacker]=match.sides;
  defender.gold=1000;
  assert.equal(command(match,0,0,0),true);
  for(let level=2;level<=4;level++){
    assert.equal(command(match,0,2,0),true);
    assert.equal(defender.towers[0].level,level);
    assert.equal(defender.towers[0].hp,towerHealth(defender.towers[0]));
  }
  const balance=defender.gold;
  assert.equal(command(match,0,2,0),false);
  assert.equal(defender.gold,balance);
  assert.equal(command(match,1,7,0),true);
  const ram=defender.units[0];
  let firstHit=false;
  for(let i=0;i<480;i++){
    simulate(match,1/60);
    const tower=defender.towers[0];
    if(!firstHit&&tower&&tower.hp<towerHealth(tower)){
      assert.equal(towerHealth(tower)-tower.hp,34);
      firstHit=true;
    }
  }
  assert.ok(firstHit&&ram.hp>0);
  assert.equal(defender.towers[0],null);
  assert.equal(attacker.stats.demolished,1);
  assert.equal(attacker.stats.loot,0);
  assert.equal(command(match,0,0,0),true);
  assert.equal(defender.towers[0].level,1);
});

test('Fog of war removes undiscovered attack sources, defenses and economy without hiding the visible impact',()=>{
  const {createMatch,command,opponentView}=require('../song-thanh-simulation');
  const match=createMatch();
  const board=match.sides[1];
  command(match,1,0,0);
  command(match,1,0,13);
  command(match,0,3,0);
  board.effects.push(
    {type:4,x:22,z:12,tx:.6,tz:3,time:.2},
    {type:6,x:23,z:18,time:.2},
    {type:0,x:2.6,z:3,tx:.4,tz:3,time:.2},
    {type:2,x:.5,z:3,reward:15,time:.2}
  );
  const view=opponentView(board);
  assert.equal(view.hp,null);
  assert.equal(view.towers[0].type,0);
  assert.equal(view.towers[13],null);
  assert.equal(view.gold,undefined);
  assert.equal(view.noticeText,undefined);
  assert.deepEqual(view.effects,[
    {type:8,x:.6,z:3,time:.2},
    {type:0,x:2.6,z:3,tx:.4,tz:3,time:.2},
    {type:2,x:.5,z:3,time:.2}
  ]);
});

test('Twin Fronts offers a shorter weaker route that bypasses the southern gate and can win a real match',()=>{
  const {createMatch,command,simulate,roads,routeHp,TWIN,CLASSIC,GATE}=require('../song-thanh-simulation');
  const step=1/60;
  const classic=createMatch();
  assert.equal(classic.variant,CLASSIC);
  assert.equal(command(classic,0,3,0,1),false);
  assert.equal(classic.sides[0].gold,180);
  const twin=createMatch(TWIN);
  const [blue,red]=twin.sides;
  assert.ok(roads[1].length<roads[0].length*.7);
  assert.equal(command(twin,0,3,0,'1'),false);
  assert.equal(command(twin,0,3,0,2),false);
  assert.equal(command(twin,1,11,3),true);
  assert.equal(command(twin,0,3,0,0),true);
  assert.equal(red.units[0].hp,TROOPS[0].hp);
  for(let i=0;i<18;i++)simulate(twin,step);
  assert.equal(command(twin,0,3,0,1),true);
  assert.equal(red.units[1].route,1);
  assert.equal(red.units[1].hp,routeHp(0,1));
  assert.notEqual(red.units[0].hp,red.units[1].hp);
  for(let i=0;i<13*60;i++)simulate(twin,step);
  const gate=red.gates[1];
  assert.ok(gate.hp<GATE.hp,'classic scout reached the southern gate');
  assert.equal(red.hp,6);
  for(let i=0;i<4*60;i++)simulate(twin,step);
  assert.equal(red.hp,5,'shortcut scout reached the base first');

  const finish=createMatch(TWIN);
  finish.sides[0].gold=1000;
  for(let i=0;i<3;i++){
    assert.equal(command(finish,0,7,0,1),true);
    for(let tick=0;tick<18;tick++)simulate(finish,step);
  }
  for(let tick=0;tick<38*60&&!finish.ended;tick++)simulate(finish,step);
  assert.equal(finish.ended,true);
  assert.equal(finish.winner,0);
  assert.equal(finish.sides[1].hp,0);
  assert.equal(blue.stats.breaches,1);
});

test('Twin Fronts practice AI sends units down both roads',()=>{
  const {createMatch,createPracticeBot,stepPracticeBot,simulate,TWIN}=require('../song-thanh-simulation');
  const m=createMatch(TWIN), bot=createPracticeBot();
  for(let i=0;i<13*60;i++){stepPracticeBot(m,bot);simulate(m,1/60);}
  assert.deepEqual([...new Set(m.sides[0].units.map(unit=>unit.route))].sort(),[0,1]);
  assert.ok(m.sides[1].stats.built>=1);
});

test('Online room variant is chosen by the host and both clients see the server-authoritative route',async t=>{
  const {TWIN,routeHp}=require('../song-thanh-simulation');
  let now=Date.now();
  t.mock.method(Date,'now',()=>now);
  const server=http.createServer(online);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve())));
  const api=async(action,fields={})=>{
    const res=await fetch('http://127.0.0.1:'+server.address().port,{method:'POST',body:JSON.stringify({action,...fields})});
    assert.equal(res.status,200);
    return res.json();
  };
  const host=await api('create',{variant:TWIN});
  const {code,round}=host.state;
  const guest=await api('join',{code,variant:'classic'});
  assert.equal(host.state.match.variant,TWIN);
  assert.equal(guest.state.match.variant,TWIN);
  const blue={code,token:host.token,round},red={code,token:guest.token,round};
  await api('ready',blue);
  await api('ready',red);
  now+=3000;
  const invalid=await api('command',{...blue,seq:0,id:3,slot:0,route:99});
  assert.equal(invalid.state.match.sides[0].gold,180);
  await api('command',{...blue,seq:1,id:3,slot:0,route:1});
  await api('command',{...red,seq:0,id:3,slot:0,route:0});
  for(const owner of [blue,red]){
    const {state}=await api('state',owner);
    assert.deepEqual(state.match.sides.map(side=>side.units.map(unit=>[unit.route,unit.hp])),[[[0,60]],[[1,routeHp(0,1)]]]);
  }
});
