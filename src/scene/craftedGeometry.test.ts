import { afterEach, describe, expect, it } from "vitest";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { cord, ovalPath, roundedSlab, surface, turned, paperSurface } from "./craftedGeometry";

const engines:NullEngine[]=[];
const scene=()=>{const engine=new NullEngine();engines.push(engine);return new Scene(engine);};
afterEach(()=>{engines.splice(0).forEach(e=>e.dispose());});

describe("crafted, outward-facing physical surfaces",()=>{
  it("keeps every top-cap normal flat instead of bending the table into a giant specular lens",()=>{
    const mesh=roundedSlab("Walnut",scene(),9.7,8.1,-.55,[[0,.08,.32],[-.025,.035,.32],[-.08,0,.32],[-.25,.085,.3]]);
    const normals=mesh.getVerticesData("normal")!,positions=mesh.getVerticesData("position")!;
    for(let i=positions.length-53*3;i<positions.length;i+=3){
      expect(positions[i+1]).toBe(0);expect(normals[i]).toBeCloseTo(0,8);expect(normals[i+1]).toBeCloseTo(1,8);expect(normals[i+2]).toBeCloseTo(0,8);
    }
  });
  it("faces table ink up, with the front winding matching its lit normals",()=>{
    const mesh=surface("Ink",scene(),[1,.015,-1,-1,.015,-1,-1,.015,1,1,.015,1],[0,1,2,0,2,3],[0,1,1,1,1,0,0,0]);
    expect(mesh.getIndices()).toEqual([0,2,1,0,3,2]);
    const normals=mesh.getVerticesData("normal")!;for(let i=0;i<normals.length;i+=3)expect(normals.slice(i,i+3)).toEqual([0,1,0]);
  });
  it("lights the complete tessellated paper face from above and keeps its source UVs upright",()=>{
    const s=scene();
    for(const segments of[1,10]){
      const mesh=paperSurface("Real paper, not its back",s,1,1.5,segments),n=mesh.getVerticesData("normal")!,p=mesh.getVerticesData("position")!,uv=mesh.getVerticesData("uv")!;
      for(let i=0;i<n.length;i+=3){expect(n[i]).toBeCloseTo(0);expect(n[i+1]).toBeCloseTo(1);expect(n[i+2]).toBeCloseTo(0);}
      expect(p.slice(0,3)).toEqual([.5,0,-.75]);expect(uv.slice(0,2)).toEqual([0,1]);
      expect(p.slice(-3)).toEqual([-.5,0,.75]);expect(uv.slice(-2)).toEqual([1,0]);
    }
  });
  it("points the turned wax outward, not into an apparently hollow candle",()=>{
    const segments=64,mesh=turned("Wax",scene(),[[0,0],[.15,0],[.15,1],[0,1]],segments),n=mesh.getVerticesData("normal")!;
    for(let i=1;i<segments;i++){const angle=i/segments*Math.PI*2,k=((segments+1)+i)*3;expect(n[k]*Math.cos(angle)+n[k+2]*Math.sin(angle)).toBeGreaterThan(.5);}
  });
  it("keeps the metal tube's normals on the outside of each interlocked link",()=>{
    const path=ovalPath(.033,.057,24),sides=8,mesh=cord("Link",scene(),path,.008,sides,true),p=mesh.getVerticesData("position")!,n=mesh.getVerticesData("normal")!;
    for(let i=1;i<path.length-1;i++)for(let j=1;j<sides;j++){
      const k=(i*(sides+1)+j)*3,radial=new Vector3(p[k]-path[i].x,p[k+1]-path[i].y,p[k+2]-path[i].z).normalize();
      expect(radial.x*n[k]+radial.y*n[k+1]+radial.z*n[k+2]).toBeGreaterThan(.7);
    }
  });
});
