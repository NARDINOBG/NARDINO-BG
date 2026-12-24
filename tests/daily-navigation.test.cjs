const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const {join}=require('node:path');
const source=(name)=>readFileSync(join(__dirname,'..',name),'utf8');
const engine=source('backgammon-play/game-v16.js');
const toolbar=source('site-toolbar.mjs');
function element(){
 const listeners={};
 return {hidden:false,disabled:false,open:false,value:'',dataset:{},children:[],addEventListener(n,fn){(listeners[n]??=[]).push(fn)},dispatchEvent(e){for(const fn of listeners[e.type]||[])fn(e);return !e.defaultPrevented},append(x){this.children.push(x)},setAttribute(){},focus(){},querySelectorAll(){return []},querySelector(){return element()}};
}
test('Daily Game settings are draft-only, Cancel resumes the match, and confirmed New Game resets',()=>{
 const nodes={};const el=id=>nodes[id]??=element();
 const document=element();document.documentElement={lang:'en'};document.head=element();document.createElement=element;
 const board=el('board');const chooser=el('daily-level');
 let saved=0,resetCalls=[],allow=false;
 const sandbox={document,board,el,Event,window:{confirm:()=>allow},account:{user:{id:'test'}},
 daily:true,dailyLevel:'expert',dailyNewMatchPending:false,draftAutoRoll:false,autoRoll:false,game:{phase:'roll'},traditional:false,
 dailyEngine:'classic',computerSpeed:'medium',target:3,rolling:null,flagStage:null,
 computerTimer:null,openingTimer:null,forcedTimer:null,clearTimeout,clearComputerHint(){},closeLiveReview(){},closeResult(){},
 isFinal:()=>false,dailySettingsOpen:()=>!chooser.hidden,saveComputer:()=>saved++,
 reset(...args){resetCalls.push(args)},render(){},setComputerSpeed(){},startClock(){}};
 vm.createContext(sandbox);
 const start=engine.indexOf('function showDailySettings(');
 const end=engine.indexOf('else if(!restoreComputer())reset();',start);
 vm.runInContext(engine.slice(start,end),sandbox);
 chooser.hidden=true; const button=board.children.find(x=>x.id==='daily-new-game');
 assert.ok(button);
 button.onclick();assert.equal(saved,1);assert.equal(chooser.hidden,false);
 el('daily-target').value='5';el('daily-auto-roll').checked=true;el('daily-auto-roll').dispatchEvent(new Event('change'));
 const clickLevel=()=>chooser.onclick({target:{closest:()=>({disabled:false,dataset:{dailyLevel:'master'}})}});
 clickLevel();assert.equal(sandbox.target,3);assert.equal(sandbox.autoRoll,false);assert.equal(resetCalls.length,1);
 const back=new Event('nardino:back',{cancelable:true});document.dispatchEvent(back);
 assert.equal(back.defaultPrevented,true);assert.equal(chooser.hidden,true);assert.equal(sandbox.target,3);
 button.onclick();el('daily-target').value='5';allow=true;clickLevel();
 assert.equal(sandbox.dailyLevel,'master');assert.equal(sandbox.target,5);
 assert.deepEqual(resetCalls.at(-1),[true,true]);
 assert.equal(chooser.hidden,true);assert.equal(board.inert,false);
});
test('Lobby Back closes inner/outer panels then permits parent navigation',()=>{
 const panels=['createRoomColumn','myRoomColumn','otherRoomColumn','pastPublicRooms'].map(id=>Object.assign(element(),{id}));
 panels[3].closest=()=>panels[1];
 const doc=element();doc.querySelectorAll=()=>panels;doc.querySelector=()=>panels[3];
 const history={replaceState(_s,_t,url){context.location.href=String(url)}};
 const context=vm.createContext({document:doc,URL,history,location:{href:'https://example.test/play.html?view=create#create-room'},sessionStorage:{setItem(){}}});
 vm.runInContext(toolbar.slice(toolbar.indexOf('function installLobbyBack('),toolbar.indexOf('function installToolbarBack('))+'\ninstallLobbyBack()',context);
 const open=p=>{p.open=true;p.dispatchEvent(new Event('toggle'))};
 const back=()=>{const e=new Event('nardino:back',{cancelable:true});doc.dispatchEvent(e);return e.defaultPrevented};
 open(panels[0]);assert.equal(back(),true);assert.equal(panels[0].open,false);
 assert.equal(new URL(context.location.href).searchParams.get('view'),'rooms');
 open(panels[1]);open(panels[3]);assert.equal(back(),true);assert.equal(panels[3].open,false);assert.equal(panels[1].open,true);
 assert.equal(back(),true);assert.equal(panels[1].open,false);assert.equal(back(),false);
 assert.match(toolbar,/'\/backgammon-online\/play\.html':'\/backgammon\.html\?menu=1'/);
 assert.match(source('backgammon-online/resume.js'),/if\(!intentionalEntry&&current.mode!==/);
});
