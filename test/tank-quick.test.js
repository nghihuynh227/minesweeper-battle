const test=require('node:test');
const assert=require('node:assert/strict');
const {createPractice,map,names,reset,startRound,addPlayer,tick,state}=require('../tank-simulation');
const motion=require('../tank-motion');
const {tickMs,arena:{columns,rows,tileSize}}=motion;

test('Quick uses 75 active seconds and one central Basalt point; idle AI earns a genuine lead',()=>{
  const game=createPractice('Player',0,100000,'quick');
  const initial=game.state();
  assert.equal(initial.map,'Basalt Works');
  assert.equal(initial.start,initial.now,'local controls activate without countdown');
  assert.equal(initial.duration,75000);
  assert.deepEqual(initial.bots,[]);
  let s=initial;
  while(s.now-s.start<75000-tickMs)s=game.step({});
  assert.equal(s.winner,null,'no first-to-five finish');
  assert.equal(s.relay.name,'Trung tâm');
  assert.ok(s.relay.score[1]>5);
  s=game.step({});while(s.winner===null)s=game.step({});
  assert.equal(s.winner,1);
  assert.equal(s.decision.type,'lead');
  assert.equal(s.decision.team,1);
  assert.ok(s.decision.at<20000);
  const again=game.replay();
  assert.equal(again.round,2);
  assert.equal(again.code,s.code);
  assert.equal(again.map,s.map);
  assert.equal(again.start,again.now);
  assert.equal(again.duration,75000);
  assert.deepEqual(again.relay.score,[0,0]);
  assert.equal(again.relay.progress,0);
  assert.equal(again.decision,null);
});

test('an ordinary drive and sustained cardinal fire does not stall against Quick AI',()=>{
  const session=createPractice('P',5,100000,'quick');
  let s=session.state(),contestedTicks=0;
  while(s.winner===null){
    const me=s.players[0];
    s=session.step({dir:me.y<393?2:me.x<542?1:null,fire:true});
    if(s.relay.contested)contestedTicks++;
  }
  assert.ok(contestedTicks>0,'AI reaches and contends');
  assert.ok(contestedTicks*tickMs<25000,'AI leaves center parking and contests tactically');
  assert.ok(s.relay.score.every(n=>n>0),'both teams found scoring opportunities');
  assert.ok(s.players.every(p=>p.deaths>0),'both tanks traded actual hits');
  assert.equal(s.decision.type,'contested-capture');
});

test('both mirrored starts have a faster direct approach and a longer protected approach',()=>{
  const tiles=map(names.indexOf('Basalt Works'));
  const routes=[
    [[14,1],[14,12],[16,12]],
    [[14,1],[14,6],[25,6],[25,12],[16,12]],
  ];
  for(const team of [0,1]){
    const mirror=([x,y])=>team?[columns-1-x,rows-1-y]:[x,y];
    const [fast,cover]=routes.map(route=>route.map(mirror)).map(path=>{
      let length=0;
      for(let i=1;i<path.length;i++){
        const [x,y]=path[i-1],[xx,yy]=path[i];
        const dx=Math.sign(xx-x),dy=Math.sign(yy-y),steps=Math.abs(xx-x)+Math.abs(yy-y);
        for(let n=0;n<=steps;n++)assert.equal(motion.blocked(tiles,[],[],null,
          (x+dx*n+.5)*tileSize,(y+dy*n+.5)*tileSize),false,[team,x+dx*n,y+dy*n].join(','));
        length+=steps;
      }
      return length;
    });
    assert.ok(fast<cover);
    const [x,y]=mirror([21,10]);
    assert.equal(tiles[y*columns+x],2,'midlane flank has permanent rock cover before its turn');
  }
});

test('Quick reports a scoreless tie instead of fabricating a deciding capture',()=>{
  const r={code:'TEST',mode:'quick',round:1,players:[]};
  addPlayer(r,'Blue',null);addPlayer(r,'Red',null);
  reset(r);startRound(r,100000);
  tick(r,r.start+75000);
  const s=state(r,r.players[0],undefined,r.end);
  assert.equal(s.winner,-1);
  assert.deepEqual(s.decision,{type:'tie'});
  assert.deepEqual(s.relay.score,[0,0]);
});
