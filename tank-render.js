(function(root){
  const width=832,height=640,tile=32,columns=26;
  const palettes={
    'Forest Valley':{floor:'#546444',light:'#698258',trail:'#83694f',wall:'#69776a',front:'#3b473b',leaf:'#496439',water:'#326b73'},
    'Lost Temple':{floor:'#766d61',light:'#92826d',trail:'#a18a66',wall:'#b0a286',front:'#665644',leaf:'#5a6948',water:'#417077'},
    'Desert Canyon':{floor:'#a2734f',light:'#b9895e',trail:'#c5a06f',wall:'#be946c',front:'#744e3e',leaf:'#687348',water:'#527c73'},
    'River Kingdom':{floor:'#516957',light:'#687e62',trail:'#887557',wall:'#85887b',front:'#4c5048',leaf:'#48674a',water:'#2f667d'},
    'Frozen Fortress':{floor:'#879ca5',light:'#b3c6ca',trail:'#7f99a5',wall:'#b1c4ce',front:'#5b7384',leaf:'#5b7c82',water:'#496c83'}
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
  function tree(ctx,x,y,size,p){
    fill(ctx,x-2,y-8,4,12,'#453d30');
    poly(ctx,'#192d2f86',[x-11*size,y,x+14*size,y,x+22*size,y-6,x+8*size,y-11]);
    poly(ctx,'#263c38',[x,y-27*size,x+12*size,y-5*size,x+2,y,x-12*size,y-5*size]);
    poly(ctx,p.leaf,[x,y-28*size,x+8*size,y-9*size,x,y-4*size,x-9*size,y-8*size]);
    poly(ctx,'#ffffff24',[x,y-26*size,x,y-10*size,x-9*size,y-8*size]);
  }
  function layer(w,h){
    const canvas=document.createElement('canvas');
    canvas.width=w;
    canvas.height=h;
    return canvas;
  }
  function drawMap(surface,foliage,state){
    const p=palettes[state.map]??palettes['Forest Valley'];
    const ctx=surface.getContext('2d'),trees=foliage.getContext('2d');
    trees.clearRect(0,0,width,height);
    fill(ctx,0,0,width,height,p.floor);
    for(let i=0;i<state.tiles.length;i++){
      const x=(i%columns)*tile,y=Math.floor(i/columns)*tile;
      const type=state.tiles[i],road=state.roads?.[i];
      fill(ctx,x,y,32,32,type===3?p.water:road?p.trail:type===5?p.light:p.floor);
      for(let dot=0;dot<7;dot++){
        const u=noise(x,y,dot),v=noise(y,x,dot+11);
        fill(ctx,x+u*30,y+v*30,road?3:2,1,dot%2?'#ffffff16':'#07151a20');
      }
      if(type===3){
        fill(ctx,x+4,y+7,22,1,'#a3d4d63b');
        fill(ctx,x+11,y+22,18,1,'#a3d4d63b');
      }else if(type===5){
        poly(ctx,'#deedf24d',[x+2,y+26,x+20,y+3,x+21,y+3,x+10,y+23]);
      }
    }
    for(let i=0;i<state.tiles.length;i++){
      const x=(i%columns)*tile,y=Math.floor(i/columns)*tile;
      const type=state.tiles[i],variation=noise(x,y,0);
      if(type===2){
        const height=8+Math.floor(variation*9);
        block(ctx,x+1,y+5,30,26,height,p.wall,p.front);
        fill(ctx,x+6,y+10-height,20,2,'#faf8e328');
        fill(ctx,x+6,y+21-height,20,2,'#141d2632');
      }else if(type===4){
        tree(trees,x+9,y+16,.78+variation*.28,p);
        tree(trees,x+24,y+27,.81+variation*.23,p);
      }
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
      for(const [x,y] of bricks)ctx.drawImage(brick,x,y);
      for(let i=0;i<2;i++){
        const y=i?592:48;
        if(state.bases[i]>0){
          ctx.drawImage(hqs[i],381,y-37);
          if(state.fort[i]>now)ring(416,y,30,'#ffe890');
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
      const me=position.players[state.you];
      if(me&&!me.dead&&state.code!=='PREVIEW'){
        poly(ctx,teams[state.you].edge,[me.x,me.y-21,me.x-4,me.y-26,me.x+4,me.y-26]);
      }
    }
    return {draw};
  }
  root.TankRender={create};
})(globalThis);
