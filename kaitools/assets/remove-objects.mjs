const MAX_SELECTED=600_000, MAX_REGION=2_000_000, MAX_IMAGE=12_000_000;

// Fill the masked pixels inward, then relax their colors toward known neighbors.
// Work in premultiplied color so transparent edges do not introduce dark fringes.
export function inpaint(rgba,mask,width,height){
 const size=width*height;
 if(!Number.isSafeInteger(size)||width<1||height<1||size>MAX_REGION||rgba.length!==size*4||mask.length!==size*4)throw new Error('Select a smaller area.');
 let count=0;
 const state=new Uint8Array(size);
 for(let i=0;i<size;i++)if(mask[i*4+3]>1){state[i]=1;count++;}
 if(!count)throw new Error('Brush over the object first.');
 if(count===size||count>MAX_SELECTED)throw new Error('Select a smaller area and leave some background around it.');
 const values=new Float32Array(size*4);
 for(let i=0;i<size;i++)if(!state[i]){
  const p=i*4,a=rgba[p+3]/255;
  values[p]=rgba[p]*a;values[p+1]=rgba[p+1]*a;values[p+2]=rgba[p+2]*a;values[p+3]=rgba[p+3];
 }
 const queue=new Int32Array(count);
 let read=0,end=0;
 const neighbors=new Int32Array(4);
 function around(i){
  const x=i%width;
  neighbors[0]=x>0?i-1:-1;neighbors[1]=x+1<width?i+1:-1;
  neighbors[2]=i>=width?i-width:-1;neighbors[3]=i<size-width?i+width:-1;
 }
 function enqueue(i){state[i]=2;queue[end++]=i;}
 function update(i,seed){
  let r=0,g=0,b=0,a=0,n=0;around(i);
  for(const next of neighbors){
   if(next<0||state[next]!==0)continue;
   const j=next*4;r+=values[j];g+=values[j+1];b+=values[j+2];a+=values[j+3];n++;
  }
  if(!n)return;
  const p=i*4;values[p]=r/n;values[p+1]=g/n;values[p+2]=b/n;values[p+3]=a/n;
  if(seed)state[i]=0;
 }
 for(let i=0;i<size;i++)if(state[i]===1){
  around(i);
  if(neighbors.some(n=>n>=0&&state[n]===0))enqueue(i);
 }
 while(read<end){
  const i=queue[read++];update(i,true);
  around(i);for(const next of neighbors)if(next>=0&&state[next]===1)enqueue(next);
 }
 for(let pass=0;pass<20;pass++){
  if(pass%2===0)for(let i=0;i<end;i++)update(queue[i],false);
  else for(let i=end-1;i>=0;i--)update(queue[i],false);
 }
 const data=new Uint8ClampedArray(rgba);
 for(const i of queue){
  const p=i*4,a=values[p+3];
  data[p+3]=a;data[p]=a?values[p]*255/a:0;data[p+1]=a?values[p+1]*255/a:0;data[p+2]=a?values[p+2]*255/a:0;
 }
 return {data,count};
}

