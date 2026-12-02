import {origin,key} from '/nardino-auth-config.mjs';

export function computerLive({id,host,guest,style,length}){
 const client=window.supabase?.createClient(origin,key,{
  auth:{storageKey:'nardino_staging_lobby_auth_v70',detectSessionInUrl:false},
  global:{fetch:(input,init)=>fetch(input,{...init,keepalive:true})}
 });
 let snapshot, version=Date.now(), sending=false, dirty=false;
 async function flush(){
  if(!client||sending||!dirty)return;
  sending=true;dirty=false;
  const payload=snapshot;
  try{
   const {error}=await client.rpc('nardino_backgammon_publish_computer',{p_id:id,p_snapshot:payload});
   if(error)throw error;
  }catch{
   dirty=true;
   return;
  }finally{sending=false;}
  if(payload.game.matchFinished){
   clearInterval(timer);
   removeEventListener('online',heartbeat);
   document.removeEventListener('visibilitychange',onVisible);
  }else if(dirty)flush();
 }
 function heartbeat(){
  if(snapshot){dirty=true;flush();}
 }
 function onVisible(){if(!document.hidden)heartbeat();}
 const timer=client&&setInterval(heartbeat,15000);
 if(client){
  addEventListener('online',heartbeat);
  document.addEventListener('visibilitychange',onVisible);
 }
 return (game,scores,finished,dice)=>{
  if(snapshot?.game.matchFinished)return;
  snapshot={host,guest,style,length,version:++version,
   game:{points:game.points.slice(),barW:game.barW,barB:game.barB,offW:game.offW,offB:game.offB,
    turn:game.turn,phase:game.phase,dice:dice.slice(),remaining:game.remaining.slice(),
    cubeValue:game.cubeValue,cubeOwner:game.cubeOwner,scoreWhite:scores.w,scoreBlack:scores.b,
    matchFinished:finished,winner:finished?game.winner:null}};
  dirty=true;flush();
 };
}
