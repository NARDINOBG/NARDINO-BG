// Administrative NARDINO account closure only. Service-role secret never reaches browser.
const allowedOrigins=new Set(['https://nardino.games','https://www.nardino.games','https://nardinobg.github.io']);
const base=Deno.env.get('SUPABASE_URL')!,anon=Deno.env.get('SUPABASE_ANON_KEY')!,service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
// Shared moderation is disabled by default and enabled solely by the administrator-approved database configuration.
Deno.serve(async(req)=>{
 const origin=req.headers.get('Origin')||'';
 const cors=allowedOrigins.has(origin)?{'Access-Control-Allow-Origin':origin,'Vary':'Origin','Access-Control-Allow-Headers':'authorization,apikey,content-type','Access-Control-Allow-Methods':'POST,OPTIONS'}:{};
 const reply=(state:string,status=200)=>Response.json({state},{status,headers:{...cors,'Cache-Control':'no-store'}});
 if(!allowedOrigins.has(origin))return reply('rejected',403);
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
 if(req.method!=='POST'||!service)return reply('disabled',503);
 const authorization=req.headers.get('Authorization');if(!authorization?.startsWith('Bearer '))return reply('rejected',401);
 const rpc=async(name:string,body:unknown,privileged=false)=>{
  const response=await fetch(base+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:privileged?service:anon,Authorization:privileged?'Bearer '+service:authorization,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(8000)});
  if(!response.ok)throw Error('Moderation rejected');return response.json().catch(()=>null);
 };
 let id:string|undefined,claimed=false;
 try{
  const raw=await req.text();if(raw.length>16000)return reply('rejected',413);
  const p=JSON.parse(raw);
  if(!p||Object.keys(p).some(k=>!['id','ref','reason','ack'].includes(k))||typeof p.id!=='string'||!/^[0-9a-f-]{36}$/i.test(p.id)||typeof p.ref!=='string'||!/^[a-f0-9]{64}$/.test(p.ref)||typeof p.reason!=='string'||!p.reason.trim()||p.reason.length>3000||p.ack!=='DELETE NARDINO ACCOUNT')return reply('rejected',400);
  id=p.id;
  // Fresh password super-admin, exact target handle, explicit reason+ack, scope and eligibility.
  const prep=await rpc('nardino_moderation_delete_prepare',{p_request:id,p_ref:p.ref,p_reason:p.reason,p_ack:p.ack});
  if(prep?.state!=='pending')return reply(prep?.state||'rejected',prep?.state==='deleted'?200:409);
  if(!await rpc('nardino_moderation_delete_check',{p_request:id}))return reply('rejected',403);
  const target=await rpc('nardino_moderation_delete_claim',{p_request:id},true);
  if(typeof target!=='string'||!/^[0-9a-f-]{36}$/i.test(target))return reply('blocked',409);
  claimed=true;
  // Official Auth Admin endpoint. Never remove avatars, match history or direct auth rows.
  const result=await fetch(base+'/auth/v1/admin/users/'+target,{method:'DELETE',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify({should_soft_delete:true}),signal:AbortSignal.timeout(15000)});
  if(!result.ok){await rpc('nardino_moderation_delete_finish',{p_request:id,p_state:'unknown'},true);return reply('unknown',502);}
  await rpc('nardino_moderation_delete_finish',{p_request:id,p_state:'deleted'},true);
  return reply('deleted');
 }catch{
  // Unknown upstream outcome is never retried automatically.
  if(claimed&&id){try{await rpc('nardino_moderation_delete_finish',{p_request:id,p_state:'unknown'},true);}catch{}return reply('unknown',502);}
  return reply('rejected',403);
 }
});