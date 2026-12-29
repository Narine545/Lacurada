import type { Scene } from "@babylonjs/core/scene";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Material } from "@babylonjs/core/Materials/material";
import { canvas } from "./textures";
import { textureFromCanvas } from "./RitualChamber";

/** A translucent, softly painted flame, not a yellow cone. The blue foot,
 * incandescent core and feathered amber envelope share one optical surface. */
export function candleFlame(scene: Scene, name: string): Mesh {
  const [image, ctx] = canvas(128, 320);
  const silhouette = () => {
    ctx.beginPath();
    ctx.moveTo(64, 298);
    ctx.bezierCurveTo(19, 280, 29, 221, 46, 168);
    ctx.bezierCurveTo(61, 124, 77, 63, 66, 14);
    ctx.bezierCurveTo(91, 75, 81, 131, 90, 183);
    ctx.bezierCurveTo(106, 244, 99, 286, 64, 298);
    ctx.closePath();
  };
  ctx.clearRect(0, 0, 128, 320);
  const halo = ctx.createRadialGradient(65, 223, 8, 65, 223, 66);
  halo.addColorStop(0, "#ffb64a45"); halo.addColorStop(.55, "#e77a251c"); halo.addColorStop(1, "#e77a2500");
  ctx.fillStyle = halo; ctx.fillRect(0, 100, 128, 220);
  const amber = ctx.createLinearGradient(0, 10, 0, 302);
  amber.addColorStop(0, "#ffca6740"); amber.addColorStop(.26, "#ffcf82c0"); amber.addColorStop(.58, "#ffcd84f0");
  amber.addColorStop(.85, "#ffe9aef7"); amber.addColorStop(1, "#658fe030");
  silhouette(); ctx.fillStyle = amber; ctx.shadowColor = "#ffba66"; ctx.shadowBlur = 9; ctx.fill(); ctx.shadowBlur = 0;
  const core = ctx.createLinearGradient(0, 95, 0, 292);
  core.addColorStop(0, "#fff5cd00"); core.addColorStop(.35, "#fff6d7c0"); core.addColorStop(.72, "#fff9eafc"); core.addColorStop(1, "#ffe7b441");
  ctx.beginPath(); ctx.moveTo(64, 291); ctx.bezierCurveTo(40, 264, 55, 193, 66, 100);
  ctx.bezierCurveTo(69, 185, 91, 268, 64, 291); ctx.fillStyle = core; ctx.fill();
  const foot = ctx.createRadialGradient(64, 288, 1, 64, 288, 18);
  foot.addColorStop(0, "#ffeed665"); foot.addColorStop(.55, "#649dd365"); foot.addColorStop(1, "#649dd300");
  ctx.fillStyle = foot; ctx.fillRect(44, 271, 40, 39);
  const texture = textureFromCanvas(scene, image, `${name}: softly feathered flame pigment`);
  texture.hasAlpha = true; texture.update(true);
  const material = new StandardMaterial(`${name}: translucent incandescent light`, scene);
  material.disableLighting = true; material.diffuseColor.set(0, 0, 0); material.emissiveColor.set(0, 0, 0);
  material.emissiveTexture = texture; material.diffuseTexture = texture; material.useAlphaFromDiffuseTexture = true;
  material.backFaceCulling = false; material.disableDepthWrite = true; material.transparencyMode = Material.MATERIAL_ALPHABLEND;
  const mesh = CreatePlane(`${name}: feathered flame`, { width: .16, height: .35 }, scene);
  mesh.position.y = .14; mesh.billboardMode = Mesh.BILLBOARDMODE_ALL; mesh.material = material; mesh.isPickable = false;
  return mesh;
}
