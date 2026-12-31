import {loadNet,makeMaster} from './master-nn.mjs?v=746-iranian-analysis';
import {legalMoves,simulateDie,computerPositionKey} from './solo-rules.mjs?v=746-iranian-analysis';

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
  if(data.type==='preview-analysis'){
   const {turns}=data;
   if(!Array.isArray(turns)||turns.length>600)throw Error('Invalid analysis batch');
   for(let index=0;index<turns.length;index++){
    const {before,played}=turns[index];
    const result=ai.analyseTurn(before,played,before.turn,350,traditional===true);
    postMessage({type:'preview-analysis-turn',id,index,result});
   }
   postMessage({type:'preview-analysis-done',id});return;
  }
  postMessage({type:'result',id,...ai.plan(position,'b',traditional,options)});
 }catch(error){postMessage({type:'result',id,error:String(error)});}
};
