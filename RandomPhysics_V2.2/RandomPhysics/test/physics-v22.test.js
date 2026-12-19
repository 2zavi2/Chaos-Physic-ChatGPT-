'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const G=require('../server'),RP=require('../public/shared');
const {combineRules,simulate,begin,createRoom,addPlayer,switchRule,bumpers,rooms}=G;
const dt=1/30;
function flat(rule='normal'){
 const r=createRoom('private',{map:'factory',game:'sandbox',custom:[rule]});const p=addPlayer(r,'a','A');begin(r);
 r.map={...r.map,id:'isolated',blocks:[],belts:[],bumps:0};r.rule=rule==='chaos'?combineRules(['moon','reverse','mini']):combineRules([rule]);
 function at(q,x=0,z=0,y=0){Object.assign(q,{x,z,y,vx:0,vy:0,vz:0,grounded:y===0,inv:999,dash:0,knock:0,scale:r.rule.scale,jumpHeld:false,dashHeld:false,airJumps:0,lastPulse:-1,lastElectric:-1,input:{x:0,z:0,jump:false,dash:false},lastInput:Date.now()});return q}
 at(p);return {r,p,at,advance(n=1,input={}){for(let i=0;i<n;i++){p.input={x:0,z:0,jump:false,dash:false,...(typeof input==='function'?input(i):input)};p.lastInput=Date.now();for(const q of r.players.values())q.lastInput=Date.now();simulate(r,dt)}},done(){rooms.delete(r.code)}}
}
function outcome(rule,n,input,setup,metric){const f=flat(rule);try{setup?.(f);f.advance(n,input);return metric(f)}finally{f.done()}}
const dx=f=>f.p.x,y=f=>f.p.y,vx=f=>f.p.vx,dist=f=>Math.hypot(f.p.x,f.p.z);
test('all 39 rules have a measurable effect: isolated movement and actual multiplayer force fixtures',()=>{
 const seen=new Set(),check=(id,fn)=>{try{fn();seen.add(id)}catch(e){throw Error(id+': '+e.message,{cause:e})}};
 const move=(id,n=20)=>outcome(id,n,{x:1},null,dx),jump=(id,n=12)=>outcome(id,n,i=>({jump:i===0}),null,y);
 const normal=move('normal');check('normal',()=>assert.ok(normal>3));
 check('moon',()=>assert.ok(jump('moon',15)>jump('normal',15)));
 check('ice',()=>assert.ok(outcome('ice',30,i=>({x:i<12?1:0}),null,vx)>outcome('normal',30,i=>({x:i<12?1:0}),null,vx)+1));
 check('reverse',()=>assert.ok(move('reverse')<-3));
 check('speed',()=>assert.ok(move('speed')>normal*1.4));
 check('heavy',()=>assert.ok(jump('heavy')<jump('normal')*.55));
 check('bounce',()=>assert.ok(outcome('bounce',8,{},null,y)>1));
 check('wind',()=>assert.ok(outcome('wind',30,{},null,dist)>.7));
 check('shrink',()=>assert.ok(outcome('shrink',120,{},null,f=>f.r.size)<15));
 const pair=(id,n=30)=>outcome(id,n,{},f=>{f.at(f.p,-4,0);f.at(addPlayer(f.r,'b','B'),4,0)},f=>Math.abs(f.r.players.get('b').x-f.p.x));
 check('magnet',()=>assert.ok(pair('magnet')<4.8));
 check('repulse',()=>assert.ok(pair('repulse')>12));
 check('mini',()=>assert.ok(outcome('mini',1,{},null,f=>f.p.scale)<.7));
 check('giant',()=>assert.ok(outcome('giant',1,{},null,f=>f.p.scale)>1.5));
 check('tilt',()=>assert.ok(outcome('tilt',45,{},null,f=>Math.abs(f.r.tiltX)+Math.abs(f.r.tiltZ))>.12));
 check('quake',()=>assert.ok(outcome('quake',8,{},null,dist)>.05));
 check('sandstorm',()=>{assert.ok(move('sandstorm')<normal);assert.ok(outcome('sandstorm',30,{},null,dist)>.7)});
 check('ragdoll',()=>assert.ok(outcome('ragdoll',1,{x:1},f=>{const q=f.at(addPlayer(f.r,'b','B'),.6,0);f.p.vx=9;q.vx=-8;f.p.inv=q.inv=0},f=>f.p.knock)>0));
 check('blackhole',()=>assert.ok(outcome('blackhole',30,{},f=>f.at(f.p,5,0),dx)<4.5));
 check('chaos',()=>{const f=flat('chaos');try{assert.equal(f.r.rule.parts.length,3);f.advance(15,{x:1});assert.ok(f.p.x<0&&f.p.scale<1&&f.r.rule.g<24)}finally{f.done()}});
 check('slow',()=>assert.ok(move('slow')<normal*.8));
 check('superjump',()=>assert.ok(jump('superjump')>jump('normal')*1.7));
 check('flip',()=>assert.ok(outcome('flip',60,{},f=>{f.p.grounded=false},y)>6.9));
 check('mud',()=>assert.ok(move('mud')<normal*.6));
 check('water',()=>assert.ok(move('water')<normal*.8&&jump('water',15)>0));
 check('conveyor',()=>assert.ok(outcome('conveyor',30,{},null,dx)>1));
 check('pulse',()=>assert.ok(outcome('pulse',1,{},f=>{f.at(f.p,4,0);f.p.inv=0;f.r.clock=1.3+4/8.4},vx)>3));
 check('spring',()=>assert.ok(outcome('spring',1,{},f=>f.at(f.p,4,0),f=>f.p.vy)>9));
 check('electric',()=>assert.ok(outcome('electric',1,{},f=>{f.at(f.p,-4,-3);f.p.inv=0;f.r.clock=1.9},f=>f.p.vy)>3));
 check('bumperrush',()=>{const r=createRoom('private',{map:'space'});try{const n=bumpers(r).length;r.rule=combineRules(['bumperrush']);assert.ok(bumpers(r).length>n)}finally{rooms.delete(r.code)}});
 check('dashrush',()=>assert.ok(outcome('dashrush',1,{dash:true,x:1},null,f=>f.p.dash)<1));
 check('nojump',()=>assert.equal(jump('nojump'),0));
 check('cyclone',()=>assert.ok(outcome('cyclone',20,{},f=>f.at(f.p,4,0),f=>f.p.z)>1.5));
 check('outward',()=>assert.ok(outcome('outward',20,{},f=>f.at(f.p,4,0),dx)>5.5));
 check('airburst',()=>assert.ok(outcome('airburst',15,{},f=>f.at(f.p,4,0),y)>1));
 check('stomp',()=>assert.ok(outcome('stomp',5,{},f=>{f.at(f.p,0,0,5);f.r.clock=1.2},f=>f.p.vy)<-10));
 check('boost',()=>assert.ok(outcome('boost',1,{},f=>f.at(f.p,4,0),f=>Math.hypot(f.p.vx,f.p.vz))>15));
 check('drift',()=>assert.ok(outcome('drift',20,{x:1},f=>{f.r.clock=4.2},f=>f.p.z)>3));
 check('momentum',()=>assert.ok(outcome('momentum',30,{x:1},null,vx)>normal*2));
 check('doublejump',()=>assert.ok(outcome('doublejump',20,i=>({jump:i===0||i===12}),null,y)>jump('normal',20)+1));
 assert.equal(seen.size,RP.RULES.length);assert.deepEqual([...RP.RULES.map(r=>r.id)].sort(),[...seen].sort());
});
test('magnet moves two real player entities toward one another symmetrically, even with no input',()=>{
 const f=flat('magnet');try{const q=f.at(addPlayer(f.r,'b','B'),6,0);f.at(f.p,-6,0);
 const start=Math.abs(q.x-f.p.x);f.advance(30);assert.ok(Math.abs(q.x-f.p.x)<start-3);assert.ok(Math.abs(q.x+f.p.x)<.001);assert.ok(f.p.x>-6&&q.x<6);f.advance(90);assert.ok(Math.abs(q.x-f.p.x)>=RP.playerRadius(q.scale)+RP.playerRadius(f.p.scale)-.01);
 }finally{f.done()}
});
test('solid block: walking, maximum-speed dash, giant and mini body, corner and top landing on all maps',()=>{
 for(const map of RP.MAPS)for(const scale of [.62,1,1.65]){
  const r=createRoom('private',{map:map.id,game:'sandbox'});const p=addPlayer(r,'p','P');begin(r);const b=map.blocks[0];r.rule=combineRules(['normal']);r.special={};
  try{
   Object.assign(p,{x:b.x-b.w/2-RP.playerRadius(scale)-.3,z:b.z,y:0,scale,vx:25,vz:0,vy:0,grounded:true,inv:99});
   for(let i=0;i<8;i++){p.vx=25;G.integratePlayer(r,p,dt,[b],[]);assert.ok(p.x<=b.x-b.w/2-RP.playerRadius(scale)+.01,map.id+' '+scale)}
   Object.assign(p,{x:b.x,z:b.z,y:b.h+.7,vx:0,vy:-15,vz:0,grounded:false});for(let i=0;i<12;i++)G.integratePlayer(r,p,dt,[b],[]);
   assert.ok(p.grounded&&Math.abs(p.y-b.h)<.001,map.id+' landing');
   Object.assign(p,{x:b.x-b.w/2-.2,z:b.z-b.d/2-.2,y:0,vx:8,vz:8,vy:0});G.resolveBlock(p,r,b);assert.ok(!RP.overlapsBlock(p.x,p.z,RP.playerRadius(scale),b));
  }finally{rooms.delete(r.code)}
 }
});
test('moving obstacles never become non-solid during immunity; bumper paths do not overlap one another or blocks',()=>{
 for(const map of RP.MAPS){const r=createRoom('private',{map:map.id});const p=addPlayer(r,'p','P');begin(r);r.rule=combineRules(['bumperrush']);try{
  for(let i=0;i<120;i++){r.bumpAngle=i*.1;r.clock=i*.1;const list=bumpers(r);for(let j=0;j<list.length;j++){const b=list[j];assert.ok(!map.blocks.some(o=>RP.overlapsBlock(b.x,b.z,b.r,o)));for(const q of list.slice(j+1))assert.ok(Math.hypot(b.x-q.x,b.z-q.z)>=b.r+q.r);}}
  const b=bumpers(r)[0];assert.ok(b);Object.assign(p,{x:b.x,z:b.z,y:0,scale:1,vx:0,vz:0,inv:99});G.resolveBumper(p,r,b);assert.ok(Math.hypot(p.x-b.x,p.z-b.z)>=b.r+RP.playerRadius(1));assert.equal(p.inv,99);
 }finally{rooms.delete(r.code)}}
});
test('short timings: 15s rules, 60s round, 3s results, 2s automatic map rotation, 1s respawn',()=>{
 const r=createRoom('private');const p=addPlayer(r,'p','P');try{begin(r);assert.equal(r.settings.interval,15);assert.equal(r.nextRule,15);assert.equal(r.time,60);const before=r.map.id;r.clock=14.99;simulate(r,dt);assert.notEqual(r.rule.id,'normal');assert.ok(r.nextRule-r.clock<=15.001);
 p.y=-9;simulate(r,dt);assert.equal(p.respawn,1);G.finish(r);assert.equal(r.time,3);for(let i=0;i<95;i++)simulate(r,dt);assert.equal(r.phase,'countdown');for(let i=0;i<62;i++)simulate(r,dt);assert.equal(r.phase,'playing');assert.notEqual(r.map.id,before);
 }finally{rooms.delete(r.code)}
});
test('camera: occluder ray is orientation-aware and all four maps remain visible at edges, centers and raised platforms',()=>{
 const gl=new Proxy({}, {get(_,k){if(k==='getShaderParameter'||k==='getProgramParameter')return ()=>true;if(k==='getExtension')return ()=>null;if(k==='getAttribLocation')return ()=>0;return ()=>({})}});
 const sb={window:{},RP,matchMedia:()=>({matches:false}),devicePixelRatio:1,Float32Array,Math,Map,Set,Error,parseInt};
 vm.createContext(sb);vm.runInContext(fs.readFileSync(require.resolve('../public/engine.js'),'utf8'),sb);const R=sb.window.PhysicsRenderer,renderer=new R({getContext:()=>gl,clientWidth:960,clientHeight:640,width:960,height:640});
 assert.ok(R.sightHit([0,5,10],[0,1,0],[0,3,5],[2,4,2]));assert.ok(!R.sightHit([0,5,10],[0,1,0],[9,3,5],[2,4,2]));
 renderer.eye=[0,5,10];renderer.sight=[[0,1,0]];renderer.occlusionMode=true;renderer.obj('box',0,3,5,2,4,2,'#ddeeff');assert.equal(renderer.ghostBatches.get('box').length,13);assert.ok(renderer.ghostBatches.get('box')[9]<0);
 for(const map of RP.MAPS){const r=createRoom('private',{map:map.id});const p=addPlayer(r,'p','P');begin(r);try{
  const positions=[[0,0,0],...map.tiles.map(t=>[t.x,0,t.z]),...map.blocks.map(b=>[b.x,b.h,b.z])];for(const [x,y,z] of positions){Object.assign(p,{x,y,z,active:true,scale:1});const state=G.snapshot(r);renderer.cameraReady=false;const labels=renderer.render(state,state.players[0],1,.016);assert.ok(renderer.eye[1]>y+10);assert.ok(labels.some(l=>l.id===p.id));assert.ok(renderer.vp.every(Number.isFinite));}
 }finally{rooms.delete(r.code)}}
});
test('platform visuals have no overlapping coplanar rectangles and preserve the collision floor union',()=>{
 for(const map of RP.MAPS)for(const size of [11.2,18]){
  const tiles=RP.surfaceTiles(map,size,[]);for(let i=0;i<tiles.length;i++)for(let j=i+1;j<tiles.length;j++){const a=tiles[i],b=tiles[j];assert.ok(Math.abs(a.x-b.x)>=(a.w+b.w)/2-1e-6||Math.abs(a.z-b.z)>=(a.d+b.d)/2-1e-6,map.id)}
  for(let x=-size+.13;x<size;x+=.83)for(let z=-size+.19;z<size;z+=.91){const actual=tiles.some(t=>Math.abs(x-t.x)<=t.w/2+1e-8&&Math.abs(z-t.z)<=t.d/2+1e-8);assert.equal(actual,RP.floorAt(map,x,z,size),map.id)}
 }
});
