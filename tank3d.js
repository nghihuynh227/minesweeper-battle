
import * as T from '/tank-three.module.js';
const W=26,H=20,S=32, arena=document.querySelector('.arena'), canvas=document.getElementById('canvas');
let renderer;
try{renderer=new T.WebGLRenderer({antialias:true,alpha:false});}catch(e){console.warn(e);throw e}
renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
const view=renderer.domElement;view.style.cssText='width:100%;height:auto;aspect-ratio:832/640;max-height:72vh;object-fit:contain';arena.insertBefore(view,canvas);canvas.style.display='none';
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
function clear(g){while(g.children.length)g.remove(g.children[0])}
let terrainKey='', tanks=[], bases=[], labels=[], last=performance.now();
const themes=[[0x859352,0x9d885b,0xb87950,0x5d843a],[0x8a9891,0x788784,0x9e8270,0x537a61],[0x82a15d,0xc5ae76,0xa67a54,0x538a4c],[0x597d40,0x9b7950,0x996342,0x2e6c3b],[0x879067,0xb7a17b,0xc28d61,0x4f8050],[0xbcd8df,0xd5e1e2,0x899baf,0x527e81],[0xcab27c,0xdfc38f,0xb18454,0x68814c],[0x818c69,0x9c927b,0xad8b66,0x58804a],[0x73a077,0xc2aa77,0xb17e56,0x448a65],[0x77845e,0xab9875,0x9c765c,0x4b7748],[0x789c85,0xafb7a0,0x9a8870,0x447d68],[0x77728f,0x9b8f9f,0xbba48b,0x287a65]];
const names=['Brick City','Steel Fortress','River Crossing','Forest Ambush','Twin Castles','Ice Arena','Desert Ruins','Crossroads','Island Siege','Maze','Iron Bridge','Final Citadel'];
function rand(x,y,n=0){let v=Math.sin(x*127.1+y*311.7+n*91.7)*43758.5453;return v-Math.floor(v)}
function tree(g,x,z,c,scale=1){let p=new T.Group();p.position.set(x,0,z);p.scale.setScalar(scale);g.add(p);mesh(p,'cyl',0x755338,3,15,6,0,7,0);for(let i=0;i<3;i++){let m=mesh(p,'cone',i===2?new T.Color(c).multiplyScalar(1.25).getHex():c,15-i*3,22,7,0,15+i*9,0);m.rotation.y=i*.8}return p}
function terrain(s){
 let key=s.map+'|'+s.tiles.join('');if(key===terrainKey)return;terrainKey=key;clear(ground);
 let [grass,dirt,brick,green]=themes[Math.max(0,names.indexOf(s.map))], winter=s.map==='Ice Arena', desert=s.map==='Desert Ruins', temple=s.map==='Final Citadel', forest=s.map==='Forest Ambush';
 // Continuous painted terrain: no visible square-grid seams. Gameplay coordinates stay unchanged.
 const tex=document.createElement('canvas');tex.width=1024;tex.height=788;const g=tex.getContext('2d');const sx=1024/832,sz=788/640;
 const color=(n)=>'#'+new T.Color(n).getHexString();g.fillStyle=color(grass);g.fillRect(0,0,1024,788);
 function patch(x,z,r,c,a){let grad=g.createRadialGradient(x*sx,z*sz,0,x*sx,z*sz,r*sx);grad.addColorStop(0,c);grad.addColorStop(1,c+'00');g.globalAlpha=a;g.fillStyle=grad;g.fillRect((x-r)*sx,(z-r)*sz,2*r*sx,2*r*sz);g.globalAlpha=1}
 for(let j=0;j<170;j++){let x=rand(j,10)*832,z=rand(j,11)*640;patch(x,z,24+rand(j,12)*55,color(rand(j,13)>.5?dirt:green),.22)}
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){let v=s.tiles[y*W+x],xx=x*32+16,zz=y*32+16;if(v===0||v===5){let lane=x<3||x>22||y<3||y>16;patch(xx,zz,lane?39:25,color(dirt),lane?.75:.38)}else if(v===4)patch(xx,zz,27,color(green),.75)}
 for(let j=0;j<1800;j++){let x=rand(j,17)*1024,y=rand(j,18)*788;g.fillStyle=rand(j,19)>.5?'#ffffff0b':'#34291c13';g.fillRect(x,y,1+rand(j,20)*3,1+rand(j,21)*2)}
 let map=new T.CanvasTexture(tex);map.colorSpace=T.SRGBColorSpace;map.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),8);if(ground.userData.texture)ground.userData.texture.dispose();ground.userData.texture=map;
 box(ground,temple?0x504657:0x5e5c4e,866,28,674,0,-17,0);let floor=box(ground,0xffffff,832,5,640,0,-3,0);floor.material=new T.MeshStandardMaterial({map,roughness:1});floor.castShadow=false;
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){let v=s.tiles[y*W+x],xx=x*32+16-416,z=y*32+16-320,r=rand(x,y);
 if(v===1){let base=box(ground,new T.Color(brick).multiplyScalar(.72).getHex(),31,4,31,xx,2,z);for(let row=0;row<3;row++)for(let j=0;j<2;j++){let col=new T.Color(brick).multiplyScalar(.85+rand(x,y,row*2+j)*.35).getHex();let m=box(ground,col,15,7.4,29,xx+(j-.5)*15,7+row*8,z);m.rotation.y=(rand(x,y,row+j)-.5)*.025}box(ground,new T.Color(brick).multiplyScalar(1.16).getHex(),31,3,31,xx,27,z)}
 else if(v===2){let col=temple?0x9b91a8:0x969d92;let m=mesh(ground,'rock',col,20,1,0,xx,13,z);m.scale.set(.84,.84,.84);m.rotation.y=r*6;box(ground,new T.Color(col).multiplyScalar(.76).getHex(),29,4,29,xx,2,z)}
 else if(v===3){let m=box(ground,0x398fa5,32.2,1,32.2,xx,.4,z);m.material=new T.MeshStandardMaterial({color:0x398fa5,roughness:.3,metalness:.15});m.castShadow=false;for(let j=0;j<2;j++){let w=box(ground,0x8ec8cd,8+rand(x,y,j)*14,.2,1,xx+(j?4:-4),1,z+(j?7:-7));w.castShadow=false}}
 else if(v===4){if(temple){for(let j=0;j<5;j++){let m=mesh(ground,'rock',new T.Color(green).multiplyScalar(.8+j*.09).getHex(),9,0,0,xx+(rand(x,y,j+8)-.5)*22,6,z+(rand(y,x,j+8)-.5)*22);m.scale.set(1.1,.75,.8)}}else{tree(ground,xx-7,z-6,green,.85+r*.25);tree(ground,xx+8,z+7,green,.65+r*.22)}}
 else if(v===5){let m=box(ground,0xbce3ed,31.9,.6,31.9,xx,.2,z);m.castShadow=false}
 else if(r>.7){for(let j=0;j<2;j++){let m=mesh(ground,'rock',winter?0xe1e9e8:0xa5a28d,1.8+rand(x,y,j)*2.5,0,0,xx+(rand(x,y,j+4)-.5)*23,1.4,z+(rand(y,x,j+4)-.5)*23);m.scale.y=.55;m.castShadow=false}}
 }
 // Scenic border outside playable arena: cliffs, irregular boulders, forest clusters.
 for(let x=-450;x<=450;x+=28)for(let z of [-348,348]){let m=mesh(ground,'rock',temple?0x8d8198:0x9b9788,20+rand(x,z)*10,1,0,x,8+rand(z,x)*6,z);m.scale.set(1,.8,1.1);m.rotation.y=rand(x,z,1)*6}
 for(let z=-320;z<=320;z+=29)for(let x of [-444,444]){let m=mesh(ground,'rock',temple?0x8d8198:0x99968a,22+rand(x,z)*7,1,0,x,10,z);m.scale.set(.85,1,1.1);m.rotation.y=rand(x,z,2)*6}
 if(!desert&&!winter&&!temple)for(let j=0;j<16;j++){let z=-300+j*40;for(let side of [-1,1])tree(ground,side*(465+rand(j,side)*12),z,green,.8+rand(j,side,7)*.7)}
 if(temple)for(let side of [-1,1])for(let z of [-240,-80,80,240]){let x=side*455;box(ground,0xa99aaa,25,55,25,x,27,z);box(ground,0xd3b9a1,31,7,31,x,57,z)}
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
const shots=[], items=[], blasts=[];
function pool(arr,i,create){if(!arr[i])arr[i]=create();return arr[i]}
function resize(){let w=Math.max(300,view.clientWidth||832),h=w*640/832;renderer.setSize(w,h,false);camera.left=-495;camera.right=495;camera.top=495*h/w;camera.bottom=-495*h/w;camera.updateProjectionMatrix()}
new ResizeObserver(resize).observe(arena);resize();
function frame(){requestAnimationFrame(frame);labelLayer.style.display=enabled?'block':'none';if(!enabled)return;let s=window.tankState?.();if(!s)return;terrain(s);let now=s.now+(Date.now()-(window.tankReceived||Date.now()));for(let i=0;i<2;i++){let g=pool(bases,i,()=>makeBase(i));g.visible=s.bases[i]>0;updateLabel(i,g,'HQ '+s.bases[i]+'/6',s.bases[i],6,i)}
let all=[s.players[0],s.players[1],...(s.bots||[])];for(let i=0;i<4;i++){let p=all[i],team=i%2,g=pool(tanks,i,()=>makeTank(team,i>=2));g.visible=!!p&&!p.dead;if(!p){if(labels[i+2])labels[i+2].el.style.display='none';continue}let x=p.x-416,z=p.y-320;if(!g.userData.init||Math.hypot(g.position.x-x,g.position.z-z)>75){g.position.set(x,0,z);g.userData.init=true}else{g.position.x+=(x-g.position.x)*.32;g.position.z+=(z-g.position.z)*.32}{let a=-p.dir*Math.PI/2,old=g.userData.body.rotation.y;g.userData.body.rotation.y=old+Math.atan2(Math.sin(a-old),Math.cos(a-old))*.35};g.userData.shield.visible=p.shield>now;updateLabel(i+2,g,i>=2?'AI':p.name+(i===s.you?' • YOU':''),p.hp,i>=2?1:2,team)}
for(let i=0;i<Math.max(shots.length,s.bullets.length);i++){let b=s.bullets[i],g=pool(shots,i,()=>{let g=new T.Group();let m=mesh(g,'cyl',0xffb442,2.5,11,8);m.rotation.x=Math.PI/2;m.material=new T.MeshBasicMaterial({color:0xffcb64});dynamic.add(g);return g});g.visible=!!b;if(b){g.position.set(b.x-416,15,b.y-320);g.rotation.y=-b.dir*Math.PI/2}}
for(let i=0;i<Math.max(items.length,(s.items||[]).length);i++){let b=(s.items||[])[i],g=pool(items,i,()=>{let g=new T.Group();box(g,0xd5d6ab,15,15,15,0,0,0);dynamic.add(g);return g});g.visible=!!b;if(b){g.position.set(b.x-416,12+Math.sin(now*.006)*3,b.y-320);g.rotation.y=now*.002;g.children[0].material=mat({repair:0x57d879,shield:0x57bbef,speed:0xf4b84c,fortify:0xdbc56a}[b.kind]||0xffffff)}}
for(let i=0;i<Math.max(blasts.length,s.fx.length);i++){let b=s.fx[i],g=pool(blasts,i,()=>{let m=new T.Mesh(new T.IcosahedronGeometry(1,1),new T.MeshBasicMaterial({color:0xffad37,transparent:true}));dynamic.add(m);return m});g.visible=!!b&&b.until>now;if(g.visible){let t=Math.max(0,Math.min(1,1-(b.until-now)/300));g.position.set(b.x-416,9+t*15,b.y-320);g.scale.setScalar(5+t*20);g.material.opacity=1-t}}
renderer.render(scene,camera)}
frame();
