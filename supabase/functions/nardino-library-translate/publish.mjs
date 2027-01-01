// Server-side only. Never expose GOOGLE_TRANSLATE_API_KEY or service role to client.
export const targets=['en','fa','ar','tr','de','fr','es','it','ru','zh','pt'];
const sourcePattern=/^[a-z]{2,3}(-[A-Za-z]{2,8})?$/;
const googleCode=lang=>lang==='zh'?'zh-CN':lang;
const same=(source,target)=>source===target||(target==='zh'&&['zh','zh-CN','zh-TW'].includes(source));
const decode=text=>text.replace(/&(?:amp|lt|gt|quot|apos|#39|#x27);/g,x=>({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'",'&#39;':"'",'&#x27;':"'"})[x]);
export async function translateAll(text,hint,provider){
 const clean=text.trim();
 if(!clean)return {source:hint||'en',translations:Object.fromEntries(targets.map(t=>[t,'']))};
 const source=hint||await provider.detect(text);
 if(!sourcePattern.test(source))throw Error('Language detection failed');
 const translated={};
 // Parallel requests in small batches; no retry on uncertain provider delivery.
 for(let i=0;i<targets.length;i+=3){
  const chunk=targets.slice(i,i+3);
  const values=await Promise.all(chunk.map(t=>same(source,t)?text:provider.translate(text,source,googleCode(t))));
  for(let j=0;j<chunk.length;j++){
   const value=values[j];
   if(typeof value!=='string'||!value.trim()||[...value].length>12000)throw Error('Incomplete translation');
   translated[chunk[j]]=value;
  }
 }
 return {source,translations:translated};
}
export function googleProvider(key,fetcher=fetch){
 const request=async(path,body)=>{
  const r=await fetcher('https://translation.googleapis.com/language/translate/v2'+path,{method:'POST',headers:{'Content-Type':'application/json','X-goog-api-key':key},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw Error('Translation provider unavailable');
  return r.json();
 };
 return {
  async detect(text){const r=await request('/detect',{q:text});const v=r?.data?.detections?.[0]?.[0]?.language;if(typeof v!=='string')throw Error('Detection failed');return v;},
  async translateBatch(texts,source,target){
   const r=await request('',{q:texts,source:googleCode(source),target,format:'text'});
   const values=r?.data?.translations;if(!Array.isArray(values)||values.length!==texts.length||values.some(v=>typeof v.translatedText!=='string'))throw Error('Translation failed');
   return values.map(v=>decode(v.translatedText));
  },
  async translatePair(title,text,source,target){
   const r=await request('',{q:[title,text],source:googleCode(source),target,format:'text'});
   const values=r?.data?.translations;if(!Array.isArray(values)||values.length!==2||values.some(v=>typeof v.translatedText!=='string'))throw Error('Translation failed');
   return values.map(v=>decode(v.translatedText));
  },
  async translate(text,source,target){const r=await request('',{q:text,source:googleCode(source),target,format:'text'});const v=r?.data?.translations?.[0]?.translatedText;if(typeof v!=='string')throw Error('Translation failed');return decode(v);}
 };
}
export async function translateArticle(title,text,hint,provider){
 const combined=title+'\n'+text, source=hint||(combined.trim()?await provider.detect(combined):'en');
 if(!sourcePattern.test(source))throw Error('Language detection failed');
 if(!title.trim()&&!text.trim())return {source,titles:Object.fromEntries(targets.map(t=>[t,''])),translations:Object.fromEntries(targets.map(t=>[t,'']))};
 const titles={},translations={};
 for(let i=0;i<targets.length;i+=3){
  const chunk=targets.slice(i,i+3),values=await Promise.all(chunk.map(t=>same(source,t)?[title,text]:
    provider.translatePair?provider.translatePair(title,text,source,googleCode(t)):Promise.all([provider.translate(title,source,googleCode(t)),provider.translate(text,source,googleCode(t))])));
  for(let j=0;j<chunk.length;j++){
   const [h,b]=values[j];if(typeof h!=='string'||!h.trim()||[...h].length>500||typeof b!=='string'||!b.trim()||[...b].length>12000)throw Error('Incomplete translation');
   titles[chunk[j]]=h;translations[chunk[j]]=b;
  }
 }
 return {source,titles,translations};
}
export async function publish(input,services){
 const {id,page,text,title,source=null}=input??{};
 if(typeof id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)||typeof page!=='string'||!/^(articles|learning|news):(backgammon|hokm|shelem|blackjack|poker)$/.test(page)||typeof text!=='string'||[...text].length>4000||typeof title!=='string'||[...title].length>200||(Boolean(title.trim())!==Boolean(text.trim()))||(source!==null&&(typeof source!=='string'||!sourcePattern.test(source))))throw Error('Invalid note');
 if(page.startsWith('news:')&&(page!=='news:backgammon'||[...title].length>140||[...text].length>3000||!title.trim()||!text.trim()))throw Error('Invalid news');
 const result=await services.reserve({p_request:id,p_page:page,p_text:text,p_title:title,p_source:source});
 if(!result?.new)return {state:result?.state||'failed'};
 try{
  if(!await services.check(id))throw Error('Admin authentication expired');
  const complete=await translateArticle(title,text,source,services.provider);
  if(!await services.check(id))throw Error('Admin authentication expired');
  if(!await services.commit(id,complete.source,complete.translations,complete.titles))throw Error('Publish failed');
  return {state:'published'};
 }catch{try{await services.fail(id);}catch{}return {state:'failed'};}
}

export const PROBE_TEXT='Backgammon is a board game.';
export async function probe(input,services){
 if(!input||Object.keys(input).some(k=>!['action','id'].includes(k))||input.action!=='probe'||typeof input.id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.id))throw Error('Invalid probe');
 const id=input.id;
 const reservation=await services.reserve(id);
 if(!reservation?.new)return {state:reservation?.state||'failed',languages:reservation?.state==='passed'?11:0};
 try{
  if(!await services.check(id))throw Error('Admin authentication expired');
  const result=await translateAll(PROBE_TEXT,null,services.provider);
  if(result.source!=='en'||Object.keys(result.translations).length!==11)throw Error('Provider probe incomplete');
  if(!await services.check(id)||!await services.finish(id,true))throw Error('Probe could not complete');
  return {state:'passed',languages:11};
 }catch{try{await services.finish(id,false);}catch{}return {state:'failed',languages:0};}
}

export async function translateArticleBlock(block,provider){
 const fields=[block.title1,block.title2,...block.sections.map(s=>s.text)], indices=fields.map((v,i)=>v.trim()?i:-1).filter(i=>i>=0);
 const source=block.source||(indices.length?await provider.detect(fields.join('\n')):'en');
 if(!sourcePattern.test(source))throw Error('Language detection failed');
 const translations={};
 for(let i=0;i<targets.length;i+=3){
  const chunk=targets.slice(i,i+3);
  const results=await Promise.all(chunk.map(async target=>{
   let values=[...fields];if(indices.length&&!same(source,target)){
    const inputs=indices.map(i=>fields[i]),translated=await provider.translateBatch(inputs,source,googleCode(target));
    if(translated.length!==inputs.length||translated.some(x=>typeof x!=='string'||!x.trim()))throw Error('Incomplete block translation');
    indices.forEach((k,j)=>values[k]=translated[j]);
   }
   return {title1:values[0],title2:values[1],sections:block.sections.map((s,k)=>({...s,text:values[k+2]}))};
  }));
  chunk.forEach((target,j)=>translations[target]=results[j]);
 }
 return {id:block.id,kind:'translated',hidden:!!block.hidden,source:block,translations};
}
export async function publishArticles(input,services){
 if(!['publishArticles','publishLearning'].includes(input?.action)||typeof input.id!=='string'||!/^[0-9a-f-]{36}$/i.test(input.id)||!Array.isArray(input.draft)||input.draft.length>50)throw Error('Invalid article draft');
 const reservation=await services.reserve(input.id,input.base??null,input.draft);
 if(!reservation?.new)return {state:reservation?.state||'failed'};
 try{
  if(!await services.check(input.id))throw Error('Admin authentication expired');
  const manifest=[];
  for(const block of input.draft){
   if(block.kind==='static')manifest.push(block);
   else if(block.kind==='reuse'){
    const prior=reservation.prior.find(x=>x.id===block.id&&x.kind==='translated');if(!prior)throw Error('Prior block unavailable');manifest.push({...prior,hidden:!!block.hidden});
   }else if(block.kind==='edit'){if(!await services.check(input.id))throw Error('Admin authentication expired');manifest.push(await translateArticleBlock(block,services.provider));}
   else throw Error('Invalid block');
  }
  if(!await services.check(input.id)||!await services.commit(input.id,manifest))throw Error('Publication failed');
  return {state:'published'};
 }catch{try{await services.fail(input.id);}catch{}return {state:'failed'};}
}
