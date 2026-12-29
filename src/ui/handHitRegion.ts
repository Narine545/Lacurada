import type { Point, Quad } from "./projective";

const cross=(a:Point,b:Point,c:Point)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
/** The stable resting footprint AND the complete lifted face belong to one
 * native button. A convex bridge keeps pointer capture continuous as the card
 * rises. Unlike an overflowing child, this also works with native-button hit
 * clipping in Chromium and touch browsers. No second interactive overlay. */
export function handHitRegion(rest:Quad,face:Quad):{bounds:Quad;clip:string} {
  const points=[...rest,...face].map(p=>({...p})).sort((a,b)=>a.x-b.x || a.y-b.y);
  const half=(items:Point[])=>{
    const result:Point[]=[];
    for(const p of items){while(result.length>1 && cross(result[result.length-2],result[result.length-1],p)<=0)result.pop();result.push(p);}
    return result;
  };
  const hull=[...half(points).slice(0,-1),...half([...points].reverse()).slice(0,-1)];
  const left=Math.min(...points.map(p=>p.x)),right=Math.max(...points.map(p=>p.x));
  const top=Math.min(...points.map(p=>p.y)),bottom=Math.max(...points.map(p=>p.y));
  const width=Math.max(1,right-left),height=Math.max(1,bottom-top);
  const bounds:Quad=[{x:left,y:top},{x:left+width,y:top},{x:left+width,y:top+height},{x:left,y:top+height}];
  const clip=`polygon(${hull.map(p=>`${((p.x-left)/width*100).toFixed(4)}% ${((p.y-top)/height*100).toFixed(4)}%`).join(",")})`;
  return{bounds,clip};
}
