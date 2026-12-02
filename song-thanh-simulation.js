'use strict';

(function (publish) {
const ROUTE=[[.1,3],[6.8,3],[6.8,7.2],[12.7,7.2],[12.7,12.2],[17.7,12.2]];
const PADS=[[3.3,4.65],[5.12,6.53],[8.7,5.5],[10.38,8.92],[14.38,9.78],[14.8,13.9]];
const BASE=[17.85,12.2];
const TROOPS=[
  {name:'Trinh sát',icon:'♞',cost:30,hp:47,speed:2.55,armor:0,desc:'Chạy nhanh, ít máu'},
  {name:'Bộ binh',icon:'⚔',cost:60,hp:117,speed:1.72,armor:.08,desc:'Tốc độ và sức chịu đòn cân bằng'},
  {name:'Thiết giáp',icon:'⬟',cost:100,hp:225,speed:1.28,armor:.28,desc:'Máu cao, giảm sát thương từ Tháp cung'},
  {name:'Xe công thành',icon:'▣',cost:150,hp:300,speed:1.08,armor:.18,baseDamage:2,desc:'Đi chậm, chịu đòn tốt và gây 2 sát thương lên nhà chính'}
];
const TOWERS=[
  {name:'Tháp cung',icon:'➶',cost:75,damage:24,rate:.7,range:3.5,desc:'Bắn nhanh vào một mục tiêu'},
  {name:'Pháo đá',icon:'✹',cost:115,damage:40,rate:1.65,range:3.9,splash:1.5,desc:'Gây sát thương lan, xuyên giáp'},
  {name:'Tháp băng',icon:'❄',cost:95,damage:12,rate:1.15,range:3.55,slow:1.8,desc:'Làm lính chậm 40% để các tháp khác có thêm thời gian bắn'}
];
const VOLLEY={name:'Mưa tên',icon:'⇣',cost:55,radius:3.35,damage:50,cooldown:18,
  desc:'Bắn một loạt tên quanh bệ được chọn. Cần có lính địch trong vùng bắn.'};
const build=type=>({...TOWERS[type],kind:'build',type});
const send=type=>({...TROOPS[type],kind:'troop',type});
const ACTIONS=[build(0),build(1),
  {name:'Nâng cấp',icon:'⬆',kind:'upgrade',desc:'Tăng sát thương và tầm bắn, tối đa cấp 3'},
  send(0),send(1),send(2),build(2),send(3),{...VOLLEY,kind:'skill'}];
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
const visionRadius=Math.max(...TOWERS.map(tower=>tower.range))+1.1;

function unitSpeed(unit){
  return TROOPS[unit.type].speed*(unit.slow>0?.60:1);
}

function scoutPositions(side,lead=0){
  const points=side.units.map(unit=>position(unit.progress+lead*unitSpeed(unit)));
  for(const effect of side.effects){
    if(effect.type===2||effect.type===3)points.push(effect);
  }
  return points;
}

function createMatch(){
  return {
    elapsed:0,winner:null,ended:false,
    sides:Array.from({length:2},()=>({
      hp:6,gold:180,towers:PADS.map(()=>null),units:[],effects:[],income:0,
      lastSend:-1,noticeUntil:0,noticeText:'',volleyReady:0,stats:{sent:0,kills:0,built:0,upgrades:0,breaches:0}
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

function actionCost(action,tower){
  return action.kind==='upgrade'?upgradeCost(tower):action.cost;
}

function command(match,index,id,slot){
  if(match.ended||!Number.isInteger(id)||!ACTIONS[id]||
    !Number.isInteger(slot)||slot<0||slot>=PADS.length)return false;
  const action=ACTIONS[id], side=match.sides[index], enemy=match.sides[1-index], elapsed=match.elapsed;
  const tower=side.towers[slot], cost=actionCost(action,tower);
  if((action.kind==='build'&&tower)||cost===null){
    feedback(side,tower?'Bệ đã có tháp':'Hãy xây tháp trước',elapsed);
    return false;
  }
  if(side.gold<cost){
    feedback(side,'Chưa đủ vàng',elapsed);
    return false;
  }
  if(action.kind==='troop'){
    if(elapsed-side.lastSend<.25)return false;
    if(enemy.units.length>=limit){
      feedback(side,'Đã đạt giới hạn lính trên đường',elapsed);
      return false;
    }
    enemy.units.push({type:action.type,progress:0,hp:action.hp,wobble:enemy.units.length*.85,hit:0,slow:0});
    side.lastSend=elapsed;
    side.stats.sent++;
    feedback(side,'Đã gửi '+action.name+' sang đối thủ',elapsed);
  }else if(action.kind==='upgrade'){
    tower.level++;
    side.stats.upgrades++;
    feedback(side,TOWERS[tower.type].name+' lên cấp '+tower.level,elapsed);
  }else if(action.kind==='skill'){
    if(elapsed<side.volleyReady){
      feedback(side,'Mưa tên đang hồi',elapsed);
      return false;
    }
    const [x,z]=PADS[slot];
    const targets=side.units.filter(unit=>{
      const point=position(unit.progress);
      return unit.hp>0&&Math.hypot(point.x-x,point.z-z)<=VOLLEY.radius;
    });
    if(targets.length===0){
      feedback(side,'Chưa có lính địch trong vùng Mưa tên',elapsed);
      return false;
    }
    for(const target of targets){
      target.hp-=VOLLEY.damage;
      target.hit=.18;
    }
    side.volleyReady=elapsed+VOLLEY.cooldown;
    side.effects.push({type:5,x,z,time:.58});
    feedback(side,'Mưa tên trúng '+targets.length+' lính địch',elapsed);
  }else{
    side.towers[slot]={type:action.type,level:1,cooldown:.1};
    side.stats.built++;
    feedback(side,'Đã xây '+action.name,elapsed);
  }
  side.gold-=cost;
  return true;
}

function simulate(match,dt){
  if(match.ended)return;
  match.elapsed+=dt;
  for(const [index,side] of match.sides.entries()){
    side.income+=dt;
    if(side.income>=1-1e-8){
      side.income-=1;
      side.gold+=8;
    }
    for(const unit of side.units){
      Object.assign(unit,position(unit.progress));
      unit.hit=Math.max(0,unit.hit-dt);
      unit.slow=Math.max(0,unit.slow-dt);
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
          if(spec.slow)unit.slow=Math.max(unit.slow,spec.slow+(tower.level-1)*.2);
        }
      }
      side.effects.push({type:tower.type===2?4:tower.type,x,z,height:1.9+(tower.level-1)*.2,tx:target.x,tz:target.z,time:.23});
    });
    const survivors=[];
    for(const unit of side.units){
      const data=TROOPS[unit.type];
      if(unit.hp<=0){
        side.gold+=data.cost/2;
        side.stats.kills++;
        side.effects.push({type:2,x:unit.x,z:unit.z,reward:data.cost/2,time:.8});
        continue;
      }
      unit.progress+=unitSpeed(unit)*dt;
      if(unit.progress>=length){
        const damage=Math.min(side.hp,data.baseDamage??1);
        side.hp-=damage;
        match.sides[1-index].stats.breaches+=damage;
        side.effects.push({type:3,x:BASE[0],z:BASE[1],time:.55});
        if(damage)feedback(side,'Nhà chính mất '+damage+' máu',match.elapsed);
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


publish({ROUTE,PADS,BASE,TROOPS,TOWERS,ACTIONS,VOLLEY,segments,length,position,limit,visionRadius,scoutPositions,unitSpeed,createMatch,actionCost,command,simulate});
})(simulation=>{
  if(typeof module==='object'&&module.exports)module.exports=simulation;
  else globalThis.SongThanh=simulation;
});
