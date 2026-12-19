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
  for(const file of ['/','/shared.js','/controller.js','/engine.js','/game.js','/style.css','/health','/assets/map-space.png','/assets/skin-runner.png'])assert.equal((await fetch('http://127.0.0.1:'+port+file)).status,200,file);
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
  const player=rooms.get(j.code).players.get(jb.id);
  for(const emote of RP.QUICK_EMOTES.map(e=>e.icon)){player.emoteAt=0;re.send({type:'emote',emote});await Promise.all([a.wait(m=>m.type==='state'&&m.players.some(p=>p.id===jb.id&&p.emote===emote)),re.wait(m=>m.type==='state'&&m.players.some(p=>p.id===jb.id&&p.emote===emote))])}
  const last=player.emote;re.send({type:'emote',emote:'😠'});re.send({type:'ping',t:41001});await re.wait(m=>m.type==='pong'&&m.t===41001);assert.equal(player.emote,last,'cooldown');
  player.emoteAt=0;re.send({type:'emote',emote:'ungueltig'});re.send({type:'ping',t:41002});await re.wait(m=>m.type==='pong'&&m.t===41002);assert.equal(player.emote,last,'whitelist');
  player.emoteUntil=Date.now()-1;assert.equal(snapshot(rooms.get(j.code)).players.find(p=>p.id===jb.id).emote,'');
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
 for(const mode of RP.MODES){const r=createRoom('practice',{game:mode.id,map:'factory'});const p=addPlayer(r,'test','Test'),b=addPlayer(r,'other','Other',true);begin(r);p.y=-9;simulate(r,1/30);assert.equal(p.lives,2,mode.id);for(let i=0;i<66;i++)simulate(r,1/30);assert.ok(p.active||r.phase==='results',mode.id);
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
test('sabotage animations render all stages through the WebGL API for every skin and gravity orientation',()=>{
 const gl=new Proxy({}, {get(_,k){if(k==='getShaderParameter'||k==='getProgramParameter')return ()=>true;if(k==='getExtension')return ()=>null;if(k==='getAttribLocation')return ()=>0;return ()=>({})}});
 const sb={window:{},RP,matchMedia:()=>({matches:false}),devicePixelRatio:1,Float32Array,Math,Map,Set,Error,parseInt};
 vm.createContext(sb);vm.runInContext(fs.readFileSync(require.resolve('../public/engine.js'),'utf8'),sb);
 const renderer=new sb.window.PhysicsRenderer({getContext:()=>gl,clientWidth:960,clientHeight:640,width:960,height:640});
 for(const flip of [false,true])for(const [kind,role] of [['push','actor'],['push','victim'],['throw','lift'],['throw','held'],['throw','release'],['throw','flight']]){
  const players=RP.SKINS.map((s,i)=>({id:'s'+i,active:true,skin:s.id,color:s.color,x:i-3,z:0,y:flip?7:0,face:1,scale:1,knock:role==='victim'?.6:0,launching:role==='flight',sabAnim:{kind,role,age:.2,duration:.85}}));
  const scene={map:'factory',size:18,rule:combineRules([flip?'flip':'normal']),players,settings:{game:'classic'},tiltX:0,tiltZ:0,bumps:[],cores:[],broken:[],round:1};renderer.render(scene,players[0],1,.016);assert.ok(renderer.vp.every(Number.isFinite));
 }
});
test('client UI logic initializes and receives lobby, live state and result messages with DOM mock',()=>{
 const html=fs.readFileSync(require.resolve('../public/index.html'),'utf8'),ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length);
 class Element{
  constructor(tag='div'){this.tagName=tag;this.children=[];this.dataset={};this.style={setProperty(){}};this.classList={toggle(){},add(){},remove(){}};this.events={};this.value='';this.checked=false;this.hidden=false;this.textContent='';this.disabled=false;this.clientWidth=800;this.attributes={}}
  append(...x){this.children.push(...x)}replaceChildren(...x){this.children=x}addEventListener(n,f){this.events[n]=f}
  click(){this.events.click?.({})}focus(){}remove(){}setPointerCapture(){}setAttribute(k,v){this.attributes[k]=v}getBoundingClientRect(){return {width:120,height:120,left:0,top:0}}querySelector(){return this.children[0]||new Element('span')}querySelectorAll(sel){const result=[];for(const child of this.children){if(child.tagName==='input'&&child.checked)result.push(child);result.push(...child.querySelectorAll(sel))}return result}
  get firstChild(){return this.children[0]}get lastChild(){return this.children.at(-1)}
 }
 const elements=Object.fromEntries(ids.map(id=>[id,new Element()]));elements.serverStatus.append(new Element('span'));for(const id of ['settings','lobby','hud','emoteList','controllerPage'])elements[id].hidden=true;
 const modes=['public','private','practice'].map(mode=>{const b=new Element('button');b.dataset.mode=mode;return b});const tabs=['play','skins','stats'].map(tab=>{const b=new Element('button');b.dataset.tab=tab;return b});
 const document={getElementById:id=>elements[id]||null,createElement:t=>new Element(t),querySelectorAll:q=>q==='[data-mode]'?modes:q==='[data-tab]'?tabs:[],addEventListener(){}};
 class WS{static OPEN=1;constructor(){this.readyState=0;this.sent=[];WS.last=this}send(m){this.sent.push(JSON.parse(m))}}
 const cache=new Map(),storage={getItem:k=>cache.get(k)||null,setItem:(k,v)=>cache.set(k,v),removeItem:k=>cache.delete(k)};
 class Renderer{constructor(){this.qualityFactor=1;this.spectator={};}render(){return []}}
 const windowEvents={},pad={index:0,id:'Xbox Mock',mapping:'standard',connected:true,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};let pads=[];const sb={window:{RP,RPController:require('../public/controller'),addEventListener:(name,fn)=>windowEvents[name]=fn},document,RP,PhysicsRenderer:Renderer,matchMedia:()=>({matches:false}),localStorage:storage,sessionStorage:storage,WebSocket:WS,URL,URLSearchParams,location:{search:'',protocol:'http:',host:'localhost:3000',href:'http://localhost:3000/'},navigator:{getGamepads:()=>pads},performance:{now:()=>1},setInterval:()=>0,setTimeout:()=>0,clearTimeout(){},requestAnimationFrame(){},console};vm.createContext(sb);vm.runInContext(fs.readFileSync(require.resolve('../public/game.js'),'utf8'),sb);
 const ws=WS.last;ws.readyState=1;ws.onopen();elements.name.value='Test';elements.gameMode.value='classic';modes[1].click();assert.equal(ws.sent.at(-1).type,'join');
 ws.onmessage({data:JSON.stringify({type:'online_roster',count:2,unnamed:1,players:[{name:'Friend',status:'menu'}]})});assert.equal(elements.onlineCount.textContent,'2 online');assert.equal(elements.onlineMembers.children[0].children[1].textContent,'Friend');
 const r=createRoom('private');const p=addPlayer(r,'client','Test'),other=addPlayer(r,'other','Friend');ws.onmessage({data:JSON.stringify({type:'joined',id:p.id,code:r.code,mode:'private',token:'test-token'})});ws.onmessage({data:JSON.stringify(snapshot(r))});assert.equal(elements.lobby.hidden,false);assert.equal(elements.startRound.hidden,false);
 assert.equal(elements.lobbyMembers.children.length,2);elements.lobbyMembers.children[1].children[3].click();assert.equal(elements.lobbyMembers.children[1].children[3].textContent,'Entfernen?');elements.lobbyMembers.children[1].children[3].click();assert.deepEqual(ws.sent.at(-1),{type:'kick_player',target:other.id});
 elements.startRound.click();assert.equal(ws.sent.at(-1).type,'start');
 begin(r);ws.onmessage({data:JSON.stringify(snapshot(r))});assert.equal(elements.lobby.hidden,true);assert.equal(elements.hud.hidden,false);
 // Live chat and roster are nonmodal, same room history, typing does not trigger game controls.
 assert.equal(elements.liveSocial.hidden,false);elements.liveChatToggle.click();assert.equal(elements.liveDrawer.hidden,false);assert.equal(elements.liveChatPage.hidden,false);
 elements.liveChatInput.events.focus();const beforeTyping=ws.sent.length;windowEvents.keydown({code:'KeyQ',preventDefault(){throw Error('Chat typing intercepted')}});assert.equal(ws.sent.length,beforeTyping);
 elements.liveChatInput.value='Hallo im Spiel';elements.liveChatInput.events.input();assert.equal(elements.roomChatInput.value,'Hallo im Spiel');
 elements.liveChatForm.events.submit({preventDefault(){}});assert.equal(ws.sent.at(-1).type,'chat_send');assert.equal(ws.sent.at(-1).text,'Hallo im Spiel');assert.equal(elements.roomChatInput.value,'');
 elements.liveChatInput.events.blur();elements.livePlayersToggle.click();assert.equal(elements.livePlayersPage.hidden,false);assert.equal(elements.liveMembers.children.length,2);
 elements.liveMembers.children[1].children[3].click();elements.liveMembers.children[1].children[3].click();assert.deepEqual(ws.sent.at(-1),{type:'kick_player',target:other.id});
 elements.liveSocialClose.click();assert.equal(elements.liveDrawer.hidden,true);
 // Non-host must not see kick buttons, even if a stale drawer was open.
 r.host=other.id;ws.onmessage({data:JSON.stringify(snapshot(r))});assert.equal(elements.liveMembers.children[0].children.length,3);assert.equal(elements.liveMembers.children[1].children.length,3);
 r.host=p.id;ws.onmessage({data:JSON.stringify(snapshot(r))});
 // Keyboard hotkeys and non-modal touch palette: movement and jump remain live while it is open.
 const key=(code,repeat=false)=>({code,repeat,preventDefault(){}});
 elements.emoteToggle.click();assert.equal(elements.emoteList.hidden,false);
 for(const [i,e] of RP.QUICK_EMOTES.entries()){windowEvents.keydown(key('Digit'+(i+1)));assert.equal(ws.sent.at(-1).emote,e.icon)}
 const beforeRepeat=ws.sent.length;windowEvents.keydown(key('Digit1',true));assert.equal(ws.sent.length,beforeRepeat);
 elements.joystick.events.pointerdown({pointerId:11,clientX:104,clientY:60,preventDefault(){}});
 elements.jump.events.pointerdown({pointerId:12,preventDefault(){}});
 elements.quickEmotes.children[0].click();assert.equal(ws.sent.at(-1).emote,'😠');vm.runInContext('input()',sb);assert.ok(ws.sent.at(-1).x>.8&&ws.sent.at(-1).jump);assert.equal(elements.emoteList.hidden,false);
 elements.joystick.events.pointerup({pointerId:11});elements.jump.events.pointerup({pointerId:12});
 // Controller uses the same network input and D-pad emotions, with no keyboard dependency.
 pads=[pad];vm.runInContext('pollController()',sb);pad.axes=[.8,0,0,0];pad.buttons[0]={pressed:true,value:1};pad.buttons[15]={pressed:true,value:1};
 const from=ws.sent.length;vm.runInContext('input()',sb);assert.ok(ws.sent.slice(from).some(m=>m.type==='emote'&&m.emote==='😂'));assert.ok(ws.sent.at(-1).x>.5&&ws.sent.at(-1).jump);
 vm.runInContext('input()',sb);assert.equal(ws.sent.slice(from).filter(m=>m.type==='emote').length,1);
 // Open the controller configuration, learn a different jump button, keep it saved and never send motion during configuration.
 elements.gameSettings.click();elements.controllerTab.click();assert.equal(elements.controllerPage.hidden,false);
 pad.buttons[0]={pressed:false,value:0};pad.buttons[15]={pressed:false,value:0};vm.runInContext('pollController()',sb);
 elements.controllerBindings.children[0].children[2].click();pad.buttons[2]={pressed:true,value:1};vm.runInContext('pollController();input()',sb);
 assert.equal(JSON.parse(cache.get('rp-controller-v1')).bindings.jump,2);assert.equal(ws.sent.at(-1).jump,false);assert.equal(ws.sent.at(-1).x,0);
 elements.closeSettings.click();pad.buttons[2]={pressed:false,value:0};vm.runInContext('pollController()',sb);pad.buttons[2]={pressed:true,value:1};vm.runInContext('input()',sb);assert.equal(ws.sent.at(-1).jump,true);
 pads=[];windowEvents.gamepaddisconnected();assert.equal(ws.sent.at(-1).jump,false);assert.equal(ws.sent.at(-1).x,0);
 // Sabotage keyboard, mobile, gamepad and reconfiguration all route to the same server action.
 const sentAction=kind=>assert.ok(ws.sent.at(-1).type==='sabotage'&&ws.sent.at(-1).kind===kind);
 const clearPending=()=>vm.runInContext('sabPendingAt=0',sb);
 clearPending();windowEvents.keydown(key('KeyQ'));sentAction('push');
 clearPending();windowEvents.keydown(key('KeyE'));sentAction('throw');
 const sabCount=ws.sent.length;windowEvents.keydown(key('KeyE',true));assert.equal(ws.sent.length,sabCount);
 clearPending();elements.pushButton.click();sentAction('push');clearPending();elements.throwButton.click();sentAction('throw');
 pads=[pad];pad.buttons[2]={pressed:false,value:0};vm.runInContext('pollController()',sb);
 clearPending();pad.buttons[4]={pressed:true,value:1};vm.runInContext('pollController()',sb);sentAction('push');
 pad.buttons[4]={pressed:false,value:0};clearPending();pad.buttons[5]={pressed:true,value:1};vm.runInContext('pollController()',sb);sentAction('throw');
 pad.buttons[5]={pressed:false,value:0};pads=[];windowEvents.gamepaddisconnected();
 elements.gameSettings.click();elements.keyboardTab.click();assert.equal(elements.keyboardPage.hidden,false);
 elements.keyboardBindings.children[0].children[2].click();windowEvents.keydown(key('KeyF'));assert.equal(JSON.parse(cache.get('rp-keyboard-v1')).push,'KeyF');
 elements.closeSettings.click();clearPending();windowEvents.keydown(key('KeyF'));sentAction('push');
 // Verify plain-text rendering of chat content, local muting and room scope.
 const item={id:1,sender:'other',name:'Friend',text:'<b>Hallo</b>',at:Date.now()};
 ws.onmessage({data:JSON.stringify({type:'chat_message',scope:'room',room:r.code,message:item})});
 const row=elements.roomChatMessages.children[0];assert.equal(row.children[0].children[1].textContent,'<b>Hallo</b>');assert.equal(elements.liveChatMessages.children[0].children[0].children[1].textContent,'<b>Hallo</b>');assert.equal(elements.chatUnread.textContent,'1');
 row.children[1].click();assert.equal(elements.roomChatMessages.children[0].textContent,'Noch keine Nachrichten.');assert.equal(elements.liveChatMessages.children[0].textContent,'Noch keine Nachrichten.');
 // A speech bubble is independent of the name-display option.
 vm.runInContext("settings.names=false;updateLabels([{id:'emotion-test',name:'Test',point:{x:400,y:220},emote:'😢'}])",sb);
 const bubble=elements.nameLabels.children.at(-1);assert.equal(bubble.firstChild.hidden,true);assert.equal(bubble.lastChild.hidden,false);assert.equal(bubble.lastChild.firstChild.textContent,'😢');assert.equal(bubble.lastChild.lastChild.textContent,'OH NEIN!');
 p.score=12;finish(r,p);ws.onmessage({data:JSON.stringify(snapshot(r))});assert.ok(JSON.parse(cache.get('rp2-profile')).matches===1);rooms.delete(r.code);
});
test('regression: legacy teleport cannot reset an idle character; only actual fall or new round spawns',()=>{
 assert.ok(!RULES.some(r=>r.id==='teleport'));const {switchRule,safeSpot}=game;
 const r=createRoom('practice',{map:'space',game:'sandbox',custom:['normal']});const p=addPlayer(r,'idle','Idle');begin(r);p.x=1;p.z=1;p.y=0;p.grounded=true;p.vx=p.vz=p.vy=0;p.inv=1000;
 const seq=p.spawnSeq;
 switchRule(r,combineRules(['teleport']));assert.equal(r.rule.id,'normal');
 for(let i=0;i<360;i++){p.lastInput=Date.now();simulate(r,1/30);assert.equal(p.spawnSeq,seq);assert.equal(p.lives,3)}
 assert.ok(Math.hypot(p.x-1,p.z-1)<.01);
 for(const rule of RULES){const x=p.x,z=p.z,y=p.y,prev=p.spawnSeq;switchRule(r,rule.id==='chaos'?combineRules(['ice','moon','repulse']):combineRules([rule.id]));assert.equal(p.spawnSeq,prev,rule.id);assert.equal(p.x,x,rule.id);assert.equal(p.z,z,rule.id);assert.equal(p.y,y,rule.id)}
 // Only a legitimate drop consumes one life and repositions at a safe nearby point.
 r.map=RP.getMap('factory');switchRule(r,combineRules(['normal']));p.lastSafe={x:13,z:3};p.x=20;p.z=3;p.y=-9;p.grounded=false;simulate(r,1/30);assert.equal(p.lives,2);assert.equal(p.active,false);assert.equal(p.spawnSeq,seq);assert.match(p.fallReason,/Arena/);
 for(let i=0;i<65;i++)simulate(r,1/30);
 assert.equal(p.active,true);assert.equal(p.spawnSeq,seq+1);assert.equal(p.spawnReason,'fall');assert.equal(p.lives,2);assert.ok(p.x>8);assert.ok(safeSpot(r,p.x,p.z,.8));rooms.delete(r.code);
});
test('regression: extreme low gravity jumps must not trigger fall or invisible reset',()=>{
 const r=createRoom('private',{map:'factory',game:'sandbox',custom:['normal']});const p=addPlayer(r,'jumper','Jumper');begin(r);
 game.switchRule(r,{...combineRules(['moon','superjump']),g:4,jump:17});p.x=p.z=0;p.y=0;p.grounded=true;p.inv=999;
 const seq=p.spawnSeq;let maxY=0;
 for(let i=0;i<520;i++){p.input={x:0,z:0,jump:i===0,dash:false};p.lastInput=Date.now();simulate(r,1/30);maxY=Math.max(maxY,p.y);assert.equal(p.lives,3);assert.equal(p.spawnSeq,seq)}
 assert.ok(maxY>10);assert.ok(maxY<=13.5+.01);assert.ok(p.grounded);assert.ok(Math.abs(p.y)<.01);rooms.delete(r.code);
});
test('regression: tilt support remains solid; flip changes direction without changing horizontal position',()=>{
 const r=createRoom('private',{map:'space',game:'sandbox',custom:['normal']});const p=addPlayer(r,'x','Test');begin(r);p.x=1;p.z=1;p.y=0;p.grounded=true;p.inv=999;
 const seq=p.spawnSeq;game.switchRule(r,combineRules(['tilt']));
 for(let i=0;i<90;i++){p.input={x:0,z:0,jump:false,dash:false};p.lastInput=Date.now();simulate(r,1/30);assert.equal(p.spawnSeq,seq);assert.equal(p.lives,3);assert.ok(p.grounded)}
 p.y=10;p.vy=0;p.grounded=false;const x=p.x,z=p.z;game.switchRule(r,combineRules(['flip']));assert.equal(p.x,x);assert.equal(p.z,z);assert.equal(p.y,10);
 for(let i=0;i<200;i++){simulate(r,1/30);assert.equal(p.lives,3);assert.equal(p.spawnSeq,seq)}
 assert.ok(Math.abs(p.y-7)<.01);rooms.delete(r.code);
});
test('new physical rules affect movement and are synchronized with the visible fields',()=>{
 const r=createRoom('practice',{map:'factory',game:'sandbox',custom:['normal']});const p=addPlayer(r,'test','Test');begin(r);r.map={...r.map,id:'isolated',blocks:[],belts:[],bumps:0};
 function at(x,z){p.x=x;p.z=z;p.y=0;p.vx=p.vy=p.vz=0;p.grounded=true;p.inv=5;p.dash=0;p.jumpHeld=false;p.dashHeld=false;p.input={x:0,z:0,jump:false,dash:false};p.lastInput=Date.now()}
 game.switchRule(r,combineRules(['spring']));at(4,0);simulate(r,1/30);assert.ok(p.vy>5);assert.ok(snapshot(r).special.zones.some(z=>z.kind==='spring'&&z.x===4));
 game.switchRule(r,combineRules(['conveyor']));at(0,0);for(let i=0;i<15;i++)simulate(r,1/30);assert.ok(p.x>.4);assert.deepEqual(snapshot(r).special.flow,{x:1,z:0});
 game.switchRule(r,combineRules(['dashrush']));at(0,0);p.input.dash=true;simulate(r,1/30);assert.ok(p.dash<=.85&&p.dash>.8);
 game.switchRule(r,combineRules(['nojump']));at(0,0);p.input.jump=true;simulate(r,1/30);assert.ok(p.grounded);assert.equal(p.y,0);
 game.switchRule(r,combineRules(['electric']));const zone=game.specialState(r).zones[0];at(zone.x,zone.z);p.inv=0;r.clock=r.ruleStarted+1.9;simulate(r,1/30);assert.ok(p.vy>2);assert.ok(snapshot(r).special.zones.some(z=>z.phase==='active'));
 game.switchRule(r,combineRules(['pulse']));at(4,0);p.inv=0;r.clock=r.ruleStarted+1.3+4/8.4;simulate(r,1/30);assert.ok(p.vx>2);assert.equal(snapshot(r).special.pulse.phase,'active');
 rooms.delete(r.code);
});
test('all rule themes render and ice visibly overrides the material on every original map',()=>{
 let draws=0;const gl=new Proxy({}, {get(_,k){if(k==='getShaderParameter'||k==='getProgramParameter')return ()=>true;if(k==='drawArrays')return ()=>draws++;if(k==='getExtension')return ()=>null;if(k==='getAttribLocation')return ()=>0;return ()=>({})}});
 const sandbox={window:{},RP,matchMedia:()=>({matches:false}),devicePixelRatio:1,Float32Array,Math,Map,Set,Error,parseInt};
 vm.createContext(sandbox);vm.runInContext(fs.readFileSync(require.resolve('../public/engine.js'),'utf8'),sandbox);
 const renderer=new sandbox.window.PhysicsRenderer({getContext:()=>gl,clientWidth:800,clientHeight:600,width:800,height:600});
 for(const m of RP.MAPS){renderer.visualPalette=null;const them=renderer.themedMap(m,combineRules(['ice']),.2);assert.equal(them.themeMat,7);assert.equal(them.themeId,'ice');assert.ok(them.palette.top[2]>.85);assert.ok(them.themeDetails.includes('snow'))}
 for(const rule of RULES){assert.ok(RP.THEMES[rule.id],rule.id);const r=createRoom('practice',{map:'factory',game:'sandbox',custom:[rule.id]});const p=addPlayer(r,'p','Test');begin(r);if(rule.id==='chaos')game.switchRule(r,combineRules(['ice','pulse','repulse']));simulate(r,1/30);const s=snapshot(r);renderer.render(s,s.players[0],1,.016);assert.ok(renderer.vp.every(Number.isFinite));rooms.delete(r.code)}
 assert.ok(draws>1000);
});
