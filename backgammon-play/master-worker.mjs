import {loadNet,makeMaster} from './master-nn.mjs?v=313-master';
import {legalMoves,simulateDie,computerPositionKey} from './solo-rules.mjs?v=313-master';

const url=new URL('./master-net.json?v=nn2',import.meta.url);
const engine=fetch(url).then(response=>{
 if(!response.ok)throw Error('Master model HTTP '+response.status);
 return response.json();
}).then(json=>makeMaster(loadNet(json),{legalMoves,simulateDie,computerPositionKey}));
engine.then(()=>postMessage({type:'ready'}),error=>postMessage({type:'error',message:String(error)}));
self.onmessage=async ({data})=>{
 const {id,position,traditional,options}=data;
 try{
  const ai=await engine;
  const payload=data.type==='cube'
   ? {probabilities:ai.probabilities(position,position.turn)}
   : ai.plan(position,'b',traditional,options);
  postMessage({type:'result',id,...payload});
 }catch(error){postMessage({type:'result',id,error:String(error)});}
};
