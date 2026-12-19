'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{once}=require('node:events');
const G=require('../server'),RP=require('../public/shared');
const dt=1/30;
function setup(map='factory',rule='normal',flat=false){
 const r=G.createRoom('private',{map,game:'sandbox',custom:[rule]});
 const p=G.addPlayer(r,'a','A'),q=G.addPlayer(r,'b','B');G.begin(r);
 r.rule=G.combineRules([rule]);
 if(flat)r.map={...r.map,id:'isolated',blocks:[],belts:[],bumps:0};
 function at(a,x,z=0){Object.assign(a,{x,z,y:r.rule.flip?7:0,vx:0,vz:0,vy:0,grounded:true,scale:1,inv:0,sabImmune:0,knock:0,active:true,input:{x:0,z:0,jump:false,dash:false},lastInput:Date.now()});}
 at(p,-1.2);at(q,.1);
 function advance(n){for(let i=0;i<n;i++){for(const a of r.players.values())a.lastInput=Date.now();G.simulate(r,dt)}}
 return {r,p,q,at,advance,done:()=>G.rooms.delete(r.code)};
}
test('push is close-range and knocks the victim down, both animations synchronize, one shared five-second cooldown',()=>{
 const f=setup('factory','normal',true),{r,p,q}=f;
 try{
  assert.equal(G.requestSabotage(r,p,'push').ok,true);assert.equal(q.knock,.85);assert.equal(p.sabCooldown,5);
  assert.equal(p.sabAnim.role,'actor');assert.equal(q.sabAnim.role,'victim');
  const snap=G.snapshot(r);assert.equal(snap.players.find(a=>a.id==='b').sabAnim.kind,'push');
  assert.equal(G.requestSabotage(r,p,'throw').ok,false);
  f.advance(30);assert.equal(q.knock,0);assert.equal(q.sabAnim,null);assert.equal(q.lives,3);assert.ok(Math.abs(p.sabCooldown-4)<.001);assert.ok(q.x>.5);
  f.advance(121);assert.equal(p.sabCooldown,0);f.at(p,-1.2);f.at(q,.1);assert.equal(G.requestSabotage(r,p,'throw').ok,true);
 }finally{f.done()}
});
test('sabotage cannot target far players, protected players, teammates, through obstacles or while in air',()=>{
 const f=setup('factory','normal',true),{r,p,q}=f;
 try{
  f.at(q,10);assert.equal(G.requestSabotage(r,p,'push').ok,false);assert.equal(p.sabCooldown,0);
  f.at(q,.1);q.inv=1;assert.equal(G.requestSabotage(r,p,'throw').ok,false);q.inv=0;
  q.sabImmune=1;assert.equal(G.requestSabotage(r,p,'throw').ok,false);q.sabImmune=0;
  q.grounded=false;assert.equal(G.requestSabotage(r,p,'push').ok,false);q.grounded=true;
  r.settings.game='team';p.team=q.team='blue';assert.equal(G.requestSabotage(r,p,'push').ok,false);r.settings.game='sandbox';
  r.map.blocks=[{x:-.55,z:0,w:.2,d:2,h:2}];assert.equal(G.requestSabotage(r,p,'push').ok,false);
  r.map.blocks=[];assert.equal(G.snapshot(r).players.find(a=>a.id==='a').sabTarget,q.id);
  assert.equal(G.requestSabotage(r,p,'push').ok,true);
 }finally{f.done()}
});
test('throw lifts and launches continuously across every map and four gravity rules, consumes exactly one life after actual fall',()=>{
 for(const map of RP.MAPS)for(const rule of ['normal','moon','slow','flip']){
  const f=setup(map.id,rule),{r,p,q}=f;
  try{
   assert.equal(G.requestSabotage(r,p,'throw').ok,true,map.id+' '+rule);
   assert.equal(q.heldBy,p.id);assert.equal(q.lives,3);assert.equal(p.sabAnim.role,'lift');
   const startY=q.y;f.advance(8);assert.ok(q.y>startY+.5);assert.equal(q.lives,3);
   let launched=false,steps=0,previous={x:q.x,z:q.z},far=false;
   while(q.lives===3&&steps++<150){
    f.advance(1);if(q.launch){launched=true;assert.ok(Math.hypot(q.x-previous.x,q.z-previous.z)<4);assert.ok(Number.isFinite(q.y));}
    if(Math.max(Math.abs(q.x),Math.abs(q.z))>r.size)far=true;
    previous={x:q.x,z:q.z};
   }
   assert.ok(launched&&far,map.id+' '+rule);assert.equal(q.lives,2);assert.equal(q.fallReason,'Aus der Arena geworfen');assert.equal(q.active,false);
   f.advance(35);assert.equal(q.lives,2);assert.ok(q.active);
  }finally{f.done()}
 }
});
test('chat sanitization rejects links, contact details, blank or oversized messages',()=>{
 assert.equal(G.sanitizeChat('  Hallo\n Welt  '),'Hallo Welt');
 for(const s of ['',' ','a'.repeat(161),'https://example.com','www.example.com','name@example.com','0123 456 789','discord.gg/xyz'])assert.equal(G.sanitizeChat(s),null,s);
});
function client(url){
 const ws=new WebSocket(url),messages=[],waiters=new Set();
 ws.addEventListener('message',e=>{const m=JSON.parse(e.data);messages.push(m);for(const w of [...waiters])if(w.p(m)){clearTimeout(w.timer);waiters.delete(w);w.resolve(m)}});
 const wait=(p,ms=3000)=>{const old=messages.find(p);if(old)return Promise.resolve(old);return new Promise((resolve,reject)=>{const w={p,resolve,timer:setTimeout(()=>{waiters.delete(w);reject(Error('Timed out waiting for message'))},ms)};waiters.add(w)})};
 return {ws,messages,wait,send:m=>ws.send(JSON.stringify(m))};
}
test('real multiplayer menu and lobby chat are isolated; spam kicks only the offender and invalidates their joining session',async()=>{
 const srv=G.start(0);await once(srv,'listening');const url='ws://127.0.0.1:'+srv.address().port+'/ws';const a=client(url),b=client(url),c=client(url);let ping=0;
 const sync=async peer=>{const t=++ping;peer.send({type:'ping',t});await peer.wait(m=>m.type==='pong'&&m.t===t)};
 try{
  await Promise.all([a,b,c].map(x=>x.wait(m=>m.type==='hello')));
  a.send({type:'chat_send',name:'Alice',text:'Hallo Hauptmenü'});await b.wait(m=>m.type==='chat_message'&&m.scope==='main'&&m.message.text==='Hallo Hauptmenü');
  a.send({type:'join',mode:'private',name:'Alice'});const j=await a.wait(m=>m.type==='joined');
  b.send({type:'join',mode:'code',name:'Bob',code:j.code});const jb=await b.wait(m=>m.type==='joined');assert.equal(jb.code,j.code);
  a.send({type:'chat_send',name:'Fake',text:'Hallo Lobby'});const reply=await b.wait(m=>m.type==='chat_message'&&m.scope==='room'&&m.message.text==='Hallo Lobby');assert.equal(reply.message.name,'Alice');
  await sync(c);assert.ok(!c.messages.some(m=>m.type==='chat_message'&&m.message.text==='Hallo Lobby'));
  c.send({type:'chat_send',name:'Charlie',text:'Nur im Menü'});await c.wait(m=>m.type==='chat_message'&&m.message.text==='Nur im Menü');
  await sync(b);assert.ok(!b.messages.some(m=>m.type==='chat_message'&&m.message.text==='Nur im Menü'));
  b.send({type:'chat_send',text:'http://example.com'});await b.wait(m=>m.type==='chat_error'&&m.message.includes('Links'));
  for(let i=0;i<6;i++)a.send({type:'chat_send',text:'Spam '+i,name:'Alice'});
  const kicked=await a.wait(m=>m.type==='chat_kicked');assert.ok(kicked.until>Date.now()+20000);
  assert.equal(G.rooms.get(j.code).players.has(j.id),false);assert.equal(G.rooms.get(j.code).players.has(jb.id),true);
  a.send({type:'join',mode:'code',name:'Alice',code:j.code});await sync(a);assert.equal(G.rooms.get(j.code).players.has(j.id),false);
  a.send({type:'resume',token:j.token});await sync(a);assert.equal(G.rooms.get(j.code).players.has(j.id),false);
  b.send({type:'chat_send',text:'Noch da'});await b.wait(m=>m.type==='chat_message'&&m.message.text==='Noch da');
  G.begin(G.rooms.get(j.code));b.send({type:'chat_send',text:'Im Spiel'});await b.wait(m=>m.type==='chat_message'&&m.scope==='room'&&m.message.text==='Im Spiel');
 }finally{for(const peer of [a,b,c])peer.ws.close();G.stop()}
});
test('online presence lists nicknames and coarse status only, updates on join, live play, kick and disconnect',async()=>{
 const srv=G.start(0);await once(srv,'listening');const url='ws://127.0.0.1:'+srv.address().port+'/ws';const a=client(url),b=client(url),c=client(url);
 try{
  await Promise.all([a,b,c].map(x=>x.wait(m=>m.type==='hello')));
  a.send({type:'presence',name:'Alpha'});b.send({type:'presence',name:'Beta'});c.send({type:'presence',name:'Charlie'});
  const online=await c.wait(m=>m.type==='online_roster'&&m.players.length===3&&m.players.every(p=>p.status==='menu'));
  assert.equal(online.count,3);assert.equal(online.unnamed,0);assert.deepEqual(online.players.map(p=>p.name),['Alpha','Beta','Charlie']);
  assert.ok(online.players.every(p=>Object.keys(p).sort().join(',')==='name,status'));
  a.send({type:'join',mode:'private',name:'Alpha'});const j=await a.wait(m=>m.type==='joined');
  b.send({type:'join',mode:'code',code:j.code,name:'Beta'});const jb=await b.wait(m=>m.type==='joined');
  await c.wait(m=>m.type==='online_roster'&&m.players.filter(p=>p.status==='lobby').length===2);
  G.begin(G.rooms.get(j.code));await c.wait(m=>m.type==='online_roster'&&m.players.filter(p=>p.status==='playing').length===2);
  a.send({type:'kick_player',target:jb.id});await b.wait(m=>m.type==='room_kicked');
  await c.wait(m=>m.type==='online_roster'&&m.players.some(p=>p.name==='Beta'&&p.status==='menu')&&m.players.some(p=>p.name==='Alpha'&&p.status==='playing'));
  b.ws.close();await c.wait(m=>m.type==='online_roster'&&m.count===2);
 }finally{for(const peer of [a,b,c])peer.ws.close();G.stop()}
});
test('only the current host can kick own room members in lobby, countdown, live play or results; same-room rejoin and resume are rejected',async()=>{
 const srv=G.start(0);await once(srv,'listening');const url='ws://127.0.0.1:'+srv.address().port+'/ws';
 const a=client(url),b=client(url),c=client(url),d=client(url),e=client(url),f=client(url),other=client(url),fresh=client(url);const all=[a,b,c,d,e,f,other,fresh];
 try{
  await Promise.all(all.map(x=>x.wait(m=>m.type==='hello')));
  a.send({type:'join',mode:'private',name:'Host'});const j=await a.wait(m=>m.type==='joined');const r=G.rooms.get(j.code);
  const joins=[];
  for(const [index,peer] of [b,c,d,e,f].entries()){peer.send({type:'join',mode:'code',code:j.code,name:'Player'+index});joins.push(await peer.wait(m=>m.type==='joined'))}
  other.send({type:'join',mode:'private',name:'Other'});const jo=await other.wait(m=>m.type==='joined');
  b.send({type:'kick_player',target:j.id});await b.wait(m=>m.type==='kick_result'&&!m.ok);
  a.send({type:'kick_player',target:jo.id});await a.wait(m=>m.type==='kick_result'&&!m.ok);assert.ok(G.rooms.get(jo.code).players.has(jo.id));
  a.send({type:'kick_player',target:j.id});
  for(const [i,phase] of ['waiting','countdown','playing','results'].entries()){
   if(phase==='playing')G.begin(r);else{r.phase=phase;r.time=phase==='waiting'?0:40}
   const target=joins[i],peer=[b,c,d,e][i];
   a.send({type:'kick_player',target:target.id});
   const kicked=await peer.wait(m=>m.type==='room_kicked');assert.equal(kicked.room,j.code);assert.ok(kicked.until>Date.now()+50000);
   await a.wait(m=>m.type==='kick_result'&&m.ok&&m.target===target.id);assert.equal(r.players.has(target.id),false);assert.equal(r.players.has(j.id),true);
   peer.send({type:'resume',token:target.token});await peer.wait(m=>m.type==='resumeFailed');
   peer.send({type:'join',mode:'code',code:j.code,name:'Player'+i});await peer.wait(m=>m.type==='error'&&m.message.includes('entfernt'));
   assert.ok(!r.players.has(target.id));
  }
  fresh.send({type:'join',mode:'code',code:j.code,name:'Player0'});await fresh.wait(m=>m.type==='error'&&m.message.includes('entfernt'));
  // A kicked user can still join a completely different room.
  b.send({type:'join',mode:'code',code:jo.code,name:'Player0'});await b.wait(m=>m.type==='joined'&&m.code===jo.code);
  a.send({type:'leave'});await a.wait(m=>m.type==='left');assert.equal(r.host,joins[4].id);
  a.send({type:'kick_player',target:joins[4].id});assert.ok(r.players.has(joins[4].id));
 }finally{for(const peer of all)peer.ws.close();G.stop()}
});
test('room chat continues during gameplay and spectators, and live spam kicks only the offender',async()=>{
 const srv=G.start(0);await once(srv,'listening');const url='ws://127.0.0.1:'+srv.address().port+'/ws';const a=client(url),b=client(url),c=client(url);
 try{
  await Promise.all([a,b,c].map(x=>x.wait(m=>m.type==='hello')));
  a.send({type:'join',mode:'private',name:'Host'});const j=await a.wait(m=>m.type==='joined');
  b.send({type:'join',mode:'code',code:j.code,name:'Player'});const jb=await b.wait(m=>m.type==='joined');const r=G.rooms.get(j.code);G.begin(r);
  a.send({type:'chat_send',text:'Runde läuft'});await b.wait(m=>m.type==='chat_message'&&m.scope==='room'&&m.message.text==='Runde läuft');
  assert.ok(!c.messages.some(m=>m.type==='chat_message'&&m.message.text==='Runde läuft'));
  r.players.get(jb.id).active=false;r.players.get(jb.id).lives=0;
  b.send({type:'chat_send',text:'Ich schaue zu'});await a.wait(m=>m.type==='chat_message'&&m.message.text==='Ich schaue zu');
  for(let i=0;i<6;i++)b.send({type:'chat_send',text:'Nachricht '+i});
  await b.wait(m=>m.type==='chat_kicked');assert.ok(!r.players.has(jb.id));assert.ok(r.players.has(j.id));
  a.send({type:'chat_send',text:'Noch im Spiel'});await a.wait(m=>m.type==='chat_message'&&m.message.text==='Noch im Spiel');
 }finally{for(const peer of [a,b,c])peer.ws.close();G.stop()}
});
