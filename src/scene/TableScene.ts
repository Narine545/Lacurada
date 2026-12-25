import { Engine } from "@babylonjs/core/Engines/engine";
import { Scene } from "@babylonjs/core/scene";
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { PointLight } from "@babylonjs/core/Lights/pointLight";
import { SpotLight } from "@babylonjs/core/Lights/spotLight";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateGround } from "@babylonjs/core/Meshes/Builders/groundBuilder";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { CreateTorus } from "@babylonjs/core/Meshes/Builders/torusBuilder";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { ParticleSystem } from "@babylonjs/core/Particles/particleSystem";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import "@babylonjs/core/Materials/standardMaterial";

import type { CardInstance, EnemyDef } from "../game/types";
import { cardDef } from "../game/cards";
import { TweenManager, easeInOut, easeOutBack, easeOutCubic, tweenValue } from "./tween";
import {
  bannerCanvas, cardBackCanvas, cardFaceCanvas, flameCanvas,
  intentCanvas, softDotCanvas, stoneCanvas, tableTopCanvas,
  CHAMBER_URL, CARD_BACK_URL, getEnemyImageURL, getEnemyMaskCanvas,
} from "./textures";

/* ------------------------------------------------------------------ */
/*  LACURADA — the 3D ritual table. Babylon.js 9 scene: a tomb        */
/*  chamber of teal stone, twin torches, a lime rune circle, card     */
/*  meshes flying between deck / hand / discard, and a primitive-    */
/*  built Vermis horror presiding over a dais.                        */
/* ------------------------------------------------------------------ */

export interface TableCallbacks {
  onCardPicked: (uid: number) => void;
  onCardHover: (uid: number | null, x: number, y: number) => void;
  onEnemyPicked: () => void;
  onEnemyHover: (hover: boolean) => void;
}

interface CardMesh {
  uid: number;
  defId: string;
  root: TransformNode;
  flip: TransformNode;
  mats: StandardMaterial[];
}

const DECK_POS = new Vector3(3.55, 0.32, 1.05);
const DISCARD_POS = new Vector3(-3.55, 0.14, 1.05);
const PLAY_POS = new Vector3(0, 0.95, 0.95);
const ENEMY_POS = new Vector3(0, -0.64, -3.05);

const ENEMY_HEIGHTS: Record<string, number> = {
  dubious: 3.7, witch: 3.9, goblin: 3.5, stench: 4.1,
  ghostMother: 4.3, paladin: 4.4, hemlet: 4.3, kingOfBile: 5.5,
};
const FLOATY: Record<string, number> = { witch: 0.16, ghostMother: 0.11 };

export class TableScene {
  readonly engine: Engine;
  readonly scene: Scene;
  readonly tweens = new TweenManager();

  private camera: FreeCamera;
  private cb: TableCallbacks;

  private cardMeshes = new Map<number, CardMesh>();
  private handOrder: number[] = [];
  private leaving = new Set<number>();
  private selectedUid: number | null = null;
  private hoverUid: number | null = null;

  private enemyDef: EnemyDef | null = null;
  // illustrated-sprite presenter (single state machine owns the transform)
  private enemyGroup: TransformNode | null = null;
  private enemySprite: Mesh | null = null;
  private enemyMat: StandardMaterial | null = null;
  private enemyTex: Texture | null = null;
  private enemyRingMat: StandardMaterial | null = null;
  private enemyAccent = new Color3(0.7, 0.9, 0.3);
  private enemyPlaneH = 3.7;
  private enemyState: "none" | "spawning" | "idle" | "attack" | "hit" | "block" | "dying" = "none";
  private enemyStateT = 0;
  private enemyStateDur = 0;
  private enemyFlash = 0;
  private enemyRingBoost = 0;
  private intentMesh: Mesh;
  private intentMat: StandardMaterial;
  private intentTex: Texture | null = null;

  private flames: { mesh: Mesh; phase: number; base: number }[] = [];
  private torchLights: PointLight[] = [];
  private keySpot: SpotLight;
  private shadowGen: ShadowGenerator;
  private hemi: HemisphericLight;
  private bannerTex: Texture | null = null;
  private bannerMats: StandardMaterial[] = [];
  private runeMat: StandardMaterial;

  private deckPile: Mesh;
  private deckTop: Mesh;
  private discardPile: Mesh;
  private discardTop: Mesh;

  // camera rig
  private camTarget = new Vector3(0, 0.75, -0.75);
  private camYawOff = 0;
  private camElevOff = 0;
  private parallaxX = 0;
  private parallaxY = 0;
  private smParallaxX = 0;
  private smParallaxY = 0;
  private smYaw = 0;
  private smElev = 0;
  private camRadius = 7.9;
  private smRadius = 7.9;
  private camTargetY = 0.75;
  private smTargetY = 0.75;
  private shake = 0;
  private time = 0;

  private backTex: Texture;
  private faceTexCache = new Map<string, Texture>();
  private dotTex: Texture;
  private flameTexCache: Texture;
  private disposables: { dispose(): void }[] = [];

