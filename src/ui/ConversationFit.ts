import {readTextStyle} from "./textStyle";

/** Measure the actual selected fonts and COMPLETE answers, not a guessed number
 * of lines. Nothing is clipped, scrolled, auto-answered or silently omitted.
 * Short/zoomed screens may fit the requested size/leading; the workbench names
 * the effective values. 22px is the floor for both voices. */
export function fitConversation(root:HTMLElement,budget:number):number {
  const layout=root.querySelector<HTMLElement>(".conversation-layout");if(!layout)return 0;
  const heading=root.querySelector<HTMLElement>(".visit-day-end");
  const height=()=>layout.getBoundingClientRect().height+(heading?heading.getBoundingClientRect().height+parseFloat(getComputedStyle(heading).marginBottom):0);
  const style=readTextStyle(),requested=style.size;
  const set=(size:number)=>root.style.setProperty("--conversation-size",`${size.toFixed(2)}px`);
  const leading=(value:number)=>root.style.setProperty("--conversation-leading",value.toFixed(3));
  let fitted=requested,fittedLeading=style.leading;set(requested);leading(style.leading);
  if(height()>budget+1){
    set(22);
    if(height()>budget+1){
      // Only an impossible combination (e.g. 48px + 1.6 leading on a 320px
      // phone) needs this second fitting step. Never go to microscopic type.
      let lo=1.05,hi=style.leading;leading(lo);
      for(let i=0;i<9;i++){const mid=(lo+hi)/2;leading(mid);if(height()<=budget+1)lo=mid;else hi=mid;}
      fittedLeading=lo;leading(lo);
    }
    let lo=22,hi=requested;
    for(let i=0;i<9;i++){const mid=(lo+hi)/2;set(mid);if(height()<=budget+1)lo=mid;else hi=mid;}
    fitted=lo;set(fitted);
  }
  const measured=height();root.dataset.fittedSize=fitted.toFixed(1);root.dataset.fittedLeading=fittedLeading.toFixed(2);root.dataset.textFits=String(measured<=budget+1);
  window.dispatchEvent(new Event("lacurada:text-fitted"));
  return measured;
}
