
import * as T from '/tank-three.module.js';
const W=26,H=20,S=32, arena=document.querySelector('.arena'), canvas=document.getElementById('canvas');
let renderer;
try{renderer=new T.WebGLRenderer({antialias:true,alpha:false});}catch(e){console.warn(e);throw e}
renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));renderer.shadowMap.enabled=true;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
const view=renderer.domElement;view.style.cssText='width:100%;height:auto;aspect-ratio:832/640;display:block;object-fit:contain';arena.insertBefore(view,canvas);canvas.style.display='none';
const toggle=document.createElement('button');toggle.textContent='3D / 2D';document.getElementById('leave').after(toggle);let enabled=true;toggle.onclick=()=>{enabled=!enabled;view.style.display=enabled?'block':'none';canvas.style.display=enabled?'none':'block';toggle.blur()};
const scene=new T.Scene();scene.background=new T.Color(0x253843);
const camera=new T.OrthographicCamera(-470,470,360,-360,1,3000);camera.position.set(0,1080,680);camera.lookAt(0,0,0);
scene.add(new T.HemisphereLight(0xe1f0ff,0x806448,1.65));const sun=new T.DirectionalLight(0xffe1b5,2.6);sun.position.set(-420,850,-300);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-570,right:570,top:570,bottom:-570,near:10,far:1800});sun.shadow.bias=-.0004;sun.shadow.normalBias=1.2;scene.add(sun);
const materials=new Map(), geos=new Map();
function mat(c){if(!materials.has(c))materials.set(c,new T.MeshStandardMaterial({color:c,roughness:.82,flatShading:true}));return materials.get(c)}
function geo(type,a,b,c){let key=[type,a,b,c].join();if(!geos.has(key))geos.set(key,type==='box'?new T.BoxGeometry(a,b,c):type==='cone'?new T.ConeGeometry(a,b,c||7):type==='cyl'?new T.CylinderGeometry(a,a,b,c||10):new T.IcosahedronGeometry(a,b||0));return geos.get(key)}
function mesh(g,type,color,a,b,c,x=0,y=0,z=0){let m=new T.Mesh(geo(type,a,b,c),mat(color));m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;g.add(m);return m}
function box(g,c,w,h,d,x,y,z){return mesh(g,'box',c,w,h,d,x,y,z)}
const ground=new T.Group(), units=new T.Group(), dynamic=new T.Group();scene.add(ground,units,dynamic);
function clear(g){for(let child of [...g.children]){child.traverse(m=>{if(m.userData.ownedMaterial)m.material.dispose();if(m.isInstancedMesh)m.dispose()});g.remove(child)}}
function batchGround(){ground.updateMatrixWorld(true);let groups=new Map();ground.traverse(m=>{if(!m.isMesh||m.isInstancedMesh||Array.isArray(m.material))return;let key=m.geometry.uuid+'|'+m.material.uuid+'|'+m.castShadow+'|'+m.receiveShadow;let a=groups.get(key)||[];a.push(m);groups.set(key,a)});for(let a of groups.values()){if(a.length<3)continue;let first=a[0],im=new T.InstancedMesh(first.geometry,first.material,a.length);im.castShadow=first.castShadow;im.receiveShadow=first.receiveShadow;for(let i=0;i<a.length;i++){im.setMatrixAt(i,a[i].matrixWorld);a[i].removeFromParent()}im.instanceMatrix.needsUpdate=true;im.computeBoundingSphere();ground.add(im)}}

