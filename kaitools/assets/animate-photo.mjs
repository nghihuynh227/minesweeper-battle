import {$,bytes,clearDownload,number,showDownload,status} from './common.mjs';
import {withWebmDuration} from './webm.mjs';

const canvas=$('animate-frame');
const ctx=canvas.getContext('2d',{alpha:false});
const layouts={wide:[1280,720],portrait:[720,1280],square:[720,720]};
const fps=24;
const canRecord=!!(ctx&&canvas.captureStream&&typeof MediaRecorder==='function');
let photo=null, label='photo', serial=0, loading=false, job=null;
const settings=['photo','motion','layout','duration','example','animate-clear'];

function syncControls(){
  for(const id of settings)$(id).disabled=!!job;
  $('animate-clear').disabled=!!job||(!photo&&!loading);
  $('render').disabled=!!job||!photo||loading||!canRecord;
  $('animate-cancel').hidden=!job;
}
function draw(t=0){
  if(!ctx)return;
  const [w,h]=layouts[$('layout').value];
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  ctx.fillStyle='#14283c';ctx.fillRect(0,0,w,h);
  if(!photo)return;
  const p=t*t*(3-2*t);
  const preset=$('motion').value;
  const zoom=preset==='zoom-in'?1+.20*p:preset==='zoom-out'?1.20-.20*p:1.18;
  const scale=Math.max(w/photo.width,h/photo.height)*zoom;
  const dw=photo.width*scale,dh=photo.height*scale;
  const trimX=preset==='pan' ? (.08+.84*p)*Math.min(dw-w,w*.18)+(Math.max(0,dw-w-w*.18)/2) : (dw-w)/2;
  const trimY=preset==='slide' ? (.92-.84*p)*Math.min(dh-h,h*.18)+(Math.max(0,dh-h-h*.18)/2) : (dh-h)/2;
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(photo,-trimX,-trimY,dw,dh);
}
function discard(){
  photo?.close?.();
  photo=null;
  label='photo';
  clearDownload();
}
function available(){
  if(!canRecord){status('Video export is not supported by this browser. Try a current desktop Chrome, Edge or Firefox.',true);return false}
  return true;
}
function ready(){
  syncControls();draw();
  if(available())status('Ready. Select a motion and export your video.');
}
$('photo').addEventListener('change',async()=>{
  const file=$('photo').files[0];
  if(!file)return;
  const ticket=++serial;
  discard();loading=true;syncControls();draw();status('Opening photo…');
  $('photo-info').textContent='JPG, PNG or WebP. Up to 15 MB and 25 megapixels.';
  let decoded;
  try{
    if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw new Error('Choose a JPG, PNG or WebP image.');
    if(file.size>15*1024*1024)throw new Error('Choose an image under 15 MB.');
    decoded=await createImageBitmap(file);
    if(ticket!==serial){decoded.close();return}
    if(decoded.width*decoded.height>25000000||Math.max(decoded.width,decoded.height)>12000)
      throw new Error('Choose an image of up to 25 megapixels and 12,000 pixels per side.');
    photo=decoded;
    label=file.name.replace(/\.[^.]+$/,'').slice(0,100)||'photo';
    loading=false;
    $('photo-info').textContent=photo.width+' × '+photo.height+' · '+bytes(file.size);
    ready();
  }catch(error){
    decoded?.close?.();
    if(ticket!==serial)return;
    loading=false;syncControls();
    status(error.name==='InvalidStateError'?'This image could not be decoded. Try another JPG, PNG or WebP.':(error.message||'Could not open the photo.'),true);
  }
});
$('example').addEventListener('click',()=>{
  ++serial;discard();loading=false;$('photo').value='';
  const sample=document.createElement('canvas');sample.width=1000;sample.height=700;
  const brush=sample.getContext('2d');
  const sky=brush.createLinearGradient(0,0,0,700);
  sky.addColorStop(0,'#0b244e');sky.addColorStop(.76,'#f4996a');sky.addColorStop(1,'#f8d48f');
  brush.fillStyle=sky;brush.fillRect(0,0,1000,700);
  brush.fillStyle='#fff0bc';brush.beginPath();brush.arc(670,240,78,0,Math.PI*2);brush.fill();
  for(const [offset,color] of [[0,'#5e5376'],[75,'#445478'],[143,'#203c59']]){
    brush.fillStyle=color;brush.beginPath();brush.moveTo(0,700);brush.lineTo(0,464+offset/2);
    brush.lineTo(237,360+offset);brush.lineTo(347,390+offset);brush.lineTo(505,310+offset);
    brush.lineTo(630,387+offset);brush.lineTo(813,354+offset);brush.lineTo(1000,431+offset);
    brush.lineTo(1000,700);brush.fill();
  }
  brush.fillStyle='#ffffffcb';brush.font='bold 52px system-ui';brush.fillText('Golden Valley',100,550);
  photo=sample;label='golden-valley';
  $('photo-info').textContent='Demo image · 1000 × 700';
  ready();
});
$('animate-clear').addEventListener('click',()=>{
  ++serial;loading=false;$('photo').value='';discard();syncControls();draw();
  $('photo-info').textContent='JPG, PNG or WebP. Up to 15 MB and 25 megapixels.';
  if(available())status('Choose a photo or try the demo.');
});
for(const id of ['motion','layout','duration'])$(id).addEventListener('change',()=>{
  clearDownload();draw();
  if(photo&&canRecord)status('Settings updated. Export a new video when ready.');
});

