'use strict';

const assert=require('node:assert/strict');
const http=require('node:http');
const test=require('node:test');
const online=require('../song-thanh-online');

test('Song Thành keeps both clients in one authoritative match across turns and reconnections',async t=>{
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
  const sent=await api('command',{...red,round,seq:0,id:3,slot:0});
  assert.equal(sent.state.match.sides[0].units.length,1);
  const duplicate=await api('command',{...red,round,seq:0,id:3,slot:0});
  assert.equal(duplicate.state.match.sides[1].gold,150);
  const rejoined=await api('join',red);
  assert.equal(rejoined.token,red.token);
  assert.equal(rejoined.state.commandSeq,0);
  now+=2000;
  const killed=await api('state',blue);
  assert.equal(killed.state.match.sides[0].units.length,0);
  assert.equal(killed.state.match.sides[0].gold,136);
  assert.deepEqual((await api('state',red)).state.match,killed.state.match);
  const upgraded=await api('command',{...blue,round,seq:1,id:2,slot:0});
  assert.equal(upgraded.state.match.sides[0].towers[0].level,2);
  for(let i=0;i<2;i++){now+=2000;await api('state',blue);}
  for(let i=0;i<14;i++){
    now+=2000;
    if(i<5)await api('command',{...blue,round,seq:2+i,id:3,slot:0});
    else await api('state',blue);
  }
  const beforeFinal=await api('state',red);
  assert.equal(beforeFinal.state.match.sides[1].hp,1);
  now+=2000;
  await api('command',{...blue,round,seq:7,id:3,slot:0});
  for(let i=0;i<6;i++){now+=2000;await api('state',blue);}
  const outcome=await api('state',red);
  assert.equal(outcome.state.phase,'ended');
  assert.equal(outcome.state.match.winner,0);
  assert.equal(outcome.state.match.sides[1].hp,0);
  const rematch=await api('next',{...red,round});
  assert.equal(rematch.state.round,round+1);
  assert.equal(rematch.state.phase,'waiting');
  assert.deepEqual(rematch.state.match.sides.map(side=>side.hp),[6,6]);
  await api('ready',{...blue,round});
  assert.equal((await api('state',red)).state.players[0].ready,false);
  await api('leave',red);
  assert.equal((await api('state',blue)).state.players[1],null);
  await api('leave',blue);
  await api('state',blue,404);
});
