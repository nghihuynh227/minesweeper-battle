const test=require('node:test');
const assert=require('node:assert/strict');
const motion=require('../tank-motion');
const sim=require('../tank-simulation');
const {tickMs,arena:{columns,rows,tileSize,bases}}=motion;

function room(mode='relay',map=0,round=1){
  const r={code:'TEST',round,mode,players:[],deck:[map]};
  sim.addPlayer(r,'Blue','p1');
  sim.addPlayer(r,'Red','p2');
  sim.reset(r);
  sim.startRound(r,100000);
  let now=r.start;
  function advance(ticks){for(let i=0;i<ticks;i++){now+=tickMs;sim.tick(r,now)}}
  function view(){return sim.state(r,r.players[0],undefined,now)}
  return {r,advance,view};
}
const at=(unit,x,y)=>Object.assign(unit,{x,y});
test('Relay pauses contested progress, ignores support bots, then rotates and wins at five holds',()=>{
  const {r,advance,view}=room();
  const one=r.players[0],two=r.players[1],current=view().relay;
  assert.equal(current.name,'Trung tâm');
  assert.equal(view().mode,'relay');
  at(r.bots[0],current.x,current.y);
  advance(2);
  assert.equal(view().relay.progress,0,'support bots do not capture');
  r.bots=[];
  at(one,current.x-17,current.y);
  advance(40);
  const held=view().relay.progress;
  assert.ok(held>=40&&held<=43);
  at(two,current.x+17,current.y);
  advance(120);
  assert.equal(view().relay.contested,true);
  assert.equal(view().relay.progress,held);
  assert.deepEqual(view().relay.score,[0,0]);
  at(two,bases[1].x,bases[1].y);
  advance(60);
  assert.deepEqual(view().relay.score,[1,0]);
  assert.equal(view().relay.progress,0);
  assert.equal(view().relay.contested,false);
  assert.equal(view().relay.name,'Cánh trái');
  for(const site of ['Cánh trái','Cánh phải','Trung tâm','Cánh trái']){
    const relay=view().relay;
    assert.equal(relay.name,site);
    at(one,relay.x,relay.y);
    advance(100);
  }
  assert.deepEqual(view().relay.score,[5,0]);
  assert.equal(view().winner,0);
  assert.deepEqual(view().bases,[6,6]);
  assert.equal(view().players[0].score,1);
});

test('leaving a Relay drains progress, the next team starts fresh, and time ends by Relay score not HQ health',()=>{
  const {r,advance,view}=room();
  const site=view().relay;
  at(r.players[1],site.x,site.y);
  advance(30);
  const prior=view().relay.progress;
  at(r.players[1],bases[1].x,bases[1].y);
  advance(30);
  assert.ok(view().relay.progress < prior);
  at(r.players[0],site.x,site.y);
  advance(1);
  assert.equal(view().relay.team,0);
  assert.ok(view().relay.progress <= 2);
  advance(98);
  assert.deepEqual(view().relay.score,[1,0]);
  r.bases=[1,6];
  sim.tick(r,r.start+240001);
  assert.equal(view().winner,0);
});

test('all three Relay sites have two hull-size approaches on all seven maps, outside both spawns',()=>{
  for(let map=0;map<sim.names.length;map++){
    const {r,advance,view}=room('relay',map);
    const reaches=r.players.map(player=>{
      const start=Math.floor(player.y/tileSize)*columns+Math.floor(player.x/tileSize);
      const cells=[start],seen=new Set(cells);
      for(const index of cells){
        const x=index%columns,y=Math.floor(index/columns);
        for(const [dx,dy] of motion.directions){
          const nx=x+dx,ny=y+dy,next=ny*columns+nx;
          if(nx<0||nx>=columns||ny<0||ny>=rows||seen.has(next))continue;
          if(motion.blocked(r.tiles,[],[],null,(nx+.5)*tileSize,(ny+.5)*tileSize))continue;
          seen.add(next);cells.push(next);
        }
      }
      return cells.map(index=>[(index%columns+.5)*tileSize,(Math.floor(index/columns)+.5)*tileSize]);
    });
    r.bots=[];
    for(let i=0;i<3;i++){
      const site=view().relay;
      for(const player of r.players)assert.ok(Math.abs(site.y-bases[player===r.players[0]?0:1].y)>site.radius+arenaMargin());
      for(const cells of reaches)assert.ok(cells.filter(([x,y])=>(x-site.x)**2+(y-site.y)**2 < site.radius**2).length>=2,sim.names[map]+': '+site.name);
      at(r.players[0],site.x,site.y);advance(100);
    }
  }
});
function arenaMargin(){return tileSize*7}

test('the real practice AI captures all five Relays unattended on every map; rematch resets score',()=>{
  for(let map=0;map<sim.names.length;map++){
    const session=sim.createPractice('Blue',map,100000,'relay');
    let state=session.state();
    for(let n=0;n<2500&&state.winner===null;n++)state=session.step({});
    assert.equal(state.winner,1,sim.names[map]);
    assert.deepEqual(state.relay.score,[0,5]);
    const rematch=session.replay();
    assert.equal(rematch.mode,'relay');
    assert.equal(rematch.relay.name,'Trung tâm');
    assert.deepEqual(rematch.relay.score,[0,0]);
  }
});
