import {origin,key} from './nardino-auth-config.mjs';
import {supportText,supportLocale,supportInboxTree,isSupportStaging} from './support-categories.mjs?v=2';
const n=(tag,text='',cls='')=>Object.assign(document.createElement(tag),{textContent:text,className:cls});
const CSS=new URL('./support-composer.css?v=2',import.meta.url).href;
export async function renderSupportInbox(root,token,{request=fetch,url=new URL(location.href),onUnreadSnapshot}={}){
 if(!document.querySelector('link[data-support-composer]')){const link=n('link');link.rel='stylesheet';link.href=CSS;link.dataset.supportComposer='';document.head.append(link);}
 const t=k=>supportText(supportLocale(),k);
 const shell=n('section','','support-inbox');root.replaceChildren(shell);
 const notice=n('p','','support-status');notice.setAttribute('role','status');
 const groups=n('div','','support-type-groups'),archiveButton=n('button',t('legacy'),'support-archive-toggle'),archive=n('div','','support-archive'),more=n('button',t('show_more'));
 archiveButton.type=more.type='button';archiveButton.hidden=archive.hidden=more.hidden=true;shell.append(notice,groups,archiveButton,archive,more);
 let offsetStage=0,offsetLegacy=0,stageMore=isSupportStaging(url),legacyMore=true,rows=[],busy=false,objectURLs=[],snapshotReady=false,archiveOpen=false,disposed=false;
 const counts=new Map(),readIDs=new Set(),marking=new Set(),headingNodes=new Map(),messageHeadings=new Map(),openGroups=new Set(),openMessages=new Set();
 const fetchJSON=async(path,body)=>{const res=await request(origin+'/rest/v1/'+path,{method:body===undefined?'GET':'POST',headers:{apikey:key,Authorization:'Bearer '+token,...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)}),cache:'no-store',signal:AbortSignal.timeout(12000)});if(!res.ok)throw Error('Messages unavailable');return res.json();};
 const read=async(path)=>{const data=await fetchJSON(path);if(!Array.isArray(data))throw Error('Invalid messages');return data;};
 const timestamp=value=>{const d=new Date(value);return Number.isNaN(d.getTime())?'':d.toLocaleString(supportLocale());};
 const number=value=>new Intl.NumberFormat(supportLocale()).format(value);
 const clearPhotos=()=>{objectURLs.forEach(URL.revokeObjectURL);objectURLs=[];};
 const dispose=()=>{disposed=true;clearPhotos();};
 function applySnapshot(snap){if(!Array.isArray(snap?.counts)||!Array.isArray(snap?.read_ids))throw Error('Unread count unavailable');counts.clear();for(const c of snap.counts)counts.set(c.support_type+':'+c.topic,{total:Number(c.total)||0,unread:Number(c.unread)||0});for(const id of snap.read_ids)readIDs.add(id);snapshotReady=true;if(!disposed)onUnreadSnapshot?.(snap);}
 function countFor(type,topic){
  if(snapshotReady){if(topic)return counts.get(type+':'+topic)??{total:0,unread:0};
   return [...counts].filter(([key])=>key.startsWith(type+':')).reduce((sum,[,v])=>({total:sum.total+v.total,unread:sum.unread+v.unread}),{total:0,unread:0});}
  const total=rows.filter(x=>x.support_type===type&&(!topic||x.topic===topic)).length;return {total,unread:null};
 }
 function countLabel(type,topic){const c=countFor(type,topic);return number(c.total)+(c.unread===null?'':' · '+t('unread')+' '+number(c.unread));}
 function updateHeadings(){
  for(const [id,summary] of headingNodes){const [type,topic]=id.split(':');summary.textContent=t(topic||type)+' ('+countLabel(type,topic)+')';}
 }
 function updateMessage(item,summary,legacy=false){summary.textContent=(legacy?item.subject:[item.sender_name,item.sender_player_id].filter(Boolean).join(' · ')||t(item.topic))+' · '+timestamp(item.created_at)+(!legacy&&snapshotReady&&!readIDs.has(item.id)?' · '+t('unread'):'');}
 async function markRead(item){
  if(readIDs.has(item.id)||marking.has(item.id)||!isSupportStaging(url))return;
  marking.add(item.id);
  try{const result=await fetchJSON('rpc/nardino_support_stage_mark_read',{p_id:item.id});if(!result?.read_ids?.includes(item.id))throw Error('Read not confirmed');
   applySnapshot(result);
   const summary=messageHeadings.get(item.id);if(summary)updateMessage(item,summary);updateHeadings();
  }catch{notice.textContent=t('unavailable');}finally{marking.delete(item.id);}
 }
 function details(key,label,remember){const d=n('details'),summary=n('summary',label);d.open=remember.has(key);d.append(summary);d.addEventListener('toggle',()=>{if(d.open)remember.add(key);else remember.delete(key);});return [d,summary];}
 function buildMessage(item,legacy=false){
  const entry=n('article'),[message,caption]=details((legacy?'legacy:':'stage:')+item.id,'',openMessages);
  updateMessage(item,caption,legacy);
  if(!legacy){messageHeadings.set(item.id,caption);message.addEventListener('toggle',()=>{if(message.open)void markRead(item);});}
  const body=n('div','','support-message-body');body.append(n('p',item.message||''));
  if(item.sender_name||item.sender_player_id)body.append(n('p',t('from')+': '+[item.sender_name,item.sender_player_id].filter(Boolean).join(' · ')));
  if(item.page_context){const view=item.page_context.split('_').at(-1);const known={menu:'menus',lobby:'play_online',daily:'play_now',tournament:'tournament',shop:'shop',rules:'learning_rules',account:'account',invitation:'private_match',match:'connection_match',request:'private_match',contact:'contact'}[view];if(known)body.append(n('small',t(known)));}
  if(item.has_attachment&&!legacy){
   const attachment=n('button',t('attachment'));attachment.type='button';const photo=n('div');attachment.onclick=async()=>{
    attachment.disabled=true;try{
     const result=await read('nardino_support_messages_stage?select=attachment&id=eq.'+encodeURIComponent(item.id));
     const raw=result[0]?.attachment;if(typeof raw!=='string'||!/^\\x[0-9a-f]+$/i.test(raw)||raw.length>524290)throw Error('Invalid attachment');
     const bytes=Uint8Array.from(raw.slice(2).match(/../g),s=>parseInt(s,16));const object=URL.createObjectURL(new Blob([bytes],{type:'image/jpeg'}));objectURLs.push(object);const image=n('img');image.src=object;image.alt=t('attachment');photo.replaceChildren(image);attachment.hidden=true;
    }catch{photo.textContent=t('attachment_unavailable');attachment.disabled=false;}
   };body.append(attachment,photo);
  }
  message.append(body);entry.append(message);return entry;
 }
 function repaint(){
  if(disposed)return;clearPhotos();headingNodes.clear();messageHeadings.clear();groups.replaceChildren();archive.replaceChildren();
  const tree=supportInboxTree(rows);
  for(const group of tree.sections){
   const visibleTopics=group.topics.filter(topic=>topic.items.length>0||countFor(group.type,topic.topic).total>0);
   if(!visibleTopics.length)continue;
   const [section,heading]=details(group.type,'',openGroups);section.className='support-type-group';headingNodes.set(group.type,heading);
   for(const topic of visibleTopics){
    const id=group.type+':'+topic.topic,[sub,caption]=details(id,'',openGroups);sub.className='support-topic-group';headingNodes.set(id,caption);
    for(const item of topic.items.sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at)))sub.append(buildMessage(item));
    if(!topic.items.length){const next=n('button',t('show_more'));next.type='button';next.onclick=load;sub.append(next);}
    section.append(sub);
   }groups.append(section);
  }
  if(!groups.childElementCount&&!notice.textContent)groups.append(n('p',t('no_messages')));
  updateHeadings();
  const legacyCount=tree.legacy.reduce((sum,g)=>sum+g.items.length,0);archiveButton.hidden=!legacyCount;archiveButton.textContent=t('legacy')+' ('+number(legacyCount)+')';archiveButton.setAttribute('aria-expanded',String(archiveOpen));archive.hidden=!archiveOpen||!legacyCount;
  for(const group of tree.legacy){const [section]=details('legacy:'+group.topic,t(group.topic)+' ('+number(group.items.length)+')',openGroups);for(const item of group.items.sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at)))section.append(buildMessage(item,true));archive.append(section);}
 }
 archiveButton.onclick=()=>{archiveOpen=!archiveOpen;archive.hidden=!archiveOpen;archiveButton.setAttribute('aria-expanded',String(archiveOpen));};
 async function load(){
  if(busy)return;busy=true;more.disabled=true;notice.textContent='';
  const size=100,tasks=[];let pageIDs=[];
  if(stageMore)tasks.push(['stage',read('nardino_support_messages_stage?select=id,support_type,topic,message,page_context,sender_name,sender_player_id,has_attachment,created_at&order=created_at.desc,id.asc&limit='+size+'&offset='+offsetStage)]);
  if(legacyMore)tasks.push(['legacy',read('nardino_support_messages?select=id,category,subject,message,created_at&order=created_at.desc,id.asc&limit='+size+'&offset='+offsetLegacy)]);
  const settled=await Promise.allSettled(tasks.map(x=>x[1]));
  for(let i=0;i<settled.length;i++){
   const kind=tasks[i][0],r=settled[i];
   if(r.status==='fulfilled'){rows.push(...r.value);if(kind==='stage'){pageIDs=r.value.map(item=>item.id);offsetStage+=r.value.length;stageMore=r.value.length===size;}else{offsetLegacy+=r.value.length;legacyMore=r.value.length===size;}}
   else{notice.textContent=t('unavailable');}
  }
  if(isSupportStaging(url))try{
   const snap=await fetchJSON('rpc/nardino_support_stage_snapshot',{p_ids:pageIDs});
   applySnapshot(snap);
  }catch{snapshotReady=false;if(!disposed)onUnreadSnapshot?.(null);notice.textContent=t('unavailable');}
  repaint();busy=false;more.disabled=false;more.hidden=!stageMore&&!legacyMore;
 }
 more.onclick=load;await load();return {dispose};
}