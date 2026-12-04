const crypto=require('crypto');
const rooms=new Map(), W=960,H=540;
const allowed=new Set(['pong','snake','meteor']);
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
function fresh(game, arenaId = crypto.randomInt(arenas[game].length)){
 const a=arenas[game][arenaId];
 const map={id:arenaId,name:a.name};
 if(game==='pong')return {map:{...map,half:a.half,race:a.race},ball:{x:W/2,y:H/2,vx:Math.random()<.5?a.speed:-a.speed,vy:a.tilt},paddles:[H/2,H/2],score:[0,0]};
 if(game==='snake'){
  const y=Math.floor(a.h/2), right=a.w-9;
  return {map,grid:{w:a.w,h:a.h},walls:a.blocks,snakes:[{body:[{x:8,y},{x:7,y},{x:6,y}],dir:'R',next:'R',alive:true},{body:[{x:right,y},{x:right+1,y},{x:right+2,y}],dir:'L',next:'L',alive:true}],food:{x:a.w/2,y:y-3},score:[0,0],tick:0};
 }
 return {map,wave:1,players:[{x:W*.32,y:H-70},{x:W*.68,y:H-70}],bullets:[],rocks:[],score:0,lives:5,tick:0,spawn:0};
}
function state(r,p,rev){
 // Serialization is synchronous. Reading the simulation state once avoids cloning and parsing
 // it before every response. A versioned response can omit an unchanged board entirely.
 const result={code:r.code,game:r.game,started:r.started,ended:r.ended,winner:r.winner,seat:r.players.indexOf(p),players:r.players.map(q=>({name:q.name})),rev:r.rev,now:Date.now()};
 if(rev!==r.rev)result.state=r.state;
 return result;
}
function finish(r,w){if(r.ended)return;r.ended=true;r.winner=w;if(r.timer)clearInterval(r.timer);r.timer=null}
const cell=(p,w)=>p.y*w+p.x;
const dist2=(a,b)=>(a.x-b.x)**2+(a.y-b.y)**2;
function spawnFood(s){
 const w=s.grid.w;
 const used=new Set(s.walls.map(p=>cell(p,w)));
 for(const snake of s.snakes)for(const p of snake.body)used.add(cell(p,w));
 const size=w*s.grid.h, available=size-used.size;
 if(available===0)return null;
 let rank=crypto.randomInt(available);
 for(let i=0;i<size;i++)if(!used.has(i)&&rank--===0)return {x:i%w,y:Math.floor(i/w)};
 return null;
}
function tick(r){
 const s=r.state;if(!s||r.ended)return;
 const arena=arenas[r.game][s.map.id];
 if(r.game==='pong'){
  r.rev++;
  const half=arena.half,[top,bottom]=arena.race;
  for(let i=0;i<2;i++){const v=r.players[i]?.input||{};s.paddles[i]=clamp(s.paddles[i]+((v.down?1:0)-(v.up?1:0))*9,top+half+3,bottom-half-3)}
  const b=s.ball, previousX=b.x;b.x+=b.vx;b.y+=b.vy;
  if(b.y<top+11||b.y>bottom-11){b.y=clamp(b.y,top+11,bottom-11);b.vy*=-1}
  const side=previousX>=50&&b.x<=50?0:previousX<=W-50&&b.x>=W-50?1:-1;
  if(side>=0&&Math.abs(b.y-s.paddles[side])<half+11){
   b.x=side===0?50:W-50;
   b.vx=(side===0?1:-1)*Math.min(16,Math.abs(b.vx)*1.05);
   b.vy=clamp(b.vy+(b.y-s.paddles[side])*.075,-11,11);
  }else if(b.x<0||b.x>W){
   const scorer=b.x<0?1:0;
   if(++s.score[scorer]>=7){finish(r,scorer);return}
   s.ball={x:W/2,y:H/2,vx:scorer===0?arena.speed:-arena.speed,vy:(Math.random()<.5?-1:1)*arena.tilt};
  }
 }
 if(r.game==='snake'){
  if(++s.tick%6!==0)return;
  r.rev++;
  const opposite={U:"D",D:"U",L:"R",R:"L"};
  const change={U:[0,-1],D:[0,1],L:[-1,0],R:[1,0]},w=s.grid.w;
  const heads=s.snakes.map((snake,i)=>{
   const d=r.players[i]?.input.dir;
   if(d&&d!==opposite[snake.dir])snake.next=d;
   snake.dir=snake.next;
   const [dx,dy]=change[snake.dir];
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
   snake.body.unshift(heads[i]);if(!eats[i])snake.body.pop();else s.score[i]++;
  }
  if(eats.some((hit,i)=>hit&&!dead[i]))s.food=spawnFood(s);
  if(dead[0]||dead[1]||!s.food){
   const winner=dead[0]!==dead[1]?(dead[0]?1:0):s.score[0]===s.score[1]?-1:s.score[0]>s.score[1]?0:1;
   finish(r,winner);
  }
 }
 if(r.game==='meteor'){
  r.rev++;s.tick++;s.spawn--;s.wave=1+Math.floor(s.tick/540);
  for(let i=0;i<2;i++){
   const p=s.players[i],v=r.players[i]?.input||{},dx=(v.right?1:0)-(v.left?1:0),dy=(v.down?1:0)-(v.up?1:0),len=dx&&dy?Math.SQRT2:1;
   p.x=clamp(p.x+dx/len*4,25,W-25);p.y=clamp(p.y+dy/len*4,25,H-25);
   if(v.fire&&s.tick%8===i*4)s.bullets.push({x:p.x,y:p.y-20});
  }
  if(s.spawn<=0){
   s.spawn=Math.max(17,arena.interval-(s.wave-1)*4)+Math.random()*10;
   const heavy=(s.map.id===2||s.wave>=3)&&s.tick%3===0;
   s.rocks.push({x:36+Math.random()*(W-72),y:-40,r:(heavy?23:13)+Math.random()*12,speed:2+Math.random()*1.6+Math.min(2,(s.wave-1)*.28),dx:(Math.random()<.5?-1:1)*arena.drift,hp:heavy?arena.hp+1:2,heavy});
  }
  for(const b of s.bullets)b.y-=11;
  for(const rock of s.rocks){
   rock.y+=rock.speed;rock.x+=rock.dx;
   if(rock.x<rock.r||rock.x>W-rock.r){rock.x=clamp(rock.x,rock.r,W-rock.r);rock.dx*=-1}
   if(rock.y>H+rock.r){rock.dead=true;s.lives--;continue}
   for(const b of s.bullets)if(!b.hit&&dist2(rock,b)<(rock.r+5)**2){
    b.hit=true;
    if(--rock.hp<=0){rock.dead=true;s.score+=rock.heavy?20:10;break}
   }
   if(!rock.dead&&s.players.some(p=>dist2(rock,p)<(rock.r+15)**2)){rock.dead=true;s.lives--}
  }
  s.bullets=s.bullets.filter(b=>!b.hit&&b.y>-15);s.rocks=s.rocks.filter(a=>!a.dead);
  if(s.lives<=0){s.lives=0;finish(r,-1)}
 }
}
function start(r){if(r.started||r.players.length<2)return;r.started=true;r.state=fresh(r.game);r.rev++;r.timer=setInterval(()=>tick(r),1000/30)}
module.exports=async function(req,res){
 if(req.method!=='POST')return send(res,405,{error:'Use POST'});
 let raw='';for await(const part of req){raw+=part;if(raw.length>8192)return send(res,413,{error:'Request too large'})}
 let b;try{b=JSON.parse(raw||'{}')}catch{return send(res,400,{error:'Invalid JSON'})}
 const fail=m=>send(res,400,{error:m});
 let r,p;
 if(b.action==='create'){
  if(!allowed.has(b.game))return fail('Chọn game hợp lệ.');
  let code;
  do{code=crypto.randomBytes(3).toString('hex').toUpperCase()}while(rooms.has(code));
  r={code,game:b.game,players:[],state:null,started:false,ended:false,winner:null,timer:null,rev:0,updated:Date.now()};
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
  if(b.input&&typeof b.input==='object')p.input={up:!!b.input.up,down:!!b.input.down,left:!!b.input.left,right:!!b.input.right,fire:!!b.input.fire,dir:['U','D','L','R'].includes(b.input.dir)?b.input.dir:null};
 } else if(b.action==='leave'){
  if(r.timer)clearInterval(r.timer);rooms.delete(r.code);
  return send(res,200,{ok:true});
 } else if(!['create','join'].includes(b.action))return fail('Action không hợp lệ.');
 return send(res,200,{ok:true,token:p.token,state:state(r,p,b.action==='sync'?b.rev:undefined)});
};
setInterval(()=>{for(const [code,r] of rooms)if(Date.now()-r.updated>3600000){if(r.timer)clearInterval(r.timer);rooms.delete(code)}},60000).unref();
