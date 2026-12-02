'use strict';

(function (publish) {
const ROUTE=[[.1,3],[6.8,3],[6.8,7.2],[12.7,7.2],[12.7,12.2],[17.7,12.2]];
const PADS=[[3.3,4.65],[5.12,6.53],[8.7,5.5],[10.38,8.92],[14.38,9.78],[14.8,13.9]];
const BASE=[17.85,12.2];
const TROOPS=[
  {name:'Trinh sát',icon:'♞',cost:30,hp:47,speed:2.55,armor:0,desc:'Chạy nhanh, ít máu'},
  {name:'Bộ binh',icon:'⚔',cost:60,hp:117,speed:1.72,armor:.08,desc:'Tốc độ và sức chịu đòn cân bằng'},
  {name:'Thiết giáp',icon:'⬟',cost:100,hp:225,speed:1.28,armor:.28,desc:'Máu cao, giảm sát thương từ Tháp cung'}
];
const TOWERS=[
  {name:'Tháp cung',icon:'➶',cost:75,damage:24,rate:.7,range:3.5,desc:'Bắn nhanh vào một mục tiêu'},
  {name:'Pháo đá',icon:'✹',cost:115,damage:40,rate:1.65,range:3.9,splash:1.5,desc:'Gây sát thương lan, xuyên giáp'}
];
const segments=[];
let length=0;
for(let i=1;i<ROUTE.length;i++){
  const [x,z]=ROUTE[i-1], [endX,endZ]=ROUTE[i];
  const run=Math.hypot(endX-x,endZ-z);
  segments.push({x,z,endX,endZ,start:length,run});
  length+=run;
}
function position(progress){
  for(const s of segments){
    if(progress<=s.start+s.run){
      const t=(progress-s.start)/s.run;
      return {x:s.x+(s.endX-s.x)*t,z:s.z+(s.endZ-s.z)*t,dx:(s.endX-s.x)/s.run,dz:(s.endZ-s.z)/s.run};
    }
  }
  return {x:BASE[0],z:BASE[1],dx:1,dz:0};
}


const limit=60;

function createMatch(){
  return {
    elapsed:0,winner:null,ended:false,
    sides:Array.from({length:2},()=>({
      hp:6,gold:180,towers:PADS.map(()=>null),units:[],effects:[],income:0,
      lastSend:-1,noticeUntil:0,noticeText:''
    }))
  };
}

function upgradeCost(tower){
  return tower && tower.level<3 ? 55+tower.level*25+(tower.type===1?25:0) : null;
}

function feedback(side,label,elapsed){
  side.noticeText=label;
  side.noticeUntil=elapsed+2.2;
}

function command(match,index,id,slot){
  if(match.ended||!Number.isInteger(id)||id<0||id>5||
    !Number.isInteger(slot)||slot<0||slot>=PADS.length)return false;
  const side=match.sides[index],enemy=match.sides[1-index],elapsed=match.elapsed;
  const tower=side.towers[slot];
  const cost=id===2?upgradeCost(tower):id<2?TOWERS[id].cost:TROOPS[id-3].cost;
  if((id<2&&tower)||cost===null){
    feedback(side,tower?'Bệ đã có tháp':'Hãy xây tháp trước',elapsed);
    return false;
  }
  if(side.gold<cost){
    feedback(side,'Chưa đủ vàng',elapsed);
    return false;
  }
  if(id>=3){
    if(elapsed-side.lastSend<.25)return false;
    if(enemy.units.length>=limit){
      feedback(side,'Đã đạt giới hạn lính trên đường',elapsed);
      return false;
    }
    const type=id-3,data=TROOPS[type];
    enemy.units.push({type,progress:0,hp:data.hp,wobble:enemy.units.length*.85,hit:0});
    side.lastSend=elapsed;
    feedback(side,'Đã gửi '+data.name+' sang đối thủ',elapsed);
  }else if(id===2){
    tower.level++;
    feedback(side,TOWERS[tower.type].name+' lên cấp '+tower.level,elapsed);
  }else{
    side.towers[slot]={type:id,level:1,cooldown:.1};
    feedback(side,'Đã xây '+TOWERS[id].name,elapsed);
  }
  side.gold-=cost;
  return true;
}

function simulate(match,dt){
  if(match.ended)return;
  match.elapsed+=dt;
  for(const side of match.sides){
    side.income+=dt;
    if(side.income>=1-1e-8){
      side.income-=1;
      side.gold+=8;
    }
    for(const unit of side.units){
      Object.assign(unit,position(unit.progress));
      unit.hit=Math.max(0,unit.hit-dt);
    }
    side.towers.forEach((tower,slot)=>{
      if(!tower)return;
      tower.cooldown=Math.max(0,tower.cooldown-dt);
      if(tower.cooldown>0)return;
      const spec=TOWERS[tower.type], [x,z]=PADS[slot], range=spec.range+(tower.level-1)*.5;
      let target=null;
      for(const unit of side.units){
        if(unit.hp>0&&Math.hypot(unit.x-x,unit.z-z)<=range&&(!target||unit.progress>target.progress))target=unit;
      }
      if(!target)return;
      tower.cooldown=spec.rate;
      const damage=spec.damage*(1+(tower.level-1)*.53);
      for(const unit of side.units){
        if(unit.hp<=0)continue;
        const direct=unit===target;
        if(direct||(spec.splash&&Math.hypot(unit.x-target.x,unit.z-target.z)<=spec.splash)){
          unit.hp-=damage*(direct?1:.72)*(tower.type===0?1-TROOPS[unit.type].armor:1);
          unit.hit=.18;
        }
      }
      side.effects.push({type:tower.type,x,z,height:1.9+(tower.level-1)*.2,tx:target.x,tz:target.z,time:.23});
    });
    const survivors=[];
    for(const unit of side.units){
      const data=TROOPS[unit.type];
      if(unit.hp<=0){
        side.gold+=data.cost/2;
        side.effects.push({type:2,x:unit.x,z:unit.z,reward:data.cost/2,time:.8});
        continue;
      }
      unit.progress+=data.speed*dt;
      if(unit.progress>=length){
        side.hp=Math.max(0,side.hp-1);
        side.effects.push({type:3,x:BASE[0],z:BASE[1],time:.55});
        feedback(side,'Nhà chính mất 1 máu',match.elapsed);
      }else survivors.push(unit);
    }
    side.units=survivors;
    for(const effect of side.effects)effect.time-=dt;
    side.effects=side.effects.filter(effect=>effect.time>0);
  }
  if(match.sides.some(side=>side.hp===0)){
    match.winner=match.sides.every(side=>side.hp===0)?null:match.sides[0].hp>0?0:1;
    match.ended=true;
  }
}


publish({ROUTE,PADS,BASE,TROOPS,TOWERS,segments,length,position,limit,createMatch,upgradeCost,command,simulate});
})(simulation=>{
  if(typeof module==='object'&&module.exports)module.exports=simulation;
  else globalThis.SongThanh=simulation;
});
