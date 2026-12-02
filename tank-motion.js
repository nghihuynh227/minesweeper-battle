(function(root,factory){
  const motion=factory();
  if(typeof module==='object')module.exports=motion;
  else root.TankMotion=motion;
})(globalThis,function(){
  const directions=[[0,-1],[1,0],[0,1],[-1,0]];
  const tickMs=33;
  const columns=34,rows=26,tileSize=32;
  const width=columns*tileSize,height=rows*tileSize,centerX=width/2;
  const bases=Object.freeze([
    Object.freeze({x:centerX,y:48}),
    Object.freeze({x:centerX,y:height-48})
  ]);
  const hqRange=5*tileSize;
  const arena=Object.freeze({columns,rows,tileSize,width,height,bases,hqRange});

  function tile(tiles,x,y){
    if(x<0||y<0||x>=width||y>=height)return 2;
    return tiles[Math.floor(y/tileSize)*columns+Math.floor(x/tileSize)];
  }

  function blocked(tiles,players,bots,self,x,y){
    for(let dx=-11;dx<=11;dx+=22){
      for(let dy=-11;dy<=11;dy+=22){
        const cell=tile(tiles,x+dx,y+dy);
        if(cell>=1&&cell<=3)return true;
      }
    }
    if(Math.abs(x-centerX)<28&&bases.some(base=>Math.abs(y-base.y)<28))return true;
    const overlaps=unit=>unit!==self&&!unit.dead&&Math.abs(unit.x-x)<23&&Math.abs(unit.y-y)<23;
    return players.some(overlaps)||bots.some(overlaps);
  }

  function speed(tiles,x,y,boost){
    return (tile(tiles,x,y)===5?5:4)*(boost?1.3:1);
  }

  function createPresenter(){
    let samples=[],inputs=[{at:-Infinity,dir:null}],current=null,local=null,lastFrame=0;
    let gap=60,anchor=0,latency=0,offset=0,playhead=null;

    function input(dir,at){
      if(inputs.at(-1).dir!==dir)inputs.push({at,dir});
    }

    function accept(state,at,rtt){
      const me=state.players[state.you],old=current?.players[current.you];
      const sameRound=current?.code===state.code&&current.round===state.round;
      const sameLife=sameRound&&old?.dead===me?.dead;
      if(!sameRound){
        samples=[];
        inputs=[{at:-Infinity,dir:inputs.at(-1).dir}];
        gap=60;
        playhead=null;
      }else if(state.now>current.now){
        gap=gap*.75+Math.min(220,state.now-current.now)*.25;
      }
      if(!sameLife||!me||me.dead)local=null;
      current=state;
      const measured=at-state.now;
      offset=samples.length?offset*.9+measured*.1:measured;
      if(Number.isFinite(rtt))latency=latency*.65+Math.min(240,rtt)*.35;
      anchor=at-Math.min(240,latency+tickMs/2);
      if(!sameLife)anchor=at;
      while(inputs.length>1&&inputs[1].at<at-450)inputs.shift();
      if(samples.at(-1)?.now===state.now)samples.pop();
      samples.push(state);
      if(samples.length>16)samples.shift();
    }

    function advance(unit,dir,elapsed,start,state){
      if(dir===null)return;
      const [dx,dy]=directions[dir],me=state.players[state.you];
      unit.dir=dir;
      while(elapsed>0){
        const dt=Math.min(elapsed,11);
        const amount=speed(state.tiles,unit.x,unit.y,me.boost>start)*dt/tickMs;
        const x=unit.x+dx*amount,y=unit.y+dy*amount;
        if(!blocked(state.tiles,state.players,state.bots,me,x,y)){unit.x=x;unit.y=y}
        elapsed-=dt;
        start+=dt;
      }
    }

    function sample(at){
      const state=current;
      if(!state)return null;
      const dt=Math.min(50,Math.max(0,at-lastFrame));
      lastFrame=at;
      const me=state.players[state.you];
      const serverNow=at-offset;
      const active=state.code!=='PREVIEW'&&state.start&&serverNow>=state.start&&state.winner===null;
      if(active&&me&&!me.dead&&at-anchor<550){
        const target={x:me.x,y:me.y,dir:me.dir};
        const from=Math.max(anchor,at-290,at+state.start-serverNow);
        let cursor=from,dir=null;
        for(const entry of inputs){
          if(entry.at>at)break;
          if(entry.at>cursor){
            advance(target,dir,entry.at-cursor,serverNow+cursor-at,state);
            cursor=entry.at;
          }
          dir=entry.dir;
        }
        advance(target,dir,at-cursor,serverNow+cursor-at,state);
        if(!local||Math.hypot(local.x-target.x,local.y-target.y)>100)local=target;
        else{
          const previousX=local.x,previousY=local.y;
          advance(local,dir,dt,serverNow-dt,state);
          const blend=1-Math.exp(-dt/105);
          const limit=dt*(dir===null?.14:.055);
          const correction=value=>Math.max(-limit,Math.min(limit,value*blend));
          let x=local.x+correction(target.x-local.x),y=local.y+correction(target.y-local.y);
          if(dir!==null){
            const [dx,dy]=directions[dir];
            if(dx&&(x-previousX)*dx<0)x=previousX;
            if(dy&&(y-previousY)*dy<0)y=previousY;
          }
          if(!blocked(state.tiles,state.players,state.bots,me,x,y)){local.x=x;local.y=y}
          local.dir=target.dir;
        }
      }else local=null;

      const wanted=serverNow-Math.max(100,Math.min(240,gap*1.4));
      // A late packet can change the desired delay. Never run the replay clock backwards.
      playhead=playhead===null||wanted-playhead>260?wanted:
        Math.min(playhead+dt*1.25,Math.max(playhead,wanted));
      const displayTime=playhead;
      let low=samples[0],high=samples.at(-1);
      for(let i=1;i<samples.length;i++){
        if(samples[i].now>=displayTime){low=samples[i-1];high=samples[i];break}
        low=samples[i];
      }
      const alpha=high.now===low.now?0:Math.max(0,Math.min(1,(displayTime-low.now)/(high.now-low.now)));
      function drawUnit(unit,index,key){
        if(index===state.you&&key==='players')return local?{...unit,...local}:unit;
        if(!active||unit.dead)return unit;
        const a=low[key][index],b=high[key][index];
        if(!a||!b||a.dead||b.dead||Math.hypot(b.x-a.x,b.y-a.y)>52)return unit;
        return {...unit,x:a.x+(b.x-a.x)*alpha,y:a.y+(b.y-a.y)*alpha,dir:alpha<.5?a.dir:b.dir};
      }
      return {
        players:state.players.map((unit,i)=>drawUnit(unit,i,'players')),
        bots:state.bots.map((unit,i)=>drawUnit(unit,i,'bots'))
      };
    }
    return {input,accept,sample};
  }
  return {arena,directions,tickMs,tile,blocked,speed,createPresenter};
});
