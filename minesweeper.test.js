const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http'),vm=require('node:vm');
const fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'server.js'),'utf8'),html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
let server;
let fixture=null,seedNumber=0;
const fakeCrypto={...require('node:crypto'),randomBytes:n=>n===32?Buffer.alloc(n,++seedNumber):require('node:crypto').randomBytes(n),randomInt:(min,max)=>{
 if(!fixture)return min;
 const target=[0,1,2,3,4,6,7,8,9,11][min],index=fixture.indexOf(target);
 assert.ok(index>=min&&index<max);
 [fixture[min],fixture[index]]=[fixture[index],fixture[min]];return index;
}};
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

 fixture=Array.from({length:81},(_,i)=>i).filter(i=>![30,31,32,39,40,41,48,49,50].includes(i));
 const p1=await post('create',{}, {name:'Chord correct',level:'easy'}),p2=await post('join',{}, {name:'Chord wrong',code:p1.state.code});
 await post('ready',p1);await post('ready',p2);now+=3100;
 const current=(await post('state',p1)).state;
 assert.ok(current.players[0].open.some(([i,n])=>i===19&&n===2));
 assert.ok(!current.players[0].open.some(([i])=>i===10));
 const unchanged=(await post('move',p1,{i:19,kind:'chord'})).state;
 assert.deepEqual(unchanged.players[0].open,current.players[0].open);
 await post('move',p1,{i:9,kind:'flag'});
 await post('move',p1,{i:11,kind:'flag'});
 const opened=(await post('move',p1,{i:19,kind:'chord'})).state;
 assert.ok(opened.players[0].open.some(([i,n])=>i===10&&n===5));
 assert.deepEqual(opened.players[1].flags,[]);
 assert.ok(!opened.end);
 await post('move',p2,{i:9,kind:'flag'});
 await post('move',p2,{i:10,kind:'flag'});
 const wrong=(await post('move',p2,{i:19,kind:'chord'})).state;
 assert.equal(wrong.winner,0);assert.equal(wrong.players[1].dead,true);
 assert.ok(!wrong.players[1].open.some(([i])=>i===10));

 const expected=seed=>{
  let counter=0;
  const stable=Buffer.alloc(32,seed),safe=[30,31,32,39,40,41,48,49,50];
  const candidates=Array.from({length:81},(_,i)=>i).filter(i=>!safe.includes(i));
  const next=(a,i)=>{
    const span=a.length-i,limit=0x100000000-(0x100000000%span);
    let n;
    do{n=require('node:crypto').createHmac('sha256',stable).update(String(counter++)).digest().readUInt32BE(0)}while(n>=limit);
    const j=i+n%span;[a[i],a[j]]=[a[j],a[i]];
  };
  for(let i=0;i<10;i++)next(candidates,i);
  const spare=candidates.slice(10);for(let i=0;i<8;i++)next(spare,i);
  return {mines:candidates.slice(0,10),relics:spare.slice(0,8)};
 };
 const runner=await post('create',{}, {name:'Bank',level:'easy',mode:'expedition'});
 const rival=await post('join',{}, {name:'Risk',code:runner.state.code,mode:'duel'});
 assert.equal(rival.state.mode,'expedition');
 await post('ready',runner);await post('ready',rival);now+=3100;
 const reject=async(action,p)=>{
  const res=await fetch(base+'/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,code:p.state.code,token:p.token})});assert.equal(res.status,400);
 };
 await reject('extract',runner);
 const initial=(await post('state',runner)).state;
 assert.equal(initial.players[0].open.length,9);assert.equal(initial.deadline-initial.start,240000);
 assert.deepEqual(initial.players[1].open,[]);assert.equal(initial.players[1].openCount,null);assert.deepEqual(initial.mines,[]);
 const scan=(await post('scan',runner)).state,cell=scan.players[0].scanCell;
 assert.equal(cell,expected(1).relics[0]);await reject('scan',runner);
 const rivalScan=(await post('scan',rival)).state;
 assert.equal(rivalScan.players[1].scanCell,cell);assert.equal(rivalScan.players[0].scanCell,null);
 const after=(await post('move',runner,{i:cell})).state;
 assert.ok(after.players[0].recovered.includes(cell));
 const bank=(await post('extract',runner)).state;
 assert.ok(bank.players[0].bank>=1);assert.ok(!bank.end);
 assert.equal((await post('state',rival)).state.players[0].bank,null);
 const bust=(await post('move',rival,{i:expected(1).mines[0]})).state;
 assert.equal(bust.winner,0);assert.equal(bust.players[1].dead,true);assert.equal(bust.players[0].score,1);
 assert.equal(bust.players[0].bank,bank.players[0].bank);assert.deepEqual(bust.players[0].recovered,[]);
 await post('next',runner);await post('ready',runner);await post('ready',rival);now+=3100;
 const second=(await post('scan',runner)).state;assert.equal(second.round,2);assert.equal(second.players[0].scanCell,expected(2).relics[0]);
 assert.notDeepEqual(expected(1),expected(2));
 const mineSet=new Set(expected(2).mines);
 let full;
 for(let i=0;i<81;i++){
  if(mineSet.has(i))continue;
  full=(await post('move',runner,{i})).state;
  if(full.players[0].settled)break;
 }
 assert.equal(full.players[0].bank,8);assert.ok(!full.end);
 now+=240000;
 const timeout=(await post('state',rival)).state;
 assert.equal(timeout.players[1].timedOut,true);assert.equal(timeout.players[1].bank,null);
 assert.equal(timeout.winner,0);assert.equal(timeout.players[0].score,2);

 const host=await post('create',{}, {name:'Host'});
 const guest=await post('join',{}, {name:'Original guest',code:host.state.code});
 const uri='?room='+host.state.code;
 for (const link of ['/'+uri,'/minesweeper'+uri]) {
  const invite=await fetch(base+link);
  assert.match(await invite.text(), /Minesweeper Battle/);
 }
 await post('ready',host);
 assert.equal((await post('leave',guest)).ok,true);
 const lobby=(await post('state',host)).state;
 assert.equal(lobby.players.length,1);
 assert.equal(lobby.players[0].ready,false);
 await reject('state',guest);
 const replacement=await post('join',{}, {name:'Replacement',code:host.state.code});
 await post('ready',host);
 await post('ready',replacement);
 await post('leave',host);
 const expired=await fetch(base+'/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'state',code:host.state.code,token:replacement.token})});
 assert.equal(expired.status,410);
 assert.match((await expired.json()).error,/đã rời phòng/);
});
