const http=require('http'),fs=require('fs'),crypto=require('crypto');
const rooms=new Map();
const levels={easy:[9,9,10],skirmish:[12,12,22],medium:[16,16,40],hard:[16,30,99],marathon:[20,36,150]};
const adjacency=Object.fromEntries(Object.entries(levels).map(([level,[h,w]])=>[level,Array.from({length:h*w},(_,i)=>{
  const row=Math.floor(i/w),col=i%w,result=[];
  for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++){
    const yy=row+y,xx=col+x;
    if((x||y)&&yy>=0&&yy<h&&xx>=0&&xx<w)result.push(yy*w+xx);
  }
  return result;
})]));
const openCache=new WeakMap();
const expeditionDuration=240000;
const relicTotals={easy:8,skirmish:11,medium:14,hard:18,marathon:24};
function token(){return crypto.randomBytes(16).toString('hex')}
function reset(r){
  r.mines=null;r.counts=null;r.relics=null;r.start=null;r.end=null;r.winner=null;
  r.players.forEach(p=>{p.open=[];p.flags=[];p.dead=false;p.ready=false;p.bank=null;p.recovered=[];p.scanCell=null;p.timedOut=false});
}
function seededSampler(seed){
  let counter=0;
  return (min,max)=>{
    const span=max-min,limit=0x100000000-(0x100000000%span);
    let number;
    do{number=crypto.createHmac('sha256',seed).update(String(counter++)).digest().readUInt32BE(0)}while(number>=limit);
    return min+number%span;
  };
}
function isSettled(p){return p.dead||p.bank!=null||p.timedOut}
function settleExpedition(r){
  if(!r.players.every(isSettled))return;
  const [a,b]=r.players.map(q=>q.bank??0);
  if(a===b){r.end=Date.now();r.winner=-1}else finish(r,a>b?0:1);
}
function bankExpedition(r,p){
  p.bank=p.recovered.length;
  settleExpedition(r);
}
function generate(r){
  const [h,w,n]=levels[r.level],links=adjacency[r.level],center=Math.floor(h/2)*w+Math.floor(w/2);
  const safe=new Set([center,...links[center]]),candidates=Array.from({length:h*w},(_,i)=>i).filter(i=>!safe.has(i));
  const expedition=r.mode==='expedition',pick=expedition?seededSampler(crypto.randomBytes(32)):crypto.randomInt;
  for(let i=0;i<n;i++){const j=pick(i,candidates.length);[candidates[i],candidates[j]]=[candidates[j],candidates[i]]}
  r.mines=new Set(candidates.slice(0,n));
  r.counts=new Uint8Array(h*w);
  for(const i of r.mines)for(const next of links[i])r.counts[next]++;
  r.start=Date.now()+3000;
  r.hasStarted=true;
  if(expedition){
    const cache=candidates.slice(n),total=relicTotals[r.level];
    for(let i=0;i<total;i++){const j=pick(i,cache.length);[cache[i],cache[j]]=[cache[j],cache[i]]}
    r.relics=new Set(cache.slice(0,total));
    for(const p of r.players){p.open=[...safe];p.recovered=[];p.bank=null;p.scanCell=null;p.timedOut=false}
  }else r.players.forEach(p=>reveal(r,p,[center]));
}
function reveal(r,p,targets){
  const links=adjacency[r.level],seen=new Set(p.open),flags=new Set(p.flags),todo=[];
  const enqueue=k=>{if(!seen.has(k)&&!flags.has(k)&&!r.mines.has(k)){seen.add(k);todo.push(k)}};
  for(const i of targets)enqueue(i);
  while(todo.length){const k=todo.pop();if(!r.counts[k])for(const next of links[k])enqueue(next)}
  p.open=[...seen];
}
function serializeOpen(r,p,visible){
  let entry=openCache.get(p.open);
  if(!entry){entry={};openCache.set(p.open,entry)}
  const key=visible?'numbered':'masked';
  return entry[key]??=(p.open.map(i=>[i,visible?r.counts[i]:-1]));
}
function state(r,p){
  const [h,w,n]=levels[r.level],expedition=r.mode==='expedition';
  const players=r.players.map(q=>{
    const own=q===p,privateBoard=expedition&&!own&&!r.end;
    const player={name:q.name,score:q.score,ready:q.ready,dead:q.dead,
      flags:own?q.flags:[],flagCount:privateBoard?null:q.flags.length,
      open:privateBoard?[]:serializeOpen(r,q,own||!!r.end),openCount:privateBoard?null:q.open.length};
    if(expedition){
      player.bank=own||r.end?q.bank??null:null;
      player.recovered=own?q.recovered??[]:[];
      player.scanCell=own?q.scanCell??null:null;
      player.timedOut=!!q.timedOut;
      player.settled=isSettled(q);
    }
    return player;
  });
  return {code:r.code,mode:r.mode,level:r.level,h,w,n,round:r.round,best:r.best,start:r.start,end:r.end,
    winner:r.winner,now:Date.now(),you:r.players.indexOf(p),players,mines:r.end&&r.mines?[...r.mines]:[],
    ...(expedition?{relicTotal:relicTotals[r.level],deadline:r.start?r.start+expeditionDuration:null}:{})};
}
function playCell(r,p,i,kind,total){
  const open=new Set(p.open),flags=new Set(p.flags),slot=r.players.indexOf(p);
  if(kind==='flag'){
    if(!open.has(i)){
      if(flags.has(i))flags.delete(i);else flags.add(i);
      p.flags=[...flags];
    }
    return;
  }
  let targets=[i];
  if(kind==='chord'){
    if(!open.has(i)||!r.counts[i])return;
    const around=adjacency[r.level][i];
    if(around.filter(k=>flags.has(k)).length!==r.counts[i])return;
    targets=around.filter(k=>!flags.has(k)&&!open.has(k));
  }else if(flags.has(i)||open.has(i))return;
  if(!targets.length)return;
  // A chord is one atomic action: a bad flag causes a loss, not a partial reveal.
  if(targets.some(k=>r.mines.has(k))){
    p.dead=true;if(r.mode==='expedition')settleExpedition(r);else finish(r,1-slot);return;
  }
  reveal(r,p,targets);
  if(r.mode==='expedition'){
    for(const k of p.open)if(r.relics.has(k)&&!open.has(k))p.recovered.push(k);
    if(p.open.length===total)bankExpedition(r,p);
  }else if(p.open.length===total)finish(r,slot);
}
function finish(r,winner){r.end=Date.now();r.winner=winner;r.players[winner].score++}
function expire(r){
  if(r.mode==='expedition'){
    if(r.start&&!r.end&&Date.now()>=r.start+expeditionDuration){
      for(const p of r.players)if(!isSettled(p))p.timedOut=true;
      settleExpedition(r);
    }
    return;
  }
  if(r.start&&!r.end&&Date.now()>r.start+900000){let a=r.players[0].open.length,b=r.players[1].open.length;if(a===b){r.end=Date.now();r.winner=-1}else finish(r,a>b?0:1)}}
