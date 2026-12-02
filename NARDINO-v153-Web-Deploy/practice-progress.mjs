const route=new URL(location.href);
route.searchParams.delete('room');
const key='nardino-practice:v1:'+route.pathname+route.search;

export function readProgress(){
 try{return JSON.parse(sessionStorage.getItem(key));}catch{return null;}
}

export function saveProgress(progress){
 try{sessionStorage.setItem(key,JSON.stringify(progress));}catch{}
}

export function clearProgress(){
 try{sessionStorage.removeItem(key);}catch{}
}
