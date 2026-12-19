'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {RULES,MODES,MAPS,SKINS,EMOTES,RACE,clamp,getMap,floorAt}=require('./public/shared');
const PORT=Number(process.env.PORT)||3000,STEP=1/30,MAX_PLAYERS=16;
const rooms=new Map(),peers=new Set(),sessions=new Map();
const COLORS=['#57dfff','#ffbd5b','#cc8bff','#64dfa0','#ff718b','#e9f675','#89a9ff','#ff9b72'];
const rnd=(a,b)=>a+Math.random()*(b-a),pick=a=>a[Math.floor(Math.random()*a.length)];
const neutral={g:24,speed:1,drag:11,jump:9,slow:1,scale:1};
const baseRule=()=>({...neutral,...RULES[0],parts:['normal']});
function shuffle(a){a=[...a];for(let i=a.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function combineRules(ids){
  let list=ids.map(id=>RULES.find(r=>r.id===id)).filter(Boolean);
  if(!list.length)list=[RULES[0]];
  const rule={...neutral};for(const r of list){for(const [k,v] of Object.entries(r))if(!['id','name','desc','icon'].includes(k)){if(typeof v==='number'&&k in neutral)rule[k]*=v/neutral[k];else rule[k]=v}}
  rule.g=clamp(rule.g,4,70);rule.drag=clamp(rule.drag,.55,20);rule.speed=clamp(rule.speed,.55,2.2);rule.jump=clamp(rule.jump,5,17);rule.scale=clamp(rule.scale,.5,1.8);
  if(list.length===1)return {...rule,...list[0],parts:list.map(r=>r.id)};
  return {...rule,id:'chaos',name:'CHAOS MODE',desc:list.map(r=>r.name).join(' + '),icon:'✴',parts:list.map(r=>r.id)}
}
function code(){let v;do{v=crypto.randomBytes(3).toString('hex').toUpperCase()}while(rooms.has(v));return v}
function safeName(n){return typeof n==='string'?n.trim().replace(/[\x00-\x1f\x7f]/g,'').slice(0,20):''}
function roomInfo(r){return {code:r.code,mode:r.mode,phase:r.phase,humans:[...r.players.values()].filter(p=>!p.bot&&p.connected).length,bots:[...r.players.values()].filter(p=>p.bot).length,max:MAX_PLAYERS}}
function createRoom(mode,settings={}){
  const r={code:code(),mode,players:new Map(),phase:'waiting',time:0,round:0,host:null,settings:{game:'classic',duration:100,interval:20,map:'vote',custom:['normal']},votes:new Map(),map:MAPS[0],clock:0,rule:baseRule(),nextRule:20,ruleStarted:0,bag:[],size:18,cores:[],winner:[],serial:0,broken:[],crack:-1,crackAt:0,repairAt:0,nextCrack:12,nextTeleport:0,tiltX:0,tiltZ:0,teamScores:[0,0],roundPlayers:0,eventSeq:0,events:[],awarded:0};
  configure(r,settings);r.map=getMap(r.settings.map);rooms.set(r.code,r);return r
}
function configure(r,s){
  if(!s||typeof s!=='object')return;
  if(MODES.some(m=>m.id===s.game))r.settings.game=s.game;
  if(['vote',...MAPS.map(m=>m.id)].includes(s.map))r.settings.map=s.map;
  if(Number.isFinite(s.duration))r.settings.duration=clamp(Math.round(s.duration/5)*5,45,300);
  if(Number.isFinite(s.interval))r.settings.interval=clamp(Math.round(s.interval/5)*5,5,45);
  if(Array.isArray(s.custom)){const a=[...new Set(s.custom)].filter(id=>RULES.some(r=>r.id===id)&&id!=='chaos').slice(0,3);r.settings.custom=a.length?a:['normal']}
}
function teamFor(r){let a=0,b=0;for(const p of r.players.values())p.team===0?a++:b++;return a<=b?0:1}
function pickSpawn(r,p){
  for(let i=0;i<60;i++){let a=r.serial++*2.399963,rad=2+(r.serial%5)*1.1,x=Math.cos(a)*rad,z=Math.sin(a)*rad;
    if(floorAt(r.map,x,z,r.size,r.broken)&&!r.map.blocks.some(b=>Math.abs(x-b.x)<b.w/2+1&&Math.abs(z-b.z)<b.d/2+1)){return [x,z]}
  }return [0,0]
}
function ground(r,x,z){return x*r.tiltX+z*r.tiltZ}
function spawn(p,r){const [x,z]=pickSpawn(r,p);p.x=x;p.z=z;p.y=r.rule.flip?7:ground(r,x,z);p.vx=p.vy=p.vz=0;p.grounded=true;p.inv=1.6;p.dash=0;p.face=0;p.jumpHeld=false;p.dashHeld=false;p.respawn=0;p.knock=0;p.scale=r.rule.scale||1}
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
    const compatible=['moon','ice','reverse','wind','magnet','mini','tilt','quake','ragdoll','slow','superjump','blackhole','speed'];
    return combineRules(shuffle(compatible).slice(0,3))
  }
  return combineRules([next.id])
}
function switchRule(r,forced){
  const old=r.rule;r.rule=forced||randomRules(r);r.ruleStarted=r.clock;r.nextTeleport=r.clock+4;
  if(!!old.flip!==!!r.rule.flip)for(const p of r.players.values()){p.grounded=false;p.vy=r.rule.flip?3:-2}
  const elapsed=r.settings.game==='endless'?Math.floor(r.clock/30):0;r.nextRule=r.clock+Math.max(6,r.settings.interval-elapsed*2);
  event(r,'rule',r.rule.name)
}
function begin(r){
  r.map=chooseMap(r);r.votes.clear();r.round++;r.phase='playing';r.clock=0;r.time=r.settings.game==='endless'?0:r.settings.duration;r.size=18;r.tiltX=0;r.tiltZ=0;r.rule=baseRule();r.ruleStarted=0;r.nextRule=r.settings.interval;r.bag=shuffle(RULES.filter(q=>q.id!=='normal'));r.winner=[];r.broken=[];r.crack=-1;r.crackAt=0;r.repairAt=0;r.nextCrack=12;r.teamScores=[0,0];r.events=[];r.roundPlayers=[...r.players.values()].filter(p=>p.connected).length;
  if(r.settings.game==='sandbox')switchRule(r,combineRules(r.settings.custom));
  r.cores=Array.from({length:16},()=>newCore(r));
  let i=0;for(const p of r.players.values()){p.lives=r.settings.game==='endless'?3:3;p.score=0;p.checkpoint=0;p.laps=0;p.active=p.bot||p.connected;p.team=i++%2;spawn(p,r);p.input={x:0,z:0,jump:false,dash:false};p.profileAward=null}
}
function ranking(r){
  const mode=r.settings.game;
  return [...r.players.values()].sort((a,b)=>mode==='race'?(b.laps*RACE.length+b.checkpoint)-(a.laps*RACE.length+a.checkpoint)||b.lives-a.lives:mode==='hill'||mode==='team'?b.score-a.score||b.lives-a.lives:b.lives-a.lives||b.score-a.score)
}
function finish(r,override=null){
  if(r.phase!=='playing')return;r.phase='results';r.time=10;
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
function lose(p,r){p.lives=Math.max(0,p.lives-1);p.active=false;p.respawn=p.lives>0?1.5:0;p.vx=p.vy=p.vz=0;event(r,'fall',p.name+' ist aus der Arena gefallen.')}
function bumpers(r){
  const m=r.map,n=m.bumps,rad=m.orbit*Math.min(1,r.size/14);
  let list=Array.from({length:n},(_,i)=>{let a=r.clock*(m.id==='factory'?.62:.5)*(r.settings.game==='endless'?1+Math.min(1.25,r.clock/240):1)+i*Math.PI*2/n;return {id:i,x:Math.cos(a)*rad,z:Math.sin(a)*rad,r:m.id==='ice'?1.0:.95,kind:m.id==='ice'?'snow':m.id==='volcano'?'rock':'bumper'}});
  if(m.id==='factory'){let a=r.clock*.7;for(let i=-3;i<=3;i++)if(i!==0)list.push({id:10+i,x:Math.cos(a)*i*1.25,z:Math.sin(a)*i*1.25,r:.65,kind:'sweep'});}
  return list.filter(b=>floorAt(m,b.x,b.z,r.size,r.broken))
}
function mapMechanics(r,dt){
  if(r.map.id==='volcano'){
    if(r.clock>=r.nextCrack&&r.crack<0&&!r.broken.length){const opts=r.map.tiles.map((t,i)=>t.kind==='fragile'?i:-1).filter(i=>i>=0);r.crack=pick(opts);r.crackAt=r.clock+2;event(r,'warning','Eine Vulkaninsel bricht gleich weg!')}
    if(r.crack>=0&&r.clock>=r.crackAt){r.broken=[r.crack];r.crack=-1;r.repairAt=r.clock+7}
    if(r.broken.length&&r.clock>=r.repairAt){r.broken=[];r.nextCrack=r.clock+10}
  }
  if(r.rule.teleport&&r.clock>=r.nextTeleport){for(const p of r.players.values())if(p.active)spawn(p,r);r.nextTeleport=r.clock+5;event(r,'rule','TELEPORT!')}
  const tx=r.rule.tilt?Math.sin(r.clock*.55)*.17:0,tz=r.rule.tilt?Math.cos(r.clock*.43)*.17:0;
  r.tiltX+=(tx-r.tiltX)*Math.min(1,dt*2);r.tiltZ+=(tz-r.tiltZ)*Math.min(1,dt*2)
}
function simulate(r,dt){
  const humans=[...r.players.values()].filter(p=>!p.bot&&p.connected);if(!humans.length)return;
  if(r.phase==='waiting'){if(r.mode==='private')return;r.time=r.mode==='practice'?3:7;r.phase='countdown';return}
  if(r.phase==='countdown'){if(r.mode==='private'&&!humans.length){r.phase='waiting';return}r.time-=dt;if(r.time<=0)begin(r);return}
  if(r.phase==='results'){r.time-=dt;if(r.time<=0){r.phase=r.mode==='private'?'waiting':'countdown';r.time=r.mode==='private'?0:5}return}
  if(r.settings.game!=='endless')r.time-=dt;r.clock+=dt;if(r.settings.game!=='sandbox'&&r.clock>=r.nextRule&&(r.settings.game==='endless'||r.time>0))switchRule(r);
  const target=r.rule.shrink?11.2:18;r.size+=clamp(target-r.size,-dt*1.15,dt*1.7);
  mapMechanics(r,dt);
  for(let i=0;i<r.cores.length;i++){const c=r.cores[i];if(!floorAt(r.map,c.x,c.z,r.size,r.broken))r.cores[i]=newCore(r)}
  const bumps=bumpers(r),active=[],mode=r.settings.game,step=dt*r.rule.slow;
  for(const p of r.players.values()){
    if(!p.connected&&!p.bot)continue;
    if(!p.active){if(p.respawn>0){p.respawn-=dt;if(p.respawn<=0&&p.lives>0){p.active=true;spawn(p,r)}}continue}
    p.inv=Math.max(0,p.inv-dt);p.dash=Math.max(0,p.dash-dt);p.knock=Math.max(0,p.knock-dt);p.scale+=(r.rule.scale-p.scale)*Math.min(1,dt*6);
    if(p.bot)bots(p,r,dt);else if(Date.now()-p.lastInput>700)p.input={x:0,z:0,jump:false,dash:false};
    const radius=.45*p.scale,input=p.input,rev=r.rule.reverse?-1:1,l=Math.max(1,Math.hypot(input.x,input.z)),ix=input.x/l*rev,iz=input.z/l*rev;
    const speed=7.6*r.rule.speed*(p.knock>0?.25:1),fr=1-Math.exp(-r.rule.drag*r.map.traction*step*(p.grounded?1:.32));
    p.vx+=(ix*speed-p.vx)*fr;p.vz+=(iz*speed-p.vz)*fr;
    if(r.rule.wind){p.vx+=Math.sin(r.clock*.8)*17*step;p.vz+=Math.cos(r.clock*.62)*11*step}
    if(r.rule.tilt){p.vx-=r.tiltX*50*step;p.vz-=r.tiltZ*50*step}
    if(r.rule.quake){p.vx+=Math.sin(r.clock*18+p.x)*15*step;p.vz+=Math.cos(r.clock*16+p.z)*15*step;if(p.grounded&&Math.sin(r.clock*5)>.96)p.vy+=1.2}
    if(r.rule.blackhole){const d=Math.hypot(p.x,p.z)||1;p.vx-=p.x/d*8*step;p.vz-=p.z/d*8*step}
    if(r.rule.magnet)for(const q of r.players.values()){if(q===p||!q.active)continue;const dx=q.x-p.x,dz=q.z-p.z,d=Math.hypot(dx,dz);if(d>.7&&d<7){p.vx+=dx/d*(7-d)*1.0*step;p.vz+=dz/d*(7-d)*1.0*step}}
    if(p.grounded&&r.map.belts)for(const b of r.map.belts)if(Math.abs(p.x-b.x)<b.w/2&&Math.abs(p.z-b.z)<b.d/2){p.vx+=b.dx*16*step;p.vz+=b.dz*16*step}
    if(Math.hypot(ix,iz)>.1)p.face=Math.atan2(ix,iz);
    if(input.dash&&!p.dashHeld&&p.dash<=0&&p.knock<=0){p.dash=3;let dx=ix,dz=iz;if(Math.hypot(dx,dz)<.1){dx=Math.sin(p.face);dz=Math.cos(p.face)}p.vx+=dx*13;p.vz+=dz*13}
    if(p.grounded&&((input.jump&&!p.jumpHeld)||r.rule.bounce)&&p.knock<=0){p.vy=r.rule.jump*(r.rule.flip?-1:1);p.grounded=false}
    p.jumpHeld=input.jump;p.dashHeld=input.dash;
    const oldY=p.y,prevX=p.x,prevZ=p.z,oldGround=ground(r,p.x,p.z);
    const wasGrounded=p.grounded;p.vy+=r.rule.g*step*(r.rule.flip?1:-1);p.y+=p.vy*step;p.x+=p.vx*step;p.z+=p.vz*step;p.grounded=false;
    const inside=floorAt(r.map,p.x,p.z,r.size,r.broken);
    if(r.rule.flip){if(inside&&p.y>=7&&p.vy>=0){p.y=7;p.vy=0;p.grounded=true}}
    else{
      const g=ground(r,p.x,p.z);let floor=inside?g:-100;
      for(const b of r.map.blocks){if(!floorAt(r.map,b.x,b.z,r.size,r.broken))continue;if(Math.abs(p.x-b.x)<b.w/2+radius&&Math.abs(p.z-b.z)<b.d/2+radius){
        const top=ground(r,b.x,b.z)+b.h;
        if(oldY>=top-.17&&p.vy<=0){floor=Math.max(floor,top)}
        else if(p.y<top-.12&&p.y>g-.3){const dx=p.x-b.x,dz=p.z-b.z,px=b.w/2+radius-Math.abs(dx),pz=b.d/2+radius-Math.abs(dz);
          if(px<pz){p.x=b.x+Math.sign(dx||1)*(b.w/2+radius);p.vx*=-.4}else{p.z=b.z+Math.sign(dz||1)*(b.d/2+radius);p.vz*=-.4}}
      }}
      if(floor>-99&&p.y<=floor&&((oldY>=floor-.35&&p.vy<=0)||(wasGrounded&&Math.abs(oldY-oldGround)<.2&&floor<=g+.1))){p.y=floor;p.vy=0;p.grounded=true}
    }
    const bumpY=ground(r,p.x,p.z);
    if(!r.rule.flip&&p.y<bumpY+1.6&&p.y>bumpY-.6&&p.inv<=0)for(const b of bumps){let dx=p.x-b.x,dz=p.z-b.z,d=Math.hypot(dx,dz);if(d<b.r+radius){if(d<.001){dx=1;dz=0;d=1}let nx=dx/d,nz=dz/d;p.x=b.x+nx*(b.r+radius);p.z=b.z+nz*(b.r+radius);p.vx=nx*13;p.vz=nz*13;p.vy=Math.max(p.vy,3);p.inv=.5;if(r.rule.ragdoll)p.knock=1.1;break}}
    if(p.y<-8||p.y>15||Math.abs(p.x)>45||Math.abs(p.z)>45){lose(p,r);continue}
    if(Math.abs(p.y-(r.rule.flip?7:ground(r,p.x,p.z)))<2.6&&mode!=='race'&&mode!=='hill')for(let i=0;i<r.cores.length;i++){const c=r.cores[i];if(Math.hypot(p.x-c.x,p.z-c.z)<.75+radius*.4){p.score++;r.teamScores[p.team]++;r.cores[i]=newCore(r)}}
    if(mode==='race'){const c=RACE[p.checkpoint];if(Math.hypot(p.x-c[0],p.z-c[1])<2&&Math.abs(p.y-(r.rule.flip?7:ground(r,p.x,p.z)))<3){p.checkpoint++;p.score++;if(p.checkpoint===RACE.length){p.checkpoint=0;p.laps++;if(p.laps>=2){finish(r,p);return}}}}
    active.push(p)
  }
  for(let i=0;i<active.length;i++)for(let j=i+1;j<active.length;j++){
    const a=active[i],b=active[j];if(Math.abs(a.y-b.y)>1.2||a.inv>.5||b.inv>.5)continue;const dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz),rad=.45*(a.scale+b.scale);
    if(d>=rad||d<.0001)continue;const nx=dx/d,nz=dz/d,push=(rad-d)/2;a.x-=nx*push;a.z-=nz*push;b.x+=nx*push;b.z+=nz*push;
    const v=(a.vx-b.vx)*nx+(a.vz-b.vz)*nz;if(v>0){a.vx-=nx*v*.85;b.vx+=nx*v*.85;a.vz-=nz*v*.85;b.vz+=nz*v*.85;if(r.rule.ragdoll&&v>3){a.knock=.9;b.knock=.9}}
  }
  if(mode==='hill'){const inside=active.filter(p=>Math.hypot(p.x,p.z)<3.2&&Math.abs(p.y-(r.rule.flip?7:ground(r,p.x,p.z)))<2);if(inside.length===1)inside[0].score+=dt*2}
  const living=[...r.players.values()].filter(p=>p.lives>0&&(p.connected||p.bot));
  if((mode!=='endless'&&r.time<=0)||!living.length||(mode==='survival'&&r.roundPlayers>=2&&living.length<=1))finish(r,living.length===1&&mode==='survival'?living[0]:null)
}
function snapshot(r){return {type:'state',room:r.code,mode:r.mode,phase:r.phase,time:Math.max(0,r.time),round:r.round,clock:r.clock,size:r.size,rule:r.rule,ruleTime:r.settings.game==='sandbox'?0:Math.max(0,r.settings.game==='endless'?r.nextRule-r.clock:Math.min(r.time,r.nextRule-r.clock)),settings:r.settings,map:r.map.id,host:r.host,votes:Object.fromEntries(r.votes),broken:r.broken,crack:r.crack,tiltX:r.tiltX,tiltZ:r.tiltZ,bumps:bumpers(r),cores:r.cores,winner:r.winner,winningTeam:r.winningTeam,teamScores:r.teamScores,events:r.events,players:[...r.players.values()].map(({id,name,bot,connected,color,skin,team,lives,score,checkpoint,laps,active,x,y,z,face,inv,dash,respawn,vx,vz,scale,knock,grounded,emote,emoteUntil,profileAward})=>({id,name,bot,connected,color,skin,team,lives,score:Math.floor(score),checkpoint,laps,active:active&&connected,x,y,z,face,inv,dash,respawn,vx,vz,scale,knock,grounded,emote:emoteUntil>Date.now()?emote:'',profileAward}))}}
function assignHost(r){if(!r.players.get(r.host)?.connected)r.host=[...r.players.values()].find(p=>!p.bot&&p.connected)?.id||null}
function removePlayer(r,id){const p=r.players.get(id);if(p?.token)sessions.delete(p.token);r.players.delete(id);r.votes.delete(id);assignHost(r);if(![...r.players.values()].some(p=>!p.bot)){rooms.delete(r.code)}}
function exitRoom(c,explicit=true){
  if(!c.room)return;const r=c.room,p=r.players.get(c.id);c.room=null;
  if(!p)return;if(explicit){removePlayer(r,c.id);return}
  p.connected=false;p.input={x:0,z:0,jump:false,dash:false};p.expires=Date.now()+45000;assignHost(r)
}
function cleanup(){for(const r of rooms.values())for(const p of [...r.players.values()])if(!p.bot&&!p.connected&&p.expires<Date.now())removePlayer(r,p.id)}
function resume(c,token){
  const rec=sessions.get(token);if(!rec||!rooms.has(rec.r.code))return false;
  const p=rec.r.players.get(rec.id);if(!p||(!p.connected&&p.expires<Date.now()))return false;
  if(p.connected){const old=[...peers].find(q=>q!==c&&q.room===rec.r&&q.id===rec.id);if(!old)return false;old.room=null;close(old)}
  exitRoom(c);c.id=p.id;c.room=rec.r;p.connected=true;p.expires=0;assignHost(rec.r);
  send(c,{type:'joined',id:c.id,token:p.token,resumed:true,...roomInfo(rec.r)});send(c,snapshot(rec.r));return true
}
function handle(c,msg){
  if(!msg||typeof msg!=='object')return;
  if(msg.type==='ping'){send(c,{type:'pong',t:msg.t});return}
  if(msg.type==='resume'){if(typeof msg.token!=='string'||!resume(c,msg.token))send(c,{type:'resumeFailed'});return}
  if(msg.type==='leave'){exitRoom(c);send(c,{type:'left'});return}
  if(msg.type==='join'){
    const name=safeName(msg.name);if(!name){send(c,{type:'error',message:'Bitte Spielernamen eingeben.'});return}
    const mode=msg.mode;let r;
    if(mode==='code'){r=rooms.get(String(msg.code||'').trim().toUpperCase());if(!r||r.mode==='practice'){send(c,{type:'error',message:'Raum nicht gefunden.'});return}}
    else if(mode==='public'){const requested=MODES.some(m=>m.id===msg.settings?.game)?msg.settings.game:'classic';r=[...rooms.values()].find(r=>r.mode==='public'&&r.settings.game===requested&&r.players.size<MAX_PLAYERS&&r.phase!=='playing')||[...rooms.values()].find(r=>r.mode==='public'&&r.settings.game===requested&&r.players.size<MAX_PLAYERS);if(!r){if(rooms.size>=100){send(c,{type:'error',message:'Server ausgelastet.'});return}r=createRoom('public',{game:msg.settings?.game})}}
    else if(mode==='private'||mode==='practice'){if(rooms.size>=100){send(c,{type:'error',message:'Server ausgelastet.'});return}r=createRoom(mode,msg.settings)}
    else return;
    if(r.players.size>=MAX_PLAYERS&&!r.players.has(c.id)){send(c,{type:'error',message:'Dieser Raum ist voll.'});return}
    if(c.room!==r){exitRoom(c);c.room=r;const p=addPlayer(r,c.id,name,false,msg.skin);p.token=crypto.randomBytes(24).toString('hex');sessions.set(p.token,{r,id:p.id});if(mode==='practice')addBots(r,5)}
    const p=r.players.get(c.id);send(c,{type:'joined',id:c.id,token:p.token,...roomInfo(r)});send(c,snapshot(r));return
  }
  const r=c.room,p=r?.players.get(c.id);if(!p)return;
  if(msg.type==='input'){const x=Number(msg.x),z=Number(msg.z);if(!Number.isFinite(x)||!Number.isFinite(z))return;p.input={x:clamp(x,-1,1),z:clamp(z,-1,1),jump:msg.jump===true,dash:msg.dash===true};p.lastInput=Date.now()}
  if(msg.type==='vote'&&r.phase!=='playing'&&MAPS.some(m=>m.id===msg.map))r.votes.set(p.id,msg.map);
  if(msg.type==='start'&&p.id===r.host&&r.phase==='waiting'){r.phase='countdown';r.time=5}
  if(msg.type==='config'&&p.id===r.host&&(r.mode!=='public'||r.phase==='waiting'||r.settings.game==='sandbox')){
    if(r.phase==='waiting'||r.phase==='results')configure(r,msg.settings);
    else if(r.phase==='playing'&&r.settings.game==='sandbox'&&Array.isArray(msg.settings?.custom)){configure(r,{custom:msg.settings.custom});switchRule(r,combineRules(r.settings.custom))}
  }
  if(msg.type==='emote'&&EMOTES.includes(msg.emote)&&Date.now()-p.emoteAt>1800){p.emote=msg.emote;p.emoteAt=Date.now();p.emoteUntil=Date.now()+3200}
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
const assets={'/':['index.html','text/html; charset=utf-8'],'/index.html':['index.html','text/html; charset=utf-8'],'/style.css':['style.css','text/css; charset=utf-8'],'/game.js':['game.js','application/javascript; charset=utf-8'],'/engine.js':['engine.js','application/javascript; charset=utf-8'],'/shared.js':['shared.js','application/javascript; charset=utf-8']};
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
  const c={id:crypto.randomUUID(),socket,buffer:Buffer.alloc(0),lastSeen:Date.now(),rateStart:Date.now(),rate:0,room:null,closed:false};peers.add(c);
  socket.on('data',data=>receive(c,data));socket.on('error',()=>close(c));socket.on('close',()=>close(c));if(head.length)receive(c,head);
  send(c,{type:'hello',id:c.id});
});
let tick=0;
let timer,heartbeat;
function start(port=PORT){if(timer)return server;timer=setInterval(()=>{tick++;for(const r of rooms.values())simulate(r,STEP);if(tick%2===0)for(const r of rooms.values()){const data=snapshot(r);for(const c of peers)if(c.room===r)send(c,data)}},1000/30);
heartbeat=setInterval(()=>{cleanup();for(const c of peers){if(Date.now()-c.lastSeen>45000)close(c);else c.socket.write(frame(9,Buffer.alloc(0)))}},15000);
server.listen(port,'0.0.0.0');return server;}
function stop(){clearInterval(timer);clearInterval(heartbeat);timer=null;for(const c of [...peers])close(c);rooms.clear();sessions.clear();server.close();}
if(require.main===module){start();server.on('listening',()=>console.log('Random Physics running on port '+server.address().port));}
module.exports={start,stop,server,simulate,createRoom,addPlayer,begin,RULES,rooms,combineRules,finish,snapshot,configure};
