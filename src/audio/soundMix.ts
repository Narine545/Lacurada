export interface SoundMix { music:number; effects:number }
const KEY="lacurada.sound-mix.v1";
export function normalizeSoundMix(value:unknown):SoundMix {
  const input=typeof value==="object" && value!==null?value as Partial<SoundMix>:{};
  const level=(n:unknown,fallback:number)=>typeof n==="number"&&Number.isFinite(n)?Math.max(0,Math.min(1,n)):fallback;
  return {music:level(input.music,.35),effects:level(input.effects,.5)};
}
export function readSoundMix():SoundMix {try{return normalizeSoundMix(JSON.parse(localStorage.getItem(KEY)??"null"));}catch{return normalizeSoundMix(null);}}
export function saveSoundMix(mix:SoundMix):void {try{localStorage.setItem(KEY,JSON.stringify(normalizeSoundMix(mix)));}catch{/* Sound remains adjustable without storage. */}}
