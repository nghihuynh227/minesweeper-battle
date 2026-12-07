import {$,status} from './common.mjs';
const MAX=500000,LINES=4000;
const left=$('input'),right=$('extra');
const sizes=value=>value?value.replace(/\r\n?/g,'\n').split('\n'):[];
let rows=[],generation=0;
const make=(tag,cls,txt='')=>{const el=document.createElement(tag);el.className=cls;el.textContent=txt;return el};
const tally=(area,id)=>{
  const n=sizes(area.value).length;
  $(id+'-count').textContent=n+' '+(n===1?'line':'lines');
};
const hide=()=>{$('diff-result').hidden=true;rows=[];generation++};
for(const area of [left,right]){
  const id=area.id, picker=$(id+'-file');
  let fileSeq=0;
  area.oninput=()=>{fileSeq++;tally(area,id);hide();status('')};
  async function load(file){
    if(!file)return;
    const stamp=++fileSeq;
    try{
      if(file.size>MAX*4)throw Error('Choose a text file under 2 MB.');
      const value=await file.text();
      if(stamp!==fileSeq)return;
      if(value.includes('\0'))throw Error('Choose a plain text or UTF-8 source file.');
      if(value.length>MAX)throw Error('Each side supports up to 500,000 characters.');
      area.value=value;area.oninput();status('Loaded '+file.name+'.');
    }catch(e){if(stamp===fileSeq)status(e.message,true)}
  }
  picker.onchange=()=>{load(picker.files[0]);picker.value=''};
  area.ondragover=e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault()};
  area.ondrop=e=>{const file=e.dataTransfer.files[0];if(file){e.preventDefault();load(file)}};
}
function cell(value,index,state){
  const part=make('div','diff-cell '+state);
  if(index!==null){part.append(make('span','line-no',String(index)),make('span','line-sign',state==='added'?'+':state==='removed'?'−':' '),make('code','line-text',value));}
  else part.setAttribute('aria-hidden','true');
  return part;
}
function draw(){
  const container=$('diff-lines'), frag=document.createDocumentFragment();
  const changed=$('changes-only').checked;
  for(const r of rows){
    if(changed&&!r.change)continue;
    const el=make('div','diff-row');
    el.append(cell(r.a,r.an,r.change?r.an===null?'blank':'removed':'same'),cell(r.b,r.bn,r.change?r.bn===null?'blank':'added':'same'));
    frag.append(el);
  }
  if(!frag.childNodes.length)frag.append(make('p','diff-empty','No changed lines to show.'));
  container.replaceChildren(frag);
}
async function compare(){
  const a=sizes(left.value), b=sizes(right.value), seq=++generation;
  if(!a.length&&!b.length){status('Enter or open text on at least one side.',true);return}
  if([a,b].some(x=>x.length>LINES)||[left,right].some(x=>x.value.length>MAX)){
    status('Compare up to 4,000 lines and 500,000 characters per side. Split larger files into sections.',true);return;
  }
  if(!globalThis.Diff?.diffArrays){status('The comparison engine could not load. Refresh and try again.',true);return}
  const ignore=$('ignore-spaces').checked, normalize=s=>ignore?s.replace(/\s+/g,' ').trim():s;
  status('Comparing…');
  const change=await new Promise(resolve=>globalThis.Diff.diffArrays(a.map(normalize),b.map(normalize),{timeout:650,callback:resolve}));
  if(generation!==seq)return;
  if(!change){status('These files are too different to compare quickly. Try smaller sections.',true);return}
  rows=[];let aPos=0,bPos=0,added=0,removed=0;
  for(let i=0;i<change.length;){
    let c=change[i];
    if(!c.added&&!c.removed){
      for(let n=0;n<c.count;n++){rows.push({a:a[aPos],an:++aPos,b:b[bPos],bn:++bPos,change:false})}
      i++;continue;
    }
    let minus=0,plus=0;
    while(i<change.length&&(change[i].added||change[i].removed)){
      if(change[i].added)plus+=change[i].count;else minus+=change[i].count;i++;
    }
    removed+=minus;added+=plus;
    for(let n=0;n<Math.max(minus,plus);n++)rows.push({
      a:n<minus?a[aPos]:null,an:n<minus?++aPos:null,
      b:n<plus?b[bPos]:null,bn:n<plus?++bPos:null,change:true
    });
  }
  $('diff-result').hidden=false;draw();
  status(added||removed?'+'+added+' added / −'+removed+' removed.':'No differences'+(ignore?' after ignoring whitespace.':'.'));
}
$('compare-run').onclick=compare;
$('compare-example').onclick=()=>{
  left.value='Project: Website refresh\nTests passed: 12\nRelease: Pending';
  right.value='Project: Website refresh\nTests passed: 16\nReview: Complete\nRelease: Pending';
  left.oninput();right.oninput();compare();
};
$('compare-clear').onclick=()=>{left.value='';right.value='';left.oninput();right.oninput();left.focus()};
$('compare-swap').onclick=()=>{[left.value,right.value]=[right.value,left.value];left.oninput();right.oninput();status('Sides swapped.')};
$('changes-only').onchange=draw;
$('ignore-spaces').onchange=()=>{if(left.value||right.value)compare()};
