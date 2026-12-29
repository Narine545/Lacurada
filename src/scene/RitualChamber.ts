import { Scene } from "@babylonjs/core/scene";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateTorus } from "@babylonjs/core/Meshes/Builders/torusBuilder";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { PointLight } from "@babylonjs/core/Lights/pointLight";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { Light } from "@babylonjs/core/Lights/light";
import { SpotLight } from "@babylonjs/core/Lights/spotLight";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import { GlowLayer } from "@babylonjs/core/Layers/glowLayer";
import { ParticleSystem } from "@babylonjs/core/Particles/particleSystem";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";
import "@babylonjs/core/Layers/effectLayerSceneComponent";
import { mulberry32 } from "../game/types";
import { TABLE } from "./tableLayout";
import { sigilCanvas, softDotCanvas, stoneCanvas, woodTableCanvas, normalCanvas } from "./textures";

export function textureFromCanvas(scene: Scene, source: HTMLCanvasElement, name: string): DynamicTexture {
  const texture = new DynamicTexture(name, { width: source.width, height: source.height }, scene, true, Texture.TRILINEAR_SAMPLINGMODE);
  texture.getContext().drawImage(source, 0, 0);
  texture.update(false);
  return texture;
}

export function material(scene: Scene, name: string, color: string, glow = 0): StandardMaterial {
  const mat = new StandardMaterial(name, scene);
  mat.diffuseColor = Color3.FromHexString(color);
  mat.specularColor = new Color3(0, 0, 0);
  mat.emissiveColor = mat.diffuseColor.scale(glow);
  mat.roughness = 0.95;
  mat.maxSimultaneousLights = 5;
  return mat;
}

/** Geometry, not a screen-space mockup: a close wooden table, wax candles,
 * smoke, embers and shadow-casting lights.
 * The distant illustrated vault is a matte painting; all foreground props are 3D.
 */
export class RitualChamber {
  readonly shadow: ShadowGenerator;
  readonly glow: GlowLayer;
  readonly dot: DynamicTexture;
  readonly altar: TransformNode;
  private runes: Mesh;
  private runeMat: StandardMaterial;
  private flames: { mesh: Mesh; phase: number; height: number }[] = [];
  private lights: PointLight[] = [];
  private particles: { system: ParticleSystem; rate: number }[] = [];
  private stone: StandardMaterial;
  private motionWasReduced = false;

