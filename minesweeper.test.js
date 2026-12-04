const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),vm=require('node:vm');
const fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'server.js'),'utf8'),html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
let server;
const fakeCrypto={...require('node:crypto'),randomInt:(min,max)=>min};
const req=name=>name==='crypto'?fakeCrypto:name==='http'?{createServer(fn){server=http.createServer(fn);server.listen=()=>{http.Server.prototype.listen.call(server,0,'127.0.0.1');return server};return server}}:name==='fs'?{readFileSync:path=>{assert.ok(path.endsWith('/index.html'));return html}}:require(name);
let now=1e6;
const fakeDate={now:()=>now};
vm.runInNewContext(source,{require:req,setInterval,Date:fakeDate,URL,process,__dirname:'.',console});
test('Minesweeper route and all five presets: online rules',async(t)=>{
 if(!server.listening)await new Promise(r=>server.once('listening',r));
 t.after(()=>{server.closeAllConnections();server.close()});
 const base='http://127.0.0.1:'+server.address().port;
 const response=await fetch(base+'/minesweeper');
 assert.equal(response.status,200);
 assert.match(await response.text(),/Marathon · 36×20/);
 new vm.Script(html.split('<script>')[1].split('</script>')[0]);
 const post=async(action,p={},extra={})=>{const res=await fetch(base+'/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,code:p.state?.code,token:p.token,...extra})});assert.equal(res.status,200);return res.json()};
 for(const [level,h,w,n] of [['easy',9,9,10],['skirmish',12,12,22],['medium',16,16,40],['hard',16,30,99],['marathon',20,36,150]]){
  const p1=await post('create',{}, {name:'P1',level}),p2=await post('join',{}, {name:'P2',code:p1.state.code});
  assert.deepEqual([p1.state.level,p1.state.h,p1.state.w,p1.state.n],[level,h,w,n]);
  await post('ready',p1);const {state:a}=await post('ready',p2),center=Math.floor(h/2)*w+Math.floor(w/2);
  assert.ok(a.players[0].open.some(([i,x])=>i===center&&x===-1));
  assert.ok(a.players[1].open.some(([i,x])=>i===center&&x===0));
  assert.deepEqual(a.players[0].open.map(([i])=>i),a.players[1].open.map(([i])=>i));assert.equal(a.mines.length,0);
  now+=3100;
  const {state:f}=await post('move',p1,{i:0,kind:'flag'});assert.equal(f.players[0].flags[0],0);
  const {state:hidden}=await post('state',p2);assert.deepEqual(hidden.players[0].flags,[]);assert.equal(hidden.players[0].flagCount,1);
  await post('move',p1,{i:0,kind:'flag'});
  const {state:finished}=await post('move',p1,{i:0,kind:'open'});assert.equal(finished.winner,1);assert.equal(finished.mines.length,n);
  assert.ok(finished.players[1].open.every(([,x])=>x>=0&&x<=8));
  const {state:next}=await post('next',p2);assert.equal(next.round,2);assert.ok(next.players.every(p=>p.open.length===0));
 }
});
