import {storedSession} from '../portal-session.mjs';
const key=()=>{const id=storedSession()?.session?.user?.id;return id?'nardino-chess-match-history:'+id:null;};
export function readHistory(){
 const k=key();if(!k)return [];
 try{const records=JSON.parse(localStorage.getItem(k)||'[]');return Array.isArray(records)?records:[];}catch{return [];}
}
export function recordMatch(record){
 const k=key();if(!k)return false;
 try{const records=readHistory();if(records.some(r=>r.id===record.id))return true;
 localStorage.setItem(k,JSON.stringify([record,...records].slice(0,200)));return true;}catch{return false;}
}