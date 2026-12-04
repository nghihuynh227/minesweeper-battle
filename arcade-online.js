const crypto=require('crypto');
const rooms=new Map(), W=960,H=540;
const allowed=new Set(['pong','snake','meteor']);
const clamp=(n,a,b)=>Math.max(a,Math.min(b,Number.isFinite(+n)?+n:a));
const send=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data))};
function fresh(game){
 if(game==='pong')return {ball:{x:W/2,y:H/2,vx:7,vy:4},paddles:[H/2,H/2],score:[0,0]};
 if(game==='snake')return {grid:{w:40,h:22},snakes:[{body:[{x:8,y:11},{x:7,y:11},{x:6,y:11}],dir:'R',next:'R',alive:true},{body:[{x:31,y:11},{x:32,y:11},{x:33,y:11}],dir:'L',next:'L',alive:true}],food:{x:20,y:8},score:[0,0],tick:0};
 return {players:[{x:W*.32,y:H-70},{x:W*.68,y:H-70}],bullets:[],rocks:[],score:0,lives:5,tick:0,spawn:0};
}
function state(r,p){return {code:r.code,game:r.game,started:r.started,ended:r.ended,winner:r.winner,seat:r.players.indexOf(p),players:r.players.map(q=>({name:q.name})),state:r.state?JSON.parse(JSON.stringify(r.state)):null,now:Date.now()}}
function finish(r,w){if(r.ended)return;r.ended=true;r.winner=w;if(r.timer)clearInterval(r.timer);r.timer=null}
function spawnFood(s){let used=new Set(s.snakes.flatMap(v=>v.body.map(p=>p.x+','+p.y)));let free=[];for(let y=0;y<s.grid.h;y++)for(let x=0;x<s.grid.w;x++)if(!used.has(x+','+y))free.push({x,y});return free.length?free[crypto.randomInt(free.length)]:{x:20,y:11}}
function tick(r){
 const s=r.state;if(!s||r.ended)return;
 if(r.game==='pong'){
  for(let i=0;i<2;i++){let v=r.players[i]?.input||{};s.paddles[i]=clamp(s.paddles[i]+((v.down?1:0)-(v.up?1:0))*9,58,H-58)}
  let b=s.ball;b.x+=b.vx;b.y+=b.vy;if(b.y<10||b.y>H-10)b.vy*=-1;
  let side=b.x<35?0:b.x>W-35?1:-1;
  if(side>=0&&Math.abs(b.y-s.paddles[side])<69&&(side===0?b.vx<0:b.vx>0)){b.vx*=-1.04;b.vy=clamp(b.vy+(b.y-s.paddles[side])*.06,-10,10)}
  else if(b.x<0||b.x>W){let scorer=b.x<0?1:0;s.score[scorer]++;if(s.score[scorer]>=7){finish(r,scorer);return}s.ball={x:W/2,y:H/2,vx:scorer===0?7:-7,vy:(Math.random()-.5)*8}}
 }
 if(r.game==='snake'&&++s.tick%6===0){
  for(let i=0;i<2;i++){let inp=r.players[i]?.input||{},d=inp.dir;if(d&&!(d==='U'&&s.snakes[i].dir==='D')&&!(d==='D'&&s.snakes[i].dir==='U')&&!(d==='L'&&s.snakes[i].dir==='R')&&!(d==='R'&&s.snakes[i].dir==='L'))s.snakes[i].next=d}
  const moved=[];
  for(let i=0;i<2;i++){let snake=s.snakes[i];if(!snake.alive){moved.push(null);continue}snake.dir=snake.next;let h={...snake.body[0]};if(snake.dir==='U')h.y--;if(snake.dir==='D')h.y++;if(snake.dir==='L')h.x--;if(snake.dir==='R')h.x++;moved.push(h)}
  for(let i=0;i<2;i++){let h=moved[i],snake=s.snakes[i];if(!h)continue;let body=s.snakes.flatMap(q=>q.body.slice(0,-1));if(h.x<0||h.x>=s.grid.w||h.y<0||h.y>=s.grid.h||body.some(p=>p.x===h.x&&p.y===h.y)){snake.alive=false;continue}snake.body.unshift(h);if(h.x===s.food.x&&h.y===s.food.y){s.score[i]++;s.food=spawnFood(s)}else snake.body.pop()}
  if(!s.snakes[0].alive||!s.snakes[1].alive){let w=s.snakes[0].alive?0:s.snakes[1].alive?1:s.score[0]===s.score[1]?-1:s.score[0]>s.score[1]?0:1;finish(r,w)}
 }
 if(r.game==='meteor'){
  s.tick++;s.spawn--;
  for(let i=0;i<2;i++){let p=s.players[i],v=r.players[i]?.input||{},dx=(v.right?1:0)-(v.left?1:0),dy=(v.down?1:0)-(v.up?1:0),len=Math.hypot(dx,dy)||1;p.x=clamp(p.x+dx/len*4,25,W-25);p.y=clamp(p.y+dy/len*4,25,H-25);if(v.fire&&s.tick%8===i*4)s.bullets.push({x:p.x,y:p.y-20})}
  if(s.spawn<=0){s.spawn=22+Math.random()*25;s.rocks.push({x:28+Math.random()*(W-56),y:-25,r:14+Math.random()*18,speed:2+Math.random()*2,hp:2})}
  for(const b of s.bullets)b.y-=11;for(const rock of s.rocks)rock.y+=rock.speed;
  for(const rock of s.rocks){if(rock.y>H+25){rock.dead=true;s.lives--}for(const b of s.bullets)if(!b.hit&&Math.hypot(rock.x-b.x,rock.y-b.y)<rock.r+5){b.hit=true;rock.hp--;if(rock.hp<=0){rock.dead=true;s.score+=10}}for(const p of s.players)if(!rock.dead&&!rock.hit&&Math.hypot(rock.x-p.x,rock.y-p.y)<rock.r+15){rock.hit=true;rock.dead=true;s.lives--}}
  s.bullets=s.bullets.filter(b=>!b.hit&&b.y>-15);s.rocks=s.rocks.filter(a=>!a.dead);
  if(s.lives<=0)finish(r,-1)
 }
}
function start(r){if(r.started||r.players.length<2)return;r.started=true;r.state=fresh(r.game);r.timer=setInterval(()=>tick(r),1000/30)}
module.exports=async function(req,res){
 if(req.method!=='POST')return send(res,405,{error:'Use POST'});
 let raw='';for await(const part of req){raw+=part;if(raw.length>8192)return send(res,413,{error:'Request too large'})}
 let b;try{b=JSON.parse(raw||'{}')}catch{return send(res,400,{error:'Invalid JSON'})}
 const fail=m=>send(res,400,{error:m});
 let r,p;
 if(b.action==='create'){
  if(!allowed.has(b.game))return fail('Chọn game hợp lệ.');
  const code=crypto.randomBytes(3).toString('hex').toUpperCase();
  r={code,game:b.game,players:[],state:null,started:false,ended:false,winner:null,timer:null,updated:Date.now()};
  rooms.set(code,r);
  p={token:crypto.randomBytes(16).toString('hex'),name:String(b.name||'Player').trim().slice(0,18)||'Player',input:{}};
  r.players.push(p);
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
 return send(res,200,{ok:true,token:p.token,state:state(r,p)});
};
setInterval(()=>{for(const [code,r] of rooms)if(Date.now()-r.updated>3600000){if(r.timer)clearInterval(r.timer);rooms.delete(code)}},60000).unref();
