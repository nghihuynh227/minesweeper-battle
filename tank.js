const crypto=require('crypto');
const motion=require('./tank-motion');
const rooms=new Map(),W=26,H=20,T=32,D=motion.directions;
const names=["Forest Valley","Lost Temple","Desert Canyon","River Kingdom","Frozen Fortress"];
const bases=[{x:416,y:48},{x:416,y:592}];
const ROUND_MS=240000;
const SUPPORT_AI={speed:1.35,range:150,reaction:1050,cooldown:4800};
const PRACTICE_AI={speed:2.75,range:195,reaction:750,cooldown:1900};
// Authored landscape plans: [tile,x1,y1,x2,y2] on the north half.
// 0 ground, 1 destructible, 2 permanent, 3 water, 4 forest, 5 ice.
const plans=[
{land:[[4,0,1,5,8],[4,19,1,25,7],[4,6,3,8,5],[4,17,5,20,8],[4,11,6,14,8],[2,1,3,3,5],[2,6,5,7,7],[2,17,3,19,5],[2,22,7,24,9],[3,0,8,2,9],[1,5,8,6,8],[1,19,7,20,7]],roads:[[[7,1],[5,3],[5,6],[4,9]],[[10,1],[7,2],[8,4],[12,6],[12,9]],[[18,1],[21,3],[21,6],[21,9]]]},
{land:[[2,1,2,4,4],[2,21,2,24,4],[2,4,6,7,8],[2,18,6,21,8],[2,10,7,11,8],[2,14,7,15,8],[1,8,5,11,5],[1,14,5,17,5],[4,0,5,3,8],[4,22,5,25,8],[4,8,9,9,9],[4,16,9,17,9]],roads:[[[7,1],[6,3],[3,5],[3,9]],[[10,1],[8,3],[8,6],[12,6],[12,9]],[[18,1],[19,3],[22,5],[22,9]]]},
{land:[[2,0,2,4,6],[2,5,4,7,7],[2,20,1,25,4],[2,18,4,22,6],[2,10,7,12,8],[2,14,6,16,7],[2,1,8,3,9],[2,23,7,25,9],[1,8,6,9,6],[1,17,8,18,8]],roads:[[[7,1],[6,2],[8,5],[5,7],[5,9]],[[10,1],[8,3],[12,5],[13,9]],[[18,1],[18,3],[23,5],[20,8],[20,9]]]},
{land:[[3,0,4,25,8],[3,0,3,5,3],[3,20,3,25,3],[3,8,9,17,9],[4,0,1,4,2],[4,21,1,25,2],[4,0,9,4,9],[4,21,9,25,9],[2,7,6,9,7],[2,16,6,18,7],[1,7,2,8,2],[1,17,2,18,2]],roads:[[[7,1],[5,3],[5,6],[5,9]],[[10,1],[8,3],[12,4],[12,9]],[[18,1],[20,3],[20,6],[20,9]]]},
{land:[[5,0,3,9,8],[5,16,3,25,8],[5,9,7,16,9],[2,0,4,2,6],[2,7,5,9,6],[2,16,5,18,6],[2,23,4,25,6],[4,0,1,4,2],[4,21,1,25,2],[4,2,8,4,9],[4,21,8,23,9],[1,10,6,11,6],[1,14,6,15,6]],roads:[[[7,1],[4,3],[4,6],[5,9]],[[10,1],[8,3],[11,5],[12,9]],[[18,1],[21,3],[21,6],[20,9]]]}
];
function buildMap(k){let a=Array(W*H).fill(0),roads=Array(W*H).fill(0),p=plans[k];function set(x,y,v){if(x<0||x>=W||y<0||y>=10)return;a[y*W+x]=v;a[(H-1-y)*W+W-1-x]=v}
for(let [v,x1,y1,x2,y2] of p.land)for(let y=y1;y<=y2;y++)for(let x=x1;x<=x2;x++)set(x,y,v);
// Soften rectangular terrain masses into hand-shaped, stepped natural boundaries.
const initial=a.slice();
for(let y=2;y<9;y++)for(let x=1;x<W-1;x++){
 let i=y*W+x,v=initial[i];if(v!==2&&v!==3&&v!==4&&v!==5)continue;
 let same=0,opposite=0;for(let [dx,dy] of D){let n=initial[(y+dy)*W+x+dx];if(n===v)same++;else if(n===0)opposite++}
 let n=(x*19+y*31+k*17)%11;
 if(same===2&&opposite>=1&&n<5)set(x,y,v===2&&k===0?4:0);
 if(v===4&&same===1&&n<3)set(x,y,0);
}
function road(x,y){for(let dx of [0,1]){let X=x+dx;if(X>=W||y<0||y>=10)continue;set(X,y,0);roads[y*W+X]=1;roads[(H-1-y)*W+W-1-X]=1}}
for(let path of p.roads)for(let i=1;i<path.length;i++){let [x,y]=path[i-1],[ex,ey]=path[i],steps=Math.max(Math.abs(ex-x),Math.abs(ey-y));for(let j=0;j<=steps;j++){let t=j/Math.max(1,steps),X=Math.round(x+(ex-x)*t),Y=Math.round(y+(ey-y)*t);road(X,Y);if(j&&Y!==Math.round(y+(ey-y)*(j-1)/Math.max(1,steps)))road(X,Y-1)}}
// Preserve a full-size base pocket and permanent anti-sniping shield.
for(let y=0;y<6;y++)for(let x=8;x<=17;x++)set(x,y,0);
for(let x=10;x<=15;x++)set(x,3,2);
for(let x=11;x<=14;x++)set(x,2,1);
for(let x of [11,14])set(x,0,1);
for(let x of [9,10,15,16])set(x,5,2);
// The three midline gates always have overlapping approaches from both halves.
for(let x of [4,5,12,13,20,21]){set(x,9,0);roads[9*W+x]=roads[10*W+25-x]=1}
for(let i=0;i<a.length;i++)if([1,2,3].includes(a[i]))roads[i]=0;
return {tiles:a,roads}}
const layouts=plans.map((_,k)=>buildMap(k));
function map(k){return layouts[k].tiles.slice()}
function roadMask(k){return layouts[k].roads}
function spawn(p,i,now){Object.assign(p,{x:p.bot?496:336,y:i?592:48,dir:i?0:2,hp:p.bot?1:2,shield:now+(p.bot?650:2000),dead:0,cd:now+(p.bot?1800:250),aimSince:0,aimDir:null,aimTarget:null,input:{},lastInput:0,route:[],routeTarget:-1,rethink:0,boost:0,freeze:0})}
function reset(r){if(!r.deck||!r.deck.length){r.deck=Array.from({length:names.length},(_,i)=>i);for(let i=r.deck.length-1;i>0;i--){let j=crypto.randomInt(i+1);[r.deck[i],r.deck[j]]=[r.deck[j],r.deck[i]]}if(r.deck[r.deck.length-1]===r.map)[r.deck[0],r.deck[r.deck.length-1]]=[r.deck[r.deck.length-1],r.deck[0]]}r.map=r.deck.pop();r.tiles=map(r.map);r.terrainRevision=0;r.bases=[6,6];r.bots=[0,1].map(i=>{let p={bot:true,name:'AI',team:i};spawn(p,i,0);return p});if(r.practice)r.bots=[];r.bullets=[];r.fx=[];r.items=[];r.nextItem=0;r.fort=[0,0];r.end=0;r.start=0;r.winner=null;r.players.forEach((p,i)=>{spawn(p,i,0);p.ready=false;p.kills=0;p.deaths=0})}
function tile(r,x,y){return motion.tile(r.tiles,x,y)}
function blocked(r,p,x,y){return motion.blocked(r.tiles,r.players,r.bots,p,x,y)}
function inAttackZone(owner,y){return owner===0?y>=H*T-192:y<=192}
function impact(r,x,y,now){r.fx.push({x,y,until:now+300})}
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
function botInput(r,p,now){
  const team=p.team,enemy=1-team,settings=p.bot?SUPPORT_AI:PRACTICE_AI;
  const opponents=[r.players[enemy],r.bots[enemy]];
  let target=bases[enemy],closest=settings.range;
  const sieging=!p.bot&&inAttackZone(team,p.y);
  for(const opponent of sieging?[]:opponents){
    if(!opponent||opponent.dead)continue;
    const distance=Math.hypot(opponent.x-p.x,opponent.y-p.y);
    if(distance<closest){closest=distance;target=opponent}
  }
  const dx=target.x-p.x,dy=target.y-p.y,range=Math.hypot(dx,dy);
  const aim=Math.abs(dx)>Math.abs(dy)?(dx>0?1:3):(dy>0?2:0);
  if(range<=settings.range&&Math.min(Math.abs(dx),Math.abs(dy))<9&&now>=p.cd-settings.reaction&&
      (target!==bases[enemy]||(!p.bot&&inAttackZone(team,p.y)))){
    const [vx,vy]=D[aim];
    let clear=true;
    for(let d=12;d<range-8;d+=4){
      if(tile(r,p.x+vx*d,p.y+vy*d)===2){clear=false;break}
    }
    if(clear){
      if(p.aimDir!==aim||p.aimTarget!==target){p.aimDir=aim;p.aimTarget=target;p.aimSince=now}
      p.dir=aim;
      return {fire:now>=p.cd&&now-p.aimSince>=settings.reaction};
    }
  }
  p.aimDir=null;
  p.aimTarget=null;
  let goalX=Math.floor(target.x/T);
  const goalY=Math.floor(target.y/T);
  if(target===bases[enemy])goalX+=2;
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
  return {};
}
function supply(r,now){if(now<r.nextItem)return;r.nextItem=now+18000;if(r.items.length)return;let kinds=['repair','shield','speed','fortify'],kind=kinds[crypto.randomInt(kinds.length)];let candidates=[];for(let y=5;y<=8;y++)for(let x=3;x<=12;x++){let v=r.tiles[y*W+x];if(v===0||v===5)candidates.push([x,y])}if(!candidates.length)return;let [x,y]=candidates[crypto.randomInt(candidates.length)];r.items=[{x:x*32+16,y:y*32+16,kind,until:now+14000},{x:(25-x)*32+16,y:(19-y)*32+16,kind,until:now+14000}]}
function collect(r,p,i,now){if(p.bot||p.dead)return;r.items=r.items.filter(v=>{if(Math.hypot(v.x-p.x,v.y-p.y)>19)return true;if(v.kind==='repair')p.hp=2;if(v.kind==='shield')p.shield=Math.max(p.shield,now+4000);if(v.kind==='speed')p.boost=now+7000;if(v.kind==='fortify')r.fort[i]=now+7000;return false})}
function finish(r,w,now){r.winner=w;r.end=now;if(w>=0)r.players[w].score++;r.bullets=[]}
function tick(r,now){if(!r.start||now<r.start||r.winner!==null)return;if(now-r.start>=ROUND_MS){let a=r.bases[0],b=r.bases[1];finish(r,a===b?-1:a>b?0:1,now);return}r.items=r.items.filter(v=>v.until>now);supply(r,now);r.fx=r.fx.filter(f=>f.until>now);for(let p of [...r.players,...r.bots]){let i=p.bot?p.team:r.players.indexOf(p);if(p.dead){if(now>=p.dead){let positions=p.bot?[496,528,560,304]:[336,304,272,240];let y=i?592:48;let x=positions.find(x=>!blocked(r,p,x,y));if(x!==undefined){spawn(p,i,now);p.x=x}}continue}let input=p.bot||p.practiceAI?botInput(r,p,now):now-p.lastInput<500?p.input:{};let dir=input.dir;if(Number.isInteger(dir)&&dir>=0&&dir<4){p.dir=dir;let [dx,dy]=D[dir],speed=input.speed??motion.speed(r.tiles,p.x,p.y,p.boost>now);let x=p.x+dx*speed,y=p.y+dy*speed;if(!blocked(r,p,x,y)){p.x=x;p.y=y}}collect(r,p,i,now);if(input.fire&&now>=p.cd){p.cd=now+(p.bot?SUPPORT_AI.cooldown:p.practiceAI?PRACTICE_AI.cooldown:1000);if(p.bot||p.practiceAI){p.aimDir=null;p.aimTarget=null;p.aimSince=0;}let [dx,dy]=D[p.dir];r.bullets.push({x:p.x+dx*17,y:p.y+dy*17,dir:p.dir,owner:i,bot:!!p.bot,siege:inAttackZone(i,p.y),until:now+(p.bot?650:2500)})}}
let next=[];for(let b of r.bullets){if(now>b.until)continue;let [dx,dy]=D[b.dir],hit=false;for(let step=0;step<3;step++){b.x+=dx*5;b.y+=dy*5;let x=b.x,y=b.y;if(x<0||y<0||x>=W*T||y>=H*T){hit=true;break}let idx=Math.floor(y/T)*W+Math.floor(x/T),v=r.tiles[idx];if(v===1||v===2){if(v===1){r.tiles[idx]=0;r.terrainRevision++;}impact(r,x,y,now);hit=true;break}let enemy=1-b.owner,base=bases[enemy],p=[r.players[enemy],r.bots[enemy]].find(q=>q&&!q.dead&&Math.abs(x-q.x)<14&&Math.abs(y-q.y)<14);if(Math.abs(x-base.x)<19&&Math.abs(y-base.y)<19){if(!b.bot&&b.siege&&now>=r.fort[enemy])r.bases[enemy]--;impact(r,x,y,now);hit=true;if(r.bases[enemy]<=0){finish(r,b.owner,now);return}break}if(p){hit=true;impact(r,x,y,now);if(now>=p.shield){p.hp--;if(p.hp<=0){p.dead=now+(p.bot?4200:900);if(!p.bot)p.deaths++;if(!b.bot)r.players[b.owner].kills++}}break}}if(!hit)next.push(b)}r.bullets=next}
setInterval(()=>{let now=Date.now();for(let [code,r] of rooms){if(now-r.updated>3600000)rooms.delete(code);else tick(r,now)}},motion.tickMs).unref();
function state(r,p,terrainKey){
  const key=[r.code,r.round,r.terrainRevision].join(':');
  return {
    code:r.code,you:r.players.indexOf(p),map:names[r.map],round:r.round,practice:!!r.practice,
    terrainKey:key,...(terrainKey===key?{}:{roads:roadMask(r.map),tiles:r.tiles}),
    bases:r.bases,bullets:r.bullets,fx:r.fx,start:r.start,now:Date.now(),winner:r.winner,end:r.end,
    items:r.items,fort:r.fort,
    bots:r.bots.map(({name,x,y,dir,hp,shield,dead,team})=>({name,x,y,dir,hp,shield,dead,team,bot:true})),
    players:r.players.map(({name,x,y,dir,hp,shield,dead,boost,ready,score,kills,deaths})=>({name,x,y,dir,hp,shield,dead,boost,ready,score,kills,deaths}))
  };
}
function selectedMap(value){
  return Number.isInteger(value)&&value>=0&&value<names.length?value:0;
}
function startRound(r){
  r.start=Date.now()+3000;
  r.nextItem=r.start+12000;
  r.players.forEach((p,i)=>spawn(p,i,r.start));
  r.bots.forEach((p,i)=>spawn(p,i,r.start));
}
function addPlayer(r,name){
  const player={name,token:crypto.randomBytes(16).toString('hex'),score:0,ready:false,kills:0,deaths:0};
  spawn(player,r.players.length,0);
  r.players.push(player);
  return player;
}
function practiceRound(r,mapIndex){
  r.deck=[mapIndex];
  reset(r);
  r.players.forEach(player=>player.ready=true);
  startRound(r);
}
module.exports=async function(req,res){
  function send(code,data){
    res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});
    res.end(JSON.stringify(data));
  }
  if(req.method!=='POST')return send(405,{error:'Method not allowed'});
  try{
    let body='';
    for await(const chunk of req){
      body+=chunk;
      if(body.length>4096)return send(413,{error:'Too large'});
    }
    const b=JSON.parse(body);
    if(!b||typeof b!=='object')return send(400,{error:'Invalid request'});
    if(b.action==='preview'){
      const k=selectedMap(b.map),tiles=map(k),now=Date.now();
      const players=[7,12].map((y,i)=>{
        const x=[12,13,10,15,8,17,6,19].find(x=>[0,5].includes(tiles[y*W+x]))??4;
        return {name:i?'RED':'BLUE',x:x*T+16,y:y*T+16,dir:i?0:2,hp:2,shield:0,dead:0,ready:true,score:0,kills:0,deaths:0};
      });
      return send(200,{state:{code:'PREVIEW',you:0,map:names[k],round:k+1,roads:roadMask(k),tiles,
        bases:[6,6],bullets:[],fx:[],start:now-1000,now,winner:null,end:0,items:[],fort:[0,0],bots:[],players}});
    }
    let r=rooms.get(b.code),p=r?.players.find(p=>p.token===b.token);
    const name=String(b.name||'Player').trim().slice(0,20)||'Player';
    if(b.action==='create'||b.action==='practice'){
      const code=crypto.randomBytes(5).toString('hex');
      const practice=b.action==='practice';
      r={code,players:[],round:1,practice,updated:Date.now()};
      p=addPlayer(r,name);
      if(practice){
        Object.assign(addPlayer(r,'AI luyện tập'),{practiceAI:true,team:1,token:null});
        practiceRound(r,selectedMap(b.map));
      }else reset(r);
      rooms.set(code,r);
      return send(200,{token:p.token,state:state(r,p)});
    }
    if(!r)return send(404,{error:'Phòng đã hết hạn hoặc mã phòng không đúng.'});
    if(b.action==='join'){
      if(r.practice)return send(403,{error:'Đây là phòng luyện tập cá nhân.'});
      if(!p){
        if(r.players.length>=2)return send(400,{error:'Phòng đã đủ người.'});
        p=addPlayer(r,name);
      }
      r.updated=Date.now();
      return send(200,{token:p.token,state:state(r,p)});
    }
    if(!p||!p.token)return send(403,{error:'Phiên chơi đã hết hạn.'});
    r.updated=Date.now();
    switch(b.action){
      case 'ready':
        if(!r.start){
          p.ready=true;
          if(r.players.length===2&&r.players.every(p=>p.ready))startRound(r);
        }
        break;
      case 'next':
        if(r.winner!==null){
          r.round++;
          if(r.practice)practiceRound(r,r.map);
          else reset(r);
        }
        break;
      case 'leave':
        if(r.practice)rooms.delete(r.code);
        else{p.input={};p.lastInput=0}
        return send(200,{ok:true});
      case 'control':
      case 'input': {
        const sequenced=Number.isSafeInteger(b.seq)&&b.seq>=0;
        const valid=sequenced?b.round===r.round&&b.seq>=(p.inputSeq??-1):p.inputSeq===undefined;
        if(valid){
          if(sequenced)p.inputSeq=b.seq;
          p.input={dir:Number.isInteger(b.dir)&&b.dir>=0&&b.dir<4?b.dir:null,fire:b.fire===true};
          p.lastInput=Date.now();
        }
        if(b.action==='control')return send(200,{ok:true});
        return send(200,{state:state(r,p,b.terrainKey)});
      }
      default:
        return send(400,{error:'Invalid action'});
    }
    return send(200,{state:state(r,p)});
  }catch{
    return send(400,{error:'Invalid request'});
  }
};
