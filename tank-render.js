(function(root){
  const {width,height,tileSize:tile,columns,bases}=root.TankMotion.arena;
  const palettes={
    'Forest Valley':{floor:'#546444',light:'#698258',trail:'#83694f',wall:'#69776a',front:'#3b473b',leaf:'#496439',water:'#326b73'},
    'Lost Temple':{floor:'#766d61',light:'#92826d',trail:'#a18a66',wall:'#b0a286',front:'#665644',leaf:'#5a6948',water:'#417077'},
    'Desert Canyon':{floor:'#a2734f',light:'#b9895e',trail:'#c5a06f',wall:'#be946c',front:'#744e3e',leaf:'#687348',water:'#527c73'},
    'River Kingdom':{floor:'#516957',light:'#687e62',trail:'#887557',wall:'#85887b',front:'#4c5048',leaf:'#48674a',water:'#2f667d'},
    'Frozen Fortress':{floor:'#879ca5',light:'#b3c6ca',trail:'#7f99a5',wall:'#b1c4ce',front:'#5b7384',leaf:'#5b7c82',water:'#496c83'},
    'Basalt Works':{floor:'#535f64',light:'#74858b',trail:'#9b7e69',wall:'#909087',front:'#4c453f',leaf:'#425c56',water:'#3b6679'},
    'Amber Marsh':{floor:'#596d53',light:'#778562',trail:'#99815a',wall:'#9b9673',front:'#56523f',leaf:'#4e6950',water:'#35777b'}
  };
  const teams=[{fill:'#348bd0',edge:'#8ad8ff',dark:'#22435f'},{fill:'#d36348',edge:'#ffc099',dark:'#632f28'}];
  const pickupColors={repair:'#a7ef9e',shield:'#92ceff',speed:'#ffdd8a',fortify:'#efe2aa'};
  const axes=[[0,-1],[1,0],[0,1],[-1,0]];
  function noise(x,y,k){
    const n=Math.imul(x+17,73856093)^Math.imul(y+43,19349663)^Math.imul(k+1,83492791);
    return ((n^(n>>>13))>>>0)%1000/1000;
  }
  function fill(ctx,x,y,w,h,color){
    ctx.fillStyle=color;
    ctx.fillRect(x,y,w,h);
  }
  function poly(ctx,color,points){
    ctx.fillStyle=color;
    ctx.beginPath();
    ctx.moveTo(points[0],points[1]);
    for(let i=2;i<points.length;i+=2)ctx.lineTo(points[i],points[i+1]);
    ctx.closePath();
    ctx.fill();
  }
  function block(ctx,x,y,w,h,rise,top,front){
    fill(ctx,x+4,y+4,w,h,'#17242145');
    poly(ctx,front,[x,y-rise,x+w,y-rise,x+w,y+h,x,y+h]);
    poly(ctx,'#12192032',[x+w-4,y-rise,x+w,y-rise,x+w,y+h,x+w-4,y+h]);
    fill(ctx,x,y-rise,w,h,top);
    fill(ctx,x+1,y-rise+1,w-2,2,'#ffffff30');
  }
  function oval(ctx,x,y,rx,ry,color){
    ctx.fillStyle=color;
    ctx.beginPath();
    ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);
    ctx.fill();
  }
  function tree(ctx,x,y,size,p,map){
    oval(ctx,x+5,y-1,11*size,4*size,'#1b30266e');
    fill(ctx,x-2,y-9,4,12,'#4c3d2f');
    if(map==='Desert Canyon'){
      fill(ctx,x-3,y-20,6,21,'#4f6b4b');
      fill(ctx,x-9,y-13,8,4,'#648559');
      fill(ctx,x-9,y-18,4,8,'#648559');
      fill(ctx,x+2,y-9,7,4,'#3e5947');
      fill(ctx,x+6,y-14,3,8,'#3e5947');
      fill(ctx,x-2,y-19,2,17,'#99a864');
      return;
    }
    if(map==='Lost Temple'||map==='River Kingdom'){
      oval(ctx,x+1,y-10,11*size,8*size,'#314438');
      oval(ctx,x-2,y-15,10*size,8*size,p.leaf);
      oval(ctx,x-4,y-17,6*size,4*size,'#b7c08355');
      return;
    }
    for(let level=0;level<3;level++){
      const w=(12-level*2)*size,z=y-level*6*size;
      poly(ctx,'#293f3b',[x,z-21*size,x+w,z-4*size,x,z+1,x-w,z-4*size]);
      poly(ctx,p.leaf,[x,z-21*size,x,z-2*size,x-w,z-4*size]);
      if(map==='Frozen Fortress')poly(ctx,'#d7e4dc',[x,z-21*size,x+w*.4,z-12*size,x,z-9*size,x-w*.5,z-13*size]);
    }
  }
  function layer(w,h){
    const canvas=document.createElement('canvas');
    canvas.width=w;
    canvas.height=h;
    return canvas;
  }
  function groundTexture(ctx,p,map){
    fill(ctx,0,0,width,height,p.floor);
    const snowy=map==='Frozen Fortress',desert=map==='Desert Canyon';
    for(let i=0;i<165;i++){
      const x=noise(i,161,10)*width,y=noise(94,i,17)*height;
      const size=8+noise(i,137,20)*29;
      oval(ctx,x,y,size,size*(desert?.27:.48),i%3===0?'#1c30201e':snowy?'#ebf2ee30':desert?'#f5cd8e28':'#c5c88819');
    }
  }
  function landTrail(ctx,state,p){
    const path=new Path2D();
    state.roads?.forEach((road,i)=>{
      if(road)path.rect((i%columns)*tile,Math.floor(i/columns)*tile,tile,tile);
    });
    ctx.save();
    ctx.fillStyle=p.trail;
    ctx.shadowColor=p.trail;
    ctx.shadowBlur=9;
    ctx.fill(path);
    ctx.shadowBlur=0;
    ctx.clip(path);
    if(state.map==='Lost Temple'){
      ctx.strokeStyle='#483f382e';
      for(let row=0;row<height/11;row++){
        const y=row*11;
        for(let x=row%2?-11:0;x<width;x+=22)ctx.strokeRect(x,y,22,11);
      }
    }else{
      for(let i=0;i<850;i++){
        const x=noise(i,17,29)*width,y=noise(30,i,41)*height;
        const index=Math.floor(y/tile)*columns+Math.floor(x/tile);
        if(state.roads?.[index])fill(ctx,x,y,2+noise(i,52,63)*4,1,i%2?'#31251e35':'#f5dbab41');
      }
    }
    ctx.restore();
  }
  function waterTile(ctx,tiles,i,x,y,p){
    const col=i%columns;
    fill(ctx,x,y,tile,tile,p.water);
    // Highlight only coast-facing edges, so adjacent water stays continuous.
    if(col===0||tiles[i-1]!==3)fill(ctx,x,y,3,tile,'#9cc3af7a');
    if(col===columns-1||tiles[i+1]!==3)fill(ctx,x+29,y,3,tile,'#1e5366ad');
    if(tiles[i-columns]!==3)fill(ctx,x,y,tile,2,'#a6cbb37d');
    if(tiles[i+columns]!==3)fill(ctx,x,y+29,tile,3,'#a6cbb37d');
    for(let n=0;n<3;n++){
      const u=noise(x,y,n),v=noise(y,x,n+10);
      fill(ctx,x+4+u*12,y+4+v*24,7+u*6,1,n%2?'#d2ece66e':'#183e563b');
    }
  }
  function raisedObstacle(ctx,x,y,variation,p,map){
    if(map==='Desert Canyon'||map==='Frozen Fortress'){
      const h=6+variation*9;
      poly(ctx,'#14201e59',[x+5,y+8,x+30,y+9,x+36,y+25,x+27,y+32,x+4,y+27]);
      poly(ctx,p.front,[x+1,y+22,x+6,y+6-h,x+18,y+3-h,x+30,y+12-h,x+31,y+24,x+24,y+30,x+8,y+28]);
      poly(ctx,p.wall,[x+3,y+17-h,x+6,y+6-h,x+18,y+3-h,x+30,y+12-h,x+23,y+21-h,x+10,y+22-h]);
      poly(ctx,'#ffffff30',[x+6,y+6-h,x+18,y+3-h,x+16,y+12-h,x+10,y+22-h,x+3,y+17-h]);
      return;
    }
    const height=8+Math.floor(variation*9);
    block(ctx,x+1,y+5,30,26,height,p.wall,p.front);
    fill(ctx,x+5,y+9-height,22,2,'#faf8e350');
    fill(ctx,x+5,y+22-height,22,2,'#141d2636');
    if(map==='Lost Temple'){
      block(ctx,x+9,y+7,14,12,height+5,'#baa986','#77664e');
    }else{
      fill(ctx,x+4,y+27,24,3,'#17282467');
    }
  }
  function drawMap(surface,foliage,state){
    const p=palettes[state.map]??palettes['Forest Valley'];
    const ctx=surface.getContext('2d'),trees=foliage.getContext('2d');
    trees.clearRect(0,0,width,height);
    groundTexture(ctx,p,state.map);
    landTrail(ctx,state,p);
    for(let i=0;i<state.tiles.length;i++){
      const x=(i%columns)*tile,y=Math.floor(i/columns)*tile;
      const type=state.tiles[i],variation=noise(x,y,0);
      if(type===3){
        waterTile(ctx,state.tiles,i,x,y,p);
      }else if(type===5){
        fill(ctx,x,y,tile,tile,p.light);
        poly(ctx,'#e1f4fb9a',[x+2,y+28,x+12,y+12,x+18,y+15,x+29,y+3,x+19,y+17,x+13,y+15]);
      }else if(type===4){
        oval(ctx,x+16,y+20,15,10,'#2b4b384d');
        tree(trees,x+9,y+17,.78+variation*.28,p,state.map);
        tree(trees,x+24,y+28,.81+variation*.23,p,state.map);
      }else if(type===0&&!state.roads?.[i]&&variation>.38){
        for(let n=0;n<5;n++){
          const u=noise(x,y,n+2),v=noise(y,x,n+14);
          fill(ctx,x+u*29,y+v*30,1+u*4,1,n%2?'#15262235':'#f4e9bd43');
        }
      }
    }
    for(let i=0;i<state.tiles.length;i++){
      if(state.tiles[i]!==2)continue;
      const x=(i%columns)*tile,y=Math.floor(i/columns)*tile;
      raisedObstacle(ctx,x,y,noise(x,y,0),p,state.map);
    }
    ctx.strokeStyle='#e4e7cd48';
    ctx.strokeRect(.5,.5,width-1,height-1);
  }
  function brickImage(){
    const canvas=layer(40,40),ctx=canvas.getContext('2d');
    block(ctx,5,8,30,26,8,'#a97555','#653e35');
    fill(ctx,6,17,28,2,'#59372d72');
    fill(ctx,15,5,2,10,'#57392e80');
    fill(ctx,25,20,2,13,'#e0ad874e');
    return canvas;
  }
  function tankImage(team,dir){
    const canvas=layer(58,58),ctx=canvas.getContext('2d'),c=teams[team];
    ctx.translate(29,29);
    ctx.rotate(dir*Math.PI/2);
    fill(ctx,-15,-13,32,29,'#12201fa0');
    for(const x of [-14,8]){
      fill(ctx,x,-15,6,30,'#172224');
      for(let y=-12;y<14;y+=5)fill(ctx,x+1,y,4,2,'#677171');
    }
    block(ctx,-9,-12,18,24,2,c.fill,c.dark);
    fill(ctx,-6,-19,4,12,c.dark);
    fill(ctx,-5,-22,4,15,c.edge);
    block(ctx,-6,-7,12,14,2,c.fill,c.dark);
    fill(ctx,-4,-7,8,2,c.edge);
    fill(ctx,2,1,4,4,c.dark);
    return canvas;
  }
  function hqImage(team){
    const canvas=layer(70,70),ctx=canvas.getContext('2d'),c=teams[team];
    block(ctx,13,23,44,37,5,'#626c61','#323d34');
    block(ctx,19,25,32,28,11,c.fill,c.dark);
    block(ctx,26,24,18,17,14,c.edge,c.dark);
    fill(ctx,24,45,22,4,'#182832');
    for(const x of [17,50])fill(ctx,x,46,3,5,c.edge);
    return canvas;
  }
  function create(canvas){
    canvas.width=width;
    canvas.height=height;
    const ctx=canvas.getContext('2d',{alpha:false});
    const ground=layer(width,height),trees=layer(width,height);
    const tankSprites=teams.map((_,team)=>axes.map((_,dir)=>tankImage(team,dir)));
    const hqs=teams.map((_,team)=>hqImage(team));
    const brick=brickImage();
    let cachedMap='',cachedKey='',bricks=[];
    function ring(x,y,r,color){
      ctx.beginPath();
      ctx.arc(x,y,r,0,Math.PI*2);
      ctx.strokeStyle=color;
      ctx.stroke();
    }
    function draw(state,position,now){
      const key=state.terrainKey??state.map;
      if(state.map!==cachedMap){
        drawMap(ground,trees,state);
        cachedMap=state.map;
      }
      if(key!==cachedKey){
        bricks=[];
        for(let i=0;i<state.tiles.length;i++){
          if(state.tiles[i]===1)bricks.push([(i%columns)*tile-4,Math.floor(i/columns)*tile-4]);
        }
        cachedKey=key;
      }
      ctx.drawImage(ground,0,0);
      const zone=state.relay;
      if(zone){
        const color=zone.contested?'#fff0cc':zone.team===0?'#66cbff':zone.team===1?'#ff987e':'#ffce73';
        ctx.save();
        ctx.globalAlpha=.18;
        ctx.fillStyle=color;
        ctx.beginPath();ctx.arc(zone.x,zone.y,zone.radius,0,Math.PI*2);ctx.fill();
        ctx.globalAlpha=1;
        ctx.lineWidth=3;
        ring(zone.x,zone.y,zone.radius,color);
        ctx.lineWidth=4;
        ctx.beginPath();ctx.arc(zone.x,zone.y,zone.radius+4,-Math.PI/2,(-.5+2*zone.progress/100)*Math.PI);
        ctx.strokeStyle=color;ctx.stroke();
        ctx.textAlign='center';ctx.font='bold 19px sans-serif';ctx.fillText('◆',zone.x,zone.y+7);
        ctx.restore();
      }
      for(const [x,y] of bricks)ctx.drawImage(brick,x,y);
      for(let i=0;i<2;i++){
        const {x,y}=bases[i];
        if(state.bases[i]>0){
          ctx.drawImage(hqs[i],x-35,y-37);
          if(state.fort[i]>now)ring(x,y,30,'#ffe890');
        }
      }
      for(const item of state.items){
        const color=pickupColors[item.kind]??'#f5df95';
        const y=item.y+Math.sin(now/180)*2;
        poly(ctx,'#15232de0',[item.x,y-9,item.x+9,y,item.x,y+9,item.x-9,y]);
        poly(ctx,color,[item.x,y-5,item.x+5,y,item.x,y+5,item.x-5,y]);
      }
      const units=[...position.players,...position.bots];
      for(let i=0;i<units.length;i++){
        const unit=units[i];
        if(unit.dead)continue;
        const team=unit.bot?unit.team:i,c=teams[team];
        const sprite=tankSprites[team][unit.dir];
        const size=unit.bot?46:58;
        ctx.drawImage(sprite,unit.x-size/2,unit.y-size/2,size,size);
        if(unit.shield>now)ring(unit.x,unit.y,18,c.edge);
        fill(ctx,unit.x-11,unit.y+19,22,3,'#102023cf');
        fill(ctx,unit.x-11,unit.y+19,22*unit.hp/(unit.bot?1:2),3,c.edge);
      }
      ctx.globalAlpha=.91;
      ctx.drawImage(trees,0,0);
      ctx.globalAlpha=1;
      ctx.lineWidth=2;
      for(const shot of state.bullets){
        const [dx,dy]=axes[shot.dir],advance=Math.min(10,Math.max(0,now-state.now)*.45);
        const x=shot.x+dx*advance,y=shot.y+dy*advance;
        ctx.beginPath();
        ctx.moveTo(x-dx*9,y-dy*9);
        ctx.lineTo(x,y);
        ctx.strokeStyle='#f9ac63';
        ctx.stroke();
        fill(ctx,x-2,y-2,4,4,'#fff0be');
      }
      for(const fx of state.fx){
        const life=(fx.until-now)/300;
        if(life<=0)continue;
        ctx.globalAlpha=Math.min(1,life);
        ring(fx.x,fx.y,4+(1-life)*17,'#ffc47e');
        ctx.globalAlpha=1;
      }
      for(const breach of state.breaches??[]){
        if(!breach||breach.until<=now)continue;
        const pulse=.5+.5*Math.sin((breach.until-now)/130);
        ctx.globalAlpha=.65+.35*pulse;
        ring(breach.x,breach.y,12+4*pulse,'#ffe4a5');
        ctx.globalAlpha=1;
      }
      const me=position.players[state.you];
      if(me&&!me.dead&&state.code!=='PREVIEW'){
        poly(ctx,teams[state.you].edge,[me.x,me.y-21,me.x-4,me.y-26,me.x+4,me.y-26]);
      }
    }
    return {draw};
  }
  root.TankRender={create};
})(globalThis);
