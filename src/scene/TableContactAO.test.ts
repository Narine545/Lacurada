import {describe,expect,it} from "vitest";
import {NullEngine} from "@babylonjs/core/Engines/nullEngine";
import {Scene} from "@babylonjs/core/scene";
import {StandardMaterial} from "@babylonjs/core/Materials/standardMaterial";
import {bakeLocalContact,localContactLight,paperContactLight,TableContactAO,type PaperContact} from "./TableContactAO";
import {carvedBone,DISPLAY_BONES,RESOURCE_AREAS} from "./TableResources";
import {BOARD_CORNERS,TABLE,CANDLE_POSITIONS,PILE_POSITIONS} from "./tableLayout";

const paper:PaperContact={x:0,z:0,width:1,depth:1.5,angle:0,height:.04,strength:.5};
describe("receiver-local achromatic contact AO",()=>{
  it("uses only a real receiver domain, never a fallback floor or upward top face",()=>{
    expect(localContactLight(0,0,0)).toBeCloseTo(.64);expect(localContactLight(.07,0,0)).toBeGreaterThan(.64);
    for(const[y,ny,floor]of[[.5,0,0],[-.1,0,0],[0,1,0],[0,0,NaN]])expect(localContactLight(y,ny,floor)).toBe(1);
    for(let y=0;y<.2;y+=.001)expect(localContactLight(y,0,0)).toBeGreaterThanOrEqual(.64);
  });
  it("follows paper rotation and lifts/burns smoothly instead of leaving a black rectangle on the table",()=>{
    expect(paperContactLight(.5,.1,paper)).toBeLessThan(.65);expect(paperContactLight(2,2,paper)).toBe(1);
    const rotated={...paper,angle:Math.PI/2};expect(paperContactLight(.65,.1,rotated)).toBeLessThan(paperContactLight(.65,.1,paper));
    expect(paperContactLight(.5,.1,{...paper,height:.65})).toBeGreaterThan(paperContactLight(.5,.1,paper));
    expect(paperContactLight(.5,.1,{...paper,strength:0})).toBe(1);
  });
  it("binds only a material plugin: no mask, fullscreen post-process, tint or image texture",()=>{
    const engine=new NullEngine(),scene=new Scene(engine),wood=new StandardMaterial("wood",scene);
    try{
      const ao=new TableContactAO(wood),code=ao.getCustomCode("fragment")!;
      expect(wood.pluginManager?.getPlugin("Walnut only — local contact occlusion")).toBe(ao);
      expect(code.CUSTOM_FRAGMENT_BEFORE_FOG).toContain("vPositionW");expect(code.CUSTOM_FRAGMENT_BEFORE_FOG).toContain("color.rgb*=");
      expect(code.CUSTOM_FRAGMENT_BEFORE_FOG).not.toContain("vec3(");expect(code.CUSTOM_FRAGMENT_DEFINITIONS).not.toContain("sampler");
      expect(scene.postProcesses).toHaveLength(0);expect(scene.customRenderTargets).toHaveLength(0);
    }finally{scene.dispose();engine.dispose();}
  });
});

describe("crafted resources on the table's left edge",()=>{
  it("has detailed continuous bone stock, real thickness and bounded neutral vertex AO",()=>{
    const engine=new NullEngine(),scene=new Scene(engine);
    try{
      const bone=carvedBone(scene,0),positions=bone.getVerticesData("position")!,normals=bone.getVerticesData("normal")!;
      expect(bone.getTotalVertices()).toBeGreaterThan(1000);expect(bone.getTotalIndices()).toBeGreaterThan(6000);
      expect(positions.every(Number.isFinite)).toBe(true);expect(normals.every(Number.isFinite)).toBe(true);
      expect(normals[(20*29)*3+1]).toBeGreaterThan(.8);expect(normals[(20*29+14)*3+1]).toBeLessThan(-.8);
      const ys=positions.filter((_,i)=>i%3===1);expect(Math.max(...ys)-Math.min(...ys)).toBeGreaterThan(.08);
      bakeLocalContact(bone,()=>0,.14,.36);const colours=bone.getVerticesData("color")!;
      for(let i=0;i<colours.length;i+=4){expect(colours[i]).toBe(colours[i+1]);expect(colours[i+1]).toBe(colours[i+2]);expect(colours[i]).toBeGreaterThanOrEqual(.64-1e-6);expect(colours[i+3]).toBe(1);}
      expect(DISPLAY_BONES).toBe(16);
    }finally{scene.dispose();engine.dispose();}
  });
  it("places both objects inside the wood, outside all lanes, candle feet and right-hand piles",()=>{
    const boardRight=Math.max(...BOARD_CORNERS.map(p=>p[0]));
    for(const area of Object.values(RESOURCE_AREAS)){
      expect(area.x-area.width/2>boardRight || area.z-area.depth/2>Math.max(...BOARD_CORNERS.map(p=>p[2]))).toBe(true);
      expect(area.x+area.width/2).toBeLessThan(TABLE.width/2);
      expect(area.z+area.depth/2).toBeLessThan(TABLE.centerZ+TABLE.depth/2);
      for(const[x,,z]of Object.values(CANDLE_POSITIONS))expect(Math.hypot(area.x-x,area.z-z)).toBeGreaterThan(.36+Math.min(area.width,area.depth)/2);
      for(const[x]of Object.values(PILE_POSITIONS))expect(area.x-x).toBeGreaterThan(4);
    }
  });
});
