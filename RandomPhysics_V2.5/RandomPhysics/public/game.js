'use strict';
const $=id=>document.getElementById(id),RPData=window.RP;
const {RULES,MAPS,MODES,SKINS,EMOTES,QUICK_EMOTES,LEGACY_EMOTES,clamp,getMap}=RPData;
const PadAPI=window.RPController;
const menu=$('menu'),hud=$('hud'),errorEl=$('error'),joinButtons=[...document.querySelectorAll('[data-mode]'),$('joinCode')];
function storageGet(key,defaultValue){try{return JSON.parse(localStorage.getItem(key))??defaultValue}catch{return defaultValue}}
function storageSet(key,v){try{localStorage.setItem(key,JSON.stringify(v))}catch{}}
let profile={coins:0,xp:0,matches:0,wins:0,energy:0,best:0,survived:0,maps:[],modes:[],unlocked:['runner'],skin:'runner',awards:[],...storageGet('rp2-profile',{})};
if(!Array.isArray(profile.unlocked))profile.unlocked=['runner'];if(!Array.isArray(profile.awards))profile.awards=[];if(!Array.isArray(profile.maps))profile.maps=[];if(!Array.isArray(profile.modes))profile.modes=[];if(!profile.unlocked.includes(profile.skin))profile.skin='runner';
let settings={quality:'auto',fps:60,resolution:100,names:true,fpsShow:true,...storageGet('rp2-settings',{})};
let controllerConfig=PadAPI.normalizeConfig(storageGet('rp-controller-v1',null));
const controller=new PadAPI.Controller(controllerConfig);
let keyboardConfig=PadAPI.normalizeKeyboard(storageGet('rp-keyboard-v1',null)),keyboardLearn=null;
let chatBlockedUntil=0,chatLockTimer=null,chatRoomRequested='',chatData={main:[],room:[]},mutedChat=new Set();
let sabPendingAt=0;
let livePage=null,chatUnread=0,focusedChatInput=null,kickConfirm=null,kickConfirmTimer=null,onlineRoster=null,presenceTimer=null;
let padInput={x:0,z:0,jump:false,dash:false,connected:false},controllerLearn=null,windowFocused=true,settingsTab='graphics',padJumpPulse=false,padDashPulse=false;
const mobile=matchMedia('(pointer:coarse)').matches;
let renderer;
try{renderer=new PhysicsRenderer($('world'))}catch(err){$('fatal').textContent='3D-Grafik konnte nicht gestartet werden. Aktiviere WebGL / Hardwarebeschleunigung und lade die Seite neu. ('+err.message+')';$('fatal').hidden=false;throw err}
let socket=null,connected=false,playerId=null,room=null,joined=false,joinPending=false,state=null,renderState=null,previousRule='',lastScore=null,lastLives=null,lastSpawn=null,ruleChangeTimer=null,prevRound=-1,lastFrame=performance.now(),retry=null,toastTimer=null,joinTimer=null,muted=true,audio=null,previewIndex=0,lastEvent=0,localToken=null,reconnecting=false,connectingSince=0,spectator=false,menuTab='play',lastUi=0;
try{localToken=sessionStorage.getItem('rp2-session')||null}catch{}
let keys=new Set(),joy={x:0,z:0,pointer:null},touchJump=false,touchDash=false,jumpPulse=false,dashPulse=false,dragCam=null,labels=new Map();
const initialCode=new URLSearchParams(location.search).get('room');if(initialCode)$('code').value=initialCode.slice(0,6).toUpperCase();
try{$('name').value=localStorage.getItem('rp-name')||''}catch{}
const preview={size:18,map:'space',rule:{id:'normal'},cores:[],bumps:[],players:[],tiltX:0,tiltZ:0,broken:[],round:0};
function el(tag,cls,txt){let e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e}
function option(value,label){const o=el('option','',label);o.value=value;return o}
for(const m of MODES){$('gameMode').append(option(m.id,m.name));$('hostGame').append(option(m.id,m.name))}
$('hostMap').append(option('vote','Abstimmung'));for(const m of MAPS)$('hostMap').append(option(m.id,m.name));
$('modeDesc').textContent=MODES[0].desc;$('gameMode').addEventListener('change',()=>{$('modeDesc').textContent=MODES.find(m=>m.id===$('gameMode').value)?.desc||''});
function level(){return Math.floor(profile.xp/100)+1}
function saveProfile(){storageSet('rp2-profile',profile);updateProfile()}
function updateProfile(){
  $('accountSummary').textContent='Lv. '+level()+' · '+profile.coins+' ◈';$('skinCoins').textContent=profile.coins+' ◈';$('profileLevel').textContent='Lv. '+level();$('profileXP').textContent=profile.xp%100+' / 100 XP';$('xpbar').style.width=profile.xp%100+'%';
  const skins=$('skinGrid');skins.replaceChildren();
  
  for(const [i,s] of SKINS.entries()){
    const unlocked=profile.unlocked.includes(s.id),b=el('button','skin-card'+(profile.skin===s.id?' selected':''));b.style.setProperty('--skin',s.color);const img=el('img','skin-art');img.src='/assets/skin-'+s.id+'.png';img.alt=s.name+' 3D-Modell';b.append(img,el('strong','',s.name),el('small','',s.desc),el('span','cost',unlocked?(profile.skin===s.id?'AUSGEWÄHLT':'AUSWÄHLEN'):('Lv. '+s.level+' · '+s.cost+' ◈')));
    b.addEventListener('click',()=>{if(!unlocked){if(level()<s.level){$('skinFeedback').textContent='Du brauchst Level '+s.level+'.';return}if(profile.coins<s.cost){$('skinFeedback').textContent='Du brauchst '+s.cost+' Energie-Münzen.';return}profile.coins-=s.cost;profile.unlocked.push(s.id);$('skinFeedback').textContent=s.name+' freigeschaltet!'}else $('skinFeedback').textContent=s.name+' ausgewählt.';profile.skin=s.id;saveProfile();if(joined)send({type:'skin',skin:s.id})});skins.append(b)
  }
  $('statGrid').replaceChildren();for(const [name,value] of [['Gespielte Runden',profile.matches],['Siege',profile.wins],['Energie gesamt',profile.energy],['Bestes Ergebnis',profile.best],['Überlebt',profile.survived],['Münzen',profile.coins]]){const box=el('div');box.append(el('small','',name),el('strong','',String(value)));$('statGrid').append(box)}
  const list=[['Erster Einsatz','Spiele eine Runde',profile.matches>=1],['Champion','Gewinne eine Runde',profile.wins>=1],['Energie-Profi','Sammle 100 Energie',profile.energy>=100],['Globetrotter','Spiele auf allen vier Maps',profile.maps.length>=4],['Überlebenskünstler','Überlebe 10 Runden',profile.survived>=10],['Sammler','Schalte drei Skins frei',profile.unlocked.length>=3]];
  $('achievements').replaceChildren();for(const [n,d,ok] of list){const a=el('div','achievement'+(ok?'':' locked'));a.append(el('strong','',(ok?'✓ ':'◇ ')+n),el('small','',d));$('achievements').append(a)}
}
function award(a){if(!a||!a.id||profile.awards.includes(a.id))return;profile.awards.push(a.id);profile.awards=profile.awards.slice(-200);profile.coins+=Math.max(0,Math.floor(a.coins));profile.xp+=Math.max(0,Math.floor(a.xp));profile.matches++;if(a.win)profile.wins++;profile.energy+=a.score;profile.best=Math.max(profile.best,a.score);if(a.survived)profile.survived++;if(!profile.maps.includes(a.map))profile.maps.push(a.map);if(!profile.modes.includes(a.mode))profile.modes.push(a.mode);saveProfile();toast('+'+a.coins+' ◈  ·  +'+a.xp+' XP')}
updateProfile();
for(const b of document.querySelectorAll('[data-tab]'))b.addEventListener('click',()=>{menuTab=b.dataset.tab;for(const q of document.querySelectorAll('[data-tab]'))q.classList.toggle('chosen',q===b);$('playPage').hidden=menuTab!=='play';$('skinsPage').hidden=menuTab!=='skins';$('statsPage').hidden=menuTab!=='stats';updateProfile()});
function changePreview(by){previewIndex=(previewIndex+by+MAPS.length)%MAPS.length;preview.map=MAPS[previewIndex].id;$('previewName').textContent=MAPS[previewIndex].name;renderer.cameraReady=false}
$('prevMap').addEventListener('click',()=>changePreview(-1));$('nextMap').addEventListener('click',()=>changePreview(1));
function setToken(t){localToken=t||null;try{if(t)sessionStorage.setItem('rp2-session',t);else sessionStorage.removeItem('rp2-session')}catch{}}
function updateServer(ok){connected=ok;$('serverStatus').classList.toggle('online',ok);$('serverStatus').querySelector('span').textContent=ok?'SERVER ONLINE':'VERBINDE';joinButtons.forEach(b=>b.disabled=!ok||joinPending||chatBlockedUntil>Date.now())}
function connect(){
  clearTimeout(retry);if(socket&&(socket.readyState===0||socket.readyState===1))return;
  const protocol=location.protocol==='https:'?'wss:':'ws:';socket=new WebSocket(protocol+'//'+location.host+'/ws');
  socket.onopen=()=>{updateServer(true);if(chatBlockedUntil<=Date.now())errorEl.textContent='';if(localToken){reconnecting=true;send({type:'resume',token:localToken})}else{sendPresence();send({type:'chat_history'})}};
  socket.onmessage=event=>{let m;try{m=JSON.parse(event.data)}catch{return}if(!m||typeof m!=='object')return;
    if(m.type==='online_roster'){if(!joined)renderOnlineRoster(m);return}
    if(m.type==='room_kicked'){handleRoomKick(m);return}
    if(m.type==='kick_result'){handleKickResult(m);return}
    if(m.type==='joined'){chatData.room=[];renderChat('room');chatRoomRequested='';resetRoomSocial();sabPendingAt=0;joinPending=false;clearTimeout(joinTimer);updateServer(true);playerId=m.id;room=m.code;setToken(m.token);joined=true;reconnecting=false;connectingSince=0;menu.hidden=true;hud.hidden=false;$('roomCode').textContent=room;state=null;renderState=null;previousRule='';lastScore=null;lastLives=null;lastSpawn=null;prevRound=-1;clearTimeout(ruleChangeTimer);$('ruleChange').hidden=true;lastEvent=0;$('overlayInner').dataset.sig='';$('leaders').dataset.sig='';$('hostConfig').dataset.sig='';$('mapVotes').dataset.sig='';renderer.cameraReady=false;resetInput();if(m.resumed)toast('Verbindung wiederhergestellt');return}
    if(m.type==='state'&&joined&&m.room===room){state=m;updateHud();return}
    if(m.type==='chat_history'||m.type==='chat_message'){receiveChat(m);return}
    if(m.type==='chat_error'){chatFeedback(joined?'room':'main',m.message);return}
    if(m.type==='chat_kicked'){handleChatKick(m);return}
    if(m.type==='sabotage_result'){sabPendingAt=0;if(m.ok){toast((m.kind==='push'?'Geschubst: ':'Geworfen: ')+m.name);tone(460,.09)}else toast(m.reason||'Nicht möglich');return}
    if(m.type==='error'){joinPending=false;clearTimeout(joinTimer);updateServer(true);errorEl.textContent=m.message||'Ein Fehler ist aufgetreten.';if(joined)toast(errorEl.textContent);return}
    if(m.type==='resumeFailed'){setToken(null);reconnecting=false;showMenu();sendPresence();send({type:'chat_history'});errorEl.textContent='Der vorherige Raum ist nicht mehr verfügbar. Bitte erneut beitreten.';return}
    if(m.type==='pong'){$('ping').textContent=Math.round(performance.now()-m.t)+' ms';return}
    if(m.type==='left'){showMenu();sendPresence();send({type:'chat_history'})}
  };
  socket.onclose=()=>{renderOnlineRoster(null);joinPending=false;clearTimeout(joinTimer);updateServer(false);
    if(joined||localToken){reconnecting=true;if(!connectingSince)connectingSince=Date.now();if(Date.now()-connectingSince>45000){setToken(null);reconnecting=false;showMenu();errorEl.textContent='Verbindung verloren. Bitte erneut beitreten.'}else{toast('Verbindung wird wiederhergestellt…');showReconnect()}}
    else errorEl.textContent='Server wird verbunden…';retry=setTimeout(connect,1600)
  };socket.onerror=()=>{};
}
function send(m){if(socket?.readyState===WebSocket.OPEN){socket.send(JSON.stringify(m));return true}return false}
function sendPresence(){if(!joined&&!reconnecting)send({type:'presence',name:$('name').value.trim()})}
$('name').addEventListener('change',()=>{clearTimeout(presenceTimer);sendPresence()});
$('name').addEventListener('input',()=>{clearTimeout(presenceTimer);presenceTimer=setTimeout(sendPresence,350)});
function renderOnlineRoster(data){
 if(data&&(!Array.isArray(data.players)||!Number.isInteger(data.count)))return;
 onlineRoster=data;const list=$('onlineMembers');list.replaceChildren();
 $('onlineCount').textContent=data?data.count+' online':'– online';
 $('onlineGuests').textContent=data?.unnamed?data.unnamed+' '+(data.unnamed===1?'Gast ohne Namen':'Gäste ohne Namen'):'';
 if(!data){list.append(el('div','roster-empty','Verbindung wird hergestellt…'));return}
 if(!data.players.length){list.append(el('div','roster-empty','Noch keine Spielernamen vergeben.'));return}
 for(const p of data.players){if(typeof p.name!=='string')continue;
  const row=el('div','roster-row'),dot=el('span','roster-dot'),name=el('span','roster-name',p.name),status=el('span','roster-status',p.status==='playing'?'Spielt':p.status==='lobby'?'Im Raum':'Hauptmenü');
  row.append(dot,name,status);list.append(row)}
}
function rosterKickFeedback(message){for(const id of ['lobbyKickFeedback','liveKickFeedback'])$(id).textContent=String(message||'')}
function kickPlayer(id){
 if(!state||state.host!==playerId||id===playerId||!state.players.some(p=>p.id===id&&!p.bot))return;
 if(kickConfirm?.id===id&&kickConfirm.until>Date.now()){
  kickConfirm=null;clearTimeout(kickConfirmTimer);send({type:'kick_player',target:id});rosterKickFeedback('Entfernung angefragt…');renderRoomRosters(state,true);return
 }
 kickConfirm={id,until:Date.now()+4000};rosterKickFeedback('Noch einmal auf Entfernen drücken, um zu bestätigen.');renderRoomRosters(state,true);clearTimeout(kickConfirmTimer);
 kickConfirmTimer=setTimeout(()=>{kickConfirm=null;rosterKickFeedback('');if(state)renderRoomRosters(state,true)},4000)
}
function renderRoomRosters(s,force=false){
 if(!s)return;const host=s.host===playerId;
 if(kickConfirm&&(!host||!s.players.some(p=>p.id===kickConfirm.id))){kickConfirm=null;clearTimeout(kickConfirmTimer)}
 $('lobbyHostBadge').textContent=host?'DU BIST HOST':'';
 $('livePlayerCount').textContent=String(s.players.length);
 const sig=JSON.stringify([s.room,s.host,s.phase,s.players.map(p=>[p.id,p.name,p.bot,p.connected,p.active,p.lives]),kickConfirm?.id]);
 for(const id of ['lobbyMembers','liveMembers']){
  const list=$(id);if(!force&&list.dataset.sig===sig)continue;list.dataset.sig=sig;list.replaceChildren();
  for(const p of [...s.players].sort((a,b)=>(a.id===s.host?-1:b.id===s.host?1:0)||Number(!!a.bot)-Number(!!b.bot))){
   const row=el('div','roster-row'),dot=el('span','roster-dot'+(!p.connected?' offline':'')),name=el('span','roster-name',p.name+(p.id===playerId?' (Du)':''));
   const labels=[];if(p.id===s.host)labels.push('Host');if(p.bot)labels.push('Bot');else if(!p.connected)labels.push('Offline');else if(s.phase==='playing'&&!p.active)labels.push(p.lives?'Respawn':'Zuschauer');else if(p.id!==s.host)labels.push('Online');
   row.append(dot,name,el('span','roster-status',labels.join(' · ')));
   if(host&&p.id!==playerId&&!p.bot){const confirming=kickConfirm?.id===p.id&&kickConfirm.until>Date.now(),button=el('button','roster-kick'+(confirming?' confirm':''),confirming?'Entfernen?':'Kick');button.type='button';button.setAttribute('aria-label',(confirming?'Entfernen bestätigen: ':'Aus Raum entfernen: ')+p.name);button.addEventListener('click',()=>kickPlayer(p.id));row.append(button)}
   list.append(row)
  }
 }
}
function handleKickResult(m){kickConfirm=null;clearTimeout(kickConfirmTimer);rosterKickFeedback(m.message||'');if(state)renderRoomRosters(state,true);if(!$('lobby').hidden)return;toast(m.message||'Spieler entfernt.')}
function handleRoomKick(m){if(joined&&m.room!==room)return;joinPending=false;clearTimeout(joinTimer);setToken(null);showMenu();const message=m.message||'Der Host hat dich aus dem Raum entfernt.';errorEl.textContent=message;chatFeedback('main',message);sendPresence();send({type:'chat_history'})}
function updateUnread(){
 $('chatUnread').hidden=chatUnread===0;$('chatUnread').textContent=chatUnread>99?'99+':String(chatUnread)
}
function setLiveDrawer(page,focus=false){
 livePage=page==='chat'||page==='players'?page:null;
 $('liveDrawer').hidden=!livePage;$('liveChatPage').hidden=livePage!=='chat';$('livePlayersPage').hidden=livePage!=='players';
 $('liveSocialTitle').textContent=livePage==='players'?'Spieler im Raum':'Raum-Chat';
 for(const [id,p] of [['liveChatToggle','chat'],['livePlayersToggle','players']]){$(id).classList.toggle('active',livePage===p);$(id).setAttribute('aria-expanded',String(livePage===p))}
 if(livePage==='chat'){chatUnread=0;updateUnread();$('liveChatMessages').scrollTop=$('liveChatMessages').scrollHeight;if(focus)$('liveChatInput').focus()}
 else if(focusedChatInput==='liveChatInput'){$('liveChatInput').blur?.();focusedChatInput=null}
}
function updateChatViewport(){
 const viewport=window.visualViewport,base=window.innerHeight||0,height=viewport?.height||base,offset=viewport?.offsetTop||0;
 const inset=Math.max(0,base-height-offset),composing=focusedChatInput==='liveChatInput'&&inset>70;
 $('liveSocial').classList.toggle('soft-keyboard',composing);
 $('liveSocial').style.setProperty('--chat-keyboard-inset',inset+'px');
 $('liveSocial').style.setProperty('--chat-view-height',height+'px')
}
window.visualViewport?.addEventListener('resize',updateChatViewport);
window.visualViewport?.addEventListener('scroll',updateChatViewport);
window.addEventListener('resize',updateChatViewport);
function resetRoomSocial(){
 setLiveDrawer(null);$('liveSocial').hidden=true;chatUnread=0;updateUnread();kickConfirm=null;clearTimeout(kickConfirmTimer);rosterKickFeedback('');
 for(const id of ['lobbyMembers','liveMembers']){$(id).dataset.sig='';$(id).replaceChildren()}
 for(const id of ['roomChatInput','liveChatInput'])$(id).value='';
 focusedChatInput=null;updateChatViewport();chatFeedback('room','')
}
$('liveChatToggle').addEventListener('click',()=>setLiveDrawer(livePage==='chat'?null:'chat'));
$('livePlayersToggle').addEventListener('click',()=>setLiveDrawer(livePage==='players'?null:'players'));
$('liveSocialClose').addEventListener('click',()=>setLiveDrawer(null));
function chatFeedback(scope,message){
 for(const prefix of scope==='room'?['room','live']:[scope])$(prefix+'ChatFeedback').textContent=String(message||'')
}
function renderChat(scope){
 const entries=chatData[scope].filter(m=>!mutedChat.has(m.sender));
 for(const prefix of scope==='room'?['room','live']:[scope]){
  const list=$(prefix+'ChatMessages'),atEnd=!Number.isFinite(list.scrollHeight)||list.scrollHeight-list.scrollTop-list.clientHeight<35;
  list.replaceChildren();if(!entries.length)list.append(el('div','chat-empty','Noch keine Nachrichten.'));
  for(const m of entries){
   const row=el('div','chat-row'),line=el('span','chat-line'),name=el('strong','chat-name',m.name+': '),body=el('span','chat-text',m.text);line.append(name,body);
   const mute=el('button','chat-mute','×');mute.type='button';mute.title='Nachrichten dieses Spielers ausblenden';mute.setAttribute('aria-label',m.name+' stummschalten');
   mute.addEventListener('click',()=>{mutedChat.add(m.sender);renderChat('main');renderChat('room');chatFeedback(scope,'Spieler lokal stummgeschaltet.')});row.append(line,mute);list.append(row)
  }
  if(atEnd)list.scrollTop=list.scrollHeight
 }
}
function receiveChat(m){
 const scope=m.scope;if(scope!=='main'&&scope!=='room')return;if(scope==='room'&&(!joined||m.room!==room))return;if(scope==='main'&&joined)return;
 const valid=q=>q&&Number.isFinite(q.id)&&typeof q.name==='string'&&typeof q.text==='string'&&typeof q.sender==='string';
 if(m.type==='chat_history'&&Array.isArray(m.messages))chatData[scope]=m.messages.filter(valid).slice(-40);
 else if(m.type==='chat_message'&&valid(m.message)&&!chatData[scope].some(q=>q.id===m.message.id)){
  chatData[scope].push(m.message);if(chatData[scope].length>40)chatData[scope].shift();
  if(scope==='room'&&!$('liveSocial').hidden&&livePage!=='chat'&&m.message.sender!==playerId&&!mutedChat.has(m.message.sender)){chatUnread++;updateUnread()}
 }
 renderChat(scope)
}
function handleChatKick(m){
 chatBlockedUntil=Math.max(Date.now()+1000,Number(m.until)||Date.now()+30000);joinPending=false;clearTimeout(joinTimer);setToken(null);showMenu();
 const message=m.message||'Wegen Chat-Spam entfernt.';errorEl.textContent=message;chatFeedback('main',message);updateServer(connected);clearTimeout(chatLockTimer);
 chatLockTimer=setTimeout(()=>{chatBlockedUntil=0;updateServer(connected);errorEl.textContent='Du kannst wieder beitreten.';chatFeedback('main','Sperre beendet.')},Math.max(0,chatBlockedUntil-Date.now()))
}
for(const prefix of ['main','room','live']){
 const scope=prefix==='live'?'room':prefix,form=$(prefix+'ChatForm'),inputEl=$(prefix+'ChatInput');
 if(prefix!=='live'){const toggle=$(prefix+'ChatToggle'),body=$(prefix+'ChatBody');toggle.addEventListener('click',()=>{body.hidden=!body.hidden;toggle.textContent=body.hidden?'+':'−';toggle.setAttribute('aria-expanded',String(!body.hidden));if(body.hidden&&focusedChatInput===inputEl.id){inputEl.blur?.();focusedChatInput=null}})}
 inputEl.addEventListener('focus',()=>{focusedChatInput=prefix+'ChatInput';keys.clear();jumpPulse=dashPulse=false;updateChatViewport()});
 inputEl.addEventListener('blur',()=>{if(focusedChatInput===prefix+'ChatInput')focusedChatInput=null;updateChatViewport()});
 if(scope==='room')inputEl.addEventListener('input',()=>{$(prefix==='room'?'liveChatInput':'roomChatInput').value=inputEl.value});
 form.addEventListener('submit',e=>{e.preventDefault();const text=inputEl.value.trim();if(!text)return;
  if((scope==='main'&&joined)||(scope==='room'&&!joined))return;
  if(chatBlockedUntil>Date.now()){chatFeedback(scope,'Chat-Spam-Sperre aktiv.');return}
  const name=$('name').value.trim();if(scope==='main'&&!name){chatFeedback(scope,'Bitte zuerst einen Spielernamen eingeben.');$('name').focus();return}
  if(send({type:'chat_send',name,text})){inputEl.value='';if(scope==='room')$(prefix==='room'?'liveChatInput':'roomChatInput').value='';chatFeedback(scope,'')}else chatFeedback(scope,'Server nicht verbunden.')
 });
}
renderChat('main');renderChat('room');
function join(mode){
  if(joinPending||joined||reconnecting)return;if(chatBlockedUntil>Date.now()){errorEl.textContent='Noch '+Math.ceil((chatBlockedUntil-Date.now())/1000)+'s Chat-Spam-Sperre.';return}const name=$('name').value.trim(),code=$('code').value.trim().toUpperCase();
  if(!name){errorEl.textContent='Bitte einen Spielernamen eingeben.';$('name').focus();return}
  if(mode==='code'&&!/^[0-9A-F]{6}$/.test(code)){errorEl.textContent='Der Raumcode besteht aus 6 Zeichen (0–9, A–F).';$('code').focus();return}
  if(!connected){errorEl.textContent='Server noch nicht verbunden.';connect();return}
  try{localStorage.setItem('rp-name',name)}catch{}
  joinPending=true;updateServer(true);errorEl.textContent='Trete Raum bei…';send({type:'join',mode,name,code,skin:profile.skin,settings:{game:$('gameMode').value,map:'vote'}});
  joinTimer=setTimeout(()=>{if(joinPending){joinPending=false;updateServer(connected);errorEl.textContent='Keine Antwort vom Server. Versuche es erneut.'}},8000)
}
function showMenu(){setEmoteMenu(false);controllerLearn=null;keyboardLearn=null;chatRoomRequested='';chatData.room=[];renderChat('room');resetRoomSocial();joined=false;state=null;renderState=null;playerId=null;room=null;menu.hidden=false;hud.hidden=true;$('lobby').hidden=true;$('settings').hidden=true;clearTimeout(ruleChangeTimer);$('ruleChange').hidden=true;resetInput();renderer.cameraReady=false;reconnecting=false;updateServer(connected);for(const n of labels.values())n.remove();labels.clear()}
function showReconnect(){if(!joined)return;setEmoteMenu(false);resetInput();$('lobby').hidden=true;$('overlay').hidden=false;$('overlayInner').replaceChildren(el('div','overlay-title','VERBINDE…'),el('p','','Versuche, deinen Platz im Raum wiederherzustellen.'))}
joinButtons.forEach(b=>b.addEventListener('click',()=>join(b.dataset.mode||'code')));
$('code').addEventListener('keydown',e=>{if(e.key==='Enter')join('code')});$('name').addEventListener('keydown',e=>{if(e.key==='Enter')join($('code').value?'code':'public')});
for(const id of ['leave','leaveLobby'])$(id).addEventListener('click',()=>{send({type:'leave'});setToken(null);showMenu();errorEl.textContent=''});
async function copyText(text,fallback){try{await navigator.clipboard.writeText(text);toast('Kopiert! '+fallback)}catch{toast(fallback)}}
$('roomCode').addEventListener('click',()=>{if(room)copyText(room,'Raumcode '+room)});
$('copyInvite').addEventListener('click',()=>{if(room){const u=new URL(location.href);u.searchParams.set('room',room);copyText(u.href,'Raumcode '+room)}});
$('sound').addEventListener('click',()=>{muted=!muted;$('sound').textContent=muted?'♪':'♫';$('sound').title=muted?'Sound einschalten':'Sound ausschalten';if(!muted){try{audio=audio||new (window.AudioContext||window.webkitAudioContext)();audio.resume();tone(500,.08)}catch{}}});
function tone(freq,duration=.11){if(muted||!audio)return;try{const osc=audio.createOscillator(),gain=audio.createGain();osc.type='sine';osc.frequency.value=freq;gain.gain.setValueAtTime(.035,audio.currentTime);gain.gain.exponentialRampToValueAtTime(.0001,audio.currentTime+duration);osc.connect(gain);gain.connect(audio.destination);osc.start();osc.stop(audio.currentTime+duration)}catch{}}
function toast(msg){$('toast').textContent=msg;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,1500)}
function currentPlayer(){return state?.players?.find(p=>p.id===playerId)}
function controlsEnabled(){return joined&&!reconnecting&&windowFocused&&!document.hidden&&$('settings').hidden&&$('lobby').hidden&&state?.phase==='playing'&&(!!currentPlayer()?.active||spectator)}
function emitEmotion(id){
 const e=QUICK_EMOTES.find(q=>q.id===id||q.icon===id),icon=e?.icon||id;
 if(!controlsEnabled()||spectator||!currentPlayer()?.active||!EMOTES.includes(icon))return false;
 return send({type:'emote',emote:icon})
}
function sendSabotage(kind){
 if(!controlsEnabled()||spectator||!currentPlayer()?.active)return false;
 const now=performance.now(),me=currentPlayer();if(me.sabCooldown>.05){toast('Sabotage bereit in '+Math.ceil(me.sabCooldown)+'s');return false}
 if(sabPendingAt&&now-sabPendingAt<220)return false;sabPendingAt=now||1;
 return send({type:'sabotage',kind})
}
function resetInput(){
 keys.clear();joy={x:0,z:0,pointer:null};touchJump=false;touchDash=false;jumpPulse=false;dashPulse=false;padJumpPulse=false;padDashPulse=false;controller.reset();padInput={x:0,z:0,jump:false,dash:false,connected:false};
 $('knob').style.transform='translate(0px,0px)';$('jump').classList.remove('active');$('dashButton').classList.remove('active');if(joined)send({type:'input',x:0,z:0,jump:false,dash:false})
}
const controlKeys=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','ShiftLeft','ShiftRight']);
const emotionKeys=new Map(QUICK_EMOTES.flatMap(e=>[[`Digit${e.key}`,e.id],[`Numpad${e.key}`,e.id]]));
window.addEventListener('keydown',e=>{
 if(keyboardLearn&&settingsTab==='keyboard'&&!$('settings').hidden){e.preventDefault();if(e.repeat)return;if(e.code==='Escape'){keyboardLearn=null;renderKeyboardConfig();return}if(!PadAPI.KEY_CHOICES.includes(e.code)){$('keyboardBindNote').textContent='Diese Taste ist reserviert. Wähle eine andere.';return}
  const action=keyboardLearn;keyboardLearn=null;saveKeyboardConfig(PadAPI.bindKey(keyboardConfig,action,e.code));$('keyboardBindNote').textContent='Belegung gespeichert.';return}
 if(focusedChatInput||e.target?.tagName==='INPUT'||e.target?.tagName==='TEXTAREA'||e.target?.isContentEditable){
  if(e.code==='Escape'&&focusedChatInput){e.preventDefault();const id=focusedChatInput;$(id).blur?.();focusedChatInput=null;if(id==='liveChatInput')setLiveDrawer(null)}return
 }
 if(joined&&!reconnecting&&$('settings').hidden&&e.code==='Enter'&&!e.repeat&&!['BUTTON','SELECT'].includes(e.target?.tagName)){
  e.preventDefault();if(!$('lobby').hidden){$('roomChatBody').hidden=false;$('roomChatToggle').textContent='−';$('roomChatToggle').setAttribute('aria-expanded','true');$('roomChatInput').focus()}else setLiveDrawer('chat',true);return
 }
 if(e.code==='Escape'&&livePage){e.preventDefault();setLiveDrawer(null);return}
 if(!controlsEnabled())return;
 const sabotage=PadAPI.KEY_ACTIONS.find(a=>keyboardConfig[a.id]===e.code);if(sabotage){e.preventDefault();if(!e.repeat)sendSabotage(sabotage.id);return}
 if(emotionKeys.has(e.code)){e.preventDefault();if(!e.repeat)emitEmotion(emotionKeys.get(e.code));return}
 if(e.code==='KeyR'){e.preventDefault();if(!e.repeat&&!spectator)setEmoteMenu($('emoteList').hidden);return}
 if(!controlKeys.has(e.code))return;e.preventDefault();
 if(!keys.has(e.code)){if(e.code==='Space')jumpPulse=true;if(e.code.startsWith('Shift'))dashPulse=true}keys.add(e.code)
});
window.addEventListener('keyup',e=>keys.delete(e.code));
window.addEventListener('blur',()=>{windowFocused=false;resetInput()});
window.addEventListener('focus',()=>{windowFocused=true;controller.reset()});
document.addEventListener('visibilitychange',()=>{if(document.hidden)resetInput();else controller.reset()});
function moveJoystick(e){const rect=$('joystick').getBoundingClientRect(),radius=rect.width*.31;let x=e.clientX-rect.left-rect.width/2,z=e.clientY-rect.top-rect.height/2;let d=Math.hypot(x,z);if(d>radius){x=x/d*radius;z=z/d*radius}joy.x=x/radius;joy.z=z/radius;$('knob').style.transform='translate('+x+'px,'+z+'px)'}
$('joystick').addEventListener('pointerdown',e=>{if(joy.pointer!==null)return;e.preventDefault();joy.pointer=e.pointerId;$('joystick').setPointerCapture(e.pointerId);moveJoystick(e)});
$('joystick').addEventListener('pointermove',e=>{if(joy.pointer===e.pointerId)moveJoystick(e)});
for(const type of ['pointerup','pointercancel','lostpointercapture'])$('joystick').addEventListener(type,e=>{if(joy.pointer===e.pointerId){joy={x:0,z:0,pointer:null};$('knob').style.transform='translate(0px,0px)'}});
function touchControl(id,isJump){const b=$(id);let active=null;b.addEventListener('pointerdown',e=>{if(active!==null)return;e.preventDefault();active=e.pointerId;b.setPointerCapture(e.pointerId);if(isJump){touchJump=true;jumpPulse=true}else{touchDash=true;dashPulse=true}b.classList.add('active')});
 for(const type of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(type,e=>{if(active===e.pointerId){active=null;if(isJump)touchJump=false;else touchDash=false;b.classList.remove('active')}})}
touchControl('jump',true);touchControl('dashButton',false);
for(const [id,kind] of [['pushButton','push'],['throwButton','throw']])$(id).addEventListener('click',()=>sendSabotage(kind));
function getPads(){try{return typeof navigator.getGamepads==='function'?navigator.getGamepads():[]}catch{return []}}
function pollController(){
 const output=controller.poll(getPads(),controlsEnabled());if(!output.connected){padJumpPulse=false;padDashPulse=false}padInput=output;
 if(controllerLearn&&settingsTab==='controller'&&!$('settings').hidden&&output.pressed.length){
   const action=controllerLearn;controllerLearn=null;saveControllerConfig(PadAPI.bindAction(controllerConfig,action,output.pressed[0]));
   $('controllerBindNote').textContent=PadAPI.ACTIONS.find(a=>a.id===action).label+' → '+PadAPI.BUTTONS[output.pressed[0]];padInput={...output,x:0,z:0,jump:false,dash:false};updateControllerStatus(output);return
 }
 if(controlsEnabled()&&!spectator){if(output.actions.includes('jump'))padJumpPulse=true;if(output.actions.includes('dash'))padDashPulse=true;for(const id of output.actions)if(id==='push'||id==='throw')sendSabotage(id);else if(id!=='jump'&&id!=='dash')emitEmotion(id)}
 updateControllerStatus(output)
}
function input(){
 if(!joined||reconnecting)return;pollController();
 if(!controlsEnabled()){jumpPulse=dashPulse=padJumpPulse=padDashPulse=false;send({type:'input',x:0,z:0,jump:false,dash:false});return}
 let x=joy.x+padInput.x,z=joy.z+padInput.z;if(keys.has('KeyA')||keys.has('ArrowLeft'))x--;if(keys.has('KeyD')||keys.has('ArrowRight'))x++;if(keys.has('KeyW')||keys.has('ArrowUp'))z--;if(keys.has('KeyS')||keys.has('ArrowDown'))z++;
 const l=Math.max(1,Math.hypot(x,z));if(spectator){const sc=renderer.spectator,a=sc.yaw;sc.panX=clamp(sc.panX+(x*Math.cos(a)+z*Math.sin(a))*.25,-25,25);sc.panZ=clamp(sc.panZ+(-x*Math.sin(a)+z*Math.cos(a))*.25,-25,25)}
 send({type:'input',x:spectator?0:x/l,z:spectator?0:z/l,jump:!spectator&&(touchJump||keys.has('Space')||jumpPulse||padJumpPulse||padInput.jump),dash:!spectator&&(touchDash||keys.has('ShiftLeft')||keys.has('ShiftRight')||dashPulse||padDashPulse||padInput.dash)});jumpPulse=false;dashPulse=false;padJumpPulse=false;padDashPulse=false
}
setInterval(input,1000/25);setInterval(()=>{if(connected)send({type:'ping',t:performance.now()})},2500);
function zoom(by){renderer.spectator.zoom=clamp(renderer.spectator.zoom+by,.65,1.9)}
$('cameraLeft').addEventListener('click',()=>renderer.spectator.yaw-=.4);$('cameraRight').addEventListener('click',()=>renderer.spectator.yaw+=.4);$('zoomIn').addEventListener('click',()=>zoom(-.15));$('zoomOut').addEventListener('click',()=>zoom(.15));
$('world').addEventListener('pointerdown',e=>{if(!spectator||!joined)return;dragCam={id:e.pointerId,x:e.clientX,y:e.clientY};$('world').setPointerCapture(e.pointerId)});
$('world').addEventListener('pointermove',e=>{if(dragCam?.id===e.pointerId){renderer.spectator.yaw-=(e.clientX-dragCam.x)*.008;zoom((e.clientY-dragCam.y)*.003);dragCam.x=e.clientX;dragCam.y=e.clientY}});
for(const type of ['pointerup','pointercancel','lostpointercapture'])$('world').addEventListener(type,e=>{if(dragCam?.id===e.pointerId)dragCam=null});
$('world').addEventListener('wheel',e=>{if(spectator){e.preventDefault();zoom(e.deltaY*.001)}},{passive:false});
function setEmoteMenu(open){
 $('emoteList').hidden=!open;$('emoteToggle').setAttribute('aria-expanded',String(!!open));
 if(!open){$('legacyEmotes').hidden=true;$('moreEmotes').setAttribute('aria-expanded','false')}
}
$('emoteToggle').addEventListener('click',()=>setEmoteMenu($('emoteList').hidden));
$('emoteClose').addEventListener('click',()=>setEmoteMenu(false));
$('moreEmotes').addEventListener('click',()=>{const show=$('legacyEmotes').hidden;$('legacyEmotes').hidden=!show;$('moreEmotes').setAttribute('aria-expanded',String(show))});
for(const e of QUICK_EMOTES){
 const b=el('button','quick-emote');b.type='button';b.title=e.label+' · Taste '+e.key;b.setAttribute('aria-label',e.label);
 b.append(el('span','quick-icon',e.icon),el('span','quick-label',e.label),el('kbd','quick-key',e.key));
 b.addEventListener('click',()=>emitEmotion(e.id));$('quickEmotes').append(b)
}
for(const emoji of LEGACY_EMOTES){const b=el('button','',emoji);b.type='button';b.setAttribute('aria-label','Emote '+emoji);b.addEventListener('click',()=>emitEmotion(emoji));$('legacyEmotes').append(b)}
setEmoteMenu(false);

function saveControllerConfig(config){
 controllerConfig=PadAPI.normalizeConfig(config);controller.setConfig(controllerConfig);storageSet('rp-controller-v1',controllerConfig);renderControllerConfig();updateKeyHelp();
}
function updateKeyHelp(){
 const b=controllerConfig.bindings,pad=padInput.connected;
 const msg=pad?(controllerConfig.stick==='left'?'Linker Stick':'Rechter Stick')+' · '+PadAPI.BUTTONS[b.jump]+' Sprung · '+PadAPI.BUTTONS[b.dash]+' Dash · '+PadAPI.BUTTONS[b.push]+' Schubs · '+PadAPI.BUTTONS[b.throw]+' Wurf':'WASD · Leertaste · Shift · '+PadAPI.keyName(keyboardConfig.push)+' Schubs · '+PadAPI.keyName(keyboardConfig.throw)+' Wurf · 1–4 Emotionen · Enter Chat';
 if($('keyHelp').textContent!==msg)$('keyHelp').textContent=msg
}
function saveKeyboardConfig(c){keyboardConfig=PadAPI.normalizeKeyboard(c);storageSet('rp-keyboard-v1',keyboardConfig);renderKeyboardConfig();updateKeyHelp()}
function renderKeyboardConfig(){
 const container=$('keyboardBindings');container.replaceChildren();
 for(const a of PadAPI.KEY_ACTIONS){const row=el('div','controller-bind-row'),label=el('label','',a.label),select=el('select','controller-binding'),learn=el('button','controller-learn',keyboardLearn===a.id?'Drücke…':'Lernen');
  select.id='key-'+a.id;label.htmlFor=select.id;learn.type='button';for(const k of PadAPI.KEY_CHOICES)select.append(option(k,PadAPI.keyName(k)));select.value=keyboardConfig[a.id];
  select.addEventListener('change',()=>{keyboardLearn=null;saveKeyboardConfig(PadAPI.bindKey(keyboardConfig,a.id,select.value));$('keyboardBindNote').textContent='Belegung gespeichert.'});
  learn.addEventListener('click',()=>{keyboardLearn=keyboardLearn===a.id?null:a.id;renderKeyboardConfig();$('keyboardBindNote').textContent=keyboardLearn?'Drücke die gewünschte Taste (Esc bricht ab).':'Tastenlernen abgebrochen.'});
  row.append(label,select,learn);container.append(row)
 }
}
$('keyboardReset').addEventListener('click',()=>{keyboardLearn=null;saveKeyboardConfig(PadAPI.keyboardDefaults());$('keyboardBindNote').textContent='Standardbelegung wiederhergestellt.'});
renderKeyboardConfig();updateKeyHelp();
function renderControllerConfig(){
 const c=controllerConfig;$('controllerStick').value=c.stick;$('controllerDeadzone').value=String(Math.round(c.deadzone*100));$('controllerDeadzoneLabel').textContent=Math.round(c.deadzone*100)+' %';$('controllerSensitivity').value=String(Math.round(c.sensitivity*100));$('controllerSensitivityLabel').textContent=Math.round(c.sensitivity*100)+' %';$('controllerInvertX').checked=c.invertX;$('controllerInvertY').checked=c.invertY;
 const bindings=$('controllerBindings');bindings.replaceChildren();
 for(const a of PadAPI.ACTIONS){
   const row=el('div','controller-bind-row'),label=el('label','',a.label),select=el('select','controller-binding'),learn=el('button','controller-learn',controllerLearn===a.id?'Drücke…':'Lernen');
   select.id='bind-'+a.id;label.htmlFor=select.id;learn.type='button';learn.setAttribute('aria-label',a.label+' neu belegen');
   for(const [i,name] of PadAPI.BUTTONS.entries())select.append(option(String(i),name));
   select.value=String(c.bindings[a.id]);select.addEventListener('change',()=>{controllerLearn=null;saveControllerConfig(PadAPI.bindAction(controllerConfig,a.id,Number(select.value)));$('controllerBindNote').textContent='Belegung gespeichert. Doppelte Tasten werden getauscht.'});
   learn.addEventListener('click',()=>{controllerLearn=controllerLearn===a.id?null:a.id;renderControllerConfig();$('controllerBindNote').textContent=controllerLearn?'Drücke jetzt die gewünschte Controller-Taste.':'Tastenlernen abgebrochen.'});
   row.append(label,select,learn);bindings.append(row)
 }
}
function updateControllerStatus(output){
 const device=output.pad,connected=output.connected;
 const sig=connected?String(device.id)+'|'+String(device.mapping):'none';
 if($('controllerStatus').dataset.sig!==sig){
  $('controllerStatus').dataset.sig=sig;$('controllerStatus').classList.toggle('online',connected);
  $('controllerDevice').textContent=connected?(device.id||'Gamepad verbunden'):'Kein Controller erkannt';
  $('controllerHint').textContent=connected?(device.mapping==='standard'?'Verbunden · Standardbelegung erkannt':'Verbunden · Belegung im Menü prüfen'):(typeof navigator.getGamepads==='function'?'Per USB/Bluetooth verbinden und eine Taste drücken.':'Dieser Browser stellt die Gamepad API nicht bereit.');
  updateKeyHelp()
 }
 if(settingsTab==='controller'&&!$('settings').hidden){
   const stick=PadAPI.readStick(device,controllerConfig),pressed=[...PadAPI.readButtons(device)].map(i=>PadAPI.BUTTONS[i]);
   $('controllerDot').style.transform='translate('+Math.round(stick.x*19)+'px,'+Math.round(stick.z*19)+'px)';$('controllerTest').textContent='X '+stick.x.toFixed(2)+' · Y '+stick.z.toFixed(2);$('controllerButtonTest').textContent=pressed.length?pressed.join(' · '):'Keine Taste gedrückt'
 }
}
$('controllerStick').addEventListener('change',()=>saveControllerConfig({...controllerConfig,stick:$('controllerStick').value}));
$('controllerDeadzone').addEventListener('input',()=>saveControllerConfig({...controllerConfig,deadzone:Number($('controllerDeadzone').value)/100}));
$('controllerSensitivity').addEventListener('input',()=>saveControllerConfig({...controllerConfig,sensitivity:Number($('controllerSensitivity').value)/100}));
$('controllerInvertX').addEventListener('change',()=>saveControllerConfig({...controllerConfig,invertX:$('controllerInvertX').checked}));
$('controllerInvertY').addEventListener('change',()=>saveControllerConfig({...controllerConfig,invertY:$('controllerInvertY').checked}));
$('controllerReset').addEventListener('click',()=>{controllerLearn=null;saveControllerConfig(PadAPI.defaults());$('controllerBindNote').textContent='Standardbelegung wiederhergestellt.'});
renderControllerConfig();
window.addEventListener('gamepaddisconnected',()=>{pollController();if(!padInput.connected){padJumpPulse=padDashPulse=false;input()}});
window.addEventListener('gamepadconnected',pollController);
function applySettings(){renderer.quality=settings.quality;renderer.resolution=clamp(Number(settings.resolution)||100,55,100)/100;$('quality').value=settings.quality;$('frameLimit').value=String(settings.fps);$('resolution').value=settings.resolution;$('resolutionLabel').textContent=settings.resolution+'%';$('showNames').checked=settings.names;$('showFPS').checked=settings.fpsShow;$('fps').hidden=!settings.fpsShow;if(settings.quality!=='auto')renderer.qualityFactor=1;storageSet('rp2-settings',settings)}
applySettings();
function selectSettingsTab(tab){
 settingsTab=['controller','keyboard'].includes(tab)?tab:'graphics';controllerLearn=null;keyboardLearn=null;
 for(const n of ['graphics','controller','keyboard']){$(n+'Page').hidden=settingsTab!==n;$(n+'Tab').classList.toggle('chosen',settingsTab===n)}
 if(settingsTab==='controller'){renderControllerConfig();pollController()}if(settingsTab==='keyboard')renderKeyboardConfig()
}
function openSettings(tab='graphics'){
 setEmoteMenu(false);resetInput();$('settings').hidden=false;selectSettingsTab(tab);
 $('liveCustom').hidden=!(state?.settings.game==='sandbox'&&state.host===playerId&&state.phase==='playing');if(!$('liveCustom').hidden)makeRuleOptions($('liveRules'),state.settings.custom)
}
$('menuSettings').addEventListener('click',()=>openSettings('graphics'));$('menuController').addEventListener('click',()=>openSettings('controller'));$('gameSettings').addEventListener('click',()=>openSettings('graphics'));
$('graphicsTab').addEventListener('click',()=>selectSettingsTab('graphics'));$('controllerTab').addEventListener('click',()=>selectSettingsTab('controller'));
$('keyboardTab').addEventListener('click',()=>selectSettingsTab('keyboard'));
$('closeSettings').addEventListener('click',()=>{controllerLearn=null;keyboardLearn=null;$('settings').hidden=true;resetInput()});
$('quality').addEventListener('change',()=>{settings.quality=$('quality').value;applySettings()});$('frameLimit').addEventListener('change',()=>{settings.fps=Number($('frameLimit').value);applySettings()});$('resolution').addEventListener('input',()=>{settings.resolution=Number($('resolution').value);applySettings()});$('showNames').addEventListener('change',()=>{settings.names=$('showNames').checked;applySettings()});$('showFPS').addEventListener('change',()=>{settings.fpsShow=$('showFPS').checked;applySettings()});
function selectedRules(container){return [...container.querySelectorAll('input:checked')].map(e=>e.value)}
function makeRuleOptions(container,selected,change){container.replaceChildren();for(const r of RULES.filter(r=>r.id!=='chaos')){const label=el('label','rule-option'),check=el('input');check.type='checkbox';check.value=r.id;check.checked=selected.includes(r.id);check.addEventListener('change',()=>{let options=selectedRules(container);if(options.length>3){check.checked=false;toast('Maximal drei Regeln gleichzeitig.');return}if(change)change()});label.append(check,el('span','',r.name));container.append(label)}}
$('applyRules').addEventListener('click',()=>{send({type:'config',settings:{custom:selectedRules($('liveRules'))}});$('settings').hidden=true;toast('Sandbox-Physik geändert')});
function sendConfig(){send({type:'config',settings:{game:$('hostGame').value,duration:Number($('hostDuration').value),interval:Number($('hostInterval').value),map:$('hostMap').value,custom:selectedRules($('lobbyRules'))}})}
for(const id of ['hostGame','hostDuration','hostInterval','hostMap'])$(id).addEventListener('change',sendConfig);
$('startRound').addEventListener('click',()=>send({type:'start'}));
function updateLobby(s){
 const waiting=s.phase==='waiting'||(s.phase==='countdown'&&s.mode!=='practice');
 const wasLobby=!$('lobby').hidden,from=focusedChatInput;
 $('lobby').hidden=!waiting;$('liveSocial').hidden=waiting;
 if(chatRoomRequested!==s.room){chatRoomRequested=s.room;send({type:'chat_history'})}
 renderRoomRosters(s);
 if(!waiting&&wasLobby&&from==='roomChatInput'){$('liveChatInput').value=$('roomChatInput').value;setLiveDrawer('chat',true)}
 if(waiting&&!wasLobby&&from==='liveChatInput'){$('roomChatInput').value=$('liveChatInput').value;setLiveDrawer(null);$('roomChatBody').hidden=false;$('roomChatToggle').textContent='−';$('roomChatToggle').setAttribute('aria-expanded','true');$('roomChatInput').focus()}
 if(waiting){chatUnread=0;updateUnread()}else return;

 const host=s.host===playerId&&s.mode==='private'&&s.phase==='waiting';
 $('lobbyHeading').textContent=s.mode==='private'?'PRIVATE LOBBY':'MATCH-LOBBY';$('lobbyPlayers').textContent=s.players.length+'/16';$('lobbyTitle').textContent=s.phase==='countdown'?'Start in '+Math.ceil(s.time)+'s':'Warte auf Mitspieler';$('inviteCode').textContent=s.room;$('lobbyShare').hidden=s.mode==='practice';$('hostConfig').hidden=!host;$('hostRules').hidden=!(host&&s.settings.game==='sandbox');$('startRound').hidden=!host;$('lobbyHint').textContent=host?'Stimme ab oder wähle deine Einstellungen. Starte die Runde, wenn alle bereit sind.':s.phase==='countdown'?'Die nächste Arena startet automatisch. Stimme noch schnell ab.':'Der Host startet die Runde bzw. der Server startet automatisch.';
 const configSig=JSON.stringify(s.settings);if($('hostConfig').dataset.sig!==configSig&&host){$('hostConfig').dataset.sig=configSig;$('hostGame').value=s.settings.game;$('hostDuration').value=String(s.settings.duration);$('hostInterval').value=String(s.settings.interval);$('hostMap').value=s.settings.map;makeRuleOptions($('lobbyRules'),s.settings.custom,sendConfig)}
 const votes=$('mapVotes'),voteSig=JSON.stringify(s.votes)+s.settings.map;if(votes.dataset.sig!==voteSig){votes.dataset.sig=voteSig;votes.replaceChildren();for(const m of MAPS){const n=Object.values(s.votes).filter(v=>v===m.id).length;const b=el('button','map-vote'+(s.votes[playerId]===m.id?' active':''));b.style.setProperty('--map',m.palette.base);b.disabled=s.settings.map!=='vote';const img=el('img','map-art');img.src='/assets/map-'+m.id+'.png';img.alt=m.name;const info=el('div','map-vote-info');info.append(el('span','',m.name),el('small','',String(n)+' Stimmen'));b.append(img,info);b.addEventListener('click',()=>send({type:'vote',map:m.id}));votes.append(b)}}
 $('voteHint').textContent=s.settings.map==='vote'?'Wähle deine Map':'Map festgelegt: '+getMap(s.settings.map).name;

}
function updateHud(){
 if(!state||reconnecting)return;const s=state,me=s.players.find(p=>p.id===playerId),game=s.settings.game;
 if(me?.profileAward)award(me.profileAward);
 let t=Math.ceil(game==='endless'&&s.phase==='playing'?s.clock:s.time);$('roundTime').textContent=s.phase==='waiting'?'—':String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0');$('roundLabel').textContent=s.phase==='countdown'?'NÄCHSTE RUNDE':MODES.find(m=>m.id===game)?.name.toUpperCase()+' · '+s.round;$('timebar').style.width=(s.phase==='playing'&&game!=='endless'?s.time/s.settings.duration*100:100)+'%';
 $('mapLabel').textContent=getMap(s.map).name.toUpperCase();$('ruleIcon').textContent=s.rule.icon;$('ruleName').textContent=s.rule.name;$('ruleDesc').textContent=s.rule.drift?s.rule.desc+' · '+((s.special?.rotation||0)*90)+'°':s.rule.stomp?s.rule.desc+' · '+(s.special?.stomp==='warning'?'ACHTUNG':s.special?.stomp==='active'?'IMPULS':''):s.rule.desc;$('ruleTime').textContent=game==='sandbox'?'CUSTOM':Math.ceil(s.ruleTime)+'s';$('ruleBar').style.width=game==='sandbox'?'100%':Math.max(0,Math.min(100,s.ruleTime/s.settings.interval*100))+'%';
 const ruleTheme=RPData.THEMES[RPData.dominantTheme(s.rule)]||RPData.THEMES.normal,accent=ruleTheme.edge||'#83f1ed';
 $('ruleIcon').style.color=accent;$('ruleIcon').style.borderColor=accent;$('ruleName').style.color=accent;$('ruleBar').style.background=accent;
 const ruleSig=s.rule.id+(s.rule.parts||[]).join();
 if(previousRule!==ruleSig&&s.phase==='playing'){if(previousRule){$('ruleChangeName').textContent=s.rule.icon+' '+s.rule.name;$('ruleChangeDesc').textContent=s.rule.desc;$('ruleChange').style.setProperty('--rule-accent',accent);$('ruleChange').hidden=false;clearTimeout(ruleChangeTimer);ruleChangeTimer=setTimeout(()=>$('ruleChange').hidden=true,1700)}tone(300,.18);previousRule=ruleSig}
 for(const e of s.events||[]){if(e.id<=lastEvent)continue;lastEvent=e.id;if(e.type==='warning'||e.type==='moderation')toast(e.text)}
 if(me){$('lives').textContent='● '.repeat(me.lives)+'○ '.repeat(3-me.lives);$('scoreLabel').textContent=game==='race'?'RUNDE / CP':game==='hill'?'KONTROLLE':'ENERGIE';$('score').textContent=game==='race'?Math.min(2,me.laps+1)+'/2 · '+(me.checkpoint+1):me.score;$('dash').textContent=me.dash>0?me.dash.toFixed(1)+'s':'BEREIT';
  const cd=me.sabCooldown||0;$('sabCooldown').textContent=cd>.05?cd.toFixed(1)+'s':'BEREIT';$('sabCooldown').classList.toggle('charging',cd>.05);$('sabCooldown').title=me.sabTarget?'Ziel: '+(s.players.find(p=>p.id===me.sabTarget)?.name||'Spieler'):'Nahe an einen Gegner herangehen';
  for(const id of ['pushButton','throwButton']){$(id).classList.toggle('charging',cd>.05);$(id).disabled=cd>.05||!me.active||me.launching||!!me.heldBy||me.grabbing}

  if(lastScore!==null&&me.score>lastScore&&prevRound===s.round){tone(760,.1);if(game!=='hill')toast(game==='race'?'CHECKPOINT!':'+1 ENERGIE')}
  if(lastLives!==null&&me.lives<lastLives&&prevRound===s.round){tone(170,.25);toast(me.fallReason||'LEBEN VERLOREN')}
  if(lastSpawn!==null&&me.spawnSeq!==lastSpawn&&me.spawnReason==='fall'&&prevRound===s.round)toast('Wiedereinstieg auf sicherer Plattform');lastSpawn=me.spawnSeq;lastScore=me.score;lastLives=me.lives
 }prevRound=s.round;
 const nextSpectator=s.phase==='playing'&&me&&!me.active&&!me.lives;
 if(nextSpectator&&!spectator){renderer.spectator={yaw:0,zoom:1,panX:0,panZ:0};resetInput()}spectator=!!nextSpectator;$('cameraTools').hidden=!spectator;$('touch').style.visibility=spectator?'hidden':'';$('sabTouch').hidden=!(s.phase==='playing'&&me?.active);$('emotePanel').hidden=!(s.phase==='playing'&&me?.active);if($('emotePanel').hidden)setEmoteMenu(false);
 const list=[...s.players].sort((a,b)=>game==='hill'||game==='team'?b.score-a.score||b.lives-a.lives:game==='race'?(b.laps*4+b.checkpoint)-(a.laps*4+a.checkpoint):b.lives-a.lives||b.score-a.score);
 $('playerCount').textContent=s.players.length+'/16';$('teamScores').hidden=game!=='team';if(game==='team')$('teamScores').replaceChildren(el('span','team-blue','BLAU '+s.teamScores[0]),el('span','team-red','ROT '+s.teamScores[1]));
 const leaders=$('leaders'),signature=JSON.stringify(list.map(p=>[p.id,p.score,p.lives,p.connected,p.checkpoint,p.laps,p.team]));if(leaders.dataset.sig!==signature){leaders.dataset.sig=signature;leaders.replaceChildren();let top=list.slice(0,7);if(me&&!top.some(p=>p.id===me.id))top.push(me);for(const p of top){const row=el('div','leader'+(p.id===playerId?' me':''));row.append(el('span','rank',String(list.indexOf(p)+1)),el('span','dot'),el('span','pname',p.name+(p.bot?' · Bot':p.connected?'':' · off')),el('span','points',game==='race'?p.laps+'/2 · '+p.checkpoint:p.lives+'♥ '+p.score));row.children[1].style.background=game==='team'?(p.team===0?'#64b9ff':'#ff8290'):p.color;leaders.append(row)}}
 updateLobby(s);
 const ov=$('overlay'),body=$('overlayInner');let mode='',title='',subtitle='';
 if(s.phase==='countdown'&&$('lobby').hidden){mode='countdown';title=String(Math.max(1,Math.ceil(s.time)));subtitle='Runde startet gleich'}
 else if(s.phase==='results'){mode='results';title=game==='team'?(s.winningTeam===null?'Unentschieden':(s.winningTeam===0?'Team Blau':'Team Rot')+' gewinnt'):'Rundenende';subtitle='Nächste Runde in '+Math.ceil(s.time)+'s'}
 else if(s.phase==='playing'&&me&&!me.active){mode='spectate';title=me.lives?'RESPAWN':'ZUSCHAUER';subtitle=me.lives?(me.fallReason||'Aus der Arena gefallen')+' · in '+Math.max(1,Math.ceil(me.respawn))+'s zurück.':'Freie Kamera aktiv · WASD verschiebt die Ansicht.'}
 ov.hidden=!mode;const sig=mode+'|'+title+'|'+subtitle+'|'+s.round;
 if(mode&&body.dataset.sig!==sig){body.dataset.sig=sig;body.replaceChildren(el('div',mode==='countdown'?'big':'overlay-title',title));if(mode==='results'){const pod=el('div','podium');for(let i=0;i<s.winner.length;i++){const p=s.winner[i],r=el('div');r.append(el('span','',(i+1)+'. '+p.name),el('strong','',p.lives+'♥ · '+p.score+' Pkt'));pod.append(r)}body.append(pod);if(me?.profileAward)body.append(el('p','','+'+me.profileAward.coins+' ◈ · +'+me.profileAward.xp+' XP'))}body.append(el('p','',subtitle));}
 if(spectator&&mode==='spectate'){ov.style.alignItems='start';ov.style.paddingTop='76px'}else{ov.style.alignItems='center';ov.style.paddingTop='0'}
}
function smooth(s,dt){
 if(!renderState||renderState.round!==s.round||renderState.map!==s.map){renderState={...s,players:s.players.map(p=>({...p}))};return renderState}
 const old=new Map(renderState.players.map(p=>[p.id,p])),alpha=1-Math.exp(-dt*23);
 const oldB=new Map((renderState.bumps||[]).map(b=>[b.id,b]));
 const oldPulse=renderState.special?.pulse,newPulse=s.special?.pulse;const special={...s.special,pulse:oldPulse&&newPulse&&oldPulse.cycle===newPulse.cycle&&oldPulse.phase===newPulse.phase?{...newPulse,r:oldPulse.r+(newPulse.r-oldPulse.r)*alpha}:newPulse};
 renderState={...s,special,size:renderState.size+(s.size-renderState.size)*alpha,tiltX:renderState.tiltX+(s.tiltX-renderState.tiltX)*alpha,tiltZ:renderState.tiltZ+(s.tiltZ-renderState.tiltZ)*alpha,bumps:s.bumps.map(b=>{const a=oldB.get(b.id);return a?{...b,x:a.x+(b.x-a.x)*alpha,z:a.z+(b.z-a.z)*alpha}:b}),players:s.players.map(p=>{
  const a=old.get(p.id);if(!a||!p.active||a.spawnSeq!==p.spawnSeq||!a.active)return {...p};
  let face=p.face-a.face;while(face>Math.PI)face-=2*Math.PI;while(face<-Math.PI)face+=2*Math.PI;
  const v={...p,sabAnim:a.sabAnim&&p.sabAnim&&a.sabAnim.kind===p.sabAnim.kind&&a.sabAnim.role===p.sabAnim.role?{...p.sabAnim,age:a.sabAnim.age+(p.sabAnim.age-a.sabAnim.age)*alpha}:p.sabAnim,x:a.x+(p.x-a.x)*alpha,y:a.y+(p.y-a.y)*alpha,z:a.z+(p.z-a.z)*alpha,face:a.face+face*alpha,scale:a.scale+(p.scale-a.scale)*alpha};
  const map=getMap(s.map),rad=RPData.playerRadius(v.scale),lo=s.rule.flip?v.y-RPData.playerHeight(v.scale):v.y,hi=s.rule.flip?v.y:v.y+RPData.playerHeight(v.scale);
  if(!p.launching&&!p.heldBy&&map.blocks.some(b=>RPData.floorAt(map,b.x,b.z,s.size,s.broken)&&lo<b.h+b.x*s.tiltX+b.z*s.tiltZ-.02&&hi>b.x*s.tiltX+b.z*s.tiltZ&&RPData.overlapsBlock(v.x,v.z,rad,b))){v.x=p.x;v.z=p.z;v.y=p.y}
  return v;
 })};return renderState
}
function updateLabels(data){
 const visible=new Set();
 for(const p of data){if(!settings.names&&!p.emote)continue;visible.add(p.id);let n=labels.get(p.id);
  if(!n){n=el('div','name-label'+(p.me?' self':''));const bubble=el('span','emote-bubble');bubble.append(el('span','emotion-icon'),el('span','emotion-caption'));n.append(el('span','name-text'),bubble);$('nameLabels').append(n);labels.set(p.id,n)}
  n.firstChild.textContent=p.name+(p.bot?' · BOT':'');n.firstChild.hidden=!settings.names;n.classList.toggle('no-name',!settings.names);
  const bubble=n.lastChild,emoji=p.emote||'',meta=QUICK_EMOTES.find(e=>e.icon===emoji);bubble.hidden=!emoji;
  if(bubble.dataset.emotion!==emoji){bubble.dataset.emotion=emoji;bubble.dataset.kind=meta?.id||'other';bubble.firstChild.textContent=emoji;bubble.lastChild.textContent=meta?.speech||'';bubble.lastChild.hidden=!meta}
  n.classList.toggle('bubble-left',p.point.x>($('world').clientWidth||window.innerWidth||800)-145);
  n.style.transform='translate3d('+p.point.x+'px,'+p.point.y+'px,0) translate(-50%,-100%)'
 }
 for(const [id,n] of labels){if(!visible.has(id)){n.remove();labels.delete(id)}}
}
let count=0,fpsTime=performance.now(),fpsAvg=60;
function animate(now){
 requestAnimationFrame(animate);pollController();
 const limit=Number(settings.fps);if(limit&&now-lastFrame<1000/limit-2)return;const dt=Math.min(.1,(now-lastFrame)/1000);lastFrame=now;let time=now/1000;count++;
 if(now-fpsTime>=1000){const fps=count*1000/(now-fpsTime);fpsAvg=fpsAvg*.5+fps*.5;$('fps').textContent=Math.round(fps)+' FPS';fpsTime=now;count=0;if(settings.quality==='auto'){const target=limit||60;if(fpsAvg<target*.72)renderer.qualityFactor=Math.max(.56,renderer.qualityFactor-.06);else if(fpsAvg>target*.93)renderer.qualityFactor=Math.min(1,renderer.qualityFactor+.025)}}
 if(joined&&state){const s=smooth(state,dt),me=s.players.find(p=>p.id===playerId),data=renderer.render(s,me,time,dt,false,spectator);updateLabels(data)}
 else{
  const map=MAPS[previewIndex];preview.map=map.id;preview.bumps=Array.from({length:map.bumps},(_,i)=>({id:i,x:Math.cos(time*.4+i*6.28/map.bumps)*map.orbit,z:Math.sin(time*.4+i*6.28/map.bumps)*map.orbit,r:.95,kind:map.id==='ice'?'snow':map.id==='volcano'?'rock':'bumper'}));preview.cores=Array.from({length:12},(_,i)=>({id:i,x:Math.sin(i*2.39)*7.5,z:Math.cos(i*2.39)*7.5}));preview.players=Array.from({length:4},(_,i)=>({id:'demo'+i,x:Math.cos(time*.27+i*1.57)*4.7,z:Math.sin(time*.27+i*1.57)*4.7,y:Math.max(0,Math.sin(time*1.8+i)*.75),face:-time*.27-i*1.57,color:['#65e4ff','#fbc46b','#ca9cff','#74e4ae'][i],skin:i===0?profile.skin:SKINS[i].id,active:true,scale:1,vx:3,vz:3,inv:0,knock:0}));renderer.render(preview,null,time,dt,true);if(labels.size)updateLabels([])
 }
}
updateServer(false);connect();requestAnimationFrame(animate);
