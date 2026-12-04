'use strict';

(function (publish) {
const MAP={width:31.8,depth:22.5};
const CROSSINGS=[{z:2.8},{z:6.5},{z:12.5}].map(bridge=>({...bridge,x:13.12,width:2.70}));
const waypoints=[
  [.1,3],[5.1,3],[6.2,5.1],[4.6,7.75],[4.6,10.4],
  [8.45,12.5],[16.7,12.5],[17.0,9.15],[15.0,6.5],[10.7,6.5],
  [9.5,4.1],[11.4,2.8],[16.85,2.8],[19.35,4.6],[20.10,8.1],
  [23.60,9.4],[23.60,12.0],[21.20,14.6],[23.60,16.9],[26.0,16.25],
  [28.05,14.6],[29.25,16.9],[27.85,19.15],[29.05,19.65]
];

function roundedRoute(points){
  const route=[points[0]];
  for(let i=1;i<points.length-1;i++){
    const [x,z]=points[i];
    const [[px,pz],[nx,nz]]=[points[i-1],points[i+1]];
    const before=Math.hypot(x-px,z-pz),after=Math.hypot(nx-x,nz-z);
    const trim=Math.min(.46,before*.40,after*.40);
    const enter=[x+(px-x)*trim/before,z+(pz-z)*trim/before];
    const exit=[x+(nx-x)*trim/after,z+(nz-z)*trim/after];
    route.push(enter);
    for(let part=1;part<=4;part++){
      const t=part/4,u=1-t;
      route.push([
        u*u*enter[0]+2*u*t*x+t*t*exit[0],
        u*u*enter[1]+2*u*t*z+t*t*exit[1]
      ]);
    }
  }
  route.push(points.at(-1));
  return route;
}
const ROUTE=roundedRoute(waypoints);
const CLASSIC='classic', TWIN='twin';
const SHORTCUT_HP=.65;
const SHORTCUT=roundedRoute([...waypoints.slice(0,2),[7.25,2.22],[9.35,2.08],...waypoints.slice(11)]);
const routeHp=(type,route)=>route===1?Math.ceil(TROOPS[type].hp*SHORTCUT_HP):TROOPS[type].hp;
const PADS=[
  [3.1,4.5],[6.85,7.5],[2.85,10.9],[10.2,14.25],
  [16.2,14.4],[18.65,7.05],[11.16,8.35],[7.8,5.2],
  [15.35,1.22],[21.58,6.5],[25.25,10.45],[20.3,16.65],
  [27.75,12.92],[26.25,19.55]
];
const BASE=[29.20,19.65];
const GATE_SLOTS=[1,3,6,9,13];
const gateLabels=GATE_SLOTS.map(slot=>slot+1).join(', ');
const TROOPS=[
  {name:'Trinh sát',icon:'♞',cost:30,hp:60,speed:3.30,armor:0,desc:'Kỵ binh nhẹ chạy nhanh, ít máu'},
  {name:'Bộ binh',icon:'⚔',cost:60,hp:150,speed:2.22,armor:.08,desc:'Lính giáo mang khiên, cân bằng tốc độ và sức chịu đòn'},
  {name:'Thiết giáp',icon:'⬟',cost:100,hp:400,speed:1.66,armor:.28,desc:'Máu cao, giảm sát thương từ Tháp cung'},
  {name:'Xe công thành',icon:'▣',cost:150,hp:300,speed:1.40,armor:.18,baseDamage:2,desc:'Phá công trình nhanh, gây 2 sát thương nếu tới nhà chính'}
];
const TOWERS=[
  {name:'Tháp cung',icon:'➶',cost:75,hp:92,damage:16,rate:.85,range:3.5,desc:'Bắn nhanh vào một mục tiêu'},
  {name:'Pháo đá',icon:'✹',cost:115,hp:115,damage:30,rate:1.85,range:3.9,splash:1.5,desc:'Gây sát thương lan, xuyên giáp'},
  {name:'Tháp băng',icon:'❄',cost:95,hp:102,damage:9,rate:1.25,range:3.55,slow:1.1,desc:'Làm lính chậm 40% để các tháp khác có thêm thời gian bắn'}
];
const MAX_TOWER_LEVEL=4;
const TOWER_HP_PER_LEVEL=23;
const TOWER_DAMAGE_TAKEN_MULTIPLIER=.5;
const towerHealth=tower=>TOWERS[tower.type].hp+(tower.level-1)*TOWER_HP_PER_LEVEL;
const towerRange=tower=>TOWERS[tower.type].range+(tower.level-1)*.25;
const VOLLEY={name:'Mưa tên',icon:'⇣',cost:55,radius:3.35,damage:50,cooldown:18,readyKey:'volleyReady',
  desc:'Bắn một loạt tên quanh bệ được chọn. Cần có lính địch trong vùng bắn.'};
const RUSH={name:'Kèn xung phong',icon:'⚑',cost:40,duration:6,multiplier:1.35,cooldown:22,readyKey:'rushReady',
  desc:'Tăng 35% tốc độ cho lính của bạn đang hành quân trong 6 giây.'};
const MINE={name:'Mỏ vàng',icon:'◆',cost:75,hp:105,hpPerLevel:40,income:3,incomePerLevel:2,
  loot:30,desc:'Tạo thêm 3 vàng mỗi giây. Nâng cấp tăng thu nhập và độ bền. Quân địch có thể phá mỏ để cướp vàng.'};
const GATE={name:'Cổng gỗ',icon:'▥',cost:80,hp:130,
  desc:'Chặn lính trên đường ở bệ '+gateLabels+'. Mỗi vị trí xây một lần mỗi ván.'};
const structureAttacks=[
  {damage:12,cooldown:.8},{damage:22,cooldown:.85},
  {damage:32,cooldown:1.05},{damage:68,cooldown:.95}
];
const build=type=>({...TOWERS[type],kind:'build',type});
const send=type=>({...TROOPS[type],kind:'troop',type});
const ACTIONS=[build(0),build(1),
  {name:'Nâng cấp',icon:'⬆',kind:'upgrade',desc:'Tháp lên tối đa cấp 4, mỏ vàng lên tối đa cấp 3'},
  send(0),send(1),send(2),build(2),send(3),{...VOLLEY,kind:'volley'},{...RUSH,kind:'rush'},
  {...MINE,kind:'mine'},{...GATE,kind:'gate'}];
function road(points){
  const segments=[];
  let length=0;
  for(let i=1;i<points.length;i++){
    const [x,z]=points[i-1], [endX,endZ]=points[i];
    const run=Math.hypot(endX-x,endZ-z);
    segments.push({x,z,endX,endZ,start:length,run});
    length+=run;
  }
  return {segments,length};
}
const roads=[road(ROUTE),road(SHORTCUT)];
const {segments,length}=roads[0];
const roadFor=route=>roads[route===1?1:0];
function position(progress,route=0){
  const {segments,length}=roadFor(route);
  if(progress>length)return {x:BASE[0],z:BASE[1],dx:1,dz:0};
  let low=0,high=segments.length-1;
  while(low<high){
    const mid=(low+high)>>>1;
    const s=segments[mid];
    if(progress<=s.start+s.run)high=mid;
    else low=mid+1;
  }
  const s=segments[low];
  const t=(progress-s.start)/s.run;
  return {x:s.x+(s.endX-s.x)*t,z:s.z+(s.endZ-s.z)*t,dx:(s.endX-s.x)/s.run,dz:(s.endZ-s.z)/s.run};
}

function nearestProgress([x,z],route=0){
  let nearest=Infinity,progress=0;
  for(const s of roadFor(route).segments){
    const dx=s.endX-s.x,dz=s.endZ-s.z;
    const t=Math.max(0,Math.min(1,((x-s.x)*dx+(z-s.z)*dz)/(s.run*s.run)));
    const dxPad=s.x+t*dx-x,dzPad=s.z+t*dz-z;
    const distance=dxPad*dxPad+dzPad*dzPad;
    if(distance<nearest){nearest=distance;progress=s.start+t*s.run;}
  }
  return {progress,distanceSq:nearest};
}

const padStops=PADS.map(pad=>nearestProgress(pad).progress);
const shortcutPads=PADS.map(pad=>nearestProgress(pad,1));
const GATES=GATE_SLOTS.map(slot=>({slot,progress:padStops[slot],...position(padStops[slot])}));
const shortcutGates=GATES.map(gate=>nearestProgress([gate.x,gate.z],1));

const BASE_INCOME=7;

function villageIncome(side){
  return side.mines.reduce((amount,mine)=>mine?amount+MINE.income+(mine.level-1)*MINE.incomePerLevel:amount,BASE_INCOME);
}
function mineHealth(level){
  return MINE.hp+(level-1)*MINE.hpPerLevel;
}

const limit=60;
const visionRadius=Math.max(...TOWERS.map(tower=>tower.range))+1.1;

function marchSpeed(unit){
  return TROOPS[unit.type].speed*(unit.slow>0?.60:1)*(unit.rush>0?RUSH.multiplier:1);
}

function unitSpeed(unit){
  return unit.engaged?0:marchSpeed(unit);
}

function unitPosition(unit,lead=0){
  const point=position(unit.progress+lead*unitSpeed(unit),unit.route);
  if(unit.raidSlot!==null&&unit.raidDistance>0){
    const [x,z]=PADS[unit.raidSlot];
    const dx=x-point.x,dz=z-point.z,distance=Math.hypot(dx,dz);
    const offset=unit.raidDistance+lead*marchSpeed(unit)*(unit.retreating?-1:1);
    const fraction=Math.max(0,Math.min(Math.max(0,distance-.44),offset))/distance;
    point.x+=dx*fraction;
    point.z+=dz*fraction;
    point.dx=dx/distance*(unit.retreating?-1:1);
    point.dz=dz/distance*(unit.retreating?-1:1);
  }
  return point;
}

function scoutPositions(side,lead=0){
  const points=side.units.map(unit=>unitPosition(unit,lead));
  for(const effect of side.effects){
    if(effect.type===2||effect.type===3)points.push(effect);
  }
  return points;
}

// Shared projection keeps hidden opponent data out of online snapshots and practice visuals.
function opponentView(side){
  const scouts=scoutPositions(side);
  const visible=(x,z)=>scouts.some(p=>(p.x-x)**2+(p.z-z)**2<=visionRadius**2);
  const effects=[];
  for(const effect of side.effects){
    const {type,x,z,time}=effect;
    if(type===2||type===3){
      // A casualty or base breach is something the attacker directly witnessed.
      effects.push({type,x,z,time});
    }else if(visible(x,z))effects.push(effect);
    else if((type===0||type===1||type===4)&&visible(effect.tx,effect.tz)){
      // Show an impact without transmitting the concealed weapon's coordinates or type.
      effects.push({type:8,x:effect.tx,z:effect.tz,time});
    }
  }
  return {
    hp:visible(...BASE)?side.hp:null,
    towers:side.towers.map((tower,slot)=>tower&&visible(...PADS[slot])?{type:tower.type,level:tower.level,hp:tower.hp}:null),
    mines:side.mines.map((mine,slot)=>mine&&visible(...PADS[slot])?mine:null),
    gates:side.gates.map((gate,i)=>gate&&visible(GATES[i].x,GATES[i].z)?gate:null),
    units:side.units,effects
  };
}

function createMatch(variant=CLASSIC){
  return {
    variant:variant===TWIN?TWIN:CLASSIC,
    elapsed:0,winner:null,ended:false,
    sides:Array.from({length:2},()=>({
      hp:6,gold:180,towers:PADS.map(()=>null),mines:PADS.map(()=>null),gates:GATES.map(()=>null),
      units:[],effects:[],income:0,
      lastSend:-1,noticeUntil:0,noticeText:'',volleyReady:0,rushReady:0,stats:{sent:0,kills:0,built:0,upgrades:0,breaches:0,demolished:0,loot:0}
    }))
  };
}

function upgradeCost(tower,mine){
  if(mine)return mine.level<3?40+mine.level*25:null;
  return tower && tower.level<MAX_TOWER_LEVEL ? 55+tower.level*25+(tower.type===1?25:0) : null;
}

function feedback(side,label,elapsed){
  side.noticeText=label;
  side.noticeUntil=elapsed+2.2;
}

function actionCost(action,tower,mine){
  return action.kind==='upgrade'?upgradeCost(tower,mine):action.cost;
}

function command(match,index,id,slot,route=0){
  if(match.ended||!Number.isInteger(id)||!ACTIONS[id]||
    !Number.isInteger(slot)||slot<0||slot>=PADS.length)return false;
  const action=ACTIONS[id], side=match.sides[index], enemy=match.sides[1-index], elapsed=match.elapsed;
  const tower=side.towers[slot],mine=side.mines[slot],cost=actionCost(action,tower,mine);
  if(((action.kind==='build'||action.kind==='mine')&&(tower||mine))||cost===null){
    feedback(side,cost===null?(tower||mine?'Công trình đã đạt cấp tối đa':'Hãy xây công trình trước'):'Bệ đã có công trình',elapsed);
    return false;
  }
  const gateIndex=action.kind==='gate'?GATES.findIndex(gate=>gate.slot===slot):-1;
  if(action.kind==='gate'&&(gateIndex<0||side.gates[gateIndex])){
    feedback(side,gateIndex<0?'Cổng gỗ chỉ xây ở bệ '+gateLabels:'Vị trí cổng đã dùng trong ván này',elapsed);
    return false;
  }
  if(side.gold<cost){
    feedback(side,'Chưa đủ vàng',elapsed);
    return false;
  }
  if(action.readyKey&&elapsed<side[action.readyKey]){
    feedback(side,action.name+' đang hồi',elapsed);
    return false;
  }
  if(action.kind==='troop'){
    if((route!==0&&route!==1)||(route===1&&match.variant!==TWIN))return false;
    if(elapsed-side.lastSend<.25)return false;
    if(enemy.units.length>=limit){
      feedback(side,'Đã đạt giới hạn lính trên đường',elapsed);
      return false;
    }
    enemy.units.push({type:action.type,route,progress:0,hp:routeHp(action.type,route),wobble:enemy.units.length*.85,hit:0,slow:0,rush:0,structureCooldown:0,engaged:false,raidSlot:null,raidKind:null,raidDistance:0,retreating:false});
    side.lastSend=elapsed;
    side.stats.sent++;
    feedback(side,'Đã gửi '+action.name+(match.variant===TWIN?(route===1?' qua Đường tắt':' qua Đường chính'):' sang đối thủ'),elapsed);
  }else if(action.kind==='upgrade'){
    const building=tower??mine;
    building.level++;
    building.hp+=mine?MINE.hpPerLevel:TOWER_HP_PER_LEVEL;
    side.stats.upgrades++;
    feedback(side,(mine?MINE.name:TOWERS[tower.type].name)+' lên cấp '+building.level,elapsed);
  }else if(action.kind==='volley'){
    const [x,z]=PADS[slot];
    const targets=side.units.filter(unit=>{
      const point=unitPosition(unit);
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
  }else if(action.kind==='rush'){
    const army=enemy.units.filter(unit=>unit.hp>0);
    if(army.length===0){
      feedback(side,'Gửi lính trước khi thổi Kèn xung phong',elapsed);
      return false;
    }
    for(const unit of army)unit.rush=RUSH.duration;
    side.rushReady=elapsed+RUSH.cooldown;
    feedback(side,'Kèn xung phong · '+army.length+' lính tăng tốc',elapsed);
  }else{
    if(action.kind==='mine')side.mines[slot]={level:1,hp:MINE.hp};
    else if(action.kind==='gate')side.gates[gateIndex]={hp:GATE.hp};
    else side.towers[slot]={type:action.type,level:1,hp:TOWERS[action.type].hp,cooldown:.1};
    side.stats.built++;
    targetCache.delete(side);
    feedback(side,'Đã xây '+action.name,elapsed);
  }
  side.gold-=cost;
  return true;
}

// Route geometry and structure references are stable between construction events.
const targetCache=new WeakMap();
function structuresOnRoute(side,route=0){
  let cached=targetCache.get(side);
  if(!cached){cached=[];targetCache.set(side,cached);}
  if(cached[route])return cached[route];
  const targets=[];
  side.gates.forEach((building,i)=>{
    if(building?.hp>0){
      const gate=GATES[i];
      const shortcut=shortcutGates[i];
      if(route===1&&shortcut.distanceSq>.72**2)return;
      targets.push({building,stop:(route===1?shortcut.progress:gate.progress)-.38,x:gate.x,z:gate.z});
    }
  });
  for(const kind of ['mines','towers']){
    side[kind].forEach((building,slot)=>{
      if(!building)return;
      const [x,z]=PADS[slot];
      const shortcut=shortcutPads[slot];
      if(route===1&&shortcut.distanceSq>2.0**2)return;
      targets.push({building,kind,slot,stop:(route===1?shortcut.progress:padStops[slot])-.10,x,z});
    });
  }
  targets.sort((a,b)=>a.stop-b.stop);
  cached[route]=targets;
  return targets;
}

function advanceUnit(match,side,attacker,unit,targets,dt){
  unit.engaged=false;
  if(unit.raidSlot!==null&&(unit.retreating||!side[unit.raidKind][unit.raidSlot])){
    unit.retreating=true;
    unit.raidDistance=Math.max(0,unit.raidDistance-unitSpeed(unit)*dt);
    if(unit.raidDistance===0){unit.raidSlot=null;unit.raidKind=null;unit.retreating=false;}
    unit.engaged=true;
    return;
  }
  const next=unit.progress+unitSpeed(unit)*dt;
  const target=targets.find(t=>t.building.hp>0&&t.stop>=unit.progress&&t.stop<=next);
  if(!target){unit.progress=next;return;}
  unit.progress=target.stop;
  if(target.slot!==undefined){
    unit.raidSlot=target.slot;
    unit.raidKind=target.kind;
    const point=position(target.stop,unit.route);
    const approach=Math.max(0,Math.hypot(target.x-point.x,target.z-point.z)-.44);
    unit.raidDistance=Math.min(approach,unit.raidDistance+unitSpeed(unit)*dt);
    unit.engaged=true;
    if(unit.raidDistance<approach)return;
  }else unit.engaged=true;
  if(unit.structureCooldown>0)return;
  const attack=structureAttacks[unit.type];
  unit.structureCooldown=attack.cooldown;
  const damage=target.kind==='towers'?attack.damage*TOWER_DAMAGE_TAKEN_MULTIPLIER:attack.damage;
  target.building.hp=Math.max(0,target.building.hp-damage);
  const destroyed=target.building.hp===0;
  side.effects.push({type:destroyed?7:6,x:target.x,z:target.z,time:destroyed?.72:.25});
  if(!destroyed)return;
  attacker.stats.demolished++;
  if(target.slot===undefined){
    feedback(side,'Cổng gỗ đã bị phá',match.elapsed);
    return;
  }
  side[target.kind][target.slot]=null;
  targetCache.delete(side);
  unit.retreating=true;
  if(target.kind==='towers'){
    const name=TOWERS[target.building.type].name;
    feedback(side,name+' đã bị phá',match.elapsed);
    feedback(attacker,'Đã phá '+name+' của đối thủ',match.elapsed);
    return;
  }
  const loot=MINE.loot+(target.building.level-1)*10;
  attacker.gold+=loot;
  attacker.stats.loot+=loot;
  feedback(attacker,'Phá mỏ địch · +'+loot+' vàng',match.elapsed);
  feedback(side,'Mỏ vàng đã bị phá',match.elapsed);
}

function simulate(match,dt){
  if(match.ended)return;
  match.elapsed+=dt;
  for(const [index,side] of match.sides.entries()){
    side.income+=dt;
    if(side.income>=1-1e-8){
      side.income-=1;
      side.gold+=villageIncome(side);
    }
    for(const unit of side.units){
      Object.assign(unit,unitPosition(unit));
      unit.hit=Math.max(0,unit.hit-dt);
      unit.slow=Math.max(0,unit.slow-dt);
      unit.rush=Math.max(0,unit.rush-dt);
      unit.structureCooldown=Math.max(0,unit.structureCooldown-dt);
    }
    side.towers.forEach((tower,slot)=>{
      if(!tower)return;
      tower.cooldown=Math.max(0,tower.cooldown-dt);
      if(tower.cooldown>0)return;
      const spec=TOWERS[tower.type], [x,z]=PADS[slot], rangeSq=towerRange(tower)**2;
      let target=null,remaining=Infinity;
      for(const unit of side.units){
        const distance=roadFor(unit.route).length-unit.progress;
        if(unit.hp>0&&distance<remaining&&(unit.x-x)**2+(unit.z-z)**2<=rangeSq){
          target=unit;
          remaining=distance;
        }
      }
      if(!target)return;
      tower.cooldown=spec.rate;
      const damage=spec.damage*(1+(tower.level-1)*.27);
      target.hp-=damage*(tower.type===0?1-TROOPS[target.type].armor:1);
      target.hit=.18;
      if(spec.slow)target.slow=Math.max(target.slow,spec.slow+(tower.level-1)*.1);
      if(spec.splash){
        const splashSq=spec.splash**2;
        for(const unit of side.units){
          if(unit===target||unit.hp<=0||(unit.x-target.x)**2+(unit.z-target.z)**2>splashSq)continue;
          unit.hp-=damage*.72;
          unit.hit=.18;
        }
      }
      side.effects.push({type:tower.type===2?4:tower.type,x,z,height:1.9+(tower.level-1)*.2,tx:target.x,tz:target.z,time:.23});
    });
    const survivors=[], routeTargets=[];
    const attacker=match.sides[1-index];
    for(const unit of side.units){
      const data=TROOPS[unit.type];
      if(unit.hp<=0){
        side.gold+=data.cost/2;
        side.stats.kills++;
        side.effects.push({type:2,x:unit.x,z:unit.z,reward:data.cost/2,time:.8});
        continue;
      }
      const route=unit.route===1?1:0;
      const targets=routeTargets[route]??(routeTargets[route]=structuresOnRoute(side,route));
      advanceUnit(match,side,attacker,unit,targets,dt);
      if(unit.progress>=roadFor(route).length){
        const damage=Math.min(side.hp,data.baseDamage??1);
        side.hp-=damage;
        attacker.stats.breaches+=damage;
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


function createPracticeBot(){
  return {nextBuild:1.2,nextWave:3.5,waves:0};
}

function botBuild(match){
  const side=match.sides[1];
  const towers=side.towers.filter(Boolean);
  if(towers.length===0){command(match,1,0,0);return;}
  const enemies=side.units.filter(unit=>unit.hp>0);
  if(enemies.length===0){
    if(side.gold>=135&&!side.mines.some(Boolean)){
      const slot=side.towers.findLastIndex(tower=>!tower);
      if(slot>=0)command(match,1,10,slot);
    }
    return;
  }
  const threats=enemies.map(unit=>({...position(unit.progress+1.3,unit.route),type:unit.type}));
  if(towers.length>=6){
    const slot=side.towers.findIndex(tower=>tower&&tower.level<MAX_TOWER_LEVEL);
    if(slot>=0&&side.gold>=130)command(match,1,2,slot);
    return;
  }
  const heavy=threats.some(unit=>unit.type>=2);
  const action=heavy&&side.gold>=TOWERS[2].cost?6:
    threats.length>=3&&side.gold>=TOWERS[1].cost?1:0;
  if(side.gold<ACTIONS[action].cost)return;
  const range=ACTIONS[action].range;
  let best=-1,score=0;
  for(const [slot,[x,z]] of PADS.entries()){
    if(side.towers[slot]||side.mines[slot])continue;
    const opportunity=threats.reduce((sum,unit)=>{
      const distance=Math.hypot(x-unit.x,z-unit.z);
      return sum+Math.max(0,1-distance/range);
    },0);
    if(opportunity>score){score=opportunity;best=slot;}
  }
  if(best>=0)command(match,1,action,best);
}

function stepPracticeBot(match,bot){
  if(match.ended)return;
  const {elapsed}=match;
  if(elapsed>=bot.nextWave){
    const target=match.sides[0];
    const scouts=scoutPositions(target);
    const visible=(x,z)=>scouts.some(point=>Math.hypot(point.x-x,point.z-z)<=visionRadius);
    const fortified=GATES.some((site,i)=>target.gates[i]?.hp>0&&visible(site.x,site.z))||
      target.towers.some((tower,i)=>tower&&visible(...PADS[i]));
    const formation=[3,4,3,5,4,7];
    const action=fortified?7:formation[bot.waves%formation.length];
    const route=match.variant===TWIN&&bot.waves%3===1?1:0;
    if(match.sides[1].gold>=ACTIONS[action].cost&&command(match,1,action,0,route)){
      bot.waves++;
      bot.nextWave=elapsed+5.5;
    }else bot.nextWave=elapsed+1.5;
  }
  if(elapsed>=bot.nextBuild){
    botBuild(match);
    bot.nextBuild=elapsed+3.1;
  }
}


publish({MAP,CROSSINGS,ROUTE,SHORTCUT,CLASSIC,TWIN,SHORTCUT_HP,routeHp,roads,PADS,BASE,TROOPS,TOWERS,ACTIONS,VOLLEY,RUSH,MINE,GATE,GATES,BASE_INCOME,segments,length,position,limit,visionRadius,scoutPositions,opponentView,unitSpeed,unitPosition,mineHealth,towerHealth,towerRange,villageIncome,createMatch,actionCost,command,simulate,createPracticeBot,stepPracticeBot});
})(simulation=>{
  if(typeof module==='object'&&module.exports)module.exports=simulation;
  else globalThis.SongThanh=simulation;
});
