import {$,tool,status,number} from './common.mjs';
const groups={
  length:{m:['meter',1],cm:['centimeter',.01],mm:['millimeter',.001],km:['kilometer',1000],in:['inch',.0254],ft:['foot',.3048],mi:['mile',1609.344]},
  mass:{kg:['kilogram',1],g:['gram',.001],mg:['milligram',.000001],lb:['pound',.45359237],oz:['ounce',.028349523125]},
  volume:{l:['liter',1],ml:['milliliter',.001],m3:['cubic meter',1000],gal:['US gallon',3.785411784]},
  temperature:{C:['°C',1],F:['°F',1],K:['K',1]},
};
const intl=n=>new Intl.NumberFormat('en-US',{maximumFractionDigits:8}).format(n);
const money=n=>intl(n)+' VND';
const noun=(n,one,many=one+'s')=>intl(n)+' '+(n===1?one:many);
const lines=s=>s.split(/\r\n|\n|\r/u);
if($('family')){
  const fill=()=>{
    for(const id of ['unit-from','unit-to'])
      $(id).replaceChildren(...Object.entries(groups[$('family').value]).map(([key,[label]])=>new Option(label,key)));
    $('unit-to').selectedIndex=1;
  };
  $('family').onchange=fill;fill();
}
function getResult(){
  switch(tool){
  case 'word-count':{
    let s=$('data').value;
    let n=0; if(typeof Intl.Segmenter==='function'){for(const _ of new Intl.Segmenter('en',{granularity:'grapheme'}).segment(s))n++}else{for(const _ of s)n++}
    return ['Words: '+intl(s.trim()?s.trim().split(/\s+/u).length:0),'Characters (including spaces): '+intl(n),'Lines: '+intl(s?lines(s).length:0)].join('\n');
  }
  case 'clean-text':{
    const src=$('data').value, parts=lines(src);
    if($('mode').value==='blank')return parts.filter(l=>l.trim()).join('\n');
    if($('mode').value==='unique')return [...new Set(parts)].join('\n');
    return parts.map(l=>l.trim().replace(/[^\S\r\n]+/gu,' ')).join('\n');
  }
  case 'date-difference':{
    const a=$('from').valueAsNumber,b=$('to').valueAsNumber;
    if(!Number.isFinite(a)||!Number.isFinite(b)||b<a)throw Error('Choose two valid dates with the end date on or after the start date.');
    const d=(b-a)/86400000;return noun(d,'day')+'\n'+noun(Math.floor(d/7),'week')+' and '+noun(d%7,'day');
  }
  case 'discount':{
    const base=number('price',0,1e12),p=number('percent',0,100),save=Math.round(base*p/100);
    return 'Discounted price: '+money(base-save)+'\nYou save: '+money(save);
  }
  case 'split-bill':{
    const base=number('total',0,1e12),people=number('people',1,10000),fee=Math.round(base*number('fee',0,100)/100);
    const total=base+fee,per=Math.floor(total/people),rem=total%people;
    return 'Service charge: '+money(fee)+'\nTotal: '+money(total)+'\n'+(rem?noun(rem,'person','people')+' × '+money(per+1)+'\n'+noun(people-rem,'person','people')+' × '+money(per):'Per person: '+money(per));
  }
  case 'unit-converter':{
    const v=number('amount',-1e12,1e12), family=$('family').value, from=$('unit-from').value,to=$('unit-to').value,g=groups[family];
    let out;
    if(family==='temperature'){
      const c=from==='C'?v:from==='F'?(v-32)*5/9:v-273.15;
      if(c < -273.15000001)throw Error('Temperature cannot be below 0 K.');
      out=to==='C'?c:to==='F'?c*9/5+32:c+273.15;
    }else{
      if(v<0)throw Error('This value cannot be negative.');
      out=v*g[from][1]/g[to][1];
    }
    const display=n=>n!==0&&Math.abs(n)<1e-8?n.toExponential(6):intl(n);
    return display(v)+' '+g[from][0]+' = '+display(out)+' '+g[to][0];
  }
  }
}
$('run').onclick=()=>{
  try{
    const result=getResult();$('result').textContent=result;$('result').hidden=false;
    $('copy-result').disabled=!result;status(result?'Done.':'No text remains after cleanup.');
  }catch(e){$('result').hidden=true;$('copy-result').disabled=true;status(e.message,true)}
};
$('copy-result').onclick=async()=>{
  try{await navigator.clipboard.writeText($('result').textContent);status('Copied.')}
  catch{status('Clipboard access failed. Select and copy the result manually.',true)}
};
