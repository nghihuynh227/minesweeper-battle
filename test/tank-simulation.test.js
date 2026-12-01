const test=require('node:test');
const assert=require('node:assert/strict');
const {createPractice,names}=require('../tank-simulation');
const {tickMs}=require('../tank-motion');

test('browser and server share practice simulation across all five maps',()=>{
  for(const [index,map] of names.entries()){
    const session=createPractice('Blue',index,100000);
    const initial=session.state();
    assert.equal(initial.map,map);
    for(let i=0;i<Math.ceil(3300/tickMs);i++)session.step({dir:null,fire:false});
    const after=session.step({dir:3,fire:true});
    assert.ok(after.players[0].x<initial.players[0].x);
    assert.ok(after.bullets.some(bullet=>bullet.owner===0));
    for(let i=0;i<7500&&session.state().winner===null;i++)session.step({dir:null,fire:false});
    assert.notEqual(session.state().winner,null);
    const again=session.replay();
    assert.equal(again.round,2);
    assert.equal(again.map,map);
    assert.equal(again.players[0].x,336);
    assert.deepEqual(again.bases,[6,6]);
  }
});
