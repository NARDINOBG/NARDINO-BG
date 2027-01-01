import {googleProvider} from './publish.mjs';
import {processShop} from './shop-publish.mjs';
const endpoint=Deno.env.get('SUPABASE_URL')!,anon=Deno.env.get('SUPABASE_ANON_KEY')!,service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,key=Deno.env.get('GOOGLE_TRANSLATE_API_KEY');
const allowed=new Set(['https://nardinobg.github.io']);
Deno.serve(async(req)=>{
 const origin=req.headers.get('Origin')||'',cors=allowed.has(origin)?{'Access-Control-Allow-Origin':origin,'Vary':'Origin','Access-Control-Allow-Headers':'authorization,apikey,content-type','Access-Control-Allow-Methods':'POST,OPTIONS'}:{};
 const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...cors,'Content-Type':'application/json','Cache-Control':'no-store'}});
 if(!allowed.has(origin))return reply({error:'Origin not allowed'},403);
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
 if(req.method!=='POST'||!key||!service||Deno.env.get('NARDINO_NOTE_TRANSLATION_ENABLED')!=='true')return reply({error:'Publication unavailable'},503);
 const auth=req.headers.get('Authorization');
 if(!auth?.startsWith('Bearer '))return reply({error:'Admin required'},401);
 const rpc=async(name:string,body:unknown,privileged=false)=>{
  const r=await fetch(endpoint+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:privileged?service:anon,Authorization:privileged?'Bearer '+service:auth,'Content-Type':'application/json',Origin:origin},body:JSON.stringify(body)});
  if(!r.ok)throw Error('RPC rejected');return r.json().catch(()=>null);
 };
 try{
  const text=await req.text();if(text.length>48000)return reply({error:'Request too large'},413);
  const result=await processShop(JSON.parse(text),{reserve:(args:unknown)=>rpc('nardino_shop_copy_reserve',args),check:(id:string)=>rpc('nardino_note_publish_check',{p_request:id}),commit:(id:string,blocks:unknown)=>rpc('nardino_shop_copy_commit',{p_request:id,p_blocks:blocks},true),fail:(id:string)=>rpc('nardino_note_publish_fail',{p_request:id},true),provider:googleProvider(key)});
  return reply(result,result.state==='published'?200:result.state==='pending'?202:409);
 }catch{return reply({error:'Publication rejected'},403);}
});