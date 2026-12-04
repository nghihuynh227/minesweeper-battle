const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const test=require('node:test');
const vm=require('node:vm');
const {arena}=require('../tank-motion');
const {names}=require('../tank-simulation');

function game(){
  let now=100000;
  const context={
    require:require('node:module').createRequire(require.resolve('../tank')),
    Date:{now:()=>now},
    setInterval:()=>({unref(){}})
  };
  context.module={};
  const source=fs.readFileSync(require.resolve('../tank'),'utf8');
  vm.runInNewContext(source+'\nthis.simulation={rooms,tick};',context);
  return {
    handle:context.module.exports,
    room:code=>context.simulation.rooms.get(code),
    step(room,ms){
      for(let elapsed=0;elapsed<ms;elapsed+=33){
        now+=33;
        context.simulation.tick(room,now);
      }
    }
  };
}

async function fixture(t){
  const sim=game();
  const server=http.createServer(sim.handle);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const url='http://127.0.0.1:'+server.address().port;
  async function api(action,extra={}){
    const response=await fetch(url,{method:'POST',body:JSON.stringify({action,...extra})});
    return {status:response.status,...await response.json()};
  }
  return {...sim,api};
}
const auth=d=>({code:d.state.code,token:d.token});

test('all practice maps support movement, base attacks and a rematch',async t=>{
  const {api,room,step}=await fixture(t);
  const maps=new Set();
  for(let map=0;map<names.length;map++){
    const preview=await api('preview',{map});
    const created=await api('practice',{map,name:'Blue'});
    assert.equal(created.status,200);
    assert.equal(created.state.practice,true);
    assert.equal(created.state.map,preview.state.map);
    assert.equal(created.state.tiles.length,arena.rows*arena.columns);
    maps.add(created.state.map);
    const r=room(created.state.code);
    const control=auth(created);
    assert.equal((await api('join',control)).status,403);
    assert.equal((await api('input',{code:control.code,token:null})).status,403);

    step(r,3100);
    const moved=r.players[0].x;
    const cached=await api('input',{...control,dir:3,terrainKey:created.state.terrainKey});
    assert.equal(cached.state.tiles,undefined);
    step(r,300);
    assert.ok(r.players[0].x<moved);
    step(r,45000);
    assert.equal(r.winner,1,'practice AI should reach and destroy unattended HQ on '+created.state.map);

    const next=await api('next',control);
    assert.equal(next.state.round,2);
    assert.equal(next.state.map,created.state.map);
    assert.deepEqual(next.state.bases,[6,6]);
    assert.equal(next.state.players[1].score,1);
    assert.equal((await api('leave',control)).status,200);
    assert.equal((await api('input',control)).status,404);
  }
  assert.equal(maps.size,names.length);
});

test('online rounds require both players and rotate through all distinct maps',async t=>{
  const {api,room,step}=await fixture(t);
  const one=await api('create',{name:'Blue'});
  const two=await api('join',{code:one.state.code,name:'Red'});
  const r=room(one.state.code);
  assert.equal((await api('ready',auth(one))).state.start,0);
  assert.ok((await api('ready',auth(two))).state.start>0);
  assert.equal((await api('input',auth(one))).state.bots.length,2);
  assert.equal((await api('join',{code:one.state.code})).status,400);
  const maps=new Set([one.state.map]);
  for(let round=2;round<=names.length;round++){
    step(r,244000);
    const next=await api('next',auth(one));
    assert.equal(next.state.round,round);
    maps.add(next.state.map);
    await api('ready',auth(one));
    await api('ready',auth(two));
  }
  assert.equal(maps.size,names.length);
});

test('online support guards another lane, advances with its teammate, and redirects to defend',async t=>{
  const {api,room,step}=await fixture(t);
  const blue=await api('create',{name:'Blue'});
  const red=await api('join',{code:blue.state.code,name:'Red'});
  const r=room(blue.state.code);
  const {columns,rows,tileSize,width,height,bases}=arena;
  r.tiles=require('../tank-simulation').map(0);
  await api('ready',auth(blue));
  await api('ready',auth(red));
  step(r,3100);

  const initial=(await api('input',auth(blue))).state.bots;
  assert.equal(initial[0].order,'hold');
  assert.equal(initial[1].order,undefined);
  assert.equal(r.bots[0].routeTarget,(rows/2-2)*columns+6);
  assert.equal(r.bots[1].routeTarget,(rows/2+1)*columns+columns-7);

  Object.assign(r.players[0],{x:6.5*tileSize,y:height/2+tileSize});
  step(r,100);
  assert.equal((await api('input',auth(blue))).state.bots[0].order,'support');
  assert.equal(r.bots[0].routeTarget,(rows/2+2)*columns+columns/2-1);

  const attacker=r.players[0],defender=r.bots[1];
  Object.assign(attacker,{x:width/2-144,y:bases[1].y,dir:1,shield:0});
  Object.assign(defender,{x:attacker.x,y:attacker.y-256,dir:0,cd:0,route:[],rethink:0});
  step(r,100);
  assert.equal((await api('input',auth(red))).state.bots[1].order,'defend');
  step(r,4400);
  assert.ok(defender.y>attacker.y-256);
  assert.ok(attacker.hp<2);
  assert.deepEqual(r.bases,[6,6]);
});

