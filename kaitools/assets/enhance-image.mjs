const MAX_PIXELS=12_000_000,MAX_EDGE=8000,MAX_BYTES=20*1024**2;
const defaults={denoise:28,sharpen:35,brightness:0,contrast:8};
const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
const paused=()=>new Promise(resolve=>setTimeout(resolve,0));
export function dimensions(w,h,scale=1){
  const width=w*scale,height=h*scale;
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>MAX_EDGE||height>MAX_EDGE||width*height>MAX_PIXELS){
    throw Error(scale===2?'2× exceeds the 8,000 px or 12 MP output limit. Turn off 2× to enhance at the original size.':'This image exceeds the 8,000 px or 12 MP size limit.');
  }
  return {width,height};
}
export async function enhancePixels(input,w,h,settings={},yieldFrame=null){
  const denoise=clamp(Number(settings.denoise)||0,0,80)/100;
  const sharpen=clamp(Number(settings.sharpen)||0,0,85)/100;
  const brightness=clamp(Number(settings.brightness)||0,-25,25)*2.55;
  const contrast=1+clamp(Number(settings.contrast)||0,-30,35)/100;
  const stride=w*4,rowsPerSlice=Math.max(1,Math.floor(100_000/w));
  let softened=input;
  if(denoise){
    softened=new Uint8ClampedArray(input);
    for(let y=0;y<h;y++){
      if(y&&y%rowsPerSlice===0&&yieldFrame)await yieldFrame();
      for(let x=0;x<w;x++){
        const i=(y*w+x)*4,a=input[i+3];
        if(a===0)continue;
        let sumR=input[i]*3,sumG=input[i+1]*3,sumB=input[i+2]*3,weight=3;
        for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
          if((!dx&&!dy)||x+dx<0||x+dx>=w||y+dy<0||y+dy>=h)continue;
          const j=i+dy*stride+dx*4,alpha=input[j+3];
          if(!alpha)continue;
          const diff=Math.max(Math.abs(input[j]-input[i]),Math.abs(input[j+1]-input[i+1]),Math.abs(input[j+2]-input[i+2]));
          if(diff>=42)continue;
          const influence=(1-diff/42)*(alpha/255)*(dx!==0&&dy!==0?0.75:1);
          sumR+=input[j]*influence;sumG+=input[j+1]*influence;sumB+=input[j+2]*influence;weight+=influence;
        }
        softened[i]=input[i]+denoise*(sumR/weight-input[i]);
        softened[i+1]=input[i+1]+denoise*(sumG/weight-input[i+1]);
        softened[i+2]=input[i+2]+denoise*(sumB/weight-input[i+2]);
      }
    }
  }
  if(!sharpen&&!brightness&&contrast===1)return softened===input?new Uint8ClampedArray(input):softened;
  const result=new Uint8ClampedArray(softened);
  for(let y=0;y<h;y++){
    if(y&&y%rowsPerSlice===0&&yieldFrame)await yieldFrame();
    for(let x=0;x<w;x++){
      const i=(y*w+x)*4;
      if(!softened[i+3])continue;
      const left=x>0?i-4:i,right=x<w-1?i+4:i,up=y>0?i-stride:i,down=y<h-1?i+stride:i;
      const wa=softened[left+3]/255,wb=softened[right+3]/255,wc=softened[up+3]/255,wd=softened[down+3]/255,neighbors=wa+wb+wc+wd;
      for(let c=0;c<3;c++){
        const v=softened[i+c];
        const mean=neighbors?(softened[left+c]*wa+softened[right+c]*wb+softened[up+c]*wc+softened[down+c]*wd)/neighbors:v;
        const difference=v-mean;
        const detail=Math.abs(difference)<3?0:clamp(difference,-24,24);
        result[i+c]=(v+detail*sharpen-127.5)*contrast+127.5+brightness;
      }
    }
  }
  return result;
}
function canvas(w,h){
  const el=document.createElement('canvas');el.width=w;el.height=h;return el;
}
function png(el){
  return new Promise((resolve,reject)=>el.toBlob(blob=>blob?resolve(blob):reject(Error('Could not create the PNG. Try a smaller image.')),'image/png'));
}
function mount(){
  const $=id=>document.getElementById('enh-'+id);
  let beforeUrl='',afterUrl='',source=null,epoch=0;
  const dimensionsText=(w,h)=>w.toLocaleString()+' × '+h.toLocaleString();
  const message=(text,error=false)=>{$('status').textContent=text;$('status').classList.toggle('error',error)};
  function clearAfter(){
    if(afterUrl)URL.revokeObjectURL(afterUrl);
    afterUrl='';
    $('after').hidden=true;$('after').removeAttribute('src');
    $('save').hidden=true;$('save').removeAttribute('href');
    $('after-size').textContent='';$('placeholder').hidden=false;
  }
  function readSettings(){
    const config={};
    for(const key of Object.keys(defaults)){
      config[key]=Number($(key).value);
      $(key+'-value').textContent=config[key]===0?'0':String(config[key]);
      $(key).setAttribute('aria-valuetext',String(config[key]));
    }
    return config;
  }
  function refreshScale(){
    if(!source)return;
    try{
      const out=dimensions(source.width,source.height,$('upscale').checked?2:1);
      $('run').disabled=false;
      message('Ready to export '+dimensionsText(out.width,out.height)+' px.');
    }catch(error){$('run').disabled=true;message(error.message,true)}
  }
  async function openImage(file){
    const seq=++epoch;
    source=null;$('settings').disabled=true;$('preview').hidden=true;
    if(beforeUrl){URL.revokeObjectURL(beforeUrl);beforeUrl=''}
    $('before').removeAttribute('src');
    clearAfter();
    if(!file)return;
    try{
      if(!/\.(?:png|jpe?g|webp)$/i.test(file.name)&&!/^image\/(?:png|jpe?g|webp)$/i.test(file.type)){
        throw Error('Choose a PNG, JPEG, or WebP file.');
      }
      if(file.size>MAX_BYTES)throw Error('The image file must be 20 MB or smaller.');
      message('Opening image…');
      const bitmap=await createImageBitmap(file);
      if(seq!==epoch){bitmap.close();return}
      const {width,height}=bitmap;
      try{dimensions(width,height)}catch(error){bitmap.close();throw error}
      // Snapshot once, so animated sources always use the same decoded still frame.
      const original=canvas(width,height);original.getContext('2d').drawImage(bitmap,0,0);
      bitmap.close();
      const still=await png(original);
      if(seq!==epoch)return;
      source={original,width,height,name:file.name};
      beforeUrl=URL.createObjectURL(still);$('before').src=beforeUrl;
      $('before-size').textContent=dimensionsText(width,height)+' px';
      $('preview').hidden=false;$('settings').disabled=false;
      refreshScale();
    }catch(error){
      if(seq===epoch)message(error.name==='InvalidStateError'?'Could not read this image. Try another PNG, JPEG, or WebP.':error.message,true);
    }
  }
  $('input').addEventListener('change',()=>{const file=$('input').files[0];if(file)void openImage(file)});
  for(const key of [...Object.keys(defaults),'upscale'])$(key).addEventListener('input',()=>{
    epoch++;readSettings();clearAfter();refreshScale();
  });
  $('reset').addEventListener('click',()=>{
    for(const [key,value] of Object.entries(defaults))$(key).value=value;
    $('upscale').checked=false;
    epoch++;readSettings();clearAfter();refreshScale();
  });
  $('run').addEventListener('click',async()=>{
    if(!source)return;
    const seq=++epoch,{original,width,height,name}=source;
    clearAfter();$('run').disabled=true;message('Enhancing on this device…');
    const config=readSettings(),scale=$('upscale').checked?2:1;
    const isCurrent=()=>seq===epoch;
    try{
      await paused();if(!isCurrent())return;
      const output=dimensions(width,height,scale),data=original.getContext('2d').getImageData(0,0,width,height);
      const pixels=await enhancePixels(data.data,width,height,config,async()=>{await paused();if(!isCurrent())throw Error('Canceled')});
      if(!isCurrent())return;
      const edited=canvas(width,height);
      edited.getContext('2d').putImageData(new ImageData(pixels,width,height),0,0);
      let final=edited;
      if(scale===2){
        final=canvas(output.width,output.height);
        const ctx=final.getContext('2d');ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
        ctx.drawImage(edited,0,0,output.width,output.height);
      }
      const blob=await png(final);
      if(!isCurrent())return;
      afterUrl=URL.createObjectURL(blob);
      $('after').src=afterUrl;$('after').hidden=false;$('placeholder').hidden=true;
      $('save').href=afterUrl;$('save').download=name.replace(/\.[^.]+$/,'').slice(0,120)+'-enhanced.png';$('save').hidden=false;
      $('after-size').textContent=dimensionsText(output.width,output.height)+' px';
      message('Done. Compare the images or download the enhanced PNG.');
    }catch(error){if(isCurrent())message(error.message,true)}
    finally{if(isCurrent())$('run').disabled=false}
  });
  $('example').addEventListener('click',async()=>{
    $('input').value='';
    const ex=canvas(400,280),ctx=ex.getContext('2d'),width=ex.width,height=ex.height;
    ctx.fillStyle='#313c6b';ctx.fillRect(0,0,width,height);
    ctx.fillStyle='#efa664';ctx.beginPath();ctx.arc(206,117,59,0,Math.PI*2);ctx.fill();
    const ridges=[['#336f7f',[[-5,224],[91,104],[178,202],[271,154],[402,244]]],['#244b63',[[-5,248],[114,179],[195,221],[290,136],[403,219]]]];
    for(const [color,points] of ridges){
      ctx.fillStyle=color;ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
      ctx.lineTo(width,height);ctx.lineTo(0,height);ctx.closePath();ctx.fill();
    }
    const d=ctx.getImageData(0,0,width,height);
    let rng=492;
    for(let i=0;i<d.data.length;i+=4){
      rng=(Math.imul(rng,1664525)+1013904223)>>>0;const noise=(rng>>>27)-15;
      for(let c=0;c<3;c++)d.data[i+c]+=noise;
    }
    ctx.putImageData(d,0,0);
    const seq=++epoch;
    try{const blob=await png(ex);if(seq===epoch)await openImage(new File([blob],'noisy-landscape.png',{type:'image/png'}))}
    catch(error){if(seq===epoch)message(error.message,true)}
  });
  readSettings();
}
if(typeof document!=='undefined'&&document.getElementById('enh-input'))mount();
