import {local} from './backgammon-shell.mjs?v=support-categories-2';
import {progressSummary,showMatchHistory} from './backgammon-play/progress.mjs?v=135';
import {accountURL,verifiedSession} from './portal-session.mjs';
import {origin,key} from './nardino-auth-config.mjs';

const byId=id=>document.getElementById(id);
const status=byId('historyStatus'), signIn=byId('historySignIn'), more=byId('historyMore');
const rating=byId('historyRating'), history=byId('historyMatches');
const pageSize=30;
const matches=[];
let session, progress, loaded=false, error='', hasMore=false, loadingMore=false, retryMore=false;

function paint(){
 const fa=document.documentElement.lang==='fa';
 byId('historyTitle').textContent=local('Backgammon Match History','سابقهٔ بازی‌های تخته‌نرد');
 byId('historyRatingTitle').textContent=local('Level and Rating','سطح و رتبه');
 document.querySelector('[data-game-header] .bg-back').href='/backgammon.html?'+
  new URLSearchParams({lang:document.documentElement.lang});
 signIn.textContent=local('Sign in to view your matches','برای دیدن سابقه وارد حساب شو');
 signIn.href=accountURL(location.pathname+location.search);
 signIn.hidden=error!=='sign-in';
 status.hidden=loaded;
 status.textContent=error==='sign-in'
  ?local('Your match history is linked to your player account.','سابقهٔ مسابقه‌ها به حساب بازیکن وصل است.')
  :error
   ?local('Could not load your matches. Reload to retry.','سابقه بارگذاری نشد. برای تلاش دوباره صفحه را تازه‌سازی کن.')
   :local('Loading match history…','در حال بارگذاری سابقهٔ بازی‌ها…');
 rating.hidden=progress===undefined;
 if(!rating.hidden)progressSummary(byId('historySummary'),progress,fa);
 history.hidden=!loaded;
 if(loaded)showMatchHistory(byId('matchList'),matches,fa);
 more.hidden=!hasMore;
 more.disabled=loadingMore;
 more.textContent=retryMore
  ?local('Retry loading matches','تلاش دوباره برای بارگذاری مسابقه‌ها')
  :local('Load more matches','نمایش مسابقه‌های بیشتر');
}

async function rpc(name,args){
 const response=await fetch(origin+'/rest/v1/rpc/nardino_backgammon_'+name,{
  method:'POST',headers:{apikey:key,Authorization:'Bearer '+session.token,'Content-Type':'application/json'},
  body:JSON.stringify(args)
 });
 if(!response.ok)throw new Error('Could not load '+name);
 return response.json();
}

async function loadInitial(){
 try{
  session=await verifiedSession();
  if(!session){error='sign-in';return;}
  const [summary,first]=await Promise.allSettled([rpc('progress',{}),rpc('history',{p_offset:0})]);
  progress=summary.status==='fulfilled'?summary.value:null;
  if(first.status==='rejected'){error='load';return;}
  matches.push(...first.value);
  hasMore=first.value.length>=pageSize;
  loaded=true;
 }catch{error='load';}
 finally{paint();}
}

more.onclick=async()=>{
 if(loadingMore||!hasMore)return;
 loadingMore=true;
 more.disabled=true;
 try{
  if(session.session.expires_at<=Date.now()/1000+30){
   session=await verifiedSession();
   if(!session){error='sign-in';loaded=false;hasMore=false;progress=undefined;matches.length=0;return;}
  }
  const next=await rpc('history',{p_offset:matches.length});
  matches.push(...next);
  hasMore=next.length>=pageSize;
  retryMore=false;
 }catch{retryMore=true;}
 finally{loadingMore=false;paint();}
};

document.addEventListener('backgammonlanguage',paint);
paint();
void loadInitial();
