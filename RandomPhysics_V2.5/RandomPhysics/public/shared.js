/* Shared game definitions. Original assets and levels, no external dependencies. */
(function(root,factory){const data=factory();if(typeof module==='object')module.exports=data;else root.RP=data})(typeof globalThis!=='undefined'?globalThis:this,()=>{
const RULES=[
['normal','NORMAL','Standardphysik – sammle Energie.', '◈',{}],
['moon','MONDGRAVITATION','Leichte Schwerkraft und lange Sprünge.','☾',{g:7,jump:8,drag:8}],
['ice','GLATTEIS','Du rutschst beim Abbremsen weiter.','❄',{drag:1.15,speed:1.15}],
['reverse','VERKEHRTE WELT','Alle Bewegungsrichtungen sind umgekehrt.','⇄',{reverse:true}],
['speed','HYPERSPEED','Deutlich höhere Geschwindigkeit.','⚡',{speed:1.65}],
['heavy','SCHWERKRAFT ×2','Du bist schwerer und springst niedriger.','↓',{g:48,jump:8,speed:.9}],
['bounce','GUMMIBODEN','Du hüpfst automatisch.','↟',{bounce:true,jump:11}],
['wind','STURMBÖEN','Wechselnde Seitenwinde schieben dich.','≋',{wind:true}],
['shrink','SCHRUMPFZONE','Die Arena zieht sich zusammen.','⊡',{shrink:true}],
['magnet','MAGNETFELD','Spieler ziehen sich im Umkreis von 18 Metern deutlich an.','⌁',{magnet:true}],
['mini','MINI-MODUS','Alle Charaktere werden winzig.','·',{scale:.62,speed:1.2}],
['giant','GIANT MODE','Alle werden riesig und stoßen stärker.','⬡',{scale:1.65,speed:.85}],
['tilt','TILT ARENA','Der Boden neigt sich und zieht dich nach unten.','◩',{tilt:true}],
['quake','ERDBEBEN','Der Boden bebt und stößt dich weg.','≈',{quake:true}],
['sandstorm','SANDSTURM','Sand und wechselnde Böen bremsen dich.','≋',{wind:true,speed:.83,drag:7}],
['ragdoll','RAGDOLL','Bei Zusammenstößen stolperst du kurz.','⤵',{ragdoll:true}],
['blackhole','BLACK HOLE','Der Wirbel in der Mitte zieht dich an.','◉',{blackhole:true}],
['chaos','CHAOS MODE','Drei kompatible Regeln sind gleichzeitig aktiv.','✴',{chaos:true}],
['slow','SLOW MOTION','Die Physik läuft verlangsamt.','◷',{slow:.52}],
['superjump','SUPER JUMP','Extrem hohe Sprünge.','↑',{jump:15}],
['flip','GRAVITY FLIP','Du wirst zur oberen Kraftfeld-Ebene gezogen.','↥',{flip:true}],
['mud','SCHLAMMBODEN','Zäher Schlamm bremst Laufen, Dash und Springen.','▧',{speed:.48,drag:17,jump:6,dashPower:.55}],
['water','UNTERWASSER','Wasserwiderstand: langsamer laufen und sanft schweben.','≈',{g:10,speed:.70,drag:8,jump:7,slow:.8}],
['repulse','ABSTOSSUNG','Spieler stoßen sich im Umkreis von 14 Metern kräftig ab.','⇥',{repulse:true}],
['conveyor','FLIESSBAND','Der Boden bewegt Spieler in Pfeilrichtung.','➜',{conveyor:true}],
['pulse','SCHOCKWELLEN','Warnring beachten und über die auslaufende Welle springen.','◎',{pulse:true}],
['spring','FEDERFELD','Leuchtende Bodenfelder katapultieren dich nach oben.','↟',{spring:true}],
['electric','STROMFELDER','Rote Warnfelder laden sich auf und stossen dich weg.','ϟ',{electric:true}],
['bumperrush','BUMPER RUSH','Mehr und schnellere bewegliche Stoßkörper.','●',{bumperRush:true}],
['dashrush','DASH FRENZY','Sehr kurze Dash-Abklingzeit und stärkere Sprints.','»',{dashCooldown:.85,dashPower:1.15}],
['nojump','BODENHAFTUNG','Normales Springen ist gesperrt. Dash funktioniert weiterhin.','⊥',{noJump:true}],
['cyclone','ZYKLON','Ein Wirbel dreht alle Spieler um die Arenamitte.','⟳',{cyclone:true}],
['outward','ANTI-GRAVITATIONSFELD','Ein Kraftfeld drückt dich vom Zentrum weg.','⤢',{outward:true}],
['airburst','AUFWIND','Leuchtende Luftsäulen heben Spieler in die Luft.','⇈',{airburst:true}],
['stomp','GRAVITATIONSIMPULS','Warnsignal: Die Schwerkraft wird periodisch extrem stark.','⇣',{stomp:true}],
['boost','TURBOFELDER','Leuchtende Pfeilfelder beschleunigen dich kräftig.','»',{boost:true}],
['drift','ROTIERENDE STEUERUNG','Die Steuerung dreht sich alle vier Sekunden um 90 Grad.','↻',{drift:true}],
['momentum','IMPULSWAHNSINN','Kaum Reibung, enorme Beschleunigung und lange Dashes.','➠',{momentum:true,drag:.68,speed:1.55,dashPower:1.4}],
['doublejump','DOPPELSPRUNG','Drücke Springen in der Luft erneut für einen zweiten Sprung.','⇧',{doubleJump:true}]
].map(([id,name,desc,icon,params])=>({id,name,desc,icon,...params}));
// Every rule owns a distinct palette and material. Client blends themed palettes during switches.
const THEMES={
normal:{material:null},
moon:{material:16,sky:'#090d2b',fog:'#39476f',base:'#4a5377',top:'#8c99bb',edge:'#b1caff',accent:'#ead8ff',dark:'#29334b',detail:'stars'},
ice:{material:7,sky:'#174663',fog:'#87bedf',base:'#4b91bf',top:'#b2e9f8',edge:'#d8ffff',accent:'#78d6ff',dark:'#305e82',detail:'snow'},
reverse:{material:12,sky:'#321a52',fog:'#7f549c',base:'#554170',top:'#9776bb',edge:'#e0afff',accent:'#ff83df',dark:'#30234d',detail:'arrows'},
speed:{material:12,sky:'#142b46',fog:'#346ba4',base:'#285f84',top:'#3b9ab2',edge:'#6cf5ff',accent:'#e9ff91',dark:'#193951',detail:'speed'},
heavy:{material:14,sky:'#302a36',fog:'#75645c',base:'#51463e',top:'#a48b72',edge:'#ffba72',accent:'#ffc486',dark:'#3a3031',detail:'heavy'},
bounce:{material:15,sky:'#244754',fog:'#67a58f',base:'#356c58',top:'#74b899',edge:'#b1ffb6',accent:'#ffef9d',dark:'#2b4a43',detail:'springs'},
wind:{material:16,sky:'#566980',fog:'#8697ab',base:'#54677b',top:'#a0b7cb',edge:'#d0edff',accent:'#b2d8fa',dark:'#384f68',detail:'wind'},
shrink:{material:12,sky:'#3d1826',fog:'#975558',base:'#683d46',top:'#a45b59',edge:'#ff765f',accent:'#ffc175',dark:'#3f2936',detail:'shrink'},
magnet:{material:12,sky:'#303052',fog:'#7165a6',base:'#454a80',top:'#807dbe',edge:'#b0a7ff',accent:'#87edff',dark:'#2c3457',detail:'magnet'},
mini:{material:15,sky:'#243b4f',fog:'#62a4a6',base:'#3e8b88',top:'#75cec1',edge:'#a1fff1',accent:'#f2ff91',dark:'#24505c',detail:'mini'},
giant:{material:14,sky:'#2d263e',fog:'#8f6c68',base:'#79514c',top:'#ac8069',edge:'#ffd0a1',accent:'#ff8e78',dark:'#523a3b',detail:'heavy'},
tilt:{material:12,sky:'#162c43',fog:'#608da6',base:'#46677b',top:'#8ca7bb',edge:'#ffce81',accent:'#f9edb7',dark:'#2c485c',detail:'tilt'},
quake:{material:14,sky:'#422731',fog:'#a36e65',base:'#654841',top:'#af8873',edge:'#ffaf67',accent:'#f9db97',dark:'#4b3034',detail:'quake'},
sandstorm:{material:11,sky:'#734731',fog:'#c5a16b',base:'#8f6846',top:'#d0b680',edge:'#ffdf9a',accent:'#fff0b6',dark:'#684b3e',detail:'sand'},
ragdoll:{material:15,sky:'#482c47',fog:'#a16691',base:'#8d5684',top:'#bd82b4',edge:'#ffabe6',accent:'#ffe1a3',dark:'#573650',detail:'springs'},
blackhole:{material:12,sky:'#100d2b',fog:'#483071',base:'#312a5d',top:'#65518f',edge:'#b690ff',accent:'#f78afb',dark:'#201d3f',detail:'void'},
slow:{material:16,sky:'#24394c',fog:'#7795a2',base:'#547384',top:'#a3bfc5',edge:'#b5edf0',accent:'#ffe3a2',dark:'#314958',detail:'slow'},
superjump:{material:15,sky:'#214235',fog:'#5f9478',base:'#4b8065',top:'#82c096',edge:'#b3ffc2',accent:'#ffe47c',dark:'#305142',detail:'spring'},
flip:{material:12,sky:'#23264c',fog:'#5969a0',base:'#465384',top:'#8198c3',edge:'#adbcff',accent:'#f3b2ff',dark:'#30365c',detail:'flip'},
mud:{material:13,sky:'#403d31',fog:'#8b795f',base:'#635445',top:'#977655',edge:'#e4c291',accent:'#b4e085',dark:'#483c34',detail:'mud'},
water:{material:10,sky:'#0a354e',fog:'#27758d',base:'#24617c',top:'#4aa8bc',edge:'#99fff1',accent:'#75d9ff',dark:'#174251',detail:'water'},
repulse:{material:12,sky:'#45233d',fog:'#a5628d',base:'#85496f',top:'#bb7da3',edge:'#ffb2da',accent:'#d9b8ff',dark:'#4d3152',detail:'repulse'},
conveyor:{material:17,sky:'#26343c',fog:'#728795',base:'#4c6170',top:'#88a1ad',edge:'#ffe19a',accent:'#ffb258',dark:'#334751',detail:'conveyor'},
pulse:{material:12,sky:'#251b42',fog:'#7358ad',base:'#51417e',top:'#8e75ba',edge:'#d2b3ff',accent:'#92eeff',dark:'#34294d',detail:'pulse'},
spring:{material:15,sky:'#184c42',fog:'#58a895',base:'#317f6e',top:'#79c6a9',edge:'#a8ffcb',accent:'#e6ff8c',dark:'#24554d',detail:'spring'},
electric:{material:12,sky:'#192c4c',fog:'#4d77aa',base:'#3d558c',top:'#7394c5',edge:'#a4edff',accent:'#fff07b',dark:'#233e64',detail:'electric'},
bumperrush:{material:14,sky:'#3d2728',fog:'#b46d53',base:'#725342',top:'#b48769',edge:'#ffb96a',accent:'#ff8564',dark:'#44332f',detail:'bumper'},
dashrush:{material:17,sky:'#123d43',fog:'#4f9d99',base:'#286a73',top:'#52a4a6',edge:'#9cfff0',accent:'#e9ff79',dark:'#1d4655',detail:'speed'},
nojump:{material:14,sky:'#333a44',fog:'#7d8b91',base:'#586976',top:'#a0adb0',edge:'#f9c27b',accent:'#fce7ab',dark:'#394950',detail:'heavy'},
cyclone:{material:12,sky:'#162945',fog:'#5e8098',base:'#385a79',top:'#729fbb',edge:'#95eaff',accent:'#e9f4b7',dark:'#203e56',detail:'cyclone'},
outward:{material:14,sky:'#462439',fog:'#9b5266',base:'#6e4058',top:'#b67a87',edge:'#ffae9b',accent:'#ffc872',dark:'#46283c',detail:'outward'},
airburst:{material:10,sky:'#164351',fog:'#6b9eac',base:'#397c8a',top:'#81c4d2',edge:'#b1fff2',accent:'#d7fafd',dark:'#245260',detail:'airburst'},
stomp:{material:14,sky:'#442c26',fog:'#8e614e',base:'#694a3b',top:'#ad8874',edge:'#ffd090',accent:'#ff8d62',dark:'#44312e',detail:'stomp'},
boost:{material:17,sky:'#30364c',fog:'#637197',base:'#45678c',top:'#7fadc9',edge:'#e5ff78',accent:'#ffdb65',dark:'#253854',detail:'boost'},
drift:{material:12,sky:'#381f55',fog:'#885eb0',base:'#5b4388',top:'#9f82c2',edge:'#efb7ff',accent:'#9bfaff',dark:'#3b2856',detail:'drift'},
momentum:{material:7,sky:'#173648',fog:'#548ea9',base:'#487f9b',top:'#a0c9df',edge:'#cefcff',accent:'#ffdf9a',dark:'#27495c',detail:'wind'},
doublejump:{material:15,sky:'#244635',fog:'#6a9c79',base:'#48846c',top:'#81c7a2',edge:'#c1ffbd',accent:'#ffed87',dark:'#2f5141',detail:'spring'},
chaos:{material:12,sky:'#34224e',fog:'#7258a0',base:'#5b4388',top:'#9279be',edge:'#dbbaff',accent:'#9bfaff',dark:'#362651',detail:'chaos'}
};
function themeParts(rule){return (rule?.parts?.length?rule.parts:[rule?.id||'normal']).filter(id=>id!=='normal'&&THEMES[id])}
const THEMES_PRIORITY=['ice','water','mud','sandstorm','conveyor','electric','pulse','blackhole','flip','shrink','airburst','stomp','boost','cyclone','outward','drift'];
function dominantTheme(rule){const parts=themeParts(rule);return THEMES_PRIORITY.find(id=>parts.includes(id))||parts[0]||'normal'}
const MODES=[
{id:'classic',name:'Energy Arena',desc:'3 Leben · Energiepunkte entscheiden bei Gleichstand'},
{id:'survival',name:'Last Man Standing',desc:'Wer als Letzter übrig bleibt, gewinnt'},
{id:'team',name:'Team Battle',desc:'Zwei Teams sammeln gemeinsam Energie'},
{id:'hill',name:'King of the Hill',desc:'Halte die Mitte möglichst lange ungestört'},
{id:'race',name:'Random Race',desc:'Erreiche alle Checkpoints in zwei Runden'},
{id:'endless',name:'Endless Survival',desc:'Überlebe immer häufigere Regelwechsel'},
{id:'sandbox',name:'Custom Sandbox',desc:'Wähle die Physikregeln und Rundendauer selbst'}];
const tile=(x,z,w,d,kind='base')=>({x,z,w,d,kind});
const block=(x,z,w,d,h,kind='crate')=>({x,z,w,d,h,kind});
const MAPS=[
{id:'space',name:'Space Station',subtitle:'Orbitaler Außenposten',palette:{sky:'#101c38',fog:'#344b70',base:'#546780',top:'#8196b0',edge:'#69e6ff',accent:'#ffcf73',dark:'#253c56'},tiles:[tile(0,0,20,20),tile(-11.5,0,3,12,'bridge'),tile(11.5,0,3,12,'bridge'),tile(0,-11.5,12,3,'bridge'),tile(0,11.5,12,3,'bridge'),tile(-16,0,6,15,'wing'),tile(16,0,6,15,'wing'),tile(0,-16,15,6,'wing'),tile(0,16,15,6,'wing')],blocks:[block(-6,-6,2.4,2.4,1.35,'reactor'),block(6,6,2.4,2.4,1.35,'reactor'),block(-6,6,2.4,2.4,1.35,'reactor'),block(6,-6,2.4,2.4,1.35,'reactor')],bumps:3,orbit:7,traction:1},
{id:'volcano',name:'Volcano',subtitle:'Lava, Fels und brüchige Inseln',palette:{sky:'#311c31',fog:'#8e3f36',base:'#4b3442',top:'#785b58',edge:'#ffae55',accent:'#ff643b',dark:'#402932'},tiles:[...[-12,0,12].flatMap(x=>[-12,0,12].map(z=>tile(x,z,10.4,10.4,(x&&z)?'fragile':'rock'))),...[-6,6].flatMap(x=>[-12,0,12].map(z=>tile(x,z,1.6,3.8,'bridge'))),...[-12,0,12].flatMap(x=>[-6,6].map(z=>tile(x,z,3.8,1.6,'bridge')))],blocks:[block(-3.5,-3.5,2,2,1.2,'rock'),block(3.5,3.5,2,2,1.2,'rock'),block(-12,12,2.3,2.3,1.3,'rock'),block(12,-12,2.3,2.3,1.3,'rock')],bumps:3,orbit:4,traction:1},
{id:'factory',name:'Industrial Factory',subtitle:'Förderbänder und Maschinen',palette:{sky:'#28323b',fog:'#667787',base:'#434e5e',top:'#72808c',edge:'#ffc56f',accent:'#f98d4f',dark:'#28323f'},tiles:[tile(0,0,36,36)],blocks:[block(-7,-7,3,3,1.7,'machine'),block(7,7,3,3,1.7,'machine'),block(-7,7,3,3,1.7,'machine'),block(7,-7,3,3,1.7,'machine')],belts:[{x:-11,z:0,w:4,d:29,dx:0,dz:1},{x:11,z:0,w:4,d:29,dx:0,dz:-1}],bumps:4,orbit:9,traction:1},
{id:'ice',name:'Ice Mountain',subtitle:'Gletscher und glatte Brücken',palette:{sky:'#8aadc8',fog:'#aac8e1',base:'#659caf',top:'#b2e3eb',edge:'#e6ffff',accent:'#9bfaff',dark:'#4d7b99'},tiles:[tile(0,0,20,20,'snow'),tile(-13.5,0,7,10,'bridge'),tile(13.5,0,7,10,'bridge'),tile(0,-13.5,10,7,'bridge'),tile(0,13.5,10,7,'bridge'),...[-13,13].flatMap(x=>[-13,13].map(z=>tile(x,z,9,9,'snow'))),...[-13,13].flatMap(x=>[-6.75,6.75].map(z=>tile(x,z,3.7,3.5,'bridge')))],blocks:[block(-6,-6,2.6,2.6,1.35,'ice'),block(6,6,2.6,2.6,1.35,'ice'),block(-6,6,2.6,2.6,1.35,'ice'),block(6,-6,2.6,2.6,1.35,'ice')],bumps:4,orbit:7,traction:.48}];
const SKINS=[
{id:'runner',name:'Runner',color:'#64dafa',level:1,cost:0,desc:'Leichter Standardanzug'},
{id:'astronaut',name:'Astronaut',color:'#edf3f9',level:1,cost:25,desc:'Raumanzug mit Goldvisier'},
{id:'robot',name:'Mech',color:'#d6a25f',level:2,cost:40,desc:'Industrieller Roboter'},
{id:'dino',name:'Raptor',color:'#64df98',level:2,cost:55,desc:'Grüner Dinosaurieranzug'},
{id:'knight',name:'Titan',color:'#b2abc9',level:3,cost:70,desc:'Futuristische Rüstung'},
{id:'neon',name:'Neon',color:'#d998ff',level:4,cost:100,desc:'Leuchtender Spezialanzug'}];
const QUICK_EMOTES=[
 {id:'angry',icon:'😠',label:'Wütend',speech:'GRR!',key:'1',direction:'↑'},
 {id:'laugh',icon:'😂',label:'Lachend',speech:'HAHA!',key:'2',direction:'→'},
 {id:'tease',icon:'😜',label:'Verspottend',speech:'ÄTSCH!',key:'3',direction:'←'},
 {id:'sad',icon:'😢',label:'Traurig',speech:'OH NEIN!',key:'4',direction:'↓'}
];
const LEGACY_EMOTES=['👋','😄','🔥','GG','⚡','🎉'];
const EMOTES=[...QUICK_EMOTES.map(e=>e.icon),...LEGACY_EMOTES];
const RACE=[[-6,0],[0,-6],[6,0],[0,6]];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const getMap=id=>MAPS.find(m=>m.id===id)||MAPS[0];
function floorAt(map,x,z,size=18,broken=[]){if(Math.abs(x)>size+1e-8||Math.abs(z)>size+1e-8)return false;return map.tiles.some((t,i)=>!broken.includes(i)&&Math.abs(x-t.x)<=t.w/2+1e-8&&Math.abs(z-t.z)<=t.d/2+1e-8)}
const playerRadius=scale=>.59*(scale||1);
const playerHeight=scale=>1.70*(scale||1);
const blockHeight=b=>b.h; // visible collision hull matches this height
const bumperHeight=b=>b.kind==='snow'||b.kind==='rock'?b.r*2:1.22;
function overlapsBlock(x,z,r,b){const dx=Math.max(0,Math.abs(x-b.x)-b.w/2),dz=Math.max(0,Math.abs(z-b.z)-b.d/2);return dx*dx+dz*dz<r*r}
function clippedTiles(map,size,broken=[]){return map.tiles.map((t,i)=>{const a=Math.max(-size,t.x-t.w/2),b=Math.min(size,t.x+t.w/2),c=Math.max(-size,t.z-t.d/2),d=Math.min(size,t.z+t.d/2);return {...t,id:i,x:(a+b)/2,z:(c+d)/2,w:b-a,d:d-c,broken:broken.includes(i)}}).filter(t=>t.w>.02&&t.d>.02)}
// Subtract previously drawn platform rectangles. Physics still owns the original union;
// this prevents coplanar pieces on Ice Mountain and bridge joins from flickering.
function surfaceTiles(map,size,broken=[]){
 const drawn=[],rect=t=>({l:t.x-t.w/2,r:t.x+t.w/2,b:t.z-t.d/2,f:t.z+t.d/2});
 for(const t of clippedTiles(map,size,broken)){if(t.broken)continue;let pieces=[rect(t)];
  for(const prev of drawn){const q=rect(prev);pieces=pieces.flatMap(p=>{const l=Math.max(p.l,q.l),r=Math.min(p.r,q.r),b=Math.max(p.b,q.b),f=Math.min(p.f,q.f);if(r-l<=.00001||f-b<=.00001)return [p];return [{l:p.l,r:l,b:p.b,f:p.f},{l:r,r:p.r,b:p.b,f:p.f},{l,r,b:p.b,f:b},{l,r,b:f,f:p.f}].filter(a=>a.r-a.l>.00001&&a.f-a.b>.00001)})}
  for(const a of pieces)drawn.push({...t,x:(a.l+a.r)/2,z:(a.b+a.f)/2,w:a.r-a.l,d:a.f-a.b});
 }return drawn
}
return {RULES,THEMES,themeParts,dominantTheme,MODES,MAPS,SKINS,EMOTES,QUICK_EMOTES,LEGACY_EMOTES,RACE,clamp,getMap,floorAt,clippedTiles,surfaceTiles,playerRadius,playerHeight,blockHeight,bumperHeight,overlapsBlock};
});