  constructor(canvas: HTMLCanvasElement, cb: TableCallbacks) {
    this.cb = cb;
    this.engine = new Engine(canvas, true, { preserveDrawingBuffer: false, antialias: true });
    const scene = new Scene(this.engine);
    this.scene = scene;
    scene.clearColor = new Color4(0.012, 0.016, 0.016, 1);
    scene.fogMode = Scene.FOGMODE_EXP2;
    scene.fogDensity = 0.038;
    scene.fogColor = new Color3(0.02, 0.03, 0.028);
    scene.imageProcessingConfiguration.exposure = 1.18;
    scene.imageProcessingConfiguration.contrast = 1.06;

    this.camera = new FreeCamera("cam", new Vector3(0, 4.4, 7), scene);
    this.camera.setTarget(this.camTarget);
    this.camera.fov = 0.88;
    this.camera.minZ = 0.1;
    this.camera.maxZ = 80;

    // textures shared across the scene
    this.backTex = CARD_BACK_URL ? new Texture(CARD_BACK_URL, scene) : this.texFromCanvas(cardBackCanvas(), "cardBack");
    this.dotTex = this.texFromCanvas(softDotCanvas(), "dot");

    /* lights — physical units in Babylon 9 */
    this.hemi = new HemisphericLight("hemi", new Vector3(0, 1, 0), scene);
    this.hemi.diffuse = new Color3(0.32, 0.42, 0.42);
    this.hemi.groundColor = new Color3(0.05, 0.045, 0.04);
    this.hemi.intensity = 0.38;

    this.keySpot = new SpotLight("key", new Vector3(0, 6.8, 2.2), new Vector3(0, 1, -3.1).subtract(new Vector3(0, 6.8, 2.2)).normalize(), 0.72, 1.6, scene);
    this.keySpot.diffuse = new Color3(0.92, 0.88, 0.78);
    this.keySpot.intensity = 55;
    this.keySpot.shadowMinZ = 2; this.keySpot.shadowMaxZ = 16;
    this.shadowGen = new ShadowGenerator(1024, this.keySpot);
    this.shadowGen.useBlurExponentialShadowMap = true;
    this.shadowGen.blurKernel = 24;
    this.shadowGen.setDarkness(0.5);

    const runeLight = new PointLight("rune", new Vector3(0, 1.5, 0.6), scene);
    runeLight.diffuse = new Color3(0.62, 0.9, 0.3);
    runeLight.intensity = 2.2; runeLight.range = 8;

    const moonLight = new DirectionalLight("moonDir", new Vector3(0.15, -0.5, 1), scene);
    moonLight.diffuse = new Color3(0.55, 0.16, 0.12);
    moonLight.intensity = 0.55;

    /* ---- chamber ---- */
    const stoneTex = this.texFromCanvas(stoneCanvas("chamber"), "stone");
    stoneTex.uScale = 3; stoneTex.vScale = 2;
    const stoneMat = this.stdMat("stone", stoneTex, "#93a5a8");
    const floorTex = this.texFromCanvas(stoneCanvas("floor", 512, 512, 4), "floor");
    floorTex.uScale = 7; floorTex.vScale = 7;
    const floorMat = this.stdMat("floor", floorTex, "#7e8b8d");

    const floor = CreateGround("floor", { width: 34, height: 34 }, scene);
    floor.position.y = -1.2; floor.material = floorMat; floor.receiveShadows = true;

    const backWall = CreatePlane("backWall", { width: 24, height: 11 }, scene);
    backWall.position = new Vector3(0, 3.2, -6.2); backWall.material = stoneMat; backWall.receiveShadows = true;
    for (const dir of [-1, 1]) {
      const side = CreatePlane("sideWall", { width: 18, height: 11 }, scene);
      side.position = new Vector3(dir * 8.2, 3.2, 0);
      side.rotation.y = dir < 0 ? Math.PI / 2 : -Math.PI / 2;
      side.material = stoneMat; side.receiveShadows = true;
    }
    const ceil = CreatePlane("ceil", { width: 24, height: 18 }, scene);
    ceil.position = new Vector3(0, 6.9, 0); ceil.rotation.x = Math.PI / 2;
    ceil.material = this.stdMat("ceil", null, "#12100e");

    // beams + hanging chains
    const beamMat = this.stdMat("beam", null, "#1c1712");
    const chainMat = this.stdMat("chain", null, "#3c4144", 0.45);
    for (const z of [-4.2, -1.4, 1.6]) {
      const beam = CreateBox("beam", { width: 17, height: 0.32, depth: 0.4 }, scene);
      beam.position = new Vector3(0, 6.55, z); beam.material = beamMat;
    }
    for (const [cx, cz] of [[-2.6, -4.2], [2.9, -4.2], [-3.4, -1.4]] as const) {
      for (let i = 0; i < 8; i++) {
        const link = CreateTorus("link", { diameter: 0.22, thickness: 0.045, tessellation: 12 }, scene);
        link.position = new Vector3(cx, 6.4 - i * 0.24, cz);
        link.rotation = new Vector3(i % 2 ? Math.PI / 2 : 0, i % 2 ? 0 : Math.PI / 2, 0);
        link.material = chainMat;
      }
      const hook = CreateTorus("hook", { diameter: 0.4, thickness: 0.05, tessellation: 16 }, scene);
      hook.position = new Vector3(cx, 4.35, cz); hook.material = chainMat;
    }

    // painted chamber backdrop — the generated plate does the heavy lifting
    if (CHAMBER_URL) {
      const chamberTex = new Texture(CHAMBER_URL, scene);
      const chamberMat = new StandardMaterial("chamberBackdrop", scene);
      chamberMat.diffuseTexture = chamberTex;
      chamberMat.diffuseColor = new Color3(0.8, 0.83, 0.8);
      chamberMat.disableLighting = true;
      const backdrop = CreatePlane("chamberBackdrop", { width: 25, height: 12.5 }, scene);
      backdrop.position = new Vector3(0, 3.1, -6.15);
      backdrop.material = chamberMat;
      backdrop.isPickable = false;
    }

    // depth banners either side of the arch
    for (const dir of [-1, 1]) {
      const bm = new StandardMaterial("banner" + dir, scene);
      bm.emissiveColor = new Color3(0.7, 0.7, 0.7);
      bm.backFaceCulling = false;
      this.bannerMats.push(bm);
      const banner = CreatePlane("banner", { width: 2.5, height: 1.25 }, scene);
      banner.position = new Vector3(dir * 4.1, 3.6, -6.05);
      banner.rotation.y = dir * -0.12;
      banner.material = bm;
    }

    // pillars + torches
    const pillarTex = this.texFromCanvas(stoneCanvas("pillar", 512, 512, 10), "pillarTex");
    pillarTex.uScale = 1; pillarTex.vScale = 3;
    const pillarMat = this.stdMat("pillar", pillarTex, "#6d7a7c");
    const flameTex = this.texFromCanvas(flameCanvas(), "flame");
    this.flameTexCache = flameTex;
    for (const dir of [-1, 1]) {
      const px = dir * 3.7, pz = -2.3;
      const pillar = CreateCylinder("pillar", { diameter: 0.85, height: 7.6, tessellation: 16 }, scene);
      pillar.position = new Vector3(px, 2.2, pz); pillar.material = pillarMat; pillar.receiveShadows = true;
      const cap = CreateBox("capital", { width: 1.25, height: 0.4, depth: 1.25 }, scene);
      cap.position = new Vector3(px, 5.2, pz); cap.material = pillarMat;
      const base = CreateBox("pBase", { width: 1.3, height: 0.5, depth: 1.3 }, scene);
      base.position = new Vector3(px, -0.95, pz); base.material = pillarMat;
      // torch bracket + flame + light
      const stick = CreateCylinder("torchStick", { diameter: 0.09, height: 0.9, tessellation: 8 }, scene);
      stick.position = new Vector3(px - dir * 0.28, 2.55, pz + 0.42);
      stick.rotation.z = dir * 0.5;
      stick.material = this.stdMat("torchWood", null, "#2a1d12");
      const flame = this.flameMesh("torchFlame", 0.62, 0.95, new Vector3(px - dir * 0.45, 3.14, pz + 0.5), flameTex, dir);
      void flame;
      const pl = new PointLight("torchLight" + dir, new Vector3(px - dir * 0.45, 3.2, pz + 0.7), scene);
      pl.diffuse = new Color3(1, 0.55, 0.22);
      pl.intensity = 9; pl.range = 13;
      this.torchLights.push(pl);
      this.embers(new Vector3(px - dir * 0.45, 3.1, pz + 0.5), 60, new Color4(1, 0.55, 0.18, 1), 0.35);
    }

    /* ---- the table ---- */
    const tableMat = this.stdMat("tableStone", stoneTex, "#978a6d", 0.85);
    const table = CreateBox("table", { width: 8.8, height: 0.36, depth: 4.9 }, scene);
    table.position = new Vector3(0, -0.18, 0.45);
    table.material = tableMat; table.receiveShadows = true; this.shadowGen.addShadowCaster(table, false);
    const rimMat = this.stdMat("tableRim", null, "#2c2820", 0.75);
    for (const dir of [-1, 1]) {
      const rim = CreateBox("rim", { width: 8.85, height: 0.12, depth: 0.16 }, scene);
      rim.position = new Vector3(0, 0.02, 0.45 + dir * 2.42); rim.material = rimMat;
      const rim2 = CreateBox("rim2", { width: 0.16, height: 0.12, depth: 4.9 }, scene);
      rim2.position = new Vector3(dir * 4.37, 0.02, 0.45); rim2.material = rimMat;
    }
    for (const [lx, lz] of [[-4, -1.4], [4, -1.4], [-4, 2.4], [4, 2.4]] as const) {
      const leg = CreateBox("tableLeg", { width: 0.5, height: 1.1, depth: 0.5 }, scene);
      leg.position = new Vector3(lx, -0.85, lz); leg.material = tableMat;
    }
    const runeTex = this.texFromCanvas(tableTopCanvas(), "runeTable");
    this.runeMat = new StandardMaterial("runeTop", scene);
    this.runeMat.diffuseTexture = runeTex; this.runeMat.emissiveTexture = runeTex;
    this.runeMat.emissiveColor = new Color3(0.42, 0.42, 0.42);
    const runePlane = CreatePlane("runePlane", { width: 8.5, height: 4.6 }, scene);
    runePlane.position = new Vector3(0, 0.012, 0.45);
    runePlane.rotation.x = -Math.PI / 2;
    runePlane.material = this.runeMat; runePlane.receiveShadows = true;

    // enemy dais + steps
    const dais = CreateCylinder("dais", { diameter: 4.6, height: 0.56, tessellation: 28 }, scene);
    dais.position = new Vector3(0, -0.92, -3.05); dais.material = pillarMat; dais.receiveShadows = true;
    const step1 = CreateBox("step", { width: 3.4, height: 0.28, depth: 0.7 }, scene);
    step1.position = new Vector3(0, -1.05, -1.55); step1.material = pillarMat; step1.receiveShadows = true;
    const step2 = CreateBox("step2", { width: 2.6, height: 0.28, depth: 0.6 }, scene);
    step2.position = new Vector3(0, -0.8, -1.95); step2.material = pillarMat; step2.receiveShadows = true;

    /* ---- piles (deck / discard) ---- */
    const pileMat = this.stdMat("pileEdge", null, "#cfc39e", 0.9);
    this.deckPile = CreateBox("deckPile", { width: 1.18, height: 0.3, depth: 1.66 }, scene);
    this.deckPile.position = new Vector3(DECK_POS.x, 0.15, DECK_POS.z);
    this.deckPile.rotation.y = 0.12;
    this.deckPile.material = pileMat; this.shadowGen.addShadowCaster(this.deckPile, false);
    this.deckTop = this.cardTopPlane("deckTop", DECK_POS.clone());
    this.discardPile = CreateBox("discardPile", { width: 1.18, height: 0.12, depth: 1.66 }, scene);
    this.discardPile.position = new Vector3(DISCARD_POS.x, 0.06, DISCARD_POS.z);
    this.discardPile.rotation.y = -0.18;
    this.discardPile.material = pileMat; this.shadowGen.addShadowCaster(this.discardPile, false);
    this.discardTop = this.cardTopPlane("discardTop", DISCARD_POS.clone());
    this.discardTop.rotation.z = 0.2;

    /* ---- table dressing: skull, bones, candles, coins, fallen cards ---- */
    this.dressTable(flameTex);

    /* ---- intent sprite above the enemy ---- */
    this.intentMat = new StandardMaterial("intent", scene);
    this.intentMat.emissiveColor = new Color3(0.9, 0.9, 0.9);
    this.intentMat.transparencyMode = StandardMaterial.MATERIAL_ALPHABLEND;
    this.intentMat.backFaceCulling = false;
    this.intentMesh = CreatePlane("intent", { width: 1.7, height: 0.85 }, scene);
    this.orientationBillboard(this.intentMesh);
    this.intentMesh.position = new Vector3(0, 4.4, -3.05);
    this.intentMesh.material = this.intentMat;

    // drifting tomb dust
    this.dust();

    this.bindPointer(canvas);
    scene.registerBeforeRender(() => this.onBeforeRender(scene.getEngine().getDeltaTime()));
  }