let terrainKey='', tanks=[], bases=[], labels=[], last=performance.now(),shadowTime=0;
const themes=[[0x71954a,0xc3a16a,0xa36e43,0x387944],[0x789259,0xc5b99c,0xa99679,0x36775c],[0xd8b576,0xe9ce92,0xad7349,0x7e9252],[0x72a16a,0xc6ae77,0xa97b54,0x32855b],[0xc3dce6,0xdce8ea,0x879ba9,0x477682]];
const names=["Forest Valley","Lost Temple","Desert Canyon","River Kingdom","Frozen Fortress"];
function rand(x,y,n=0){let v=Math.sin(x*127.1+y*311.7+n*91.7)*43758.5453;return v-Math.floor(v)}
function tree(g,x,z,c,scale=1){let p=new T.Group();p.position.set(x,0,z);p.scale.setScalar(scale);g.add(p);let bark=0x795638;mesh(p,'cyl',bark,3.4,18,7,0,9,0);let pine=rand(x,z)>.42;if(pine){for(let i=0;i<3;i++){let m=mesh(p,'cone',new T.Color(c).multiplyScalar(.8+i*.22).getHex(),15-i*3,23,9,0,17+i*9,0);m.rotation.y=i*.8}}else{for(let i=0;i<5;i++){let a=i*2.4;let m=mesh(p,'rock',new T.Color(c).multiplyScalar(.8+i*.1).getHex(),12,1,0,Math.cos(a)*6,22+i*2,Math.sin(a)*6);m.scale.set(1.15,.85,1.05)}}return p}
function ruin(g,x,z,kind){let p=new T.Group();p.position.set(x,0,z);g.add(p);let stone=0xa99c83;box(p,0x716b5f,36,4,36,0,2,0);box(p,stone,30,4,30,0,6,0);for(let dx of [-11,11]){box(p,stone,7,30,9,dx,23,0);box(p,0xc6b99f,10,4,13,dx,39,0);box(p,0x827d68,10,4,13,dx,10,0)}if(kind===0){box(p,stone,32,8,14,0,44,0);box(p,0xc6b99f,36,4,17,0,50,0)}else{box(p,stone,12,8,14,-10,44,0)}return p}
function terrain(s){
 let key=s.map+'|'+s.tiles.join('');if(key===terrainKey)return;terrainKey=key;clear(ground);
 let [grass,dirt,brick,green]=themes[Math.max(0,names.indexOf(s.map))], winter=s.map==='Frozen Fortress', desert=s.map==='Desert Canyon', temple=s.map==='Lost Temple', forest=s.map==='Forest Valley';
 // Continuous painted terrain: no visible square-grid seams. Gameplay coordinates stay unchanged.
 const tex=document.createElement('canvas');tex.width=1024;tex.height=788;const g=tex.getContext('2d');const sx=1024/832,sz=788/640;
 const color=(n)=>'#'+new T.Color(n).getHexString();g.fillStyle=color(grass);g.fillRect(0,0,1024,788);
 function patch(x,z,r,c,a){let grad=g.createRadialGradient(x*sx,z*sz,0,x*sx,z*sz,r*sx);grad.addColorStop(0,c);grad.addColorStop(1,c+'00');g.globalAlpha=a;g.fillStyle=grad;g.fillRect((x-r)*sx,(z-r)*sz,2*r*sx,2*r*sz);g.globalAlpha=1}
 for(let j=0;j<170;j++){let x=rand(j,10)*832,z=rand(j,11)*640;patch(x,z,24+rand(j,12)*55,color(rand(j,13)>.5?dirt:green),.22)}
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){let v=s.tiles[y*W+x],xx=x*32+16,zz=y*32+16;if(v===0||v===5){let lane=x<3||x>22||y<3||y>16;patch(xx,zz,lane?39:25,color(dirt),lane?.75:.38)}else if(v===4)patch(xx,zz,27,color(green),.75)}
 g.save();g.scale(sx,sz);g.lineCap='round';g.lineJoin='round';for(let side of [0,1]){g.beginPath();let x=side?780:52;g.moveTo(x,0);g.bezierCurveTo(x+(side?-20:20),170,x+(side?18:-18),410,x,640);g.strokeStyle=color(dirt);g.globalAlpha=.58;g.lineWidth=58;g.stroke();g.globalAlpha=.3;g.strokeStyle='#ead5a0';g.lineWidth=34;g.stroke()}g.restore();
 for(let j=0;j<1800;j++){let x=rand(j,17)*1024,y=rand(j,18)*788;g.fillStyle=rand(j,19)>.5?'#ffffff0b':'#34291c13';g.fillRect(x,y,1+rand(j,20)*3,1+rand(j,21)*2)}
 let map=new T.CanvasTexture(tex);map.colorSpace=T.SRGBColorSpace;map.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),8);if(ground.userData.texture)ground.userData.texture.dispose();ground.userData.texture=map;
 box(ground,temple?0x504657:0x5e5c4e,866,28,674,0,-17,0);let floor=box(ground,0xffffff,832,5,640,0,-3,0);floor.material=new T.MeshStandardMaterial({map,roughness:1});floor.userData.ownedMaterial=true;floor.castShadow=false;
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){let v=s.tiles[y*W+x],xx=x*32+16-416,z=y*32+16-320,r=rand(x,y);
 if(v===1){let base=box(ground,new T.Color(brick).multiplyScalar(.72).getHex(),31,4,31,xx,2,z);for(let row=0;row<3;row++)for(let j=0;j<2;j++){let col=new T.Color(brick).multiplyScalar(.85+rand(x,y,row*2+j)*.35).getHex();let m=box(ground,col,15,7.4,29,xx+(j-.5)*15,7+row*8,z);m.rotation.y=(rand(x,y,row+j)-.5)*.025}box(ground,new T.Color(brick).multiplyScalar(1.16).getHex(),31,3,31,xx,27,z)}
 else if(v===2){let col=temple?0xb9aa8d:desert?0xc28c57:winter?0x9aafba:0x969d92;let m=mesh(ground,'rock',col,20,1,0,xx,13,z);m.scale.set(.84,desert?1.25:.84,.84);m.rotation.y=r*6;box(ground,new T.Color(col).multiplyScalar(.76).getHex(),29,4,29,xx,2,z)}
 else if(v===3){let m=box(ground,0x398fa5,32.2,1,32.2,xx,.4,z);m.material=mat(0x398fa5);m.castShadow=false;for(let j=0;j<2;j++){let w=box(ground,0x8ec8cd,8+rand(x,y,j)*14,.2,1,xx+(j?4:-4),1,z+(j?7:-7));w.castShadow=false}}
 else if(v===4){if(temple){for(let j=0;j<5;j++){let m=mesh(ground,'rock',new T.Color(green).multiplyScalar(.8+j*.09).getHex(),9,0,0,xx+(rand(x,y,j+8)-.5)*22,6,z+(rand(y,x,j+8)-.5)*22);m.scale.set(1.1,.75,.8)}}else{tree(ground,xx-7,z-6,green,.85+r*.25);tree(ground,xx+8,z+7,green,.65+r*.22)}}
 else if(v===5){let m=box(ground,0xbce3ed,31.9,.6,31.9,xx,.2,z);m.castShadow=false}
 else if(r>.7){for(let j=0;j<2;j++){let m=mesh(ground,'rock',winter?0xe1e9e8:0xa5a28d,1.8+rand(x,y,j)*2.5,0,0,xx+(rand(x,y,j+4)-.5)*23,1.4,z+(rand(y,x,j+4)-.5)*23);m.scale.y=.55;m.castShadow=false}}
 }
 // Scenic border outside playable arena: cliffs, irregular boulders, forest clusters.
 for(let x=-450;x<=450;x+=28)for(let z of [-348,348]){let m=mesh(ground,'rock',temple?0x8d8198:0x9b9788,20+rand(x,z)*10,1,0,x,8+rand(z,x)*6,z);m.scale.set(1,.8,1.1);m.rotation.y=rand(x,z,1)*6}
 for(let z=-320;z<=320;z+=29)for(let x of [-444,444]){let m=mesh(ground,'rock',temple?0x8d8198:0x99968a,22+rand(x,z)*7,1,0,x,10,z);m.scale.set(.85,1,1.1);m.rotation.y=rand(x,z,2)*6}
 if(!desert&&!winter&&!temple)for(let j=0;j<16;j++){let z=-300+j*40;for(let side of [-1,1])tree(ground,side*(465+rand(j,side)*12),z,green,.8+rand(j,side,7)*.7)}
 if(temple)for(let side of [-1,1])for(let z of [-240,-80,80,240]){let x=side*455;box(ground,0xa99aaa,25,55,25,x,27,z);box(ground,0xd3b9a1,31,7,31,x,57,z)}
 if(temple){for(let side of [-1,1])for(let z of [-160,160])ruin(ground,side*445,z,rand(side,z)>.5?0:1)}
 // Theme-specific scenery is outside collision area or lies on existing solid tiles.
 if(temple){for(let y=3;y<17;y++)for(let x=2;x<24;x++){if(s.tiles[y*W+x]!==2)continue;if(rand(x,y)>.65){let px=x*32+16-416,pz=y*32+16-320;box(ground,0xb8a88c,18,36,18,px,18,pz);box(ground,0xd8c9a8,23,5,23,px,38,pz);}}}
 if(desert){for(let side of [-1,1])for(let j=0;j<9;j++){let px=side*454,pz=-300+j*72;let m=mesh(ground,'rock',0xb9824c,25,1,0,px,24,pz);m.scale.set(.85,1.6,1.1);}}
 if(winter){for(let side of [-1,1])for(let j=0;j<12;j++){let p=tree(ground,side*463,-300+j*54,0x496b79,.9);mesh(p,'cone',0xe5f2f5,9,13,8,0,36,0);}}
 if(s.map==='River Kingdom'){for(let y=0;y<H;y++)for(let x=1;x<W-1;x++){let i=y*W+x;if(s.tiles[i]!==0||s.tiles[i-1]!==3&&s.tiles[i+1]!==3)continue;let px=x*32+16-416,pz=y*32+16-320;for(let j=0;j<4;j++){let m=box(ground,0xb58e60,31,.5,7.5,px,.3,pz-12+j*8);m.castShadow=false;}}}
 batchGround();renderer.shadowMap.needsUpdate=true;
}
function ring(g,c,r){let m=new T.Mesh(new T.RingGeometry(r-1.6,r,40),new T.MeshBasicMaterial({color:c,transparent:true,opacity:.8,side:T.DoubleSide}));m.rotation.x=-Math.PI/2;m.position.y=.8;g.add(m);return m}
function makeTank(team,bot){
let g=new T.Group(),body=new T.Group();g.add(body);
let color=team?0xd94f32:0x2686c7,light=team?0xff9b5d:0x79caff,metal=0x697b80;
ring(g,color,20);
function bevel(w,h,d,rad,c,x,y,z){let sh=new T.Shape();let X=w/2,Y=d/2;sh.moveTo(-X+rad,-Y);sh.lineTo(X-rad,-Y);sh.quadraticCurveTo(X,-Y,X,-Y+rad);sh.lineTo(X,Y-rad);sh.quadraticCurveTo(X,Y,X-rad,Y);sh.lineTo(-X+rad,Y);sh.quadraticCurveTo(-X,Y,-X,Y-rad);sh.lineTo(-X,-Y+rad);sh.quadraticCurveTo(-X,-Y,-X+rad,-Y);let geom=new T.ExtrudeGeometry(sh,{depth:h,bevelEnabled:true,bevelSize:1.3,bevelThickness:1.3,bevelSegments:2,steps:1,curveSegments:3});geom.rotateX(-Math.PI/2);geom.translate(0,-h/2,0);let m=new T.Mesh(geom,mat(c));m.castShadow=true;m.receiveShadow=true;m.position.set(x,y,z);body.add(m);return m}
for(let x of [-12,12]){bevel(8,9,28,3,0x30383d,x,6,0);for(let z=-11;z<=11;z+=4)box(body,0x748082,8.4,1.4,1.8,x,11,z);for(let z of [-9,-3,3,9]){let w=mesh(body,'cyl',0x7f9193,3.9,2,12,x+Math.sign(x)*3.9,6,z);w.rotation.z=Math.PI/2;let hub=mesh(body,'cyl',0x343e44,1.6,2.4,8,x+Math.sign(x)*4.8,6,z);hub.rotation.z=Math.PI/2}}
bevel(22,8,27,5,0x384d55,0,11,0);bevel(21,6,24,5,color,0,16,0);bevel(17,2,8,3,light,0,20,-7);bevel(12,2,6,2,0x394b54,0,20,8);for(let z of [6,8,10])box(body,metal,10,.6,1,0,21,z);
bevel(16,7,16,5,color,0,24,0);bevel(12,2,12,4,light,0,29,0);let hatch=mesh(body,'cyl',0x43535a,3,2,12,3,31,1);
let collar=mesh(body,'cyl',metal,4.3,7,12,0,25,-8);collar.rotation.x=Math.PI/2;let barrel=mesh(body,'cyl',0x50646c,2.7,16,12,0,25,-17);barrel.rotation.x=Math.PI/2;let tip=mesh(body,'cyl',light,3.6,5,12,0,25,-25);tip.rotation.x=Math.PI/2;
for(let x of [-7,7]){bevel(3,2,3,1,0xffe5a8,x,20,-11);bevel(3,2,3,1,0x9c3f25,x,20,11)}
if(bot)body.scale.setScalar(.78);let shield=new T.Mesh(new T.SphereGeometry(21,24,16),new T.MeshBasicMaterial({color:light,transparent:true,opacity:.13,wireframe:true}));shield.position.y=13;g.add(shield);g.userData={body,shield};units.add(g);return g}
function makeBase(i){let g=new T.Group(),c=i?0xe35a39:0x338bdc;ring(g,c,28);box(g,0x515b5c,45,6,45,0,3,0);box(g,0x859797,35,20,35,0,15,0);box(g,c,37,5,37,0,27,0);box(g,0x3a454c,19,12,19,0,33,0);mesh(g,'cyl',c,10,5,8,0,42,0);for(let x of [-14,14])for(let z of [-14,14])box(g,0xc6c9ad,5,6,5,x,31,z);g.position.set(0,0,i?272:-272);units.add(g);return g}
const labelLayer=document.createElement('div');labelLayer.style.cssText='position:absolute;inset:8px;pointer-events:none;overflow:hidden';arena.insertBefore(labelLayer,document.getElementById('overlay'));
function label(i){if(!labels[i]){let el=document.createElement('div');el.style.cssText='position:absolute;transform:translate(-50%,-100%);text-align:center;font:900 12px system-ui;color:white;text-shadow:0 1px 3px black;white-space:nowrap';let name=document.createElement('div'),bar=document.createElement('div'),fill=document.createElement('div');bar.style.cssText='width:46px;height:7px;border:2px solid #172328;background:#29323a;border-radius:4px;overflow:hidden';fill.style.height='100%';bar.append(fill);el.append(name,bar);labelLayer.append(el);labels[i]={el,name,fill}}return labels[i]}
function updateLabel(i,g,name,hp,max,team){let l=label(i),p=new T.Vector3(g.position.x,34,g.position.z).project(camera);l.el.style.display=g.visible?'block':'none';l.el.style.left=((p.x+1)*50)+'%';l.el.style.top=((1-p.y)*50)+'%';l.name.textContent=name;l.name.style.color=team?'#ffb396':'#a7dcff';l.fill.style.width=(100*hp/max)+'%';l.fill.style.background=team?'#f66448':'#55d3ff'}
const shots=[], items=[], blasts=[];const sparks=[];
function pool(arr,i,create){if(!arr[i])arr[i]=create();return arr[i]}
function resize(){let w=Math.max(300,view.clientWidth||832),h=w*640/832;renderer.setSize(w,h,false);camera.left=-495;camera.right=495;camera.top=495*h/w;camera.bottom=-495*h/w;camera.updateProjectionMatrix()}
new ResizeObserver(resize).observe(arena);resize();
function frame(){requestAnimationFrame(frame);labelLayer.style.display=enabled?'block':'none';if(!enabled)return;let s=window.tankState?.();if(!s)return;terrain(s);let now=s.now+(Date.now()-(window.tankReceived||Date.now()));for(let i=0;i<2;i++){let g=pool(bases,i,()=>makeBase(i));g.visible=s.bases[i]>0;updateLabel(i,g,'HQ '+s.bases[i]+'/6',s.bases[i],6,i)}
let all=[s.players[0],s.players[1],...(s.bots||[])];for(let i=0;i<4;i++){let p=all[i],team=i%2,g=pool(tanks,i,()=>makeTank(team,i>=2));g.visible=!!p&&!p.dead;if(!p){if(labels[i+2])labels[i+2].el.style.display='none';continue}let x=p.x-416,z=p.y-320;if(!g.userData.init||Math.hypot(g.position.x-x,g.position.z-z)>75){g.position.set(x,0,z);g.userData.init=true}else{g.position.x+=(x-g.position.x)*.32;g.position.z+=(z-g.position.z)*.32}{let a=-p.dir*Math.PI/2,old=g.userData.body.rotation.y;g.userData.body.rotation.y=old+Math.atan2(Math.sin(a-old),Math.cos(a-old))*.35};g.userData.shield.visible=p.shield>now;updateLabel(i+2,g,i>=2?'AI':p.name+(i===s.you?' • YOU':''),p.hp,i>=2?1:2,team)}
for(let i=0;i<Math.max(shots.length,s.bullets.length);i++){let b=s.bullets[i],g=pool(shots,i,()=>{let g=new T.Group();let m=mesh(g,'cyl',0xffb442,2.5,11,8);m.rotation.x=Math.PI/2;m.material=new T.MeshBasicMaterial({color:0xffcb64});dynamic.add(g);return g});g.visible=!!b;if(b){g.position.set(b.x-416,15,b.y-320);g.rotation.y=-b.dir*Math.PI/2}}
for(let i=0;i<Math.max(items.length,(s.items||[]).length);i++){let b=(s.items||[])[i],g=pool(items,i,()=>{let g=new T.Group();box(g,0xd5d6ab,15,15,15,0,0,0);dynamic.add(g);return g});g.visible=!!b;if(b){g.position.set(b.x-416,12+Math.sin(now*.006)*3,b.y-320);g.rotation.y=now*.002;g.children[0].material=mat({repair:0x57d879,shield:0x57bbef,speed:0xf4b84c,fortify:0xdbc56a}[b.kind]||0xffffff)}}
for(let i=0;i<Math.max(blasts.length,s.fx.length);i++){let b=s.fx[i],g=pool(blasts,i,()=>{let m=new T.Mesh(new T.IcosahedronGeometry(1,1),new T.MeshBasicMaterial({color:0xffad37,transparent:true}));dynamic.add(m);return m});g.visible=!!b&&b.until>now;if(g.visible){let t=Math.max(0,Math.min(1,1-(b.until-now)/300));g.position.set(b.x-416,9+t*15,b.y-320);g.scale.setScalar(5+t*20);g.material.opacity=1-t}}
if(performance.now()-shadowTime>100){renderer.shadowMap.needsUpdate=true;shadowTime=performance.now()}for(let i=0;i<Math.max(sparks.length,s.fx.length*7);i++){let f=s.fx[Math.floor(i/7)],k=i%7;let m=pool(sparks,i,()=>{let m=new T.Mesh(new T.IcosahedronGeometry(2,0),new T.MeshBasicMaterial({color:0xffdb78,transparent:true}));dynamic.add(m);return m});m.visible=!!f&&f.until>now;if(m.visible){let t=Math.max(0,1-(f.until-now)/300),a=k*2.399;m.position.set(f.x-416+Math.cos(a)*t*34,8+Math.sin(t*Math.PI)*26,f.y-320+Math.sin(a)*t*34);m.scale.setScalar(1.5-t);m.material.opacity=1-t}}renderer.render(scene,camera)}
frame();
