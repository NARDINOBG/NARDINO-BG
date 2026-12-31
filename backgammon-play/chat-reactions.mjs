const assets=new Map([['😂','1f602'],['😭','1f62d'],['😠','1f621'],['😡','1f621'],['😬','1f62c'],
 ['👏','1f44f'],['😴','1f634'],['😲','1f632'],['🤑','1f911']]);
export const reactionMotion=matchMedia('(prefers-reduced-motion:no-preference)');
export function reactionSource(phrase){
 const asset=assets.get(phrase);
 return asset?new URL('./animated-emoji/'+asset+'.webp',import.meta.url).href:null;
}
export function reactionPickerArt(button,phrase){
 const src=reactionSource(phrase);
 if(!src||!reactionMotion.matches||button.querySelector('.nd-reaction-picker-art'))return;
 const art=new Image();art.className='nd-reaction-picker-art';art.alt=phrase;art.decoding='async';
 art.addEventListener('load',()=>button.replaceChildren(art),{once:true});art.src=src;
}
