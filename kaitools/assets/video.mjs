import {$,tool,status,bytes,number,filename,canvasBlob,showDownload,clearDownload} from './common.mjs';
import {withWebmDuration} from './webm.mjs';
const player=$('player');
const mediaError='Could not read this video. Try a browser-compatible MP4 (H.264) or WebM file.';
let obj='',file=null,busy=false,selected=0,controller;
const finite=v=>Number.isFinite(v)&&v>0;
const formatted=v=>(Math.round(v*100)/100).toLocaleString('en-US',{maximumFractionDigits:2});
function waitFor(el,ev,signal,timeout=10000){
  return new Promise((resolve,reject)=>{
    const done=error=>{
      clearTimeout(timer);el.removeEventListener(ev,good);el.removeEventListener('error',bad);
      signal?.removeEventListener('abort',abort);error?reject(error):resolve();
    };
    const good=()=>done(),bad=()=>done(new Error(mediaError)),abort=()=>done(new DOMException('Canceled','AbortError'));
    const timer=setTimeout(()=>bad(),timeout);
    el.addEventListener(ev,good,{once:true});el.addEventListener('error',bad,{once:true});
    if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});
  });
}
async function seek(el,t,signal){
  if(el.readyState>=2&&!el.seeking&&Math.abs(el.currentTime-t)<.001)return;
  if(Math.abs(el.currentTime-t)<.001&&!el.seeking){await waitFor(el,'loadeddata',signal);return}
  const acquired=waitFor(el,'seeked',signal);
  el.currentTime=t;await acquired;
}
async function selectFile(){
  const epoch=++selected;
  clearDownload();
  if(obj)URL.revokeObjectURL(obj);obj='';
  player.pause();player.removeAttribute('src');player.load();player.hidden=true;
  $('details').hidden=true;if($('run'))$('run').disabled=true;
  file=$('file').files[0]||null;if(!file){status('Choose a file to get started.');return}
  if(!file.size||file.size>250*1024*1024){status('Video files must be non-empty and no larger than 250 MB.',true);return}
  status('Loading video…');
  if($('at'))$('at').value='0';
  if($('start')){$('start').value='0';$('end').value=''}
  obj=URL.createObjectURL(file);player.src=obj;
  try{
    if(player.readyState<1)await waitFor(player,'loadedmetadata',undefined,15000);
    if(epoch!==selected)return;
    if(!player.videoWidth||!player.videoHeight||!finite(player.duration))throw Error('Could not read dimensions or a finite duration for this video.');
    player.hidden=false;
    const dur=player.duration;
    $('details').textContent=player.videoWidth+' × '+player.videoHeight+' px · '+formatted(dur)+' seconds · '+bytes(file.size);
    $('details').hidden=false;
    if($('at'))$('at').max=dur;
    if($('start')){$('start').max=dur;$('end').max=dur;if(!$('end').value)$('end').value=Math.min(dur,90)}
    if($('run'))$('run').disabled=false;
    status(tool==='video-info'?'Video details are ready.':'Video ready. Preview it or export a file.');
  }catch(e){if(epoch===selected){player.hidden=true;status(e.message,true)}}
}
$('file').onchange=selectFile;
const stamp=id=>{if(finite(player.duration))$(id).value=Math.min(player.duration,Math.round(player.currentTime*100)/100)};
if($('use-current'))$('use-current').onclick=()=>stamp('at');
if($('mark-start'))$('mark-start').onclick=()=>stamp('start');
if($('mark-end'))$('mark-end').onclick=()=>stamp('end');
if($('cancel'))$('cancel').onclick=()=>controller?.abort();

