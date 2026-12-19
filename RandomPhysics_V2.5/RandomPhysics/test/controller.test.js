'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const Pad=require('../public/controller'),RP=require('../public/shared');
function fake(index=0){return {index,id:'Xbox Wireless Controller',connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))}}
const press=(pad,n,down=true)=>{pad.buttons[n]={pressed:down,value:down?1:0}};
test('Xbox standard bindings and analog stick movement, diagonal normalization, A jump and B dash',()=>{
 const c=new Pad.Controller(),p=fake();c.poll([p],true);
 p.axes=[.68,-.54,0,0];press(p,0);press(p,1);const s=c.poll([p],true);
 assert.ok(s.x>0&&s.z<0&&Math.hypot(s.x,s.z)<=1);assert.equal(s.jump,true);assert.equal(s.dash,true);assert.deepEqual(s.actions,['jump','dash']);
 const again=c.poll([p],true);assert.ok(again.jump&&again.dash);assert.deepEqual(again.actions,[]);
 press(p,0,false);press(p,1,false);assert.equal(c.poll([p],true).jump,false);p.axes=[1,1,0,0];assert.ok(Math.abs(Math.hypot(...Object.values(c.poll([p],true)).slice(0,2))-1)<1e-8)
});
test('all four D-pad emotions trigger once per distinct press and coexist with movement and jump',()=>{
 const c=new Pad.Controller(),p=fake();c.poll([p],true);
 p.axes=[.8,0,0,0];press(p,0);
 for(const [button,action] of [[12,'angry'],[15,'laugh'],[14,'tease'],[13,'sad']]){
   press(p,button);const s=c.poll([p],true);assert.ok(s.actions.includes(action));assert.ok(s.jump&&s.x>.5);assert.ok(!c.poll([p],true).actions.includes(action));press(p,button,false);c.poll([p],true)
 }
 assert.deepEqual(RP.QUICK_EMOTES.map(e=>e.icon),['😠','😂','😜','😢']);assert.ok(RP.LEGACY_EMOTES.every(e=>RP.EMOTES.includes(e)));
});
test('config supports swap of duplicate bindings, malformed settings repair, right stick, inversion, deadzone and sensitivity',()=>{
 let config=Pad.bindAction(Pad.defaults(),'jump',15);assert.equal(config.bindings.jump,15);assert.equal(config.bindings.laugh,0);assert.equal(new Set(Object.values(config.bindings)).size,8);
 config=Pad.normalizeConfig({stick:'right',deadzone:.25,sensitivity:1.5,invertX:true,invertY:true,bindings:{jump:2,dash:2,angry:99}});assert.equal(config.bindings.jump,2);assert.equal(new Set(Object.values(config.bindings)).size,8);
 const p=fake();p.axes=[1,1,.1,.1];assert.deepEqual(Pad.readStick(p,config),{x:0,z:0});
 p.axes=[0,0,.8,-.4];const stick=Pad.readStick(p,config);assert.ok(stick.x<0&&stick.z>0&&Math.hypot(stick.x,stick.z)<=1.00001);
 const c=new Pad.Controller(config);c.poll([p],true);press(p,2);assert.ok(c.poll([p],true).jump)
});
test('disconnect, reconnect, focus/setting reset and held buttons do not produce stuck or duplicate actions',()=>{
 const c=new Pad.Controller(),p=fake();c.poll([p],true);press(p,0);p.axes=[1,0,0,0];assert.ok(c.poll([p],true).jump);
 const none=c.poll([],true);assert.equal(none.connected,false);assert.equal(none.x,0);assert.equal(none.jump,false);
 assert.equal(c.poll([p],true).jump,false);press(p,0,false);c.poll([p],true);press(p,0);assert.ok(c.poll([p],true).jump);
 const disabled=c.poll([p],false);assert.equal(disabled.jump,false);assert.equal(disabled.x,0);assert.equal(c.poll([p],true).jump,false);
 press(p,0,false);c.poll([p],true);press(p,0);assert.ok(c.poll([p],true).jump);c.reset();assert.equal(c.poll([p],true).jump,false);
 const q=fake(3);assert.equal(c.poll([null,q],true).pad.index,3)
});
test('learning mode receives raw button presses even while gameplay input is disabled',()=>{
 const c=new Pad.Controller(),p=fake();c.poll([p],false);press(p,4);const read=c.poll([p],false);assert.deepEqual(read.pressed,[4]);assert.deepEqual(read.actions,[]);assert.equal(read.jump,false);
 const config=Pad.bindAction(c.config,'jump',4);c.setConfig(config);assert.equal(c.poll([p],true).jump,false);press(p,4,false);c.poll([p],true);press(p,4);assert.ok(c.poll([p],true).jump)
});
test('LB and RB sabotage are edge-triggered and individually configurable; saved keyboard bindings swap',()=>{
 const p=fake(),c=new Pad.Controller();c.poll([p],true);
 press(p,4);assert.deepEqual(c.poll([p],true).actions,['push']);assert.deepEqual(c.poll([p],true).actions,[]);
 press(p,4,false);press(p,5);assert.deepEqual(c.poll([p],true).actions,['throw']);
 const config=Pad.bindAction(c.config,'push',2);assert.equal(config.bindings.push,2);assert.equal(config.bindings.throw,5);
 c.setConfig(config);press(p,5,false);c.poll([p],true);press(p,2);assert.deepEqual(c.poll([p],true).actions,['push']);
 assert.deepEqual(Pad.keyboardDefaults(),{push:'KeyQ',throw:'KeyE'});
 assert.deepEqual(Pad.bindKey(Pad.keyboardDefaults(),'push','KeyE'),{push:'KeyE',throw:'KeyQ'});
 assert.deepEqual(Pad.bindKey(Pad.keyboardDefaults(),'throw','KeyF'),{push:'KeyQ',throw:'KeyF'});
 assert.deepEqual(Pad.bindKey(Pad.keyboardDefaults(),'push','KeyW'),Pad.keyboardDefaults());
});