  /* ---------------- small builders ---------------- */

  private texFromCanvas(c: HTMLCanvasElement, key: string): Texture {
    void key;
    const t = new Texture(c.toDataURL(), this.scene, { invertY: true });
    t.hasAlpha = true;
    return t;
  }

  private stdMat(name: string, tex: Texture | null, tint: string, rough = 0.95): StandardMaterial {
    const m = new StandardMaterial(name, this.scene);
    if (tex) { m.diffuseTexture = tex; }
    m.diffuseColor = Color3.FromHexString(tint);
    m.roughness = rough;
    m.specularColor = new Color3(0.06, 0.06, 0.06);
    return m;
  }

  private orientationBillboard(mesh: Mesh): void {
    mesh.billboardMode = Mesh.BILLBOARDMODE_ALL;
  }

  private flameMesh(name: string, w: number, h: number, pos: Vector3, tex: Texture, phaseSeed: number): Mesh {
    const mat = new StandardMaterial(name + "Mat", this.scene);
    mat.diffuseTexture = tex; mat.emissiveTexture = tex;
    mat.emissiveColor = new Color3(1.5, 1.1, 0.75);
    mat.transparencyMode = StandardMaterial.MATERIAL_ALPHABLEND;
    mat.backFaceCulling = false;
    const f = CreatePlane(name, { width: w, height: h }, this.scene);
    this.orientationBillboard(f);
    f.position = pos.clone();
    f.material = mat;
    f.isPickable = false;
    this.flames.push({ mesh: f, phase: phaseSeed * 3.7 + Math.random(), base: 1 });
    return f;
  }

  private cardTopPlane(name: string, pos: Vector3): Mesh {
    const mat = new StandardMaterial(name + "Mat", this.scene);
    mat.diffuseTexture = this.backTex; mat.emissiveTexture = this.backTex;
    mat.emissiveColor = new Color3(0.38, 0.38, 0.38);
    const p = CreatePlane(name, { width: 1.12, height: 1.58 }, this.scene);
    p.position = new Vector3(pos.x, 0.34, pos.z);
    p.rotation.x = -Math.PI / 2 + 0.04;
    p.rotation.z = 0.12;
    p.material = mat;
    p.isPickable = false;
    return p;
  }

