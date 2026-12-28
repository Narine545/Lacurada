import { Engine } from "@babylonjs/core/Engines/engine";
import { Scene } from "@babylonjs/core/scene";
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { Vector3, Vector2 } from "@babylonjs/core/Maths/math.vector";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Material } from "@babylonjs/core/Materials/material";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { ParticleSystem } from "@babylonjs/core/Particles/particleSystem";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { Layer } from "@babylonjs/core/Layers/layer";
import "@babylonjs/core/Culling/ray";
import type { EnemyDef } from "../game/types";
import { TweenManager, easeOutCubic, easeInOut } from "./tween";
import { CHAMBER_URL, CARD_BACK_URL, getEnemyImageURL } from "./textures";
import { RitualChamber, material } from "./RitualChamber";
import { PrintPostProcess } from "./PrintPostProcess";
import { RitualSeal } from "./RitualSeal";
import type { Quad } from "../ui/projective";
import { readPreferences, type Preferences } from "../preferences";

export interface TableCallbacks {
  onEnemyPicked: () => void;
  onEnemyHover: (hover: boolean) => void;
  onBoardProjected?: (quad: Quad) => void;
}
type EnemyAnimation = "spawn" | "idle" | "hit" | "attack" | "block" | "death";
const DRAW = new Vector3(1.72, 0.48, 1.25);
const DISCARD = new Vector3(-1.72, 0.48, 1.25);

/** The presentation boundary. The deterministic combat engine never knows about Babylon. */
export class TableScene {
  readonly engine: Engine;
  readonly scene: Scene;
  readonly tweens = new TweenManager();
  private camera: FreeCamera;
  private chamber: RitualChamber;
  private print: PrintPostProcess;
  private background: Layer;
  private backgroundOffset = new Vector2();
  private prefs = readPreferences();
  private observer: ResizeObserver;
  private abort = new AbortController();
  private textureCache = new Map<string, Texture>();
  private enemyRoot: TransformNode | null = null;
  private enemyMat: StandardMaterial | null = null;
  private enemyTex: Texture | null = null;
  private enemyRestY = -.65;
  private enemySeal: RitualSeal | null = null;
  private targeting = false;
  private enemyHovered = false;
  private enemyAnimation: EnemyAnimation = "idle";
  private enemyProgress = 1;
  private drawPile: TransformNode;
  private discardPile: TransformNode;
  private time = 0;
  private yaw = 0;
  private pitch = 0;
  private targetYaw = 0;
  private targetPitch = 0;
  private pointer = new Vector2();
  private shake = 0;
  private disposed = false;
  private running = false;
  private visibilityHandler = (): void => {
    if (document.hidden) this.engine.stopRenderLoop();
    else if (this.running && !this.disposed) this.engine.runRenderLoop(this.render);
  };

  static create(canvas: HTMLCanvasElement, callbacks: TableCallbacks): TableScene {
    return new TableScene(canvas, callbacks);
  }

  constructor(private canvas: HTMLCanvasElement, private cb: TableCallbacks) {
    this.engine = new Engine(canvas, true, { antialias: true, stencil: true, powerPreference: "high-performance", preserveDrawingBuffer: false });
    this.engine.setHardwareScalingLevel(this.hardwareScale());
    this.scene = new Scene(this.engine);
    this.scene.skipPointerMovePicking = true;
    this.scene.skipPointerDownPicking = true;
    this.scene.skipPointerUpPicking = true;
    this.scene.clearColor = new Color4(0.027, 0.031, 0.027, 1);
    this.scene.ambientColor = new Color3(0.14, 0.16, 0.13);
    this.scene.imageProcessingConfiguration.toneMappingEnabled = true;
    this.scene.imageProcessingConfiguration.toneMappingType = 1;
    this.scene.imageProcessingConfiguration.exposure = 1.12;
    this.scene.imageProcessingConfiguration.contrast = 1.12;
    this.camera = new FreeCamera("Reader's view", new Vector3(0, 7.4, 9.5), this.scene);
    this.camera.minZ = 0.08; this.camera.maxZ = 45; this.camera.fov = 0.67;
    this.camera.setTarget(new Vector3(0, 1.05, 0));
    this.background = new Layer("The distant vault — illustrated matte", CHAMBER_URL, this.scene, true, new Color4(0.91, 0.94, 0.91, 1));
    this.background.texture!.wrapU = Texture.CLAMP_ADDRESSMODE;
    this.background.texture!.wrapV = Texture.CLAMP_ADDRESSMODE;
    this.chamber = new RitualChamber(this.scene, this.prefs.quality === "balanced");
    this.drawPile = this.buildPile(new Vector3(3.14, .72, 1.8), false);
    this.discardPile = this.buildPile(new Vector3(3.14, .72, .7), true);
    this.drawPile.setEnabled(false); this.discardPile.setEnabled(false);
    this.print = new PrintPostProcess(this.camera, this.prefs);
    this.bindPointer();
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    const signal = this.abort.signal;
    document.addEventListener("visibilitychange", this.visibilityHandler, { signal });
    window.addEventListener("lacurada:preferences", ((event: CustomEvent<Preferences>) => {
      const qualityChanged = this.prefs.quality !== event.detail.quality;
      this.prefs = event.detail;
      this.print.configure(this.prefs);
      if (qualityChanged) {
        this.engine.setHardwareScalingLevel(this.hardwareScale());
        this.chamber.setQuality(this.prefs.quality === "balanced");
        this.resize();
      }
    }) as EventListener, { signal });
    this.engine.onContextLostObservable.add(() => document.body.classList.add("context-lost"));
    this.engine.onContextRestoredObservable.add(() => document.body.classList.remove("context-lost"));
    this.resize();
  }

