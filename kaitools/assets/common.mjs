export const $=id=>document.getElementById(id);
export const tool=document.querySelector('[data-tool]').dataset.tool;
export function status(text,error=false){
  $('message').textContent=text;
  $('message').classList.toggle('error',error);
}
export const bytes=n=>n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KB':(n/1048576).toFixed(2)+' MB';
export const number=(id,min,max)=>{
  const el=$(id),v=el.valueAsNumber;
  if(!Number.isFinite(v)||v<min||v>max||(el.step==='1'&&!Number.isInteger(v))) {
    throw new Error('Check the field “'+el.labels?.[0]?.textContent+'” ('+min+'–'+max+').');
  }
  return v;
};
export const filename=(file,suffix,ext)=>file.name.replace(/\.[^.]+$/,'').slice(0,120)+'-'+suffix+'.'+ext;
let resultUrl='';
export function showDownload(blob,name,preview=null){
  clearDownload();
  resultUrl=URL.createObjectURL(blob);
  const a=$('save');
  a.href=resultUrl; a.download=name; a.hidden=false;
  if(preview){preview.src=resultUrl;preview.hidden=false}
}
export function clearDownload(){
  const a=$('save');
  if(!a)return;
  a.hidden=true; a.removeAttribute('href');
  if(resultUrl){URL.revokeObjectURL(resultUrl);resultUrl=''}
  for(const id of ['video-output','audio-output','preview']) {
    const el=$(id); if(el){el.hidden=true;el.removeAttribute('src');el.load?.()}
  }
}
export function canvasBlob(canvas,type='image/png',quality){
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>
    blob&&blob.type===type?resolve(blob):reject(new Error('Your browser does not support the selected output format.')),type,quality));
}
