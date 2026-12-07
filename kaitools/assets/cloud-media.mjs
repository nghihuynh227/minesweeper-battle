import {$,tool,status} from './common.mjs';
import {readGradioOutput} from './gradio-sse.mjs';
const video=tool==='image-to-video';
const ORIGIN=video?'https://zerogpu-aoti-wan2-2-fp8da-aoti-faster.hf.space':'https://black-forest-labs-flux-1-schnell.hf.space';
const API=ORIGIN+'/gradio_api';
const input=$('source-file'), prompt=$('cloud-prompt'), consent=$('cloud-consent'), result=$('generated');
const maxImage=12*1024*1024,maxResult=64*1024*1024;
let selection=null, inputUrl='', outputUrl='', job=null, selecting=0, selectionPending=false;

function setBusy(busy){
  for(const k of ['generate','cloud-example','cloud-clear','cloud-prompt','cloud-consent','source-file','duration','aspect']){
    if($(k))$(k).disabled=busy;
  }
  $('cloud-stop').hidden=!busy;
}
function clearResult(){
  if(outputUrl)URL.revokeObjectURL(outputUrl);
  outputUrl='';
  if(video)result.pause();
  result.removeAttribute('src'); result.hidden=true;
  if(video)result.load();
  $('cloud-save').hidden=true;$('cloud-save').removeAttribute('href');
}
function sourceHint(file,url=''){
  if(inputUrl)URL.revokeObjectURL(inputUrl);
  selection=file;inputUrl=url;
  const preview=$('source-preview');
  if(preview){preview.hidden=!file;if(file)preview.src=inputUrl;else preview.removeAttribute('src')}
}
async function readSource(file,version){
  if(!file){sourceHint(null);return}
  if(!file.size||file.size>maxImage||!/^(image\/(png|jpeg|webp))$/.test(file.type))throw Error('Choose a PNG, JPG or WebP no larger than 12 MB.');
  const bitmap=await createImageBitmap(file);
  try{
    if(!bitmap.width||!bitmap.height||bitmap.width*bitmap.height>24000000)throw Error('Use an image no larger than 24 megapixels.');
    const scale=Math.min(1,768/Math.max(bitmap.width,bitmap.height));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
    const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.92));
    if(!blob)throw Error('Could not prepare this image.');
    if(version===selecting){
      const prepared=new File([blob],'kaitools-source.jpg',{type:'image/jpeg'});
      sourceHint(prepared,URL.createObjectURL(prepared));
      status('Image ready. It has not been uploaded.');
    }
  }finally{bitmap.close()}
}
async function select(file){
  const version=++selecting;
  sourceHint(null);selectionPending=true;
  try{await readSource(file,version)}
  catch(e){if(version===selecting)status(e.message||'Could not read this image.',true)}
  finally{if(version===selecting)selectionPending=false}
}
if(input)input.onchange=()=>select(input.files[0]);
function exampleImage(){
  const c=document.createElement('canvas');c.width=640;c.height=416;
  const g=c.getContext('2d');const sky=g.createLinearGradient(0,0,0,230);
  sky.addColorStop(0,'#3d6888');sky.addColorStop(1,'#edb892');g.fillStyle=sky;g.fillRect(0,0,640,416);
  g.fillStyle='#ffdea6';g.beginPath();g.arc(484,148,43,0,2*Math.PI);g.fill();
  g.fillStyle='#568886';g.fillRect(0,223,640,193);
  g.strokeStyle='#a6cebb';g.lineWidth=2;
  for(let y=238;y<415;y+=17){g.beginPath();g.moveTo(10+y%31,y);g.lineTo(639-y%47,y);g.stroke()}
  g.fillStyle='#fcf4d7';g.beginPath();g.moveTo(203,272);g.lineTo(403,272);g.lineTo(368,303);g.lineTo(230,300);g.closePath();g.fill();
  g.fillStyle='#fff9ed';g.beginPath();g.moveTo(247,273);g.lineTo(302,226);g.lineTo(357,273);g.fill();
  return new Promise(resolve=>c.toBlob(blob=>resolve(new File([blob],'paper-boat.png',{type:'image/png'})),'image/png'));
}
$('cloud-example').onclick=async()=>{
  prompt.value=video?'Gentle ripples move across the lake as the small paper boat rocks on the water. The camera stays still.':
    'A tiny orange lighthouse on a rocky island at twilight, lavender waves and distant fog, cinematic illustration.';
  if(video){input.value='';await select(await exampleImage());}
};
$('cloud-clear').onclick=()=>{
  ++selecting;selectionPending=false;sourceHint(null);clearResult();
  if(input)input.value='';
  prompt.value='';consent.checked=false;status('Cleared.');
};
$('cloud-stop').onclick=()=>job?.controller.abort(new DOMException('Canceled','AbortError'));
async function safeFetch(url,opts){
  const response=await fetch(url,{...opts,credentials:'omit',referrerPolicy:'no-referrer'});
  if(!response.ok){
    if(response.status===429)throw Error('The shared GPU quota is busy or exhausted. Try later or open the provider.');
    if([401,403].includes(response.status))throw Error('The provider declined this request. Open the provider to check its current access rules.');
    throw Error('The generation provider returned HTTP '+response.status+'. Try again later.');
  }
  return response;
}
function seed(){return crypto.getRandomValues(new Uint32Array(1))[0]%2147483647}
async function getPayload(text,signal){
  if(!video){
    const dims={square:[512,512],landscape:[768,512],portrait:[512,768]}[$('aspect').value];
    if(!dims)throw Error('Choose a valid image shape.');
    return [text,seed(),false,...dims,4];
  }
  const seconds=Number($('duration').value);
  if(![1,2,3].includes(seconds))throw Error('Choose a clip length of 1–3 seconds.');
  const data=new FormData();data.append('files',selection);
  status('Sending the selected image to Hugging Face…');
  const file=await safeFetch(API+'/upload',{method:'POST',body:data,signal});
  const paths=await file.json();
  if(!Array.isArray(paths)||typeof paths[0]!=='string'||!paths[0].startsWith('/'))throw Error('The provider did not accept the image.');
  return [{path:paths[0],orig_name:selection.name,meta:{_type:'gradio.FileData'}},text,6,'',seconds,1,1,seed(),false];
}
function approvedUrl(out){
  const path=video?(out?.[0]?.video?.url||out?.[0]?.url):out?.[0]?.url;
  if(typeof path!=='string')throw Error('The provider did not return a usable file.');
  const u=new URL(path,ORIGIN);
  if(u.origin!==ORIGIN||!u.pathname.startsWith('/gradio_api/file='))throw Error('The provider returned an unexpected download address.');
  return u.href;
}
async function resultBlob(response){
  const contentLength=Number(response.headers.get('content-length'))||0;
  if(contentLength>maxResult)throw Error('The result exceeds the download limit.');
  const reader=response.body?.getReader();
  if(!reader)throw Error('The browser could not read the result.');
  const chunks=[];let total=0;
  try{
    while(true){
      const {value,done}=await reader.read();if(done)break;
      total+=value.byteLength;if(total>maxResult)throw Error('The result exceeds the download limit.');
      chunks.push(value);
    }
  }finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
  const raw=new Blob(chunks);
  const b=new Uint8Array(await raw.slice(0,16).arrayBuffer());
  const part=(a,z)=>String.fromCharCode(...b.subarray(a,z));
  let kind;
  if(video&&part(4,8)==='ftyp')kind=['video/mp4','mp4'];
  if(video&&b[0]===26&&b[1]===69&&b[2]===223&&b[3]===163)kind=['video/webm','webm'];
  if(!video&&part(0,4)==='RIFF'&&part(8,12)==='WEBP')kind=['image/webp','webp'];
  if(!video&&b[0]===137&&part(1,4)==='PNG')kind=['image/png','png'];
  if(!video&&b[0]===255&&b[1]===216&&b[2]===255)kind=['image/jpeg','jpg'];
  if(!kind)throw Error('The download is not a recognized '+(video?'video':'image')+' file.');
  return [new Blob(chunks,{type:kind[0]}),kind[1]];
}
$('generate').onclick=async()=>{
  if(job)return;
  const text=prompt.value.trim();
  if(!text||text.length>1000){status('Enter a prompt of up to 1,000 characters.',true);prompt.focus();return}
  if(video&&(!selection||selectionPending)){status('Choose a valid source image before generating.',true);return}
  if(!consent.checked){status('Confirm that you want to send the input to the cloud provider.',true);consent.focus();return}
  const controller=new AbortController(), signal=controller.signal;
  const timer=setTimeout(()=>controller.abort(new DOMException('The public queue took too long. Try again later.','TimeoutError')),5*60*1000);
  job={controller};clearResult();setBusy(true);
  const call=API+'/call/'+(video?'generate_video':'infer');
  try{
    const data=await getPayload(text,signal);
    status('Submitting to the shared GPU queue…');
    const submitted=await safeFetch(call,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({data}),signal});
    const {event_id:id}=await submitted.json();
    if(typeof id!=='string'||!/^[A-Za-z0-9_-]{8,96}$/.test(id))throw Error('The provider did not start the job.');
    status('Queued or generating on Hugging Face. Keep this tab open…');
    const stream=await safeFetch(call+'/'+id,{signal});
    const output=await readGradioOutput(stream.body);
    const file=await safeFetch(approvedUrl(output),{signal});
    const [blob,ext]=await resultBlob(file);
    outputUrl=URL.createObjectURL(blob);
    result.src=outputUrl;result.hidden=false;
    const save=$('cloud-save');save.href=outputUrl;save.download='kaitools-ai-'+(video?'video':'image')+'.'+ext;save.hidden=false;
    status('Generated '+(video?'video':'image')+' ready to preview and download.');
  }catch(e){
    if(signal.aborted)status(signal.reason?.name==='TimeoutError'?signal.reason.message:'Stopped waiting. The upstream job may still complete.',signal.reason?.name==='TimeoutError');
    else status(e instanceof TypeError?'Could not reach the public provider. Check your connection or open the provider.':e.message||'Generation failed.',true);
  }finally{
    clearTimeout(timer);job=null;setBusy(false);
  }
};
