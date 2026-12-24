const copyText=async (text, fallback)=>{
 try{await navigator.clipboard.writeText(text);return true;}catch{}
 if(fallback.value!==text)return false;
 fallback.focus();fallback.select();return false;
};
const languages={
 en:{opponent:'Invite Opponent Link',spectator:'Invite Spectator Link',copy:'Copy link',sms:'SMS',mail:'Email',more:'Share…',copyMessage:'Copy invite message',linkCopied:'Link copied.',messageCopied:'Invitation copied. Paste it in Messages if it opens blank.',manual:'Select and copy the text.',noShare:'Copy the link or use one of the apps above.',openMessages:'Open Messages',wa:'WhatsApp',
 opponentHint:'The first person to accept this link can play. Only share it with your opponent.',spectatorHint:'Anyone with this link can watch, but can’t play or chat.',targetedHint:'Only the invited friend can use this link to play.',
 games:{chess:'chess',backgammon:'backgammon'},body:(role,name)=>role==='opponent'?`You’re invited to play a private game of ${name} with me on Nardino. Open this link and accept the invite to play:`:`You’re invited to watch a private game of ${name} on Nardino. Open this spectator link to watch:`},
 fa:{opponent:'لینک دعوت حریف',spectator:'لینک دعوت تماشاچی',copy:'کپی لینک',sms:'پیامک',mail:'ایمیل',more:'اشتراک‌گذاری…',copyMessage:'کپی متن دعوت',linkCopied:'لینک کپی شد.',messageCopied:'متن دعوت کپی شد. اگه پیام‌رسان متن رو نیاورد، متن رو بچسبون.',manual:'متن رو انتخاب و کپی کن.',noShare:'لینک رو کپی کن یا یکی از برنامه‌های بالا رو باز کن.',openMessages:'باز کردن پیام‌رسان',wa:'واتساپ',
 opponentHint:'اولین کسی که دعوت رو قبول کنه، حریف می‌شه. این لینک رو فقط برای حریف بفرست.',spectatorHint:'هرکی این لینک رو داشته باشه فقط می‌تونه بازی رو تماشا کنه؛ نه بازی کنه، نه چت.',targetedHint:'فقط دوستی که دعوتش کردی می‌تونه با این لینک وارد بازی بشه.',
 games:{chess:'شطرنج',backgammon:'تخته‌نرد'},body:(role,name)=>role==='opponent'?`دعوتت می‌کنم با من توی ناردینو یه بازی خصوصی ${name} بازی کنی. لینک رو باز کن و دعوت رو قبول کن:`:`دعوتت می‌کنم بازی خصوصی ${name} رو توی ناردینو تماشا کنی. این لینک مخصوص تماشاست:`}
};
export function inviteShareContent({url,role,game,lang='en',apple=false,host,guest,startsAt,length}){
 const L=languages[lang]||languages.en;
 if(!Object.hasOwn(L.games,game)||!['opponent','spectator'].includes(role)||(game==='chess'&&role==='spectator'))throw new TypeError('Invalid invitation type');
 const link=new URL(url);if(link.protocol!=='https:'||link.username||link.password)throw new TypeError('Invalid invitation URL');
 const subject=L[role]+' · Nardino';
 const localized=lang==='fa',name=L.games[game],clean=v=>typeof v==='string'?v.replace(/[\r\n\u0000-\u001f]+/g,' ').trim().slice(0,80):'';
 const from=clean(host),other=clean(guest),parts=[];
 if(from&&role==='opponent')parts.push(localized?`${from} شما را به یک بازی خصوصی ${name} در اپلیکیشن / وب‌سایت ناردینو دعوت کرده است.`:`${from} has invited you to a private ${name} match on Nardino (app / website).`);
 else if(from&&other&&role==='spectator')parts.push(localized?`${from} شما را به تماشای بازی خصوصی تخته‌نرد بین ${from} و ${other} دعوت کرده است.`:`${from} has invited you to watch a private backgammon match between ${from} and ${other} on Nardino.`);
 else if(from&&role==='spectator')parts.push(localized?`${from} شما را به تماشای یک بازی خصوصی تخته‌نرد در ناردینو دعوت کرده است.`:`${from} has invited you to watch a private backgammon match on Nardino.`);
 else parts.push(L.body(role,name));
 const date=new Date(startsAt??NaN);
 if(Number.isFinite(+date)){
  const d=new Intl.DateTimeFormat(localized?'fa':'en-AU',{day:'numeric',month:'long',year:'numeric',calendar:'gregory'}).format(date);
  const t=new Intl.DateTimeFormat(localized?'fa':'en-AU',{hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(date);
  parts.push(localized?`تاریخ و ساعت: ${d}، ${t}`:`When: ${d}, ${t}`);
 }
 const score=String(length||'').match(/^([0-9]+):[0-9]+$/)?.[1];
 if(role==='opponent'&&game==='backgammon'&&score)parts.push(localized?`مسابقهٔ ${new Intl.NumberFormat('fa').format(score)} امتیازی`:`${score}-point match`);
 if(from)parts.push(role==='opponent'?(localized?'برای پذیرفتن یا رد دعوت، لینک را باز کنید:':'Open the link to accept or decline:'):(localized?'لینک مخصوص تماشا:':'View-only link:'));
 const text=parts.join('\r\n'),message=text+'\r\n'+link.href;
 const enc=encodeURIComponent;
 return {link:link.href,subject,text,message,mail:'mailto:?subject='+enc(subject)+'&body='+enc(message),whatsapp:'https://wa.me/?text='+enc(message),sms:apple?'sms:':'sms:?body='+enc(message),L};
}
export function mountInviteShare(container,options){
 if(!container||!options?.url)return false;
 const apple=/Mac|iPhone|iPad|iPod/i.test(navigator.userAgent);
 const data=inviteShareContent({...options,apple}),L=data.L;
 const el=(tag,text)=>{const node=document.createElement(tag);if(text)node.textContent=text;return node;};
 const compact=options.compact===true;
 const panel=el(options.inline?'section':'details');panel.className='nardino-invite-share nardino-invite-share--'+options.role+(compact?' nardino-invite-share--compact':'');
 panel.dir=options.lang==='fa'?'rtl':'ltr';
 if(!options.inline){const toggle=el('summary',L[options.role]);toggle.className='nardino-invite-share-title';panel.append(toggle);}
 else panel.setAttribute('aria-label',L[options.role]);
 const hint=options.targeted&&options.role==='opponent'?L.targetedHint:L[options.role+'Hint'];
 if(!compact)panel.append(el('p',hint));
 const input=el('input');input.type='text';input.readOnly=true;input.value=data.link;input.dir='ltr';input.setAttribute('aria-label',L[options.role]);input.className='nardino-invite-share-url';input.hidden=compact;
 const tools=el('div');tools.className='nardino-invite-share-actions';
 const output=el('p');output.setAttribute('aria-live','polite');output.className='nardino-invite-share-status';
 const draft=el('textarea');draft.hidden=true;draft.readOnly=true;draft.value=data.message;draft.setAttribute('aria-label',L.copyMessage);
 const button=(label,action)=>{const b=el('button',label);b.type='button';b.className='bg-button';b.addEventListener('click',action);tools.append(b);return b;};
 const anchor=(label,href)=>{const a=el('a',label);a.className='bg-button';a.href=href;a.referrerPolicy='no-referrer';tools.append(a);return a;};
 const copyMessage=async()=>{if(await copyText(data.message,draft)){output.textContent=L.messageCopied;}else{draft.hidden=false;draft.focus();draft.select();output.textContent=L.manual;}};
 const copy=button(L.copy,async()=>{
  if(await copyText(data.link,input)){output.textContent=L.linkCopied;return;}
  input.hidden=false;input.focus();input.select();output.textContent=L.manual;
 });
 if(options.copyIcon){
  copy.setAttribute('aria-label',L.copy);copy.title=L.copy;
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),top=document.createElementNS(ns,'rect'),bottom=document.createElementNS(ns,'path');
  for(const [k,v] of Object.entries({viewBox:'0 0 24 24',width:'19',height:'19','aria-hidden':'true',focusable:'false',fill:'none',stroke:'currentColor','stroke-width':'1.7','stroke-linecap':'round','stroke-linejoin':'round'}))svg.setAttribute(k,v);
  for(const [k,v] of Object.entries({x:'8',y:'8',width:'12',height:'12',rx:'2'}))top.setAttribute(k,v);
  bottom.setAttribute('d','M16 4H6a2 2 0 0 0-2 2v10');svg.append(top,bottom);copy.replaceChildren(svg);
 }
 if(compact){
  copy.classList.add('invite-copy-icon');copy.setAttribute('aria-description',hint);
 }
 if(apple&&compact){
  const sms=anchor(L.sms,data.sms);
  sms.addEventListener('click',()=>{void copyMessage();});
 }else if(apple){
  const composer=el('a',L.openMessages);composer.className='bg-button';composer.href=data.sms;composer.hidden=true;
  button(L.sms,()=>{composer.hidden=false;void copyMessage();});
  tools.append(composer);
 }else anchor(L.sms,data.sms);
 const wa=anchor(L.wa,data.whatsapp);wa.target='_blank';wa.rel='noopener noreferrer';
 anchor(L.mail,data.mail);
 if(options.copyIcon)tools.append(copy);
 if(!compact&&typeof navigator.share==='function')button(L.more,async()=>{try{await navigator.share({title:data.subject,text:data.text,url:data.link});}catch(e){if(e.name!=='AbortError')output.textContent=L.noShare;}});
 if(!compact)button(L.copyMessage,copyMessage);
 if(compact)panel.append(tools,output,input,draft);else panel.append(input,tools,output,draft);
 container.replaceChildren(panel);return true;
}