function send(res,status,obj){res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(obj))}
const server=http.createServer(async(req,res)=>{try{let u=new URL(req.url,'http://localhost');
if (u.pathname === '/healthz') return send(res, 200, { ok: true });
if (u.pathname === '/arcade-api') return await require('./arcade-online')(req,res);
if (u.pathname === '/game-themes.css') { res.writeHead(200, {'Content-Type':'text/css; charset=utf-8','Cache-Control':'public, max-age=3600'}); return res.end(fs.readFileSync(__dirname+'/game-themes.css','utf8')); }
if (u.pathname === '/playgrid-hero.webp') {
  res.writeHead(200, {'Content-Type':'image/webp','Cache-Control':'public, max-age=86400'});
  return res.end(fs.readFileSync(__dirname+'/playgrid-hero.webp'));
}
const arcadeArt = /^\/arcade-art\/(hero|neon|grid|starfall|mines|tank|crownward|tidebreak)\.webp$/.exec(u.pathname);
if (arcadeArt) {
  const image = fs.readFileSync(__dirname + u.pathname);
  res.writeHead(200, {'Content-Type':'image/webp','Cache-Control':'public, max-age=86400'});
  return res.end(image);
}
if (u.pathname === '/arcade' || u.pathname === '/arcade/' || (u.pathname === '/' && (!u.searchParams.has('room') || /^[a-f0-9]{6}$/i.test(u.searchParams.get('room'))))) { res.writeHead(200, {'Content-Type':'text/html; charset=utf-8'}); return res.end(fs.readFileSync(__dirname+'/arcade.html')); }
if (u.pathname === '/arcade.js' || u.pathname === '/arcade.css') { let f=u.pathname==='/arcade.js'?'arcade.js':'arcade.css'; res.writeHead(200, {'Content-Type':f.endsWith('.css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8','Cache-Control':'no-cache'}); return res.end(fs.readFileSync(__dirname+'/'+f)); }
if (u.pathname === '/song-thanh-api') return await require('./song-thanh-online')(req,res);
if (u.pathname === '/song-thanh-simulation.js') {
  const script = fs.readFileSync(__dirname + '/song-thanh-simulation.js');
  res.writeHead(200, {'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-cache'});
  return res.end(script);
}
if (u.pathname === '/crownward-materials.webp') {
  const texture = fs.readFileSync(__dirname + '/crownward-materials.webp');
  res.writeHead(200, {'Content-Type':'image/webp','Cache-Control':'public, max-age=86400'});
  return res.end(texture);
}
if (u.pathname === '/crownward-siege' || u.pathname === '/song-thanh') {
  const game = fs.readFileSync(__dirname + '/song-thanh.html');
  res.writeHead(200, {'Content-Type':'text/html; charset=utf-8'});
  return res.end(game);
}
if(u.pathname==='/tank-models/manifest.json'||/^\/tank-models\/[a-zA-Z0-9_-]+\.glb$/.test(u.pathname)){let f=__dirname+u.pathname;if(!fs.existsSync(f))return send(res,404,{error:'Model not found'});res.writeHead(200,{'Content-Type':f.endsWith('.glb')?'model/gltf-binary':'application/json','Cache-Control':'public, max-age=3600'});return res.end(fs.readFileSync(f))}if(u.pathname==='/tank-art/manifest.json'||u.pathname==='/tank-art/forest-valley.webp'||/^\/tank-art\/[a-zA-Z0-9_-]+\.png$/.test(u.pathname)){let f=__dirname+u.pathname;if(!fs.existsSync(f))return send(res,404,{error:'Asset not found'});res.writeHead(200,{'Content-Type':f.endsWith('.webp')?'image/webp':f.endsWith('.png')?'image/png':'application/json','Cache-Control':'public, max-age=3600'});return res.end(fs.readFileSync(f))}if(/^\/tank-three-addons\/(?:postprocessing|shaders|loaders|utils|math|environments)\/[A-Za-z0-9_-]+\.js$/.test(u.pathname)){let f=__dirname+'/node_modules/three/examples/jsm/'+u.pathname.slice('/tank-three-addons/'.length);if(!fs.existsSync(f))return send(res,404,{error:'Module not found'});res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'public, max-age=3600'});return res.end(fs.readFileSync(f))}if(u.pathname==='/tank3d.js'||u.pathname==='/tank-motion.js'||u.pathname==='/tank-simulation.js'||u.pathname==='/tank-render.js'||u.pathname==='/tank-webgl.js'||u.pathname==='/tank-three.module.js'){let file=u.pathname==='/tank-three.module.js'?'/node_modules/three/build/three.module.js':u.pathname;res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-cache'});return res.end(fs.readFileSync(__dirname+file))}if(u.pathname==='/tank-api')return await require('./tank')(req,res);if(u.pathname==='/tank'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(fs.readFileSync(__dirname+'/tank.html'))}if(u.pathname==='/minesweeper'||(u.pathname==='/'&&u.searchParams.has('room'))){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(fs.readFileSync(__dirname+'/index.html','utf8').replace('</header>','<nav aria-label="Game khác" style="display:flex;flex-wrap:wrap;gap:8px 16px;font-weight:bold"><a href="/" style="color:#b9f66c">🎮 Tất cả game</a><a href="/tank" style="color:#ffb47e">Tank Battle</a><a href="/crownward-siege" style="color:#f6e2b3">Crownward Siege</a><a href="/arcade" style="color:#91c1ff">Arcade Online</a></nav></header>'))}if(u.pathname==='/hub'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(fs.readFileSync(__dirname+'/hub.html','utf8'))}if(u.pathname!='/api')return send(res,404,{error:'Not found'});let b={};if(req.method==='POST'){let s='';for await(let c of req){s+=c;if(s.length>8192)return send(res,413,{error:'Too large'})}b=JSON.parse(s)}else b=Object.fromEntries(u.searchParams);let r=rooms.get(b.code),p=r?.players.find(p=>p.token===b.token);const fail=m=>send(res,400,{error:m});if(b.action==='create'){let code;do{code=crypto.randomBytes(4).toString('hex')}while(rooms.has(code));r={code,mode:b.mode==='expedition'?'expedition':'duel',level:Object.hasOwn(levels,b.level)?b.level:'easy',best:[1,3,5].includes(b.best)?b.best:3,round:1,players:[],updated:Date.now()};rooms.set(code,r);p=null}else if(!r)return fail('Room not found');
if(r.closed)return send(res,410,{error:'Một người đã rời phòng. Phòng đã kết thúc.'});
if(['create','join'].includes(b.action)){if(!p){if(r.players.length>=2)return fail('Room is full');p={token:token(),name:String(b.name||'Player').trim().slice(0,20)||'Player',score:0,open:[],flags:[],ready:false,dead:false};r.players.push(p)}return send(res,200,{token:p.token,state:state(r,p)})}if(!p)return fail('Invalid player');r.updated=Date.now();
if(b.action==='leave'){
  if(r.hasStarted)r.closed=true;
  else{
    r.players.splice(r.players.indexOf(p),1);
    if(r.players.length)r.players[0].ready=false;
    else rooms.delete(r.code);
  }
  return send(res,200,{ok:true});
}
expire(r);if(b.action==='ready'){if(r.end||r.start)return fail('Round already started');p.ready=true;if(r.players.length===2&&r.players.every(q=>q.ready))generate(r)}else if(b.action==='extract'||b.action==='scan'){
  if(r.mode!=='expedition'||!r.start||r.end||Date.now()<r.start||isSettled(p))return fail('Cuộc thám hiểm không còn hoạt động.');
  if(b.action==='extract'){
    if(p.recovered.length===0)return fail('Cần ít nhất một cổ vật để rút lui.');
    bankExpedition(r,p);
  }else{
    if(p.scanCell!=null)return fail('Đã dùng máy dò trong ván này.');
    const open=new Set(p.open);
    const target=[...r.relics].find(k=>!open.has(k));
    if(target==null)return fail('Không còn cổ vật để dò.');
    p.scanCell=target;
  }
}else if(b.action==='move'){
  if(!r.start||r.end||Date.now()<r.start||(r.mode==='expedition'&&isSettled(p)))return fail('Round not active');
  const i=b.i,[h,w,n]=levels[r.level],kind=b.kind??'open';
  if(!Number.isInteger(i)||i<0||i>=h*w)return fail('Invalid cell');
  if(kind!=='flag'&&kind!=='open'&&kind!=='chord')return fail('Invalid move');
  playCell(r,p,i,kind,h*w-n);
}else if(b.action==='next'){if(!r.end)return fail('Round not finished');if(r.players.some(q=>q.score>=Math.ceil(r.best/2))){r.players.forEach(q=>q.score=0);r.round=1}else r.round++;reset(r)}else if(b.action!=='state')return fail('Unknown action');return send(res,200,{state:state(r,p)})}catch(e){return send(res,500,{error:'Server error'})}});setInterval(()=>{for(let [k,r] of rooms)if(Date.now()-r.updated>7200000)rooms.delete(k)},60000).unref();server.listen(process.env.PORT||3000,'0.0.0.0',()=>console.log('Minesweeper Battle running'));