test('HQ only takes damage from eligible tank shots and wall destruction invalidates terrain',async t=>{
  const {api,room,step}=await fixture(t);
  const created=await api('create');
  const guest=await api('join',{code:created.state.code});
  await api('ready',auth(created));
  await api('ready',auth(guest));
  const r=room(created.state.code);
  step(r,3000);
  for(const player of r.players)player.shield=Infinity;
  for(const bot of r.bots)bot.dead=Infinity;
  const p=r.players[0],base=arena.bases[1],tileSize=arena.tileSize,w=arena.columns;
  const baseRow=Math.floor(base.y/tileSize),baseColumn=Math.floor(base.x/tileSize);

  // Strip the cover for this test to isolate the server-side HQ range rule.
  for(let row=arena.rows/2;row<arena.rows;row++)r.tiles[row*w+baseColumn]=0;
  Object.assign(p,{x:base.x,y:arena.height/2,dir:2,cd:0});
  await api('input',{...auth(created),fire:true});
  step(r,1500);
  assert.equal(r.bases[1],6);

  // Standing deep in the opponent half is insufficient if the shot starts far to the side.
  for(let col=0;col<w;col++)r.tiles[baseRow*w+col]=0;
  Object.assign(p,{x:base.x-arena.hqRange-64,y:base.y,dir:1,cd:0});
  await api('input',{...auth(created),fire:true});
  step(r,700);
  assert.equal(r.bases[1],6);

  Object.assign(p,{x:base.x,y:base.y-72,dir:2,cd:0});
  await api('input',{...auth(created),fire:true});
  step(r,250);
  assert.equal(r.bases[1],5);
  r.bullets.push({x:base.x,y:base.y-27,dir:2,owner:0,bot:true,siege:true,until:Infinity});
  step(r,100);
  assert.equal(r.bases[1],5);

  const before=(await api('input',auth(created))).state;
  const cell=(baseRow-2)*w+baseColumn-1;
  r.tiles[cell]=1;
  r.bullets.push({x:base.x,y:base.y-64,dir:3,owner:0,bot:false,siege:true,until:Infinity});
  step(r,33);
  const after=(await api('input',{...auth(created),terrainKey:before.terrainKey})).state;
  assert.notEqual(after.terrainKey,before.terrainKey);
  assert.equal(after.tiles[cell],0);
});

test('late heartbeat cannot overwrite a newer direction or leak into the next round',async t=>{
  const {api,room}=await fixture(t);
  const created=await api('practice');
  const control=auth(created);
  assert.equal((await api('control',{...control,dir:1,round:1,seq:9})).status,200);
  assert.equal((await api('input',{...control,dir:0,round:1,seq:8})).status,200);
  const r=room(control.code);
  assert.equal(r.players[0].input.dir,1);
  r.winner=0;
  await api('next',control);
  await api('control',{...control,dir:2,round:1,seq:10});
  assert.equal(r.players[0].input.dir,undefined);
  await api('control',{...control,dir:3,round:2,seq:10});
  assert.equal(r.players[0].input.dir,3);
});

