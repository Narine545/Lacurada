const clamp=(n:number)=>Math.max(0,Math.min(1,n));
export const smoothStep=(n:number)=>{const p=clamp(n);return p*p*(3-2*p);};
/** Metres, not pixels. Reduced motion retains the readable airborne state but
 * suppresses the continuous bob/roll. Nothing here consumes combat RNG. */
export function airbornePose(time:number,uid:number,reduced:boolean):{lift:number;pitch:number;roll:number} {
  const phase=time*1.65+uid*.79;
  return {lift:.165+(reduced?0:Math.sin(phase)*.019),pitch:reduced?0:Math.sin(phase*.77)*.013,roll:reduced?0:Math.cos(phase)*.017};
}
/** A readable wind-up, fast contact, then an eased physical return. */
export function strikePose(progress:number,flying=false,blocked=false):{travel:number;lift:number;tilt:number;impact:number} {
  const p=clamp(progress);
  let travel:number;
  if(p<.2)travel=-.065*smoothStep(p/.2);
  else if(p<.46)travel=-.065+(blocked ? .39 : .73)*smoothStep((p-.2)/.26);
  else travel=(blocked ? .325 : .665)*(1-smoothStep((p-.46)/.54));
  const impact=Math.max(0,1-Math.abs(p-.46)/.16);
  return {travel,lift:Math.sin(p*Math.PI)*(flying ? .34 : .095),tilt:Math.sin(p*Math.PI*2)*(flying ? .12 : .09),impact};
}