  private hardwareScale(): number {
    const cap = this.prefs.quality === "balanced" ? 1 : 1.6;
    return 1 / Math.min(cap, window.devicePixelRatio || 1);
  }

  private render = (): void => {
    if (this.disposed) return;
    const frameTime = this.engine.getDeltaTime();
    const dt = Math.min(frameTime, 100);
    this.time += dt / 1000;
    this.tweens.update(Math.min(frameTime, 500));
    this.chamber.update(this.time, this.prefs.reducedMotion);
    this.print.update(dt / 1000);
    this.updateEnemy(dt / 1000);
    const smooth = 1 - Math.exp(-dt / 160);
    const parallax = this.prefs.reducedMotion ? 0 : 0.025;
    this.yaw += (this.targetYaw + this.pointer.x * parallax - this.yaw) * smooth;
    this.pitch += (this.targetPitch + this.pointer.y * parallax * 0.5 - this.pitch) * smooth;
    this.updateCamera();
    this.shake *= Math.exp(-dt / 100);
    const backgroundTexture = this.background.texture;
    if (backgroundTexture instanceof Texture) {
      backgroundTexture.uOffset = this.backgroundOffset.x - this.yaw * 0.012;
      backgroundTexture.vOffset = this.backgroundOffset.y + this.pitch * 0.01;
    }
    this.scene.render();
    this.projectBoard();
  };

  private updateCamera(): void {
    const aspect = this.engine.getAspectRatio(this.camera);
    const radius = 9.5 * Math.max(1, Math.min(2.8, 1.05 / aspect));
    const shake = this.prefs.reducedMotion ? 0 : this.shake;
    const aim = this.canvas.clientHeight < 390 ? .65 : 1.05;
    this.camera.position.set(Math.sin(this.yaw) * radius + Math.sin(this.time * 70) * shake, aim + radius * .668 + this.pitch * 3 + Math.cos(this.time * 83) * shake * 0.6, Math.cos(this.yaw) * radius);
    this.camera.setTarget(new Vector3(0, aim, 0));
  }
  private projectBoard(): void {
    this.cb.onBoardProjected?.([new Vector3(2.95, .705, -2.55), new Vector3(-2.95, .705, -2.55), new Vector3(-2.95, .705, 2.95), new Vector3(2.95, .705, 2.95)].map(point => this.project(point)) as Quad);
  }

  run(): void { this.running = true; this.engine.runRenderLoop(this.render); }
  resize(): void {
    if (this.disposed) return;
    this.engine.resize();
    const aspect = this.canvas.clientWidth / Math.max(1, this.canvas.clientHeight);
    this.camera.fov = 0.66;
    // A ResizeObserver runs after layout, possibly between slow WebGL frames.
    // Reproject immediately with the NEW viewport/view, not the previous frame's
    // matrix stretched into the new canvas. DOM hit targets stay on the table.
    this.updateCamera();
    this.scene.setTransformMatrix(this.camera.getViewMatrix(true), this.camera.getProjectionMatrix(true));
    this.projectBoard();
    const imageAspect = 16 / 9;
    // Layer.scale changes clip-space geometry and UVs together; it does NOT implement cover.
    // Crop in the texture matrix, preserving circular moons and undistorted architecture.
    const texture = this.background.texture;
    if (texture instanceof Texture) {
      texture.uScale = Math.min(1, aspect / imageAspect);
      texture.vScale = Math.min(1, imageAspect / aspect);
      this.backgroundOffset.set((1 - texture.uScale) / 2, (1 - texture.vScale) / 2);
      texture.uOffset = this.backgroundOffset.x; texture.vOffset = this.backgroundOffset.y;
    }
  }

