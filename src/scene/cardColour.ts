import type { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { ImageProcessingConfiguration } from "@babylonjs/core/Materials/imageProcessingConfiguration";

/** A printed illustration is not a room surface to colour-grade. Keep its RGB
 * response neutral while retaining geometry, lighting, contact shadows and
 * event-only char/impact effects. Originals on disk are never rewritten. */
export function originalCardColour(material:StandardMaterial):void {
  const print=new ImageProcessingConfiguration();
  print.toneMappingEnabled=false;print.exposure=1;print.contrast=1;
  print.colorCurvesEnabled=false;print.colorGradingEnabled=false;print.vignetteEnabled=false;
  material.imageProcessingConfiguration=print;
}
