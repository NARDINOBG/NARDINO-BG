export const POLICY_IDS=['terms','privacy','financial','identity','fair-play','responsible','tournaments','complaints','security','termination'];
export function baseline(source,locale='en'){
 const fa=locale==='fa';
 return source.map(([id,en,faTitle,clauses])=>({id,title:fa?faTitle:en,blocks:clauses.map(([h,hfa,b,bfa],i)=>({id:id+'-'+i,title1:fa?hfa:h,title2:'',body:fa?bfa:b,hidden:false}))}));
}
export function moveBlock(blocks,from,to){
 if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||to<0||from>=blocks.length||to>=blocks.length)return blocks;
 const next=blocks.slice();next.splice(to,0,next.splice(from,1)[0]);return next;
}
export function visibleBlocks(blocks){return blocks.filter(b=>!b.hidden);}
export function validateDraft(docs){
 if(!Array.isArray(docs)||docs.length!==POLICY_IDS.length||new Set(docs.map(d=>d.id)).size!==POLICY_IDS.length)return false;
 return docs.every(d=>POLICY_IDS.includes(d.id)&&typeof d.title==='string'&&d.title.trim().length>0&&d.title.length<=300&&Array.isArray(d.blocks)&&d.blocks.length<=100&&new Set(d.blocks.map(b=>b.id)).size===d.blocks.length&&d.blocks.every(b=>typeof b.id==='string'&&/^[a-zA-Z0-9-]{1,100}$/.test(b.id)&&typeof b.hidden==='boolean'&&['title1','title2','body'].every(k=>typeof b[k]==='string')&&b.title1.length<=500&&b.title2.length<=500&&b.body.length<=12000&&(b.title1.trim()||b.body.trim())));
}
