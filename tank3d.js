
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
const W=26,H=20,S=32, arena=document.querySelector('.arena'), canvas=document.getElementById('canvas');
let renderer;
try{renderer=new T.WebGLRenderer({antialias:false,alpha:false,powerPreference:'high-performance'});}catch(e){console.warn('WebGL unavailable. Using 2D.',e)}
if(renderer){
renderer.setPixelRatio(1);renderer.shadowMap.enabled=true;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.88;
const view=renderer.domElement;let contextLost=false;
view.addEventListener('webglcontextlost',e=>{e.preventDefault();contextLost=true;toggle.disabled=true;show3D(false)});
view.addEventListener('webglcontextrestored',()=>{contextLost=false;toggle.disabled=false;renderer.shadowMap.needsUpdate=true;terrainCaptureKey=""});view.style.cssText='width:100%;height:auto;aspect-ratio:832/640;display:block;object-fit:fill;max-height:none';arena.insertBefore(view,canvas);canvas.style.display='none';
const toggle=document.createElement('button');
toggle.textContent='Chuyển sang 2D';
document.getElementById('leave').after(toggle);
let enabled=true;
function show3D(visible){
  enabled=visible&&!contextLost;
  view.style.display=enabled?'block':'none';
  canvas.style.display=enabled?'none':'block';
  labelLayer.hidden=!enabled;
  mini.style.display=enabled&&closeCamera?'block':'none';
  toggle.textContent=enabled?'Chuyển sang 2D':'Chuyển sang 3D';
  if(enabled)resize();
}
toggle.onclick=()=>{
  if(!enabled){autoFallback=false;resetFrameTiming();fpsLabel.textContent='FPS —'}
  show3D(!enabled);
  toggle.blur();
};
const scene=new T.Scene();scene.background=new T.Color(0x253843);
const camera=new T.OrthographicCamera(-470,470,360,-360,1,3000);camera.position.set(0,700,965);camera.lookAt(0,8,0);
scene.add(new T.HemisphereLight(0xdce6ff,0x665c3b,.85));const sun=new T.DirectionalLight(0xffe1b5,2.15);sun.position.set(-490,620,-390);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-570,right:570,top:570,bottom:-570,near:10,far:1800});sun.shadow.bias=-.0004;sun.shadow.normalBias=.8;scene.add(sun);const rim=new T.DirectionalLight(0xa7d7ff,.23);rim.position.set(350,420,550);scene.add(rim);
let composer=null,loadingEffects=false,environmentTexture=null;
async function loadEffects(){
  if(composer){scene.environment=environmentTexture;return}
  if(loadingEffects)return;
  loadingEffects=true;
  try{
    const [{EffectComposer},{RenderPass},{UnrealBloomPass},{OutputPass},{RoomEnvironment}]=await Promise.all([
      import('three/addons/postprocessing/EffectComposer.js'),import('three/addons/postprocessing/RenderPass.js'),
      import('three/addons/postprocessing/UnrealBloomPass.js'),import('three/addons/postprocessing/OutputPass.js'),
      import('three/addons/environments/RoomEnvironment.js')
    ]);
    const pmrem=new T.PMREMGenerator(renderer),environment=new RoomEnvironment();
    environmentTexture=pmrem.fromScene(environment,.04).texture;
    if(high)scene.environment=environmentTexture;
    environment.dispose();
    pmrem.dispose();
    composer=new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene,camera));
    composer.addPass(new UnrealBloomPass(new T.Vector2(832,640),.32,.5,1.25));
    composer.addPass(new OutputPass());
    layoutKey='';
    resize();
  }catch(e){console.warn('Postprocessing unavailable',e)}
  finally{loadingEffects=false}
}
const quality=document.createElement('button');
toggle.after(quality);
const profiles=[
  {name:'Hiệu năng',scale:.55,shadows:false,high:false},
  {name:'Cân bằng',scale:.68,shadows:false,high:false},
  {name:'Chi tiết',scale:Math.min(devicePixelRatio,1.4),shadows:true,high:true}
];
let profile=profiles[localStorage.getItem('iron-front-render-profile-75')]??profiles[1];
let high=profile.high,renderScale=profile.scale;
renderer.shadowMap.enabled=profile.shadows;
quality.textContent='Đồ họa: '+profile.name;
quality.onclick=()=>{
  const index=(profiles.indexOf(profile)+1)%profiles.length;
  profile=profiles[index];
  localStorage.setItem('iron-front-render-profile-75',String(index));
  quality.textContent='Đồ họa: '+profile.name;
  renderScale=profile.scale;
  renderer.shadowMap.enabled=profile.shadows;
  high=profile.high;
  if(high)loadEffects();
  if(!high&&scene.environment)scene.environment=null;
  resetFrameTiming();
  resize();
  for(const g of units.children)updateUnitShadows(g);
  renderer.shadowMap.needsUpdate=true;
  quality.blur();
};
const fpsLabel=document.createElement('small');
fpsLabel.style.cssText='font-variant-numeric:tabular-nums;color:#c4d6b9';
fpsLabel.textContent='FPS —';
quality.after(fpsLabel);
let frameTiming=[],perfStart=0,previousFrame=0,slowWindows=0,autoFallback=true;
function resetFrameTiming(t=0){
  frameTiming=[];
  perfStart=previousFrame=t;
  slowWindows=0;
}
function sampleFPS(t,playing){
  if(!previousFrame){resetFrameTiming(t);return true}
  const interval=t-previousFrame;
  previousFrame=t;
  frameTiming.push(interval);
  const elapsed=t-perfStart;
  if(elapsed<1100)return true;
  const fps=Math.round(frameTiming.length*1000/elapsed);
  frameTiming.sort((a,b)=>a-b);
  const p95=frameTiming[Math.ceil(frameTiming.length*.95)-1];
  fpsLabel.textContent=fps+' FPS · '+Math.round(p95)+' ms (p95)';
  perfStart=t;
  frameTiming=[];
  if(high)return true;

  const minimum=profile===profiles[0]?.40:.48;
  slowWindows=p95>42?slowWindows+1:0;
  if(slowWindows>=2&&renderScale>minimum){
    slowWindows=0;
    renderScale=Math.max(minimum,renderScale*.84);
    resize();
    return true;
  }
  if(playing&&autoFallback&&slowWindows>=3&&p95>65){
    show3D(false);
    fpsLabel.textContent='3D chậm · đã chuyển sang 2D';
    return false;
  }
  return true;
}
const materials=new Map(), geos=new Map();
function mat(c){if(!materials.has(c))materials.set(c,new T.MeshLambertMaterial({color:c,flatShading:true}));return materials.get(c)}
function geo(type,a,b,c){let key=[type,a,b,c].join();if(!geos.has(key))geos.set(key,type==='box'?new T.BoxGeometry(a,b,c):type==='cone'?new T.ConeGeometry(a,b,c||7):type==='cyl'?new T.CylinderGeometry(a,a,b,c||10):new T.IcosahedronGeometry(a,b||0));return geos.get(key)}
function mesh(g,type,color,a,b,c,x=0,y=0,z=0){let m=new T.Mesh(geo(type,a,b,c),mat(color));m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;g.add(m);return m}
function box(g,c,w,h,d,x,y,z){return mesh(g,'box',c,w,h,d,x,y,z)}
const ground=new T.Group(), walls=new T.Group(), units=new T.Group(), dynamic=new T.Group();scene.add(ground,walls,units,dynamic);const brickGroups=new Map();let lastTiles=null,brickMesh=null;
function clear(g){for(let child of [...g.children]){child.traverse(m=>{if(m.userData.ownedMaterial)m.material.dispose();if(m.userData.ownedGeometry)m.geometry.dispose();if(m.isInstancedMesh)m.dispose()});g.remove(child)}}
// Normalize primitive sizes into shared unit meshes; use per-instance tint.
// Keep authored GLB and vertex-colored crowns in their own shared batches.
const batchGeometry=new Map(),batchMaterial=new T.MeshLambertMaterial({color:0xffffff,flatShading:true});
function batchGround(){
 ground.updateMatrixWorld(true);let groups=new Map(),scale=new T.Vector3(),scaleMatrix=new T.Matrix4();
 ground.traverse(m=>{if(!m.isMesh||m.isInstancedMesh||Array.isArray(m.material)||m.userData.ownedMaterial||m.userData.ownedGeometry)return;
 let geom=m.geometry,material=m.material,params=geom.parameters||{},key=geom.uuid,normalized=false;scale.set(1,1,1);
 if(!geom.attributes.color&&material.isMeshLambertMaterial&&!material.map&&!material.transparent&&material.emissive.getHex()===0){
 let kind=geom.type;
 if(kind==='BoxGeometry'){key='box';scale.set(params.width,params.height,params.depth);if(!batchGeometry.has(key))batchGeometry.set(key,new T.BoxGeometry(1,1,1));normalized=true}
 else if(kind==='ConeGeometry'){key='cone'+params.radialSegments;scale.set(params.radius,params.height,params.radius);if(!batchGeometry.has(key))batchGeometry.set(key,new T.ConeGeometry(1,1,params.radialSegments));normalized=true}
 else if(kind==='CylinderGeometry'&&params.radiusTop===params.radiusBottom){key='cyl'+params.radialSegments;scale.set(params.radiusTop,params.height,params.radiusTop);if(!batchGeometry.has(key))batchGeometry.set(key,new T.CylinderGeometry(1,1,1,params.radialSegments));normalized=true}
 else if(kind==='IcosahedronGeometry'){key='ico'+params.detail;scale.setScalar(params.radius);if(!batchGeometry.has(key))batchGeometry.set(key,new T.IcosahedronGeometry(1,params.detail));normalized=true}
 }
 let matrix=m.matrixWorld.clone();if(normalized){matrix.multiply(scaleMatrix.makeScale(scale.x,scale.y,scale.z));geom=batchGeometry.get(key)}
 key=(normalized?'primitive:':'native:')+key+'|'+(normalized?'tint':material.uuid)+'|'+m.castShadow+'|'+m.receiveShadow;
 let a=groups.get(key)||[];a.push({m,matrix,geom,normalized,material});groups.set(key,a)
 });
 for(let a of groups.values()){if(a.length<2)continue;let f=a[0],im=new T.InstancedMesh(f.geom,f.normalized?batchMaterial:f.material,a.length);im.castShadow=f.m.castShadow;im.receiveShadow=f.m.receiveShadow;for(let i=0;i<a.length;i++){im.setMatrixAt(i,a[i].matrix);if(f.normalized)im.setColorAt(i,a[i].material.color);a[i].m.removeFromParent()}im.instanceMatrix.needsUpdate=true;if(im.instanceColor)im.instanceColor.needsUpdate=true;im.computeBoundingSphere();ground.add(im)}
 function prune(p){for(let child of [...p.children]){if(!child.isMesh){prune(child);if(!child.children.length)child.removeFromParent()}}}prune(ground);
 ground.updateMatrixWorld(true);ground.traverse(o=>{o.matrixAutoUpdate=false}); 
}
const modelLibrary=new Map();
const naturalMaterial=new T.MeshLambertMaterial({vertexColors:true,flatShading:true});
function recolorModel(root,key){root.updateMatrixWorld(true);let bounds=new T.Box3().setFromObject(root),size=bounds.getSize(new T.Vector3()),v=new T.Vector3(),color=new T.Color();root.traverse(m=>{if(!m.isMesh||!m.geometry.attributes.position)return;let geom=m.geometry.clone(),p=geom.attributes.position,col=new Float32Array(p.count*3);for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld);let h=(v.y-bounds.min.y)/Math.max(.001,size.y),n=.86+.14*Math.sin(v.x*17+v.z*13+v.y*11);let hue;if(key==='tree'||key==='pine'||key==='pineSnow'){hue=h<.17?0x69462d: h<.48?0x284c21:h<.72?0x4e702b:0x7a9639}else if(key==='rock'||key==='cliff')hue=h<.3?0x69685e:h<.66?0x9b9684:0xc7bda8;else if(key==='bush'||key==='grass')hue=h<.35?0x34572a:0x668b35;else if(key==='flower')hue=h<.55?0x4b7429:0xe9b752;else if(key==='bridge')hue=0x8b633b;else if(key==='cactus')hue=0x58834d;else hue=h<.4?0x8b7f6e:0xbcae98;color.setHex(hue).multiplyScalar(n);col[i*3]=color.r;col[i*3+1]=color.g;col[i*3+2]=color.b}geom.setAttribute('color',new T.BufferAttribute(col,3));m.geometry=geom;m.material=naturalMaterial})}