  private dressTable(flameTex: Texture): void {
    const scene = this.scene;
    const boneMat = this.stdMat("propBone", null, "#cbbd97", 0.9);
    const waxMat = this.stdMat("propWax", null, "#d8cfb2", 0.85);
    const ironMat = this.stdMat("propIron", null, "#2c3033", 0.6);
    const goldMat = this.stdMat("propGold", null, "#6d5a24", 0.5);
    // candle clusters at both front corners of the table
    for (const dir of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const cx = dir * 3.95 + (i - 1) * 0.22, cz = 2.5 + (i % 2) * 0.18 - 0.1;
        const hgt = 0.3 + ((i * 37) % 3) * 0.16;
        const candle = CreateCylinder("candle", { diameter: 0.11, height: hgt, tessellation: 10 }, scene);
        candle.position = new Vector3(cx, hgt / 2, cz);
        candle.material = waxMat; this.shadowGen.addShadowCaster(candle, false);
        this.flameMesh("candleFlame", 0.16, 0.26, new Vector3(cx, hgt + 0.12, cz), flameTex, dir + i);
      }
    }
    // fallen cards from some previous, finished game
    for (let i = 0; i < 3; i++) {
      const mat = new StandardMaterial("fallenMat", scene);
      mat.diffuseTexture = this.backTex; mat.emissiveTexture = this.backTex;
      mat.emissiveColor = new Color3(0.35, 0.35, 0.35);
      const fc = CreatePlane("fallenCard", { width: 1.02, height: 1.44 }, scene);
      fc.position = new Vector3(-2.4 + i * 2.3, 0.03 + i * 0.004, -1.35 + (i % 2) * 0.3);
      fc.rotation.x = -Math.PI / 2;
      fc.rotation.z = 0.4 + i * 0.9;
      fc.material = mat;
      fc.isPickable = false;
    }
  }

  private embers(pos: Vector3, cap: number, col: Color4, power: number): void {
    const ps = new ParticleSystem("embers", cap, this.scene);
    ps.particleTexture = this.dotTex;
    ps.emitter = pos.clone();
    ps.minEmitBox = new Vector3(-0.12, 0, -0.12);
    ps.maxEmitBox = new Vector3(0.12, 0.25, 0.12);
    ps.color1 = col; ps.color2 = new Color4(1, 0.75, 0.3, 0.8);
    ps.colorDead = new Color4(0.3, 0.05, 0.01, 0);
    ps.minSize = 0.03; ps.maxSize = 0.1;
    ps.minLifeTime = 0.8; ps.maxLifeTime = 2.2;
    ps.emitRate = 14;
    ps.minEmitPower = power * 0.4; ps.maxEmitPower = power;
    ps.direction1 = new Vector3(-0.25, 0.8, -0.25);
    ps.direction2 = new Vector3(0.25, 1.6, 0.25);
    ps.gravity = new Vector3(0.05, 0.25, 0);
    ps.isAnimationSheetEnabled = false;
    ps.start();
  }

  private dust(): void {
    const ps = new ParticleSystem("dust", 220, this.scene);
    ps.particleTexture = this.dotTex;
    ps.emitter = new Vector3(0, 1.6, -1);
    ps.minEmitBox = new Vector3(-5, -1, -4);
    ps.maxEmitBox = new Vector3(5, 2.6, 5);
    ps.color1 = new Color4(0.55, 0.6, 0.5, 0.32);
    ps.color2 = new Color4(0.4, 0.45, 0.38, 0.2);
    ps.colorDead = new Color4(0.2, 0.22, 0.18, 0);
    ps.minSize = 0.02; ps.maxSize = 0.07;
    ps.minLifeTime = 4; ps.maxLifeTime = 9;
    ps.emitRate = 16;
    ps.minEmitPower = 0.02; ps.maxEmitPower = 0.09;
    ps.direction1 = new Vector3(-0.4, -0.3, -0.4);
    ps.direction2 = new Vector3(0.4, 0.15, 0.4);
    ps.start();
  }

  /* ---------------- public API ---------------- */

  static create(canvas: HTMLCanvasElement, cb: TableCallbacks): TableScene {
    return new TableScene(canvas, cb);
  }

  run(): void {
    this.engine.runRenderLoop(() => {
      this.scene.render();
    });
  }

  resize(): void { this.engine.resize(); }

  setDepth(placeEn: string, depth: string, isBoss: boolean): void {
    const tex = this.texFromCanvas(bannerCanvas(placeEn, depth), "banner-" + placeEn);
    for (const m of this.bannerMats) {
      m.diffuseTexture = tex; m.emissiveTexture = tex;
    }
    if (this.bannerTex) this.bannerTex.dispose();
    this.bannerTex = tex;
    // mood shifts with the depths
    this.keySpot.diffuse = isBoss ? new Color3(1, 0.62, 0.52) : new Color3(0.92, 0.88, 0.78);
    this.keySpot.intensity = isBoss ? 90 : 55;
    this.hemi.intensity = isBoss ? 0.3 : 0.38;
  }

  setPiles(drawCount: number, discardCount: number): void {
    const dh = 0.1 + Math.min(0.5, drawCount * 0.02);
    this.deckPile.scaling.y = dh / 0.3;
    this.deckPile.position.y = dh / 2;
    this.deckTop.position.y = dh + 0.03;
    const ch = 0.04 + Math.min(0.4, discardCount * 0.012);
    this.discardPile.scaling.y = ch / 0.12;
    this.discardPile.position.y = ch / 2;
    this.discardTop.position.y = ch + 0.02;
    this.deckTop.isVisible = drawCount > 0;
    this.discardTop.isVisible = discardCount > 0;
  }

  /* ---------------- cards ---------------- */

  private faceTexture(defId: string): Texture {
    let t = this.faceTexCache.get(defId);
    if (!t) {
      t = this.texFromCanvas(cardFaceCanvas(cardDef(defId)), "face-" + defId);
      this.faceTexCache.set(defId, t);
    }
    return t;
  }

  private createCardMesh(inst: CardInstance): CardMesh {
    const scene = this.scene;
    const def = cardDef(inst.defId);
    const root = new TransformNode("card_" + inst.uid, scene);
    root.position = DECK_POS.clone();
    const flip = new TransformNode("flip", scene);
    flip.parent = root;
    flip.rotation.y = Math.PI;
    const mats: StandardMaterial[] = [];

    const edgeMat = new StandardMaterial("edge" + inst.uid, scene);
    edgeMat.diffuseColor = Color3.FromHexString("#c9bd9c");
    edgeMat.roughness = 0.85;
    mats.push(edgeMat);
    const body = CreateBox("cardBody", { width: 1.04, height: 1.46, depth: 0.035 }, scene);
    body.parent = flip; body.material = edgeMat; this.shadowGen.addShadowCaster(body, false);

    const faceTex = this.faceTexture(inst.defId);
    const faceMat = new StandardMaterial("face" + inst.uid, scene);
    faceMat.diffuseTexture = faceTex; faceMat.emissiveTexture = faceTex;
    faceMat.emissiveColor = new Color3(0.48, 0.48, 0.48);
    faceMat.specularColor = new Color3(0.12, 0.12, 0.1);
    mats.push(faceMat);
    const front = CreatePlane("cardFront", { width: 1.0, height: 1.42 }, scene);
    front.parent = flip; front.position = new Vector3(0, 0, 0.02); front.material = faceMat;

    const backMat = new StandardMaterial("back" + inst.uid, scene);
    backMat.diffuseTexture = this.backTex; backMat.emissiveTexture = this.backTex;
    backMat.emissiveColor = new Color3(0.4, 0.4, 0.4);
    mats.push(backMat);
    const back = CreatePlane("cardBack", { width: 1.0, height: 1.42 }, scene);
    back.parent = flip; back.position = new Vector3(0, 0, -0.02); back.rotation.y = Math.PI; back.material = backMat;

    for (const m of [body, front, back]) m.metadata = { uid: inst.uid, defId: inst.defId };
    void def;
    const cm: CardMesh = { uid: inst.uid, defId: inst.defId, root, flip, mats };
    root.rotation = new Vector3(-Math.PI / 2 + 0.3, 0, 0.25);
    return cm;
  }

  private disposeCard(cm: CardMesh): void {
    cm.root.getChildMeshes(false).forEach((m) => {
      try { this.shadowGen.removeShadowCaster(m); } catch { /* already gone */ }
      m.dispose(false, false);
    });
    cm.mats.forEach((m) => m.dispose());
    cm.root.dispose();
    this.cardMeshes.delete(cm.uid);
  }

  private slotFor(index: number, count: number): { pos: Vector3; rotX: number; rotZ: number; lift: number } {
    const center = (count - 1) / 2;
    const spacing = count <= 1 ? 0 : Math.min(1.08, 6.6 / (count - 1));
    const off = index - center;
    const t = count > 0 ? Math.abs(off) / Math.max(1, center) : 0;
    return {
      pos: new Vector3(off * spacing, 0.1 + t * 0.05, 1.12 + t * 0.22),
      rotX: -1.1 + t * 0.08,
      rotZ: -off * 0.055,
      lift: t,
    };
  }

  private tweenCard(cm: CardMesh, toPos: Vector3, rotX: number, rotZ: number, scale: number, dur: number, flipTo?: number, delay = 0): Promise<void> {
    const fromPos = cm.root.position.clone();
    const fromRotX = cm.root.rotation.x, fromRotZ = cm.root.rotation.z;
    const fromScale = cm.root.scaling.x;
    const fromFlip = cm.flip.rotation.y;
    return this.tweens.add(dur, (k) => {
      cm.root.position = Vector3.Lerp(fromPos, toPos, k);
      cm.root.rotation.x = fromRotX + (rotX - fromRotX) * k;
      cm.root.rotation.z = fromRotZ + (rotZ - fromRotZ) * k;
      const s = fromScale + (scale - fromScale) * k;
      cm.root.scaling = new Vector3(s, s, s);
      if (flipTo !== undefined) cm.flip.rotation.y = fromFlip + (flipTo - fromFlip) * k;
    }, { ease: easeOutCubic, delay, tag: "card:" + cm.uid });
  }

  private layoutHand(animate = true): void {
    const order = this.handOrder.filter((uid) => !this.leaving.has(uid));
    order.forEach((uid, i) => {
      const cm = this.cardMeshes.get(uid);
      if (!cm) return;
      const slot = this.slotFor(i, order.length);
      let { pos } = slot;
      let rotX = slot.rotX;
      let scale = 0.92;
      if (uid === this.hoverUid) { pos = pos.add(new Vector3(0, 0.62, -0.22)); rotX = -0.82; scale = 1.06; }
      else if (uid === this.selectedUid) { pos = pos.add(new Vector3(0, 0.34, -0.1)); rotX = -0.94; scale = 1.0; }
      if (animate) void this.tweenCard(cm, pos, rotX, slot.rotZ, scale, 260);
      else {
        cm.root.position = pos; cm.root.rotation.x = rotX; cm.root.rotation.z = slot.rotZ;
        cm.root.scaling = new Vector3(scale, scale, scale);
      }
    });
  }

  /** Reconcile 3D hand with engine hand. New cards fly in from the deck. */
  syncHand(instances: CardInstance[], opts?: { fromDeck?: boolean; instant?: boolean }): void {
    const wanted = new Set(instances.map((c) => c.uid));
    for (const [uid, cm] of [...this.cardMeshes.entries()]) {
      if (!wanted.has(uid) && !this.leaving.has(uid)) this.disposeCard(cm);
    }
    this.handOrder = instances.map((c) => c.uid);
    let stagger = 0;
    for (const inst of instances) {
      if (!this.cardMeshes.has(inst.uid)) {
        const cm = this.createCardMesh(inst);
        this.cardMeshes.set(inst.uid, cm);
        if (opts?.fromDeck && !opts?.instant) {
          const idx = this.handOrder.indexOf(inst.uid);
          const slot = this.slotFor(idx, instances.length);
          void this.tweenCard(cm, slot.pos, slot.rotX, slot.rotZ, 0.92, 540, 0, stagger * 90);
          stagger++;
        }
      }
    }
    if (opts?.instant) this.layoutHand(false);
    else if (!opts?.fromDeck) this.layoutHand(true);
    else {
      // cards already held glide to their (possibly new) slots
      const held = this.handOrder.filter((uid) => this.cardMeshes.has(uid));
      held.forEach((uid, i) => {
        if (stagger > 0 && this.handOrder.indexOf(uid) >= instances.length - stagger) return;
        const cm = this.cardMeshes.get(uid)!;
        const slot = this.slotFor(i, held.length);
        if (uid === this.selectedUid) void this.tweenCard(cm, slot.pos.add(new Vector3(0, 0.34, -0.1)), -0.94, slot.rotZ, 1.0, 300);
        else void this.tweenCard(cm, slot.pos, slot.rotX, slot.rotZ, 0.92, 300);
      });
    }
  }

  setSelected(uid: number | null): void {
    this.selectedUid = uid;
    this.layoutHand(true);
  }

  setHover(uid: number | null): void {
    if (this.hoverUid === uid) return;
    this.hoverUid = uid;
    this.layoutHand(true);
  }

  async playCardAnim(uid: number, exhaust: boolean): Promise<void> {
    const cm = this.cardMeshes.get(uid);
    if (!cm) return;
    this.leaving.add(uid);
    this.handOrder = this.handOrder.filter((u) => u !== uid);
    this.layoutHand(true);
    const def = cardDef(cm.defId);
    await this.tweenCard(cm, PLAY_POS, -0.55, 0, 1.28, 430, 0);
    this.burst(PLAY_POS.clone().add(new Vector3(0, 0.2, 0)), def.accent, 46, 1.1);
    await this.tweens.delay(210);
    if (exhaust) {
      const from = cm.root.position.clone();
      await this.tweens.add(480, (k) => {
        cm.root.position = from.add(new Vector3(0, k * 0.9, 0));
        const s = 1.28 * (1 - k * 0.75);
        cm.root.scaling = new Vector3(s, s, s);
        cm.flip.rotation.y = k * Math.PI * 2;
      }, { ease: easeInOut });
      this.burst(cm.root.position.clone(), def.accent, 30, 0.7);
    } else {
      await this.tweenCard(cm, DISCARD_POS.clone().add(new Vector3(0, 0.25, 0)), -Math.PI / 2 + 0.25, 0.3, 0.92, 460, Math.PI);
    }
    this.leaving.delete(uid);
    this.disposeCard(cm);
    this.layoutHand(true);
  }

  async discardHandAnim(uids: number[]): Promise<void> {
    const jobs: Promise<void>[] = [];
    uids.forEach((uid, i) => {
      const cm = this.cardMeshes.get(uid);
      if (!cm) return;
      this.leaving.add(uid);
      const target = DISCARD_POS.clone().add(new Vector3((i % 3 - 1) * 0.12, 0.16 + i * 0.012, (i % 2) * 0.1));
      jobs.push(this.tweenCard(cm, target, -Math.PI / 2 + 0.25, 0.25 + i * 0.05, 0.92, 420, Math.PI, i * 45));
    });
    this.handOrder = [];
    await Promise.all(jobs);
    for (const uid of uids) {
      const cm = this.cardMeshes.get(uid);
      this.leaving.delete(uid);
      if (cm) this.disposeCard(cm);
    }
  }

  clearHandInstant(): void {
    for (const cm of [...this.cardMeshes.values()]) this.disposeCard(cm);
    this.handOrder = [];
    this.leaving.clear();
  }

  /* ---------------- enemy (illustrated sprite presenter) ----------------
     One procedural state machine owns the enemy transform every frame —
     idle breathing, hit knockback+flash, attack lunge and death dissolve
     can never fight each other the way stacked tweens did. */

  async spawnEnemy(def: EnemyDef): Promise<void> {
    this.disposeEnemy();
    this.enemyDef = def;
    const group = new TransformNode("enemy_" + def.id, this.scene);
    group.position = new Vector3(ENEMY_POS.x, ENEMY_POS.y, ENEMY_POS.z);
    this.enemyGroup = group;

    const planeH = ENEMY_HEIGHTS[def.archetype] ?? 3.7;
    this.enemyPlaneH = planeH;
    this.enemyAccent = Color3.FromHexString(def.accent);

    // summoning ring + soft blob shadow grounding the apparition
    const ringMat = new StandardMaterial("enemyRing_" + def.id, this.scene);
    ringMat.diffuseColor = new Color3(0.04, 0.04, 0.04);
    ringMat.emissiveColor = new Color3(this.enemyAccent.r * 0.55, this.enemyAccent.g * 0.55, this.enemyAccent.b * 0.55);
    ringMat.disableLighting = true;
    this.enemyRingMat = ringMat;
    const ring = CreateTorus("enemyRing", { diameter: planeH * 0.92, thickness: 0.035, tessellation: 40 }, this.scene);
    ring.parent = group;
    ring.position = new Vector3(0, 0.05, 0);
    ring.rotation.x = Math.PI / 2;
    ring.material = ringMat;
    ring.isPickable = false;

    const blobMat = new StandardMaterial("enemyBlob", this.scene);
    blobMat.diffuseTexture = this.dotTex;
    blobMat.diffuseColor = new Color3(0, 0, 0);
    blobMat.transparencyMode = StandardMaterial.MATERIAL_ALPHABLEND;
    blobMat.disableLighting = true;
    const blob = CreatePlane("enemyBlob", { width: planeH * 0.85, height: planeH * 0.38 }, this.scene);
    blob.parent = group;
    blob.position = new Vector3(0, 0.03, 0.1);
    blob.rotation.x = -Math.PI / 2;
    blob.material = blobMat;
    blob.isPickable = false;

    // braziers flanking the dais
    const flameTexShared = this.flameTexCache;
    for (const dir of [-1, 1]) {
      const stand = CreateCylinder("brazier", { diameter: 0.1, height: 0.55, tessellation: 8 }, this.scene);
      stand.parent = group;
      stand.position = new Vector3(dir * planeH * 0.46, 0.27, 0.35);
      stand.material = this.stdMat("brazierMetal" + def.id + dir, null, "#14161a", 0.6);
      stand.isPickable = false;
      this.flameMesh("daisFlame_" + def.id + "_" + dir, 0.34, 0.55,
        new Vector3(ENEMY_POS.x + dir * planeH * 0.46, ENEMY_POS.y + 0.78, ENEMY_POS.z + 0.35), flameTexShared, dir + planeH);
      const bowl = CreateCylinder("brazierBowl", { diameter: 0.34, diameterTop: 0.42, height: 0.12, tessellation: 10 }, this.scene);
      bowl.parent = group;
      bowl.position = new Vector3(dir * planeH * 0.46, 0.58, 0.35);
      bowl.material = stand.material as StandardMaterial;
      bowl.isPickable = false;
    }

    // the illustrated horror itself
    const mat = new StandardMaterial("enemySprite_" + def.id, this.scene);
    const imgUrl = getEnemyImageURL(def.archetype);
    const maskCanvas = getEnemyMaskCanvas(def.archetype);
    if (imgUrl && maskCanvas) {
      mat.diffuseTexture = new Texture(imgUrl, this.scene);
      const maskTex = this.texFromCanvas(maskCanvas, "enemyMask-" + def.archetype);
      this.enemyTex = maskTex;
      mat.opacityTexture = maskTex;
    } else {
      mat.diffuseColor = new Color3(this.enemyAccent.r * 0.6, this.enemyAccent.g * 0.6, this.enemyAccent.b * 0.6);
      mat.emissiveColor = new Color3(this.enemyAccent.r * 0.4, this.enemyAccent.g * 0.4, this.enemyAccent.b * 0.4);
    }
    mat.disableLighting = true;
    mat.transparencyMode = StandardMaterial.MATERIAL_ALPHABLEND;
    mat.backFaceCulling = false;
    this.enemyMat = mat;
    const sprite = CreatePlane("enemySprite", { width: planeH, height: planeH }, this.scene);
    sprite.parent = group;
    sprite.position = new Vector3(0, planeH / 2 - planeH * 0.04, 0);
    sprite.material = mat;
    sprite.metadata = { enemy: true };
    this.enemySprite = sprite;

    this.enemyState = "spawning";
    this.enemyStateT = 0;
    this.enemyStateDur = 0.95;
    this.enemyFlash = 0;
    this.enemyRingBoost = 0;

    this.intentMesh.isVisible = true;
    this.updateIntentPosition();
    const isBoss = !!def.boss;
    this.camRadius = isBoss ? 9.8 : 8.2;
    this.camTargetY = isBoss ? 1.4 : 0.85;
    this.burst(new Vector3(ENEMY_POS.x, ENEMY_POS.y + 0.4, ENEMY_POS.z + 0.3), def.accent, 60, 1.4);
    await this.tweens.delay(950);
    if (this.enemyGroup !== group) return;
    if (this.enemyState === "spawning") { this.enemyState = "idle"; this.enemyStateT = 0; }
  }

  private updateIntentPosition(): void {
    this.intentMesh.position = new Vector3(ENEMY_POS.x + this.enemyPlaneH * 0.58, ENEMY_POS.y + this.enemyPlaneH * 0.92, ENEMY_POS.z + 0.35);
  }

  setIntent(label: string, accent: string): void {
    const tex = this.texFromCanvas(intentCanvas(label, accent), "intent-" + label);
    if (this.intentTex) this.intentTex.dispose();
    this.intentTex = tex;
    this.intentMat.diffuseTexture = tex;
    this.intentMat.emissiveTexture = tex;
    this.intentMesh.isVisible = true;
    void this.tweens.add(320, (k) => {
      const v = 0.6 + 0.4 * k + Math.sin(k * Math.PI) * 0.22;
      this.intentMesh.scaling = new Vector3(v, v, v);
    }, { tag: "intent" });
  }

  /** per-frame procedural animation — the ONLY writer of enemy transforms */
  private updateEnemy(dtSec: number): void {
    const group = this.enemyGroup;
    if (!group || this.enemyState === "none") return;
    this.enemyStateT += dtSec;
    const k = this.enemyStateDur > 0 ? Math.min(1, this.enemyStateT / this.enemyStateDur) : 1;
    const arche = this.enemyDef?.archetype ?? "";
    const floatAmp = FLOATY[arche] ?? 0.055;
    let x = ENEMY_POS.x, y = ENEMY_POS.y, z = ENEMY_POS.z;
    let rx = 0, rz = 0, scale = 1, alpha = 1;
    const toIdle = () => { this.enemyState = "idle"; this.enemyStateT = 0; this.enemyStateDur = 0; };
    switch (this.enemyState) {
      case "spawning": {
        const e = Math.min(1.12, easeOutBack(k));
        y = ENEMY_POS.y - 1.3 * (1 - e);
        alpha = Math.min(1, k * 1.5);
        scale = 0.92 + 0.08 * e;
        if (k >= 1) toIdle();
        break;
      }
      case "idle": {
        y += Math.sin(this.time * 1.25) * floatAmp;
        rz = Math.sin(this.time * 0.8) * 0.018;
        scale = 1 + Math.sin(this.time * 1.55) * 0.013;
        break;
      }
      case "attack": {
        let e: number;
        if (k < 0.38) { e = easeOutCubic(k / 0.38); z += 1.2 * e; y -= 0.14 * e; rx = 0.12 * e; }
        else { e = easeInOut((k - 0.38) / 0.62); z += 1.2 * (1 - e); y -= 0.14 * (1 - e) + Math.sin(this.time * 1.25) * floatAmp * 0.3; rx = 0.12 * (1 - e); }
        scale = 1 + Math.sin(k * Math.PI) * 0.05;
        if (k >= 1) toIdle();
        break;
      }
      case "hit": {
        const sn = Math.sin(k * Math.PI);
        z -= 0.3 * sn;
        x += Math.sin(k * 34) * 0.05 * (1 - k);
        rz = 0.045 * sn;
        scale = 1 + 0.03 * sn;
        if (k >= 1) toIdle();
        break;
      }
      case "block": {
        scale = 1 + 0.055 * Math.sin(k * Math.PI);
        this.enemyRingBoost = Math.sin(k * Math.PI);
        if (k >= 1) toIdle();
        break;
      }
      case "dying": {
        const e = easeInOut(k);
        rx = -1.12 * e;
        y -= 0.55 * e;
        alpha = 1 - e;
        scale = 1 - 0.05 * e;
        if (k >= 1) { this.enemyState = "none"; group.isVisible = false; }
        break;
      }
      default: break;
    }
    group.position.set(x, y, z);
    group.rotation.x = rx;
    group.rotation.z = rz;
    group.rotation.y = -this.smYaw * 0.55;
    group.scaling.set(scale, scale, scale);
    if (this.enemyMat) {
      this.enemyMat.alpha = alpha;
      this.enemyFlash = Math.max(0, this.enemyFlash - dtSec * 2.6);
      const f = this.enemyFlash;
      const fade = this.enemyState === "dying" ? Math.max(0, 1 - (1 - alpha) * 1.4) : alpha < 1 ? Math.max(0.25, alpha) : 1;
      this.enemyMat.diffuseColor.set((1 + f * 1.3) * fade, (1 + f * 0.5) * fade, (1 + f * 0.4) * fade);
    }
    if (this.enemyRingMat) {
      this.enemyRingBoost = Math.max(0, this.enemyRingBoost - dtSec * 1.8);
      const pulse = 0.5 + 0.18 * Math.sin(this.time * 2.1) + this.enemyRingBoost * 1.3;
      this.enemyRingMat.emissiveColor.set(
        this.enemyAccent.r * pulse, this.enemyAccent.g * pulse, this.enemyAccent.b * pulse,
      );
    }
  }

  async enemyHitAnim(blocked: boolean): Promise<void> {
    const group = this.enemyGroup;
    if (!group || this.enemyState === "dying" || this.enemyState === "none") return;
    this.shake = Math.max(this.shake, blocked ? 0.03 : 0.07);
    this.enemyState = "hit"; this.enemyStateT = 0; this.enemyStateDur = 0.3;
    this.enemyFlash = 1;
    this.burst(this.enemyWorldPos(), blocked ? "#9fb4b8" : "#ff4438", blocked ? 26 : 44, blocked ? 0.9 : 1.3);
    await this.tweens.delay(300);
    if (this.enemyGroup !== group) return;
  }

  async enemyAttackAnim(): Promise<void> {
    const group = this.enemyGroup;
    if (!group || this.enemyState === "dying") return;
    this.enemyState = "attack"; this.enemyStateT = 0; this.enemyStateDur = 0.72;
    await this.tweens.delay(720);
    if (this.enemyGroup !== group) return;
  }

  async enemyBlockAnim(): Promise<void> {
    const group = this.enemyGroup;
    if (!group || this.enemyState === "dying") return;
    this.enemyState = "block"; this.enemyStateT = 0; this.enemyStateDur = 0.38;
    this.enemyRingBoost = 1;
    this.burst(this.enemyWorldPos(), "#b9c4c9", 30, 0.8);
    await this.tweens.delay(380);
    if (this.enemyGroup !== group) return;
  }

  async enemyDeathAnim(): Promise<void> {
    const group = this.enemyGroup;
    if (!group) return;
    this.intentMesh.isVisible = false;
    this.enemyState = "dying"; this.enemyStateT = 0; this.enemyStateDur = 1.15;
    const center = this.enemyWorldPos();
    this.burst(center, "#ff4438", 90, 2.0);
    this.burst(center, "#b7e64a", 60, 1.5);
    await this.tweens.delay(1150);
    if (this.enemyGroup !== group) return;
    group.isVisible = false;
  }

  playerHitAnim(): void {
    this.shake = Math.max(this.shake, 0.16);
  }

  private enemyWorldPos(): Vector3 {
    return new Vector3(ENEMY_POS.x, ENEMY_POS.y + this.enemyPlaneH * 0.55, ENEMY_POS.z + 0.3);
  }

  /** screen-space centre of the enemy, for floating combat text */
  projectEnemy(): { x: number; y: number } {
    return this.project(this.enemyWorldPos().add(new Vector3(0, 0.7, 0)));
  }

  projectPlayer(): { x: number; y: number } {
    return this.project(new Vector3(0, 1.6, 2.2));
  }

  private project(world: Vector3): { x: number; y: number } {
    const canvas = this.engine.getRenderingCanvas() as HTMLCanvasElement;
    const v = Vector3.TransformCoordinates(world, this.scene.getTransformMatrix());
    return {
      x: (v.x * 0.5 + 0.5) * canvas.clientWidth,
      y: (-v.y * 0.5 + 0.5) * canvas.clientHeight,
    };
  }

  private disposeEnemy(): void {
    this.flames = this.flames.filter((f) => {
      if (f.mesh.name.startsWith("daisFlame")) {
        try { f.mesh.dispose(false, false); } catch { /* gone */ }
        return false;
      }
      return true;
    });
    const group = this.enemyGroup;
    if (group) {
      group.getChildMeshes(false).forEach((m) => {
        try { this.shadowGen.removeShadowCaster(m); } catch { /* already gone */ }
        m.dispose(false, false);
      });
      group.dispose();
    }
    try { this.enemyRingMat?.dispose(); } catch { /* gone */ }
    try { this.enemyMat?.dispose(); } catch { /* gone */ }
    try { this.enemyTex?.dispose(); } catch { /* gone */ }
    this.enemyGroup = null;
    this.enemySprite = null;
    this.enemyMat = null;
    this.enemyTex = null;
    this.enemyRingMat = null;
    this.enemyState = "none";
    this.enemyStateT = 0;
  }

  /* ---------------- particles: bursts ---------------- */

  burst(pos: Vector3, hex: string, count: number, power: number): void {
    const col = Color3.FromHexString(hex);
    const ps = new ParticleSystem("burst", 220, this.scene);
    ps.particleTexture = this.dotTex;
    ps.emitter = pos.clone();
    ps.minEmitBox = new Vector3(-0.3, -0.3, -0.3);
    ps.maxEmitBox = new Vector3(0.3, 0.3, 0.3);
    ps.color1 = new Color4(col.r, col.g, col.b, 1);
    ps.color2 = new Color4(Math.min(1, col.r + 0.3), Math.min(1, col.g + 0.3), Math.min(1, col.b + 0.3), 0.85);
    ps.colorDead = new Color4(col.r * 0.3, col.g * 0.3, col.b * 0.3, 0);
    ps.minSize = 0.04; ps.maxSize = 0.16;
    ps.minLifeTime = 0.4; ps.maxLifeTime = 1.1;
    ps.emitRate = 600;
    ps.manualEmitCount = count;
    ps.minEmitPower = power * 0.4; ps.maxEmitPower = power;
    ps.direction1 = new Vector3(-1, -0.6, -1);
    ps.direction2 = new Vector3(1, 1.2, 1);
    ps.gravity = new Vector3(0, -1.4, 0);
    ps.updateSpeed = 0.016;
    ps.start();
    window.setTimeout(() => { try { ps.dispose(); } catch { /* noop */ } }, 1600);
  }

  /* ---------------- pointer & camera ---------------- */

  private bindPointer(canvas: HTMLCanvasElement): void {
    let downX = 0, downY = 0, downT = 0;
    let dragging = false;
    let startYaw = 0, startElev = 0;
    const pickAt = (x: number, y: number) => this.scene.pick(x, y, (m) => {
      const md = m.metadata as { uid?: number; enemy?: boolean } | undefined;
      return !!(md && (md.uid !== undefined || md.enemy));
    });

    canvas.addEventListener("pointerdown", (e) => {
      downX = e.offsetX; downY = e.offsetY; downT = performance.now();
      dragging = false;
      startYaw = this.camYawOff; startElev = this.camElevOff;
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener("pointermove", (e) => {
      const rect = canvas.getBoundingClientRect();
      this.parallaxX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.parallaxY = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      const dx = e.offsetX - downX, dy = e.offsetY - downY;
      if (e.buttons > 0 && Math.hypot(dx, dy) > 6) {
        dragging = true;
        this.camYawOff = Math.max(-0.5, Math.min(0.5, startYaw + dx * 0.0025));
        this.camElevOff = Math.max(-0.16, Math.min(0.24, startElev + dy * 0.0016));
        return;
      }
      if (e.buttons === 0) {
        const hit = pickAt(e.offsetX, e.offsetY);
        const md = hit?.pickedMesh?.metadata as { uid?: number; enemy?: boolean } | undefined;
        if (md?.uid !== undefined) {
          this.cb.onCardHover(md.uid, e.clientX, e.clientY);
          this.cb.onEnemyHover(false);
        } else if (md?.enemy) {
          this.cb.onCardHover(null, e.clientX, e.clientY);
          this.cb.onEnemyHover(true);
        } else {
          this.cb.onCardHover(null, e.clientX, e.clientY);
          this.cb.onEnemyHover(false);
        }
      }
    });
    canvas.addEventListener("pointerup", (e) => {
      const moved = Math.hypot(e.offsetX - downX, e.offsetY - downY);
      const quick = performance.now() - downT < 700;
      if (!dragging && moved < 8 && quick) {
        const hit = pickAt(e.offsetX, e.offsetY);
        const md = hit?.pickedMesh?.metadata as { uid?: number; enemy?: boolean } | undefined;
        if (md?.uid !== undefined) this.cb.onCardPicked(md.uid);
        else if (md?.enemy) this.cb.onEnemyPicked();
      }
      dragging = false;
    });
    canvas.addEventListener("pointerleave", () => {
      this.parallaxX = 0; this.parallaxY = 0;
      this.cb.onCardHover(null, 0, 0);
      this.cb.onEnemyHover(false);
    });
  }

  private onBeforeRender(dtMs: number): void {
    this.time += dtMs / 1000;
    this.tweens.update(dtMs);
    const t = this.time;

    // torch + candle flicker
    this.torchLights.forEach((pl, i) => {
      const fl = 1 + Math.sin(t * 11 + i * 4) * 0.09 + Math.sin(t * 23 + i * 9) * 0.05;
      pl.intensity = 9 * fl;
    });
    for (const f of this.flames) {
      const s = 1 + Math.sin(t * 9 + f.phase * 7) * 0.12 + Math.sin(t * 17 + f.phase * 13) * 0.06;
      f.mesh.scaling = new Vector3(2 - s > 0 ? 1 / Math.sqrt(s) : 1, s, 1);
    }
    // ritual circle breathing
    const pulse = 0.3 + Math.sin(t * 1.7) * 0.04;
    this.runeMat.emissiveColor = new Color3(pulse, pulse, pulse);

    // enemy presenter owns its transform
    this.updateEnemy(dtMs / 1000);

    // camera rig: drag orbit + pointer parallax + impact shake
    this.smParallaxX += (this.parallaxX - this.smParallaxX) * 0.04;
    this.smParallaxY += (this.parallaxY - this.smParallaxY) * 0.04;
    this.smYaw += (this.camYawOff - this.smYaw) * 0.08;
    this.smElev += (this.camElevOff - this.smElev) * 0.08;
    const yaw = this.smYaw + this.smParallaxX * 0.055;
    const elev = 0.62 + this.smElev + this.smParallaxY * -0.02;
    this.smRadius += (this.camRadius - this.smRadius) * 0.045;
    this.smTargetY += (this.camTargetY - this.smTargetY) * 0.045;
    const canvasEl = this.engine.getRenderingCanvas() as HTMLCanvasElement;
    const aspect = canvasEl.clientWidth > 0 ? canvasEl.clientWidth / Math.max(1, canvasEl.clientHeight) : 1.6;
    const aspectScale = aspect >= 1.15 ? 1 : Math.min(1.85, 1.3 / Math.max(0.45, aspect));
    const radius = this.smRadius * aspectScale;
    const ty = this.smTargetY;
    const pos = new Vector3(
      this.camTarget.x + Math.sin(yaw) * Math.cos(elev) * radius,
      ty + Math.sin(elev) * radius,
      this.camTarget.z + Math.cos(yaw) * Math.cos(elev) * radius,
    );
    if (this.shake > 0.002) {
      pos.x += (Math.random() - 0.5) * this.shake;
      pos.y += (Math.random() - 0.5) * this.shake * 0.7;
      pos.z += (Math.random() - 0.5) * this.shake * 0.5;
      this.shake *= Math.pow(0.86, dtMs / 16.7);
    }
    this.camera.position = pos;
    this.camera.setTarget(new Vector3(this.camTarget.x, ty, this.camTarget.z));
  }
}
