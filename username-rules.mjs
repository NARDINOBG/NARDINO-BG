export const publicPlayerIdPattern=/^[A-Z][0-9][A-Z2-9]{6}$/i;
const legacyUsername=/^[A-Za-z0-9_]{3,24}$/;
export function isReadableUsername(value){
 return typeof value==='string'&&value.length>=3&&value.length<=24&&
  /[A-Za-z]/.test(value)&&/[0-9.-]/.test(value)&&
  /^[A-Za-z0-9]+(?:[.-][A-Za-z0-9]+)*$/.test(value);
}
export const isStoredUsername=value=>typeof value==='string'&&(legacyUsername.test(value)||isReadableUsername(value));
export function playerLookupKey(value){
 if(typeof value!=='string')return null;
 const key=value.trim();
 if(publicPlayerIdPattern.test(key))return key.toUpperCase();
 return isStoredUsername(key)?key:null;
}
