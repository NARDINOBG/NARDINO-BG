// Bundled unchanged shared provider module from nardino-library-translate.
import {targets} from './shared-provider.mjs';
const googleCode=x=>x==='zh'?'zh-CN':x;
const decode=text=>text.replace(/&(?:amp|lt|gt|quot|apos|#39|#x27);/g,x=>({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'",'&#39;':"'",'&#x27;':"'"})[x]);
export function googleMenuBatch(key,fetcher=fetch){
 return async(texts,source,target)=>{
  const r=await fetcher('https://translation.googleapis.com/language/translate/v2',{method:'POST',headers:{'Content-Type':'application/json','X-goog-api-key':key},body:JSON.stringify({q:texts,source:googleCode(source),target:googleCode(target),format:'text'}),signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw Error('Translation provider unavailable');
  const body=await r.json(),values=body?.data?.translations;
  if(!Array.isArray(values)||values.length!==texts.length||values.some(v=>typeof v.translatedText!=='string'))throw Error('Incomplete translation');
  return values.map(v=>decode(v.translatedText));
 };
}
export async function translateMenuBatch(items,provider){
 const result={},groups=[];
 for(const item of items){
  result[item.id]={titles:{[item.source]:item.title},subtitles:item.subtitle===null?null:{[item.source]:item.subtitle}};
  let group=groups.find(g=>g.source===item.source);if(!group){group={source:item.source,fields:[]};groups.push(group);}
  group.fields.push({id:item.id,key:'titles',value:item.title,max:80});
  if(item.subtitle!==null)group.fields.push({id:item.id,key:'subtitles',value:item.subtitle,max:120});
 }
 const requests=groups.flatMap(group=>targets.filter(target=>target!==group.source).map(target=>({group,target})));
 // Google supports a q array; one request per source/target pair, rather than per label.
 for(let i=0;i<requests.length;i+=3){
  const chunk=requests.slice(i,i+3);
  const values=await Promise.all(chunk.map(({group,target})=>provider(group.fields.map(f=>f.value),group.source,target)));
  for(let j=0;j<chunk.length;j++){
   const {group,target}=chunk[j],translated=values[j];
   if(!Array.isArray(translated)||translated.length!==group.fields.length)throw Error('Incomplete translation');
   for(let k=0;k<translated.length;k++){
    const f=group.fields[k],value=translated[k];
    if(typeof value!=='string'||!value.trim()||value.length>f.max||/[\u0000-\u001f\u007f]/.test(value))throw Error('Invalid translation length');
    result[f.id][f.key][target]=value;
   }
  }
 }
 return result;
}
// Reserve must return new:true before any provider call. Replay returns cached receipt.
export async function runMenuTranslation(input,services){
 const reservation=await services.reserve(input.id,input.items);
 if(!reservation?.new)return reservation;
 let result;
 try{result=await translateMenuBatch(input.items,services.provider);}
 catch(error){try{await services.finish(input.id,null);}catch{}return {state:'failed'};}
 // On uncertain finish, do not re-spend or falsely mark failed. Same ID checks receipt.
 return await services.finish(input.id,result);
}