  constructor(private scene: Scene, balanced: boolean) {
    const rng = mulberry32(7291);
    this.dot = textureFromCanvas(scene, softDotCanvas(), "warm particle");
    this.altar = new TransformNode("Ritual altar", scene);

    const ambient = new HemisphericLight("Vault fill", new Vector3(0, 1, -0.4), scene);
    ambient.diffuse = Color3.FromHexString("#b4ad91");
    ambient.groundColor = Color3.FromHexString("#1e2821");
    ambient.intensity = 0.66;

    const moon = new SpotLight("Moon through the vault", new Vector3(-1.8, 7, 2.8), new Vector3(0.1, -1, -0.22), 1.85, 1.3, scene);
    moon.diffuse = Color3.FromHexString("#d2c8ac");
    moon.intensity = 5.5;
    moon.falloffType = Light.FALLOFF_PHYSICAL;
    moon.intensityMode = Light.INTENSITYMODE_LUMINOUSINTENSITY;
    moon.shadowMinZ = 0.5; moon.shadowMaxZ = 18;
    this.shadow = new ShadowGenerator(balanced ? 512 : 1024, moon);
    this.shadow.usePercentageCloserFiltering = true;
    this.shadow.filteringQuality = ShadowGenerator.QUALITY_LOW;
    this.shadow.setDarkness(0.3);
    this.shadow.bias = 0.002;

    const backLight = new PointLight("Blood-moon rim", new Vector3(0, 3.7, -2), scene);
    backLight.diffuse = Color3.FromHexString("#ae3932");
    backLight.falloffType = Light.FALLOFF_PHYSICAL;
    backLight.intensityMode = Light.INTENSITYMODE_LUMINOUSINTENSITY;
    backLight.intensity = 0.8; backLight.range = 8;

    this.glow = new GlowLayer("Candle halation", scene, { mainTextureRatio: balanced ? 0.25 : 0.5, blurKernelSize: 40 });
    this.glow.intensity = 0.48;

    this.stone = material(scene, "Chiselled green-black basalt", "#8a9c8b", 0.09);
    const stoneTexture = textureFromCanvas(scene, stoneCanvas("altar-basalt"), "Basalt mineral texture");
    stoneTexture.uScale = 2; stoneTexture.vScale = 2;
    this.stone.diffuseTexture = stoneTexture;
    const mineralNormal = textureFromCanvas(scene, normalCanvas(stoneCanvas("altar-basalt"), 1.5), "Chiselled basalt normals");
    mineralNormal.uScale = 2; mineralNormal.vScale = 2;
    mineralNormal.level = 0.6;
    this.stone.bumpTexture = mineralNormal;
    const edge = material(scene, "Worn stone edges", "#596951", 0.06);
    edge.diffuseTexture = stoneTexture;
    const iron = material(scene, "Oxidised ritual bronze", "#585b3d", 0.08);
    iron.diffuseTexture = stoneTexture;
    iron.diffuseColor = Color3.FromHexString("#39422c");
    iron.specularColor = new Color3(0.005, 0.004, 0.002);

    // A long, physical table between the Reader and the seated apparition.
    // DOM cards are projected onto its plane, not laid over an unrelated image.
    const topCanvas = woodTableCanvas();
    const topMat = material(scene, "Smoked oak and old ink", "#a48b66", 0.07);
    topMat.diffuseTexture = textureFromCanvas(scene, topCanvas, "Split-grain oak");
    topMat.bumpTexture = textureFromCanvas(scene, normalCanvas(topCanvas, 1.2), "Oak grain normals");
    topMat.bumpTexture.level = 0.32;
    const top = CreateBox("The four-lane table", { width: TABLE.width, height: 0.28, depth: TABLE.depth }, scene);
    top.parent = this.altar; top.position.set(0, -.14, TABLE.centerZ);
    top.material = topMat; top.receiveShadows = true; top.isPickable = false;
    this.shadow.addShadowCaster(top);
    for (const x of [-TABLE.width / 2 + .1, TABLE.width / 2 - .1]) {
      const rail = CreateBox("Worn table rim", { width: 0.12, height: 0.06, depth: TABLE.depth }, scene);
      rail.position.set(x, .02, TABLE.centerZ); rail.material = iron; rail.isPickable = false;
      this.shadow.addShadowCaster(rail);
      for (const z of [-6.4, 6.1]) {
        const leg = CreateBox("Carved table leg", { width: .32, height: 1.1, depth: .32 }, scene);
        leg.position.set(x * .92, -.84, z); leg.material = this.stone; leg.isPickable = false;
      }
    }
    for (const z of [TABLE.centerZ - TABLE.depth / 2, TABLE.centerZ + TABLE.depth / 2]) {
      const rail = CreateBox("Table end binding", { width: TABLE.width, height: .05, depth: .10 }, scene);
      rail.position.set(0, .015, z); rail.material = iron; rail.isPickable = false;
    }
    this.runeMat = material(scene, "Lichen-filled copperplate", "#b7e64a", 0.45);
    const runesTexture = textureFromCanvas(scene, sigilCanvas(), "Engraved summoning circle");
    runesTexture.hasAlpha = true;
    this.runeMat.diffuseTexture = runesTexture;
    this.runeMat.useAlphaFromDiffuseTexture = true;
    this.runeMat.emissiveTexture = runesTexture;
    this.runeMat.backFaceCulling = false;
    this.runeMat.alpha = 0.09;
    this.runeMat.disableLighting = true;
    this.runeMat.diffuseColor.set(0, 0, 0);
    this.runes = CreatePlane("Altar inscription", { size: 2.5 }, scene);
    this.runes.rotation.x = Math.PI / 2;
    this.runes.position.set(0, .006, -1.1);
    this.runes.material = this.runeMat;
    this.runes.isPickable = false;
    this.glow.addIncludedOnlyMesh(this.runes);

    // The distant architecture belongs to the illustrated vault. Floating
    // foreground pillars were competing with the apparition and are omitted.

    const wax = material(scene, "Old bone wax", "#9b8e69", 0.08);
    const wick = material(scene, "Charred wicks", "#17130d");
    const flameTexture = textureFromCanvas(scene, softDotCanvas(true), "Candle flame");
    flameTexture.hasAlpha = true;
    const flameMat = material(scene, "Living flame", "#ffd291", 1.6);
    flameMat.diffuseTexture = flameTexture; flameMat.emissiveTexture = flameTexture;
    flameMat.useAlphaFromDiffuseTexture = true; flameMat.disableLighting = true;
    flameMat.backFaceCulling = false;
    const candlePositions: [number, number, number][] = [];
    for (const side of [-1, 1]) {
      for (let i = 0; i < 5; i++) candlePositions.push([side * (5.1 + rng() * .55), .015, -4.55 - rng() * .75]);
      const light = new PointLight("Candle pool", new Vector3(side * 4.8, 1.0, -3.7), scene);
      light.diffuse = Color3.FromHexString("#f9ad58"); light.intensity = 1.2; light.range = 7;
      light.falloffType = Light.FALLOFF_PHYSICAL;
      light.intensityMode = Light.INTENSITYMODE_LUMINOUSINTENSITY;
      this.lights.push(light);
    }
    for (const [x, y, z] of candlePositions) {
      const h = 0.15 + rng() * 0.42, d = 0.07 + rng() * 0.045;
      const candle = CreateCylinder("Wax candle", { diameterTop: d * 0.92, diameterBottom: d * 1.06, height: h, tessellation: 10 }, scene);
      candle.position.set(x, y + h / 2, z); candle.material = wax; candle.isPickable = false;
      this.shadow.addShadowCaster(candle);
      for (let drip = 0; drip < 3; drip++) {
        const a = rng() * Math.PI * 2;
        const length = h * (0.15 + rng() * 0.6);
        const drop = CreateCylinder("Solidified wax rivulet", { diameter: 0.018, height: length, tessellation: 5 }, scene);
        drop.position.set(x + Math.cos(a) * d * 0.47, y + h - length / 2, z + Math.sin(a) * d * 0.47);
        drop.material = wax; drop.isPickable = false;
      }
      const burnt = CreateCylinder("Candle wick", { diameter: 0.012, height: 0.045, tessellation: 5 }, scene);
      burnt.position.set(x, y + h + 0.015, z); burnt.material = wick; burnt.isPickable = false;
      const flame = CreatePlane("Candle flame", { width: 0.15, height: 0.30 }, scene);
      flame.position.set(x, y + h + 0.1, z);
      flame.billboardMode = Mesh.BILLBOARDMODE_ALL; flame.material = flameMat; flame.isPickable = false;
      this.flames.push({ mesh: flame, phase: rng() * 10, height: 1 });
      this.glow.addIncludedOnlyMesh(flame);
    }
    this.makeParticles(balanced);
    this.mergeStaticGeometry();
  }

