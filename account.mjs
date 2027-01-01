import {isStoredUsername} from './username-rules.mjs?v=516';
import {isReservedUsername,usernameValidation,usernameText,confirmedProfileUpdate} from './username-feedback.mjs?v=1';
import {profileCountry,profileFlag,suggestedProfileCountry} from './profile-flag.mjs?v=687-country-picker';
import {confirmationText,pendingConfirmationText,successConfirmationText,normalizeRegistrationLanguage,supportedLanguages} from './account-confirm-locales.mjs?v=149';
import {cropPhoto} from './avatar-crop.mjs?v=548';
import {passwordGuide} from './registration-password.mjs?v=12-characters';
import {birthDateLimits,checkBirthDate} from './account-birth-date.mjs?v=free-registration';
import {recoveryTokenFromLink,signupTokenFromLink} from './email-confirmation.mjs?v=account-recovery';
import {isDuplicateSignupEmail,signupEmailConflict} from './registration-email.mjs';
import {registrationPolicies} from './legal.mjs?v=583';
import {documents,version} from './legal-documents.mjs?v=room-age-access';
import {l,element,action,row} from './practice-ui.mjs';

import {origin,key} from './nardino-auth-config.mjs';
import {sessionKey,adminSessionKey,sessionExpiry,storedSession,refreshStoredSession,claimNormalPlayerSession,checkNormalPlayerSession,clearAdminUnlock,currentPlayerIdentity} from './portal-session.mjs?v=admin-identity-790';
import {clearMatchingPlayerStorage} from './player-session-guard.mjs';
const rememberKey=sessionKey+'-remember';
const signupRememberKey=sessionKey+'-signup-remember';
const normalizeEmail=value=>value.trim().toLowerCase();
function pendingSignupRemember(){
 try{
  const pending=JSON.parse(localStorage.getItem(signupRememberKey)??'null');
  if(pending?.until>Date.now()&&typeof pending.email==='string'&&typeof pending.keep==='boolean')return pending;
  if(pending)localStorage.removeItem(signupRememberKey);
 }catch{}
 return null;
}
import {watchAdminAccess} from './admin-access-watch.mjs?v=790';
const panel=document.getElementById('account');
let stopAccountAdminWatch=null;
const adminLogin=new URLSearchParams(location.search).get('admin')==='1';
let accountReady=false;
let screen='signin',message='',noticeKind='',busy=false,emailPassword='',emailRegistrationSubmitted=false;
let duplicateEmail='',signupRemember=false;
let recoverySession=null;
const consent={accepted:false}, draft={};
let providerPending=false;
const authScope=adminLogin?adminSessionKey:sessionKey;
if(adminLogin)clearAdminUnlock();
const initialSession=storedSession(authScope);
let resume=initialSession?initialSession.storage===localStorage:localStorage.getItem(rememberKey)!=='false';
let session=initialSession?.session??null;
const callback=new URL(location.href);
const code=callback.searchParams.get('code');
const providerCallback=callback.searchParams.get('auth')==='provider';
const recoveryCallback=callback.searchParams.get('recover')==='1';
const fragment=new URLSearchParams(callback.hash.slice(1));
let recoveryHash=recoveryCallback?fragment.get('token_hash'):null;
if(recoveryHash&&!/^[A-Za-z0-9_-]{20,512}$/.test(recoveryHash))recoveryHash=null;
let signupHash=recoveryCallback?null:fragment.get('token_hash');
if(signupHash&&!/^[A-Za-z0-9_-]{20,512}$/.test(signupHash))signupHash=null;
const callbackLanguage=callback.searchParams.get('lang');
function applyAccountLanguage(value){
 const lang=normalizeRegistrationLanguage(value);const select=document.querySelector('.language');
 try{localStorage.setItem('nardino-language',lang);}catch{}
 document.documentElement.lang=lang;document.documentElement.dir=['fa','ar'].includes(lang)?'rtl':'ltr';
 if(select&&select.value!==lang){select.value=lang;select.dispatchEvent(new Event('change'));}
}
function registrationLanguage(){return normalizeRegistrationLanguage(document.querySelector('.language')?.value||document.documentElement.lang);}
if(supportedLanguages.includes(callbackLanguage))applyAccountLanguage(callbackLanguage);
const callbackError=callback.searchParams.get('error_code')??fragment.get('error_code');
const emailCallbackToken=fragment.get('type')==='signup'?fragment.get('access_token'):null;
if(code||callbackError||callback.hash){
 for(const parameter of ['code','auth','error','error_code','error_description'])callback.searchParams.delete(parameter);
 callback.hash='';
 history.replaceState(null,'',callback.pathname+callback.search);
}
const base64url=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const verificationKey=sessionKey+'-verification',providerKey=sessionKey+'-provider',recoveryKey=sessionKey+'-recovery';
async function authChallenge(){
 const verifier=base64url(crypto.getRandomValues(new Uint8Array(32)));
 const challenge=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier));
 return {verifier,params:{code_challenge:base64url(new Uint8Array(challenge)),code_challenge_method:'s256'}};
}
function rememberChallenge(provider,verifier){
 (provider?sessionStorage:localStorage).setItem(provider?providerKey:verificationKey,JSON.stringify({verifier,resume}));
}
async function revokeVerificationSession(token){
 try{await request('/auth/v1/logout?scope=local',{method:'POST',token});}catch{}
}
function save(){
 if(adminLogin){
  if(!session){sessionStorage.removeItem(adminSessionKey);return;}
  const expiresAt=sessionExpiry(session)||Math.floor(Date.now()/1000)+Number(session.expires_in||0);
  session={...session,expires_at:expiresAt};sessionStorage.setItem(adminSessionKey,JSON.stringify(session));return;
 }
 if(!session){localStorage.removeItem(sessionKey);sessionStorage.removeItem(sessionKey);return;}
 const selected=resume?localStorage:sessionStorage;
 const other=resume?sessionStorage:localStorage;
 const expiresAt=sessionExpiry(session)||Math.floor(Date.now()/1000)+Number(session.expires_in||0);
 session={...session,expires_at:expiresAt};
 selected.setItem(sessionKey,JSON.stringify(session));
 other.removeItem(sessionKey);
}
async function request(path,{method='GET',data,token,prefer,signal}={}){
 if(!adminLogin&&token&&method!=='GET'&&path.startsWith('/rest/v1/')&&!providerPending){
  if(!await checkNormalPlayerSession(token,{claimUnclaimed:false}))throw Error(l('Signed out because another device logged in.','به دلیل ورود از دستگاه دیگری، از حساب خارج شدید.'));
 }
 const headers={apikey:key,'Content-Type':'application/json'};
 if(token)headers.Authorization='Bearer '+token;
 if(prefer)headers.Prefer=prefer;
 const response=await fetch(origin+path,{method,headers,signal,body:data===undefined?undefined:JSON.stringify(data)});
 const raw=await response.text();
 let body;
 try{body=raw?JSON.parse(raw):null;}catch{}
 if(!response.ok)throw Object.assign(new Error(body?.msg??body?.message??l('Request failed. Please try again.','درخواست انجام نشد. دوباره تلاش کن.')),{code:body?.error_code??body?.code,status:response.status,retryAfter:response.headers.get('Retry-After')});
 return body;
}
async function access(){
 const saved=storedSession(authScope);
 if(!providerPending&&saved&&saved.session.access_token===session?.access_token){
  session=await refreshStoredSession(null,authScope);
  if(session)return session.access_token;
  throw Object.assign(new Error('Sign in again.'),{code:'session_not_found'});
 }
 if(sessionExpiry(session)>Date.now()/1000+30)return session.access_token;
 if(!session?.refresh_token)throw new Error('Sign in again.');
 session=await request('/auth/v1/token?grant_type=refresh_token',{method:'POST',data:{refresh_token:session.refresh_token}});
 if(!providerPending)save();
 return session.access_token;
}
let profile=null,user=null,adminNameAllowed=false;
const profileText=key=>usernameText(registrationLanguage(),key);
function prepareUsername(item,{unchanged=null,allowReserved=false}={}){
 const input=item.input;
 input.maxLength=24;input.autocomplete='username';input.autocapitalize='none';input.spellcheck=false;input.dir='ltr';
 input.placeholder='player1';
 const label=item.wrapper.firstElementChild;label.id='readable-username-label';input.setAttribute('aria-labelledby',label.id);
 const help=element('small',profileText('help')+(allowReserved?' '+profileText('adminHelp'):''),'account-hint');help.id='readable-username-help';
 const feedback=element('small','','account-hint account-username-error');feedback.id='readable-username-error';feedback.setAttribute('role','status');feedback.setAttribute('aria-live','polite');feedback.hidden=true;
 input.setAttribute('aria-describedby',help.id+' '+feedback.id);item.wrapper.append(help,feedback);
 const check=()=>usernameValidation(input.value,{unchanged,allowReserved,existing:profile?.username});
 const refresh=({show=false}={})=>{
  const issue=check(),message=issue?profileText(issue):'';
  input.setCustomValidity(message);input.setAttribute('aria-invalid',String(!!issue));
  feedback.hidden=!show||!issue;
  feedback.textContent=show&&issue?(unchanged!==null?profileText('invalidSave')+' ':'')+message:'';
  return message;
 };
 input.addEventListener('input',()=>refresh({show:true}));
 // Invalid native form controls prevent the submit handler; still show persistent feedback.
 input.addEventListener('invalid',()=>refresh({show:true}));
 const validate=()=>{const message=refresh({show:true});if(message){input.reportValidity();throw new Error(message);}};
 validate.reset=()=>refresh();
 return validate;
}
async function loadProfile(create=false){
 const token=await access();
 user=await request('/auth/v1/user',{token});
 if(user.is_anonymous||!user.email_confirmed_at){
  throw new Error(l('Confirm your email before continuing.','ابتدا ایمیلت را تأیید کن.'));
 }
 const lookup=()=>request('/rest/v1/nardino_card_player_profiles?select=public_player_id,username,avatar_url,country_code&user_id=eq.'+encodeURIComponent(user.id),{token});
 const [rows,nameAllowed]=await Promise.all([lookup(),request('/rest/v1/rpc/nardino_profile_can_use_reserved_name',{method:'POST',token,data:{}}).catch(()=>false)]);
 adminNameAllowed=nameAllowed===true;
 profile=rows[0]??null;
 const chosen=user.user_metadata?.nardino_username;
 if(!profile&&create&&isStoredUsername(chosen)&&(!isReservedUsername(chosen)||adminNameAllowed)){
  try{
   const rows=await request('/rest/v1/nardino_card_player_profiles',{method:'POST',token,data:{username:chosen},prefer:'return=representation'});
   profile=rows[0]??null;
  }catch(error){
   if(error.code!=='23505')throw error;
   profile=(await lookup())[0]??null;
  }
 }
 if(profile)await claimRegistrationReferral(token);
 screen=profile?'signed':'profile';
}
async function claimRegistrationReferral(token){
 if(adminLogin||recoveryCallback)return;
 let destination;
 try{destination=safeDestination(new URL(location.href).searchParams.get('return')??localStorage.getItem(sessionKey+'-return')??user?.user_metadata?.nardino_return);}catch{return;}
 if(!destination)return;
 const url=new URL(destination);
 const invite=url.searchParams.get('invite');
 if(url.pathname!==new URL('./share.html',location.href).pathname||
    !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(invite||''))return;
 const controller=new AbortController(), timeout=setTimeout(()=>controller.abort(),2000);
 try{await request('/rest/v1/rpc/nardino_record_registration_referral',{method:'POST',token,data:{p_token:invite},signal:controller.signal});}
 catch{}finally{clearTimeout(timeout);}
}
function field(label,type,name){
 const input=element('input');input.type=type;input.name=name;input.required=true;
 const wrapper=element('label','','account-field');wrapper.append(element('span',label),input);
 return {input,wrapper};
}
function formWith(...fields){
 const form=element('form');
 form.append(...fields.map(field=>field.wrapper));
 return form;
}
function submit(form,text,run,onError){
 const button=element('button',text,'primary');
 button.disabled=busy;button.type='submit';form.append(button);
 form.onsubmit=async event=>{
  event.preventDefault();
  if(busy||form.dataset.resendCooling==='true')return;
  busy=true;button.disabled=true;
  const startingScreen=screen;
  let keepForm=false;
  try{message='';keepForm=(await run())===false;}catch(error){
   if(onError){keepForm=true;onError(error.message);}
   else message=error.message;
  }finally{
   busy=false;
   if(keepForm)button.disabled=form.dataset.resendCooling==='true';
   else{
    render();
    if(screen!==startingScreen)(panel.querySelector('[aria-invalid="true"]')??panel.querySelector('h1'))?.focus();
   }
  }
 };
 return button;
}
function setScreen(next){
 screen=next;message='';noticeKind='';render();panel.querySelector('h1')?.focus();
}
// The visible site Back control goes back one registration step before leaving Account.
const registrationBack = Object.freeze({
 'signup-method':'signin','signup-email':'signin','signup-details':'signup-email',
 'social-details':'signin','verify':'signin','confirm-link':'signin','welcome':'signin'
});
document.addEventListener('nardino:back',event=>{
 const from=screen;
 if(!accountReady||!Object.hasOwn(registrationBack,from)||event.defaultPrevented)return;
 event.preventDefault();
 if(busy)return;
 if(from==='social-details'){session=null;providerPending=false;user=null;consent.accepted=false;}
 if(from==='confirm-link')signupHash=null;
 if(from==='verify'||from==='confirm-link'||from==='welcome'){
  const u=new URL(location.href);
  if(u.searchParams.has('verify')){
   u.searchParams.delete('verify');history.replaceState(history.state,'',u.pathname+u.search);
  }
 }
 setScreen(registrationBack[from]);
 window.scrollTo(0,0);
},true);
function actionWithClass(label,run,kind='account-secondary'){
 const button=action(label,run);button.className=kind;return button;
}
function emailField(signingIn){
 const email=field(l('Email address','آدرس ایمیل'),'email','email');
 email.input.id='account-email';
 email.input.autocomplete=signingIn?'username':'email';
 email.input.inputMode='email';email.input.autocapitalize='none';email.input.spellcheck=false;
 email.input.setAttribute('autocorrect','off');
 email.input.placeholder='name@example.com';email.input.value=draft.email??'';
 email.input.addEventListener('input',()=>{draft.email=email.input.value;});
 return email;
}
function passwordField(signup,confirm=false){
 const labelText=confirm?l('Repeat new password','تکرار رمز عبور جدید'):l('Password','رمز عبور');
 const password=field(labelText,'password',confirm?'password-confirmation':'password');
 const input=password.input;
 input.id=confirm?'account-password-confirmation':'account-password';
 input.autocomplete=signup?'new-password':'current-password';
 input.dataset.passwordField='';
 input.spellcheck=false;input.autocapitalize='none';
 input.placeholder=signup?l('At least 12 characters','حداقل ۱۲ کاراکتر'):l('Enter your password','رمز عبور را وارد کن');
 const label=element('label',labelText);label.htmlFor=input.id;
 const toggle=actionWithClass(l('Show','نمایش'),()=>{
  const visible=input.type==='password';
  const filled=input.value;
  input.type=visible?'text':'password';
  if(filled&&input.value!==filled)input.value=filled;
  toggle.textContent=visible?l('Hide','پنهان'):l('Show','نمایش');
  toggle.setAttribute('aria-pressed',String(visible));
  toggle.setAttribute('aria-label',visible?l('Hide password','پنهان کردن رمز عبور'):l('Show password','نمایش رمز عبور'));
 },'account-password-toggle');
 toggle.setAttribute('aria-controls',input.id);
 toggle.setAttribute('aria-pressed','false');
 toggle.setAttribute('aria-label',l('Show password','نمایش رمز عبور'));
 password.wrapper=row('account-field',label,row('account-password-line',input,toggle));
 return password;
}
function localAuthError(error){
 const text=error.message;
 if(error.code==='sign_in_required'||text==='NARDINO_ACCOUNT_CLOSED')return l('Your session has ended. Sign in again to continue.','نشستت پایان یافته. برای ادامه دوباره وارد شو.');
 if(error.code==='account_deletion_unavailable')return l('Account deletion could not complete. Try again.','حذف حساب کامل نشد. دوباره تلاش کن.');
 if(error.code==='email_not_confirmed')return l('Confirm your email before signing in.','قبل از ورود، ایمیلت را تأیید کن.');
 if(error.code==='otp_expired')return l('This link is expired or already used. Try signing in. If your email is still unconfirmed, request a new email below.','این لینک منقضی شده یا قبلاً استفاده شده است. یک‌بار وارد شو. اگر ایمیل هنوز تأیید نشده، از پایین ایمیل جدید بگیر.');
 if(['over_email_send_rate_limit','over_request_rate_limit'].includes(error.code))return l('Please wait a minute and try again.','یک دقیقه صبر کن و دوباره تلاش کن.');
 if(error instanceof TypeError)return l('Could not connect. Check your internet connection and try again.','ارتباط برقرار نشد. اینترنت را بررسی کن و دوباره تلاش کن.');
 if(error.code==='invalid_credentials')return l('The email or password is incorrect.','ایمیل یا رمز عبور اشتباه است.');
 if(error.code==='23505')return l('That player name is already taken. Choose another.','این نام بازیکن قبلاً گرفته شده. نام دیگری انتخاب کن.');
 if(error.code==='weak_password')return l('Choose a stronger password. Try a longer mix of unrelated words, letters and numbers.','رمز قوی‌تری انتخاب کن. چند کلمهٔ نامرتبط، حرف و عدد را ترکیب کن.');
 if(text.includes('NARDINO_MINIMUM_AGE'))return l('You must be at least 18 years old.','باید ۱۸ سال کامل داشته باشی.');
 if(text.includes('NARDINO_FUTURE_BIRTH_DATE'))return l('Date of birth cannot be in the future.','تاریخ تولد نمی‌تواند در آینده باشد.');
 if(text.includes('NARDINO_INVALID_BIRTH_DATE'))return l('Enter a valid date of birth.','یک تاریخ تولد معتبر وارد کن.');
 if(text.includes('NARDINO_REGISTRATION_REQUIREMENTS'))return l('Check your details and accept the terms before registering.','اطلاعات فرم را بررسی کن و قوانین را بپذیر.');
 return text;
}
function authSubmit(form,label,run){
 const error=element('p','','account-form-error');error.setAttribute('role','alert');
 form.append(error);
 return submit(form,label,async()=>{error.textContent='';try{return await run();}catch(e){throw new Error(localAuthError(e));}},message=>{error.textContent=message;});
}
function step(box,label,body){
 if(label)box.append(element('p',label,'account-step'));
 if(body)box.append(element('p',body,'account-intro'));
}
const providerNames={google:'Google',apple:'Apple'};
let providerSettings,providerStatus,emailVerificationEnabled;
async function settings(){
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),6500);
 try{
  const result=await request('/auth/v1/settings',{signal:controller.signal});
  providerSettings=result.external??{};providerStatus='ready';
  emailVerificationEnabled=result.mailer_autoconfirm!==true;
 }catch{providerStatus='unavailable';}
 finally{clearTimeout(timeout);}
 refreshProviderButtons();
}
function refreshProviderButtons(){
 for(const button of panel.querySelectorAll('[data-auth-provider]')){
  button.disabled=busy||providerSettings?.[button.dataset.authProvider]!==true;
 }
 const status=panel.querySelector('.account-provider-status');
 if(!status)return;
 if(providerStatus==='unavailable'){
  status.textContent=l('Google and Apple availability could not be checked. You can continue with email.','بررسی دسترسی Google و Apple انجام نشد. می‌توانی با ایمیل ادامه بدهی.');return;
 }
 if(!providerSettings){status.textContent=l('Checking Google and Apple…','در حال بررسی Google و Apple…');return;}
 const inactive=Object.keys(providerNames).filter(provider=>!providerSettings[provider]).map(provider=>providerNames[provider]);
 status.textContent=inactive.length?inactive.join(' / ')+l(' sign-in is not active on this site yet.',' هنوز روی این سایت فعال نشده است.'):'';
}
const accountBase=new URL('./',location.href);
function menuReturn(source){
 const target=new URL('board-preview-menu.html',accountBase);
 if(source){target.search=source.search;target.hash=source.hash;}
 target.searchParams.set('return','account');return target.href;
}
function safeDestination(value){
 if(typeof value!=='string'||!value||value.startsWith('//'))return null;
 try{const url=new URL(value,accountBase);
  const mainPage=/^\/(?:index|board-preview-menu|card-games|backgammon|backgammon-board|backgammon-board-lab|backgammon-history|backgammon-test|match|news|in-person-tournaments|nardino-iranian-set-sandbox|play|contacts|contact|feedback|hokm|shalam|blackjack|poker|poker-table|share|legal|library|poker-history|poker-rules|poker-training)\.html$/;
  const roomPage=/^\/backgammon-online\/(?:match|play|friendly-room|friendly|friendly-invitations|join-pending|tournaments|watch)\.html$/;
  const path=url.pathname.startsWith(accountBase.pathname)?'/'+url.pathname.slice(accountBase.pathname.length):url.pathname;
  const extraPage=/^\/(?:backgammon-icon\/|backgammon-online\/board-preview\/)(?:index\.html)?$/;
  const chessPage=/^\/chess\/(?:index\.html)?$/;
  if(url.origin!==location.origin||!(path==='/'||mainPage.test(path)||roomPage.test(path)||chessPage.test(path)||extraPage.test(path)))return null;
  const target=new URL(path.slice(1)||'index.html',accountBase);target.search=url.search;target.hash=url.hash;if(target.pathname===new URL('board-preview-menu.html',accountBase).pathname)return menuReturn(target);
  if(target.pathname===new URL('index.html',accountBase).pathname){
   const callback=/^(?:access_token|refresh_token|token|token_hash|code|error|state|session)$/i;
   const keys=[...target.searchParams.keys(),...new URLSearchParams(target.hash.slice(1)).keys()];
   if(target.searchParams.get('rain')!=='1'&&!keys.some(k=>callback.test(k)))return menuReturn(target);
   target.searchParams.set('menu','1');
  }
  return target.href;
 }catch{return null;}
}
const dailySignInFrame=window.parent!==window&&new URLSearchParams(location.search).get('dailyAuth')==='1';
if(dailySignInFrame)document.documentElement.classList.add('daily-auth-frame');
function rememberDestination(){
 if(dailySignInFrame)return;
 const destination=safeDestination(new URL(location.href).searchParams.get('return'));
 if(destination)localStorage.setItem(sessionKey+'-return',destination);
}
const referrerDestination=(()=>{try{const u=new URL(document.referrer);return u.origin===location.origin?safeDestination(u.pathname+u.search+u.hash):null;}catch{return null;}})();
rememberDestination();
function continueToDestination(){
 if(adminLogin||recoveryCallback||screen!=='signed'||!profile||!user?.email_confirmed_at)return;
 const destination=safeDestination(new URL(location.href).searchParams.get('return')??localStorage.getItem(sessionKey+'-return'));
 if(dailySignInFrame){
  window.parent.postMessage({type:'nardino-daily-auth-complete'},location.origin);return;
 }
 const next=destination||referrerDestination||menuReturn();
 localStorage.removeItem(sessionKey+'-return');location.replace(next);
}
async function startProvider(provider){
 if(!providerSettings?.[provider]||busy)return;
 busy=true;refreshProviderButtons();
 try{
  rememberDestination();
  const {verifier,params}=await authChallenge();
  rememberChallenge(true,verifier);
  const cb=new URL('./account.html?auth=provider',location.href);
  const url=new URL('/auth/v1/authorize',origin);
  url.search=new URLSearchParams({provider,redirect_to:cb.href,...params});
  location.assign(url.href);
 }catch{
  busy=false;refreshProviderButtons();
  const status=panel.querySelector('.account-provider-status');
  if(status)status.textContent=l('Could not start sign-in. Please try again.','ورود آغاز نشد. دوباره تلاش کن.');
 }
}
function providerChoices(box){
 const group=row('account-provider-list');
 for(const [provider,name] of Object.entries(providerNames)){
  const button=actionWithClass(l('Continue with '+name,'ادامه با '+name),()=>startProvider(provider),'account-provider');
  button.dataset.authProvider=provider;button.disabled=providerSettings?.[provider]!==true;group.append(button);
 }
 const status=element('p','','account-provider-status');status.setAttribute('role','status');
 box.append(group,status);
}
function signInForm(box){
 const email=emailField(true),password=passwordField(false),remember=field(l('Keep me signed in on this device','در این دستگاه وارد بمان'),'checkbox','remember');
 remember.input.required=false;
 const originalResume=resume;
 let rememberChanged=false;
 const updateRemember=()=>{
  if(adminLogin||rememberChanged)return;
  const pending=pendingSignupRemember();
  remember.input.checked=pending?.email===normalizeEmail(email.input.value)?pending.keep:originalResume;
 };
 updateRemember();
 email.input.addEventListener('input',updateRemember);
 email.input.addEventListener('change',updateRemember);
 remember.input.onchange=()=>{rememberChanged=true;resume=remember.input.checked;};
 const form=formWith(email,password,...(adminLogin?[]:[remember]));
 authSubmit(form,l('Sign in','ورود'),async()=>{
  draft.email=email.input.value.trim();
  updateRemember();
  const keepOnDevice=remember.input.checked;
  let next;
  try{
   next=await request('/auth/v1/token?grant_type=password',{method:'POST',data:{email:draft.email,password:password.input.value}});
  }catch(error){
   if(error.code!=='email_not_confirmed'||adminLogin)throw error;
   emailRegistrationSubmitted=false;
   screen='verify';noticeKind='error';message=localAuthError(error);
   return;
  }
  if(adminLogin){
   if(!await request('/rest/v1/rpc/nardino_admin_enter',{method:'POST',token:next.access_token,data:{}}))
    throw new Error(l('This verified account has no admin permission.','این حساب تأییدشده مجوز مدیریت ندارد.'));
   const admin=await request('/auth/v1/user',{token:next.access_token});
   const player=currentPlayerIdentity();if(player&&player!==admin.id)throw new Error(l('Sign in to Administration with the current player account.','با همان حساب بازیکن فعلی وارد مدیریت شوید.'));
   session=next;resume=false;save();sessionStorage.setItem('nardino-admin-unlock',admin.id);
   const target=new URL('./admin.html',location.href);
   try{const requested=new URL(new URLSearchParams(location.search).get('return')||'',location.href);if(requested.origin===target.origin&&requested.pathname===target.pathname){if(['#admin-analytics','#messages','#ratings','#editor','#administrators'].includes(requested.hash))target.hash=requested.hash;const lang=requested.searchParams.get('lang');if(supportedLanguages.includes(lang))target.searchParams.set('lang',lang);}}catch{}
   location.replace(target.href);return;
  }
  clearAdminUnlock();
  session=next;
  resume=keepOnDevice;
  if(!await claimNormalPlayerSession(session.access_token))throw new Error(l('Another device has the newer login. Sign in again.','دستگاه دیگری ورود جدیدتری دارد. دوباره وارد شوید.'));
  save();localStorage.setItem(rememberKey,String(resume));
  await loadProfile(true);
  if(pendingSignupRemember()?.email===normalizeEmail(draft.email)){try{localStorage.removeItem(signupRememberKey);}catch{}}
  emailPassword='';continueToDestination();
 });
 box.append(form);
}
function emailSignUpForm(box){
 const email=emailField(false),password=passwordField(true);
 password.input.value=emailPassword;
 password.input.addEventListener('input',()=>{emailPassword=password.input.value;});
 const remember=field(l('Remember me','مرا به خاطر بسپار'),'checkbox','signup-remember');
 remember.input.required=false;remember.input.checked=signupRemember;
 remember.input.onchange=()=>{signupRemember=remember.input.checked;};
 const form=formWith(email,password),guide=passwordGuide(password.input,l);
 if(duplicateEmail){
  const error=element('p',duplicateEmail==='pending'
   ?l('This email is already registered and still needs confirmation. Check for the latest email or open the confirmation page.','این ایمیل قبلاً ثبت شده و هنوز تأیید نشده است. آخرین ایمیل را بررسی کن یا به صفحهٔ تأیید برو.')
   :l('This email is already registered. Sign in with the password you chose.','این ایمیل قبلاً ثبت شده است. با رمزی که برای ناردینو ساختی وارد شو.'),'account-form-error');
  error.id='account-duplicate-email';error.setAttribute('role','alert');
  email.input.setAttribute('aria-invalid','true');
  email.input.setAttribute('aria-describedby',error.id);
  const next=duplicateEmail==='pending'
   ?actionWithClass(l('Go to email confirmation','رفتن به صفحهٔ تأیید ایمیل'),()=>setScreen('verify'))
   :actionWithClass(l('Go to sign in','رفتن به صفحهٔ ورود'),()=>setScreen('signin'));
  form.insertBefore(error,password.wrapper);
  form.insertBefore(next,password.wrapper);
  email.input.addEventListener('input',()=>{
   duplicateEmail='';error.remove();next.remove();
   email.input.removeAttribute('aria-invalid');email.input.removeAttribute('aria-describedby');
  },{once:true});
 }
 form.append(guide.group,remember.wrapper);
 authSubmit(form,l('Continue','ادامه'),async()=>{
  const problem=guide.update();if(problem)throw new Error(problem);
  draft.email=email.input.value.trim();emailPassword=password.input.value;signupRemember=remember.input.checked;
  screen='signup-details';noticeKind='';
 });
 box.append(form,actionWithClass(l('Back to sign in','بازگشت به ورود'),()=>setScreen('signin')));
}
function detailsForm(box,social){
 const first=field(l('First name','نام'),'text','first'),last=field(l('Last name','نام خانوادگی'),'text','last');
 first.input.autocomplete='given-name';last.input.autocomplete='family-name';
 for(const item of [first,last]){
  item.input.pattern="[A-Za-z]+(?:[ '\\-][A-Za-z]+)*";
  item.input.maxLength=60;
 }
 const username=field(l('Username','نام کاربری'),'text','username');
 const validateUsername=prepareUsername(username);
 const birth=field(l('Date of birth','تاریخ تولد'),'date','birth');
 birth.input.autocomplete='bday';birth.input.max=birthDateLimits().today;
 for(const item of [first,last,username,birth]){
  item.input.value=draft[item.input.name]??'';
  item.input.oninput=()=>{draft[item.input.name]=item.input.value;};
 }
 const form=formWith(first,last,username,birth);
 const ageHelp=element('small',l('Only paid sections are restricted to ages 18 and over.','محدودیت ۱۸ سال فقط برای بخش‌های مبلغ‌دار است.'),'account-hint account-birth-note');
 ageHelp.id='account-age-help';birth.input.setAttribute('aria-describedby',ageHelp.id);
 form.append(ageHelp,registrationPolicies(consent));
 form.noValidate=true;
 authSubmit(form,social?l('Finish registration','تکمیل ثبت‌نام'):l('Register and send verification email','ثبت‌نام و ارسال ایمیل تأیید'),async()=>{
  const birthError=checkBirthDate(birth.input.value);
  if(birthError){
   birth.input.focus();
   const errors={invalid:l('Enter a valid date of birth.','تاریخ تولد معتبر وارد کن.'),future:l('Date of birth cannot be in the future.','تاریخ تولد نمی‌تواند در آینده باشد.')};
   throw new Error(errors[birthError]);
  }
  validateUsername();
  if(!form.reportValidity())throw new Error(l('Check the highlighted fields.','فیلدهای مشخص‌شده را بررسی کن.'));
  if(!consent.accepted)throw new Error(l('Read and accept the Terms of Service and related policies.','شرایط استفاده و سیاست‌های مرتبط را بخوان و بپذیر.'));
  const given=first.input.value.trim(),family=last.input.value.trim();
  const ack=given+' '+family;
  const data={nardino_username:username.input.value,nardino_username_format:'readable-v1',first_name:given,last_name:family,birth_date:birth.input.value,signature:ack,
   nardino_language:registrationLanguage(),nardino_return:safeDestination(new URL(location.href).searchParams.get('return')??localStorage.getItem(sessionKey+'-return')),legal_version:version,legal_documents:documents.map(([id])=>id),legal_language:document.documentElement.lang==='fa'?'fa':'en'};
  if(social){
   await request('/rest/v1/rpc/nardino_finish_social_registration',{method:'POST',token:await access(),data:{p_details:data}});
   await loadProfile();if(!await claimNormalPlayerSession(session.access_token))throw Error(l('Another device has the newer login.','دستگاه دیگری ورود جدیدتری دارد.'));providerPending=false;save();consent.accepted=false;return;
  }
  if(emailVerificationEnabled===false)throw new Error(l('Email verification is not available on this site yet.','تأیید ایمیل هنوز برای این سایت فعال نیست.'));
  rememberDestination();
  const {verifier,params}=await authChallenge();
  const attempt=crypto.randomUUID();
  let result;
  try{
   result=await request(verificationRedirect('/auth/v1/signup'),{
    method:'POST',data:{email:draft.email,password:emailPassword,data:{...data,nardino_signup_attempt:attempt},...params}
   });
   duplicateEmail=signupEmailConflict(result,attempt);
   if(duplicateEmail!=='registered')rememberChallenge(false,verifier);
  }catch(error){
   if(!isDuplicateSignupEmail(error))throw error;
   duplicateEmail='registered';
  }
  if(duplicateEmail){
   emailRegistrationSubmitted=false;
   emailPassword='';screen='signup-email';return;
  }
  emailPassword='';consent.accepted=false;
  for(const name of Object.keys(draft))if(name!=='email')delete draft[name];
  if(result.access_token){
   await revokeVerificationSession(result.access_token);
   screen='signin';message=l('Email verification was unavailable. Please contact support before continuing.','تأیید ایمیل برای این ثبت‌نام در دسترس نبود. پیش از ادامه با پشتیبانی تماس بگیر.');
   noticeKind='error';
  }else{
   try{localStorage.setItem(signupRememberKey,JSON.stringify({email:normalizeEmail(draft.email),keep:signupRemember,until:Date.now()+7*86400000}));}catch{}
   signupRemember=false;
   emailRegistrationSubmitted=true;
   screen='verify';
  }
 });
 box.append(form);
 box.append(actionWithClass(social?l('Back to sign in','بازگشت به ورود'):l('Back to email and password','بازگشت به ایمیل و رمز عبور'),()=>{
  if(social){session=null;providerPending=false;user=null;consent.accepted=false;}
  setScreen(social?'signin':'signup-email');
 }));
}
function verificationRedirect(path,recovery=false){
 const destination=new URL(recovery?'./account.html?recover=1':'./account.html',location.href);
 if(recovery&&destination.origin==='https://nardinobg.github.io'&&destination.pathname==='/NARDINO-BG/account.html')
  destination.searchParams.set('lang',registrationLanguage());
 return path+'?redirect_to='+encodeURIComponent(destination.href);
}
function recoveryLinkField(){
 const link=field(l('Password reset link','لینک بازنشانی رمز'),'text','recovery-link');
 link.input.dir='ltr';link.input.inputMode='url';link.input.autocomplete='off';
 link.input.autocapitalize='none';link.input.spellcheck=false;link.input.maxLength=4096;
 return link;
}
async function beginPasswordReset(result,expected){
 const address=result?.user?.email;
 if(!result?.access_token||!address||(expected&&address.toLowerCase()!==expected.toLowerCase())){
  if(result?.access_token)await revokeVerificationSession(result.access_token);
  throw new Error(l('This link could not reset the requested account. Use a new link.','این لینک برای بازنشانی حساب درخواستی قابل استفاده نیست. لینک تازه بگیر.'));
 }
 localStorage.removeItem(recoveryKey);
 recoverySession={token:result.access_token,email:address};
 screen='reset-password';noticeKind='';
}
const recoveryWaitByAddress=new Map();
const recoveryWaitStorageKey=sessionKey+'-reset-resend';
try{
 const saved=JSON.parse(sessionStorage.getItem(recoveryWaitStorageKey)||'[]');
 for(const [address,until] of saved)if(typeof address==='string'&&Number.isFinite(until)&&until>Date.now())recoveryWaitByAddress.set(address,until);
}catch{}
function waitForRecoveryResend(address,header=null){
 const now=Date.now(), seconds=Number(header), asDate=Date.parse(header||'');
 const until=header&&Number.isFinite(seconds)&&seconds>0?now+seconds*1000:asDate>now?asDate:now+60000;
 recoveryWaitByAddress.set(address,until);
 const live=[...recoveryWaitByAddress].filter(([,deadline])=>deadline>now).slice(-12);
 try{sessionStorage.setItem(recoveryWaitStorageKey,JSON.stringify(live));}catch{}
}
function passwordRecoveryForm(box){
 step(box,null,l('Enter the email you registered with to request a password reset link.','ایمیلی را که با آن ثبت‌نام کردی وارد کن تا لینک بازنشانی رمز را بگیری.'));
 const email=emailField(false),send=formWith(email);
 const status=element('p','','account-hint');status.setAttribute('role','status');send.append(status);
 const paste=element('details','','account-resend');
 paste.append(element('summary',l('Paste a password reset link','وارد کردن لینک بازنشانی')));
 paste.append(element('p',l('Copy the address of the reset button from the newest email and paste it below.','آدرس دکمهٔ بازنشانی را از آخرین ایمیل کپی کن و اینجا بچسبان.')));
 const initialLabel=l('Send reset link','ارسال لینک بازنشانی');
 const resendLabel=l('Resend reset link','ارسال دوبارهٔ لینک');
 const addressKey=()=>email.input.value.trim().toLowerCase();
 const sendButton=authSubmit(send,initialLabel,async()=>{
  const entered=email.input.value.trim(),address=entered.toLowerCase();
  draft.email=entered;
  const {verifier,params}=await authChallenge();
  try{
   await request(verificationRedirect('/auth/v1/recover',true),{method:'POST',data:{email:entered,...params}});
  }catch(error){
   if(error.status!==429&&!['over_email_send_rate_limit','over_request_rate_limit'].includes(error.code))throw error;
   waitForRecoveryResend(address,error.retryAfter);
   status.textContent=l('Please wait before requesting another reset link.','برای ارسال دوبارهٔ لینک، تا پایان شمارش صبر کن.');
   updateCooldown();return false;
  }
  waitForRecoveryResend(address);updateCooldown();
  localStorage.setItem(recoveryKey,JSON.stringify({verifier,email:entered}));
  status.textContent=l('Request received. If this address has an account, check Inbox and Spam or Junk.','درخواست ثبت شد. اگر برای این آدرس حسابی وجود دارد، صندوق ورودی و پوشهٔ Spam یا Junk را بررسی کن.');
  paste.open=true;
  return false;
 });
 function updateCooldown(){
  const until=recoveryWaitByAddress.get(addressKey())||0;
  const seconds=Math.max(0,Math.ceil((until-Date.now())/1000));
  send.dataset.resendCooling=String(seconds>0);
  const time=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
  const label=seconds?l('Resend in '+time,'ارسال دوباره تا '+time):until?resendLabel:initialLabel;
  if(sendButton.textContent!==label)sendButton.textContent=label;
  sendButton.disabled=busy||seconds>0;
 }
 email.input.addEventListener('input',updateCooldown);
 const cooldownTimer=setInterval(()=>{
  if(!send.isConnected){clearInterval(cooldownTimer);return;}
  updateCooldown();
 },250);
 updateCooldown();
 const link=recoveryLinkField(), verify=formWith(link);
 authSubmit(verify,l('Continue to new password','ادامه و انتخاب رمز جدید'),async()=>{
  const token=recoveryTokenFromLink(link.input.value,origin);
  if(!token)throw new Error(l('Copy the full reset link from the NARDINO email.','آدرس کامل لینک بازنشانی را از ایمیل ناردینو کپی کن.'));
  let result;
  try{result=await request('/auth/v1/verify',{method:'POST',data:{type:'recovery',token_hash:token}});}
  catch(error){
   if(error.code==='otp_expired')throw new Error(l('This reset link is expired or already used. Request a new link above.','این لینک بازنشانی منقضی شده یا قبلاً استفاده شده. از فرم بالا لینک تازه بگیر.'));
   throw error;
  }
  await beginPasswordReset(result,email.input.value.trim());
 });
 paste.append(verify);
 box.append(send,paste,actionWithClass(l('Back to sign in','بازگشت به ورود'),()=>setScreen('signin')));
}
function newPasswordForm(box){
 const password=passwordField(true),confirm=passwordField(true,true),form=formWith(password,confirm);
 const guide=passwordGuide(password.input,l);
 form.insertBefore(guide.group,confirm.wrapper);
 authSubmit(form,l('Save new password','ذخیرهٔ رمز جدید'),async()=>{
  const problem=guide.update();if(problem)throw new Error(problem);
  if(password.input.value!==confirm.input.value){
   confirm.input.focus();
   throw new Error(l('Enter the same new password twice.','رمز عبور جدید و تکرار آن باید یکسان باشند.'));
  }
  if(!recoverySession&&recoveryHash){
   let result;
   try{result=await request('/auth/v1/verify',{method:'POST',data:{type:'recovery',token_hash:recoveryHash}});}
   catch(error){if(error.code==='otp_expired')recoveryHash=null;throw error;}
   recoveryHash=null;await beginPasswordReset(result);
  }
  if(!recoverySession)throw new Error(l('Request a new reset link.','لینک تازه بگیرید.'));
  const {token,email}=recoverySession;
  try{await request('/auth/v1/user',{method:'PUT',token,data:{password:password.input.value}});}
  catch(error){
   if(!['session_not_found','bad_jwt','refresh_token_not_found'].includes(error.code))throw error;
   recoverySession=null;screen='recovery';noticeKind='error';
   message=l('The reset session expired. Request a new link.','مهلت بازنشانی تمام شد. لینک تازه بگیر.');
   return;
  }
  await revokeVerificationSession(token);
  recoverySession=null;draft.email=email;session=null;save();
  screen='signin';noticeKind='success';
  message=l('Password changed. Sign in with your new password.','رمز عبور تغییر کرد. با رمز جدید وارد شو.');
 });
 box.append(form,actionWithClass(l('Cancel reset','لغو بازنشانی'),()=>{
  if(recoverySession)void revokeVerificationSession(recoverySession.token);
  recoveryHash=null;recoverySession=null;setScreen('signin');
 }));
}
async function finishEmailVerification(token,verifiedUser){
 if(!verifiedUser?.email_confirmed_at)throw new Error(l('Could not confirm this email. Try the newest verification link.','ایمیل تأیید نشد. از جدیدترین لینک استفاده کن.'));
 if(verifiedUser.user_metadata?.nardino_language)applyAccountLanguage(verifiedUser.user_metadata.nardino_language);
 if(token){
  // Welcome email is best-effort; activation is never blocked by email delivery.
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),4500);
  try{await request('/functions/v1/nardino-welcome',{method:'POST',data:{},token,signal:controller.signal});}catch{}finally{clearTimeout(timer);}
  await revokeVerificationSession(token);
 }
 localStorage.removeItem(verificationKey);
 const destination=safeDestination(verifiedUser.user_metadata?.nardino_return);
 if(destination)localStorage.setItem(sessionKey+'-return',destination);
 draft.email=verifiedUser.email??draft.email;
 screen='welcome';noticeKind='success';
 message='';
}
function confirmationForm(box){
 const notes=row('account-verification-notes');
 notes.append(
  element('p',l('Check your Inbox and Spam or Junk folders. In Yahoo Mail, choose Not Spam to move the message to your Inbox.','پوشه‌های Inbox و Spam یا Junk را بررسی کن. در Yahoo Mail روی Not Spam بزن تا پیام به Inbox منتقل شود.')),
  element('p',l('If the link does not open, copy the address of the confirmation button from the email and paste it here.','اگر لینک باز نمی‌شود، آدرس دکمهٔ تأیید داخل ایمیل را کپی کن و همین‌جا بچسبان.'))
 );
 box.append(notes);
 const link=field(l('Confirmation link','لینک تأیید'),'text','confirmation-link');
 link.input.dir='ltr';link.input.inputMode='url';link.input.autocomplete='off';
 link.input.autocapitalize='none';link.input.spellcheck=false;link.input.maxLength=4096;
 const form=formWith(link);
 authSubmit(form,l('Confirm email','تأیید ایمیل'),async()=>{
  let token=signupTokenFromLink(link.input.value,origin);
  if(!token){try{const candidate=new URL(link.input.value.trim());const hash=new URLSearchParams(candidate.hash.slice(1));const value=hash.get('token_hash');if(candidate.origin===location.origin&&candidate.pathname===new URL('account.html',accountBase).pathname&&hash.getAll('token_hash').length===1&&/^[A-Za-z0-9_-]{20,512}$/.test(value??''))token=value;}catch{}}
  if(!token)throw new Error(l('Copy the full confirmation link from the NARDINO email.','آدرس کامل لینک تأیید را از ایمیل ناردینو کپی کن.'));
  const verified=await request('/auth/v1/verify',{method:'POST',data:{type:'email',token_hash:token}});
  await finishEmailVerification(verified.access_token,verified.user);
 });
 const resend=element('details','','account-resend');
 resend.append(element('summary',l('Send a new confirmation email','ارسال دوبارهٔ ایمیل تأیید')));
 const address=emailField(false);
 const resendForm=formWith(address);
 const status=element('p','','account-hint');status.setAttribute('role','status');
 resendForm.append(status);
 authSubmit(resendForm,l('Send confirmation email','ارسال ایمیل تأیید'),async()=>{
  status.textContent='';
  await request(verificationRedirect('/auth/v1/resend'),{method:'POST',data:{type:'signup',email:address.input.value.trim()}});
  status.textContent=l('If this account still needs verification, check Inbox and Spam or Junk for the latest email.','اگر حساب هنوز به تأیید نیاز دارد، ایمیل تازه را در Inbox و Spam یا Junk بررسی کن.');
  return false;
 });
 resend.append(resendForm);
 box.append(form,resend,actionWithClass(l('Go to sign in','رفتن به صفحهٔ ورود'),()=>setScreen('signin')));
}
function renderAuth(box){
 if(screen==='confirm-link'){box.append(element('p',successConfirmationText()[5],'account-intro'));const f=formWith();authSubmit(f,confirmationText()[3],async()=>{const result=await request('/auth/v1/verify',{method:'POST',data:{type:'email',token_hash:signupHash}});signupHash=null;await finishEmailVerification(result.access_token,result.user);});box.append(f);return;}
 if(screen==='welcome'){
  const text=successConfirmationText();const check=element('div','✓','account-confirmed-icon');check.setAttribute('aria-hidden','true');
  const home=element('a',text[3],'account-confirmed-home');home.href=menuReturn();
  box.append(check,element('p',text[1],'account-confirmed-copy'),actionWithClass(text[2],()=>setScreen('signin'),'primary'),home);return;
 }
 if(screen==='recovery-link'){newPasswordForm(box);return;}
 if(screen==='recovery'){passwordRecoveryForm(box);return;}
 if(screen==='reset-password'){newPasswordForm(box);return;}
 if(screen==='verify'){
  const [required,instructions]=pendingConfirmationText();
  const alert=row('account-verification-required',element('strong',required,'account-verification-required-title'),element('p',instructions));
  alert.setAttribute('role','status');
  box.append(alert);
  if(emailRegistrationSubmitted){
   step(box,successConfirmationText()[4],null);
   const address=element('p',draft.email,'account-verify-address');address.dir='ltr';box.append(address);
  }
  confirmationForm(box);
  return;
 }
 if(screen==='signup-method'){
  box.append(
   actionWithClass(l('Register with email','ثبت‌نام با ایمیل'),()=>setScreen('signup-email'),'primary'),
   row('account-actions',actionWithClass(l('I already have an account','حساب دارم'),()=>setScreen('signin'))));
  return;
 }
 if(screen==='signup-email'){
  step(box,l('Step 1 of 3','مرحلهٔ ۱ از ۳'),l('Choose the email and password you will use to sign in.','ایمیل و رمز عبوری را وارد کن که برای ورود استفاده می‌کنی.'));
  emailSignUpForm(box);return;
 }
 if(screen==='signup-details'||screen==='social-details'){
  const social=screen==='social-details';
  step(box,social?null:l('Step 2 of 3','مرحلهٔ ۲ از ۳'),
   l('Enter your player information, then read and accept the policies.','اطلاعات بازیکن را وارد کن، سپس قوانین را بخوان و بپذیر.'));
  detailsForm(box,social);return;
 }
 signInForm(box);
 if(!adminLogin){
  const recover=element('a',l('Forgot password?','رمز عبور را فراموش کردی؟'),'account-confirm-help');
  recover.href='./account.html?recover=1';
  recover.onclick=event=>{
   if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
   event.preventDefault();setScreen('recovery');
  };
  box.append(recover,actionWithClass(l('Create an account','ساخت حساب'),()=>setScreen('signup-email')));
 }
}
function accountDeletion(box){
 const section=element('details','','account-delete');
 section.append(element('summary',l('Delete account','حذف حساب')));
 const body=row('account-delete-body');
 body.append(
  element('p',l('Deleting your account permanently removes your sign-in and active profile from NARDINO. You will be signed out on all devices.','با حذف حساب، دسترسی ورود و پروفایل فعال تو برای همیشه از ناردینو حذف می‌شود و از همهٔ دستگاه‌ها خارج می‌شوی.')),
  element('p',l('Your completed matches, results and former username stay in the game records so your opponents’ history and past results remain accurate.','بازی‌های انجام‌شده، نتایج و نام کاربری قبلی‌ات در سوابق بازی باقی می‌مانند تا تاریخچهٔ حریفان و نتایج گذشته درست بماند.'))
 );
 const agree=field(l('I understand that deletion is permanent and that my past game records and former username will remain.','می‌پذیرم که حذف حساب دائمی است و نام کاربری قبلی و سوابق بازی‌هایم در تاریخچه می‌مانند.'),'checkbox','accept-deletion');
 const form=formWith(agree);
 authSubmit(form,l('Permanently delete my account','حسابم را برای همیشه حذف کن'),async()=>{
  if(!agree.input.checked)return false;
  agree.input.disabled=true;
  try{
   const result=await request('/functions/v1/nardino-delete-account',{
    method:'POST',token:await access(),data:{accepted:true}
   });
   if(result?.code!=='account_deleted')throw new Error(l('Account deletion could not complete. Try again.','حذف حساب کامل نشد. دوباره تلاش کن.'));
   session=null;profile=null;user=null;providerPending=false;emailPassword='';duplicateEmail='';
   emailRegistrationSubmitted=false;consent.accepted=false;
   for(const name of Object.keys(draft))delete draft[name];
   for(const name of [verificationKey,recoveryKey,signupRememberKey,sessionKey+'-return'])localStorage.removeItem(name);
   for(const name of [providerKey,'nardino-admin-unlock'])sessionStorage.removeItem(name);
   save();
   screen='signin';noticeKind='success';
   message=l('Your NARDINO account was deleted. Past games remain in the game records.','حساب ناردینو حذف شد. سوابق بازی‌های قبلی در تاریخچه باقی ماند.');
  }finally{agree.input.disabled=false;}
 });
 const button=form.querySelector('button[type="submit"]');
 button.disabled=true;
 agree.input.onchange=()=>{button.disabled=busy||!agree.input.checked;};
 section.addEventListener('toggle',()=>{
  if(!section.open){agree.input.checked=false;button.disabled=true;}
 });
 body.append(form);
 section.append(body);
 box.append(section);
}
let emailFitObserver,overviewObserver;
function syncSignedOverview(){
 const signed=panel.querySelector('.account-signed-card');
 const expanded=signed?.querySelector('#nardino-edit-profile:not([hidden]),.account-delete[open]');
 document.documentElement.classList.toggle('nd-account-overview-fit',!!signed&&!expanded&&signed.getBoundingClientRect().bottom+6<=document.documentElement.clientHeight);
}
window.addEventListener('resize',syncSignedOverview,{passive:true});
function closeSignedProfile(){
 if(dailySignInFrame){
  window.parent.postMessage({type:'nardino-daily-auth-dismiss'},location.origin);
  return;
 }
 const destination=safeDestination(new URL(location.href).searchParams.get('return'));
 localStorage.removeItem(sessionKey+'-return');
 location.replace(destination||referrerDestination||menuReturn());
}
document.addEventListener('click',event=>{
 if(screen!=='signed'||!(event.target instanceof Element)||document.querySelector('dialog[open]'))return;
 if(event.target.closest('#account .account-box,.portal-top,.nardino-toolbar-button'))return;
 closeSignedProfile();
});
function render(){
 stopAccountAdminWatch?.();stopAccountAdminWatch=null;
 if(!accountReady)return;
 emailFitObserver?.disconnect();overviewObserver?.disconnect();
 const titles={
  signin:adminLogin?l('Admin sign-in','ورود مدیریت'):l('Sign in to NARDINO','ورود به ناردینو'),
  'signup-method':l('Create your NARDINO account','ساخت حساب ناردینو'),
  'signup-email':l('Register with email','ثبت‌نام با ایمیل'),
  'signup-details':l('Player information','اطلاعات بازیکن'),
  'social-details':l('Complete your registration','تکمیل ثبت‌نام'),
  recovery:l('Reset your password','بازنشانی رمز عبور'),
  'recovery-link':l('Choose a new password','انتخاب رمز عبور جدید'),
  'reset-password':l('Choose a new password','انتخاب رمز عبور جدید'),
  'confirm-link':confirmationText()[0],
  welcome:successConfirmationText()[0],
  verify:confirmationText()[0]
 };
 const title=element('h1',titles[screen]??l('NARDINO account','حساب ناردینو'));title.tabIndex=-1;
 const box=row('account-box',title);
 if(['signin','signup-method','signup-email','verify','confirm-link','welcome','recovery','recovery-link','reset-password'].includes(screen))box.classList.add('account-box--compact');
 if(['verify','confirm-link','welcome'].includes(screen))box.classList.add('account-box--verification');
 if(message){
  const notice=element('p',message,'account-message'+(noticeKind?' is-'+noticeKind:''));notice.setAttribute('role','status');box.append(notice);
 }
 if(screen==='signed'){
  box.classList.add('account-signed-card');
  const close=element('button','×','account-signed-close');
  close.type='button';close.setAttribute('aria-label',l('Close profile','بستن پروفایل'));
  close.addEventListener('click',closeSignedProfile);
  box.append(close);
  const header=row('account-profile-header');
  const idRow=element('p',l('Player ID','شناسهٔ بازیکن')+': ');idRow.append(element('strong',profile.public_player_id||''));
  const nameRow=element('p',profile.username,'account-profile-name');nameRow.dir='ltr';const flag=profileFlag(profile.country_code);if(flag)nameRow.append(' ',flag);
  const emailRow=element('p',user.email,'account-profile-email');emailRow.dir='ltr';emailRow.title=user.email;
  const info=row('account-profile-info',nameRow,idRow,emailRow);
  const photoArea=row('account-avatar-area');
  const picture=element('button','','account-avatar-circle');picture.type='button';
  const photoLabel=profile.avatar_url?l('Edit Profile Photo','ویرایش عکس پروفایل'):l('Add Profile Photo','افزودن عکس پروفایل');picture.setAttribute('aria-label',photoLabel);
  if(profile.avatar_url){const img=element('img');img.src=profile.avatar_url;img.alt='';img.referrerPolicy='no-referrer';picture.append(img);}else{picture.textContent='＋';}
  const picker=element('input');picker.type='file';picker.accept='image/*';picker.hidden=true;
  const status=element('p','','account-message');status.setAttribute('role','status');
  async function updateProfile(changes){
   const data=await request('/rest/v1/nardino_card_player_profiles?user_id=eq.'+encodeURIComponent(user.id),{method:'PATCH',token:await access(),data:changes,prefer:'return=representation'});
   const confirmed=confirmedProfileUpdate(data,changes);
   if(!confirmed)throw new Error(profileText('notSaved'));
   profile=confirmed;message=profileText('saved');noticeKind='success';render();
  }
  async function editImage(file){
   if(busy||!file)return;busy=true;status.textContent='';
   try{const image=await cropPhoto(file,l);if(!image)return;
    const token=await access(),path='/storage/v1/object/nardino-profile-avatars/'+user.id+'/'+crypto.randomUUID()+'.jpg';
    const payload=new FormData();payload.append('file',image,'avatar.jpg');
    const response=await fetch(origin+path,{method:'POST',headers:{apikey:key,Authorization:'Bearer '+token},body:payload});
    if(!response.ok)throw new Error(l('Photo upload failed.','بارگذاری عکس انجام نشد.'));
    await updateProfile({avatar_url:origin+path.replace('/object/','/object/public/')});
   }catch(error){status.textContent=error.message;}finally{busy=false;if(panel.contains(status))picker.value='';else render();}
  }
  picker.onchange=()=>editImage(picker.files[0]);
  const choose=()=>picker.click();
  const editCurrent=async()=>{if(!profile.avatar_url){choose();return;}if(busy)return;try{const response=await fetch(profile.avatar_url,{referrerPolicy:'no-referrer'});if(!response.ok)throw new Error();await editImage(await response.blob());}catch{choose();}};
  picture.onclick=editCurrent;
  photoArea.append(picture,picker);
  header.append(info,photoArea);box.append(header,status);
  const username=field(l('Username','نام کاربری'),'text','username');username.input.value=profile.username;
  const validateUsername=prepareUsername(username,{unchanged:profile.username,allowReserved:adminNameAllowed});
  const country=profileCountry(profile.country_code||suggestedProfileCountry());country.input.required=true;
  const form=formWith(username,country);form.id='nardino-edit-profile';form.append(element('p',l('This flag is shown next to your name in online rooms.','این پرچم کنار نامت در اتاق‌های آنلاین دیده می‌شود.'),'account-message'));
  form.hidden=new URL(location.href).searchParams.get('country')!=='1';
  let removePhoto;
  if(profile.avatar_url){
   removePhoto=field(l('Remove profile photo','حذف عکس پروفایل'),'checkbox','remove-profile-photo');
   removePhoto.input.required=false;form.append(removePhoto.wrapper);
  }
  const editButton=actionWithClass(l('Edit Profile','ویرایش پروفایل'),()=>{setExpanded(form.hidden);if(!form.hidden)username.input.focus();});
  editButton.classList.add('account-open-profile');editButton.setAttribute('aria-controls',form.id);editButton.setAttribute('aria-expanded',String(!form.hidden));
  function setExpanded(open){form.hidden=!open;editButton.setAttribute('aria-expanded',String(open));syncSignedOverview();}
  submit(form,l('Save Changes','ذخیره تغییرات'),async()=>{
   validateUsername();const name=username.input.value,countryCode=country.input.value;
   const changes={};
   if(name!==profile.username)changes.username=name;
   if(countryCode!==profile.country_code)changes.country_code=countryCode;
   if(removePhoto?.input.checked)changes.avatar_url=null;
   if(!Object.keys(changes).length){setExpanded(false);editButton.focus();return false;}
   try{await updateProfile(changes);}
   catch(e){if(e.code==='23505')throw new Error(profileText('taken')+' '+profileText('notSaved'));if(e.code==='23514')throw new Error(profileText('notSaved')+' '+profileText('help'));throw e;}
  },e=>{status.textContent=e.includes(profileText('notSaved'))?e:profileText('notSaved')+' '+e;});
  form.append(actionWithClass(l('Cancel','لغو'),()=>{
   username.input.value=profile.username;validateUsername.reset();
   country.input.value=profile.country_code||suggestedProfileCountry();country.input.dispatchEvent(new Event('change'));
   if(removePhoto)removePhoto.input.checked=false;
   setExpanded(false);editButton.focus();
  }));
  box.append(editButton,form);
  const keep=field(l('Keep me signed in on this device','در این دستگاه وارد بمان'),'checkbox','keep-device-session');
  keep.input.required=false;keep.input.checked=resume;
  keep.input.onchange=()=>{
   const current=storedSession(),next=keep.input.checked,target=next?localStorage:sessionStorage;
   if(!current||!(current.session.access_token===session?.access_token||current.session.user?.id===user?.id&&user?.id)){
    keep.input.checked=resume;status.textContent=l('Your sign-in changed. Reopen Account and try again.','حساب ورود تغییر کرده. صفحهٔ حساب را دوباره باز کن.');return;
   }
   try{
    if(current.storage!==target){
     target.setItem(sessionKey,current.raw);
     current.storage.removeItem(sessionKey);
    }
    resume=next;session=current.session;
    try{localStorage.setItem(rememberKey,String(next));}catch{}
    status.textContent=next?l('You’ll stay signed in in this browser after closing NARDINO.','بعد از بستن ناردینو، در همین مرورگر وارد می‌مانی.'):l('Sign-in will not be saved when this tab closes.','با بستن این تب، ورود ذخیره نمی‌ماند.');
   }catch{
    keep.input.checked=resume;status.textContent=l('This browser did not save the setting.','این مرورگر تنظیم را ذخیره نکرد.'); 
   }
  };
  box.append(keep.wrapper);
  const destination=safeDestination(new URL(location.href).searchParams.get('return')??localStorage.getItem(sessionKey+'-return'));
  if(destination){
   const link=element('a',l('Continue','ادامه'));
   link.href=destination;link.onclick=()=>localStorage.removeItem(sessionKey+'-return');box.append(link);
  }
  box.append(action(l('Sign out','خروج'),async()=>{
   clearAdminUnlock();
   const token=session?.access_token;
   try{if(token)await request('/auth/v1/logout?scope=local',{method:'POST',token});}catch{}
   if(token)clearMatchingPlayerStorage(token,[localStorage,sessionStorage]);
   session=null;profile=null;user=null;adminNameAllowed=false;message='';screen='signin';render();
  }));
 }else if(screen==='profile'){
  const username=field(l('Username','نام کاربری'),'text','username');
  username.input.value=user?.user_metadata?.nardino_username??'';
  const validateUsername=prepareUsername(username,{unchanged:isStoredUsername(username.input.value)&&user?.user_metadata?.nardino_username_format!=='readable-v1'?username.input.value:null,allowReserved:adminNameAllowed});
  const country=profileCountry(suggestedProfileCountry());country.input.required=true;
  const form=formWith(username,country);
  submit(form,l('Create player ID','ساخت شناسهٔ بازیکن'),async()=>{
   validateUsername();
   const data=await request('/rest/v1/nardino_card_player_profiles',{method:'POST',token:await access(),
    data:{username:username.input.value.trim(),country_code:country.input.value},prefer:'return=representation'});
   profile=data[0];if(profile)await claimRegistrationReferral(await access());screen='signed';continueToDestination();
  });
  box.append(form);
 }else renderAuth(box);
 if(screen==='signed'||screen==='profile')accountDeletion(box);
 panel.replaceChildren(box);
 if(screen==='signed'&&!adminLogin&&user?.id){
  const memberId=user.id;
  // Visibility only. Actual admin page requires its own fresh isolated admin session.
  void (async()=>{try{
   const token=await access();
   const member=await request('/rest/v1/rpc/nardino_can_show_admin_link',{method:'POST',token,data:{}});
   if(member!==true||screen!=='signed'||user?.id!==memberId||!box.isConnected||!panel.contains(box))return;
   const adminLink=element('a',l('Admin Panel','پنل مدیریت'),'account-admin-panel-link');
   adminLink.href='./account.html?admin=1&return='+encodeURIComponent(new URL('./admin.html',location.href).pathname);adminLink.onclick=()=>clearAdminUnlock();box.append(adminLink);syncSignedOverview();
   stopAccountAdminWatch=watchAdminAccess({userId:memberId,initial:true,readToken:async()=>screen==='signed'&&user?.id===memberId?await access():null,
    check:async token=>await request('/rest/v1/rpc/nardino_can_show_admin_link',{method:'POST',token,data:{}})===true,
    onChange:allowed=>{if(!allowed){clearAdminUnlock();adminLink.remove();syncSignedOverview();}},
    onUnavailable:()=>{adminLink.hidden=true;},onVerified:()=>{adminLink.hidden=false;}
   });
  }catch{}})();
 }
 syncSignedOverview();
 if(screen==='signed'&&typeof ResizeObserver!=='undefined'){overviewObserver=new ResizeObserver(syncSignedOverview);overviewObserver.observe(box);}
 const profileEmail=box.querySelector('.account-profile-email');
 if(profileEmail){
  const fit=()=>{
   profileEmail.style.fontSize='14px';
   const width=profileEmail.clientWidth;
   if(!width)return;
   let size=14;
   while(profileEmail.scrollWidth>width&&size>8){size-=0.25;profileEmail.style.fontSize=size+'px';}
  };
  fit();
  if(typeof ResizeObserver!=='undefined'){emailFitObserver=new ResizeObserver(fit);emailFitObserver.observe(profileEmail.parentElement);}
 }
 refreshProviderButtons();
}
document.addEventListener('languagechange',render);
async function restore(){
 if(signupHash&&!adminLogin){screen='confirm-link';return;}
 if(recoveryCallback&&!adminLogin){
  screen='recovery';
  if(callbackError)throw new Error(l('This reset link could not be used. Request a new link.','این لینک بازنشانی قابل استفاده نیست. لینک تازه بگیر.'));
  if(recoveryHash){screen='recovery-link';return;}
  if(code){
   const pending=JSON.parse(localStorage.getItem(recoveryKey)??'null');
   if(!pending?.verifier)throw new Error(l('Return to the browser where you started password recovery or request a new link.','در مرورگری که درخواست دادی ادامه بده یا لینک تازه بگیر.'));
   const result=await request('/auth/v1/token?grant_type=pkce',{method:'POST',data:{auth_code:code,code_verifier:pending.verifier}});
   await beginPasswordReset(result,pending.email);
  }
  return;
 }
 if(callbackError){
  (providerCallback?sessionStorage:localStorage).removeItem(providerCallback?providerKey:verificationKey);
  if(!providerCallback&&!adminLogin)screen='verify';
  throw new Error(providerCallback
   ?l('Google or Apple sign-in did not finish. Try again or use email.','ورود با Google یا Apple تکمیل نشد. دوباره تلاش کن یا از ایمیل استفاده کن.')
   :l('This verification link could not be used. If you already confirmed your email, sign in below.','این لینک تأیید قابل استفاده نبود. اگر ایمیلت را تأیید کرده‌ای، از پایین وارد شو.'));
 }
 if(emailCallbackToken&&!adminLogin){
  const verifiedUser=await request('/auth/v1/user',{token:emailCallbackToken});
  await finishEmailVerification(emailCallbackToken,verifiedUser);
  return;
 }
 if(code){
  const storage=providerCallback?sessionStorage:localStorage;
  const pendingKey=providerCallback?providerKey:verificationKey;
  const pending=JSON.parse(storage.getItem(pendingKey)??'null');
  if(!pending?.verifier){
   message=providerCallback?l('Start Google or Apple sign-in again in this tab.','ورود با Google یا Apple را در همین صفحه دوباره شروع کن.'):
    l('If you confirmed your email, sign in below with your email and password.','اگر ایمیلت را تأیید کرده‌ای، با ایمیل و رمز عبور وارد شو.');
   return;
  }
  const verified=await request('/auth/v1/token?grant_type=pkce',{method:'POST',data:{auth_code:code,code_verifier:pending.verifier}});
  storage.removeItem(pendingKey);
  if(!providerCallback){
   await finishEmailVerification(verified.access_token,verified.user);
   return;
  }
  clearAdminUnlock();providerPending=true;session=verified;resume=pending.resume;
  user=await request('/auth/v1/user',{token:await access()});
  if(!user.email_confirmed_at||user.is_anonymous)throw new Error(l('Your provider email must be verified.','ایمیل حسابت باید تأیید شده باشد.'));
  const needed=await request('/rest/v1/rpc/nardino_social_registration_required',{method:'POST',token:await access(),data:{}});
  if(needed===true){
   draft.first=user.user_metadata?.given_name??'';
   draft.last=user.user_metadata?.family_name??'';
   if(!draft.first&&!draft.last){
    const names=(user.user_metadata?.full_name??user.user_metadata?.name??'').trim().split(/\s+/u);
    if(names.length>=2){draft.first=names.shift();draft.last=names.join(' ');}
   }
   screen='social-details';return;
  }
  if(needed!==false)throw new Error(l('Could not check registration. Please try again.','بررسی ثبت‌نام انجام نشد. دوباره تلاش کن.'));
  await loadProfile();
  if(!profile){
   await request('/rest/v1/rpc/nardino_finish_social_registration',{method:'POST',token:await access(),data:{p_details:null}});
   await loadProfile();
  }
  if(!await claimNormalPlayerSession(session.access_token))throw Error(l('Another device has the newer login.','دستگاه دیگری ورود جدیدتری دارد.'));
  providerPending=false;save();return;
 }
 if(session&&!adminLogin){if(await checkNormalPlayerSession(await access()))await loadProfile();else{session=null;screen='signin';message=l('Signed out because another device logged in.','به دلیل ورود از دستگاه دیگری، از حساب خارج شدید.');noticeKind='error';}}
 else if(!adminLogin&&callback.searchParams.get('verify')==='1')screen='verify';
 if(!adminLogin&&!session&&(callback.searchParams.get('sessionReplaced')==='1'||sessionStorage.getItem(sessionKey+'-replaced')==='1')){sessionStorage.removeItem(sessionKey+'-replaced');message=l('Signed out because another device logged in.','به دلیل ورود از دستگاه دیگری، از حساب خارج شدید.');noticeKind='error';}
}
restore().catch(error=>{
 message=localAuthError(error);noticeKind='error';
 if(['session_not_found','refresh_token_not_found','bad_jwt','user_not_found'].includes(error.code)){
  const latest=storedSession(authScope);
  if(!latest||latest.raw===initialSession?.raw){session=null;save();}
 }
}).finally(()=>{
 accountReady=true;
 render();
 panel.removeAttribute('aria-busy');
 document.body.removeAttribute('data-account-loading');
 if(dailySignInFrame)continueToDestination();
});
if(!adminLogin)void settings();
