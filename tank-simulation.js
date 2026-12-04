(function(root,factory){
  if(typeof module==='object'&&module.exports){
    module.exports=factory(require('./tank-motion'),require('node:crypto').randomInt);
  }else{
    root.TankSimulation=factory(root.TankMotion,count=>Math.floor(Math.random()*count));
  }
})(globalThis,function(motion,randomInt){
const {columns:W,rows:H,tileSize:T,width,height,bases,hqRange}=motion.arena;
const D=motion.directions;
const names=["Forest Valley","Lost Temple","Desert Canyon","River Kingdom","Frozen Fortress","Basalt Works","Amber Marsh"];

const ROUND_MS=240000;
const RELAY_HOLD_MS=3200,RELAY_WIN=5,RELAY_RADIUS=52;
const QUICK_MS=75000,QUICK_MAP=5,QUICK_HOLD_MS=2600;
const relaySites=[
  {name:'Cánh trái',x:6.5*T,y:height/2,radius:RELAY_RADIUS},
  {name:'Trung tâm',x:width/2,y:height/2,radius:RELAY_RADIUS},
  {name:'Cánh phải',x:width-6.5*T,y:height/2,radius:RELAY_RADIUS},
];
function relayStatus(relay,quick){
  const index=relay.order[relay.active];
  return {...relaySites[index],index,score:[...relay.score],target:quick?null:RELAY_WIN,team:relay.team,
    contested:relay.contested,progress:Math.floor(relay.charge*100/(quick?QUICK_HOLD_MS:RELAY_HOLD_MS))};
}
function tickRelay(r,now){
  const relay=r.relay;
  if(!relay)return;
  const dt=Math.min(100,Math.max(0,now-(relay.at??r.start)));
  relay.at=now;
  const site=relaySites[relay.order[relay.active]];
  const inside=p=>p&&!p.dead&&(p.x-site.x)**2+(p.y-site.y)**2<=RELAY_RADIUS**2;
  const blue=inside(r.players[0]),red=inside(r.players[1]);
  relay.contested=!!(blue&&red);
  if(relay.contested){
    if(r.quick)r.quick.contestedAt=now;
    return;
  }
  const team=blue?0:red?1:null;
  if(team===null){
    relay.charge=Math.max(0,relay.charge-dt*.5);
    if(relay.charge===0)relay.team=null;
    return;
  }
  if(relay.team!==team){relay.team=team;relay.charge=0}
  relay.charge+=dt;
  if(relay.charge<(r.quick?QUICK_HOLD_MS:RELAY_HOLD_MS))return;
  const rival=1-team,wasAhead=relay.score[team]>relay.score[rival];
  relay.score[team]++;
  if(r.quick){
    if(r.quick.contestedAt!==null&&now-r.quick.contestedAt<=8000)r.quick.contestedCapture[team]=now-r.start;
    if(!wasAhead&&relay.score[team]>relay.score[rival])r.quick.lead[team]=now-r.start;
    r.quick.contestedAt=null;
    relay.charge=0;
    return;
  }
  if(relay.score[team]===RELAY_WIN){
    relay.charge=RELAY_HOLD_MS;
    finish(r,team,now);
    return;
  }
  relay.active=(relay.active+1)%relay.order.length;
  relay.team=null;
  relay.charge=0;
}
function selectedMode(mode){return mode==='quick'||mode==='relay'?mode:'base'}
const BREACH_MS=3600;
const DEFENSE_RADIUS=hqRange+3*T;
const SUPPORT_AI={speed:1.55,range:150,reaction:950,cooldown:4200};
const PRACTICE_AI={speed:2.75,range:195,reaction:750,cooldown:1900};
// Three routes per map. Stone, water and foliage masses vary by biome.
// Coordinates describe the north half, mirrored by a half-turn for fair spawns.
const plans=[
  {
    land:[[4,0,0,5,8],[4,27,0,33,10],[4,7,3,11,6],[4,22,5,26,9],[4,11,10,14,12],
      [2,2,5,4,7],[2,8,7,10,9],[2,24,2,27,4],[3,0,10,3,12],[1,11,5,12,5],[1,23,10,24,10]],
    roads:[[[11,2],[9,4],[6,7],[5,12]],[[15,3],[12,5],[12,8],[15,12]],[[24,2],[27,5],[26,8],[26,12]]],
    ridge:[[15,8,19,9],[17,7,20,7]]
  },
  {
    land:[[2,1,2,5,5],[2,27,2,32,4],[2,6,7,10,10],[2,24,7,29,9],[2,11,10,13,12],
      [4,0,7,4,11],[4,30,7,33,12],[4,21,9,23,11],[1,12,5,14,5],[1,21,5,23,5]],
    roads:[[[11,2],[8,4],[5,7],[5,12]],[[16,3],[13,5],[13,9],[15,12]],[[24,2],[26,5],[30,7],[26,12]]],
    ridge:[[15,9,18,10],[16,8,20,8]]
  },
  {
    land:[[2,0,2,5,8],[2,7,5,10,9],[2,27,1,33,5],[2,24,5,29,8],[2,1,10,4,12],
      [2,28,10,33,12],[2,20,10,22,12],[1,11,6,12,6],[1,23,9,24,9]],
    roads:[[[11,2],[9,4],[12,6],[7,9],[5,12]],[[16,3],[13,6],[13,10],[15,12]],[[23,2],[23,5],[26,8],[26,12]]],
    ridge:[[15,8,19,9],[17,10,20,10]]
  },
  {
    land:[[3,0,5,33,10],[3,0,4,7,4],[3,25,4,33,4],[3,10,11,23,12],[4,0,0,6,2],
      [4,27,0,33,2],[4,0,11,4,12],[4,29,11,33,12],[2,9,7,11,9],[2,23,6,25,8],[1,9,3,10,3]],
    roads:[[[10,2],[7,4],[5,7],[5,12]],[[15,3],[12,6],[13,9],[15,12]],[[24,2],[27,5],[27,9],[26,12]]],
    ridge:[[15,7,19,8],[16,9,20,9]]
  },
  {
    land:[[5,0,4,12,10],[5,21,4,33,10],[5,10,9,23,12],[2,0,5,3,8],[2,9,6,11,8],
      [2,23,7,25,9],[2,30,5,33,7],[4,0,0,6,2],[4,27,0,33,2],[4,2,10,4,12],
      [4,28,10,30,12],[1,12,6,13,6],[1,21,6,22,6]],
    roads:[[[10,2],[7,4],[5,8],[5,12]],[[16,3],[13,6],[13,9],[15,12]],[[24,2],[27,4],[29,8],[26,12]]],
    ridge:[[15,8,18,9],[16,10,20,10]]
  },
  {
    land:[[2,0,3,4,11],[2,7,5,11,7],[2,10,9,13,11],[2,24,3,28,6],[2,30,6,33,10],
      [2,21,9,24,11],[4,0,0,6,2],[4,28,0,33,2],[1,8,8,10,8],[1,26,10,29,10]],
    roads:[[[11,2],[7,5],[5,9],[5,12]],[[16,3],[14,6],[12,9],[15,12]],[[24,2],[23,5],[27,8],[26,12]]],
    ridge:[[15,7,19,8],[17,10,20,10]]
  },
  {
    land:[[3,0,4,33,9],[3,0,10,4,12],[3,28,10,33,12],[4,0,0,7,2],[4,26,0,33,2],
      [4,8,8,11,11],[4,22,9,25,12],[2,8,5,10,6],[2,22,6,24,7],[1,11,10,12,10]],
    roads:[[[10,2],[6,4],[4,7],[6,10],[5,12]],[[16,3],[13,5],[14,8],[14,10],[15,12]],[[24,2],[28,4],[29,7],[26,10],[26,12]]],
    ridge:[[15,8,19,9],[17,10,20,10]]
  }
];
function buildMap(index){
  const tiles=Array(W*H).fill(0),roads=Array(W*H).fill(0),half=H/2;
  const layout=plans[index];
  function set(x,y,terrain,road=0){
    if(x<0||x>=W||y<0||y>=half)return;
    const cell=y*W+x,mirror=(H-1-y)*W+W-1-x;
    tiles[cell]=tiles[mirror]=terrain;
    roads[cell]=roads[mirror]=road;
  }
  function fill(rectangles){
    for(const [terrain,x1,y1,x2,y2] of rectangles){
      for(let y=y1;y<=y2;y++)for(let x=x1;x<=x2;x++)set(x,y,terrain);
    }
  }
  fill(layout.land);
  const raw=tiles.slice();
  for(let y=2;y<half-1;y++){
    for(let x=1;x<W-1;x++){
      const cell=y*W+x,terrain=raw[cell];
      if(terrain<2)continue;
      const same=D.filter(([dx,dy])=>raw[(y+dy)*W+x+dx]===terrain).length;
      if(same===2&&D.some(([dx,dy])=>raw[(y+dy)*W+x+dx]===0)&&(x*19+y*31+index*17)%11<4){
        set(x,y,0);
      }
    }
  }
  function road(x,y){
    for(let offset=0;offset<3;offset++)set(x+offset,y,0,1);
  }
  for(const lane of layout.roads){
    for(let i=1;i<lane.length;i++){
      const [x,y]=lane[i-1],[endX,endY]=lane[i];
      const steps=Math.max(Math.abs(endX-x),Math.abs(endY-y));
      for(let step=0;step<=steps;step++){
        const t=step/steps,currentX=Math.round(x+(endX-x)*t),currentY=Math.round(y+(endY-y)*t);
        road(currentX,currentY);
        road(currentX,currentY-1);
      }
    }
  }

  // Natural cover interrupts the long firing lanes outside the HQ courtyard.
  fill(layout.ridge.map(rect=>[2,...rect]));
  for(let y=0;y<5;y++){
    for(let x=W/2-6;x<=W/2+5;x++)set(x,y,0,roads[y*W+x]);
  }
  // Enclose the two HQ tiles with breakable brick on every side.
  const left=W/2-2,right=W/2+1;
  for(let x=left;x<=right;x++){
    set(x,0,1);
    set(x,2,1);
  }
  set(left,1,1);
  set(right,1,1);
  for(let x=15;x<=18;x++)set(x,half-1,0,1);
  return {tiles,roads};
}
const layouts=plans.map((_,k)=>buildMap(k));
function map(k){return layouts[k].tiles.slice()}
function roadMask(k){return layouts[k].roads}
function spawn(p,i,now,relay=false){Object.assign(p,{x:width/2+(p.bot?80:-80)*(relay&&i?-1:1),y:bases[i].y,dir:i?0:2,hp:p.bot?1:2,shield:now+(p.bot?650:2000),dead:0,cd:now+(p.bot?1800:250),aimSince:0,aimDir:null,aimTarget:null,probe:null,probeUntil:0,order:null,input:{},lastInput:0,route:[],routeTarget:-1,rethink:0,boost:0,freeze:0})}
function reset(r){
  if(r.mode==='quick'){
    r.deck=[QUICK_MAP];
    r.quick={lead:[null,null],contestedCapture:[null,null],contestedAt:null};
  }else r.quick=null;
  if(!r.deck||!r.deck.length){r.deck=Array.from({length:names.length},(_,i)=>i);for(let i=r.deck.length-1;i>0;i--){let j=randomInt(i+1);[r.deck[i],r.deck[j]]=[r.deck[j],r.deck[i]]}if(r.deck[r.deck.length-1]===r.map)[r.deck[0],r.deck[r.deck.length-1]]=[r.deck[r.deck.length-1],r.deck[0]]}r.map=r.deck.pop();r.relay=r.mode==='relay'||r.quick?{order:r.quick?[1]:r.round%2?[1,0,2]:[1,2,0],active:0,score:[0,0],charge:0,team:null,contested:false,at:null}:null;r.tiles=map(r.map);r.terrainRevision=0;r.breaches=[null,null];r.bases=[6,6];r.bots=[0,1].map(i=>{let p={bot:true,name:'AI',team:i};spawn(p,i,0,!!r.relay);return p});if(r.practice||r.quick)r.bots=[];r.bullets=[];r.fx=[];r.items=[];r.nextItem=0;r.fort=[0,0];r.end=0;r.start=0;r.winner=null;r.players.forEach((p,i)=>{spawn(p,i,0,!!r.relay);p.ready=false;p.kills=0;p.deaths=0;if(r.quick)p.inputSeq=undefined})}
function tile(r,x,y){return motion.tile(r.tiles,x,y)}
function blocked(r,p,x,y){return motion.blocked(r.tiles,r.players,r.bots,p,x,y)}
function inAttackZone(owner,x,y){
  const base=bases[1-owner];
  return (x-base.x)**2+(y-base.y)**2<=hqRange**2;
}
function impact(r,x,y,now){r.fx.push({x,y,until:now+300})}
function breakBrick(r,index,now){
  r.tiles[index]=0;
  r.terrainRevision++;
  const col=index%W,row=Math.floor(index/W);
  if(col<W/2-2||col>W/2+1||Math.min(row,H-1-row)>2)return;
  const team=Number(row>=H/2);
  r.breaches[team]={x:(col+.5)*T,y:(row+.5)*T,until:now+BREACH_MS};
}
// A bounded grid search runs only when the cached path is stale.
const queue=new Int16Array(W*H), previous=new Int16Array(W*H), distance=new Int16Array(W*H);
function findRoute(r,start,goalX,goalY){
  previous.fill(-1);
  queue[0]=start;
  previous[start]=start;
  distance[start]=0;
  let count=1,best=start,bestScore=Infinity;
  for(let head=0;head<count;head++){
    const cell=queue[head],x=cell%W,y=Math.floor(cell/W);
    const score=Math.abs(x-goalX)+Math.abs(y-goalY)+distance[cell]*.025;
    if(score<bestScore){best=cell;bestScore=score}
    if(x===goalX&&y===goalY)break;
    for(const [dx,dy] of D){
      const nx=x+dx,ny=y+dy,next=ny*W+nx;
      if(nx<0||ny<0||nx>=W||ny>=H||previous[next]!==-1)continue;
      if(r.tiles[next]>=1&&r.tiles[next]<=3)continue;
      if(bases.some(b=>Math.abs(b.x-(nx*T+16))<28&&Math.abs(b.y-(ny*T+16))<28))continue;
      previous[next]=cell;
      distance[next]=distance[cell]+1;
      queue[count++]=next;
    }
  }
  const route=[];
  while(best!==start){route.push(best);best=previous[best]}
  return route;
}
function supportPosition(ally,team){
  const pushing=ally&&!ally.dead&&(team?ally.y<=height/2-T/2:ally.y>=height/2+T/2);
  const centerLane=ally&&Math.abs(ally.x-width/2)>4*T;
  const col=centerLane?W/2-1:6;
  const row=pushing?H/2+2:H/2-2;
  return {col:team?W-1-col:col,row:team?H-1-row:row,order:pushing?'support':'hold'};
}
function quickProbe(r,p,attacker,now){
  if(!r.quick||!attacker||attacker.dead)return null;
  if(r.relay.contested)p.probeUntil=now+2100;
  if(now>p.probeUntil)return null;
  // The AI still fights from the same rules as a human. Seek a clear
  // cardinal shot, not just another position inside a stalled circle.
  if(p.probe&&Math.hypot(attacker.x-p.probe.ax,attacker.y-p.probe.ay)<12)return p.probe;
  let best=null,dist=Infinity;
  for(const [dx,dy] of D){
    const x=attacker.x+dx*72,y=attacker.y+dy*72;
    if(blocked(r,p,x,y))continue;
    let clear=true;
    for(let pad=12;pad<72;pad+=6){
      const v=tile(r,attacker.x+dx*pad,attacker.y+dy*pad);
      if(v===1||v===2){clear=false;break}
    }
    if(!clear)continue;
    const travel=Math.abs(x-p.x)+Math.abs(y-p.y);
    if(travel<dist){best={x,y,ax:attacker.x,ay:attacker.y};dist=travel}
  }
  return p.probe=best;
}
function botInput(r,p,now){
  const team=p.team,enemy=1-team,settings=p.bot?SUPPORT_AI:PRACTICE_AI;
  const attacker=r.players[enemy],home=bases[team],enemyHQ=bases[enemy];
  const attackerRange=attacker?Math.hypot(attacker.x-home.x,attacker.y-home.y):Infinity;
  const flanking=attacker&&Math.abs(attacker.y-home.y)<=4*T&&Math.abs(attacker.x-home.x)<=12*T;
  const defending=attacker&&!attacker.dead&&(attackerRange<=DEFENSE_RADIUS||flanking);
  const support=p.bot?supportPosition(r.players[team],team):null;
  const relaySite=r.relay&&relaySites[r.relay.order[r.relay.active]];
  const order=relaySite?(p.bot?'flank':'relay'):defending?'defend':support?.order??'attack';
  if(p.order!==order){
    p.order=order;
    p.rethink=now;
  }
  const relayGoal=relaySite&&(p.bot?{
    x:relaySite.x+(team?-2:2)*T,y:relaySite.y+(team?3:-3)*T
  }:relaySite);
  let target=relaySite?relayGoal:defending?attacker:enemyHQ;
  let closest=settings.range;
  if(relaySite||(!defending&&(p.bot||!inAttackZone(team,p.x,p.y)))){
    for(const opponent of [attacker,r.bots[enemy]]){
      if(!opponent||opponent.dead)continue;
      const distance=Math.hypot(opponent.x-p.x,opponent.y-p.y);
      if(distance<closest){closest=distance;target=opponent}
    }
  }
  const dx=target.x-p.x,dy=target.y-p.y,range=Math.hypot(dx,dy);
  const aim=Math.abs(dx)>Math.abs(dy)?(dx>0?1:3):(dy>0?2:0);
  if(target!==relayGoal&&range<=settings.range&&Math.min(Math.abs(dx),Math.abs(dy))<9&&now>=p.cd-settings.reaction&&
      (target!==enemyHQ||(!p.bot&&inAttackZone(team,p.x,p.y)))){
    const [vx,vy]=D[aim];
    let clear=true;
    for(let d=12;d<range-8;d+=4){
      const obstacle=tile(r,p.x+vx*d,p.y+vy*d);
      if(obstacle===2||(obstacle===1&&target!==enemyHQ)){clear=false;break}
    }
    if(clear){
      if(p.aimDir!==aim||p.aimTarget!==target){p.aimDir=aim;p.aimTarget=target;p.aimSince=now}
      p.dir=aim;
      // Time the shot to arrive after spawn or pickup protection expires.
      const arrival=now+Math.max(0,range-17)/15*motion.tickMs;
      return {fire:now>=p.cd&&now-p.aimSince>=settings.reaction&&!(target.shield>arrival)};
    }
  }
  p.aimDir=null;
  p.aimTarget=null;
  let goalX=Math.floor(target.x/T),goalY=Math.floor(target.y/T);
  if(target===enemyHQ){
    goalX=support?.col??goalX+2;
    goalY=support?.row??goalY;
  }
  const probe=quickProbe(r,p,attacker,now);
  if(relaySite){
    goalX=Math.floor((probe?.x??relayGoal.x)/T);
    goalY=Math.floor((probe?.y??relayGoal.y)/T);
  }
  if(!relaySite&&defending&&attackerRange>hqRange){
    // Meet the flanker inside the courtyard instead of chasing it along the edge.
    goalX=Math.max(W/2-5,Math.min(W/2+4,goalX));
    goalY=team?Math.max(H-5,goalY):Math.min(4,goalY);
  }
  const goalCell=goalY*W+goalX;
  if(now>=p.rethink&&(p.routeTarget!==goalCell||!p.route.length)){
    const current=Math.floor(p.y/T)*W+Math.floor(p.x/T);
    p.route=findRoute(r,current,goalX,goalY);
    p.routeTarget=goalCell;
    p.rethink=now+650;
  }
  while(p.route.length){
    const cell=p.route.at(-1),x=(cell%W)*T+16,y=Math.floor(cell/W)*T+16;
    const dx=x-p.x,dy=y-p.y;
    if(Math.abs(dx)<.01&&Math.abs(dy)<.01){p.route.pop();continue}
    const horizontal=Math.abs(dx)>Math.abs(dy);
    const dir=horizontal?(dx>0?1:3):(dy>0?2:0);
    const speed=Math.min(settings.speed,Math.abs(horizontal?dx:dy));
    if(blocked(r,p,p.x+D[dir][0]*speed,p.y+D[dir][1]*speed)){
      p.route.length=0;
      return {};
    }
    return {dir,speed};
  }
  if(probe){
    const dx=probe.x-p.x,dy=probe.y-p.y;
    const horizontal=Math.abs(dx)>Math.abs(dy),offset=horizontal?dx:dy;
    if(Math.abs(offset)>1){
      const dir=horizontal?(dx>0?1:3):(dy>0?2:0);
      const speed=Math.min(settings.speed,Math.abs(offset));
      if(!blocked(r,p,p.x+D[dir][0]*speed,p.y+D[dir][1]*speed))return {dir,speed};
    }
  }
  return {};
}
function supply(r,now){if(now<r.nextItem)return;r.nextItem=now+18000;if(r.items.length)return;let kinds=r.relay?['repair','shield','speed']:['repair','shield','speed','fortify'],kind=kinds[randomInt(kinds.length)];let candidates=[];for(let y=6;y<=10;y++)for(let x=4;x<=15;x++){let v=r.tiles[y*W+x];if(v===0||v===5)candidates.push([x,y])}if(!candidates.length)return;let [x,y]=candidates[randomInt(candidates.length)];r.items=[{x:x*32+16,y:y*32+16,kind,until:now+14000},{x:(W-1-x)*32+16,y:(H-1-y)*32+16,kind,until:now+14000}]}
function collect(r,p,i,now){if(p.bot||p.dead)return;r.items=r.items.filter(v=>{if(Math.hypot(v.x-p.x,v.y-p.y)>19)return true;if(v.kind==='repair')p.hp=2;if(v.kind==='shield')p.shield=Math.max(p.shield,now+4000);if(v.kind==='speed')p.boost=now+7000;if(v.kind==='fortify')r.fort[i]=now+7000;return false})}
function finish(r,w,now){r.winner=w;r.end=now;if(w>=0)r.players[w].score++;r.bullets=[]}
function tick(r,now){if(!r.start||now<r.start||r.winner!==null)return;if(now-r.start>=(r.quick?QUICK_MS:ROUND_MS)){let [a,b]=r.relay?.score??r.bases;finish(r,a===b?-1:a>b?0:1,now);return}r.items=r.items.filter(v=>v.until>now);supply(r,now);r.fx=r.fx.filter(f=>f.until>now);for(let p of [...r.players,...r.bots]){let i=p.bot?p.team:r.players.indexOf(p);if(p.dead){if(now>=p.dead){let offsets=p.bot?[80,112,144,-112]:[-80,-112,-144,-176];let y=bases[i].y;let x=offsets.map(dx=>width/2+dx*(r.relay&&i?-1:1)).find(x=>!blocked(r,p,x,y));if(x!==undefined){spawn(p,i,now,!!r.relay);p.x=x}}continue}let input=p.bot||p.practiceAI?botInput(r,p,now):now-p.lastInput<500?p.input:{};let dir=input.dir;if(Number.isInteger(dir)&&dir>=0&&dir<4){p.dir=dir;let [dx,dy]=D[dir],speed=input.speed??motion.speed(r.tiles,p.x,p.y,p.boost>now);let x=p.x+dx*speed,y=p.y+dy*speed;if(!blocked(r,p,x,y)){p.x=x;p.y=y}}collect(r,p,i,now);if(input.fire&&now>=p.cd){p.cd=now+(p.bot?SUPPORT_AI.cooldown:p.practiceAI?PRACTICE_AI.cooldown:1000);if(p.bot||p.practiceAI){p.aimDir=null;p.aimTarget=null;p.aimSince=0;}let [dx,dy]=D[p.dir];r.bullets.push({x:p.x+dx*17,y:p.y+dy*17,dir:p.dir,owner:i,bot:!!p.bot,siege:inAttackZone(i,p.x,p.y),until:now+(p.bot?650:2500)})}}
let next=[];for(let b of r.bullets){if(now>b.until)continue;let [dx,dy]=D[b.dir],hit=false;for(let step=0;step<3;step++){b.x+=dx*5;b.y+=dy*5;let x=b.x,y=b.y;if(x<0||y<0||x>=width||y>=height){hit=true;break}let idx=Math.floor(y/T)*W+Math.floor(x/T),v=r.tiles[idx];if(v===1||v===2){if(v===1)breakBrick(r,idx,now);impact(r,x,y,now);hit=true;break}let enemy=1-b.owner,base=bases[enemy],p=null;if(Math.abs(x-base.x)<19&&Math.abs(y-base.y)<19){if(!r.relay&&!b.bot&&b.siege&&now>=r.fort[enemy])r.bases[enemy]--;impact(r,x,y,now);hit=true;if(r.bases[enemy]<=0){finish(r,b.owner,now);return}break}const player=r.players[enemy],bot=r.bots[enemy];if(hitUnit(player,x,y))p=player;else if(hitUnit(bot,x,y))p=bot;if(p){hit=true;impact(r,x,y,now);if(now>=p.shield){p.hp--;if(p.hp<=0){p.dead=now+(p.bot?4200:900);if(!p.bot)p.deaths++;if(!b.bot)r.players[b.owner].kills++}}break}}if(!hit)next.push(b)}r.bullets=next;tickRelay(r,now)}
function hitUnit(unit,x,y){return unit&&!unit.dead&&Math.abs(x-unit.x)<14&&Math.abs(y-unit.y)<14}
function state(r,p,terrainKey,now){
  const key=[r.code,r.round,r.terrainRevision].join(':'),you=r.players.indexOf(p);
  return {
    code:r.code,you,map:names[r.map],round:r.round,practice:!!r.practice,mode:selectedMode(r.mode),
    ...(r.relay?{relay:relayStatus(r.relay,!!r.quick)}:{}),
    ...(r.quick?{duration:QUICK_MS,decision:quickDecision(r)}:{}),
    terrainKey:key,...(terrainKey===key?{}:{roads:roadMask(r.map),tiles:r.tiles}),
    bases:r.bases,breaches:r.breaches,bullets:r.bullets,fx:r.fx,start:r.start,now,winner:r.winner,end:r.end,
    items:r.items,fort:r.fort,
    bots:r.bots.map(({name,x,y,dir,hp,shield,dead,team,order})=>({name,x,y,dir,hp,shield,dead,team,bot:true,...(team===you?{order}:{})})),
    players:r.players.map(({name,x,y,dir,hp,shield,dead,boost,ready,score,kills,deaths})=>({name,x,y,dir,hp,shield,dead,boost,ready,score,kills,deaths}))
  };
}
function quickDecision(r){
  const team=r.winner;
  if(team===null)return null;
  if(team<0)return {type:'tie'};
  const contestedAt=r.quick.contestedCapture[team],leadAt=r.quick.lead[team];
  if(contestedAt!==null&&(leadAt===null||contestedAt>=leadAt))return {type:'contested-capture',team,at:contestedAt};
  return leadAt!==null?{type:'lead',team,at:leadAt}:null;
}
function selectedMap(value){
  return Number.isInteger(value)&&value>=0&&value<names.length?value:0;
}
function startRound(r,now){
  r.start=now+(r.quick?r.practice?0:1200:3000);
  r.nextItem=r.start+12000;
  r.players.forEach((p,i)=>spawn(p,i,r.start,!!r.relay));
  r.bots.forEach((p,i)=>spawn(p,i,r.start,!!r.relay));
}
function addPlayer(r,name,token){
  const player={name,token,score:0,ready:false,kills:0,deaths:0};
  spawn(player,r.players.length,0,r.mode==='relay'||r.mode==='quick');
  r.players.push(player);
  return player;
}
function practiceRound(r,mapIndex,now){
  r.deck=[mapIndex];
  reset(r);
  r.players.forEach(player=>player.ready=true);
  startRound(r,now);
}

function createPractice(name,mapIndex,now,mode){
  const room={code:'LOCAL',round:1,practice:true,mode:selectedMode(mode),players:[]};
  const player=addPlayer(room,name,null);
  Object.assign(addPlayer(room,'AI luyện tập',null),{practiceAI:true,team:1});
  practiceRound(room,selectedMap(mapIndex),now);
  let time=now;
  return {
    state(){return state(room,player,undefined,time)},
    step(input){
      time+=motion.tickMs;
      player.input=input;
      player.lastInput=time;
      tick(room,time);
      return state(room,player,undefined,time);
    },
    replay(){
      room.round++;
      practiceRound(room,room.map,time);
      return state(room,player,undefined,time);
    }
  };
}
return {names,map,roadMask,reset,tick,state,selectedMap,selectedMode,startRound,addPlayer,practiceRound,createPractice};
});
