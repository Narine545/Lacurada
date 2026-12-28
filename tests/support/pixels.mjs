import { createRequire } from 'node:module';
const { PNG } = createRequire(import.meta.url)('playwright-core/lib/utilsBundle');

/** A behavioural image check, not a brittle full-scene golden screenshot.
 * The finish may light pixels ONLY within its projected piece of stock. */
export function coatingDifference(before, after, quad, cssWidth, clip) {
  const a=PNG.sync.read(before),b=PNG.sync.read(after),scale=a.width/cssWidth;
  if(a.width!==b.width || a.height!==b.height)throw new Error('Different screenshot viewports');
  const polygon=quad.map(p=>({x:p.x*scale,y:p.y*scale}));
  const box=clip && Object.fromEntries(Object.entries(clip).map(([k,v])=>[k,v*scale]));
  const cross=(a,b,p)=>(b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x);
  let inside=0,outside=0;
  for(let y=0;y<a.height;y++)for(let x=0;x<a.width;x++){
    const i=(y*a.width+x)*4;if(Math.max(...[0,1,2].map(c=>Math.abs(a.data[i+c]-b.data[i+c])))<12)continue;
    const p={x:x+.5,y:y+.5},cs=polygon.map((a,i)=>cross(a,polygon[(i+1)%4],p));
    if((cs.every(c=>c>=0)||cs.every(c=>c<=0)) && (!box || x>=box.left && x<=box.right && y>=box.top && y<=box.bottom))inside++;
    else {
      const edge=polygon.some((a,i)=>{const b=polygon[(i+1)%4],length=Math.hypot(b.x-a.x,b.y-a.y);return Math.abs(cross(a,b,p))/length<3*scale;});
      const clipEdge=box && [Math.abs(x-box.left),Math.abs(x-box.right),Math.abs(y-box.top),Math.abs(y-box.bottom)].some(d=>d<3*scale);
      if(!edge && !clipEdge)outside++;
    }
  }
  return {inside,outside};
}
