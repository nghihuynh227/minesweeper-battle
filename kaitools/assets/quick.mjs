import {$,tool,status,number} from './common.mjs';
const groups={
  length:{m:['mét',1],cm:['centimét',.01],mm:['milimét',.001],km:['kilômét',1000],in:['inch',.0254],ft:['foot',.3048],mi:['dặm',1609.344]},
  mass:{kg:['kilôgam',1],g:['gam',.001],mg:['miligam',.000001],lb:['pound',.45359237],oz:['ounce',.028349523125]},
  volume:{l:['lít',1],ml:['mililít',.001],m3:['mét khối',1000],gal:['gallon Mỹ',3.785411784]},
  temperature:{C:['°C',1],F:['°F',1],K:['K',1]},
};
const intl=n=>new Intl.NumberFormat('vi-VN',{maximumFractionDigits:8}).format(n);
const money=n=>intl(n)+' ₫';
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
    let n=0; if(typeof Intl.Segmenter==='function'){for(const _ of new Intl.Segmenter('vi',{granularity:'grapheme'}).segment(s))n++}else{for(const _ of s)n++}
    return ['Số từ: '+intl(s.trim()?s.trim().split(/\s+/u).length:0),'Ký tự (kể cả khoảng trắng): '+intl(n),'Dòng: '+intl(s?lines(s).length:0)].join('\n');
  }
  case 'clean-text':{
    const src=$('data').value, parts=lines(src);
    if($('mode').value==='blank')return parts.filter(l=>l.trim()).join('\n');
    if($('mode').value==='unique')return [...new Set(parts)].join('\n');
    return parts.map(l=>l.trim().replace(/[^\S\r\n]+/gu,' ')).join('\n');
  }
  case 'date-difference':{
    const a=$('from').valueAsNumber,b=$('to').valueAsNumber;
    if(!Number.isFinite(a)||!Number.isFinite(b)||b<a)throw Error('Chọn hai ngày hợp lệ, ngày kết thúc không được trước ngày bắt đầu.');
    const d=(b-a)/86400000;return intl(d)+' ngày\n'+intl(Math.floor(d/7))+' tuần và '+d%7+' ngày';
  }
  case 'discount':{
    const base=number('price',0,1e12),p=number('percent',0,100),save=Math.round(base*p/100);
    return 'Giá sau giảm: '+money(base-save)+'\nTiết kiệm: '+money(save);
  }
  case 'split-bill':{
    const base=number('total',0,1e12),people=number('people',1,10000),fee=Math.round(base*number('fee',0,100)/100);
    const total=base+fee,per=Math.floor(total/people),rem=total%people;
    return 'Phí thêm: '+money(fee)+'\nTổng: '+money(total)+'\n'+(rem?intl(rem)+' người × '+money(per+1)+'\n'+intl(people-rem)+' người × '+money(per):'Mỗi người: '+money(per));
  }
  case 'unit-converter':{
    const v=number('amount',-1e12,1e12), family=$('family').value, from=$('unit-from').value,to=$('unit-to').value,g=groups[family];
    let out;
    if(family==='temperature'){
      const c=from==='C'?v:from==='F'?(v-32)*5/9:v-273.15;
      if(c < -273.15000001)throw Error('Nhiệt độ không thể thấp hơn 0 K.');
      out=to==='C'?c:to==='F'?c*9/5+32:c+273.15;
    }else{
      if(v<0)throw Error('Đại lượng này không được âm.');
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
    $('copy-result').disabled=!result;status(result?'Đã tính xong.':'Không còn nội dung sau khi dọn.');
  }catch(e){$('result').hidden=true;$('copy-result').disabled=true;status(e.message,true)}
};
$('copy-result').onclick=async()=>{
  try{await navigator.clipboard.writeText($('result').textContent);status('Đã sao chép.')}
  catch{status('Không thể sao chép tự động. Hãy chọn phần kết quả để chép.',true)}
};