  setDepth(place: string, depth: string, boss: boolean): void {
    this.canvas.setAttribute("aria-label", `Ритуальный стол. Глубина ${depth}, ${place}. ${boss ? "Трон Короля Желчи." : "Потяните, чтобы осмотреться."}`);
    this.targetYaw = 0; this.targetPitch = 0;
  }

  private cachedTexture(url: string): Texture {
    let texture = this.textureCache.get(url);
    if (!texture) { texture = new Texture(url, this.scene); texture.anisotropicFilteringLevel = 8; this.textureCache.set(url, texture); }
    return texture;
  }

  private buildPile(position: Vector3, discarded: boolean): TransformNode {
    const root = new TransformNode(discarded ? "Discard pile" : "Draw pile", this.scene);
    root.position.copyFrom(position);
    const paper = material(this.scene, "Deck page edges", "#77735a", 0.12);
    const back = material(this.scene, "Printed deck back", "#c4c3a1", 0.30);
    back.diffuseTexture = this.cachedTexture(CARD_BACK_URL);
    for (let i = 0; i < 5; i++) {
      const card = CreateBox("Stacked card", { width: 0.58, height: 0.018, depth: 0.86 }, this.scene);
      card.parent = root; card.position.y = i * 0.02; card.rotation.y = (i - 2) * (discarded ? 0.09 : 0.018);
      card.material = paper; card.isPickable = false;
      if (i === 4) {
        const top = CreatePlane("Top card back", { width: 0.56, height: 0.84 }, this.scene);
        top.parent = card; top.position.y = 0.010; top.rotation.x = Math.PI / 2;
        top.material = back; top.isPickable = false;
      }
    }
    root.rotation.y = discarded ? -0.2 : 0.16;
    return root;
  }

  setPiles(draw: number, discard: number): void {
    this.drawPile.setEnabled(draw > 0); this.discardPile.setEnabled(discard > 0);
    this.drawPile.scaling.y = Math.max(0.5, Math.min(2, draw / 5));
    this.discardPile.scaling.y = Math.max(0.5, Math.min(2, discard / 5));
  }

  projectPile(pile: "draw" | "discard"): { x: number; y: number; width: number } {
    const world = (pile === "draw" ? DRAW : DISCARD).add(new Vector3(0, 0.1, 0));
    const center = this.project(world);
    const edge = this.project(world.add(new Vector3(0.29, 0, 0)));
    return { ...center, width: Math.abs(edge.x - center.x) * 2 };
  }

  pulsePile(pile: "draw" | "discard"): void {
    if (this.prefs.reducedMotion) return;
    const root = pile === "draw" ? this.drawPile : this.discardPile;
    const angle = pile === "draw" ? 0.16 : -0.2;
    void this.tweens.add(310, k => { root.rotation.y = angle + Math.sin(k * Math.PI) * 0.055; }, { tag: `pile:${pile}`, ease: easeOutCubic });
  }

  hideDefeatedEnemy(): void { this.enemyRoot?.setEnabled(false); }

  async spawnEnemy(def: EnemyDef): Promise<void> {
    this.disposeEnemy();
    const root = new TransformNode(def.title, this.scene);
    this.enemyRestY = def.archetype === "hemlet" ? -.20 : def.boss ? -.95 : -.65;
    root.position.set(0, this.enemyRestY, -3.35);
    this.enemyRoot = root;
    const height = def.archetype === "hemlet" ? 2.6 : def.boss ? 4.3 : 3.9;
    const texture = new Texture(getEnemyImageURL(def.archetype), this.scene, false, true);
    texture.hasAlpha = true; this.enemyTex = texture;
    const mat = material(this.scene, "Printed bestiary apparition", "#c5c7b1", 0.5);
    mat.diffuseTexture = texture; mat.emissiveTexture = texture;
    mat.useAlphaFromDiffuseTexture = true;
    mat.transparencyMode = Material.MATERIAL_ALPHATESTANDBLEND;
    mat.alphaCutOff = 0.02; mat.backFaceCulling = false;
    mat.specularColor.set(0, 0, 0);
    mat.emissiveColor.set(0.17, 0.21, 0.16);
    this.enemyMat = mat;
    const sprite = CreatePlane("Bestiary plate — target", { width: height * (def.archetype === "hemlet" ? 1.5 : 2 / 3), height }, this.scene);
    sprite.parent = root; sprite.position.y = height / 2;
    sprite.material = mat; sprite.metadata = { enemy: true };
    this.chamber.shadow.addShadowCaster(sprite);
    this.enemySeal = new RitualSeal(this.scene, root, height);
    await this.animateEnemy("spawn", 540);
  }

