export function joinAlarmPreviewSource(volume) {
  const rate = 16000, frames = 8160;
  const bytes = new Uint8Array(44 + frames * 2), view = new DataView(bytes.buffer);
  const word = (i, s) => { for (const c of s) bytes[i++] = c.charCodeAt(0); };
  word(0,'RIFF'); view.setUint32(4, bytes.length - 8, true); word(8,'WAVE'); word(12,'fmt ');
  view.setUint32(16,16,true); view.setUint16(20,1,true); view.setUint16(22,1,true);
  view.setUint32(24,rate,true); view.setUint32(28,rate*2,true); view.setUint16(32,2,true);
  view.setUint16(34,16,true); word(36,'data'); view.setUint32(40,frames*2,true);
  const notes = [523.25, 659.25, 783.99];
  for (let i = 0; i < frames; i++) {
   let sample = 0;
   for (const [j, hz] of notes.entries()) {
    const time = i/rate - j*.14;
    if (time >= 0 && time < .23) sample += Math.sin(2*Math.PI*hz*time)*Math.min(1,time/.01)*Math.exp(-21*Math.max(0,time-.01));
   }
   view.setInt16(44+i*2,Math.round(32767*Math.max(-1,Math.min(1,sample*volume/100*.77))),true);
  }
  let binary = ''; for (const byte of bytes) binary += String.fromCharCode(byte);
  return 'data:audio/wav;base64,'+btoa(binary);
}
export function createJoinMediaAlarm(getVolume) {
 if (typeof Audio !== 'function') return null;
 const player = new Audio();
 player.preload = 'auto';
 let previousVolume = -1, token = 0, ready = false;
 function load(volume) {
  if (previousVolume === volume) return;
  player.src = joinAlarmPreviewSource(volume);
  previousVolume = volume;
 }
 function begin(volume, fallback, preview = false) {
  if (document.hidden) return null;
  const id = ++token;
  let stopFallback;
  const onError = () => {
   if (id === token) {
    ready = false;
    if (!preview) stopFallback = fallback?.();
   }
   return false;
  };
  try {
   load(volume);
   player.currentTime = 0;
   const result = Promise.resolve(player.play()).then(() => {
    if (id === token) ready = true;
    return id === token;
   }, onError);
   return {result, stop: () => {
    if (id === token) { ++token; player.pause(); stopFallback?.(); }
   }};
  } catch { onError(); return {result:Promise.resolve(false),stop:()=>stopFallback?.()}; }
 }
 const volume = () => Math.min(100,Math.max(0,Math.round(Number(getVolume()) || 0)));
 let primedAttempt = false, stopPreview;
 return {
  prime: () => { if (!primedAttempt && !ready && volume()) { primedAttempt = true; begin(0, null, true); } },
  preview: () => {
   stopPreview?.();
   const clip=volume()?begin(volume(),null,true):null;
   stopPreview=clip?.stop;
   return clip?.result ?? Promise.resolve(false);
  },
  stopPreview: () => {stopPreview?.();stopPreview=null;},
  play: (fallback) => volume() ? (ready ? begin(volume(),fallback)?.stop : fallback?.()) : null
 };
}
