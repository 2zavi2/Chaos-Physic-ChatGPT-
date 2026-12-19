'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const fs=require('node:fs');
const vm=require('node:vm');
const game=require('../server'),RP=require('../public/shared');
const {start,stop,createRoom,addPlayer,begin,RULES,rooms,simulate,combineRules,finish,snapshot}=game;
function client(url){
  const ws=new WebSocket(url),messages=[],waiters=new Set();
  ws.addEventListener('message',e=>{const m=JSON.parse(e.data);messages.push(m);for(const w of [...waiters]){if(w.p(m)){clearTimeout(w.timer);waiters.delete(w);w.resolve(m)}}});
  const wait=(predicate,ms=8000)=>{const prev=messages.find(predicate);if(prev)return Promise.resolve(prev);return new Promise((resolve,reject)=>{const w={p:predicate,resolve,timer:setTimeout(()=>{waiters.delete(w);reject(Error('Timed out waiting for message'))},ms)};waiters.add(w)})};
  return {ws,messages,wait,send:m=>ws.send(JSON.stringify(m))};
}
test('real HTTP and WebSocket: private lobby, config, votes, movement, resume, late player and cleanup',async()=>{
 const server=start(0);await once(server,'listening');const port=server.address().port,url='ws://127.0.0.1:'+port+'/ws';let a,b,c,re;
 try{
  for(const file of ['/','/shared.js','/engine.js','/game.js','/style.css','/health','/assets/map-space.png','/assets/skin-runner.png'])assert.equal((await fetch('http://127.0.0.1:'+port+file)).status,200,file);
  a=client(url);b=client(url);await Promise.all([a.wait(m=>m.type==='hello'),b.wait(m=>m.type==='hello')]);
  a.send({type:'join',mode:'private',name:'Nico',skin:'astronaut'});const j=await a.wait(m=>m.type==='joined');assert.match(j.code,/^[A-F0-9]{6}$/);assert.equal((await a.wait(m=>m.type==='state')).phase,'waiting');
  b.send({type:'join',mode:'code',name:'Friend',code:'XXXXXX'});assert.equal((await b.wait(m=>m.type==='error')).message,'Raum nicht gefunden.');
  b.send({type:'join',mode:'code',name:'Friend',code:j.code});let jb=await b.wait(m=>m.type==='joined');assert.equal(jb.code,j.code);
  await a.wait(m=>m.type==='state'&&m.players.length===2);
  a.send({type:'config',settings:{game:'classic',duration:60,interval:10,map:'vote'}});b.send({type:'vote',map:'factory'});
  await a.wait(m=>m.type==='state'&&m.settings.duration===60&&m.votes[jb.id]==='factory');
  b.send({type:'config',settings:{duration:300}});a.send({type:'start'});
  const running=await a.wait(m=>m.type==='state'&&m.phase==='playing',8000);assert.equal(running.map,'factory');assert.equal(running.settings.duration,60);const me=running.players.find(p=>p.id===j.id);assert.equal(me.skin,'astronaut');assert.equal(me.lives,3);
  const inputs=setInterval(()=>a.send({type:'input',x:1,z:0,jump:false,dash:false}),35);
  try{const moved=await a.wait(m=>m.type==='state'&&m.phase==='playing'&&m.players.some(p=>p.id===j.id&&p.x>me.x+.8));assert.ok(moved.players.some(p=>p.id===jb.id));}finally{clearInterval(inputs)}
  a.send({type:'input',x:0,z:0,jump:true,dash:false});await a.wait(m=>m.type==='state'&&m.players.some(p=>p.id===j.id&&p.y>.3),4000);
  b.ws.close();await a.wait(m=>m.type==='state'&&m.players.some(p=>p.id===jb.id&&!p.connected));
  re=client(url);await re.wait(m=>m.type==='hello');re.send({type:'resume',token:jb.token});const rr=await re.wait(m=>m.type==='joined');assert.equal(rr.id,jb.id);assert.equal(rr.resumed,true);
  re.send({type:'emote',emote:'👋'});await a.wait(m=>m.type==='state'&&m.players.some(p=>p.id===jb.id&&p.emote==='👋'));
  rooms.get(j.code).clock=16;c=client(url);await c.wait(m=>m.type==='hello');c.send({type:'join',mode:'code',name:'Late',code:j.code});const jc=await c.wait(m=>m.type==='joined');const late=await c.wait(m=>m.type==='state'&&m.players.some(p=>p.id===jc.id));assert.equal(late.players.find(p=>p.id===jc.id).active,false);
  const r=rooms.get(j.code);r.time=.01;const result=await a.wait(m=>m.type==='state'&&m.phase==='results');assert.ok(result.players.find(p=>p.id===j.id).profileAward.id);
  for(const x of [c,re,a]){x.send({type:'leave'});await x.wait(m=>m.type==='left')}assert.equal(rooms.size,0);
  a.send({type:'join',mode:'practice',name:'Practice',settings:{game:'sandbox',custom:['moon','ice','reverse'],map:'space'}});const p=await a.wait(m=>m.type==='joined'&&m.mode==='practice');assert.equal(p.bots,5);
  assert.equal((await a.wait(m=>m.type==='state'&&m.mode==='practice')).players.length,6);
  const practice=await a.wait(m=>m.type==='state'&&m.mode==='practice'&&m.phase==='playing',5000);assert.deepEqual(practice.rule.parts,['moon','ice','reverse']);a.send({type:'config',settings:{custom:['flip','mini']}});await a.wait(m=>m.type==='state'&&m.mode==='practice'&&m.rule.parts.includes('flip'));
 }finally{for(const x of [a,b,c,re])x?.ws.close();stop()}
});
test('all rules across all maps remain finite; special rules really change behavior',()=>{
 for(const map of RP.MAPS)for(const rule of RULES){const r=createRoom('practice',{map:map.id,game:'sandbox',custom:[rule.id]});const p=addPlayer(r,'test','Test');begin(r);r.rule=rule.id==='chaos'?combineRules(['moon','ice','reverse']):combineRules([rule.id]);
  for(let i=0;i<120;i++){p.input={x:.4,z:.1,jump:i%20===0,dash:i%40===2};p.lastInput=Date.now();simulate(r,1/30)}
  assert.ok(Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.z)&&Number.isFinite(p.scale),map.id+' '+rule.id);rooms.delete(r.code)
 }
 const endless=createRoom('practice',{map:'factory',game:'endless'});addPlayer(endless,'endless','Endless');begin(endless);simulate(endless,1/30);assert.equal(endless.phase,'playing');rooms.delete(endless.code);
 const r=createRoom('practice',{map:'factory',game:'sandbox',custom:['flip']});const p=addPlayer(r,'test','Test');begin(r);p.x=p.z=0;for(let i=0;i<150;i++){p.input={x:0,z:0,jump:false,dash:false};simulate(r,1/30)}assert.equal(p.y,7);assert.equal(p.grounded,true);rooms.delete(r.code)
});
test('special map geometry: gaps, breaking island, shrink zone and rule switching',()=>{
 const v=RP.getMap('volcano');assert.equal(RP.floorAt(v,-6,-6),false);assert.equal(RP.floorAt(v,-6,0),true);assert.equal(RP.floorAt(v,0,0),true);
 const r=createRoom('private',{map:'volcano'});const p=addPlayer(r,'test','Test');begin(r);r.bag=[RULES.find(x=>x.id==='shrink')];r.clock=19.99;r.nextRule=20;simulate(r,1/30);assert.equal(r.rule.id,'shrink');
 const before=r.size;for(let i=0;i<100;i++)simulate(r,1/30);assert.ok(r.size<before);assert.ok(r.broken.length||r.crack>=0);rooms.delete(r.code)
});
test('falls and respawn, scoring modes, results and rewards',()=>{
 for(const mode of RP.MODES){const r=createRoom('practice',{game:mode.id,map:'factory'});const p=addPlayer(r,'test','Test'),b=addPlayer(r,'other','Other',true);begin(r);p.y=-9;simulate(r,1/30);assert.equal(p.lives,2,mode.id);for(let i=0;i<50;i++)simulate(r,1/30);assert.ok(p.active||r.phase==='results',mode.id);
  if(r.phase==='playing'){p.score=12;finish(r,p)}assert.equal(r.phase,'results');assert.equal(r.winner[0].name,mode.id==='team'?r.winner[0].name:'Test');assert.ok(p.profileAward&&p.profileAward.xp>=25);rooms.delete(r.code)
 }
});
test('renderer executes all four environments and six skins through WebGL API mock',()=>{
 let draws=0;const gl=new Proxy({}, {get(_,k){if(k==='getShaderParameter'||k==='getProgramParameter')return ()=>true;if(k==='drawArrays')return ()=>draws++;if(k==='getExtension')return ()=>null;if(k==='getAttribLocation')return ()=>0;return ()=>({})}});
 const sandbox={window:{},RP,matchMedia:()=>({matches:false}),devicePixelRatio:1,Float32Array,Math,Map,Set,Error,parseInt};
 vm.createContext(sandbox);vm.runInContext(fs.readFileSync(require.resolve('../public/engine.js'),'utf8'),sandbox);
 const R=sandbox.window.PhysicsRenderer,canvas={getContext:()=>gl,clientWidth:800,clientHeight:600,width:800,height:600};
 const renderer=new R(canvas);
 for(const map of RP.MAPS){const scene={map:map.id,size:18,rule:combineRules(['tilt']),tiltX:.02,tiltZ:.03,bumps:[{x:2,z:3,r:1}],cores:[{x:3,z:2,id:1}],players:RP.SKINS.map((s,i)=>({id:'p'+i,skin:s.id,color:s.color,active:true,face:0,x:i-3,y:0,z:0,scale:1,knock:0})),settings:{game:'classic'},broken:[],round:1};renderer.render(scene,scene.players[0],1,.016);assert.ok(draws>100);assert.ok(renderer.vp.every(Number.isFinite));}
});
test('client UI logic initializes and receives lobby, live state and result messages with DOM mock',()=>{
 const html=fs.readFileSync(require.resolve('../public/index.html'),'utf8'),ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length);
 class Element{
  constructor(tag='div'){this.tagName=tag;this.children=[];this.dataset={};this.style={setProperty(){}};this.classList={toggle(){},add(){},remove(){}};this.events={};this.value='';this.checked=false;this.hidden=false;this.textContent='';this.disabled=false}
  append(...x){this.children.push(...x)}replaceChildren(...x){this.children=x}addEventListener(n,f){this.events[n]=f}
  click(){this.events.click?.({})}focus(){}remove(){}setPointerCapture(){}querySelector(){return this.children[0]||new Element('span')}querySelectorAll(sel){const result=[];for(const child of this.children){if(child.tagName==='input'&&child.checked)result.push(child);result.push(...child.querySelectorAll(sel))}return result}
  get firstChild(){return this.children[0]}get lastChild(){return this.children.at(-1)}
 }
 const elements=Object.fromEntries(ids.map(id=>[id,new Element()]));elements.serverStatus.append(new Element('span'));
 const modes=['public','private','practice'].map(mode=>{const b=new Element('button');b.dataset.mode=mode;return b});const tabs=['play','skins','stats'].map(tab=>{const b=new Element('button');b.dataset.tab=tab;return b});
 const document={getElementById:id=>elements[id]||null,createElement:t=>new Element(t),querySelectorAll:q=>q==='[data-mode]'?modes:q==='[data-tab]'?tabs:[],addEventListener(){}};
 class WS{static OPEN=1;constructor(){this.readyState=0;this.sent=[];WS.last=this}send(m){this.sent.push(JSON.parse(m))}}
 const cache=new Map(),storage={getItem:k=>cache.get(k)||null,setItem:(k,v)=>cache.set(k,v),removeItem:k=>cache.delete(k)};
 class Renderer{constructor(){this.qualityFactor=1;this.spectator={};}render(){return []}}
 const sb={window:{RP,addEventListener(){}},document,RP,PhysicsRenderer:Renderer,matchMedia:()=>({matches:false}),localStorage:storage,sessionStorage:storage,WebSocket:WS,URL,URLSearchParams,location:{search:'',protocol:'http:',host:'localhost:3000',href:'http://localhost:3000/'},navigator:{},performance:{now:()=>1},setInterval:()=>0,setTimeout:()=>0,clearTimeout(){},requestAnimationFrame(){},console};vm.createContext(sb);vm.runInContext(fs.readFileSync(require.resolve('../public/game.js'),'utf8'),sb);
 const ws=WS.last;ws.readyState=1;ws.onopen();elements.name.value='Test';elements.gameMode.value='classic';modes[1].click();assert.equal(ws.sent.at(-1).type,'join');
 const r=createRoom('private');const p=addPlayer(r,'client','Test');ws.onmessage({data:JSON.stringify({type:'joined',id:p.id,code:r.code,mode:'private',token:'test-token'})});ws.onmessage({data:JSON.stringify(snapshot(r))});assert.equal(elements.lobby.hidden,false);assert.equal(elements.startRound.hidden,false);elements.startRound.click();assert.equal(ws.sent.at(-1).type,'start');
 begin(r);ws.onmessage({data:JSON.stringify(snapshot(r))});assert.equal(elements.lobby.hidden,true);assert.equal(elements.hud.hidden,false);p.score=12;finish(r,p);ws.onmessage({data:JSON.stringify(snapshot(r))});assert.ok(JSON.parse(cache.get('rp2-profile')).matches===1);rooms.delete(r.code);
});
