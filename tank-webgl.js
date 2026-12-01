(function(root){
  const cols=26,tileSize=32;
  const axes=[[0,-1],[1,0],[0,1],[-1,0]];
  const themes={
    'Forest Valley':{grass:'#617c58',road:'#9c8059',wall:'#8b9c86',leaf:'#527444',water:'#377987'},
    'Lost Temple':{grass:'#726b55',road:'#b39d77',wall:'#b8a88a',leaf:'#718551',water:'#477d8b'},
    'Desert Canyon':{grass:'#ab7951',road:'#d2ad75',wall:'#ca9c6a',leaf:'#69865a',water:'#527983'},
    'River Kingdom':{grass:'#5e775c',road:'#a58b66',wall:'#929b8c',leaf:'#607d4c',water:'#3a7c98'},
    'Frozen Fortress':{grass:'#91afb6',road:'#a6bcca',wall:'#c3d5d8',leaf:'#638491',water:'#537b9b'}
  };
  const blue='#4aabf3',red='#f07a53',steel='#485962',brick='#b47855';
  const cooldownColors={repair:'#83ec91',shield:'#8bd7ff',speed:'#f6d48b',fortify:'#e3bc6f'};
  const colorCache=new Map();
  function color(hex,light){
    const key=hex+':'+light;
    if(!colorCache.has(key)){
      const n=parseInt(hex.slice(1),16);
      colorCache.set(key,[(n>>16&255)*light/255,(n>>8&255)*light/255,(n&255)*light/255]);
    }
    return colorCache.get(key);
  }
  function mesh(capacity=4096){
    let values=new Float32Array(capacity*6),length=0;
    return {
      vertex(x,h,z,c){
        if(length+6>values.length){
          const expanded=new Float32Array(values.length*2);
          expanded.set(values);
          values=expanded;
        }
        values[length++]=x;
        values[length++]=h;
        values[length++]=z;
        values[length++]=c[0];
        values[length++]=c[1];
        values[length++]=c[2];
      },
      clear(){length=0},
      get count(){return length/6},
      get values(){return values.subarray(0,length)}
    };
  }
  function quad(m,a,b,c,d,paint){
    for(const v of [a,b,c,a,c,d])m.vertex(v[0],v[1],v[2],paint);
  }
  function floor(m,x,z,w,d,h,paint){
    quad(m,[x,h,z],[x+w,h,z],[x+w,h,z+d],[x,h,z+d],paint);
  }
  function solid(m,x,z,bottom,w,d,height,hex,dir=0){
    const [dx,dz]=axes[dir];
    const point=(a,b,h)=>[x-dz*a+dx*b,bottom+h,z+dx*a+dz*b];
    const a=point(-w/2,-d/2,0),b=point(w/2,-d/2,0),c=point(w/2,d/2,0),d0=point(-w/2,d/2,0);
    const p=point(-w/2,-d/2,height),q=point(w/2,-d/2,height),r=point(w/2,d/2,height),s=point(-w/2,d/2,height);
    quad(m,p,q,r,s,color(hex,1.08));
    quad(m,a,b,q,p,color(hex,.77));
    quad(m,b,c,r,q,color(hex,.61));
    quad(m,c,d0,s,r,color(hex,.70));
    quad(m,d0,a,p,s,color(hex,.86));
  }
  function peak(m,x,z,bottom,radius,height,hex){
    const base=[[x-radius,bottom,z-radius],[x+radius,bottom,z-radius],
      [x+radius,bottom,z+radius],[x-radius,bottom,z+radius]];
    const apex=[x-2,bottom+height,z-3],lights=[.81,.56,.90,1.08];
    for(let i=0;i<4;i++){
      const paint=color(hex,lights[i]);
      for(const v of [base[i],base[(i+1)%4],apex])m.vertex(v[0],v[1],v[2],paint);
    }
  }
  function random(i,n){
    const hash=Math.imul(i+31,1597334677)^Math.imul(n+7,3812015801);
    return ((hash^(hash>>>13))>>>0)%1024/1024;
  }
  function buildTerrain(m,state){
    const palette=themes[state.map]??themes['Forest Valley'];
    const snow=state.map==='Frozen Fortress',desert=state.map==='Desert Canyon';
    const temple=state.map==='Lost Temple';
    m.clear();
    solid(m,416,320,-15,842,650,14,'#465a54');
    for(let i=0;i<state.tiles.length;i++){
      const col=i%cols,x=col*tileSize,z=Math.floor(i/cols)*tileSize,tile=state.tiles[i];
      const road=state.roads?.[i];
      const paint=tile===3?palette.water:tile===5?'#b4d1d7':road?palette.road:palette.grass;
      // A small palette variation gives texture without a checkerboard grid.
      floor(m,x,z,tileSize,tileSize,0,color(paint,.96+Math.floor(random(i,0)*6)*.012));
      if(tile===3){
        if(col===0||state.tiles[i-1]!==3)floor(m,x,z,2,32,.07,color('#95b9a6',1));
        if(state.tiles[i-cols]!==3)floor(m,x,z,32,2,.07,color('#95b9a6',1));
        for(let k=0;k<3;k++)floor(m,x+4+random(i,k+3)*14,z+4+k*9,6+k,1,.07,color('#72b3bc',.9));
      }else if(tile===2){
        floor(m,x+4,z+8,27,24,.06,color(palette.grass,.72));
        const h=13+Math.floor(random(i,3)*6);
        if(desert||snow){
          solid(m,x+16,z+16,0,28,27,h*.62,palette.wall);
          peak(m,x+16,z+16,h*.62,13,h*.6,snow?'#dae9e7':palette.wall);
        }else{
          solid(m,x+16,z+16,0,30,29,h,palette.wall);
          solid(m,x+16,z+16,h,temple?16:24,temple?16:23,temple?7:2,palette.wall);
        }
      }else if(tile===4){
        for(let k=0;k<2;k++){
          const tx=x+8+k*15,tz=z+10+random(i,k+4)*12;
          floor(m,tx-5,tz-4,14,11,.08,color(palette.grass,.64));
          solid(m,tx,tz,0,4,4,9,'#665645');
          if(desert){
            solid(m,tx,tz,0,6,5,20,palette.leaf);
            solid(m,tx+5,tz,7,8,4,3,palette.leaf);
            solid(m,tx+8,tz,9,3,4,6,palette.leaf);
          }else{
            peak(m,tx,tz,6,10,17,palette.leaf);
            peak(m,tx,tz,13,7,15,snow?'#cfdfdb':palette.leaf);
          }
        }
      }else{
        for(let k=0;k<5;k++){
          floor(m,x+2+random(i,k+6)*25,z+2+random(i,k+15)*26,k%2?2:4,1,.06,color(paint,k%2?.84:1.17));
        }
      }
    }
  }
  function buildBricks(m,tiles){
    m.clear();
    for(let i=0;i<tiles.length;i++){
      if(tiles[i]!==1)continue;
      const x=i%cols*32+16,z=Math.floor(i/cols)*32+16;
      solid(m,x,z,0,29,27,6,'#704b3d');
      for(const span of [-7.5,7.5])solid(m,x+span,z,6,13.8,26,5,brick);
    }
  }
  function buildActors(m,state,position,now){
    m.clear();
    for(let i=0;i<2;i++){
      if(state.bases[i]<=0)continue;
      const z=i?592:48,team=i?red:blue;
      floor(m,394,z-19,48,42,.09,color('#253c40',1));
      solid(m,416,z,0,44,38,7,steel);
      solid(m,416,z,7,35,31,11,team);
      solid(m,416,z,18,21,18,8,'#b5c1bb');
      solid(m,416,z,26,10,10,2,team);
      if(state.fort[i]>now)solid(m,416,z,28,14,2,3,'#ffdf86');
    }
    for(const item of state.items){
      solid(m,item.x,item.y,4+Math.sin(now/180)*2,9,9,7,cooldownColors[item.kind]??'#e7b462');
    }
    for(const [index,unit] of [...position.players,...position.bots].entries()){
      if(unit.dead)continue;
      const team=(unit.bot?unit.team:index)?red:blue;
      const [dx,dz]=axes[unit.dir];
      const x=unit.x,z=unit.y,ratio=unit.bot?.8:1;
      floor(m,x-12,z-11,27,26,.12,color('#2d423e',1));
      for(const offset of [-9,9]){
        solid(m,x-dz*offset*ratio,z+dx*offset*ratio,1,5*ratio,24*ratio,5,'#323d43',unit.dir);
      }
      solid(m,x,z,4,17*ratio,21*ratio,7,team,unit.dir);
      solid(m,x,z,11,11*ratio,11*ratio,5,team,unit.dir);
      solid(m,x+dx*10*ratio,z+dz*10*ratio,13,4*ratio,15*ratio,3,'#b4c8c6',unit.dir);
      const barZ=z+19,health=unit.hp/(unit.bot?1:2);
      floor(m,x-10,barZ,20,2.5,11,color('#18242a',1));
      floor(m,x-10,barZ,20*health,2.5,11.15,color(team,1.14));
      if(unit.shield>now)floor(m,x-12,z+14,24,2,.24,color('#bbf4ff',1));
      if(index===state.you&&state.code!=='PREVIEW')peak(m,x,z-4,29,4,5,'#fff1a5');
    }
    for(const shot of state.bullets){
      const [dx,dz]=axes[shot.dir],distance=Math.min(10,Math.max(0,now-state.now)*.45);
      solid(m,shot.x+dx*distance,shot.y+dz*distance,8,3,9,3,'#ffd777',shot.dir);
    }
    for(const impact of state.fx){
      const life=(impact.until-now)/300;
      if(life>0)peak(m,impact.x,impact.y,3,7+5*(1-life),6+9*life,life>.55?'#ffe1a1':'#b87447');
    }
  }
  function shader(gl,type,source){
    const handle=gl.createShader(type);
    gl.shaderSource(handle,source);
    gl.compileShader(handle);
    if(!gl.getShaderParameter(handle,gl.COMPILE_STATUS)){
      const message=gl.getShaderInfoLog(handle);
      gl.deleteShader(handle);
      throw new Error(message);
    }
    return handle;
  }
  function makeProgram(gl){
    const vs=shader(gl,gl.VERTEX_SHADER,`#version 300 es
      layout(location=0) in vec3 point;
      layout(location=1) in vec3 tint;
      out vec3 painted;
      void main(){
        gl_Position=vec4((point.x-416.0)/443.0,
          (314.0-point.z+point.y*0.74)/346.0,
          -(point.y+point.z*0.74)/740.0,1.0);
        painted=tint;
      }`);
    const fs=shader(gl,gl.FRAGMENT_SHADER,`#version 300 es
      precision mediump float;
      in vec3 painted;
      out vec4 pixel;
      void main(){pixel=vec4(painted,1.0);}
    `);
    const program=gl.createProgram();
    gl.attachShader(program,vs);
    gl.attachShader(program,fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program));
    return program;
  }
  function create(canvas){
    const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,stencil:false,powerPreference:'high-performance'});
    if(!gl)return null;
    const program=makeProgram(gl);
    const queue=[gl.createBuffer(),gl.createBuffer(),gl.createBuffer()];
    const [ground,bricks,actors]=[mesh(24000),mesh(),mesh()];
    let map='',terrainKey='',actorCapacity=0;
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(.095,.131,.16,1);

    function upload(buffer,geometry,usage){
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.bufferData(gl.ARRAY_BUFFER,geometry.values,usage);
    }
    function render(buffer,geometry){
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.vertexAttribPointer(0,3,gl.FLOAT,false,24,0);
      gl.vertexAttribPointer(1,3,gl.FLOAT,false,24,12);
      gl.drawArrays(gl.TRIANGLES,0,geometry.count);
    }
    function draw(state,position,now){
      if(gl.isContextLost())return false;
      if(state.map!==map){
        buildTerrain(ground,state);
        upload(queue[0],ground,gl.STATIC_DRAW);
        map=state.map;
      }
      const key=state.terrainKey??state.map;
      if(key!==terrainKey){
        buildBricks(bricks,state.tiles);
        upload(queue[1],bricks,gl.STATIC_DRAW);
        terrainKey=key;
      }
      buildActors(actors,state,position,now);
      const vertices=actors.values;
      gl.bindBuffer(gl.ARRAY_BUFFER,queue[2]);
      if(vertices.byteLength>actorCapacity){
        actorCapacity=Math.max(65536,vertices.byteLength*2);
        gl.bufferData(gl.ARRAY_BUFFER,actorCapacity,gl.DYNAMIC_DRAW);
      }
      if(vertices.length)gl.bufferSubData(gl.ARRAY_BUFFER,0,vertices);
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.useProgram(program);
      gl.enableVertexAttribArray(0);
      gl.enableVertexAttribArray(1);
      render(queue[0],ground);
      render(queue[1],bricks);
      render(queue[2],actors);
      return true;
    }
    return {draw};
  }
  root.TankWebGL={create};
})(globalThis);
