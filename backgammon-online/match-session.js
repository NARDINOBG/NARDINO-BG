(() => {
 const legacyKey='nardino_staging_lobby_auth_v70';
 const handoffKey=room=>legacyKey+':match:'+room;
 const origin='https://tpoujqtkcdimbpzncpsp.supabase.co';
 const publishableKey='sb_publishable_PdeoVVMxJsN2LqzE1XeebQ_jnc851fT';
 const read=(storage,key)=>{
  try{return JSON.parse(storage().getItem(key));}catch{return null;}
 };
 const write=(storage,key,value)=>{
  try{storage().setItem(key,value);return true;}catch{return false;}
 };
 const remove=(storage,key)=>{try{storage().removeItem(key);}catch{}};
 const shared=()=>window.localStorage;
 const currentTab=()=>window.sessionStorage;

 window.nardinoMatchSession={
  seed(tab,room,session){
   return !!session?.user?.id&&write(()=>tab.sessionStorage,handoffKey(room),JSON.stringify(session));
  },
  create(room){
   const auth={persistSession:true,autoRefreshToken:true,detectSessionInUrl:false,storageKey:legacyKey};
   const tabKey=handoffKey(room);
   const owner=room&&read(currentTab,tabKey)?.user?.id;
   if(owner){
    // Keep the accepted player's credentials across navigation and reloads.
    // A different lobby account cannot replace this match tab's session.
    const accountKey=legacyKey+':player:'+owner;
    auth.storageKey=accountKey;
    auth.storage={
     getItem(key){
      if(key!==accountKey){try{return shared().getItem(key);}catch{return null;}}
      const candidates=[read(shared,accountKey),read(shared,legacyKey),read(currentTab,tabKey)];
      const session=candidates.reduce((latest,candidate)=>{
       if(candidate?.user?.id!==owner)return latest;
       return !latest||candidate.expires_at>latest.expires_at?candidate:latest;
      },null);
      return session?JSON.stringify(session):null;
     },
     setItem(key,value){
      if(key===accountKey){
       write(currentTab,tabKey,value);
       if(read(shared,legacyKey)?.user?.id===owner)write(shared,legacyKey,value);
      }
      write(shared,key,value);
     },
     removeItem(key){
      remove(shared,key);
      if(key===accountKey)remove(currentTab,tabKey);
     }
    };
   }
   return window.supabase?.createClient(origin,publishableKey,{auth});
  }
 };
})();
