import {$,tool,status,bytes,number,filename,canvasBlob,showDownload,clearDownload} from './common.mjs';
let source=null, epoch=0, file=null;
const types=new Set(['image/jpeg','image/png','image/webp','image/gif','image/avif','image/bmp','image/x-ms-bmp']);
function release(){
  source?.close?.(); source=null;
  $('preview').hidden=true; $('preview').removeAttribute('src');
  $('details').hidden=true; clearDownload();
}
$('file').onchange=async()=>{
  const token=++epoch; release();
  file=$('file').files[0];
  if($('run'))$('run').disabled=true;
  if(!file){status('Choose a file to get started.');return}
  const selected=file;
  status('Loading image…');
  try {
    if(!selected.size||selected.size>30*1024*1024||(selected.type&&!types.has(selected.type))||
        (!selected.type&&!/\.(png|jpe?g|webp|gif|avif|bmp)$/i.test(selected.name)))throw Error('Choose a supported image up to 30 MB.');
    const bitmap=await createImageBitmap(selected);
    if(epoch!==token){bitmap.close();return}
    if(!bitmap.width||!bitmap.height||bitmap.width*bitmap.height>24000000||Math.max(bitmap.width,bitmap.height)>8192){
      bitmap.close();throw Error('Images can be up to 24 megapixels and 8192 px on either side.');
    }
    source=bitmap;
    $('details').textContent=bitmap.width+' × '+bitmap.height+' px · '+bytes(selected.size)+' · '+(selected.type||'image');
    $('details').hidden=false;
    if(tool==='image-info'){status('Image details are ready.');return}
    $('run').disabled=false; status('Image ready. Choose your settings and process it.');
  }catch(e){if(epoch===token)status(e?.message||'Could not read this image.',true)}
};
if($('quality'))$('quality').oninput=()=>$('q').textContent=$('quality').value+'%';
if($('ratio'))$('ratio').onchange=()=>$('custom').hidden=$('ratio').value!=='custom';
if($('run'))$('run').onclick=async()=>{
  if(!source)return;
  const token=epoch, selected=file;
  clearDownload();
  $('run').disabled=true; status('Processing image…');
  try{
    let {width:w,height:h}=source, sw=w,sh=h,sx=0,sy=0, imageW=w,imageH=h;
    const type=$('format')?.value||'image/png', angle=Number($('rotation')?.value||0);
    if(tool==='resize-image'){
      const p=number('pixels',1,8192);
      if($('dimension').value==='height'){imageW=Math.max(1,Math.round(w*p/h));imageH=p}
      else{imageW=p;imageH=Math.max(1,Math.round(h*p/w))}
    }
    if(tool==='crop-image'){
      const v=$('ratio').value;
      const [x,y]=v==='custom'?[number('ratio-w',1,100),number('ratio-h',1,100)]:v.split(':').map(Number);
      const a=Math.min(w/x,h/y);
      sw=Math.max(1,Math.floor(a*x+1e-8));sh=Math.max(1,Math.floor(a*y+1e-8));
      sx=Math.floor((w-sw)/2);sy=Math.floor((h-sh)/2);imageW=sw;imageH=sh;
    }
    const swapped=angle===90||angle===270;
    const outW=swapped?imageH:imageW,outH=swapped?imageW:imageH;
    if(outW*outH>24000000||Math.max(outW,outH)>8192)throw Error('Output is too large. Choose smaller dimensions.');
    const cv=document.createElement('canvas');
    cv.width=outW;cv.height=outH;
    const ct=cv.getContext('2d');
    if(type==='image/jpeg'){ct.fillStyle='white';ct.fillRect(0,0,outW,outH)}
    ct.imageSmoothingQuality='high';ct.translate(outW/2,outH/2);
    const flip=$('flip')?.value;
    ct.scale(flip==='x'?-1:1,flip==='y'?-1:1);
    ct.rotate(angle*Math.PI/180);
    ct.drawImage(source,sx,sy,sw,sh,-imageW/2,-imageH/2,imageW,imageH);
    const blob=await canvasBlob(cv,type,$('quality')?Number($('quality').value)/100:0.92);
    if(epoch!==token)return;
    const ext=type==='image/jpeg'?'jpg':type.split('/')[1];
    showDownload(blob,filename(selected,tool,ext),$('preview'));
    let msg=outW+' × '+outH+' px · '+bytes(selected.size)+' → '+bytes(blob.size);
    if(tool==='compress-image')msg+=blob.size<selected.size?' · '+Math.round((1-blob.size/selected.size)*100)+'% smaller.':' · The output is not smaller. Try a lower quality.';
    status(msg);
  }catch(e){if(epoch===token)status(e.message,true)}
  finally{if(epoch===token)$('run').disabled=false}
};
