'use strict';

const crypto=require('node:crypto');
const {BASE,PADS,GATES,visionRadius,scoutPositions,createMatch,command,simulate}=require('./song-thanh-simulation');
const rooms=new Map();
const step=1/60;
const roomLifetime=60*60*1000;
const countdown=3000;

function advance(room,now){
  if(!room.startAt||now<room.startAt||room.match.ended)return;
  const steps=Math.min(120,Math.floor((now-room.tickAt)*60/1000+1e-6));
  for(let i=0;i<steps&&!room.match.ended;i++)simulate(room.match,step);
  if(steps>0)room.tickAt+=steps*1000/60;
}
setInterval(()=>{
  const now=Date.now();
  for(const [code,room] of rooms){
    if(now-room.updated>roomLifetime)rooms.delete(code);
    else advance(room,now);
  }
},50).unref();

function newRound(room){
  room.round++;
  room.startAt=0;
  room.tickAt=0;
  room.match=createMatch();
  for(const player of room.players){
    if(player){
      player.ready=false;
      player.seq=-1;
    }
  }
}

function opponentView(side){
  // This board holds the requesting player's troops, so only their vicinity is visible.
  const scouts=scoutPositions(side);
  const visible=([x,z])=>scouts.some(p=>Math.hypot(p.x-x,p.z-z)<=visionRadius);
  return {
    hp:visible(BASE)?side.hp:null,
    towers:side.towers.map((tower,slot)=>tower&&visible(PADS[slot])?{type:tower.type,level:tower.level,hp:tower.hp}:null),
    mines:side.mines.map((mine,slot)=>mine&&visible(PADS[slot])?mine:null),
    gates:side.gates.map((gate,i)=>gate&&visible([GATES[i].x,GATES[i].z])?gate:null),
    units:side.units,
    effects:side.effects.map(effect=>{
      if(effect.type!==2)return effect;
      const {type,x,z,time}=effect;
      return {type,x,z,time};
    })
  };
}
function snapshot(room,player,now){
  const you=room.players.indexOf(player);
  const match={...room.match,sides:room.match.sides.map((side,index)=>index===you?side:opponentView(side))};
  return {
    code:room.code,you,round:room.round,version:++room.version,commandSeq:player.seq,
    countdown:Math.max(0,room.startAt-now),
    phase:match.ended?'ended':!room.startAt?'waiting':now<room.startAt?'countdown':'playing',
    players:room.players.map(p=>p?{name:p.name,ready:p.ready}:null),
    match
  };
}

function send(res,status,body){
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  return res.end(JSON.stringify(body));
}
function nameOf(value){
  return typeof value==='string'?value.trim().slice(0,20)||'Người chơi':'Người chơi';
}
function addPlayer(room,index,name){
  const player={name:nameOf(name),token:crypto.randomBytes(16).toString('hex'),ready:false,seq:-1};
  room.players[index]=player;
  return player;
}

module.exports=async function songThanhOnline(req,res){
  if(req.method!=='POST')return send(res,405,{error:'Phương thức không hợp lệ.'});
  let body;
  try{
    let raw='';
    for await(const chunk of req){
      raw+=chunk;
      if(raw.length>4096)return send(res,413,{error:'Yêu cầu quá dài.'});
    }
    body=JSON.parse(raw);
    if(!body||typeof body!=='object')throw new Error();
  }catch{
    return send(res,400,{error:'Yêu cầu không hợp lệ.'});
  }
  const now=Date.now();
  if(body.action==='create'){
    if(rooms.size>=300)return send(res,503,{error:'Máy chủ đã đạt giới hạn phòng. Thử lại sau.'});
    let code;
    do{code=crypto.randomBytes(4).toString('hex');}while(rooms.has(code));
    const room={code,players:[null,null],updated:now,version:0,round:0};
    newRound(room);
    const player=addPlayer(room,0,body.name);
    rooms.set(code,room);
    return send(res,200,{token:player.token,state:snapshot(room,player,now)});
  }
  const code=typeof body.code==='string'?body.code.trim().toLowerCase():'';
  const room=rooms.get(code);
  if(!room)return send(res,404,{error:'Phòng đã hết hạn hoặc mã phòng không đúng.'});
  const player=room.players.find(p=>p&&p.token===body.token);
  if(body.action==='join'){
    const seat=room.players.indexOf(null);
    if(!player&&seat===-1)return send(res,409,{error:'Phòng đã đủ hai người.'});
    const joined=player??addPlayer(room,seat,body.name);
    room.updated=now;
    advance(room,now);
    return send(res,200,{token:joined.token,state:snapshot(room,joined,now)});
  }
  if(!player)return send(res,403,{error:'Phiên chơi đã hết hạn.'});

  room.updated=now;
  advance(room,now);
  switch(body.action){
    case 'ready':
      if(!room.startAt&&body.round===room.round){
        player.ready=true;
        if(room.players.every(p=>p?.ready)){
          room.startAt=now+countdown;
          room.tickAt=room.startAt;
        }
      }
      break;
    case 'command':
      if(body.round===room.round&&room.startAt&&now>=room.startAt&&!room.match.ended&&
        Number.isSafeInteger(body.seq)&&body.seq>player.seq){
        player.seq=body.seq;
        command(room.match,room.players.indexOf(player),body.id,body.slot);
      }
      break;
    case 'next':
      if(body.round===room.round&&room.match.ended)newRound(room);
      break;
    case 'leave':
      room.players[room.players.indexOf(player)]=null;
      if(room.players.every(p=>p===null))rooms.delete(room.code);
      else newRound(room);
      return send(res,200,{ok:true});
    case 'state':
      break;
    default:
      return send(res,400,{error:'Thao tác không hợp lệ.'});
  }
  return send(res,200,{state:snapshot(room,player,now)});
};