  private animateEnemy(animation: EnemyAnimation, duration: number): Promise<void> {
    const root = this.enemyRoot;
    this.enemyAnimation = animation; this.enemyProgress = 0;
    return this.tweens.add(this.prefs.reducedMotion ? 70 : duration, (k) => {
      if (root !== this.enemyRoot) return;
      this.enemyProgress = k;
      if (k === 1 && animation !== "death") this.enemyAnimation = "idle";
    }, { tag: "enemy:animation", ease: easeInOut });
  }

  private updateEnemy(dt: number): void {
    const root = this.enemyRoot, mat = this.enemyMat;
    if (!root || !mat) return;
    const p = this.enemyProgress;
    const motion = this.prefs.reducedMotion ? 0 : 1;
    const idle = Math.sin(this.time * 1.3) * 0.016 * motion;
    let x = 0, y = this.enemyRestY + idle, z = -3.35, angle = 0, alpha = 1, scale = 1;
    const flash = !this.prefs.reducedMotion && this.enemyAnimation === "hit" ? Math.sin(p * Math.PI) : 0;
    if (this.enemyAnimation === "spawn") { alpha *= p; y -= (1 - p) * 0.18 * motion; scale = 1 - (1 - p) * 0.06 * motion; }
    if (this.enemyAnimation === "attack") { z += Math.sin(p * Math.PI) * 0.85 * motion; angle = Math.sin(p * Math.PI) * -0.08 * motion; }
    if (this.enemyAnimation === "hit") { x = Math.sin(p * 18) * (1 - p) * 0.08 * motion; z -= flash * 0.12; }
    if (this.enemyAnimation === "death") { y -= p * 0.65 * motion; alpha *= 1 - p; angle = p * 0.17 * motion; scale = 1 - p * 0.05 * motion; }
    root.position.set(x, y, z); root.rotation.set(0, this.yaw * 0.7, angle); root.scaling.setAll(scale);
    mat.alpha = alpha;
    mat.emissiveColor.set(0.17 + flash * 0.75, 0.21 + flash * 0.22, 0.16 + flash * 0.14);
    this.enemySeal?.update(dt, this.time, this.targeting, this.enemyHovered, alpha, this.prefs.reducedMotion);
  }

  setTargeting(targeting: boolean): void { this.targeting = targeting; }
  setEnemyHover(hover: boolean): void { this.enemyHovered = hover; }
  setIntent(label: string, _accent: string): void { this.canvas.dataset.intent = label; }
  async enemyHitAnim(blocked: boolean): Promise<void> {
    if (!blocked) { this.shake = 0.026; this.print.impact(0.7); }
    this.burst(new Vector3(0, 1.8, -0.1), blocked ? "#a6c4b6" : "#a7372e", 25, 0.7);
    await this.animateEnemy(blocked ? "block" : "hit", 260);
  }
  enemyAttackAnim(): Promise<void> { return this.animateEnemy("attack", 480); }
  enemyBlockAnim(): Promise<void> { return this.animateEnemy("block", 300); }
  async enemyDeathAnim(): Promise<void> {
    this.burst(new Vector3(0, 1.8, -0.3), "#b7e64a", 75, 1.1);
    await this.animateEnemy("death", 850);
  }
  playerHitAnim(): void { this.shake = 0.09; this.print.impact(1); }

