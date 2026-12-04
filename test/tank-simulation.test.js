const test=require('node:test');
const assert=require('node:assert/strict');
const {addPlayer,createPractice,names,practiceRound,tick}=require('../tank-simulation');
const {tickMs,arena}=require('../tank-motion');

test('browser and server share practice simulation across all maps',()=>{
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
    assert.equal(again.players[0].x,arena.width/2-80);
    assert.deepEqual(again.bases,[6,6]);
  }
});

test('all arenas have breakable HQ cover, blocked cross-map HQ sightlines and three usable crossings',()=>{
  const {map}=require('../tank-simulation');
  const {directions,blocked}=require('../tank-motion');
  const {columns,rows,tileSize,bases}=arena;
  const center=columns/2,mid=rows/2;
  for(const [i,name] of names.entries()){
    const tiles=map(i);
    assert.equal(tiles.length,34*26);
    for(const side of [0,1]){
      const base=bases[side];
      for(let row=0;row<5;row++){
        const y=side?rows-1-row:row;
        for(let x=center-6;x<=center+5;x++){
          const edge=x===center-2||x===center+1;
          const cover=row===1?edge:row<=2&&x>=center-2&&x<=center+1;
          assert.equal(tiles[y*columns+x],cover?1:0,name+' HQ cover');
        }
      }
      for(const x of [center-1,center]){
        const cover=Array.from({length:mid-5},(_,offset)=>side?rows-6-offset:offset+5);
        assert.ok(cover.some(row=>tiles[row*columns+x]===2),name+' HQ sightline');
      }

      const spawn=Math.floor(base.y/tileSize)*columns+Math.floor((base.x-80)/tileSize);
      const pending=[spawn],seen=new Set(pending);
      for(const tile of pending){
        const x=tile%columns,y=Math.floor(tile/columns);
        for(const [dx,dy] of directions){
          const nx=x+dx,ny=y+dy,cell=ny*columns+nx;
          if(seen.has(cell)||nx<0||nx>=columns||ny<0||ny>=rows)continue;
          if(blocked(tiles,[],[],null,(nx+.5)*tileSize,(ny+.5)*tileSize))continue;
          seen.add(cell);
          pending.push(cell);
        }
      }
      for(const x of [6,center-1,columns-7]){
        assert.ok(seen.has((mid-1)*columns+x)&&seen.has(mid*columns+x),name+' crossing '+x);
      }
    }
  }
});

test('the two new maps have distinct mirrored terrain and three routes',()=>{
  const {map,roadMask}=require('../tank-simulation');
  const indexes=['Basalt Works','Amber Marsh'].map(name=>names.indexOf(name));
  assert.ok(indexes.every(index=>index>=5));
  const [basalt,marsh]=indexes.map(map);
  assert.ok(basalt.includes(2)&&!basalt.includes(3),'basalt is a land arena');
  assert.ok(marsh.includes(3),'marsh movement is constrained by water');
  for(const index of indexes){
    const tiles=map(index),mask=roadMask(index);
    assert.deepEqual(tiles,[...tiles].reverse());
    assert.deepEqual(mask,[...mask].reverse());
    assert.ok(mask.includes(1));
  }
});

test('practice AI abandons its attack to challenge a tank flanking its HQ',()=>{
  const room={code:'LOCAL',round:1,practice:true,players:[]};
  const player=addPlayer(room,'Blue',null);
  const defender=Object.assign(addPlayer(room,'Red',null),{practiceAI:true,team:1});
  practiceRound(room,0,100000);
  const {x,y}=arena.bases[1];
  Object.assign(player,{x:x-144,y,dir:1,shield:0});
  Object.assign(defender,{x:player.x,y:y-256,dir:0,cd:0});
  const before=defender.y;
  for(let now=room.start+300;now<room.start+3500&&player.hp===2;now+=tickMs){
    tick(room,now);
  }
  assert.ok(defender.y>before,'AI should drive back toward its HQ');
  assert.ok(player.hp<2,'AI should reach a firing position and hit the flanker');
});
