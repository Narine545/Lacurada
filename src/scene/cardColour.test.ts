import {describe,it,expect} from "vitest";
import {NullEngine} from "@babylonjs/core/Engines/nullEngine";
import {Scene} from "@babylonjs/core/scene";
import {StandardMaterial} from "@babylonjs/core/Materials/standardMaterial";
import {originalCardColour} from "./cardColour";

describe("original-colour card stock",()=>{
  it("gives cards a neutral image response without changing the room grade or physical lighting",()=>{
    const engine=new NullEngine(),scene=new Scene(engine),material=new StandardMaterial("original",scene);
    try{
      scene.imageProcessingConfiguration.toneMappingEnabled=true;scene.imageProcessingConfiguration.exposure=1.18;scene.imageProcessingConfiguration.contrast=1.12;
      originalCardColour(material);
      expect(material.imageProcessingConfiguration).not.toBe(scene.imageProcessingConfiguration);
      expect(material.imageProcessingConfiguration.toneMappingEnabled).toBe(false);expect(material.imageProcessingConfiguration.exposure).toBe(1);expect(material.imageProcessingConfiguration.contrast).toBe(1);
      expect(material.disableLighting).toBe(false);expect(scene.imageProcessingConfiguration.exposure).toBe(1.18);expect(scene.imageProcessingConfiguration.toneMappingEnabled).toBe(true);
    }finally{scene.dispose();engine.dispose();}
  });
});
