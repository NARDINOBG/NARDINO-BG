import test from 'node:test';
import assert from 'node:assert/strict';
import {settingsExit,settingsRevealRect,settingsRowDelay,advanceSettingsPush,advanceOrbitPair,settingsPanelClip} from '../menu-orbit-dice.mjs';
const panel={l:4,r:6,t:.5,z:3,picker:true},R=.25;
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

test('rows progressively unroll by visible layout, settling within 540 ms',()=>{assert.equal(settingsRowDelay(0,500),0);assert.equal(settingsRowDelay(100,500),80);assert.equal(settingsRowDelay(250,500),200);assert.equal(settingsRowDelay(500,500),400);assert.equal(settingsRowDelay(800,500),400);assert.equal(settingsRowDelay(-50,500),0);assert.equal(settingsRowDelay(500,500)+140,540);assert.equal(settingsRevealRect(panel,.5).z,1.75);});