  burst(position: Vector3, hex: string, count: number, power: number): void {
    if (this.prefs.reducedMotion || this.disposed) return;
    const color = Color3.FromHexString(hex);
    const particles = new ParticleSystem("Ink and ash", count, this.scene);
    // One-shot systems own their texture: disposeOnStop must not destroy the
    // shared incense/ember texture after the first hit.
    particles.particleTexture = this.chamber.dot.clone();
    particles.emitter = position;
    particles.color1 = new Color4(color.r, color.g, color.b, 0.9);
    particles.color2 = new Color4(color.r * 0.6, color.g * 0.6, color.b * 0.6, 0.6);
    particles.colorDead = new Color4(0, 0, 0, 0);
    particles.minSize = 0.018; particles.maxSize = 0.065;
    particles.minLifeTime = 0.22; particles.maxLifeTime = 0.65;
    particles.direction1 = new Vector3(-1, -0.4, -0.5); particles.direction2 = new Vector3(1, 1, 0.5);
    particles.minEmitPower = power * 0.5; particles.maxEmitPower = power;
    particles.gravity = new Vector3(0, -0.3, 0);
    particles.manualEmitCount = count;
    particles.targetStopDuration = 0.2; particles.disposeOnStop = true;
    particles.start();
  }

  projectEnemy(): { x: number; y: number } { return this.project(new Vector3(0, 3.4, -3.3)); }
  projectPlayer(): { x: number; y: number } { return this.project(new Vector3(0, 0.65, 1.8)); }
  private project(world: Vector3): { x: number; y: number } {
    const p = Vector3.TransformCoordinates(world, this.scene.getTransformMatrix());
    const rect = this.canvas.getBoundingClientRect();
    return { x: rect.left + (p.x * 0.5 + 0.5) * rect.width, y: rect.top + (-p.y * 0.5 + 0.5) * rect.height };
  }

  private disposeEnemy(): void {
    this.tweens.cancelTag("enemy:animation");
    if (this.enemyRoot) {
      for (const mesh of this.enemyRoot.getChildMeshes()) this.chamber.shadow.removeShadowCaster(mesh);
      this.enemySeal?.dispose(); this.enemySeal = null;
      this.enemyRoot.dispose(false, false);
    }
    this.enemyTex?.dispose(); this.enemyMat?.dispose();
    this.enemyRoot = null; this.enemyMat = null; this.targeting = false; this.enemyHovered = false; this.enemyTex = null;
  }

  private bindPointer(): void {
    const signal = this.abort.signal;
    let down = new Vector2(), origin = new Vector2(), pointerId: number | null = null, dragging = false;
    const pick = (x: number, y: number) => this.scene.pick(x, y, (mesh) => mesh.isEnabled() && !!mesh.metadata?.enemy);
    this.canvas.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || pointerId !== null) return;
      down.set(event.clientX, event.clientY); origin.set(this.targetYaw, this.targetPitch);
      pointerId = event.pointerId; dragging = false;
      this.canvas.setPointerCapture(pointerId);
    }, { signal });
    this.canvas.addEventListener("pointermove", (event) => {
      const rect = this.canvas.getBoundingClientRect();
      this.pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, (event.clientY - rect.top) / rect.height * 2 - 1);
      if (pointerId === event.pointerId) {
        const dx = event.clientX - down.x, dy = event.clientY - down.y;
        if (Math.hypot(dx, dy) > 5) dragging = true;
        if (dragging) { this.targetYaw = Math.max(-0.24, Math.min(0.24, origin.x + dx * 0.0014)); this.targetPitch = Math.max(-0.08, Math.min(0.1, origin.y + dy * 0.0007)); }
        return;
      }
      const hit = pick(event.clientX - rect.left, event.clientY - rect.top);
      const meta = hit?.pickedMesh?.metadata;
      this.cb.onEnemyHover(!!meta?.enemy);
    }, { signal });
    this.canvas.addEventListener("pointerup", (event) => {
      if (pointerId !== event.pointerId) return;
      if (!dragging) {
        const rect = this.canvas.getBoundingClientRect(), hit = pick(event.clientX - rect.left, event.clientY - rect.top), meta = hit?.pickedMesh?.metadata;
        if (meta?.enemy) this.cb.onEnemyPicked();
      }
      if (this.canvas.hasPointerCapture(event.pointerId)) this.canvas.releasePointerCapture(event.pointerId);
      pointerId = null;
    }, { signal });
    this.canvas.addEventListener("pointercancel", () => { pointerId = null; dragging = false; }, { signal });
    this.canvas.addEventListener("pointerleave", () => { this.pointer.set(0, 0); this.cb.onEnemyHover(false); }, { signal });
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true; this.running = false;
    this.abort.abort(); this.observer.disconnect(); this.tweens.clear();
    this.engine.stopRenderLoop(); this.print.dispose(); this.scene.dispose(); this.engine.dispose();
  }
}
