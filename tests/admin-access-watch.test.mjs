import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const code=readFileSync(new URL('../admin-access-watch.mjs',import.meta.url),'utf8').replace(/^import .*;\n/gm,'').replace('export function','function').replace('import.meta.url','"https://example.invalid/admin-access-watch.mjs"');
test('realtime invalidation closes active admin without waiting for a refresh',async()=>{
 let onSignal,granted=true,closed=0,removed=0;
 const channel={on(_event,_filter,callback){onSignal=callback;return this;},subscribe(callback){callback('SUBSCRIBED');return this;}};
 const client={realtime:{setAuth:async()=>{}},channel:()=>channel,removeChannel:async()=>{removed++;}};
 const window={supabase:{createClient:()=>client},addEventListener(){},removeEventListener(){}},document={hidden:false,addEventListener(){},removeEventListener(){}};
 const watch=new Function('window','document','origin','key',code+';return watchAdminAccess;')(window,document,'https://example.invalid','anon');
 const stop=watch({userId:'fixture',initial:true,readToken:async()=>'token',check:async()=>granted,onChange:v=>{assert.equal(v,false);closed++;},interval:100000});
 await new Promise(r=>setTimeout(r,15));assert.equal(typeof onSignal,'function');granted=false;onSignal();await new Promise(r=>setTimeout(r,15));assert.equal(closed,1);assert.equal(removed,1);stop();
});
