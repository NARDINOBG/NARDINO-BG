import {targets,translateAll} from './publish.mjs';
export async function processShop(input,services){
 const {id,anchor,base=null,blocks}=input||{};
 if(typeof id!=='string'||typeof anchor!=='string'||!Array.isArray(blocks))throw Error('Invalid shop copy');
 const job=await services.reserve({p_request:id,p_anchor:anchor,p_base:base,p_blocks:blocks});
 if(!job?.new)return {state:job?.state||'failed'};
 try{
  if(!await services.check(id))throw Error('Admin expired');
  const complete=[];
  for(const b of blocks){
   const prior=(job.old||[]).find(p=>p.id===b.id&&p.title1===b.title1&&p.title2===b.title2&&p.message===b.message);
   if(prior?.translations){complete.push({...b,translations:prior.translations});continue;}
   const parts=await Promise.all(['title1','title2','message'].map(k=>translateAll(b[k],null,services.provider)));
   const translations=Object.fromEntries(targets.map(t=>[t,Object.fromEntries(['title1','title2','message'].map((k,i)=>[k,parts[i].translations[t]]))]));
   complete.push({...b,translations});
  }
  if(!await services.check(id)||!await services.commit(id,complete))throw Error('Publication rejected');
  return {state:'published'};
 }catch{try{await services.fail(id);}catch{}return {state:'failed'};}
}