function makeRecorder(stream){
  const candidates=['video/webm;codecs=vp8','video/webm','video/mp4'];
  for(const mimeType of candidates){
    if(!MediaRecorder.isTypeSupported?.(mimeType))continue;
    try{return new MediaRecorder(stream,{mimeType,videoBitsPerSecond:2500000})}catch{}
  }
  try{return new MediaRecorder(stream,{videoBitsPerSecond:2500000})}
  catch{throw new Error('This browser cannot record video from a photo. Try a current desktop Chrome or Edge.')}
}
function record(seconds,signal){
  const stream=canvas.captureStream(fps);
  let recorder;
  try{recorder=makeRecorder(stream)}catch(error){for(const t of stream.getTracks())t.stop();throw error}
  return new Promise((resolve,reject)=>{
    let raf=0,done=false,start=0,endTimer=0;
    const chunks=[];
    const cleanup=()=>{
      cancelAnimationFrame(raf);clearTimeout(endTimer);
      signal.removeEventListener('abort',abort);
      recorder.ondataavailable=recorder.onerror=recorder.onstop=null;
      for(const t of stream.getTracks())t.stop();
    };
    function fail(error){
      if(done)return;
      done=true;
      if(recorder.state!=='inactive'){try{recorder.stop()}catch{}}
      cleanup();reject(error);
    }
    const abort=()=>fail(new DOMException('Export cancelled','AbortError'));
    signal.addEventListener('abort',abort,{once:true});
    if(signal.aborted){abort();return}
    recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
    recorder.onerror=()=>fail(new Error('Video recording failed. Try a shorter clip or another browser.'));
    recorder.onstop=()=>{
      if(done)return;
      const type=recorder.mimeType||chunks[0]?.type;
      if(!chunks.length||!/^video\/(webm|mp4)\b/i.test(type||'')){
        fail(new Error('Your browser did not create a playable WebM or MP4 file.'));return;
      }
      done=true;
      cleanup();resolve(new Blob(chunks,{type}));
    };
    const frame=at=>{
      const t=Math.min(1,(at-start)/1000/seconds);
      draw(Math.max(0,t));
      $('animate-progress').value=Math.round(t*100);
      if(t<1)raf=requestAnimationFrame(frame);
      else endTimer=setTimeout(()=>{
        if(recorder.state!=='inactive'){try{recorder.stop()}catch(error){fail(error)}}
      },1000/fps);
    };
    try{
      recorder.start(500);
      start=performance.now();draw();raf=requestAnimationFrame(frame);
    }catch(error){fail(error)}
  });
}
$('render').addEventListener('click',async()=>{
  if(job||!photo||!available())return;
  let seconds;
  try{seconds=number('duration',2,10)}catch(error){status(error.message,true);return}
  if(document.hidden){status('Keep this tab visible while exporting.',true);return}
  const item=new AbortController();job=item;syncControls();clearDownload();
  const meter=$('animate-progress');meter.value=0;meter.hidden=false;status('Exporting video…');
  try{
    let blob=await record(seconds,item.signal);
    if(/\/webm\b/i.test(blob.type))blob=await withWebmDuration(blob,seconds);
    if(item.signal.aborted)return;
    const ext=/\/mp4\b/i.test(blob.type)?'mp4':'webm';
    showDownload(blob,label+'-motion.'+ext,$('video-output'));
    status('Done. '+seconds+' seconds · '+ext.toUpperCase()+' · '+bytes(blob.size));
  }catch(error){
    if(error.name!=='AbortError')status(error.message||'Could not export video.',true);
  }finally{
    if(job===item){job=null;syncControls();meter.hidden=true;draw()}
  }
});
function cancel(text){
  if(!job)return;
  job.abort();status(text);
}
$('animate-cancel').addEventListener('click',()=>cancel('Export cancelled. Your photo is still open.'));
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)cancel('Export paused and cancelled because the tab was hidden. Keep it visible and try again.');
});
window.addEventListener('pagehide',()=>{
  if(job)job.abort();
  ++serial;loading=false;discard();
});
syncControls();draw();available();
