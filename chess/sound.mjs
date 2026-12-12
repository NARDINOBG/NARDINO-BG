let context=null,enabled=true;
try{enabled=localStorage.getItem('nardino-chess-sound')!=='off';}catch{}
const Constructor=globalThis.AudioContext||globalThis.webkitAudioContext;
const change=()=>document.dispatchEvent(new Event('chesssoundchange'));
export const soundEnabled=()=>enabled;
export const soundActive=()=>Boolean(context?.state==='running');
export function prepareSound(){if(!enabled||!Constructor)return;try{context??=new Constructor();if(context.state!=='running')context.resume().then(change).catch(()=>{});else change();}catch{}}
export function toggleSound(){enabled=!enabled;try{localStorage.setItem('nardino-chess-sound',enabled?'on':'off');}catch{}if(enabled)prepareSound();change();}
document.addEventListener('pointerdown',e=>{if(!e.target.closest?.('#sound-toggle'))prepareSound();},{passive:true});
document.addEventListener('keydown',prepareSound);
export function playMoveSound(count=1){if(!enabled||!soundActive())return;const start=context.currentTime+.015;for(let i=0;i<Math.min(4,Math.max(1,count));i++)for(const [j,hz] of [660,880,1046.5].entries()){const t=start+i*.42+j*.085,osc=context.createOscillator(),gain=context.createGain();osc.type='sine';osc.frequency.setValueAtTime(hz,t);gain.gain.setValueAtTime(.001,t);gain.gain.exponentialRampToValueAtTime(.055,t+.009);gain.gain.exponentialRampToValueAtTime(.001,t+.16);osc.connect(gain).connect(context.destination);osc.start(t);osc.stop(t+.18);}}
