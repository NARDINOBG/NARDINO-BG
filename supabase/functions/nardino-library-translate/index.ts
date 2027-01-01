import {publish,probe,publishArticles,googleProvider} from './publish.mjs';
const endpoint=Deno.env.get('SUPABASE_URL')!;
const anon=Deno.env.get('SUPABASE_ANON_KEY')!;
const service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const key=Deno.env.get('GOOGLE_TRANSLATE_API_KEY');
const enabled=Deno.env.get('NARDINO_NOTE_TRANSLATION_ENABLED')==='true';
const origins=new Set(['https://nardinobg.github.io']);
Deno.serve(async(req)=>{
 const origin=req.headers.get('Origin')||'';
 const cors=origins.has(origin)?{'Access-Control-Allow-Origin':origin,'Vary':'Origin','Access-Control-Allow-Headers':'authorization,apikey,content-type,x-client-info','Access-Control-Allow-Methods':'POST,OPTIONS'}:{};
 const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json','Cache-Control':'no-store'}});
 if(!origins.has(origin))return reply({error:'Origin not allowed'},403);
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
 if(req.method!=='POST')return reply({error:'Method not allowed'},405);
 const authorization=req.headers.get('Authorization');
 if(!authorization?.startsWith('Bearer '))return reply({error:'Admin authentication required'},401);
 if(Number(req.headers.get('content-length')||0)>30000)return reply({error:'Request too large'},413);
 const rpc=async(name:string,body:unknown,privileged=false)=>{
  const response=await fetch(endpoint+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:privileged?service:anon,Authorization:privileged?'Bearer '+service:authorization,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw Error('Authorization or publication rejected');
  return response.json().catch(()=>null);
 };
 try{
  const body=await req.text();if(body.length>30000)return reply({error:'Request too large'},413);
  const input=JSON.parse(body);
  if(input?.action==='status'){
   if(Object.keys(input).some(k=>k!=='action')||!await rpc('nardino_note_translation_status',{}))return reply({error:'Admin authentication required'},403);
   return reply({keyPresent:Boolean(key),publicationEnabled:enabled,ready:Boolean(key&&service&&enabled)});
  }
  if(!key||!service)return reply({error:'Translation provider unavailable'},503);
  if(input?.action==='probe'){
   const result=await probe(input,{
    reserve:(id:string)=>rpc('nardino_note_probe_reserve',{p_request:id}),
    check:(id:string)=>rpc('nardino_note_probe_check',{p_request:id}),
    finish:(id:string,passed:boolean)=>rpc('nardino_note_probe_finish',{p_request:id,p_passed:passed},true),
    provider:googleProvider(key)
   });
   return reply(result,result.state==='passed'?200:result.state==='pending'?202:409);
  }
  if(!enabled)return reply({error:'Translation publication disabled'},503);
  if(input?.action==='publishArticles'||input?.action==='publishLearning'){
   const learning=input.action==='publishLearning';if(learning&&!['international','traditional'].includes(input.format))return reply({error:'Invalid learning format'},400);
   const result=await publishArticles(input,{reserve:(id:string,base:string|null,draft:unknown)=>learning?rpc('nardino_learning_reserve',{p_format:input.format,p_request:id,p_base:base,p_draft:draft}):rpc('nardino_articles_reserve',{p_request:id,p_base:base,p_draft:draft}),check:(id:string)=>rpc('nardino_note_publish_check',{p_request:id}),commit:(id:string,manifest:unknown)=>rpc(learning?'nardino_learning_commit':'nardino_articles_commit',{p_request:id,p_manifest:manifest},true),fail:(id:string)=>rpc('nardino_note_publish_fail',{p_request:id},true),provider:googleProvider(key)});
   return reply(result,result.state==='published'?200:result.state==='pending'?202:409);
  }
  const editing=input?.action==='editNews';
  if(!editing&&input?.page!=='news:backgammon')return reply({error:'Only staging news or visual content publication supported'},400);
  if(editing&&(typeof input.newsId!=='string'||!/^[0-9a-f-]{36}$/i.test(input.newsId)||typeof input.version!=='string'||!/^[0-9a-f]{32}$/i.test(input.version)))return reply({error:'Invalid news revision'},400);
  const content=editing?{id:input.id,page:'news:backgammon',text:input.text,title:input.title,source:input.source??null}:input;
  const result=await publish(content,{
   reserve:(args:any)=>editing?rpc('nardino_news_edit_reserve',{p_request:args.p_request,p_news:input.newsId,p_version:input.version,p_text:args.p_text,p_title:args.p_title,p_source:args.p_source}):rpc('nardino_note_publish_reserve_v2',args),
   check:(id:string)=>rpc('nardino_note_publish_check',{p_request:id}),
   commit:(id:string,source:string,translations:unknown,titles:unknown)=>rpc('nardino_note_publish_commit_v2',{p_request:id,p_source:source,p_translations:translations,p_titles:titles},true),
   fail:(id:string)=>rpc('nardino_note_publish_fail',{p_request:id},true),
   provider:googleProvider(key)
  });
  return reply(result,result.state==='published'?200:result.state==='pending'?202:409);
 }catch{return reply({error:'Admin authentication, quota, or publication request rejected'},403);}
});
