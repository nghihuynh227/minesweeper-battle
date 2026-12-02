const test=require('node:test');
const assert=require('node:assert/strict');
const {createPresenter,arena}=require('../tank-motion');

function snapshot(now,x=336,opponentX=500,tiles=Array(arena.rows*arena.columns).fill(0)){
  return {
    you:0,code:'test',round:1,now,start:900,winner:null,tiles,
    players:[{x,y:48,dir:2,dead:0},{x:opponentX,y:592,dir:3,dead:0}],bots:[]
  };
}

test('the local tank starts and turns between server snapshots',()=>{
  const motion=createPresenter();
  motion.accept(snapshot(1000),0,180);
  const first=motion.sample(0).players[0];
  motion.input(3,0);
  const moved=motion.sample(17).players[0];
  assert.ok(moved.x<first.x);
  assert.equal(moved.dir,3);
  motion.input(2,17);
  const turned=motion.sample(34).players[0];
  assert.ok(turned.y>moved.y);
  assert.equal(turned.dir,2);
  motion.input(null,34);
  const stopped=motion.sample(50).players[0];
  assert.ok(Math.abs(stopped.y-turned.y)<.01);
});

test('prediction obeys walls and stops after the snapshot expires',()=>{
  const tiles=Array(arena.rows*arena.columns).fill(0);
  tiles[arena.columns+9]=2;
  const motion=createPresenter();
  motion.accept(snapshot(1000,336,500,tiles),0,120);
  motion.sample(0);
  motion.input(3,0);
  for(let at=16;at<200;at+=16)assert.ok(motion.sample(at).players[0].x>=331);
  assert.equal(motion.sample(700).players[0].x,336);
});

test('remote positions interpolate between snapshots and respawns do not glide',()=>{
  const motion=createPresenter();
  motion.accept(snapshot(1000),0,60);
  motion.accept(snapshot(1060,336,476),60,60);
  motion.accept(snapshot(1120,336,452),120,60);
  const remote=motion.sample(125).players[1];
  assert.ok(remote.x>476&&remote.x<500);
  const death=snapshot(1180,336,452);
  death.players[1].dead=2000;
  motion.accept(death,180,60);
  assert.equal(motion.sample(180).players[1].dead,2000);
  motion.accept(snapshot(2040,336,540),1040,60);
  assert.equal(motion.sample(1040).players[1].x,540);
});

test('jittery snapshots cannot pull a held direction backwards',()=>{
  const motion=createPresenter();
  motion.accept(snapshot(1000),0,80);
  motion.sample(0);
  motion.input(3,0);
  let last=336;
  for(let at=16;at<=240;at+=16){
    if(at===64)motion.accept(snapshot(1040,334),at,80);
    if(at===128)motion.accept(snapshot(1085,333),at,130);
    if(at===160)motion.accept(snapshot(1135,327),at,60);
    const x=motion.sample(at).players[0].x;
    assert.ok(x<=last);
    last=x;
  }
});