function encoding(audioOnly){
  if(!window.MediaRecorder)throw Error('This browser does not support media encoding. Try a recent version of Chrome or Edge.');
  const types=audioOnly?[
    ['audio/webm;codecs=opus','webm'],['audio/ogg;codecs=opus','ogg'],['audio/mp4','m4a']
  ]:[
    ['video/webm;codecs=vp8,opus','webm'],['video/webm','webm'],['video/mp4','mp4']
  ];
  const output=types.find(([m])=>MediaRecorder.isTypeSupported(m));
  if(!output)throw Error('No supported output format was found.');
  return output;
}
async function encode(start,end,audioOnly,includeAudio,signal){
  const [mimeType,ext]=encoding(audioOnly);
  const clone=document.createElement('video');clone.playsInline=true;clone.preload='auto';
  clone.setAttribute('aria-hidden','true');
  clone.style.cssText='position:fixed;width:1px;height:1px;left:-5px;top:0;pointer-events:none';
  const cv=document.createElement('canvas'),ct=cv.getContext('2d');
  let stream, audioContext, mediaSource, dest, watch, recorder, cap;
  const parts=[];
  try{
    if(includeAudio){
      const Audio=window.AudioContext||window.webkitAudioContext;
      if(!Audio)throw Error('This browser does not support audio processing.');
      audioContext=new Audio();
      const resumed=audioContext.resume();
      mediaSource=audioContext.createMediaElementSource(clone);
      dest=audioContext.createMediaStreamDestination();
      mediaSource.connect(dest);
      await resumed;
    }else clone.muted=true;
    if(signal.aborted)throw new DOMException('Canceled','AbortError');
    document.body.append(clone);clone.src=obj;
    if(clone.readyState<2)await waitFor(clone,'loadeddata',signal);
    await seek(clone,Math.min(start,Math.max(0,clone.duration-.001)),signal);
    if(signal.aborted)throw new DOMException('Canceled','AbortError');
    stream=new MediaStream();
    if(!audioOnly){
      const scale=Math.min(1,1280/Math.max(clone.videoWidth,clone.videoHeight));
      cv.width=Math.max(2,Math.floor(clone.videoWidth*scale/2)*2);
      cv.height=Math.max(2,Math.floor(clone.videoHeight*scale/2)*2);
      if(typeof cv.captureStream!=='function')throw Error('This browser does not support encoding video frames.');
      ct.drawImage(clone,0,0,cv.width,cv.height);
      cap=cv.captureStream(30);cap.getVideoTracks().forEach(t=>stream.addTrack(t));
    }
    if(dest)dest.stream.getAudioTracks().forEach(t=>stream.addTrack(t));
    recorder=new MediaRecorder(stream,audioOnly?{mimeType,audioBitsPerSecond:128000}:{mimeType,videoBitsPerSecond:3500000});
    const complete=new Promise((resolve,reject)=>{
      let stopped=false,delay,began,elapsed;
      const cleanup=()=>{clearTimeout(delay);signal.removeEventListener('abort',stop);document.removeEventListener('visibilitychange',visible)};
      const stop=()=>{
        if(stopped)return;stopped=true;elapsed=(performance.now()-began)/1000;
        if(recorder.state!=='inactive')recorder.stop();clone.pause();
      };
      const visible=()=>{if(document.hidden)controller.abort()};
      recorder.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};
      recorder.onstop=()=>{
        cleanup();
        if(signal.aborted){reject(new DOMException('Canceled','AbortError'));return}
        if(!parts.length){reject(new Error('No output file was created.'));return}
        resolve(withWebmDuration(new Blob(parts,{type:recorder.mimeType||mimeType}),elapsed));
      };
      recorder.onerror=()=>{cleanup();reject(new Error('Encoding failed in this browser.'))};
      try{
        recorder.start(250);began=performance.now();
        signal.addEventListener('abort',stop,{once:true});
        document.addEventListener('visibilitychange',visible);
        delay=setTimeout(()=>{cleanup();reject(new Error('Export was interrupted. Keep this tab visible and try again.'));stop()},(end-start+12)*1000);
        const frame=()=>{
          if(stopped||signal.aborted){stop();return}
          if(clone.currentTime>=end||clone.ended){$('progress').value=1;stop();return}
          if(!audioOnly)ct.drawImage(clone,0,0,cv.width,cv.height);
          $('progress').value=Math.min(1,Math.max(0,(clone.currentTime-start)/(end-start)));
          watch=requestAnimationFrame(frame);
        };
        clone.play().then(frame).catch(()=>{cleanup();reject(new Error('The clip could not play for export. Keep this tab visible and try again.'));stop()});
      }catch(e){cleanup();reject(e)}
    });
    return [await complete,ext];
  }finally{
    cancelAnimationFrame(watch);if(recorder?.state==='recording')recorder.stop();
    clone.pause();clone.removeAttribute('src');clone.load();clone.remove();
    stream?.getTracks().forEach(t=>t.stop());cap?.getTracks().forEach(t=>t.stop());
    dest?.stream.getTracks().forEach(t=>t.stop());mediaSource?.disconnect();if(audioContext)await audioContext.close();
  }
}
if($('run'))$('run').onclick=async()=>{
  if(busy||!file||!finite(player.duration))return;
  busy=true;clearDownload();player.pause();
  $('run').disabled=true;$('file').disabled=true;controller=new AbortController();
  try{
    if(tool==='video-frame'){
      const t=number('at',0,player.duration);
      status('Capturing frame…');
      await seek(player,Math.min(t,Math.max(0,player.duration-.01)),controller.signal);
      if(player.videoWidth*player.videoHeight>24000000)throw Error('This frame is too large to export as a PNG.');
      const cv=document.createElement('canvas');cv.width=player.videoWidth;cv.height=player.videoHeight;
      cv.getContext('2d').drawImage(player,0,0);
      showDownload(await canvasBlob(cv),filename(file,'frame-'+Math.round(t*1000)+'ms','png'),$('preview'));
      status('Captured at '+formatted(t)+' seconds.');
    }else{
      const duration=player.duration, start=$('start')?number('start',0,duration):0,end=$('end')?number('end',0,duration):duration;
      if(end-start<.1)throw Error('The end time must be at least 0.1 seconds after the start time.');
      if(end-start>90.00001)throw Error('Export limit: 90 seconds. Use Trim Video to shorten the clip first.');
      $('progress').hidden=false;$('progress').value=0;$('cancel').hidden=false;
      status('Exporting in real time. Keep this tab visible…');
      const audioOnly=tool==='extract-audio';
      const [blob,ext]=await encode(start,end,audioOnly,tool!=='mute-video',controller.signal);
      showDownload(blob,filename(file,tool,ext),$(audioOnly?'audio-output':'video-output'));
      status('Exported '+ext.toUpperCase()+' · '+bytes(blob.size)+'.');
    }
  }catch(e){status(e.name==='AbortError'?'Canceled. Keep this tab visible during export.':e.message,e.name!=='AbortError')}
  finally{
    busy=false;$('run').disabled=false;$('file').disabled=false;$('cancel').hidden=true;
    if($('progress'))$('progress').hidden=true;
  }
};
