// Original game cue: the existing five descending tones with a connected,
// slowly decaying envelope. This is a short sound effect, not a melody from a song.
export const DEFEAT_NOTES=Object.freeze([361,329,289,251,196]);
export const DEFEAT_STEP=.36;
export const DEFEAT_NOTE_DURATION=.56;
export const DEFEAT_LAST_DURATION=.82;
export const DEFEAT_DURATION=DEFEAT_STEP*4+DEFEAT_LAST_DURATION;
export function renderDefeatSignal(rate){
 const data=new Float32Array(Math.ceil(DEFEAT_DURATION*rate));
 for(let j=0;j<DEFEAT_NOTES.length;j++){
  const hz=DEFEAT_NOTES[j],start=Math.round(j*DEFEAT_STEP*rate);
  const len=j===4?DEFEAT_LAST_DURATION:DEFEAT_NOTE_DURATION,attack=.052,hold=j===4?.25:.30,peak=.055;
  let phase=0;
  for(let i=0;i<Math.ceil(len*rate)&&start+i<data.length;i++){
   const t=i/rate;
   phase+=2*Math.PI*hz*Math.pow(.90,t/len)/rate;
   // Overlapping tails retain an audible sustain into the following note.
   const env=t<attack?.0001*Math.pow(peak/.0001,t/attack):t<hold?peak*Math.pow(.62,(t-attack)/(hold-attack)):
    peak*.62*Math.pow(.0001/(peak*.62),(t-hold)/(len-hold));
   data[start+i]+=2*Math.asin(Math.sin(phase))/Math.PI*env;
  }
 }
 return data;
}
