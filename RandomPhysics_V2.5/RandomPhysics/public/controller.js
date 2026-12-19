/* Standard Gamepad API input. Kept independent of the renderer and network for testing. */
(function(root,factory){const API=factory();if(typeof module==='object')module.exports=API;else root.RPController=API})(typeof globalThis!=='undefined'?globalThis:this,()=>{
'use strict';
const ACTIONS=[
 {id:'jump',label:'Springen',button:0},
 {id:'dash',label:'Dash',button:1},
 {id:'push',label:'Schubsen',button:4},
 {id:'throw',label:'Werfen',button:5},
 {id:'angry',label:'😠 Wütend',button:12},
 {id:'laugh',label:'😂 Lachend',button:15},
 {id:'tease',label:'😜 Verspottend',button:14},
 {id:'sad',label:'😢 Traurig',button:13}
];
const BUTTONS=['A','B','X','Y','LB','RB','LT','RT','View','Menu','LS (Stick drücken)','RS (Stick drücken)','Steuerkreuz ↑','Steuerkreuz ↓','Steuerkreuz ←','Steuerkreuz →','Xbox / Guide'];
const DEFAULT_BINDINGS=Object.freeze(Object.fromEntries(ACTIONS.map(a=>[a.id,a.button])));
const defaults=()=>({stick:'left',deadzone:.16,sensitivity:1,invertX:false,invertY:false,bindings:{...DEFAULT_BINDINGS}});
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const number=(v,f)=>typeof v==='number'&&Number.isFinite(v)?v:f;
function normalizeConfig(value){
 const base=defaults(),c=value&&typeof value==='object'?value:{},raw=c.bindings&&typeof c.bindings==='object'?c.bindings:{},bindings={},used=new Set();
 // Valid saved maps stay unchanged; malformed or duplicate bindings are repaired without dropping actions.
 for(const a of ACTIONS){const n=raw[a.id];if(Number.isInteger(n)&&n>=0&&n<BUTTONS.length&&!used.has(n)){bindings[a.id]=n;used.add(n)}}
 for(const a of ACTIONS)if(bindings[a.id]===undefined){const n=!used.has(a.button)?a.button:BUTTONS.findIndex((_,i)=>!used.has(i));bindings[a.id]=n;used.add(n)}
 return {stick:c.stick==='right'?'right':'left',deadzone:clamp(number(c.deadzone,base.deadzone),.05,.40),sensitivity:clamp(number(c.sensitivity,1),.5,1.5),invertX:c.invertX===true,invertY:c.invertY===true,bindings};
}
function bindAction(config,action,button){
 const next=normalizeConfig(config);if(!ACTIONS.some(a=>a.id===action)||!Number.isInteger(button)||button<0||button>=BUTTONS.length)return next;
 const old=next.bindings[action],other=ACTIONS.find(a=>a.id!==action&&next.bindings[a.id]===button);
 if(other)next.bindings[other.id]=old;next.bindings[action]=button;return next;
}
function readButtons(pad){const out=new Set();for(let i=0;i<Math.min(pad?.buttons?.length||0,BUTTONS.length);i++){const b=pad.buttons[i];if(typeof b==='number'?b>=.55:b&&(b.pressed||b.value>=.55))out.add(i)}return out}
function readStick(pad,config){
 const c=normalizeConfig(config),i=c.stick==='right'?2:0;
 const x=clamp(number(pad?.axes?.[i],0),-1,1)*(c.invertX?-1:1),z=clamp(number(pad?.axes?.[i+1],0),-1,1)*(c.invertY?-1:1),d=Math.hypot(x,z);
 if(d<=c.deadzone)return {x:0,z:0};
 const strength=clamp((Math.min(d,1)-c.deadzone)/(1-c.deadzone)*c.sensitivity,0,1);
 return {x:x/d*strength,z:z/d*strength}
}
function selectPad(pads,current){
 const list=Array.from(pads||[]).filter(p=>p&&p.connected!==false&&p.axes?.length>=2&&p.buttons?.length>=4);
 return list.find(p=>p.index===current)||list.find(p=>p.mapping==='standard')||list[0]||null;
}
const idle=()=>({x:0,z:0,jump:false,dash:false,actions:[],pressed:[],connected:false,pad:null});
class Controller{
 constructor(config){this.config=normalizeConfig(config);this.index=null;this.identity='';this.previous=new Set();this.blocked=new Set();this.enabled=false;this.rearm=true}
 setConfig(config){this.config=normalizeConfig(config);this.reset()}
 reset(){this.enabled=false;this.rearm=true;this.blocked.clear()}
 poll(pads,enabled=true){
  const pad=selectPad(pads,this.index);if(!pad){this.index=null;this.identity='';this.previous.clear();this.blocked.clear();this.enabled=false;this.rearm=true;return idle()}
  const now=readButtons(pad),identity=String(pad.index)+'|'+String(pad.id),changed=identity!==this.identity;
  if(changed){this.index=pad.index;this.identity=identity;this.previous=new Set(now);this.rearm=true}
  const pressed=[...now].filter(n=>!this.previous.has(n));this.previous=new Set(now);
  if(this.rearm||enabled!==this.enabled){this.blocked=new Set(now);this.rearm=false}
  this.enabled=enabled;
  for(const n of [...this.blocked])if(!now.has(n))this.blocked.delete(n);
  const output={...idle(),connected:true,pad,pressed};
  if(!enabled)return output;
  const {x,z}=readStick(pad,this.config),bind=this.config.bindings,held=id=>now.has(bind[id])&&!this.blocked.has(bind[id]);
  return {...output,x,z,jump:held('jump'),dash:held('dash'),actions:ACTIONS.filter(a=>pressed.includes(bind[a.id])&&!this.blocked.has(bind[a.id])).map(a=>a.id)}
 }
}
const KEY_ACTIONS=[{id:'push',label:'Schubsen',key:'KeyQ'},{id:'throw',label:'Werfen',key:'KeyE'}];
const KEY_CHOICES=[...Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ').filter(k=>!'WASDR'.includes(k)).map(k=>'Key'+k),...Array.from('056789').map(k=>'Digit'+k),'BracketLeft','BracketRight','Semicolon','Quote','Comma','Period','Slash','Backslash','Minus','Equal','KeyY'].filter((k,i,a)=>a.indexOf(k)===i);
const keyName=key=>key.startsWith('Key')?key.slice(3):key.startsWith('Digit')?key.slice(5):({BracketLeft:'[',BracketRight:']',Semicolon:';',Quote:"'",Comma:',',Period:'.',Slash:'/',Backslash:'\\',Minus:'−',Equal:'=',Tab:'Tab'}[key]||key);
function keyboardDefaults(){return {push:'KeyQ',throw:'KeyE'}}
function normalizeKeyboard(value){const c=value&&typeof value==='object'?value:{},out=keyboardDefaults();for(const a of KEY_ACTIONS)if(KEY_CHOICES.includes(c[a.id]))out[a.id]=c[a.id];if(out.push===out.throw)out.throw=KEY_CHOICES.find(k=>k!==out.push&&k==='KeyE')||KEY_CHOICES.find(k=>k!==out.push);return out}
function bindKey(config,action,key){const c=normalizeKeyboard(config);if(!KEY_ACTIONS.some(a=>a.id===action)||!KEY_CHOICES.includes(key))return c;const other=action==='push'?'throw':'push';if(c[other]===key)c[other]=c[action];c[action]=key;return c}
return {ACTIONS,BUTTONS,DEFAULT_BINDINGS,defaults,normalizeConfig,bindAction,readButtons,readStick,selectPad,Controller,KEY_ACTIONS,KEY_CHOICES,keyName,keyboardDefaults,normalizeKeyboard,bindKey};
});