if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope){
 self.onmessage=({data:{rgba,mask,width,height}})=>{
  try{const result=inpaint(rgba,mask,width,height);self.postMessage(result,[result.data.buffer]);}
  catch(error){self.postMessage({error:error.message});}
 };
}else if(typeof document!=='undefined'){
 const $=id=>document.getElementById('remove-'+id);
 const stage=$('stage'),image=$('image'),mask=$('mask'),size=$('size');
 const ctx=image.getContext('2d',{willReadFrequently:true}),brush=mask.getContext('2d',{willReadFrequently:true});
 let original=null,sourceName='image',patch=null,bounds=null,worker=null,url='',version=0,busy=false,compare=false,erasing=false,pressed=null,activeStroke=null;
 let history=[],cursor={x:0,y:0},ref=null;
 const status=(message,error=false)=>{$('status').textContent=message;$('status').classList.toggle('error',error);};
 function invalidate(){
  patch=null;compare=false;$('original').setAttribute('aria-pressed','false');$('original').textContent='Show original';
  if(url){URL.revokeObjectURL(url);url='';}
  $('save').hidden=true;$('save').removeAttribute('href');mask.tabIndex=0;
 }
 function buttons(){
  $('undo').disabled=busy||!history.length;$('clear').disabled=busy||!history.length;
  $('run').disabled=busy||!history.length;$('original').disabled=busy||!patch;
  $('brush').disabled=$('eraser').disabled=size.disabled=busy;
  mask.classList.toggle('mask-locked',busy);mask.classList.toggle('mask-concealed',!!patch);
 }
 function drawImage(){
  ctx.clearRect(0,0,image.width,image.height);
  if(original)ctx.drawImage(original,0,0);
  if(patch&&!compare)ctx.putImageData(patch.data,patch.x,patch.y);
 }
 function refreshSize(){
  $('size-label').textContent=size.value+' px';
  const box=mask.getBoundingClientRect();
  $('cursor').style.left=100*cursor.x/mask.width+'%';$('cursor').style.top=100*cursor.y/mask.height+'%';
  $('cursor').style.setProperty('--size',size.valueAsNumber/mask.width*box.width+'px');
 }
 function setTool(erase){
  erasing=erase;$('brush').setAttribute('aria-pressed',String(!erase));$('eraser').setAttribute('aria-pressed',String(erase));
 }
 function include(point,r){
  const {x,y}=point;
  if(!bounds)bounds={x0:x-r,y0:y-r,x1:x+r,y1:y+r};
  else{bounds.x0=Math.min(bounds.x0,x-r);bounds.y0=Math.min(bounds.y0,y-r);bounds.x1=Math.max(bounds.x1,x+r);bounds.y1=Math.max(bounds.y1,y+r);}
 }
 function segment(from,to,stroke){
  brush.globalCompositeOperation=stroke.erase?'destination-out':'source-over';
  brush.fillStyle=brush.strokeStyle='#e00070';brush.lineCap='round';brush.lineWidth=stroke.width;
  brush.beginPath();
  if(!from||from.x===to.x&&from.y===to.y){brush.arc(to.x,to.y,stroke.width/2,0,Math.PI*2);brush.fill();}
  else{brush.moveTo(from.x,from.y);brush.lineTo(to.x,to.y);brush.stroke();}
  if(!stroke.erase)include(to,stroke.width/2);
 }
 function rebuild(){
  brush.clearRect(0,0,mask.width,mask.height);bounds=null;
  for(const stroke of history)for(let i=0;i<stroke.points.length;i++)segment(stroke.points[i-1],stroke.points[i],stroke);
 }
 function start(point){
  if(!original||busy)return;
  if(patch){invalidate();drawImage();}
  // Preserve undo behavior and bound memory on very long editing sessions.
  if(history.length>=120){status('Mask history is full. Undo a stroke or clear the mask before adding more.',true);buttons();return;}
  activeStroke={erase:erasing,width:size.valueAsNumber,points:[point]};
  history.push(activeStroke);segment(null,point,activeStroke);buttons();status('');
 }
 function add(point){
  if(!activeStroke||activeStroke.points.length>=2000)return;
  const last=activeStroke.points.at(-1);
  if(Math.hypot(last.x-point.x,last.y-point.y)<.55)return;
  activeStroke.points.push(point);segment(last,point,activeStroke);
 }
 function pointer(event){
  const box=mask.getBoundingClientRect();
  return {x:Math.max(0,Math.min(mask.width,(event.clientX-box.left)*mask.width/box.width)),y:Math.max(0,Math.min(mask.height,(event.clientY-box.top)*mask.height/box.height))};
 }
 mask.addEventListener('pointerdown',event=>{
  if(pressed!==null||(event.pointerType==='mouse'&&event.button!==0)||busy)return;
  event.preventDefault();pressed=event.pointerId;mask.setPointerCapture(pressed);cursor=pointer(event);refreshSize();start(cursor);
 });
 mask.addEventListener('pointermove',event=>{
  if(event.pointerType==='mouse')$('cursor').hidden=busy;
  cursor=pointer(event);refreshSize();
  if(pressed===event.pointerId){for(const e of event.getCoalescedEvents?.()||[])add(pointer(e));add(cursor);}
 });
 for(const key of ['pointerup','pointercancel','lostpointercapture'])mask.addEventListener(key,event=>{
  if(pressed!==event.pointerId)return;
  if(key==='pointerup')add(pointer(event));pressed=null;activeStroke=null;
 });
 mask.addEventListener('pointerleave',()=>{$('cursor').hidden=true;});
 mask.addEventListener('focus',()=>{if(!busy){$('cursor').hidden=false;refreshSize();}});
 mask.addEventListener('blur',()=>{$('cursor').hidden=true;});
 mask.addEventListener('keydown',event=>{
  if(!original||busy||event.ctrlKey||event.altKey||event.metaKey)return;
  const direction={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];
  if(direction){
   event.preventDefault();const step=event.shiftKey?Math.max(1,size.valueAsNumber/8):Math.max(3,size.valueAsNumber/2);
   cursor={x:Math.max(0,Math.min(mask.width,cursor.x+direction[0]*step)),y:Math.max(0,Math.min(mask.height,cursor.y+direction[1]*step))};
   refreshSize();
  }else if(event.code==='Space'||event.key==='Enter'){event.preventDefault();if(!event.repeat){start({...cursor});activeStroke=null;}}
 });
 size.oninput=refreshSize;
 $('brush').onclick=()=>setTool(false);$('eraser').onclick=()=>setTool(true);
 $('undo').onclick=()=>{invalidate();history.pop();rebuild();drawImage();buttons();status('Last stroke undone.');};
 $('clear').onclick=()=>{invalidate();history=[];rebuild();drawImage();buttons();status('Mask cleared.');};
 $('original').onclick=()=>{
  if(!patch)return;compare=!compare;drawImage();
  $('original').textContent=compare?'Show result':'Show original';$('original').setAttribute('aria-pressed',String(compare));
 };
 function sizeLimit(w,h){return w>0&&h>0&&w*h<=MAX_IMAGE&&w<=8192&&h<=8192;}
 function useSource(source,w,h,name){
  if(!sizeLimit(w,h))throw new Error('Use an image below 12 megapixels and no more than 8192 px on either side.');
  if(original!==source)original?.close?.();
  original=source;sourceName=name;history=[];bounds=null;pressed=null;activeStroke=null;invalidate();
  image.width=mask.width=w;image.height=mask.height=h;
  stage.style.setProperty('--editor-width',Math.min(w,Math.floor(580*w/h))+'px');
  size.max=Math.max(4,Math.min(600,Math.round(Math.min(w,h)*.4)));
  size.value=Math.max(4,Math.min(+size.max,Math.round(Math.min(w,h)*.095)));
  cursor={x:w/2,y:h/2};
  setTool(false);drawImage();$('editor').hidden=false;refreshSize();buttons();
 }
 function cancelWork(){
  version++;worker?.terminate();worker=null;
  const reject=ref;ref=null;reject?.(new Error('Image changed.'));
  busy=false;buttons();return version;
 }
 async function open(file){
  const thisVersion=cancelWork();
  if(file.size>40*1024*1024)throw new Error('Open an image smaller than 40 MB.');
  const header=new Uint8Array(await file.slice(0,16).arrayBuffer());
  const ascii=(start,end)=>String.fromCharCode(...header.slice(start,end));
  if(!(header[0]===0x89&&ascii(1,4)==='PNG'||header[0]===0xff&&header[1]===0xd8||ascii(0,4)==='RIFF'&&ascii(8,12)==='WEBP'))throw new Error('Open a PNG, JPEG, or WebP image.');
  let source;
  try{
   if(typeof createImageBitmap==='function')source=await createImageBitmap(file);
   else{
    const objectUrl=URL.createObjectURL(file);
    try{source=new Image();source.src=objectUrl;await source.decode();}
    finally{URL.revokeObjectURL(objectUrl);}
   }
   if(thisVersion!==version){source.close?.();return;}
   useSource(source,source.naturalWidth||source.width,source.naturalHeight||source.height,file.name.replace(/\.[^.]+$/,'').slice(0,100));
   status('Image ready. Brush over the area you want to fill.');
  }catch(e){if(original!==source)source?.close?.();throw e;}
 }
 $('input').onchange=async event=>{
  const file=event.target.files?.[0];event.target.value='';if(!file)return;
  try{await open(file);}catch(e){status(e.message||'Unable to open this image.',true);}
 };
 $('example').onclick=()=>{
  cancelWork();
  const c=document.createElement('canvas');c.width=560;c.height=300;
  const g=c.getContext('2d'),gradient=g.createLinearGradient(0,0,140,300);
  gradient.addColorStop(0,'#161c4b');gradient.addColorStop(.56,'#3a779b');gradient.addColorStop(1,'#87c7c1');
  g.fillStyle=gradient;g.fillRect(0,0,c.width,c.height);
  g.fillStyle='#324765';g.beginPath();g.moveTo(0,264);g.lineTo(82,195);g.lineTo(142,246);g.lineTo(207,208);g.lineTo(302,300);g.lineTo(0,300);g.fill();
  g.fillStyle='#ffe3a2';g.beginPath();g.arc(440,75,24,0,Math.PI*2);g.fill();
  g.fillStyle='#ff5388';g.beginPath();g.arc(280,124,39,0,Math.PI*2);g.fill();
  g.fillStyle='#40172c';for(const x of [267,293]){g.beginPath();g.arc(x,116,3.5,0,Math.PI*2);g.fill();}
  g.lineCap='round';g.lineWidth=3;g.strokeStyle='#40172c';g.beginPath();g.arc(280,125,12,.15,Math.PI-.15);g.stroke();
  useSource(c,560,300,'kaitools-example');
  // Keep the offline demonstration ready to run, while leaving the mask editable.
  size.value=92;
  const point={x:280,y:124};start(point);activeStroke=null;cursor=point;refreshSize();
  status('The pink sticker is already selected. Fill the area, then compare with the original.');
 };
 async function fill(){
  if(busy||!original)return;if(!bounds){status('Brush over the object first.',true);return;}
  invalidate();drawImage();$('cursor').hidden=true;
  const x=Math.max(0,Math.floor(bounds.x0)-3),y=Math.max(0,Math.floor(bounds.y0)-3);
  const w=Math.min(image.width,Math.ceil(bounds.x1)+3)-x,h=Math.min(image.height,Math.ceil(bounds.y1)+3)-y;
  if(w*h>MAX_REGION){status('Area spans too much of the image. Edit smaller regions one at a time.',true);return;}
  if(w<1||h<1){status('Brush over the object first.',true);return;}
  busy=true;buttons();status('Filling selected pixels on this device…');
  const thisVersion=version;
  try{
   const rgba=ctx.getImageData(x,y,w,h).data, stencil=brush.getImageData(x,y,w,h).data;
   if(!('Worker' in window))throw new Error('This browser does not support local processing workers.');
   worker=new Worker(new URL('./remove-objects.mjs',import.meta.url),{type:'module'});
   const result=await new Promise((resolve,reject)=>{
    ref=reject;worker.onmessage=e=>e.data.error?reject(new Error(e.data.error)):resolve(e.data);
    worker.onerror=()=>reject(new Error('Local processing could not start.'));
    worker.postMessage({rgba,mask:stencil,width:w,height:h},[rgba.buffer,stencil.buffer]);
   });
   if(thisVersion!==version)return;
   patch={data:new ImageData(result.data,w,h),x,y};drawImage();buttons();
   const blob=await new Promise((resolve,reject)=>image.toBlob(b=>b?resolve(b):reject(new Error('The PNG could not be created.')),'image/png'));
   if(thisVersion!==version)return;
   url=URL.createObjectURL(blob);
   $('save').href=url;$('save').download=(sourceName||'image')+'-edited.png';$('save').hidden=false;
   status('Selection filled. Compare with the original, or download the PNG.');
  }catch(e){if(thisVersion===version)status(e.message,true);}
  finally{if(thisVersion===version){ref=null;worker?.terminate();worker=null;busy=false;buttons();}}
 }
 $('run').onclick=fill;
 addEventListener('pagehide',()=>{if(url)URL.revokeObjectURL(url);worker?.terminate();});
}