  private mergeStaticGeometry(): void {
    const casters = new Set(this.shadow.getShadowMap()?.renderList ?? []);
    const groups = new Map<StandardMaterial, Mesh[]>();
    const excluded = new Set([this.runes, ...this.flames.map(flame => flame.mesh)]);
    for (const mesh of [...this.scene.meshes]) {
      if (!(mesh instanceof Mesh) || excluded.has(mesh) || !(mesh.material instanceof StandardMaterial)) continue;
      const group = groups.get(mesh.material) ?? [];
      group.push(mesh); groups.set(mesh.material, group);
    }
    for (const [mat, meshes] of groups) {
      if (meshes.length < 2) continue;
      const receive = meshes.some(mesh => mesh.receiveShadows);
      const cast = meshes.some(mesh => casters.has(mesh));
      for (const mesh of meshes) { mesh.computeWorldMatrix(true); this.shadow.removeShadowCaster(mesh); }
      const merged = Mesh.MergeMeshes(meshes, true, true);
      if (!merged) continue;
      merged.name = `Static masonry — ${mat.name}`;
      merged.isPickable = false; merged.receiveShadows = receive;
      merged.freezeWorldMatrix();
      if (cast) this.shadow.addShadowCaster(merged);
    }
  }

  private makeParticles(balanced: boolean): void {
    const dust = new ParticleSystem("Drifting ritual embers", balanced ? 70 : 150, this.scene);
    dust.particleTexture = this.dot;
    dust.emitter = new Vector3(0, .12, -1.1);
    dust.minEmitBox = new Vector3(-3, 0, -2); dust.maxEmitBox = new Vector3(3, 1.5, 1);
    dust.color1 = new Color4(0.71, 0.81, 0.38, 0.5);
    dust.color2 = new Color4(0.3, 0.58, 0.52, 0.3);
    dust.colorDead = new Color4(0.17, 0.3, 0.24, 0);
    dust.minSize = 0.012; dust.maxSize = 0.037;
    dust.minLifeTime = 3; dust.maxLifeTime = 8; dust.emitRate = balanced ? 5 : 12;
    dust.direction1 = new Vector3(-0.1, 0.12, -0.1); dust.direction2 = new Vector3(0.1, 0.28, 0.1);
    dust.minEmitPower = 0.1; dust.maxEmitPower = 0.3;
    dust.start(); this.particles.push({ system: dust, rate: balanced ? 5 : 10 });

    const smoke = new ParticleSystem("Low ground incense", balanced ? 14 : 28, this.scene);
    smoke.particleTexture = this.dot;
    smoke.emitter = new Vector3(0, -.7, -1.1);
    smoke.minEmitBox = new Vector3(-3, 0, -1); smoke.maxEmitBox = new Vector3(3, 0.2, 1);
    smoke.color1 = new Color4(0.17, 0.34, 0.29, 0.085);
    smoke.color2 = new Color4(0.11, 0.23, 0.22, 0.06);
    smoke.colorDead = new Color4(0.06, 0.12, 0.1, 0);
    smoke.minSize = 0.8; smoke.maxSize = 1.8;
    smoke.minScaleY = 0.15; smoke.maxScaleY = 0.3;
    smoke.minLifeTime = 4; smoke.maxLifeTime = 7;
    smoke.direction1 = new Vector3(-0.12, 0.01, -0.02); smoke.direction2 = new Vector3(0.12, 0.03, 0.04);
    smoke.minEmitPower = 0.1; smoke.maxEmitPower = 0.3;
    smoke.emitRate = balanced ? 2 : 4;
    smoke.blendMode = ParticleSystem.BLENDMODE_STANDARD;
    smoke.start(); this.particles.push({ system: smoke, rate: balanced ? 2 : 4 });
  }

  update(time: number, reducedMotion: boolean): void {
    if (reducedMotion && !this.motionWasReduced) for (const { system } of this.particles) system.reset();
    this.motionWasReduced = reducedMotion;
    this.lights.forEach((light, i) => { light.intensity = reducedMotion ? 1.2 : 1.2 + Math.sin(time * 7 + i * 3) * 0.035 + Math.sin(time * 19) * 0.015; });
    for (const flame of this.flames) {
      const f = reducedMotion ? 1 : 1 + Math.sin(time * 11 + flame.phase) * 0.1 + Math.sin(time * 23 + flame.phase) * 0.04;
      flame.mesh.scaling.set(1 / Math.sqrt(f), f, 1);
    }
    this.runeMat.emissiveColor = Color3.FromHexString("#b7e64a").scale(reducedMotion ? 0.70 : 0.70 + Math.sin(time * 0.9) * 0.06);
    for (const { system, rate } of this.particles) system.emitRate = reducedMotion ? 0 : rate;
  }

  setQuality(balanced: boolean): void {
    this.shadow.getShadowMap()?.resize(balanced ? 512 : 1024);
  }
}