async function loadModels(){try{let response=await fetch('/tank-models/manifest.json',{cache:'no-store'});if(!response.ok)throw Error('manifest unavailable');let manifest=await response.json();let loader=new GLTFLoader();await Promise.allSettled(Object.entries(manifest).map(async ([key,name])=>{let gltf=await loader.loadAsync('/tank-models/'+encodeURIComponent(name)),model=gltf.scene;model.updateMatrixWorld(true);let bounds=new T.Box3().setFromObject(model),size=bounds.getSize(new T.Vector3()),center=bounds.getCenter(new T.Vector3());if(!Number.isFinite(size.y)||size.y<=0)return;let root=new T.Group();model.position.sub(new T.Vector3(center.x,bounds.min.y,center.z));root.add(model);recolorModel(root,key);root.traverse(m=>{if(m.isMesh){m.castShadow=true;m.receiveShadow=true}});modelLibrary.set(key,{root,size});}));}catch(e){console.warn('Using built-in scenery',e)}}
function placeModel(g,key,x,z,height,maxWidth=Infinity,angle=0){let item=modelLibrary.get(key);if(!item)return null;let clone=item.root.clone(true),factor=Math.min(height/item.size.y,maxWidth/Math.max(item.size.x,item.size.z,.001));clone.scale.setScalar(factor);clone.position.set(x,0,z);clone.rotation.y=angle;g.add(clone);return clone}
loadModels();
let terrainKey='', tanks=[], bases=[], labels=[],shadowTime=0;
const themes=[[0x51762e,0xa86d40,0x8d5837,0x2e5125],[0x789259,0xc5b99c,0xa99679,0x36775c],[0xd8b576,0xe9ce92,0xad7349,0x7e9252],[0x72a16a,0xc6ae77,0xa97b54,0x32855b],[0xc3dce6,0xdce8ea,0x879ba9,0x477682]];
const names=["Forest Valley","Lost Temple","Desert Canyon","River Kingdom","Frozen Fortress"];
function rand(x,y,n=0){let v=Math.sin(x*127.1+y*311.7+n*91.7)*43758.5453;return v-Math.floor(v)}
// Sculpted conifer crown: jagged skirts, overlapping tiers and per-vertex canopy shading.
const pineGeom=new Map();
function pineTier(k){if(pineGeom.has(k))return pineGeom.get(k);let pos=[],colors=[],indices=[],rings=4,N=8;for(let j=0;j<rings;j++)for(let i=0;i<N;i++){let a=i/N*Math.PI*2,rad=[1,.83,.48,.045][j]*(1+.09*Math.sin(i*4+k)),height=[0,.19,.53,1][j]-(j===0&&i%2? .12:0);pos.push(Math.cos(a)*rad,height,Math.sin(a)*rad);let color=new T.Color([0x294923,0x46692b,0x688637,0x8ba54b][j]).multiplyScalar(.88+.12*rand(i,k,j));colors.push(color.r,color.g,color.b)}for(let j=0;j<rings-1;j++)for(let i=0;i<N;i++){let a=j*N+i,b=j*N+(i+1)%N;indices.push(a,b,b+N,a,b+N,a+N)}let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();pineGeom.set(k,g);return g}
const pineMaterial=new T.MeshLambertMaterial({vertexColors:true,flatShading:true,side:T.DoubleSide});
function tree(g,x,z,c,scale=1){let n=rand(x,z),p=new T.Group();p.position.set(x,0,z);p.scale.setScalar(scale);p.rotation.y=n*6.28;g.add(p);mesh(p,'cyl',0x62442d,2.9,19,7,0,9,0);for(let i=0;i<3;i++){let m=new T.Mesh(pineTier(0),pineMaterial);m.scale.set(14-i*3.05,25-i*3,14-i*3.05);m.position.y=8+i*11;m.rotation.y=i*.64;m.castShadow=true;m.receiveShadow=true;p.add(m)}return p}
function ruin(g,x,z,kind){let p=new T.Group();p.position.set(x,0,z);g.add(p);let stone=0xa99c83;box(p,0x716b5f,36,4,36,0,2,0);box(p,stone,30,4,30,0,6,0);for(let dx of [-11,11]){box(p,stone,7,30,9,dx,23,0);box(p,0xc6b99f,10,4,13,dx,39,0);box(p,0x827d68,10,4,13,dx,10,0)}if(kind===0){box(p,stone,32,8,14,0,44,0);box(p,0xc6b99f,36,4,17,0,50,0)}else{box(p,stone,12,8,14,-10,44,0)}return p}
function scenery(s,grass,dirt,green){
const winter=s.map==='Frozen Fortress',desert=s.map==='Desert Canyon',temple=s.map==='Lost Temple',river=s.map==='River Kingdom';
let stone=desert?0xb88352:winter?0x91a9b5:temple?0xa69b81:0x7f8875;
function cliff(x,z,k){if(placeModel(ground,'cliff',x,z,70,66,rand(k,1)*6.28))return;let g=new T.Group();g.position.set(x,0,z);ground.add(g);for(let j=0;j<4;j++){let a=rand(k,j),m=mesh(g,'rock',new T.Color(stone).multiplyScalar(.83+j*.1).getHex(),20+j*3,1,0,(a-.5)*25,8+j*11,(rand(j,k)-.5)*22);m.scale.set(1.1,.7,1.05);m.rotation.y=a*6.28}if(!desert&&!winter){let m=mesh(g,'rock',green,18,1,0,0,48,0);m.scale.set(1.25,.27,1)}}
for(let side of [-1,1])for(let j=0;j<8;j++)cliff(side*477,-286+j*82,j+side*19);
if(temple){for(let side of [-1,1])for(let z of [-275,275]){let x=side*443;for(let j=0;j<3;j++)box(ground,stone,44-j*7,5,44-j*7,x,2.5+j*5,z);let m=mesh(ground,'cyl',0xd0c4a7,11,42,8,x,36,z);box(ground,0xcfc0a2,30,6,30,x,59,z);mesh(ground,'rock',0x7b9074,11,1,0,x,68,z)}}
if(river){for(let side of [-1,1])for(let j=0;j<7;j++){let z=-250+j*82;let x=side*431;for(let k=0;k<4;k++){let reed=mesh(ground,'cone',0x8ba754,1.8,12,5,x+k*3,6,z+k*2);reed.rotation.z=(k-1.5)*.13}}}
if(desert){for(let side of [-1,1])for(let j=0;j<7;j++){let x=side*436,z=-290+j*88;mesh(ground,'cyl',0x5c8651,3,22,7,x,11,z);let arm=mesh(ground,'cyl',0x659052,2.5,10,7,x+5,11,z);arm.rotation.z=Math.PI/2;mesh(ground,'cyl',0x659052,2.5,10,7,x+9,15,z)}}
for(let y=3;y<17;y++)for(let x=2;x<24;x++){let v=s.tiles[y*W+x];if(v!==0&&v!==4&&v!==5||s.roads?.[y*W+x])continue;let n=rand(x,y,55);if(n<.58)continue;let px=x*32+16-416,pz=y*32+16-320;if(!winter&&!desert&&placeModel(ground,n>.93?'flower':'grass',px+7,pz-8,5,9,n*6.28))continue;for(let j=0;j<3;j++){let dx=(rand(x,y,60+j)-.5)*22,dz=(rand(y,x,70+j)-.5)*22;if(!winter&&!desert){let h=3+rand(x,y,j)*3;let m=mesh(ground,'cone',new T.Color(green).multiplyScalar(1.2+j*.12).getHex(),1.3,h,4,px+dx,h*.5,pz+dz);m.castShadow=false;if(n>.93){let flower=mesh(ground,'rock',j%2?0xffd879:0xf2e4c4,1.4,0,0,px+dx,h,pz+dz);flower.castShadow=false}}else{let m=mesh(ground,'rock',winter?0xe5f0f4:0xc3a16e,2.1,0,0,px+dx,1,pz+dz);m.scale.y=.4;m.castShadow=false}}}
}
// A continuous, faceted landscape skirt gives the battlefield real depth without
// raising driveable surfaces or changing authoritative collision coordinates.
function landscapeRelief(s){
 const desert=s.map==='Desert Canyon',winter=s.map==='Frozen Fortress',temple=s.map==='Lost Temple',river=s.map==='River Kingdom';
 const low=desert?0x80563a:winter?0x667e8e:temple?0x62605b:0x48563b,high=desert?0xc08b54:winter?0xb5c9d4:temple?0xa59981:0x748359;
 const material=new T.MeshLambertMaterial({vertexColors:true,flatShading:true,side:T.DoubleSide});
 // Back and lateral relief only: the foreground stays open, so tanks remain visible.
 function ridge(side,back=false){
 let vertices=[],indices=[],colors=[],N=back?29:23,rows=4;
 for(let i=0;i<N;i++){let t=i/(N-1),along=back?-445+t*890:-330+t*665,seed=i+side*31+(back?80:0),height=(desert?65:winter?57:45)*(0.62+rand(seed,37)*.72);
 for(let j=0;j<rows;j++){let off=[0,18,42,72][j],h=[-7,4,height,height*.75][j],jit=(rand(seed,j+103)-.5)*8;let x=back?along:side*(425+off+jit),z=back?-(329+off+jit):along;vertices.push(x,h,z);let col=new T.Color(j<2?low:high).multiplyScalar(.83+rand(seed,j+19)*.27);colors.push(col.r,col.g,col.b)}}
 for(let i=0;i<N-1;i++)for(let j=0;j<rows-1;j++){let a=i*rows+j,b=a+rows;indices.push(a,b,a+1,b,b+1,a+1)}
 let geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setIndex(indices);geo.computeVertexNormals();let m=new T.Mesh(geo,material.clone());m.castShadow=true;m.receiveShadow=true;m.userData.ownedMaterial=true;m.userData.ownedGeometry=true;ground.add(m)
 }
 ridge(-1);ridge(1);ridge(0,true);material.dispose();
 // Connected outcrops get a single broad cap instead of many identical loose rocks.
 for(let y=2;y<H-2;y++)for(let x=2;x<W-2;x++){let i=y*W+x;if(s.tiles[i]!==2||s.tiles[i+1]!==2||s.tiles[i+W]!==2||s.tiles[i+W+1]!==2)continue;if((x+y)%3!==0)continue;if((y===3||y===15)&&x>=9&&x<=15)continue;let xx=x*32+32-416,z=y*32+32-320;let m=mesh(ground,'rock',high,25,1,0,xx,desert?24:17,z);m.scale.set(1,.48,.88);m.rotation.y=rand(x,y,121)*6}
 if(river){for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){let i=y*W+x;if(!s.roads?.[i]||s.tiles[i]!==0||s.tiles[i-1]!==3&&s.tiles[i+1]!==3)continue;let px=x*32+16-416,z=y*32+16-320;
 // Road deck stays at ground level. Rails are visual only, below tank hull.
 for(let dx of [-14,14]){box(ground,0x755038,2.5,3,31,px+dx,1.5,z);for(let dz of [-12,12])box(ground,0x9b744c,3,5,3,px+dx,2.5,z+dz)}
 }}
}
function landmarkArt(s){
const theme=s.map, temple=theme==='Lost Temple',desert=theme==='Desert Canyon',river=theme==='River Kingdom',winter=theme==='Frozen Fortress',forest=theme==='Forest Valley';
const stone=temple?0xa99b81:desert?0xb48a56:winter?0x93aab5:0x718270;
function rock(x,z,r,h,c){let m=mesh(ground,'rock',c,r,1,0,x,h*.5,z);m.scale.y=h/(r*2);m.rotation.y=rand(x,z,129)*6;return m}
function masonry(x,z,w,d,h,c){box(ground,c,w,h,d,x,h/2,z);box(ground,new T.Color(c).multiplyScalar(1.17).getHex(),w+2,3,d+2,x,h+1,z);for(let yy=5;yy<h;yy+=8){box(ground,new T.Color(c).multiplyScalar(.76).getHex(),w+.2,.65,.7,x,yy,z+d/2);box(ground,new T.Color(c).multiplyScalar(.76).getHex(),.7,.65,d+.2,x+w/2,yy,z)}}
function pillar(x,z,h){masonry(x,z,17,17,h,stone);box(ground,0xc7b899,23,4,23,x,h+3,z);box(ground,0x726c60,22,4,22,x,2,z)}
function torch(x,z){mesh(ground,'cyl',0x504333,2,13,6,x,6.5,z);mesh(ground,'cyl',0x6c5640,4,3,7,x,14,z);let f=mesh(ground,'rock',0xffcc68,4,0,0,x,19,z);f.scale.set(.8,1.5,.8);f.material=new T.MeshStandardMaterial({color:0xffb23d,emissive:0xff6b10,emissiveIntensity:1.6});f.userData.ownedMaterial=true;}
for(let side of [-1,1]){
// Landmark outside playable bounds, never introduces invisible obstacles.
let z=side*356;
if(temple){for(let j=0;j<3;j++)box(ground,stone,118-j*22,5,42-j*8,side*225,2.5+j*5,z);for(let x of [-38,0,38])pillar(side*225+x,z,42);box(ground,0xb8aa8e,106,9,28,side*225,47,z);box(ground,0xcbbd9e,114,5,34,side*225,54,z);torch(side*225-50,z+side*8);torch(side*225+50,z+side*8)}
else if(desert){for(let j=0;j<5;j++){rock(side*(170+j*42),z,27+j*2,35+j*6,j%2?0xc69864:0xa97146);rock(side*(174+j*42),z,17,26,0xd0a36c)}}
else if(winter){for(let x of [-44,0,44]){masonry(side*230+x,z,38,26,28,stone);for(let j of [-1,1])box(ground,0xdce9eb,9,8,24,side*230+x+j*11,32,z)}}
else if(forest){for(let j=0;j<6;j++){rock(side*(155+j*40),z,22,18+j%3*9,0x77816a);tree(ground,side*(165+j*40),z+side*20,0x44652d,1.12+j%3*.14)}}
else if(river){for(let j=0;j<6;j++){let x=side*(170+j*38);rock(x,z,17,15,0x728579);for(let k=0;k<3;k++){let reed=mesh(ground,'cone',0x8f9b53,1.5,12+k*3,5,x+k*3,7,z+side*8);reed.rotation.z=k*.12}}}
}
for(let y=2;y<H-2;y++)for(let x=2;x<W-2;x++){
let i=y*W+x,xx=x*32+16-416,z=y*32+16-320,v=s.tiles[i];if(v!==2)continue;
if((y===3||y===16)&&x>=10&&x<=15)continue;
let n=rand(x,y,88),near=0;for(let [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]])if(s.tiles[(y+dy)*W+x+dx]===2)near++;
if(temple&&near>=2&&n>.64){pillar(xx,z,26+n*16);if(n>.87)torch(xx+9,z)}
if(desert&&near>=3&&n>.52){rock(xx,z,14,36+n*18,0xc38c56);rock(xx+2,z-3,10,44+n*16,0xd3a473)}
if(winter&&near>=2&&n>.57){let m=rock(xx,z,15,23,0xe0ebef);m.scale.y=.45}
if(forest&&near>=2&&n>.58){rock(xx,z,14,21,0x8d9c6b);if(n>.82)tree(ground,xx,z,0x4a6a31,.62)}
}
}
const hiddenBrick=new T.Matrix4().makeScale(0,0,0);
function updateBricks(tiles){
  if(lastTiles===tiles)return;
  let changed=false;
  for(const [i,block] of brickGroups){
    if(lastTiles?.[i]===tiles[i])continue;
    block.matrices.forEach((matrix,n)=>brickMesh.setMatrixAt(block.start+n,tiles[i]===1?matrix:hiddenBrick));
    changed=true;
  }
  if(changed){
    brickMesh.instanceMatrix.needsUpdate=true;
    renderer.shadowMap.needsUpdate=true;
  }
  lastTiles=tiles;
}
function buildBricks(tiles,brick){
  const indices=[];
  for(let i=0;i<tiles.length;i++)if(tiles[i]===1)indices.push(i);
  if(!indices.length)return;
  const parts=8;
  const material=batchMaterial,geometry=geo('box',1,1,1);
  brickMesh=new T.InstancedMesh(geometry,material,indices.length*parts);
  brickMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  brickMesh.castShadow=brickMesh.receiveShadow=true;
  const brickColor=new T.Color(brick),transform=new T.Object3D();
  for(const [slot,i] of indices.entries()){
    const x=i%W,y=Math.floor(i/W),xx=x*32+16-416,z=y*32+16-320;
    const block={start:slot*parts,matrices:[]};
    function add(px,py,w,h,d,angle,tint){
      transform.position.set(px,py,z);
      transform.rotation.y=angle;
      transform.scale.set(w,h,d);
      transform.updateMatrix();
      const matrix=transform.matrix.clone(),index=block.start+block.matrices.length;
      block.matrices.push(matrix);
      brickMesh.setMatrixAt(index,matrix);
      brickMesh.setColorAt(index,brickColor.clone().multiplyScalar(tint));
    }
    add(xx,2,31,4,31,0,.72);
    for(let row=0;row<3;row++)for(let j=0;j<2;j++){
      add(xx+(j-.5)*15,7+row*8,15,7.4,29,(rand(x,y,row+j)-.5)*.025,.85+rand(x,y,row*2+j)*.35);
    }
    add(xx,27,31,3,31,0,1.16);
    brickGroups.set(i,block);
  }
  brickMesh.computeBoundingSphere();
  walls.add(brickMesh);
}
function terrain(s){
 const key=s.code+'|'+s.round+'|'+s.map;
 if(key===terrainKey){updateBricks(s.tiles);return}
 terrainKey=key;
 clear(ground);
 clear(walls);
 brickMesh=null;
 brickGroups.clear();
 lastTiles=s.tiles;
 const moods={'Forest Valley':[0xffe1b0,0xa9c8ff,0x374d41],'Lost Temple':[0xffc98c,0x9bafff,0x49465f],'Desert Canyon':[0xffd39a,0xb0d8ff,0x9b7756],'River Kingdom':[0xffe3ba,0x9edcff,0x395b58],'Frozen Fortress':[0xe7efff,0xa4cfff,0x637c93]};let mood=moods[s.map]||moods['Forest Valley'];sun.color.setHex(mood[0]);rim.color.setHex(mood[1]);scene.background.setHex(mood[2]);
 let [grass,dirt,brick,green]=themes[Math.max(0,names.indexOf(s.map))], winter=s.map==='Frozen Fortress', desert=s.map==='Desert Canyon', temple=s.map==='Lost Temple', forest=s.map==='Forest Valley';
 // Continuous painted terrain: no visible square-grid seams. Gameplay coordinates stay unchanged.
 const tex=document.createElement('canvas');tex.width=1024;tex.height=788;const g=tex.getContext('2d');const sx=1024/832,sz=788/640;
 const color=(n)=>'#'+new T.Color(n).getHexString();g.fillStyle=color(grass);g.fillRect(0,0,1024,788);
 function patch(x,z,r,c,a){let grad=g.createRadialGradient(x*sx,z*sz,0,x*sx,z*sz,r*sx);grad.addColorStop(0,c);grad.addColorStop(1,c+'00');g.globalAlpha=a;g.fillStyle=grad;g.fillRect((x-r)*sx,(z-r)*sz,2*r*sx,2*r*sz);g.globalAlpha=1}
 for(let j=0;j<90;j++){let x=rand(j,10)*832,z=rand(j,11)*640;patch(x,z,24+rand(j,12)*55,color(rand(j,13)>.5?dirt:green),.22)}
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){let v=s.tiles[y*W+x],xx=x*32+16,zz=y*32+16;if(v===0||v===5){let lane=x<3||x>22||y<3||y>16;patch(xx,zz,lane?39:25,color(dirt),lane?.44:.10)}else if(v===4)patch(xx,zz,27,color(green),.75)}
 // Paint the traversable roads as a continuous silhouette so junctions
 // read like a single surface at both camera distances.
 const roads=s.roads||[];
 const roadPath=new Path2D();
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
   if(roads[y*W+x])roadPath.rect(x*32,y*32,32,32);
 }
 g.save();
 g.scale(sx,sz);
 const surface=temple?'#a99a79':winter?'#a8b4b5':desert?'#b88953':forest?'#967249':'#ae986c';
 g.shadowColor=surface;
 g.shadowBlur=11;
 g.fillStyle=surface;
 g.fill(roadPath);
 g.shadowBlur=0;
 g.clip(roadPath);
 for(let i=0;i<540;i++){
   const x=rand(i,119)*832,z=rand(i,121)*640;
   const cell=Math.floor(z/32)*W+Math.floor(x/32);
   if(!roads[cell])continue;
   const light=rand(i,122)>.4;
   g.fillStyle=light?'#f4d9ac25':'#50412e26';
   g.fillRect(x,z,2+rand(i,123)*7,1+rand(i,124)*2);
 }
 if(temple){
   g.strokeStyle='#625c4e4d';
   g.lineWidth=.65;
   for(let z=0;z<640;z+=14)
     for(let x=(z%28?9:0)-18;x<832;x+=18)g.strokeRect(x,z,18,14);
 }
 g.restore();
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){let i=y*W+x,v=s.tiles[i];if(v===3||v===5)patch(x*32+16,y*32+16,31,v===3?'#6c8766':'#9dbcc5',.52)}
 for(let j=0;j<1800;j++){let x=rand(j,17)*1024,y=rand(j,18)*788;g.fillStyle=rand(j,19)>.5?'#ffffff0b':'#34291c13';g.fillRect(x,y,1+rand(j,20)*3,1+rand(j,21)*2)}
 // Bake soft grounding and terrain detail into the hand-painted floor.
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){let v=s.tiles[y*W+x];if(v===2||v===4)patch(x*32+16,y*32+16,v===4?29:24,'#273525',v===4?.32:.42)}
 g.save();g.scale(sx,sz);for(let j=0;j<1100;j++){let x=rand(j,73)*832,z=rand(j,74)*640,t=s.tiles[Math.min(19,Math.floor(z/32))*W+Math.min(25,Math.floor(x/32))];if(t!==0&&t!==4)continue;let a=rand(j,75);g.strokeStyle=winter?'#b3c8d0':desert?'#c39658':a>.5?'#c6d38c':'#5d7842';g.globalAlpha=.20+a*.18;g.lineWidth=.7;g.beginPath();g.moveTo(x,z);g.lineTo(x+1.5+a*2,z-2-a*3);g.stroke()}g.restore();
 if(temple){g.save();g.scale(sx,sz);for(let side of [0,1]){let yy=side?480:0;g.fillStyle='#c6b59a';g.globalAlpha=.45;g.fillRect(286,yy,260,160);g.strokeStyle='#8c806c';g.lineWidth=.75;for(let y=yy;y<yy+160;y+=16)for(let x=286;x<546;x+=24)g.strokeRect(x+(Math.round((y-yy)/16)%2)*4,y,24,16)}g.restore();}
 let map=new T.CanvasTexture(tex);map.colorSpace=T.SRGBColorSpace;map.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),8);if(ground.userData.texture)ground.userData.texture.dispose();ground.userData.texture=map;
 box(ground,temple?0x504657:0x5e5c4e,866,28,674,0,-17,0);let floor=box(ground,0xffffff,832,5,640,0,-3,0);floor.material=new T.MeshLambertMaterial({map});floor.userData.ownedMaterial=true;floor.castShadow=false;
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){let v=s.tiles[y*W+x],xx=x*32+16-416,z=y*32+16-320,r=rand(x,y);
 if(v===2&&(y===3||y===16)&&x>=10&&x<=15){let col=temple?0xb9aa8d:desert?0xc28c57:winter?0xa4bbc9:0x81958b;box(ground,0x495650,32,5,32,xx,2.5,z);box(ground,col,32,31,30,xx,20,z);box(ground,new T.Color(col).multiplyScalar(1.22).getHex(),32,4,32,xx,37,z);for(let dx of [-9,9])box(ground,new T.Color(col).multiplyScalar(.8).getHex(),3,29,31,xx+dx,19,z);if(x===10||x===15){box(ground,col,27,10,27,xx,43,z);box(ground,0x48575a,23,4,23,xx,50,z)}}
 else if(v===2){let near=0;for(let [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]])if(x+dx>=0&&x+dx<W&&y+dy>=0&&y+dy<H&&s.tiles[(y+dy)*W+x+dx]===2)near++;
 if(near>=2){let col=temple?0xb5a184:desert?0xb77c47:winter?0x9bb2bd:0x7e8872;let m=mesh(ground,'rock',col,21,1,0,xx,12,z);m.scale.set(desert?.78+r*.2:.92,desert?.98+r*.92:.76,desert?1.16:.92);m.rotation.y=r*6;let cap=mesh(ground,'rock',winter?0xd5e6eb:desert?0xd6a36e:temple?0xc1b194:0x8e9a69,15,1,0,xx+(r-.5)*4,desert?26+r*18:20,z);cap.scale.set(.92,desert?.30:.42,.92);cap.rotation.y=r*6;if(temple&&near>=3){box(ground,0xb6a88d,29,12,29,xx,12,z);box(ground,0xcbbba1,31,3,31,xx,20,z)}continue}
 let real=!temple&&placeModel(ground,'rock',xx,z,desert?40:28,31,r*6.28);if(real)continue;let col=temple?0xb9aa8d:desert?0xc28c57:winter?0x9aafba:0x969d92;let m=mesh(ground,'rock',col,20,1,0,xx,13,z);m.scale.set(.84,desert?1.25:.84,.84);m.rotation.y=r*6;box(ground,new T.Color(col).multiplyScalar(.76).getHex(),29,4,29,xx,2,z)}
 else if(v===3){let edge=0;for(let [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]])if(x+dx>=0&&x+dx<W&&y+dy>=0&&y+dy<H&&s.tiles[(y+dy)*W+x+dx]!==3)edge++;let col=edge?0x3e8990:0x286979;let m=box(ground,col,32.2,1,32.2,xx,.4,z);m.castShadow=false;if(r>.45){let w=box(ground,0x83bcc1,8+r*15,.2,1,xx+(r-.5)*9,1,z+(r-.5)*12);w.castShadow=false}}
 else if(v===4){if(temple&&placeModel(ground,'bush',xx,z,16,30,r*6.28)){continue}if(temple){for(let j=0;j<5;j++){let m=mesh(ground,'rock',new T.Color(green).multiplyScalar(.8+j*.09).getHex(),9,0,0,xx+(rand(x,y,j+8)-.5)*22,6,z+(rand(y,x,j+8)-.5)*22);m.scale.set(1.1,.75,.8)}}else{tree(ground,xx-6,z-5,green,1.00+r*.20);if(r>.35)tree(ground,xx+8,z+7,green,.72+r*.16)}}
 else if(v===5){let m=box(ground,r>.5?0x9ccad9:0xa5d0dd,32.05,.6,32.05,xx,.2,z);m.castShadow=false;if(r>.78){let crack=box(ground,0xddeef1,12,.14,.5,xx,0.62,z);crack.rotation.y=r*6;crack.castShadow=false}}
 else if(r>.82&&!roads[y*W+x]){for(let j=0;j<2;j++){let m=mesh(ground,'rock',winter?0xe1e9e8:0xa5a28d,1.8+rand(x,y,j)*2.5,0,0,xx+(rand(x,y,j+4)-.5)*23,1.4,z+(rand(y,x,j+4)-.5)*23);m.scale.y=.55;m.castShadow=false}}
 }
 // Irregular landscape perimeter rather than a uniform ring of identical stones.
 const borderStone=temple?0x958b79:desert?0xb98c60:winter?0x9aaeb9:0x697a63;
 for(let side of [-1,1]){for(let j=0;j<17;j++){let x=-400+j*49,z=side*(335+rand(j,side,43)*12),radius=23+rand(j,side,44)*13;let m=mesh(ground,'rock',borderStone,radius,1,0,x,4+rand(j,side,45)*12,z);m.scale.set(1.15,.52+rand(j,side,46)*.35,1);m.rotation.y=rand(j,side,47)*6;if(!desert&&!temple&&j%3!==1)tree(ground,x+7,z+side*18,green,.84+rand(j,side,48)*.32)}
 for(let j=0;j<12;j++){let x=side*(433+rand(j,side,49)*16),z=-303+j*54;let m=mesh(ground,'rock',borderStone,23+rand(j,side,50)*12,1,0,x,8,z);m.scale.set(.95,.70,1.15);m.rotation.y=rand(j,side,51)*6;if(!desert&&!temple&&j%2===0)tree(ground,x+side*18,z,green,1.12)}}
 if(temple)for(let side of [-1,1])for(let z of [-240,-80,80,240]){let x=side*455;box(ground,0xa99aaa,25,55,25,x,27,z);box(ground,0xd3b9a1,31,7,31,x,57,z)}
 if(temple){for(let side of [-1,1])for(let z of [-160,160])ruin(ground,side*445,z,rand(side,z)>.5?0:1)}
 // Theme-specific scenery is outside collision area or lies on existing solid tiles.
 if(temple){for(let y=3;y<17;y++)for(let x=2;x<24;x++){if(s.tiles[y*W+x]!==2)continue;if(rand(x,y)>.65){let px=x*32+16-416,pz=y*32+16-320;box(ground,0xb8a88c,18,36,18,px,18,pz);box(ground,0xd8c9a8,23,5,23,px,38,pz);}}}
 if(desert){for(let side of [-1,1])for(let j=0;j<9;j++){let px=side*454,pz=-300+j*72;let m=mesh(ground,'rock',0xb9824c,25,1,0,px,24,pz);m.scale.set(.85,1.6,1.1);}}
 if(winter){for(let side of [-1,1])for(let j=0;j<12;j++){let p=tree(ground,side*463,-300+j*54,0x496b79,.9);mesh(p,'cone',0xe5f2f5,9,13,8,0,36,0);}}
 if(s.map==='River Kingdom'){for(let y=0;y<H;y++)for(let x=1;x<W-1;x++){let i=y*W+x;if(s.tiles[i]!==0||s.tiles[i-1]!==3&&s.tiles[i+1]!==3)continue;let px=x*32+16-416,pz=y*32+16-320;for(let j=0;j<4;j++){let m=box(ground,0xb58e60,31,.5,7.5,px,.3,pz-12+j*8);m.castShadow=false;}}}
 buildBricks(s.tiles,brick);scenery(s,grass,dirt,green);landmarkArt(s);landscapeRelief(s);batchGround();renderer.shadowMap.needsUpdate=true;
}
const contactTexture=(()=>{let cv=document.createElement('canvas');cv.width=cv.height=64;let x=cv.getContext('2d'),gr=x.createRadialGradient(32,32,4,32,32,31);gr.addColorStop(0,'rgba(12,20,18,.72)');gr.addColorStop(.55,'rgba(12,20,18,.35)');gr.addColorStop(1,'rgba(12,20,18,0)');x.fillStyle=gr;x.fillRect(0,0,64,64);return new T.CanvasTexture(cv)})();
function contact(g,size){let m=new T.Mesh(new T.PlaneGeometry(size,size),new T.MeshBasicMaterial({map:contactTexture,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}));m.rotation.x=-Math.PI/2;m.position.y=.7;m.userData.ownedGeometry=true;m.userData.ownedMaterial=true;g.add(m)}
function ring(g,c,r){let m=new T.Mesh(new T.RingGeometry(r-1.6,r,40),new T.MeshBasicMaterial({color:c,transparent:true,opacity:.8,side:T.DoubleSide}));m.rotation.x=-Math.PI/2;m.position.y=.8;m.userData.ownedGeometry=true;m.userData.ownedMaterial=true;g.add(m);return m}
const unitMaterial=new T.MeshLambertMaterial({vertexColors:true,flatShading:true});
function batchUnit(group,animated=[]){
  group.updateMatrixWorld(true);
  const inverse=group.matrixWorld.clone().invert(),pieces=[],originals=[];
  for(const mesh of group.children){
    if(!mesh.isMesh||!mesh.material.isMeshLambertMaterial||animated.includes(mesh))continue;
    const geometry=mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry.clone();
    geometry.applyMatrix4(inverse.clone().multiply(mesh.matrixWorld));
    geometry.deleteAttribute('uv');
    const colors=new Float32Array(geometry.attributes.position.count*3);
    for(let i=0;i<colors.length;i+=3)mesh.material.color.toArray(colors,i);
    geometry.setAttribute('color',new T.BufferAttribute(colors,3));
    pieces.push(geometry);
    originals.push(mesh);
  }
  const merged=mergeGeometries(pieces);
  pieces.forEach(geometry=>geometry.dispose());
  if(!merged)return;
  for(const mesh of originals){
    if(mesh.userData.ownedGeometry)mesh.geometry.dispose();
    mesh.removeFromParent();
  }
  const unit=new T.Mesh(merged,unitMaterial);
  unit.castShadow=unit.receiveShadow=true;
  unit.userData.ownedGeometry=true;
  group.add(unit);
}
function makeTank(team,bot){
let g=new T.Group(),body=new T.Group();g.add(body);
let color=team?0xd94f32:0x2686c7,light=team?0xff9b5d:0x79caff,metal=0x697b80;
contact(g,55);ring(g,color,20);
function bevel(w,h,d,rad,c,x,y,z){let sh=new T.Shape();let X=w/2,Y=d/2;sh.moveTo(-X+rad,-Y);sh.lineTo(X-rad,-Y);sh.quadraticCurveTo(X,-Y,X,-Y+rad);sh.lineTo(X,Y-rad);sh.quadraticCurveTo(X,Y,X-rad,Y);sh.lineTo(-X+rad,Y);sh.quadraticCurveTo(-X,Y,-X,Y-rad);sh.lineTo(-X,-Y+rad);sh.quadraticCurveTo(-X,-Y,-X+rad,-Y);let geom=new T.ExtrudeGeometry(sh,{depth:h,bevelEnabled:true,bevelSize:1.3,bevelThickness:1.3,bevelSegments:2,steps:1,curveSegments:3});geom.rotateX(-Math.PI/2);geom.translate(0,-h/2,0);let m=new T.Mesh(geom,mat(c));m.castShadow=true;m.receiveShadow=true;m.position.set(x,y,z);m.userData.ownedGeometry=true;body.add(m);return m}
for(let x of [-12,12]){bevel(8,9,28,3,0x30383d,x,6,0);for(let z=-11;z<=11;z+=4)box(body,0x748082,8.4,1.4,1.8,x,11,z);for(let z of [-9,-3,3,9]){let w=mesh(body,'cyl',0x7f9193,3.9,2,12,x+Math.sign(x)*3.9,6,z);w.rotation.z=Math.PI/2;let hub=mesh(body,'cyl',0x343e44,1.6,2.4,8,x+Math.sign(x)*4.8,6,z);hub.rotation.z=Math.PI/2}}
bevel(22,8,27,5,0x384d55,0,11,0);bevel(21,6,24,5,color,0,16,0);bevel(17,2,8,3,light,0,20,-7);bevel(12,2,6,2,0x394b54,0,20,8);for(let z of [6,8,10])box(body,metal,10,.6,1,0,21,z);
bevel(16,7,16,5,color,0,24,0);bevel(12,2,12,4,light,0,29,0);let hatch=mesh(body,'cyl',0x43535a,3,2,12,3,31,1);
let collar=mesh(body,'cyl',metal,4.3,7,12,0,25,-8);collar.rotation.x=Math.PI/2;let barrel=mesh(body,'cyl',0x50646c,2.7,16,12,0,25,-17);barrel.rotation.x=Math.PI/2;let tip=mesh(body,'cyl',light,3.6,5,12,0,25,-25);tip.rotation.x=Math.PI/2;
for(let x of [-7,7]){bevel(3,2,3,1,0xffe5a8,x,20,-11);bevel(3,2,3,1,0x9c3f25,x,20,11)}
batchUnit(body,[barrel,tip,collar]);if(bot)body.scale.setScalar(.78);let shield=new T.Mesh(new T.SphereGeometry(21,12,8),new T.MeshBasicMaterial({color:light,transparent:true,opacity:.13,wireframe:true}));shield.position.y=13;g.add(shield);g.userData={body,shield,barrel,tip,collar};units.add(g);return g}
function makeBase(i,theme){let g=new T.Group(),c=i?0xe35a39:0x338bdc;contact(g,68);ring(g,c,28);box(g,0x515b5c,45,6,45,0,3,0);box(g,0x859797,35,20,35,0,15,0);box(g,c,37,5,37,0,27,0);box(g,0x3a454c,19,12,19,0,33,0);mesh(g,'cyl',c,10,5,8,0,42,0);for(let x of [-14,14])for(let z of [-14,14]){box(g,0x56636a,8,26,8,x,16,z);box(g,0xc6c9ad,9,4,9,x,30,z)}for(let side of [-1,1]){box(g,0x263a45,16,9,1,0,17,side*18);box(g,c,3,7,1,0,17,side*19);for(let x of [-8,8])box(g,0xf0d49b,3,3,2,x,10,side*19)}mesh(g,'cyl',0x53616a,1.2,15,7,9,40,9);box(g,c,10,6,1,14,46,9);let stone=theme==='Lost Temple'?0xb8a78a:theme==='Desert Canyon'?0xb6824d:theme==='Frozen Fortress'?0xa1b7c4:0x6e8270;
if(theme==='Lost Temple'){for(let x of [-18,18]){mesh(g,'cyl',stone,3.2,27,8,x,16,15);box(g,0xd4c6a5,9,4,9,x,31,15)}box(g,stone,43,5,38,0,30,0)}
else if(theme==='Desert Canyon'){for(let x of [-17,17])box(g,stone,7,23,34,x,14,0);box(g,0xd5aa72,41,3,37,0,29,0)}
else if(theme==='Frozen Fortress'){for(let x of [-17,17])for(let z of [-15,15])box(g,0xdde9ed,10,5,10,x,32,z);box(g,0xbad1dc,42,3,40,0,28,0)}
else if(theme==='River Kingdom'){for(let x of [-19,19]){box(g,0x7b674a,4,5,39,x,2.5,0);for(let z of [-16,16])box(g,0x816844,5,18,5,x,11,z)}}
else{for(let x of [-17,17])for(let z of [-16,16]){let m=mesh(g,'rock',stone,6,1,0,x,4,z);m.scale.y=.65}}
batchUnit(g);g.userData.theme=theme;g.position.set(0,0,i?272:-272);units.add(g);return g}
const labelLayer=document.createElement('div');labelLayer.style.cssText='position:absolute;inset:8px;pointer-events:none;overflow:hidden';arena.insertBefore(labelLayer,document.getElementById('overlay'));
function label(i){if(!labels[i]){let el=document.createElement('div');el.style.cssText='position:absolute;left:0;top:0;will-change:transform;text-align:center;font:900 12px system-ui;color:white;text-shadow:0 1px 3px black;white-space:nowrap';let name=document.createElement('div'),bar=document.createElement('div'),fill=document.createElement('div');bar.style.cssText='width:46px;height:7px;border:2px solid #172328;background:#29323a;border-radius:4px;overflow:hidden';fill.style.height='100%';bar.append(fill);el.append(name,bar);labelLayer.append(el);labels[i]={el,name,fill}}return labels[i]}
const labelPosition=new T.Vector3();
function updateLabel(i,g,name,hp,max,team){
  const l=label(i);
  labelPosition.set(g.position.x,i<2?54:36,g.position.z).project(camera);
  l.el.hidden=!g.visible||Math.abs(labelPosition.x)>1.02||Math.abs(labelPosition.y)>1.02;
  if(l.el.hidden)return;
  l.el.style.transform='translate3d('+((labelPosition.x+1)*labelWidth/2)+'px,'+((1-labelPosition.y)*labelHeight/2)+'px,0) translate(-50%,-100%)';
  const key=name+'|'+hp+'|'+team;
  if(l.key===key)return;
  l.key=key;
  l.name.textContent=name;
  l.name.style.color=team?'#ffb396':'#a7dcff';
  l.fill.style.width=(100*hp/max)+'%';
  l.fill.style.background=team?'#f66448':'#55d3ff';
}
let overhead=true,focusX=0,focusZ=0,closeCamera=false;const camButton=document.createElement('button');camButton.textContent=closeCamera?'Camera: Theo xe':'Camera: Toàn cảnh';quality.after(camButton);const angleButton=document.createElement('button');angleButton.textContent='Góc nhìn: Chiến thuật';camButton.after(angleButton);angleButton.onclick=()=>{overhead=!overhead;angleButton.textContent=overhead?'Góc nhìn: Chiến thuật':'Góc nhìn: Thấp';angleButton.blur()};camButton.onclick=()=>{closeCamera=!closeCamera;camButton.textContent=closeCamera?'Camera: Theo xe':'Camera: Toàn cảnh';resize();camButton.blur()};const mini=document.createElement('canvas');mini.width=208;mini.height=160;mini.style.cssText='position:absolute;bottom:18px;right:18px;width:132px;height:auto;max-height:none;border:2px solid #dbd8b1;border-radius:6px;pointer-events:none;background:#263327;box-shadow:0 2px 10px #0008;z-index:2';arena.append(mini);mini.style.display=closeCamera?'block':'none';
const mc=mini.getContext('2d');let lastMini=0;
function minimap(s){mini.style.display=enabled&&closeCamera?'block':'none';if(!closeCamera||performance.now()-lastMini<100)return;lastMini=performance.now();mc.fillStyle='#293d2b';mc.fillRect(0,0,208,160);let cols=['#6e8454','#b98b59','#89928c','#416d99','#2f5c37','#a8c7d2'];for(let i=0;i<s.tiles.length;i++){mc.fillStyle=cols[s.tiles[i]]||cols[0];mc.fillRect(i%W*8,Math.floor(i/W)*8,8,8)}for(let i=0;i<2;i++){mc.fillStyle=i?'#f27456':'#4cb9ff';mc.fillRect(100,(i?592:48)/4-4,8,8)}for(let [i,p] of [...s.players,...(s.bots||[])].entries()){if(!p||p.dead)continue;mc.fillStyle=(i<2?i:p.team)?'#ff7058':'#39baff';mc.beginPath();mc.arc(p.x/4,p.y/4,3.1,0,Math.PI*2);mc.fill()}mc.strokeStyle='#ffffffbc';mc.lineWidth=1.1;mc.strokeRect((focusX+416-340)/4,(focusZ+320-330)/4,170,165)}
const shots=[], items=[], blasts=[];const sparks=[], smoke=[], flashes=[], trail=[];let previousHP=[],previousBase=[],previousRound=null,seenShots=new Set(),seenHits=new Set(),shake=0,lastFrame=performance.now();const puffs=[];const flashEvents=[];const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
function puff(x,z,now,size=1){puffs.push({x,z,born:now,size});if(puffs.length>16)puffs.shift()}
function combatFeedback(s,now,position,t){const roundKey=s.code+':'+s.round;if(previousRound!==roundKey){previousRound=roundKey;previousHP=[];previousBase=[];seenShots.clear();seenHits.clear();puffs.length=0;flashEvents.length=0;shake=0}
let all=[s.players[0],s.players[1],...(s.bots||[])];all.forEach((p,i)=>{if(!p)return;if(previousHP[i]!=null&&p.hp<previousHP[i]){shake=Math.max(shake,p.hp===0?9:5);puff(p.x-416,p.y-320,now,p.hp===0?2:1)}previousHP[i]=p.hp});
s.bases.forEach((hp,i)=>{if(previousBase[i]!=null&&hp<previousBase[i]){shake=Math.max(shake,hp===0?17:10);puff(0,i?272:-272,now,3)}previousBase[i]=hp});
let active=new Set();for(let b of s.bullets){let key=[b.owner,!!b.bot,b.until].join(':');active.add(key);if(!seenShots.has(key)){let i=b.owner+(b.bot?2:0),p=all[i];if(p){let d=[[0,-1],[1,0],[0,1],[-1,0]][b.dir];flashEvents.push({x:p.x-416+d[0]*28,z:p.y-320+d[1]*28,born:now});if(tanks[i])tanks[i].userData.recoil=now;if(i===s.you)shake=Math.max(shake,2.5)}}}seenShots=active;
let hits=new Set();for(let f of s.fx){let key=f.x+':'+f.y+':'+f.until;hits.add(key);if(!seenHits.has(key)){puff(f.x-416,f.y-320,now,.7);shake=Math.max(shake,1.8)}}seenHits=hits;
let target=position.players[s.you],preview=s.code==='PREVIEW';let tx=closeCamera&&!preview&&target?T.MathUtils.clamp(target.x-416,-180,180):0,tz=closeCamera&&!preview&&target?T.MathUtils.clamp(target.y-320,-160,160):0;let dt=Math.min(80,Math.max(0,t-lastFrame));lastFrame=t;const follow=closeCamera?1-Math.exp(-dt/85):1;focusX+=(tx-focusX)*follow;focusZ+=(tz-focusZ)*follow;shake*=Math.exp(-dt/130);const motion=reducedMotion.matches||useTerrainCapture()?0:shake;let dx=Math.sin(now*.095)*motion,dz=Math.cos(now*.117)*motion;camera.position.set(focusX+dx,overhead?1170:700+dz*.3,(overhead?770:965)+focusZ+dz);camera.lookAt(focusX+dx,8,focusZ+dz);camera.updateMatrixWorld(true);
for(const tank of tanks){if(!tank)continue;let u=tank.userData,amount=u.recoil?Math.max(0,1-(now-u.recoil)/170)*5:0;u.barrel.position.z=-17+amount;u.tip.position.z=-25+amount;u.collar.position.z=-8+amount*.5}
}
function extraEffects(now){for(let i=puffs.length-1;i>=0;i--)if(now-puffs[i].born>1050)puffs.splice(i,1);for(let i=flashEvents.length-1;i>=0;i--)if(now-flashEvents[i].born>140)flashEvents.splice(i,1);
const density=high?4:profile.shadows?2:1;
for(let i=0;i<Math.max(smoke.length,puffs.length*density);i++){let p=puffs[Math.floor(i/density)],j=i%density,m=pool(smoke,i,()=>{let m=new T.Mesh(new T.IcosahedronGeometry(1,1),new T.MeshStandardMaterial({color:0x827a6d,transparent:true,depthWrite:false,roughness:1}));dynamic.add(m);return m});m.visible=!!p;if(p){let t=(now-p.born)/1050,a=j*2.4;m.position.set(p.x+Math.cos(a)*t*13*p.size,8+t*35*p.size,p.z+Math.sin(a)*t*13*p.size);m.scale.setScalar((3+t*12)*p.size);m.material.opacity=.46*(1-t)}}
for(let i=0;i<Math.max(flashes.length,flashEvents.length);i++){let p=flashEvents[i],m=pool(flashes,i,()=>{let m=new T.Mesh(new T.IcosahedronGeometry(1,0),new T.MeshBasicMaterial({color:new T.Color(2.8,1.8,.6),transparent:true,depthWrite:false,toneMapped:false}));dynamic.add(m);return m});m.visible=!!p;if(p){let t=(now-p.born)/140;m.position.set(p.x,24,p.z);m.scale.setScalar(9*(1-t)+2);m.material.opacity=1-t}}
}

