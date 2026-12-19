'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {RULES,MODES,MAPS,SKINS,EMOTES,RACE,clamp,getMap,floorAt,playerRadius,playerHeight,blockHeight,bumperHeight,overlapsBlock}=require('./public/shared');
const PORT=Number(process.env.PORT)||3000,STEP=1/30,MAX_PLAYERS=16;
const rooms=new Map(),peers=new Set(),sessions=new Map();
const menuChat=[],chatBans=new Map();let chatSerial=0;
const SAB_COOLDOWN=5,CHAT_LOCK_MS=30000,ROOM_KICK_MS=60000;
const COLORS=['#57dfff','#ffbd5b','#cc8bff','#64dfa0','#ff718b','#e9f675','#89a9ff','#ff9b72'];
const rnd=(a,b)=>a+Math.random()*(b-a),pick=a=>a[Math.floor(Math.random()*a.length)];
const neutral={g:24,speed:1,drag:11,jump:9,slow:1,scale:1,dashPower:1,dashCooldown:3};
const baseRule=()=>({...neutral,...RULES[0],parts:['normal']});
function shuffle(a){a=[...a];for(let i=a.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function combineRules(ids){
  let list=ids.map(id=>RULES.find(r=>r.id===id)).filter(Boolean);
  if(!list.length)list=[RULES[0]];
  const rule={...neutral};for(const r of list){for(const [k,v] of Object.entries(r))if(!['id','name','desc','icon'].includes(k)){if(typeof v==='number'&&k in neutral)rule[k]*=v/neutral[k];else rule[k]=v}}
  rule.g=clamp(rule.g,4,70);rule.drag=clamp(rule.drag,.55,20);rule.speed=clamp(rule.speed,.4,2.2);rule.jump=clamp(rule.jump,5,17);rule.scale=clamp(rule.scale,.5,1.8);rule.dashPower=clamp(rule.dashPower,.4,1.5);rule.dashCooldown=clamp(rule.dashCooldown,.6,4);
  if(list.length===1)return {...list[0],...rule,parts:list.map(r=>r.id)};
  return {...rule,id:'chaos',name:'CHAOS MODE',desc:list.map(r=>r.name).join(' + '),icon:'✴',parts:list.map(r=>r.id)}
}
function code(){let v;do{v=crypto.randomBytes(3).toString('hex').toUpperCase()}while(rooms.has(v));return v}
function safeName(n){if(typeof n!=='string')return '';return sanitizeChat(n.trim().slice(0,20))||''}
function roomInfo(r){return {code:r.code,mode:r.mode,phase:r.phase,humans:[...r.players.values()].filter(p=>!p.bot&&p.connected).length,bots:[...r.players.values()].filter(p=>p.bot).length,max:MAX_PLAYERS}}
function createRoom(mode,settings={}){
  const r={code:code(),mode,players:new Map(),phase:'waiting',time:0,round:0,host:null,settings:{game:'classic',duration:60,interval:15,map:'vote',custom:['normal']},votes:new Map(),map:MAPS[0],clock:0,rule:baseRule(),nextRule:15,ruleStarted:0,bag:[],size:18,cores:[],winner:[],serial:0,broken:[],crack:-1,crackAt:0,repairAt:0,nextCrack:12,bumpAngle:0,special:{},tiltX:0,tiltZ:0,teamScores:[0,0],roundPlayers:0,eventSeq:0,events:[],awarded:0,chat:[],kickedIds:new Map(),kickedNames:new Map()};
  configure(r,settings);r.map=getMap(r.settings.map);rooms.set(r.code,r);return r
}
function configure(r,s){
  if(!s||typeof s!=='object')return;
  if(MODES.some(m=>m.id===s.game))r.settings.game=s.game;
  if(['vote',...MAPS.map(m=>m.id)].includes(s.map))r.settings.map=s.map;
  if(Number.isFinite(s.duration))r.settings.duration=clamp(Math.round(s.duration/5)*5,30,300);
  if(Number.isFinite(s.interval))r.settings.interval=clamp(Math.round(s.interval/5)*5,5,15);
  if(Array.isArray(s.custom)){const a=[...new Set(s.custom)].filter(id=>RULES.some(r=>r.id===id)&&id!=='chaos').slice(0,3);r.settings.custom=a.length?a:['normal']}
}
function teamFor(r){let a=0,b=0;for(const p of r.players.values())p.team===0?a++:b++;return a<=b?0:1}
function safeSpot(r,x,z,margin=.85){
  if(!Number.isFinite(x)||!Number.isFinite(z))return false;
  const samples=[[0,0],[margin,0],[-margin,0],[0,margin],[0,-margin],[margin*.7,margin*.7],[-margin*.7,-margin*.7]];
  if(samples.some(([dx,dz])=>!floorAt(r.map,x+dx,z+dz,r.size,r.broken)))return false;
  if(r.crack>=0){const t=r.map.tiles[r.crack];if(t&&Math.abs(x-t.x)<t.w/2+margin&&Math.abs(z-t.z)<t.d/2+margin)return false}
  return !r.map.blocks.some(b=>Math.abs(x-b.x)<b.w/2+margin&&Math.abs(z-b.z)<b.d/2+margin)
}
function pickSpawn(r,p,reason){
  let candidates=[];
  if(reason==='fall'&&p.lastSafe&&safeSpot(r,p.lastSafe.x,p.lastSafe.z,1.2))candidates.push([p.lastSafe.x,p.lastSafe.z]);
  if(reason==='fall')for(let x=-15;x<=15;x+=2.5)for(let z=-15;z<=15;z+=2.5)if(safeSpot(r,x,z,1.2))candidates.push([x,z]);
  if(candidates.length){candidates.sort((a,b)=>Math.hypot(a[0]-p.x,a[1]-p.z)-Math.hypot(b[0]-p.x,b[1]-p.z));const danger=bumpers(r);const safe=candidates.find(([x,z])=>!danger.some(b=>Math.hypot(b.x-x,b.z-z)<b.r+1.5)&&![...r.players.values()].some(q=>q!==p&&q.active&&Math.hypot(x-q.x,z-q.z)<2));return safe||candidates[0]}
  for(let i=0;i<80;i++){let a=r.serial++*2.399963,rad=2+(r.serial%5)*1.1,x=Math.cos(a)*rad,z=Math.sin(a)*rad;if(safeSpot(r,x,z,1)&&![...r.players.values()].some(q=>q!==p&&q.active&&Math.hypot(x-q.x,z-q.z)<1.9)&&!bumpers(r).some(b=>Math.hypot(x-b.x,z-b.z)<b.r+1.0))return [x,z]}
  return [0,0]
}
function ground(r,x,z){return x*r.tiltX+z*r.tiltZ}
function spawn(p,r,reason='join'){
  const [x,z]=pickSpawn(r,p,reason);p.x=x;p.z=z;p.y=r.rule.flip?7:ground(r,x,z);p.vx=p.vy=p.vz=0;p.grounded=true;p.inv=reason==='fall'?1.5:1;p.dash=0;p.face=0;p.jumpHeld=!!p.input?.jump;p.dashHeld=!!p.input?.dash;p.respawn=0;p.knock=0;p.scale=r.rule.scale||1;p.spawnSeq=(p.spawnSeq||0)+1;p.spawnReason=reason;p.lastSafe={x,z};p.fallReason='';p.emote='';p.emoteUntil=0;p.emoteAt=0;p.lastPulse=-1;p.lastElectric=-1;p.springCooldown=0;p.airJumps=0;p.lastBoost=-1;p.sabCooldown=reason==='fall'?(p.sabCooldown||0):0;p.sabImmune=reason==='fall'?1.5:1;p.sabAnim=null;p.grab=null;p.heldBy=null;p.launch=null
}
function addPlayer(r,id,name,bot=false,skin='runner'){
  const p={id,name,bot,connected:true,color:COLORS[r.players.size%COLORS.length],skin:SKINS.some(s=>s.id===skin)?skin:'runner',team:teamFor(r),lives:3,score:0,checkpoint:0,laps:0,active:r.phase!=='playing'||r.clock<15,input:{x:0,z:0,jump:false,dash:false},lastInput:Date.now(),brain:0,respawn:0,emote:'',emoteUntil:0,emoteAt:0,profileAward:null,token:null};
  spawn(p,r);if(r.phase==='playing'&&r.clock>=15&&!bot){p.active=false;p.lives=0}r.players.set(id,p);if(!bot&&!r.host)r.host=id;return p
}
function addBots(r,count){const names=['Pixel','Orbit','Flux','Nova','Echo','Volt','Glitch','Comet'];for(let i=0;i<count;i++)addPlayer(r,'bot-'+crypto.randomUUID(),names[i%names.length],true,SKINS[(i+1)%SKINS.length].id)}
function newCore(r){let x=0,z=0;for(let i=0;i<100;i++){x=rnd(-r.size+1,r.size-1);z=rnd(-r.size+1,r.size-1);if(floorAt(r.map,x,z,r.size,r.broken)&&!r.map.blocks.some(b=>Math.abs(x-b.x)<b.w/2+.8&&Math.abs(z-b.z)<b.d/2+.8)&&Math.hypot(x,z)>1.3)return {id:++r.serial,x,z}}return {id:++r.serial,x:0,z:0}}
function chooseMap(r){if(r.settings.map!=='vote')return getMap(r.settings.map);let counts=MAPS.map(m=>({m,n:[...r.votes.values()].filter(id=>id===m.id).length}));let max=Math.max(...counts.map(c=>c.n));let candidates=counts.filter(c=>c.n===max).map(c=>c.m);if(candidates.length>1&&r.round)candidates=candidates.filter(m=>m.id!==r.map.id);return pick(candidates)||MAPS[0]}
function event(r,type,text){r.events.push({id:++r.eventSeq,type,text});if(r.events.length>5)r.events.shift()}
function randomRules(r){
  if(!r.bag.length)r.bag=shuffle(RULES.filter(q=>q.id!=='normal'&&!r.rule.parts.includes(q.id)));
  const next=r.bag.pop()||RULES[1];
  if(next.id==='chaos'){
    const compatible=['moon','ice','reverse','wind','magnet','mini','tilt','quake','ragdoll','slow','superjump','blackhole','speed','repulse','mud','water','pulse','spring','electric','dashrush','conveyor','bumperrush','cyclone','outward','airburst','stomp','boost','drift','momentum','doublejump'];
    return combineRules(shuffle(compatible).slice(0,3))
  }
  return combineRules([next.id])
}
function switchRule(r,forced){
  const old=r.rule;r.rule=forced||randomRules(r);r.ruleStarted=r.clock;for(const p of r.players.values()){p.lastPulse=-1;p.lastElectric=-1;p.springCooldown=0;p.lastBoost=-1}
  if(!!old.flip!==!!r.rule.flip)for(const p of r.players.values()){if(!p.active||p.grab||p.heldBy||p.launch)continue;p.grounded=false;p.vy=clamp(p.vy,-5,5)+(r.rule.flip?(p.y<7?2:-2):-2)}
  const elapsed=r.settings.game==='endless'?Math.floor(r.clock/30):0;r.nextRule=r.clock+Math.max(5,r.settings.interval-elapsed*2);
  event(r,'rule',r.rule.name)
}
function begin(r){
  r.map=chooseMap(r);r.votes.clear();r.round++;r.phase='playing';r.clock=0;r.time=r.settings.game==='endless'?0:r.settings.duration;r.size=18;r.tiltX=0;r.tiltZ=0;r.rule=baseRule();r.ruleStarted=0;r.nextRule=r.settings.interval;r.bag=shuffle(RULES.filter(q=>q.id!=='normal'));r.winner=[];r.broken=[];r.crack=-1;r.crackAt=0;r.repairAt=0;r.nextCrack=12;r.bumpAngle=0;r.special={};r.teamScores=[0,0];r.events=[];r.roundPlayers=[...r.players.values()].filter(p=>p.connected).length;
  if(r.settings.game==='sandbox')switchRule(r,combineRules(r.settings.custom));
  r.cores=Array.from({length:16},()=>newCore(r));
  let i=0;for(const p of r.players.values()){p.lives=r.settings.game==='endless'?3:3;p.score=0;p.checkpoint=0;p.laps=0;p.active=p.bot||p.connected;p.team=i++%2;spawn(p,r,'round');p.input={x:0,z:0,jump:false,dash:false};p.profileAward=null}
}
function ranking(r){
  const mode=r.settings.game;
  return [...r.players.values()].sort((a,b)=>mode==='race'?(b.laps*RACE.length+b.checkpoint)-(a.laps*RACE.length+a.checkpoint)||b.lives-a.lives:mode==='hill'||mode==='team'?b.score-a.score||b.lives-a.lives:b.lives-a.lives||b.score-a.score)
}
function finish(r,override=null){
  if(r.phase!=='playing')return;r.phase='results';r.time=3;
  let ranks=ranking(r),winningTeam=null;
  if(r.settings.game==='team'){winningTeam=r.teamScores[0]===r.teamScores[1]?null:r.teamScores[0]>r.teamScores[1]?0:1;if(winningTeam!==null)ranks=ranks.sort((a,b)=>(a.team===winningTeam?0:1)-(b.team===winningTeam?0:1)||b.score-a.score)}
  if(override)ranks=[override,...ranks.filter(p=>p!==override)];
  r.winner=ranks.slice(0,3).map(p=>({id:p.id,name:p.name,score:Math.floor(p.score),lives:p.lives,color:p.color,team:p.team,laps:p.laps}));r.winningTeam=winningTeam;
  for(const p of ranks){if(p.bot||!p.connected)continue;const win=r.settings.game==='team'?winningTeam!==null&&p.team===winningTeam:ranks[0]===p;
    const earned=Math.min(100,Math.max(2,Math.floor(p.score/2)+3+(win?12:0)));p.profileAward={id:r.code+'-'+r.round+'-'+p.id,coins:earned,xp:25+Math.min(150,Math.floor(p.score)*3)+(win?40:0),win,score:Math.floor(p.score),survived:p.lives>0,map:r.map.id,mode:r.settings.game}}
}
function bots(p,r,dt){
  p.brain-=dt;if(p.brain>0)return;p.brain=rnd(.2,.48);
  let goal=r.settings.game==='hill'?{x:0,z:0}:r.settings.game==='race'?{x:RACE[p.checkpoint][0],z:RACE[p.checkpoint][1]}:r.cores.reduce((best,c)=>!best||Math.hypot(c.x-p.x,c.z-p.z)<Math.hypot(best.x-p.x,best.z-p.z)?c:best,null);
  let x=goal?goal.x-p.x:-p.x,z=goal?goal.z-p.z:-p.z;
  if(Math.max(Math.abs(p.x),Math.abs(p.z))>r.size-2||!floorAt(r.map,p.x+x*.14,p.z+z*.14,r.size,r.broken)){x=-p.x;z=-p.z}
  const len=Math.hypot(x,z)||1,rev=r.rule.reverse?-1:1;
  p.input={x:x/len*rev,z:z/len*rev,jump:Math.random()<.25,dash:Math.random()<.035};
}
function lose(p,r,reason='Aus der Arena gefallen'){if(!p.active)return;p.launch=null;p.heldBy=null;p.grab=null;p.sabAnim=null;p.lives=Math.max(0,p.lives-1);p.active=false;p.respawn=p.lives>0?1:0;p.fallReason=reason;p.vx=p.vy=p.vz=0;event(r,'fall',p.name+' · '+reason)}
function bumpers(r){
  const m=r.map,angle=r.bumpAngle||0,kind=m.id==='ice'?'snow':m.id==='volcano'?'rock':'bumper',rad=m.id==='volcano'?2.35:m.id==='factory'?6.25:5.0;
  const list=[],add=(id,x,z,radius,kind)=>{
    if(!floorAt(m,x,z,r.size-.08,r.broken)||!floorAt(m,x-radius*.7,z,r.size,r.broken)||!floorAt(m,x+radius*.7,z,r.size,r.broken)||!floorAt(m,x,z-radius*.7,r.size,r.broken)||!floorAt(m,x,z+radius*.7,r.size,r.broken))return;
    if(m.blocks.some(b=>floorAt(m,b.x,b.z,r.size,r.broken)&&overlapsBlock(x,z,radius+.12,b)))return;
    if(list.some(b=>Math.hypot(x-b.x,z-b.z)<radius+b.r+.035))return;list.push({id,x,z,r:radius,kind})
  };
  for(let i=0;i<m.bumps;i++){const a=angle+i*Math.PI*2/m.bumps;add(i,Math.cos(a)*rad,Math.sin(a)*rad,kind==='snow'?1:.95,kind)}
  if(m.id==='factory'){const a=r.clock*.7;for(let i=-3;i<=3;i++)if(i!==0)add(10+i,Math.cos(a)*i*1.25,Math.sin(a)*i*1.25,.55,'sweep')}
  if(r.rule.bumperRush){
    for(let i=0;i<3;i++){const a=-angle*1.2+i*Math.PI*2/3+.8;let x,z;
      if(m.id==='volcano'){const centers=[[-12,0],[12,0],[0,12]];x=centers[i][0]+Math.cos(a)*1.8;z=centers[i][1]+Math.sin(a)*1.8}
      else {let rr=m.id==='factory'?14:2.1;x=Math.cos(a)*rr;z=Math.sin(a)*rr}
      add(20+i,x,z,.85,kind)
    }
  }return list
}
function mapMechanics(r,dt){
  if(r.map.id==='volcano'){
    if(r.clock>=r.nextCrack&&r.crack<0&&!r.broken.length){const opts=r.map.tiles.map((t,i)=>t.kind==='fragile'?i:-1).filter(i=>i>=0);r.crack=pick(opts);r.crackAt=r.clock+1.5;event(r,'warning','Eine Vulkaninsel bricht gleich weg!')}
    if(r.crack>=0&&r.clock>=r.crackAt){r.broken=[r.crack];r.crack=-1;r.repairAt=r.clock+4}
    if(r.broken.length&&r.clock>=r.repairAt){r.broken=[];r.nextCrack=r.clock+7}
  }
  r.bumpAngle+=dt*(r.map.id==='factory'?.62:.5)*(r.rule.bumperRush?1.85:1)*(r.settings.game==='endless'?1+Math.min(1.25,r.clock/240):1);
  const tx=r.rule.tilt?Math.sin(r.clock*.55)*.17:0,tz=r.rule.tilt?Math.cos(r.clock*.43)*.17:0;
  r.tiltX+=(tx-r.tiltX)*Math.min(1,dt*2);r.tiltZ+=(tz-r.tiltZ)*Math.min(1,dt*2)
}
function specialState(r){
 const age=Math.max(0,r.clock-r.ruleStarted),zones=[],map=r.map,allowed=(x,z)=>safeSpot(r,x,z,1.4);
 const pads=[[-4,0],[4,0],[0,-4],[0,4],[-8,4],[8,-4]];
 if(r.rule.spring)for(let i=0;i<pads.length;i++){const [x,z]=pads[i];if(allowed(x,z))zones.push({id:'spring'+i,kind:'spring',x,z,r:1.35,phase:'active'})}
 if(r.rule.electric){const cycle=Math.floor(age/4.5),phase=age%4.5,points=[[-4,-3],[4,3],[-3,4],[3,-4]];for(let i=0;i<points.length;i++){const [x,z]=points[(i+cycle)%points.length];if(allowed(x,z)&&i<2)zones.push({id:'electric'+i,kind:'electric',x,z,r:1.65,phase:phase<1.6?'warning':phase<2.35?'active':'idle',cycle})}}
 let pulse=null;if(r.rule.pulse){const cycle=Math.floor(age/6),phase=age%6; pulse={cycle,phase:phase<1.3?'warning':phase<4.2?'active':'idle',r:phase<1.3?1.5:Math.min(24,(phase-1.3)*8.4)}}
 const dir=r.rule.conveyor?Math.floor(age/5)%4:null,flow=dir===null?null:[{x:1,z:0},{x:0,z:1},{x:-1,z:0},{x:0,z:-1}][dir];
 if(r.rule.airburst)for(const [i,[x,z]] of pads.entries())if(allowed(x,z)&&i<4)zones.push({id:'air'+i,kind:'airburst',x,z,r:1.5,phase:'active'});
 if(r.rule.boost)for(const [i,[x,z]] of pads.entries())if(allowed(x,z)&&i<4){const a=Math.atan2(z,x)+Math.PI/2;zones.push({id:'boost'+i,kind:'boost',x,z,r:1.45,phase:'active',dx:Math.cos(a),dz:Math.sin(a)})}
 return {zones,pulse,flow,rotation:r.rule.drift?Math.floor(age/4)%4:0,stomp:r.rule.stomp?(age%5<1?'warning':age%5<2.1?'active':'idle'):null}
}
function moveEffects(r,p,dt,step){
 const q=r.rule,s=r.special; p.springCooldown=Math.max(0,(p.springCooldown||0)-dt);
 const gy=q.flip?7:ground(r,p.x,p.z),height=Math.abs(p.y-gy);
 if(s.flow&&p.grounded){p.vx+=s.flow.x*22*step;p.vz+=s.flow.z*22*step}
 if(s.pulse?.phase==='active'&&p.lastPulse!==s.pulse.cycle&&height<1.2&&p.inv<=0){const d=Math.hypot(p.x,p.z);if(Math.abs(d-s.pulse.r)<Math.max(.7,step*9)){p.lastPulse=s.pulse.cycle;const len=d||1;p.vx+=(d?p.x/len:1)*9;p.vz+=p.z/len*9;p.vy=q.flip?-3.2:3.2;p.grounded=false;p.inv=.35}}
 for(const z of s.zones){const dx=p.x-z.x,dz=p.z-z.z,d=Math.hypot(dx,dz);if(d>z.r){if(p.lastBoost===z.id)p.lastBoost=-1;continue}
  if(z.kind==='airburst'&&height<5){p.vy+= (q.flip?-1:1)*65*step;p.grounded=false;continue}
  if(height>1.3)continue;
  if(z.kind==='boost'&&p.lastBoost!==z.id){p.lastBoost=z.id;p.vx+=z.dx*18;p.vz+=z.dz*18}
  if(z.kind==='spring'&&p.grounded&&p.springCooldown<=0){p.vy=q.flip?-12:12;p.grounded=false;p.springCooldown=1.6}
  if(z.kind==='electric'&&z.phase==='active'&&p.lastElectric!==z.cycle&&p.inv<=0){p.lastElectric=z.cycle;const len=d||1;p.vx+=(d?dx/len:1)*8;p.vz+=dz/len*8;p.vy=q.flip?-5.5:5.5;p.grounded=false;p.inv=.5}
 }
}
function solidBlocks(r){return r.map.blocks.filter(b=>floorAt(r.map,b.x,b.z,r.size,r.broken))}
function verticalExtent(p,flip){const h=playerHeight(p.scale);return flip?[p.y-h,p.y]:[p.y,p.y+h]}
function resolveBlock(p,r,b){
 const radius=playerRadius(p.scale),top=ground(r,b.x,b.z)+blockHeight(b),bottom=ground(r,b.x,b.z)-.04,[lo,hi]=verticalExtent(p,r.rule.flip);
 if(lo>=top-.015||hi<=bottom||!overlapsBlock(p.x,p.z,radius,b))return false;
 const cx=clamp(p.x,b.x-b.w/2,b.x+b.w/2),cz=clamp(p.z,b.z-b.d/2,b.z+b.d/2);
 let dx=p.x-cx,dz=p.z-cz,len=Math.hypot(dx,dz),nx,nz,penetration;
 if(len>.00001){nx=dx/len;nz=dz/len;penetration=radius-len+.002}
 else {const px=b.w/2-Math.abs(p.x-b.x),pz=b.d/2-Math.abs(p.z-b.z);nx=px<pz?Math.sign(p.x-b.x||1):0;nz=px<pz?0:Math.sign(p.z-b.z||1);penetration=radius+Math.min(px,pz)+.002}
 p.x+=nx*penetration;p.z+=nz*penetration;
 const v=p.vx*nx+p.vz*nz;if(v<0){p.vx-=nx*v;p.vz-=nz*v}return true
}
function resolveBumper(p,r,b,hit=true){
 const top=ground(r,b.x,b.z)+bumperHeight(b),bottom=ground(r,b.x,b.z),[lo,hi]=verticalExtent(p,r.rule.flip);
 if(lo>=top-.02||hi<=bottom)return false;
 const radius=playerRadius(p.scale)+b.r,dx=p.x-b.x,dz=p.z-b.z,d=Math.hypot(dx,dz);if(d>=radius)return false;
 const nx=d>.00001?dx/d:Math.cos(p.face||0),nz=d>.00001?dz/d:Math.sin(p.face||0);
 p.x=b.x+nx*(radius+.004);p.z=b.z+nz*(radius+.004);
 const v=p.vx*nx+p.vz*nz;if(v<0){p.vx-=nx*v;p.vz-=nz*v}
 if(hit&&p.inv<=0){p.vx+=nx*10;p.vz+=nz*10;p.vy=r.rule.flip?-3:3;p.grounded=false;p.inv=.45;if(r.rule.ragdoll)p.knock=.85}
 return true
}
function supportAt(r,p,blocks,oldY){
 let floor=floorAt(r.map,p.x,p.z,r.size,r.broken)?ground(r,p.x,p.z):-Infinity;
 for(const b of blocks){const top=ground(r,b.x,b.z)+blockHeight(b);if(oldY>=top-.025&&overlapsBlock(p.x,p.z,playerRadius(p.scale),b))floor=Math.max(floor,top)}return floor
}
function integratePlayer(r,p,step,blocks,bumps){
 // Keep every movement step shorter than the smallest solid obstacle; the same shapes are solved again after player contacts.
 const count=Math.max(1,Math.ceil(Math.max(Math.hypot(p.vx,p.vz),Math.abs(p.vy))*step/.16)),h=step/count,flip=r.rule.flip;
 for(let i=0;i<count;i++){
  const ox=p.x,oz=p.z,oldY=p.y,was=p.grounded;
  const gravity=flip?(oldY>7.05&&floorAt(r.map,ox,oz,r.size,r.broken)?-r.rule.g:r.rule.g):-r.rule.g*(r.special.stomp==='active'?3.2:1);
  p.vy=clamp(p.vy+gravity*h,-32,32);p.y+=p.vy*h;p.x+=p.vx*h;p.z+=p.vz*h;p.grounded=false;
  if(flip){const inside=floorAt(r.map,p.x,p.z,r.size,r.broken),crossed=(oldY<=7&&p.y>=7&&p.vy>=0)||(oldY>=7&&p.y<=7&&p.vy<=0);if(inside&&(crossed||(was&&Math.abs(oldY-7)<.12))){p.y=7;p.vy=0;p.grounded=true}}
  else {const floor=supportAt(r,p,blocks,oldY);if(Number.isFinite(floor)&&p.vy<=0&&((p.y<=floor&&oldY>=floor-.28)||(was&&Math.abs(oldY-floor)<.42))){p.y=floor;p.vy=0;p.grounded=true}if(p.y>13.5&&p.vy>0){p.y=13.5;p.vy=0}}
  for(let iter=0;iter<2;iter++){for(const b of blocks)resolveBlock(p,r,b);for(const b of bumps)resolveBumper(p,r,b)}
  // Contact corrections may push the player off the edge; never leave them standing over empty air.
  if(p.grounded&&!floorAt(r.map,p.x,p.z,r.size,r.broken)&&!blocks.some(b=>overlapsBlock(p.x,p.z,playerRadius(p.scale),b)))p.grounded=false;
 }
}
function pairForce(r,p,positions,step){
 if(!r.rule.magnet&&!r.rule.repulse)return;let ax=0,az=0;
 for(const q of positions){if(q.id===p.id||!q.active||Math.abs(q.y-p.y)>7)continue;const dx=q.x-p.x,dz=q.z-p.z,d=Math.hypot(dx,dz);if(d<.001)continue;
  const pull=r.rule.magnet&&d<18?68*(1-d/22):0,push=r.rule.repulse&&d<14?79*(1-d/16):0;
  ax+=dx/d*(pull-push);az+=dz/d*(pull-push)
 }const l=Math.hypot(ax,az),factor=l>90?90/l:1;p.vx+=ax*step*factor;p.vz+=az*step*factor
}
// Sabotage is server-authoritative: no client-supplied target, distance, velocity or cooldown.
function eligibleSabotage(r,p,q){
 if(!q||q===p||!q.active||(!q.connected&&!q.bot)||q.inv>0||q.sabImmune>0||q.heldBy||q.grab||q.launch)return false;
 if(r.settings.game==='team'&&p.team===q.team)return false;
 if(Math.abs(p.y-q.y)>1.15||!p.grounded||!q.grounded)return false;
 const d=Math.hypot(q.x-p.x,q.z-p.z),reach=playerRadius(p.scale)+playerRadius(q.scale)+1.15;
 if(d>reach||d<.001)return false;
 // Avoid reaching through machines or over empty gaps.
 for(let i=1;i<5;i++){const f=i/5,x=p.x+(q.x-p.x)*f,z=p.z+(q.z-p.z)*f;if(!floorAt(r.map,x,z,r.size,r.broken))return false;
  if(!r.rule.flip&&r.map.blocks.some(b=>p.y<ground(r,b.x,b.z)+b.h-.04&&overlapsBlock(x,z,.12,b)))return false}
 return true
}
function sabotageTarget(r,p){
 return [...r.players.values()].filter(q=>eligibleSabotage(r,p,q)).sort((a,b)=>Math.hypot(a.x-p.x,a.z-p.z)-Math.hypot(b.x-p.x,b.z-p.z))[0]||null
}
function setSabAnim(p,kind,role,duration){p.sabAnim={kind,role,age:0,duration}}
function requestSabotage(r,p,kind){
 if(!['push','throw'].includes(kind)||r.phase!=='playing'||!p?.active||!p.connected)return {ok:false,reason:'Nicht verfügbar'};
 if(p.sabCooldown>0)return {ok:false,reason:'Sabotage lädt noch auf'};
 if(p.inv>0||p.sabImmune>0||p.knock>0||p.grab||p.heldBy||p.launch||!p.grounded)return {ok:false,reason:'Gerade nicht möglich'};
 const q=sabotageTarget(r,p);if(!q)return {ok:false,reason:'Kein ungeschützter Gegner in Reichweite'};
 const d=Math.hypot(q.x-p.x,q.z-p.z)||1,dx=(q.x-p.x)/d,dz=(q.z-p.z)/d;
 p.face=Math.atan2(dx,dz);q.face=Math.atan2(dx,dz);p.sabCooldown=SAB_COOLDOWN;
 if(kind==='push'){
  setSabAnim(p,'push','actor',.42);setSabAnim(q,'push','victim',.85);
  q.knock=Math.max(q.knock,.85);q.sabImmune=1.2;q.vx=dx*9;q.vz=dz*9;
 }else{
  p.grab={target:q.id,age:0,duration:.48,dx,dz,startX:q.x,startY:q.y,startZ:q.z,flip:!!r.rule.flip};
  q.heldBy=p.id;q.grounded=false;q.sabImmune=2.5;
  p.vx=p.vy=p.vz=q.vx=q.vy=q.vz=0;setSabAnim(p,'throw','lift',.48);setSabAnim(q,'throw','held',.48)
 }
 event(r,'sabotage',p.name+(kind==='push'?' schubst ':' wirft ')+q.name+'!');
 return {ok:true,target:q.id,name:q.name,kind}
}
function cancelGrab(p,q){if(p){p.grab=null;p.sabAnim=null}if(q){q.heldBy=null;q.sabAnim=null;q.vx=q.vy=q.vz=0;q.grounded=false}}
function releaseThrow(r,p,q,g){
 const dx=g.dx,dz=g.dz,edge=r.size+4;
 const tx=Math.abs(dx)<1e-6?Infinity:((dx>0?edge:-edge)-q.x)/dx,tz=Math.abs(dz)<1e-6?Infinity:((dz>0?edge:-edge)-q.z)/dz;
 const dist=Math.max(2,Math.min(tx>0?tx:Infinity,tz>0?tz:Infinity,65)),duration=clamp(dist/24,.65,1.9);
 const ex=q.x+dx*dist,ez=q.z+dz*dist,flip=g.flip;
 q.heldBy=null;q.launch={age:0,duration,dx,dz,sx:q.x,sz:q.z,sy:q.y,ex,ez,ey:flip?11:3.5,arc:5.7,flip,fallAge:0};
 q.vx=dx*dist/duration;q.vz=dz*dist/duration;q.vy=0;q.grounded=false;q.knock=0;q.sabImmune=3.5;
 setSabAnim(q,'throw','flight',duration+1.6);setSabAnim(p,'throw','release',.36);p.grab=null;
}
function advanceSabotage(r,dt){
 for(const p of r.players.values()){
  p.sabCooldown=Math.max(0,(p.sabCooldown||0)-dt);if(p.sabCooldown<1e-8)p.sabCooldown=0;p.sabImmune=Math.max(0,(p.sabImmune||0)-dt);
  if(p.sabAnim){p.sabAnim.age+=dt;if(p.sabAnim.age>=p.sabAnim.duration)p.sabAnim=null}
  if(p.heldBy&&!r.players.get(p.heldBy)?.grab)cancelGrab(null,p);
 }
 for(const p of r.players.values()){
  const g=p.grab;if(!g)continue;const q=r.players.get(g.target);
  if(!p.active||(!p.connected&&!p.bot)||!q?.active||(!q.connected&&!q.bot)||q.heldBy!==p.id||!floorAt(r.map,p.x,p.z,r.size,r.broken)){cancelGrab(p,q);continue}
  g.age=Math.min(g.duration,g.age+dt);const u=g.age/g.duration,e=u*u*(3-2*u),gap=playerRadius(p.scale)+playerRadius(q.scale)+.18;
  // Lift smoothly above the obstacle tops, rather than snapping or intersecting models.
  const ceiling=Math.max(2,...r.map.blocks.map(b=>ground(r,b.x,b.z)+b.h));
  const top=g.flip?Math.max(p.y+2.2,9.2):Math.max(p.y+2.2,ceiling+.65);
  q.x=g.startX+(p.x+g.dx*gap-g.startX)*e;q.z=g.startZ+(p.z+g.dz*gap-g.startZ)*e;q.y=g.startY+(top-g.startY)*e;
  q.vx=q.vy=q.vz=0;q.grounded=false;p.vx=p.vy=p.vz=0;
  if(g.age>=g.duration)releaseThrow(r,p,q,g)
 }
 for(const p of r.players.values()){
  const l=p.launch;if(!l||!p.active)continue;
  const previousY=p.y;l.age+=dt;const t=clamp(l.age/l.duration,0,1);p.grounded=false;
  if(t<1){p.x=l.sx+(l.ex-l.sx)*t;p.z=l.sz+(l.ez-l.sz)*t;p.y=l.sy+(l.ey-l.sy)*t+4*l.arc*t*(1-t)}
  else{l.fallAge+=dt;p.x=l.ex+l.dx*5*l.fallAge;p.z=l.ez+l.dz*5*l.fallAge;p.y=l.ey+(l.flip?1:-1)*(3*l.fallAge+16*l.fallAge*l.fallAge)}
  p.vy=(p.y-previousY)/dt;
  if(t>=1&&!floorAt(r.map,p.x,p.z,r.size,r.broken)&&(l.flip?p.y>16:p.y<-8))lose(p,r,'Aus der Arena geworfen')
 }
}
function simulate(r,dt){
  const humans=[...r.players.values()].filter(p=>!p.bot&&p.connected);if(!humans.length)return;
  if(r.phase==='waiting'){if(r.mode==='private')return;r.time=r.mode==='practice'?1:3;r.phase='countdown';return}
  if(r.phase==='countdown'){if(r.mode==='private'&&!humans.length){r.phase='waiting';return}r.time-=dt;if(r.time<=0)begin(r);return}
  if(r.phase==='results'){r.time-=dt;if(r.time<=0){r.phase='countdown';r.time=2}return}
  if(r.settings.game!=='endless')r.time-=dt;r.clock+=dt;if(r.settings.game!=='sandbox'&&r.clock>=r.nextRule&&(r.settings.game==='endless'||r.time>0))switchRule(r);
  const target=r.rule.shrink?11.2:18;r.size+=clamp(target-r.size,-dt*1.15,dt*1.7);
  mapMechanics(r,dt);r.special=specialState(r);advanceSabotage(r,dt);
  for(let i=0;i<r.cores.length;i++){const c=r.cores[i];if(!floorAt(r.map,c.x,c.z,r.size,r.broken))r.cores[i]=newCore(r)}
  const bumps=bumpers(r),blocks=solidBlocks(r),active=[],mode=r.settings.game,step=dt*r.rule.slow,positions=[...r.players.values()].filter(p=>p.connected||p.bot).map(p=>({...p}));
  for(const p of r.players.values()){
    if(!p.connected&&!p.bot)continue;
    if(!p.active){if(p.respawn>0){p.respawn-=dt;if(p.respawn<=0&&p.lives>0){p.active=true;spawn(p,r,'fall')}}continue}
    if(p.grab||p.heldBy||p.launch){p.jumpHeld=!!p.input.jump;p.dashHeld=!!p.input.dash;if(p.grab)active.push(p);continue}
    p.inv=Math.max(0,p.inv-dt);p.dash=Math.max(0,p.dash-dt);p.knock=Math.max(0,p.knock-dt);p.scale+=(r.rule.scale-p.scale)*Math.min(1,dt*6);
    if(p.bot)bots(p,r,dt);else if(Date.now()-p.lastInput>700)p.input={x:0,z:0,jump:false,dash:false};
    const radius=playerRadius(p.scale),input=p.input,rev=r.rule.reverse?-1:1,l=Math.max(1,Math.hypot(input.x,input.z));let ix=input.x/l*rev,iz=input.z/l*rev;
    if(r.rule.drift){const a=r.special.rotation*Math.PI/2,[x,z]=[ix,iz];ix=x*Math.cos(a)-z*Math.sin(a);iz=x*Math.sin(a)+z*Math.cos(a)}
    if(p.grounded)p.airJumps=0;
    const speed=7.6*r.rule.speed*(p.sabAnim?.kind==='push'&&p.sabAnim.role==='victim'?0:p.knock>0?.25:1),fr=1-Math.exp(-r.rule.drag*r.map.traction*step*(p.grounded?1:.32));
    p.vx+=(ix*speed-p.vx)*fr;p.vz+=(iz*speed-p.vz)*fr;if(r.rule.momentum){p.vx+=ix*18*step;p.vz+=iz*18*step}
    if(r.rule.wind){p.vx+=Math.sin(r.clock*.8)*17*step;p.vz+=Math.cos(r.clock*.62)*11*step}
    if(r.rule.tilt){p.vx-=r.tiltX*50*step;p.vz-=r.tiltZ*50*step}
    if(r.rule.quake){p.vx+=Math.sin(r.clock*18+p.x)*15*step;p.vz+=Math.cos(r.clock*16+p.z)*15*step;if(p.grounded&&Math.sin(r.clock*5)>.96)p.vy+=1.2}
    if(r.rule.blackhole){const d=Math.hypot(p.x,p.z)||1;p.vx-=p.x/d*8*step;p.vz-=p.z/d*8*step}
    pairForce(r,p,positions,step);
    if(r.rule.cyclone||r.rule.outward){const d=Math.hypot(p.x,p.z)||1,nx=p.x/d,nz=p.z/d;if(r.rule.cyclone){p.vx-=nz*53*step;p.vz+=nx*53*step}if(r.rule.outward){p.vx+= (Math.abs(nx)+Math.abs(nz)<.001?1:nx)*47*step;p.vz+=nz*47*step}}
    if(p.grounded&&r.map.belts)for(const b of r.map.belts)if(Math.abs(p.x-b.x)<b.w/2&&Math.abs(p.z-b.z)<b.d/2){p.vx+=b.dx*16*step;p.vz+=b.dz*16*step}
    if(Math.hypot(ix,iz)>.1)p.face=Math.atan2(ix,iz);
    if(input.dash&&!p.dashHeld&&p.dash<=0&&p.knock<=0){p.dash=r.rule.dashCooldown;let dx=ix,dz=iz;if(Math.hypot(dx,dz)<.1){dx=Math.sin(p.face);dz=Math.cos(p.face)}p.vx+=dx*13*r.rule.dashPower;p.vz+=dz*13*r.rule.dashPower}
    moveEffects(r,p,dt,step);
    if(p.grounded&&((input.jump&&!p.jumpHeld&&!r.rule.noJump)||r.rule.bounce)&&p.knock<=0){p.vy=r.rule.jump*(r.rule.flip?-1:1);p.grounded=false;p.airJumps=0}
    else if(r.rule.doubleJump&&!r.rule.noJump&&!p.grounded&&input.jump&&!p.jumpHeld&&p.airJumps<1&&p.knock<=0){p.vy=r.rule.jump*.92*(r.rule.flip?-1:1);p.airJumps++;}
    p.jumpHeld=input.jump;p.dashHeld=input.dash;
    p.vx=clamp(p.vx,-25,25);p.vz=clamp(p.vz,-25,25);p.vy=clamp(p.vy,-28,28);
    integratePlayer(r,p,step,blocks,bumps);
    if(p.grounded&&safeSpot(r,p.x,p.z,1.2))p.lastSafe={x:p.x,z:p.z};
    const flip=r.rule.flip,out=!floorAt(r.map,p.x,p.z,r.size,r.broken);
    if(p.y<-8||((flip&&out)&&p.y>16)||Math.abs(p.x)>45||Math.abs(p.z)>45){lose(p,r,flip&&p.y>16?'Oberhalb des Kraftfeldes herausgefallen':'Aus der Arena gefallen');continue}
    if(Math.abs(p.y-(r.rule.flip?7:ground(r,p.x,p.z)))<2.6&&mode!=='race'&&mode!=='hill')for(let i=0;i<r.cores.length;i++){const c=r.cores[i];if(Math.hypot(p.x-c.x,p.z-c.z)<.75+radius*.4){p.score++;r.teamScores[p.team]++;r.cores[i]=newCore(r)}}
    if(mode==='race'){const c=RACE[p.checkpoint];if(Math.hypot(p.x-c[0],p.z-c[1])<2&&Math.abs(p.y-(r.rule.flip?7:ground(r,p.x,p.z)))<3){p.checkpoint++;p.score++;if(p.checkpoint===RACE.length){p.checkpoint=0;p.laps++;if(p.laps>=2){finish(r,p);return}}}}
    active.push(p)
  }
  // Iterative contact solver: invulnerability only suppresses knockback, never solidity.
  for(let iter=0;iter<4;iter++){
   for(let i=0;i<active.length;i++)for(let j=i+1;j<active.length;j++){
    const a=active[i],b=active[j],[alo,ahi]=verticalExtent(a,r.rule.flip),[blo,bhi]=verticalExtent(b,r.rule.flip);if(alo>=bhi||blo>=ahi)continue;
    const dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz),rad=playerRadius(a.scale)+playerRadius(b.scale);if(d>=rad)continue;
    const nx=d>.0001?dx/d:1,nz=d>.0001?dz/d:0,push=(rad-d+.005)*.5;a.x-=nx*push;a.z-=nz*push;b.x+=nx*push;b.z+=nz*push;
    const v=(a.vx-b.vx)*nx+(a.vz-b.vz)*nz;if(v>0){const elasticity=a.inv>0||b.inv>0?.5:.82;a.vx-=nx*v*elasticity;b.vx+=nx*v*elasticity;a.vz-=nz*v*elasticity;b.vz+=nz*v*elasticity;if(r.rule.ragdoll&&v>3&&a.inv<=0&&b.inv<=0){a.knock=.9;b.knock=.9}}
   }
   for(const p of active){for(const b of blocks)resolveBlock(p,r,b);for(const b of bumps)resolveBumper(p,r,b,false)}
  }
  if(mode==='hill'){const inside=active.filter(p=>Math.hypot(p.x,p.z)<3.2&&Math.abs(p.y-(r.rule.flip?7:ground(r,p.x,p.z)))<2);if(inside.length===1)inside[0].score+=dt*2}
  const living=[...r.players.values()].filter(p=>p.lives>0&&(p.connected||p.bot));
  if((mode!=='endless'&&r.time<=0)||!living.length||(mode==='survival'&&r.roundPlayers>=2&&living.length<=1))finish(r,living.length===1&&mode==='survival'?living[0]:null)
}
function snapshot(r){return {type:'state',room:r.code,mode:r.mode,phase:r.phase,time:Math.max(0,r.time),round:r.round,clock:r.clock,size:r.size,rule:r.rule,ruleStarted:r.ruleStarted,special:r.special||{},ruleTime:r.settings.game==='sandbox'?0:Math.max(0,r.settings.game==='endless'?r.nextRule-r.clock:Math.min(r.time,r.nextRule-r.clock)),settings:r.settings,map:r.map.id,host:r.host,votes:Object.fromEntries(r.votes),broken:r.broken,crack:r.crack,tiltX:r.tiltX,tiltZ:r.tiltZ,bumps:bumpers(r),cores:r.cores,winner:r.winner,winningTeam:r.winningTeam,teamScores:r.teamScores,events:r.events,players:[...r.players.values()].map(({id,name,bot,connected,color,skin,team,lives,score,checkpoint,laps,active,x,y,z,face,inv,dash,respawn,vx,vz,scale,knock,grounded,spawnSeq,spawnReason,fallReason,emote,emoteUntil,profileAward,sabCooldown,sabImmune,sabAnim,heldBy,launch,grab})=>({id,name,bot,connected,color,skin,team,lives,score:Math.floor(score),checkpoint,laps,active:active&&connected,x,y,z,face,inv,dash,respawn,vx,vz,scale,knock,grounded,spawnSeq,spawnReason,fallReason,emote:emoteUntil>Date.now()?emote:'',profileAward,sabCooldown,sabImmune,sabAnim,heldBy,launching:!!launch,grabbing:!!grab,sabTarget:r.phase==='playing'&&active&&connected&&grounded&&knock<=0&&!grab&&!heldBy&&!launch&&sabCooldown<=.05&&inv<=0&&sabImmune<=0?sabotageTarget(r,r.players.get(id))?.id||null:null}))}}
function assignHost(r){if(!r.players.get(r.host)?.connected)r.host=[...r.players.values()].find(p=>!p.bot&&p.connected)?.id||null}
function removePlayer(r,id){const p=r.players.get(id);
 if(p?.grab)cancelGrab(p,r.players.get(p.grab.target));if(p?.heldBy)cancelGrab(r.players.get(p.heldBy),p);
 if(p?.token)sessions.delete(p.token);r.players.delete(id);r.votes.delete(id);assignHost(r);if(![...r.players.values()].some(p=>!p.bot)){rooms.delete(r.code)}}
function exitRoom(c,explicit=true){
  if(!c.room)return;const r=c.room,p=r.players.get(c.id);c.room=null;
  if(!p)return;if(explicit){removePlayer(r,c.id);return}
  p.connected=false;p.input={x:0,z:0,jump:false,dash:false};p.expires=Date.now()+45000;assignHost(r)
}
function cleanup(){const now=Date.now();for(const [key,until] of chatBans)if(until<now)chatBans.delete(key);
 for(const r of rooms.values()){for(const bans of [r.kickedIds,r.kickedNames])for(const [key,until] of bans)if(until<=now)bans.delete(key);
 for(const p of [...r.players.values()])if(!p.bot&&!p.connected&&p.expires<now)removePlayer(r,p.id)}}
function resume(c,token){
  const rec=sessions.get(token);if(!rec||!rooms.has(rec.r.code))return false;
  const p=rec.r.players.get(rec.id);if(!p||(!p.connected&&p.expires<Date.now()))return false;
  if(p.connected){const old=[...peers].find(q=>q!==c&&q.room===rec.r&&q.id===rec.id);if(!old)return false;old.room=null;close(old)}
  exitRoom(c);c.id=p.id;c.room=rec.r;c.name=p.name;p.kickKey=chatKey(c,p.name);p.connected=true;p.expires=0;assignHost(rec.r);
  send(c,{type:'joined',id:c.id,token:p.token,resumed:true,...roomInfo(rec.r)});send(c,snapshot(rec.r));chatHistory(c);return true
}
function sanitizeChat(value){
 if(typeof value!=='string')return null;const t=value.normalize('NFKC').replace(/[\x00-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2060-\u206f]/g,' ').replace(/\s+/g,' ').trim();
 if(!t||Array.from(t).length>160)return null;
 // No URLs, contact details or clickable markup in the shared lobby.
 if(/(?:https?:\/\/|www\.|discord\.gg|\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}|(?:\d[ .()+-]*){7,})/i.test(t))return null;
 return t
}
const chatKey=(c,name)=>String(c.ip||'')+'|'+String(name||'').trim().toLowerCase();
function chatBanUntil(c,name){return Math.max(c.chatBlockedUntil||0,chatBans.get(chatKey(c,name))||0)}
function chatScope(c){return c.room?'room':'main'}
function chatHistory(c){const scope=chatScope(c);if(!scope)return;send(c,{type:'chat_history',scope,room:c.room?.code||null,messages:scope==='main'?menuChat:c.room.chat})}
function kickChat(c,name){
 const until=Date.now()+CHAT_LOCK_MS;c.chatBlockedUntil=until;
 if(name)chatBans.set(chatKey(c,name),until);
 exitRoom(c,true);send(c,{type:'chat_kicked',message:'Wegen Chat-Spam aus dem Spiel entfernt. 30 Sekunden Sperre.',until});chatHistory(c);sendRoster(c,rosterData(),true)
}
function handleChat(c,msg){
 const scope=chatScope(c);
 const name=scope==='room'?c.room.players.get(c.id)?.name:safeName(msg.name||c.name);
 if(!name){send(c,{type:'chat_error',message:'Bitte zuerst einen Spielernamen eingeben.'});return}
 if(scope==='main')c.name=name;
 if(chatBanUntil(c,name)>Date.now()){send(c,{type:'chat_error',message:'Du bist wegen Chat-Spam kurzzeitig gesperrt.'});return}
 const now=Date.now(),text=sanitizeChat(msg.text),repeat=(text||'').toLowerCase();
 c.chatAttempts=(c.chatAttempts||[]).filter(a=>now-a.at<12000);c.chatAttempts.push({at:now,text:repeat});
 if(c.chatAttempts.filter(a=>now-a.at<4000).length>=6||c.chatAttempts.length>=10||repeat&&c.chatAttempts.filter(a=>a.text===repeat&&now-a.at<8000).length>=3){kickChat(c,name);return}
 if(!text){send(c,{type:'chat_error',message:'Nachricht leer, zu lang oder enthält Links/Kontaktdaten (max. 160 Zeichen).'});return}
 const entry={id:++chatSerial,sender:c.id,name:sanitizeChat(name)||'Spieler',text,at:now},history=scope==='main'?menuChat:c.room.chat;
 history.push(entry);if(history.length>40)history.shift();
 for(const target of peers){if(scope==='main'?!target.room:target.room===c.room)send(target,{type:'chat_message',scope,room:c.room?.code||null,message:entry})}
}
function rosterData(){
 const players=[];let unnamed=0;
 for(const c of peers){if(c.closed)continue;const name=c.room?.players.get(c.id)?.name||c.name;if(!name){unnamed++;continue}players.push({name:safeName(name)||'Spieler',status:c.room?(c.room.phase==='playing'?'playing':'lobby'):'menu'})}
 players.sort((a,b)=>a.name.localeCompare(b.name,'de')||a.status.localeCompare(b.status));
 return {type:'online_roster',count:players.length+unnamed,unnamed,players}
}
function sendRoster(c,data=rosterData(),force=false){if(c.room)return;const sig=JSON.stringify(data);if(force||sig!==c.rosterSig){c.rosterSig=sig;send(c,data)}}
function broadcastRoster(){const data=rosterData();for(const c of peers)if(!c.room)sendRoster(c,data)}
function roomBanUntil(r,c,name){return Math.max(r.kickedIds.get(c.id)||0,r.kickedNames.get(chatKey(c,name))||0)}
function hostKick(c,msg){
 const r=c.room,p=r?.players.get(c.id);
 if(!r||!p||!p.connected||r.host!==p.id){send(c,{type:'kick_result',ok:false,message:'Nur der Host kann Spieler aus seinem Raum entfernen.'});return}
 const q=typeof msg.target==='string'?r.players.get(msg.target):null;
 if(!q||q===p||q.bot){send(c,{type:'kick_result',ok:false,message:'Dieser Spieler kann nicht entfernt werden.'});return}
 const until=Date.now()+ROOM_KICK_MS,target=[...peers].find(peer=>peer.room===r&&peer.id===q.id);
 r.kickedIds.set(q.id,until);const key=target?chatKey(target,q.name):q.kickKey;if(key)r.kickedNames.set(key,until);
 const name=q.name;
 if(target){exitRoom(target,true);send(target,{type:'room_kicked',message:'Der Host hat dich aus dem Raum entfernt. Du kannst diesem Raum in 60 Sekunden erneut beitreten.',room:r.code,until});chatHistory(target);sendRoster(target,rosterData(),true)}
 else removePlayer(r,q.id);
 event(r,'moderation',name+' wurde vom Host entfernt.');
 send(c,{type:'kick_result',ok:true,target:q.id,message:name+' wurde entfernt.'});
 const state=snapshot(r);for(const peer of peers)if(peer.room===r)send(peer,state);
}
function handle(c,msg){
  if(!msg||typeof msg!=='object')return;
  if(msg.type==='ping'){send(c,{type:'pong',t:msg.t});return}
  if(msg.type==='presence'){if(!c.room){c.name=safeName(msg.name);sendRoster(c,rosterData(),true)}return}
  if(msg.type==='online_roster'){sendRoster(c,rosterData(),true);return}
  if(msg.type==='kick_player'){hostKick(c,msg);return}
  if(msg.type==='chat_history'){chatHistory(c);return}
  if(msg.type==='chat_send'){handleChat(c,msg);return}
  if(msg.type==='resume'){if(c.chatBlockedUntil>Date.now()){send(c,{type:'chat_kicked',message:'Chat-Spam-Sperre aktiv.',until:c.chatBlockedUntil});return}if(typeof msg.token!=='string'||!resume(c,msg.token))send(c,{type:'resumeFailed'});return}
  if(msg.type==='leave'){exitRoom(c);send(c,{type:'left'});chatHistory(c);sendRoster(c,rosterData(),true);return}
  if(msg.type==='join'){
    const name=safeName(msg.name);if(!name){send(c,{type:'error',message:'Bitte einen Spielernamen ohne Links oder Kontaktdaten eingeben.'});return}
    const ban=chatBanUntil(c,name);if(ban>Date.now()){send(c,{type:'chat_kicked',message:'Chat-Spam-Sperre aktiv.',until:ban});return}
    const mode=msg.mode;let r;
    if(mode==='code'){r=rooms.get(String(msg.code||'').trim().toUpperCase());if(!r||r.mode==='practice'){send(c,{type:'error',message:'Raum nicht gefunden.'});return}}
    else if(mode==='public'){const requested=MODES.some(m=>m.id===msg.settings?.game)?msg.settings.game:'classic';r=[...rooms.values()].find(r=>r.mode==='public'&&r.settings.game===requested&&roomBanUntil(r,c,name)<=Date.now()&&r.players.size<MAX_PLAYERS&&r.phase!=='playing')||[...rooms.values()].find(r=>r.mode==='public'&&r.settings.game===requested&&roomBanUntil(r,c,name)<=Date.now()&&r.players.size<MAX_PLAYERS);if(!r){if(rooms.size>=100){send(c,{type:'error',message:'Server ausgelastet.'});return}r=createRoom('public',{game:msg.settings?.game})}}
    else if(mode==='private'||mode==='practice'){if(rooms.size>=100){send(c,{type:'error',message:'Server ausgelastet.'});return}r=createRoom(mode,msg.settings)}
    else return;
    if(roomBanUntil(r,c,name)>Date.now()){send(c,{type:'error',message:'Du wurdest aus diesem Raum entfernt. Bitte warte 60 Sekunden oder wähle einen anderen Raum.'});return}
    if(r.players.size>=MAX_PLAYERS&&!r.players.has(c.id)){send(c,{type:'error',message:'Dieser Raum ist voll.'});return}
    if(c.room!==r){exitRoom(c);c.room=r;c.name=name;const p=addPlayer(r,c.id,name,false,msg.skin);p.kickKey=chatKey(c,p.name);p.token=crypto.randomBytes(24).toString('hex');sessions.set(p.token,{r,id:p.id});if(mode==='practice')addBots(r,5)}
    const p=r.players.get(c.id);send(c,{type:'joined',id:c.id,token:p.token,...roomInfo(r)});send(c,snapshot(r));chatHistory(c);return
  }
  const r=c.room,p=r?.players.get(c.id);if(!p)return;
  if(msg.type==='sabotage'){const result=requestSabotage(r,p,msg.kind);send(c,{type:'sabotage_result',...result});return}
  if(msg.type==='input'){const x=Number(msg.x),z=Number(msg.z);if(!Number.isFinite(x)||!Number.isFinite(z))return;p.input={x:clamp(x,-1,1),z:clamp(z,-1,1),jump:msg.jump===true,dash:msg.dash===true};p.lastInput=Date.now()}
  if(msg.type==='vote'&&r.phase!=='playing'&&MAPS.some(m=>m.id===msg.map))r.votes.set(p.id,msg.map);
  if(msg.type==='start'&&p.id===r.host&&r.phase==='waiting'){r.phase='countdown';r.time=2}
  if(msg.type==='config'&&p.id===r.host&&(r.mode!=='public'||r.phase==='waiting'||r.settings.game==='sandbox')){
    if(r.phase==='waiting'||r.phase==='results')configure(r,msg.settings);
    else if(r.phase==='playing'&&r.settings.game==='sandbox'&&Array.isArray(msg.settings?.custom)){configure(r,{custom:msg.settings.custom});switchRule(r,combineRules(r.settings.custom))}
  }
  if(msg.type==='emote'&&r.phase==='playing'&&p.active&&EMOTES.includes(msg.emote)&&Date.now()-p.emoteAt>=600){const now=Date.now();p.emote=msg.emote;p.emoteAt=now;p.emoteUntil=now+2600;}
  if(msg.type==='skin'&&r.phase!=='playing'&&SKINS.some(s=>s.id===msg.skin))p.skin=msg.skin;
}
// Small RFC 6455 WebSocket transport, no external dependencies.
function frame(op,data){
  if(!Buffer.isBuffer(data))data=Buffer.from(data);
  const n=data.length;let h;if(n<126){h=Buffer.from([0x80|op,n])}else if(n<65536){h=Buffer.alloc(4);h[0]=0x80|op;h[1]=126;h.writeUInt16BE(n,2)}else{h=Buffer.alloc(10);h[0]=0x80|op;h[1]=127;h.writeBigUInt64BE(BigInt(n),2)}return Buffer.concat([h,data]);
}
function send(c,data){if(!c.socket.destroyed&&c.socket.writableLength<256*1024)c.socket.write(frame(1,JSON.stringify(data)));}
function close(c){if(c.closed)return;c.closed=true;exitRoom(c,false);peers.delete(c);c.socket.destroy();}
function receive(c,chunk){
  c.buffer=Buffer.concat([c.buffer,chunk]);if(c.buffer.length>65536){close(c);return}
  while(c.buffer.length>=2){
    let b=c.buffer,op=b[0]&15,n=b[1]&127,off=2;
    if(!(b[0]&128)||(b[0]&112)||!(b[1]&128)){close(c);return}
    if(n===126){if(b.length<4)return;n=b.readUInt16BE(2);off=4}else if(n===127){close(c);return}
    if(n>4096||(op>=8&&n>125)){close(c);return}if(b.length<off+4+n)return;
    const mask=b.subarray(off,off+4),payload=Buffer.from(b.subarray(off+4,off+4+n));for(let i=0;i<n;i++)payload[i]^=mask[i%4];c.buffer=b.subarray(off+4+n);
    c.lastSeen=Date.now();
    if(op===8){c.socket.end(frame(8,payload));close(c);return}
    if(op===9){c.socket.write(frame(10,payload));continue}if(op===10)continue;if(op!==1){close(c);return}
    const now=Date.now();if(now-c.rateStart>1000){c.rateStart=now;c.rate=0}if(++c.rate>90){close(c);return}
    try{handle(c,JSON.parse(payload.toString('utf8')))}catch{}
  }
}
const assets={'/':['index.html','text/html; charset=utf-8'],'/index.html':['index.html','text/html; charset=utf-8'],'/style.css':['style.css','text/css; charset=utf-8'],'/game.js':['game.js','application/javascript; charset=utf-8'],'/engine.js':['engine.js','application/javascript; charset=utf-8'],'/shared.js':['shared.js','application/javascript; charset=utf-8'],'/controller.js':['controller.js','application/javascript; charset=utf-8']};
for(const m of MAPS)assets['/assets/map-'+m.id+'.png']=['assets/map-'+m.id+'.png','image/png'];
for(const skin of SKINS)assets['/assets/skin-'+skin.id+'.png']=['assets/skin-'+skin.id+'.png','image/png'];
const server=http.createServer((req,res)=>{
  let url;try{url=new URL(req.url,'http://localhost').pathname}catch{res.writeHead(400);res.end();return}
  res.setHeader('X-Content-Type-Options','nosniff');
  if(url==='/health'){res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({ok:true,rooms:rooms.size,connections:peers.size}));return}
  if(url==='/favicon.ico'){res.writeHead(204);res.end();return}
  if(!assets[url]||!['GET','HEAD'].includes(req.method)){res.writeHead(404,{'Content-Type':'text/plain'});res.end('Not found');return}
  const [file,mime]=assets[url];res.writeHead(200,{'Content-Type':mime,'Cache-Control':'no-cache','Content-Security-Policy':"default-src 'self'; connect-src 'self' ws: wss:; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' data:; font-src 'self'; frame-ancestors 'none'"});if(req.method==='HEAD'){res.end();return}fs.createReadStream(path.join(__dirname,'public',file)).pipe(res);
});
server.on('upgrade',(req,socket,head)=>{
  const key=req.headers['sec-websocket-key'];
  if(req.url!=='/ws'||typeof key!=='string'||req.headers['sec-websocket-version']!=='13'||peers.size>=250){socket.destroy();return}
  if(req.headers.origin){try{if(new URL(req.headers.origin).host!==req.headers.host){socket.destroy();return}}catch{socket.destroy();return}}
  const accept=crypto.createHash('sha1').update(key+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+accept+'\r\n\r\n');socket.setNoDelay(true);
  const c={id:crypto.randomUUID(),socket,buffer:Buffer.alloc(0),lastSeen:Date.now(),rateStart:Date.now(),rate:0,room:null,closed:false,ip:socket.remoteAddress||'',chatAttempts:[],chatBlockedUntil:0,name:'',rosterSig:''};peers.add(c);
  socket.on('data',data=>receive(c,data));socket.on('error',()=>close(c));socket.on('close',()=>close(c));if(head.length)receive(c,head);
  send(c,{type:'hello',id:c.id});chatHistory(c);sendRoster(c,rosterData(),true);
});
let tick=0;
let timer,heartbeat;
function start(port=PORT){if(timer)return server;timer=setInterval(()=>{tick++;for(const r of rooms.values())simulate(r,STEP);if(tick%15===0)broadcastRoster();if(tick%2===0)for(const r of rooms.values()){const data=snapshot(r);for(const c of peers)if(c.room===r)send(c,data)}},1000/30);
heartbeat=setInterval(()=>{cleanup();for(const c of peers){if(Date.now()-c.lastSeen>45000)close(c);else c.socket.write(frame(9,Buffer.alloc(0)))}},15000);
server.listen(port,'0.0.0.0');return server;}
function stop(){clearInterval(timer);clearInterval(heartbeat);timer=null;for(const c of [...peers])close(c);rooms.clear();sessions.clear();menuChat.length=0;chatBans.clear();server.close();}
if(require.main===module){start();server.on('listening',()=>console.log('Random Physics running on port '+server.address().port));}
module.exports={start,stop,server,simulate,createRoom,addPlayer,begin,RULES,rooms,combineRules,finish,snapshot,configure,switchRule,specialState,safeSpot,bumpers,resolveBlock,resolveBumper,integratePlayer,requestSabotage,sabotageTarget,advanceSabotage,sanitizeChat};
