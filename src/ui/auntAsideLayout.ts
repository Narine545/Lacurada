export interface AsideRect {x:number;y:number;width:number;height:number}
export const overlapArea=(a:AsideRect,b:AsideRect,pad=0):number=>Math.max(0,Math.min(a.x+a.width,b.x+b.width+pad)-Math.max(a.x,b.x-pad))*Math.max(0,Math.min(a.y+a.height,b.y+b.height+pad)-Math.max(a.y,b.y-pad));
/** A voice borrows empty room, never the HUD's occupied rectangle. Cards and
 * the aunt are softer constraints; controls are hard exclusions. No panel or
 * pointer-driven following is involved. */
export function placeAuntAside(width:number,height:number,size:{width:number;height:number},hard:AsideRect[],soft:AsideRect[]=[],previous?:AsideRect):AsideRect|null {
  const margin=width<700?18:28,w=Math.min(size.width,width-margin*2),h=size.height;
  const right=width-margin-w,left=margin,centre=(width-w)/2;
  const preferred=width<700?Math.max(170,height*.23):Math.max(148,height*.17);
  const clear=(r:AsideRect)=>r.x>=margin-1 && r.x+r.width<=width-margin+1 && r.y>=72 && r.y+r.height<=height-32 && !hard.some(b=>overlapArea(r,b,12)>0);
  const cost=(r:AsideRect)=>soft.reduce((sum,b)=>sum+overlapArea(r,b,8)/(w*h),0)*8+Math.abs(r.y-preferred)/height+(width<700?Math.abs(r.x-centre):Math.abs(r.x-right))/width*.4;
  let best:AsideRect|null=null,score=Infinity;
  const ys=[preferred,...Array.from({length:Math.max(1,Math.floor((height-100-h)/18))},(_,i)=>100+i*18)];
  for(const y of ys)for(const x of[right,left,centre]){
    const r={x,y,width:w,height:h};if(!clear(r))continue;const value=cost(r);
    if(value<score){best=r;score=value;}
  }
  if(previous && previous.width===w && previous.height===h && clear(previous) && cost(previous)<=score+.3)return previous;
  return best;
}