test('front and side HQ bricks absorb a shot, break, and open the shot behind them',async t=>{
  const {api,room,step}=await fixture(t);
  for(let map=0;map<5;map++){
    const created=await api('practice',{map});
    const r=room(created.state.code),control=auth(created);
    step(r,3300);
    r.players[1].dead=Infinity;
    const base=arena.bases[1],p=r.players[0];
    const approaches=[
      {x:base.x,y:base.y-105,dir:2,block:(arena.rows-3)*arena.columns+arena.columns/2},
      {x:base.x+105,y:base.y,dir:3,block:(arena.rows-2)*arena.columns+arena.columns/2+1},
    ];
    for(const {x,y,dir,block} of approaches){
      Object.assign(p,{x,y,dir,cd:0});
      const health=r.bases[1];
      assert.equal(r.tiles[block],1);

      await api('input',{...control,fire:true});
      step(r,250);
      assert.equal(r.tiles[block],0);
      assert.equal(r.bases[1],health);
      const breach=r.breaches[1];
      assert.equal(r.breaches[0],null);
      assert.equal(breach.x,(block%arena.columns+.5)*arena.tileSize);
      assert.equal(breach.y,(Math.floor(block/arena.columns)+.5)*arena.tileSize);
      assert.ok(breach.until>r.start);

      p.cd=0;
      await api('input',{...control,fire:true});
      step(r,250);
      assert.equal(r.bases[1],health-1);
    }

    r.winner=0;
    const rematch=await api('next',control);
    for(const {block} of approaches)assert.equal(rematch.state.tiles[block],1);
    assert.deepEqual(rematch.state.breaches,[null,null]);
    assert.equal(rematch.state.bases[1],6);
  }
});

test('host chooses Relay while join intent cannot override mode or authoritative capture',async t=>{
  const {api,room,step}=await fixture(t);
  const classic=await api('create');
  assert.equal(classic.state.mode,'base');
  assert.equal(classic.state.relay,undefined);
  const host=await api('create',{mode:'relay'});
  const guest=await api('join',{code:host.state.code,mode:'base'});
  assert.equal(guest.state.mode,'relay');
  assert.deepEqual(guest.state.relay,host.state.relay);
  const r=room(host.state.code);
  const h=auth(host),g=auth(guest);
  assert.deepEqual((await api('input',{...h,relay:{score:[5,0]}})).state.relay.score,[0,0]);
  await api('ready',h);
  await api('ready',g);
  step(r,3100);
  const {x,y}=host.state.relay;
  Object.assign(r.players[0],{x,y});
  step(r,3400);
  const a=(await api('input',h)).state,b=(await api('input',g)).state;
  assert.deepEqual(a.relay,b.relay);
  assert.deepEqual(a.relay.score,[1,0]);
  assert.equal(a.relay.name,'Cánh trái');
  assert.equal(a.you,0);assert.equal(b.you,1);
});

test('Quick validates exact invites, keeps online seats, and replays immediately with clean authority',async t=>{
  const {api,room,step}=await fixture(t);
  const classic=await api('create');
  assert.equal((await api('join',{code:classic.state.code,requireMode:'quick'})).status,409);
  const one=await api('create',{mode:'quick',map:0,name:'One'});
  const two=await api('join',{code:one.state.code,requireMode:'quick',mode:'relay',name:'Two'});
  const r=room(one.state.code),h=auth(one),g=auth(two);
  assert.equal(two.state.mode,'quick');assert.equal(two.state.map,'Basalt Works');
  assert.equal(two.state.duration,75000);
  assert.equal(one.state.you,0);assert.equal(two.state.you,1);
  assert.equal((await api('ready',h)).state.start,0);
  const start=(await api('ready',g)).state;
  assert.ok(start.start-start.now>0&&start.start-start.now<=1200);
  step(r,1400);
  const original=r.players.map(p=>p.x);
  await api('control',{...h,round:1,seq:10,dir:3,fire:false});
  await api('control',{...g,round:1,seq:9,dir:1,fire:false});
  step(r,132);
  assert.ok(r.players[0].x<original[0]&&r.players[1].x>original[1]);
  Object.assign(r.players[0],{x:start.relay.x,y:start.relay.y,input:{}});
  step(r,4000);
  assert.equal((await api('input',g)).state.relay.score[0],1);
  step(r,76000);
  const finished=(await api('input',g)).state;
  assert.equal(finished.winner,0);
  assert.equal(finished.decision.type,'lead');
  const next=(await api('next',h)).state;
  assert.equal(next.round,2);
  assert.equal(next.code,start.code);
  assert.equal(next.map,start.map);
  assert.ok(next.start>next.now);
  assert.deepEqual(next.relay.score,[0,0]);
  assert.equal(next.relay.progress,0);
  assert.equal(next.decision,null);
  await api('control',{...h,round:1,seq:1000,dir:1,fire:true});
  assert.equal(r.players[0].input.dir,undefined);
  const guest=(await api('input',g)).state;
  assert.equal(guest.start,next.start);
  assert.equal(guest.round,next.round);
  assert.equal(guest.you,1);
});