function updateUnitShadows(g){g.traverse(m=>{if(m.isMesh){if(m.userData.originalCast===undefined)m.userData.originalCast=m.castShadow;m.castShadow=high&&m.userData.originalCast}})}
function pool(arr,i,create){if(!arr[i]){arr[i]=create();if(arr[i].parent===units)updateUnitShadows(arr[i]);else if(arr[i].parent===dynamic)arr[i].traverse(m=>{if(m.isMesh)m.castShadow=false})}return arr[i]}
// The fixed camera can reuse both the static scenery color and its depth.
const bufferSize=new T.Vector2();
const screen=new T.Scene(),screenCamera=new T.Camera();
const screenMaterial=new T.ShaderMaterial({
  uniforms:{terrainColor:{value:null},terrainDepth:{value:null}},
  vertexShader:`
    varying vec2 screenUV;
    void main(){
      screenUV=uv;
      gl_Position=vec4(position.xy,0.0,1.0);
    }
  `,
  fragmentShader:`
    uniform sampler2D terrainColor;
    uniform sampler2D terrainDepth;
    varying vec2 screenUV;
    void main(){
      gl_FragColor=texture2D(terrainColor,screenUV);
      gl_FragDepth=texture2D(terrainDepth,screenUV).r;
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
  depthFunc:T.AlwaysDepth
});
const screenQuad=new T.Mesh(new T.PlaneGeometry(2,2),screenMaterial);
screenQuad.frustumCulled=false;
screen.add(screenQuad);
let terrainCapture=null,terrainCaptureKey='';
function useTerrainCapture(){
  return !high&&!closeCamera&&renderer.capabilities.isWebGL2;
}
function drawWithTerrainCapture(){
  const {x:width,y:height}=renderer.getDrawingBufferSize(bufferSize);
  const key=[terrainKey,overhead,width,height].join(':');
  if(key!==terrainCaptureKey){
    if(!terrainCapture){
      terrainCapture=new T.WebGLRenderTarget(width,height,{
        type:renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType,
        depthTexture:new T.DepthTexture(width,height,T.UnsignedIntType)
      });
      screenMaterial.uniforms.terrainColor.value=terrainCapture.texture;
      screenMaterial.uniforms.terrainDepth.value=terrainCapture.depthTexture;
    }else terrainCapture.setSize(width,height);

    // Bricks stay in the live pass so a hit never forces a terrain rebuild.
    units.visible=dynamic.visible=walls.visible=false;
    renderer.setRenderTarget(terrainCapture);
    renderer.render(scene,camera);
    renderer.setRenderTarget(null);
    units.visible=dynamic.visible=walls.visible=true;
    terrainCaptureKey=key;
  }
  renderer.render(screen,screenCamera);

  const background=scene.background;
  ground.visible=false;
  scene.background=null;
  renderer.autoClear=false;
  renderer.render(scene,camera);
  renderer.autoClear=true;
  scene.background=background;
  ground.visible=true;
}
let labelWidth=0,labelHeight=0,layoutKey='';
function resizePostprocessing(w,h){if(composer&&high){composer.setPixelRatio(renderScale);composer.setSize(w,h)}}
function resize(){const width=view.clientWidth;if(!width)return;const w=Math.max(300,width),h=w*640/832;const key=[w,renderScale,high,closeCamera].join(':');if(key===layoutKey)return;layoutKey=key;labelWidth=width;labelHeight=width*640/832;renderer.setDrawingBufferSize(w,h,renderScale);resizePostprocessing(w,h);let extent=closeCamera?315:495;camera.left=-extent;camera.right=extent;camera.top=extent*h/w;camera.bottom=-extent*h/w;camera.updateProjectionMatrix()}
new ResizeObserver(resize).observe(arena);resize();
function frame(t=performance.now()){requestAnimationFrame(frame);let s=window.tankState?.();if(!enabled||document.hidden||!s||!labelWidth){if(previousFrame)resetFrameTiming();return;}terrain(s);if(!sampleFPS(t,s.code!=='PREVIEW'&&s.start&&s.winner===null))return;let now=s.now+(Date.now()-(window.tankReceived||Date.now()));const position=window.tankMotion(t)??s;combatFeedback(s,now,position,t);for(let i=0;i<2;i++){if(bases[i]&&bases[i].userData.theme!==s.map){clear(bases[i]);units.remove(bases[i]);bases[i]=null}let g=pool(bases,i,()=>makeBase(i,s.map));g.visible=s.bases[i]>0;updateLabel(i,g,'HQ '+s.bases[i]+'/6',s.bases[i],6,i)}
const all=[position.players[0],position.players[1],...position.bots];
for(let i=0;i<4;i++){
  const p=all[i],team=i%2;
  if(!p){
    if(tanks[i])tanks[i].visible=false;
    if(labels[i+2])labels[i+2].el.hidden=true;
    continue;
  }
  const g=pool(tanks,i,()=>makeTank(team,i>=2));
  g.visible=!p.dead;
  g.position.set(p.x-416,0,p.y-320);
  const angle=-p.dir*Math.PI/2,old=g.userData.body.rotation.y;
  g.userData.body.rotation.y=old+Math.atan2(Math.sin(angle-old),Math.cos(angle-old))*.6;
  g.userData.shield.visible=p.shield>now;
  updateLabel(i+2,g,i>=2?'AI':p.name+(i===s.you?' • YOU':''),p.hp,i>=2?1:2,team);
}
for(let i=0;i<Math.max(shots.length,s.bullets.length);i++){let b=s.bullets[i],g=pool(shots,i,()=>{let g=new T.Group();let m=mesh(g,'cyl',0xffb442,2.5,11,8);m.rotation.x=Math.PI/2;m.material=new T.MeshBasicMaterial({color:new T.Color(2.0,1.1,.3),toneMapped:false});let t=mesh(g,'cyl',0xffac32,1.6,22,8,0,0,15);t.rotation.x=Math.PI/2;t.material=new T.MeshBasicMaterial({color:0xffa63b,transparent:true,opacity:.5,depthWrite:false});dynamic.add(g);return g});g.visible=!!b;if(b){const axis=[[0,-1],[1,0],[0,1],[-1,0]][b.dir];const advance=Math.min(12,Math.max(0,now-s.now)*.45);g.position.set(b.x-416+axis[0]*advance,15,b.y-320+axis[1]*advance);g.rotation.y=-b.dir*Math.PI/2}}
for(let i=0;i<Math.max(items.length,(s.items||[]).length);i++){let b=(s.items||[])[i],g=pool(items,i,()=>{let g=new T.Group();box(g,0xd5d6ab,15,15,15,0,0,0);dynamic.add(g);return g});g.visible=!!b;if(b){g.position.set(b.x-416,12+Math.sin(now*.006)*3,b.y-320);g.rotation.y=now*.002;g.children[0].material=mat({repair:0x57d879,shield:0x57bbef,speed:0xf4b84c,fortify:0xdbc56a}[b.kind]||0xffffff)}}
for(let i=0;i<Math.max(blasts.length,s.fx.length);i++){let b=s.fx[i],g=pool(blasts,i,()=>{let m=new T.Mesh(new T.IcosahedronGeometry(1,1),new T.MeshBasicMaterial({color:0xffad37,transparent:true}));dynamic.add(m);return m});g.visible=!!b&&b.until>now;if(g.visible){let t=Math.max(0,Math.min(1,1-(b.until-now)/300));g.position.set(b.x-416,9+t*15,b.y-320);g.scale.setScalar(5+t*20);g.material.opacity=1-t}}
if(high&&performance.now()-shadowTime>250){renderer.shadowMap.needsUpdate=true;shadowTime=performance.now()}const sparkCount=high?7:profile.shadows?4:2;for(let i=0;i<Math.max(sparks.length,s.fx.length*sparkCount);i++){let f=s.fx[Math.floor(i/sparkCount)],k=i%sparkCount;let m=pool(sparks,i,()=>{let m=new T.Mesh(new T.IcosahedronGeometry(2,0),new T.MeshBasicMaterial({color:0xffdb78,transparent:true}));dynamic.add(m);return m});m.visible=!!f&&f.until>now;if(m.visible){let t=Math.max(0,1-(f.until-now)/300),a=k*2.399;m.position.set(f.x-416+Math.cos(a)*t*34,8+Math.sin(t*Math.PI)*26,f.y-320+Math.sin(a)*t*34);m.scale.setScalar(1.5-t);m.material.opacity=1-t}}extraEffects(now);minimap({...s,...position});if(high&&composer){try{composer.render()}catch(e){console.warn('Postprocessing disabled',e);composer=null;renderer.render(scene,camera)}}else if(useTerrainCapture())drawWithTerrainCapture();else renderer.render(scene,camera)}
if(high)loadEffects();
frame();
}
