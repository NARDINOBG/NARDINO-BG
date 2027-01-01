import {googleMenuBatch,runMenuTranslation} from './translate-batch.mjs';
const endpoint=Deno.env.get("SUPABASE_URL")!,anon=Deno.env.get("SUPABASE_ANON_KEY")!,service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,key=Deno.env.get("GOOGLE_TRANSLATE_API_KEY");
const origins=new Set(["https://nardinobg.github.io","https://nardino.games","https://www.nardino.games"]);
Deno.serve(async req=>{
 const origin=req.headers.get("Origin")||"";const cors=origins.has(origin)?{"Access-Control-Allow-Origin":origin,"Vary":"Origin","Access-Control-Allow-Headers":"authorization,apikey,content-type","Access-Control-Allow-Methods":"POST,OPTIONS"}:{};
 const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
 if(!origins.has(origin))return reply({error:"Origin not allowed"},403);
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST")return reply({error:"Method not allowed"},405);
 if(Deno.env.get("NARDINO_NOTE_TRANSLATION_ENABLED")!=="true"||!key||!service)return reply({error:"Translation disabled"},503);
 const token=req.headers.get("authorization")||"";if(!/^Bearer \S+$/i.test(token))return reply({error:"Authentication required"},401);
 if(Number(req.headers.get("content-length")||0)>30000)return reply({error:"Request too large"},413);
 const rpc=async(name:string,body:unknown,privileged=false)=>{
  const response=await fetch(endpoint+"/rest/v1/rpc/"+name,{method:"POST",headers:{apikey:privileged?service:anon,Authorization:privileged?"Bearer "+service:token,"Content-Type":"application/json","Origin":origin},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw Error("Authorization, fresh admin login, or translation quota rejected");return response.json();
 };
 try{
  const text=await req.text();if(text.length>30000)return reply({error:"Request too large"},413);
  const input=JSON.parse(text);
  if(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(input?.id||"")||!Array.isArray(input?.items)||input.items.length<1||input.items.length>20)return reply({error:"Invalid menu translation"},400);
  // SQL validates payload and recent admin AMR, reserves shared quota, and caches exact batch by UUID.
  const result=await runMenuTranslation(input,{reserve:(id:string,items:unknown)=>rpc("nardino_menu_translation_reserve",{p_request:id,p_items:items}),finish:(id:string,output:unknown)=>rpc("nardino_menu_translation_finish",{p_request:id,p_result:output},true),provider:googleMenuBatch(key)});
  return reply(result,result.state==="translated"?200:result.state==="pending"?202:409);
 }catch{return reply({error:"Fresh admin authentication, quota, or translation request rejected"},403);}
});
