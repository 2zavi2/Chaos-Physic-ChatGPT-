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
['magnet','MAGNETFELD','Spieler ziehen sich gegenseitig an.','⌁',{magnet:true}],
['mini','MINI-MODUS','Alle Charaktere werden winzig.','·',{scale:.62,speed:1.2}],
['giant','GIANT MODE','Alle werden riesig und stoßen stärker.','⬡',{scale:1.65,speed:.85}],
['tilt','TILT ARENA','Der Boden neigt sich und zieht dich nach unten.','◩',{tilt:true}],
['quake','ERDBEBEN','Der Boden bebt und stößt dich weg.','≈',{quake:true}],
['teleport','TELEPORT','Alle werden regelmäßig neu positioniert.','◎',{teleport:true}],
['ragdoll','RAGDOLL','Bei Zusammenstößen stolperst du kurz.','⤵',{ragdoll:true}],
['blackhole','BLACK HOLE','Der Wirbel in der Mitte zieht dich an.','◉',{blackhole:true}],
['chaos','CHAOS MODE','Drei kompatible Regeln sind gleichzeitig aktiv.','✴',{chaos:true}],
['slow','SLOW MOTION','Die Physik läuft verlangsamt.','◷',{slow:.52}],
['superjump','SUPER JUMP','Extrem hohe Sprünge.','↑',{jump:15}],
['flip','GRAVITY FLIP','Du wirst zur oberen Kraftfeld-Ebene gezogen.','↥',{flip:true}]
].map(([id,name,desc,icon,params])=>({id,name,desc,icon,...params}));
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
const EMOTES=['👋','😄','🔥','GG','⚡','🎉'];
const RACE=[[-6,0],[0,-6],[6,0],[0,6]];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const getMap=id=>MAPS.find(m=>m.id===id)||MAPS[0];
function floorAt(map,x,z,size=18,broken=[]){if(Math.abs(x)>size||Math.abs(z)>size)return false;return map.tiles.some((t,i)=>!broken.includes(i)&&Math.abs(x-t.x)<=t.w/2&&Math.abs(z-t.z)<=t.d/2)}
function clippedTiles(map,size,broken=[]){return map.tiles.map((t,i)=>{const a=Math.max(-size,t.x-t.w/2),b=Math.min(size,t.x+t.w/2),c=Math.max(-size,t.z-t.d/2),d=Math.min(size,t.z+t.d/2);return {...t,id:i,x:(a+b)/2,z:(c+d)/2,w:b-a,d:d-c,broken:broken.includes(i)}}).filter(t=>t.w>.02&&t.d>.02)}
return {RULES,MODES,MAPS,SKINS,EMOTES,RACE,clamp,getMap,floorAt,clippedTiles};
});
