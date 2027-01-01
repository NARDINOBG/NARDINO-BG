import test from 'node:test';
import assert from 'node:assert/strict';
import {settingsExit,settingsRevealRect,settingsRowDelay,settingsSweepContact,settingsNormalContact,advanceSettingsPush,advanceOrbitPair,settingsPanelClip} from '../menu-orbit-dice.mjs';
const panel={l:4,r:6,t:.5,z:3,picker:true,settings:true},R=.25;
test('opening menu accelerates an engulfed die down past the bottom',()=>{
 const d={x:5,y:1.6,vx:.04,vy:-.12},state={},ys=[d.y];let n=0;
 while(advanceSettingsPush(d,panel,8,6,R,1/60,.155,state)&&n++<100)ys.push(d.y);
 assert.ok(n<50&&d.y>=panel.z+R&&d.vy>0);
 assert.ok(ys.every((y,i)=>i===0||y>=ys[i-1]));
 assert.ok(ys[2]-ys[1]>ys[1]-ys[0]);assert.equal(settingsExit(d,panel,8,6,R),null);
});
test('short landscape viewport uses a legitimate side exit',()=>{
 let d={x:5,y:1.8,vx:.1,vy:.1},short={l:4,r:7.9,t:0,z:3.9,picker:true},state={},n=0;
 while(advanceSettingsPush(d,short,8,4,R,1/60,.155,state)&&n++<100){}
 assert.ok(n<50&&d.x<short.l-R&&d.vx<0);
});
for(const [name,x,y,vx,vy,axis,sign] of [['left',3.7,1.6,.2,0,'vx',-1],['right',6.3,1.6,-.2,0,'vx',1],['top',5,.2,0,.2,'vy',-1],['bottom',5,3.3,0,-.2,'vy',1]]){
 test('closed '+name+' edge bounces outside die',()=>{let a={x,y,vx,vy},other={x:1,y:5,vx:.01,vy:0};advanceOrbitPair([a,other],8,.4,6,[panel],R);assert.equal(settingsExit(a,panel,8,6,R),null);assert.ok(a[axis]*sign>0);});
}
test('opening push is not counter-reflected by collision loop',()=>{const a={x:5,y:1.5,vx:.1,vy:.1},other={x:1,y:4,vx:.1,vy:0},before=a.y;advanceOrbitPair([a,other],8,.2,6,[panel],R,undefined,new Map([[a,{}]]));assert.equal(a.y,before);assert.ok(other.x>1);});
test('panel creates even-odd visual hole',()=>assert.ok(settingsPanelClip(panel,8,6,100).startsWith('polygon(evenodd')));

test('shutter clip reveals rows top-down and contacts a die only when swept',()=>{const d={x:5,y:2,vx:.1,vy:0};assert.equal(settingsExit(d,settingsRevealRect(panel,.2),8,6,R),null);assert.equal(settingsExit(d,settingsRevealRect(panel,.6),8,6,R)?.axis,'y');assert.equal(settingsRevealRect(panel,1).z,panel.z);assert.ok(settingsPanelClip(settingsRevealRect(panel,.6),8,6,100).includes('200.00px'));});

test('rows progressively unroll by visible layout, settling within 620 ms',()=>{assert.equal(settingsRowDelay(0,500),0);assert.equal(settingsRowDelay(100,500),92);assert.equal(settingsRowDelay(250,500),230);assert.equal(settingsRowDelay(500,500),460);assert.equal(settingsRowDelay(800,500),460);assert.equal(settingsRowDelay(-50,500),0);assert.equal(settingsRowDelay(500,500)+160,620);assert.equal(settingsRevealRect(panel,.5).z,1.75);});

test('moving lower edge contacts at first hull touch, not after penetration',()=>{const a={x:5,y:1.8,vx:.11,vy:-.02};const old={...panel,z:1.5},touch={...panel,z:1.55};assert.equal(settingsSweepContact(a,old,touch,8,6,R),'bottom');assert.ok(a.y>touch.z+R&&a.vy>0);assert.equal(settingsExit(a,touch,8,6,R),null);});
test('normal lateral contact deflects horizontally without downward shove',()=>{for(const [start,x,vx,sign] of [[3.5,3.9,.3,-1],[6.5,6.1,-.3,1]]){const d={x,y:1.6,vx,vy:.09};assert.equal(settingsNormalContact(d,panel,8,6,R,{x:start,y:1.6}),1);assert.ok(d.vx*sign>0);assert.equal(d.vy,.09);assert.equal(settingsExit(d,panel,8,6,R),null);}});
test('diagonal side entry near corner chooses physical first edge',()=>{const d={x:3.9,y:3.1,vx:.4,vy:-.5};assert.equal(settingsNormalContact(d,panel,8,6,R,{x:3.5,y:3.4}),1);assert.ok(d.vx<0);assert.equal(d.vy,-.5);assert.equal(settingsExit(d,panel,8,6,R),null);});
test('sweeping lower edge never engulfs the die in the same frame',()=>{const d={x:5,y:1.2,vx:.1,vy:0};let prev={...panel,z:panel.t},contacts=0;for(let i=1;i<=30;i++){const next=settingsRevealRect(panel,i/30);if(settingsSweepContact(d,prev,next,8,6,R)==='bottom')contacts++;assert.equal(settingsExit(d,next,8,6,R),null);prev=next;}assert.ok(contacts>0&&d.y>=panel.z+R);});
test('landscape bottom sweep immediately falls back to a legal side corridor',()=>{const short={...panel,l:4,r:7.9,t:0,z:3.9};const d={x:5,y:3.55,vx:.08,vy:-.02};assert.equal(settingsSweepContact(d,{...short,z:3.2},{...short,z:3.55},8,4,R),'side');assert.ok(d.x<short.l-R&&d.vx<0);assert.equal(settingsExit(d,short,8,4,R),null);});
