const crypto=require('crypto');
const rooms=new Map(), W=960,H=540;
const INPUT_TIMEOUT_MS=1000;
const modes={pong:'ricochet',snake:'territory',meteor:'expedition'};
const allowed=new Set(Object.keys(modes));
const clamp=(n,a,b)=>Math.max(a,Math.min(b,Number.isFinite(+n)?+n:a));
const send=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data))};
const arenas = {
 pong: [
  {name:"Neon Terminal", half:56, speed:7, tilt:4, race:[0,540]},
  {name:"Skyline Circuit", half:48, speed:8, tilt:5, race:[26,514]},
  {name:"Copper Dome", half:62, speed:6.5, tilt:5.5, race:[52,488]}
 ],
 snake: [
  {name:"Metro Grid", w:40, h:22, blocks:[]},
  {name:"Crossroads", w:44, h:24, blocks:crossroads()},
  {name:"Cargo Maze", w:48, h:26, blocks:cargoMaze()}
 ],
 meteor: [
  {name:"Dawn Belt", interval:38, drift:0, hp:2},
  {name:"Violet Drift", interval:43, drift:1.35, hp:2},
  {name:"Ember Corridor", interval:42, drift:.6, hp:3}
 ]
};
function crossroads(){
 const blocks=[];
 for(const x of [16,27])for(const y of [5,6,7,8,9,14,15,16,17,18])blocks.push({x,y});
 return blocks;
}
function cargoMaze(){
 const blocks=[];
 for(const y of [6,19])for(const x of [8,9,10,11,12,17,18,19,28,29,30,35,36,37,38,39])blocks.push({x,y});
 return blocks;
}
function fresh(game, arenaId = crypto.randomInt(arenas[game].length), mode='classic'){
 const a=arenas[game][arenaId];
 const map={id:arenaId,name:a.name};
 if(game==='pong'){
  const aim=Math.random()<.5?0:1;
  const s={map:{...map,half:a.half,race:a.race},ball:pongBall(a,aim),serve:42,aim,rally:0,bestRally:0,paddles:[H/2,H/2],score:[0,0]};
  if(mode==='ricochet') s.gate=newGate(a,0);
  return s;
 }
 if(game==='snake'){
  const y=Math.floor(a.h/2), right=a.w-9;
  const s={map,grid:{w:a.w,h:a.h},walls:a.blocks,snakes:[{body:[{x:8,y},{x:7,y},{x:6,y}],dir:'R',alive:true},{body:[{x:right,y},{x:right+1,y},{x:right+2,y}],dir:'L',alive:true}],food:{x:a.w/2,y:y-3},bonus:null,goal:12,turnKey:crypto.randomBytes(4).toString("hex"),score:[0,0],tick:0};
  if(mode==='territory'){
   s.goal=25;
   s.territory={until:2700,pads:[-4,0,4].map(offset=>({x:a.w/2-1,y:y+offset,owner:-1,lock:0,nextScore:0}))};
  }
  return s;
 }
 return freshMeteor(map,mode);
}
function freshMeteor(map,mode){
 const mission=mode==="expedition"?{beacon:{status:"seeking",scanner:null,charge:0,lockedAt:0,winnerAt:0,blockedAt:0,target:null,pads:[{x:307,y:375,r:50},{x:653,y:375,r:50}]},phase:"approach",phaseAt:0,seconds:100,hold:0,pad:null,pads:[],loot:false,boss:null,shots:[]}:null;
 return {map,mission,wave:1,players:[{x:W*.32,y:H-70},{x:W*.68,y:H-70}],bullets:[],rocks:[],pickups:[],kills:0,formation:false,linkFlash:0,shield:0,repairFlash:0,score:0,lives:5,tick:0,spawn:0};
}
function newGate(arena,index){
 const [top,bottom]=arena.race;
 return {index,y:top+(bottom-top)*[.23,.77,.38,.62][index%4],half:35,last:null,hit:false,striker:null,banks:0};
}
function pongBall(arena,aim){return {x:W/2,y:H/2,vx:aim===0?-arena.speed:arena.speed,vy:(Math.random()<.5?-1:1)*arena.tilt}}
function state(r,p,rev){
 // Serialization is synchronous. Reading the simulation state once avoids cloning and parsing
 // it before every response. A versioned response can omit an unchanged board entirely.
 const result={code:r.code,game:r.game,mode:r.mode,started:r.started,ended:r.ended,winner:r.winner,seat:r.players.indexOf(p),players:r.players.map(q=>({name:q.name,rematch:!!q.rematch})),round:r.round,rev:r.rev,now:Date.now()};
 if(rev!==r.rev)result.state=r.state;
 return result;
}
function finish(r,w){if(r.ended)return;r.ended=true;r.winner=w;if(r.timer)clearInterval(r.timer);r.timer=null}
const cell=(p,w)=>p.y*w+p.x;
const dist2=(a,b)=>(a.x-b.x)**2+(a.y-b.y)**2;
const snakeOpposite={U:"D",D:"U",L:"R",R:"L"};
const snakeChange={U:[0,-1],D:[0,1],L:[-1,0],R:[1,0]};
const snakeTurnBuffers=new WeakMap();
function snakeBuffers(s){
 let buffers=snakeTurnBuffers.get(s);
 if(!buffers){buffers=s.snakes.map(()=>({seq:0,queue:[]}));snakeTurnBuffers.set(s,buffers)}
 return buffers;
}
function acceptSnakeTurns(r,p,input){
 const s=r.state;
 if(!s||r.ended||input.turnKey!==s.turnKey||!Array.isArray(input.turns))return;
 const seat=r.players.indexOf(p), buffer=snakeBuffers(s)[seat];
 for(const item of input.turns.slice(-4)){
  if(!Array.isArray(item)||!Number.isSafeInteger(item[0])||item[0]<=buffer.seq)continue;
  const [seq,dir]=item;buffer.seq=seq;
  const previous=buffer.queue.at(-1)??s.snakes[seat].dir;
  if(typeof dir==="string"&&Object.hasOwn(snakeChange,dir)&&dir!==previous&&dir!==snakeOpposite[previous]&&buffer.queue.length<2)
   buffer.queue.push(dir);
 }
}
function placeSnakeBonus(s){
 const w=s.grid.w, occupied=new Set(s.walls.map(p=>cell(p,w)));
 if(s.food)occupied.add(cell(s.food,w));
 for(const snake of s.snakes)for(const p of snake.body)occupied.add(cell(p,w));
 const middle=Math.floor(w/2), row=Math.floor(s.grid.h/2);
 // Both center columns form one pickup. Alternate lanes so both sides get the same route.
 const lanes=[0,-5,5,-2,2];
 const offset=(Math.floor(s.tick/180)-1)%lanes.length;
 for(let i=0;i<lanes.length;i++){
  const y=row+lanes[(i+offset)%lanes.length];
  const pair=[{x:middle-1,y},{x:middle,y}];
  if(pair.every(p=>!occupied.has(cell(p,w))))return {cells:pair,until:s.tick+108};
 }
 return null;
}
function spawnFood(s){
 const w=s.grid.w;
 const used=new Set(s.walls.map(p=>cell(p,w)));
 for(const snake of s.snakes)for(const p of snake.body)used.add(cell(p,w));
 for(const pad of s.territory?.pads??[]){used.add(cell(pad,w));used.add(cell({x:pad.x+1,y:pad.y},w));}
 for(const p of s.bonus?.cells??[])used.add(cell(p,w));
 const size=w*s.grid.h, available=size-used.size;
 if(available===0)return null;
 let rank=crypto.randomInt(available);
 for(let i=0;i<size;i++)if(!used.has(i)&&rank--===0)return {x:i%w,y:Math.floor(i/w)};
 return null;
}
function tick(r){
 const s=r.state;if(!s||r.ended)return;
 const now=Date.now();
 for(const player of r.players){
  if(player.inputUntil && player.inputUntil<=now){
   player.input={};
   player.inputUntil=0;
  }
 }
 const arena=arenas[r.game][s.map.id];
 if(r.game==='pong'){
  r.rev++;
  const half=arena.half,[top,bottom]=arena.race;
  let leftMotion=0,rightMotion=0;
  for(let i=0;i<2;i++){
   const v=r.players[i]?.input||{},old=s.paddles[i];
   s.paddles[i]=clamp(old+((v.down?1:0)-(v.up?1:0))*9,top+half+3,bottom-half-3);
   if(i===0)leftMotion=s.paddles[i]-old;else rightMotion=s.paddles[i]-old;
  }
  if(s.serve>0){s.serve--;return}
  const b=s.ball,previousX=b.x,previousY=b.y;b.x+=b.vx;b.y+=b.vy;
  if(b.y<top+11||b.y>bottom-11){b.y=clamp(b.y,top+11,bottom-11);b.vy*=-1;if(s.gate)s.gate.banks++}
  const gate=s.gate;
  if(gate&&!gate.hit&&gate.striker!==null&&gate.banks>0&&((previousX<W/2&&b.x>=W/2)||(previousX>W/2&&b.x<=W/2))){
   const y=previousY+(b.y-previousY)*(W/2-previousX)/b.vx;
   if(Math.abs(y-gate.y)<=gate.half){
    gate.hit=true;gate.last=gate.striker;s.score[gate.last]+=2;
    if(s.score[gate.last]>=7){finish(r,gate.last);return}
   }
  }
  const side=previousX>=50&&b.x<=50&&b.vx<0?0:previousX<=W-50&&b.x>=W-50&&b.vx>0?1:-1;
  const plane=side===0?50:W-50;
  const contact=side<0?b.y:previousY+(b.y-previousY)*(plane-previousX)/b.vx;
  if(side>=0&&Math.abs(contact-s.paddles[side])<half+11){
   b.x=plane;b.y=contact;
   b.vx=(side===0?1:-1)*Math.min(16,Math.abs(b.vx)*1.055+.12);
   b.vy=clamp((contact-s.paddles[side])/half*8+(side===0?leftMotion:rightMotion)*.34,-10,10);
   s.bestRally=Math.max(++s.rally,s.bestRally);
   if(gate){gate.striker=side;gate.banks=0}
  }else if(b.x<0||b.x>W){
   const scorer=b.x<0?1:0;
   if(++s.score[scorer]>=7){finish(r,scorer);return}
   s.aim=1-s.aim;s.ball=pongBall(arena,s.aim);s.rally=0;s.serve=30;
   if(gate)s.gate=newGate(arena,gate.index+1);
  }
 }
 if(r.game==='snake'){
  if(++s.tick%6!==0)return;
  r.rev++;
  const w=s.grid.w,buffers=snakeBuffers(s);
  if(s.bonus&&s.tick>=s.bonus.until)s.bonus=null;
  if(!s.territory&&s.tick%180===0)s.bonus=placeSnakeBonus(s);
  const heads=s.snakes.map((snake,i)=>{
   const d=buffers[i].queue.shift()??r.players[i]?.input.dir;
   if(d&&d!==snakeOpposite[snake.dir])snake.dir=d;
   const [dx,dy]=snakeChange[snake.dir];
   return {x:snake.body[0].x+dx,y:snake.body[0].y+dy};
  });
  const eats=heads.map(h=>!!s.food&&h.x===s.food.x&&h.y===s.food.y);
  const occupied=new Set(s.walls.map(p=>cell(p,w)));
  for(const [i,snake] of s.snakes.entries()){
   const limit=snake.body.length-(eats[i]?0:1);
   for(let j=0;j<limit;j++)occupied.add(cell(snake.body[j],w));
  }
  const tied=heads[0].x===heads[1].x&&heads[0].y===heads[1].y;
  const dead=heads.map(h=>tied||h.x<0||h.x>=w||h.y<0||h.y>=s.grid.h||occupied.has(cell(h,w)));
  for(const [i,snake] of s.snakes.entries()){
   snake.alive=!dead[i];if(dead[i])continue;
   snake.body.unshift(heads[i]);if(!eats[i])snake.body.pop();else if(!s.territory)s.score[i]++;
  }
  let claimed=false;
  for(const [i,head] of heads.entries()){
   if(!dead[i]&&s.bonus?.cells.some(p=>p.x===head.x&&p.y===head.y)){s.score[i]+=3;claimed=true}
  }
  if(claimed)s.bonus=null;
  if(eats.some((hit,i)=>hit&&!dead[i]))s.food=spawnFood(s);
  if(s.territory&&!dead.some(Boolean)){
   for(const pad of s.territory.pads){
    const on=heads.map(h=>h.y===pad.y&&(h.x===pad.x||h.x===pad.x+1));
    if(on[0]!==on[1]&&s.tick>=pad.lock&&pad.owner!==(on[0]?0:1)){
     pad.owner=on[0]?0:1;pad.lock=s.tick+30;pad.nextScore=s.tick+60;
    }
    if(pad.owner>=0&&s.tick>=pad.nextScore){s.score[pad.owner]++;pad.nextScore=s.tick+60}
   }
  }
  if(dead[0]||dead[1]||(!s.territory&&!s.food)||(s.territory&&s.tick>=s.territory.until)||s.score.some(score=>score>=s.goal)){
   const winner=dead[0]!==dead[1]?(dead[0]?1:0):s.score[0]===s.score[1]?-1:s.score[0]>s.score[1]?0:1;
   finish(r,winner);
  }
 }
 if(r.game==='meteor'){
  r.rev++;s.tick++;s.spawn--;s.wave=1+Math.floor(s.tick/540);
  if(s.linkFlash>0)s.linkFlash--;
  if(s.shield>0)s.shield--;
  if(s.repairFlash>0)s.repairFlash--;
  for(let i=0;i<2;i++){
   const p=s.players[i],v=r.players[i]?.input||{},dx=(v.right?1:0)-(v.left?1:0),dy=(v.down?1:0)-(v.up?1:0),len=dx&&dy?Math.SQRT2:1;
   p.x=clamp(p.x+dx/len*4,25,W-25);p.y=clamp(p.y+dy/len*4,25,H-25);
   if(v.fire&&s.tick%8===i*4)s.bullets.push({x:p.x,y:p.y-20,...(s.mission?.phase==='approach'?{owner:i,fired:s.tick}:{})});
  }
  const [lead,wing]=s.players;
  s.formation=dist2(lead,wing)<=144**2;
  if(s.formation&&r.players.every(p=>p.input.fire)&&s.tick%18===0){
   s.bullets.push({x:(lead.x+wing.x)/2,y:Math.min(lead.y,wing.y)-22,plasma:true});
   s.linkFlash=12;
  }
  if(s.spawn<=0){
   const phase=s.mission?.phase;
   s.spawn=phase==="approach"?60:phase==="warden"?51:phase==="extract"?34:Math.max(17,arena.interval-(s.wave-1)*4)+Math.random()*10;
   const heavy=(s.map.id===2||s.wave>=3)&&s.tick%3===0;
   const x=phase==="extract"&&Math.random()<.55?625+Math.random()*122:36+Math.random()*(W-72);
   s.rocks.push({x,y:-40,r:(heavy?23:13)+Math.random()*12,speed:2+Math.random()*1.6+Math.min(2,(s.wave-1)*.28),dx:(Math.random()<.5?-1:1)*arena.drift,hp:heavy?arena.hp+1:2,heavy});
  }
  for(const b of s.bullets)b.y-=b.plasma?15:11;
  for(const rock of s.rocks){
   rock.y+=rock.speed;rock.x+=rock.dx;
   if(rock.x<rock.r||rock.x>W-rock.r){rock.x=clamp(rock.x,rock.r,W-rock.r);rock.dx*=-1}
   if(rock.y>H+rock.r){rock.dead=true;if(!s.mission)s.lives--;continue}
   for(const b of s.bullets)if(!b.hit&&dist2(rock,b)<(rock.r+(b.plasma?10:5))**2){
    b.hit=true;
    rock.hp-=b.plasma?2:1;
    if(rock.hp<=0){
     rock.dead=true;
     s.score+=rock.heavy?20:10;
     if(++s.kills%4===0&&s.pickups.length<3){
      s.pickups.push({x:clamp(rock.x,30,W-30),y:Math.max(24,rock.y)});
     }
     break;
    }
   }
   if(!rock.dead&&s.players.some(p=>dist2(rock,p)<(rock.r+15)**2)){
    rock.dead=true;
    meteorDamage(s);
   }
  }
  s.bullets=s.bullets.filter(b=>!b.hit&&b.y>-15);s.rocks=s.rocks.filter(a=>!a.dead);
  if(s.mission&&s.lives<=0){s.lives=0;s.mission.phase="lost";finish(r,-1);return}
  // Either ship can recover the floating repair kit for the shared hull.
  s.pickups=s.pickups.filter(pickup=>{
   pickup.y+=2.1;
   if(pickup.y>H+16)return false;
   if(s.players.some(p=>dist2(p,pickup)<29**2)){
    if(s.lives<5)s.lives++;
    else s.score+=15;
    s.repairFlash=45;
    return false;
   }
   return true;
  });
  s.lives=Math.max(0,s.lives);
  if(s.mission){
   updateExpedition(r,s);
   if(s.bullets.some(b=>b.hit))s.bullets=s.bullets.filter(b=>!b.hit);
  }else if(!s.lives)finish(r,-1);
 }
}
// The expedition is optional. All timings use authoritative 30Hz game ticks.
function meteorDamage(s){
 if(s.shield)return;
 s.lives--;s.shield=36;
}
const BEACON_HOLD=36;
function updateBeacon(r,s){
 const b=s.mission.beacon;
 if(b.status==="won"||b.status==="missed")return;
 // A pilot can use either of the mirrored pads; leaving it closes the
 // lock immediately so the other pilot can take the scanner.
 if(b.scanner!==null&&(r.players[b.scanner]?.input?.fire||dist2(s.players[b.scanner],b.pads[b.pad])>b.pads[b.pad].r**2)){
  b.scanner=null;b.charge=0;b.target=null;b.status="seeking";
 }
 if(b.scanner===null){
  let best=null;
  for(let offset=0;offset<2;offset++){
   const i=(offset+s.map.id)%2;
   if(r.players[i]?.input?.fire)continue;
   for(const [j,pad] of b.pads.entries()){
    const d=dist2(s.players[i],pad);
    if(d<=pad.r**2&&(!best||d<best.distance))best={i,j,distance:d};
   }
  }
  if(!best)return;
  b.scanner=best.i;b.pad=best.j;b.charge=0;
  b.target={x:b.pads[1-b.pad].x,y:205,r:30};
 }
 if(b.charge<BEACON_HOLD){
  b.charge++;
  b.status=b.charge===BEACON_HOLD?"open":"charging";
  if(b.status==="open")b.lockedAt=s.tick;
 }
 // The scanner cannot also be the shooter. Old bolts and shared plasma
 // visibly deflect; the partner must fire a fresh individual shot.
 for(const bolt of s.bullets){
  if(bolt.hit||dist2(bolt,b.target)>b.target.r**2)continue;
  bolt.hit=true;
  if(b.status==="open"&&bolt.owner===1-b.scanner&&bolt.fired>b.lockedAt){
   b.status="won";b.winnerAt=s.tick;s.score+=35;return;
  }
  b.blockedAt=s.tick;
 }
}
function updateExpedition(r,s){
 const m=s.mission;
 if(!m)return;
 m.seconds=Math.ceil(Math.max(0,3000-s.tick)/30);
 // A destroyed hull loses even on the tick when the team would board.
 if(s.lives<=0||!m.seconds){s.lives=Math.max(0,s.lives);m.phase="lost";finish(r,-1);return}
 let elapsed=s.tick-m.phaseAt;
 if(m.phase==="approach"){
  updateBeacon(r,s);
  const used=m.beacon.status==="won";
  if((used&&elapsed>=225&&s.tick-m.beacon.winnerAt>=54)||elapsed>=360){
   if(!used)m.beacon.status="missed";
   m.phase="warden";m.phaseAt=s.tick;
   m.boss={x:W/2,y:107,hp:used?12:16,maxHp:16,open:false,warning:false};
  }
  return;
 }
 if(m.phase==="warden"){
  const b=m.boss;
  const cycle=elapsed%150;
  b.x=W/2+Math.sin(elapsed/50)*210;
  b.open=cycle>=41&&cycle<133;
  b.warning=cycle>=18&&cycle<42;
  if(cycle===42){
   const center=(s.players[0].x+s.players[1].x)/2;
   const aim=clamp((center-b.x)/82,-4,4);
   for(const spread of [-2.5,0,2.5])m.shots.push({x:b.x,y:b.y+25,vx:aim+spread});
  }
  for(const shot of m.shots){
   shot.x+=shot.vx;shot.y+=5;
   if(s.players.some(p=>dist2(p,shot)<20**2)){shot.hit=true;meteorDamage(s)}
  }
  m.shots=m.shots.filter(shot=>!shot.hit&&shot.y<H+10&&shot.x>-10&&shot.x<W+10);
  if(b.open){
   const weak={x:b.x,y:b.y+19};
   for(const bolt of s.bullets)if(!bolt.hit&&dist2(weak,bolt)<28**2){
    bolt.hit=true;b.hp=Math.max(0,b.hp-(bolt.plasma?2:1));
    if(!b.hp)break;
   }
   if(!b.hp){
    m.phase="extract";m.phaseAt=s.tick;
    m.boss=null;m.shots=[];
    m.pads=[
     {x:275,y:414,r:68,id:"safe",required:75},
     {x:685,y:283,r:68,id:"salvage",required:135}
    ];
    s.score+=100;
   }
  }
  if(s.lives<=0){s.lives=0;m.phase="lost";finish(r,-1)}
  return;
 }
 if(m.phase==="extract"){
  // Rupture both holds if either pilot leaves. The salvage gate is nearer
  // incoming meteors and must be held almost twice as long.
  const active=m.pads.find(pad=>s.players.every(p=>dist2(p,pad)<=pad.r**2));
  if(!active){m.pad=null;m.hold=0;return}
  if(m.pad!==active.id){m.pad=active.id;m.hold=0}
  if(++m.hold>=active.required){
   m.loot=active.id==="salvage";
   s.score+=m.loot?200:75;
   m.phase="won";finish(r,-1);
  }
 }
}
function start(r,rematch=false){
 if((r.started&&!rematch)||r.players.length<2)return;
 const next=rematch?(r.state.map.id+1)%arenas[r.game].length:undefined;
 if(r.timer)clearInterval(r.timer);
 r.round++;r.started=true;r.ended=false;r.winner=null;r.state=fresh(r.game,next,r.mode);r.state.mode=r.mode;
 for(const p of r.players){p.input={};p.inputUntil=0;p.rematch=false}
 r.rev++;r.timer=setInterval(()=>tick(r),1000/30);
}
module.exports=async function(req,res){
 if(req.method!=='POST')return send(res,405,{error:'Use POST'});
 let raw='';for await(const part of req){raw+=part;if(raw.length>8192)return send(res,413,{error:'Request too large'})}
 let b;try{b=JSON.parse(raw||'{}')}catch{return send(res,400,{error:'Invalid JSON'})}
 const fail=m=>send(res,400,{error:m});
 let r,p;
 if(b.action==='create'){
  if(!allowed.has(b.game))return fail('Chọn game hợp lệ.');
  const mode=b.mode??'classic';
  if(mode!=='classic'&&mode!==modes[b.game])return fail('Chế độ không phù hợp với trò chơi.');
  let code;
  do{code=crypto.randomBytes(3).toString('hex').toUpperCase()}while(rooms.has(code));
  r={code,game:b.game,mode,players:[],state:null,started:false,ended:false,winner:null,timer:null,rev:0,round:0,updated:Date.now()};
  rooms.set(code,r);
  p={token:crypto.randomBytes(16).toString('hex'),name:String(b.name||'Player').trim().slice(0,18)||'Player',input:{}};
  r.players.push(p);r.rev++;
 } else if(b.action==='join'){
  r=rooms.get(String(b.code||'').toUpperCase());if(!r)return fail('Không tìm thấy phòng.');
  if(r.started||r.players.length>=2)return fail('Phòng đã bắt đầu hoặc đã đủ người.');
  p={token:crypto.randomBytes(16).toString('hex'),name:String(b.name||'Player').trim().slice(0,18)||'Player',input:{}};
  r.players.push(p);start(r);
 } else {
  r=rooms.get(String(b.code||'').toUpperCase());p=r?.players.find(q=>q.token===b.token);
  if(!r||!p)return fail('Phòng không còn hoạt động.');
 }
 r.updated=Date.now();
 if(b.action==='sync'){
  if((b.round===undefined||b.round===r.round)&&b.input&&typeof b.input==='object'){
   if(r.game==='snake')acceptSnakeTurns(r,p,b.input);
   p.input={up:!!b.input.up,down:!!b.input.down,left:!!b.input.left,right:!!b.input.right,fire:!!b.input.fire,dir:!(r.game==='snake'&&Array.isArray(b.input.turns))&&['U','D','L','R'].includes(b.input.dir)?b.input.dir:null};
   p.inputUntil=r.updated+INPUT_TIMEOUT_MS;
  }
 } else if(b.action==='rematch'){
  if(r.ended&&r.players.length===2&&b.round===r.round){
   if(!p.rematch){p.rematch=true;r.rev++}
   if(r.players.every(q=>q.rematch))start(r,true);
  }
 } else if(b.action==='leave'){
  if(r.timer)clearInterval(r.timer);rooms.delete(r.code);
  return send(res,200,{ok:true});
 } else if(!['create','join'].includes(b.action))return fail('Action không hợp lệ.');
 return send(res,200,{ok:true,token:p.token,state:state(r,p,b.action==='sync'?b.rev:undefined)});
};
setInterval(()=>{for(const [code,r] of rooms)if(Date.now()-r.updated>3600000){if(r.timer)clearInterval(r.timer);rooms.delete(code)}},60000).unref();
