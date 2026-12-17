function authTokenFromLink(value,authOrigin,allowedTypes){
 if(value.length>4096)return null;
 let link;
 try{link=new URL(value.trim());}catch{return null;}
 if(link.origin!==authOrigin||link.pathname!=='/auth/v1/verify'||link.username||link.password)return null;
 const tokens=link.searchParams.getAll('token'),types=link.searchParams.getAll('type');
 if(types.length!==1||!allowedTypes.includes(types[0])||tokens.length!==1)return null;
 return /^[A-Za-z0-9_-]{20,512}$/.test(tokens[0])?tokens[0]:null;
}
export const signupTokenFromLink=(value,authOrigin)=>authTokenFromLink(value,authOrigin,['signup','email']);
export const recoveryTokenFromLink=(value,authOrigin)=>authTokenFromLink(value,authOrigin,['recovery']);
