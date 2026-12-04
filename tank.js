const crypto=require('crypto');
const motion=require('./tank-motion');
const {names,map,roadMask,reset,tick,state,selectedMap,selectedMode,startRound,addPlayer,practiceRound}=require('./tank-simulation');
const rooms=new Map();
const {columns:W,rows:H,tileSize:T}=motion.arena;
setInterval(()=>{let now=Date.now();for(let [code,r] of rooms){if(now-r.updated>3600000)rooms.delete(code);else tick(r,now)}},motion.tickMs).unref();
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
      const players=[H/2-3,H/2+2].map((y,i)=>{
        const candidates=[0,-1,1,-3,3,-5,5,-8,8].map(offset=>W/2+offset-1);
        const x=candidates.find(x=>[0,4,5].includes(tiles[y*W+x]))??tiles.slice(y*W,(y+1)*W).findIndex(v=>![1,2,3].includes(v));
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
      r={code,players:[],round:1,practice,mode:selectedMode(b.mode),updated:Date.now()};
      p=addPlayer(r,name,crypto.randomBytes(16).toString('hex'));
      if(practice){
        Object.assign(addPlayer(r,'AI luyện tập',null),{practiceAI:true,team:1,token:null});
        practiceRound(r,selectedMap(b.map),Date.now());
      }else reset(r);
      rooms.set(code,r);
      return send(200,{token:p.token,state:state(r,p,undefined,Date.now())});
    }
    if(!r)return send(404,{error:'Phòng đã hết hạn hoặc mã phòng không đúng.'});
    if(b.action==='join'){
      if(b.requireMode==='quick'&&r.mode!=='quick')return send(409,{error:'Link này không phải phòng Relay 75s.'});
      if(r.practice)return send(403,{error:'Đây là phòng luyện tập cá nhân.'});
      if(!p){
        if(r.players.length>=2)return send(400,{error:'Phòng đã đủ người.'});
        p=addPlayer(r,name,crypto.randomBytes(16).toString('hex'));
      }
      r.updated=Date.now();
      return send(200,{token:p.token,state:state(r,p,undefined,Date.now())});
    }
    if(!p||!p.token)return send(403,{error:'Phiên chơi đã hết hạn.'});
    r.updated=Date.now();
    switch(b.action){
      case 'ready':
        if(!r.start){
          p.ready=true;
          if(r.players.length===2&&r.players.every(p=>p.ready))startRound(r,Date.now());
        }
        break;
      case 'next':
        if(r.winner!==null){
          r.round++;
          if(r.practice)practiceRound(r,r.map,Date.now());
          else{
            reset(r);
            if(r.quick&&r.players.length===2){
              for(const player of r.players)player.ready=true;
              startRound(r,Date.now());
            }
          }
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
        return send(200,{state:state(r,p,b.terrainKey,Date.now())});
      }
      default:
        return send(400,{error:'Invalid action'});
    }
    return send(200,{state:state(r,p,undefined,Date.now())});
  }catch{
    return send(400,{error:'Invalid request'});
  }
};
