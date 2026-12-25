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
import type { CardInstance, EnemyDef } from "../game/types";
import { cardDef } from "../game/cards";
import { TweenManager, easeOutCubic, easeInOut } from "./tween";
import { CHAMBER_URL, CARD_BACK_URL, cardArtURL, getEnemyImageURL } from "./textures";
import { RitualChamber, material } from "./RitualChamber";
import { PrintPostProcess } from "./PrintPostProcess";
import { RitualSeal } from "./RitualSeal";
import { CARD_REST_PITCH, CARD_READER_PITCH, CARD_LIFT, CARD_ADVANCE, physicalHandSlot } from "./handLayout";
import { readPreferences, type Preferences } from "../preferences";

export interface TableCallbacks {
  onCardPicked: (uid: number) => void;
  onCardHover: (uid: number | null, x: number, y: number) => void;
  onEnemyPicked: () => void;
  onEnemyHover: (hover: boolean) => void;
}
interface PhysicalCard {
  uid: number;
  root: TransformNode;
  face: Mesh;
  hit: Mesh;
  mats: StandardMaterial[];
}
type EnemyAnimation = "spawn" | "idle" | "hit" | "attack" | "block" | "death";
const DRAW = new Vector3(2.0, 0.48, 0.95);
const DISCARD = new Vector3(-2.0, 0.48, 0.95);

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
  private cards = new Map<number, PhysicalCard>();
  private cardOrder: number[] = [];
  private leaving = new Set<number>();
  private textureCache = new Map<string, Texture>();
  private selected: number | null = null;
  private hovered: number | null = null;
  private enemyRoot: TransformNode | null = null;
  private enemyMat: StandardMaterial | null = null;
  private enemyTex: Texture | null = null;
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
    this.camera = new FreeCamera("Reader's view", new Vector3(0, 3.35, 8.6), this.scene);
    this.camera.minZ = 0.08; this.camera.maxZ = 45; this.camera.fov = 0.67;
    this.camera.setTarget(new Vector3(0, 1.55, 0));
    this.background = new Layer("The distant vault — illustrated matte", CHAMBER_URL, this.scene, true, new Color4(0.91, 0.94, 0.91, 1));
    this.background.texture!.wrapU = Texture.CLAMP_ADDRESSMODE;
    this.background.texture!.wrapV = Texture.CLAMP_ADDRESSMODE;
    this.chamber = new RitualChamber(this.scene, this.prefs.quality === "balanced");
    this.drawPile = this.buildPile(DRAW, false);
    this.discardPile = this.buildPile(DISCARD, true);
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
    const aspect = this.engine.getAspectRatio(this.camera);
    const radius = aspect < 1.1 ? 8.6 * Math.min(1.35, 1.12 / aspect) : 8.6;
    const shake = this.prefs.reducedMotion ? 0 : this.shake;
    this.camera.position.set(Math.sin(this.yaw) * radius + Math.sin(this.time * 70) * shake, 3.35 + this.pitch * 4 + Math.cos(this.time * 83) * shake * 0.6, Math.cos(this.yaw) * radius);
    this.camera.setTarget(new Vector3(0, 1.55, 0));
    this.shake *= Math.exp(-dt / 100);
    const backgroundTexture = this.background.texture;
    if (backgroundTexture instanceof Texture) {
      backgroundTexture.uOffset = this.backgroundOffset.x - this.yaw * 0.012;
      backgroundTexture.vOffset = this.backgroundOffset.y + this.pitch * 0.01;
    }
    this.scene.render();
  };

  run(): void { this.running = true; this.engine.runRenderLoop(this.render); }
  resize(): void {
    if (this.disposed) return;
    this.engine.resize();
    const aspect = this.canvas.clientWidth / Math.max(1, this.canvas.clientHeight);
    this.camera.fov = Math.min(0.67, 0.53 + this.canvas.clientHeight / 2500);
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
    this.canvas.setAttribute("aria-label", `Ритуальная камера. Глубина ${depth}, ${place}. ${boss ? "Трон Короля Желчи." : "Потяните, чтобы осмотреться."}`);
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
    const paper = material(this.scene, "Deck page edges", "#3a3c2e", 0.04);
    const back = material(this.scene, "Printed deck back", "#747c59", 0.12);
    back.diffuseTexture = this.cachedTexture(CARD_BACK_URL);
    for (let i = 0; i < 5; i++) {
      const card = CreateBox("Stacked card", { width: 0.49, height: 0.018, depth: 0.73 }, this.scene);
      card.parent = root; card.position.y = i * 0.02; card.rotation.y = (i - 2) * (discarded ? 0.09 : 0.018);
      card.material = paper; card.isPickable = false;
      if (i === 4) {
        const top = CreatePlane("Top card back", { width: 0.475, height: 0.715 }, this.scene);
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

  private makeCard(instance: CardInstance): PhysicalCard {
    const root = new TransformNode(`Physical card ${instance.uid}`, this.scene);
    root.position.copyFrom(DRAW); root.rotation.x = Math.PI / 2;
    const bodyMat = material(this.scene, "Charcoal card stock", "#25291f", 0.04);
    const body = CreateBox("Card edge", { width: 0.47, height: 0.70, depth: 0.010 }, this.scene);
    body.parent = root; body.material = bodyMat; body.isPickable = false;
    const mat = material(this.scene, "Copperplate card face", "#b6b69c", 0.15);
    mat.diffuseTexture = this.cachedTexture(cardArtURL(cardDef(instance.defId)));
    mat.backFaceCulling = false;
    const face = CreatePlane("Illustrated card face", { width: 0.47, height: 0.70 }, this.scene);
    face.parent = root; face.position.z = -0.008; face.material = mat;
    face.metadata = { uid: instance.uid, cardFace: true };
    // This non-rendering plane is intentionally NOT parented to the animated
    // card. Our explicit pick predicate opts it in despite isVisible=false.
    // Keep the rest footprint selectable while the illustrated leaf lifts.
    const hit = CreatePlane(`Card hit area ${instance.uid}`, { width: 0.49, height: 0.74 }, this.scene);
    hit.isVisible = false;
    hit.metadata = { uid: instance.uid, cardHit: true };
    return { uid: instance.uid, root, face, hit, mats: [bodyMat, mat] };
  }

  private slot(index: number, count: number): { position: Vector3; angle: number } {
    const slot = physicalHandSlot(index, count);
    return { position: new Vector3(slot.x, slot.y, slot.z), angle: slot.angle };
  }

  private moveCard(card: PhysicalCard, position: Vector3, pitch: number, angle: number, scale: number, duration: number, delay = 0): Promise<void> {
    const from = card.root.position.clone(), startRotation = card.root.rotation.clone(), startScale = card.root.scaling.x;
    return this.tweens.add(this.prefs.reducedMotion ? 40 : duration, (k) => {
      if (card.root.isDisposed()) return;
      Vector3.LerpToRef(from, position, k, card.root.position);
      card.root.rotation.x = startRotation.x + (pitch - startRotation.x) * k;
      card.root.rotation.y = startRotation.y + (angle - startRotation.y) * k;
      card.root.scaling.setAll(startScale + (scale - startScale) * k);
    }, { tag: `card:${card.uid}`, ease: easeOutCubic, delay: this.prefs.reducedMotion ? 0 : delay });
  }

  private layoutHand(): void {
    const order = this.cardOrder.filter((uid) => !this.leaving.has(uid));
    order.forEach((uid, i) => {
      const card = this.cards.get(uid);
      if (!card) return;
      const slot = this.slot(i, order.length), active = uid === this.hovered || uid === this.selected;
      card.hit.position.copyFrom(slot.position);
      card.hit.rotation.set(CARD_REST_PITCH, slot.angle, 0);
      if (active) { slot.position.y += CARD_LIFT; slot.position.z += CARD_ADVANCE; }
      card.mats[1].emissiveColor = Color3.FromHexString(uid === this.selected ? "#b7ce86" : "#c6c1a9").scale(active ? 0.28 : 0.12);
      void this.moveCard(card, slot.position, active ? CARD_READER_PITCH : CARD_REST_PITCH, slot.angle, active ? 1.05 : 1, 180);
    });
  }

  syncHand(instances: CardInstance[], options?: { fromDeck?: boolean; instant?: boolean }): void {
    const keep = new Set(instances.map((card) => card.uid));
    for (const [uid, card] of this.cards) if (!keep.has(uid) && !this.leaving.has(uid)) this.disposeCard(card);
    this.cardOrder = instances.map((card) => card.uid);
    instances.forEach((instance, i) => {
      if (this.cards.has(instance.uid)) return;
      const card = this.makeCard(instance); this.cards.set(instance.uid, card);
      const slot = this.slot(i, instances.length);
      card.hit.position.copyFrom(slot.position); card.hit.rotation.set(CARD_REST_PITCH, slot.angle, 0);
      if (options?.instant) { card.root.position.copyFrom(slot.position); card.root.rotation.set(CARD_REST_PITCH, slot.angle, 0); }
      else void this.moveCard(card, slot.position, CARD_REST_PITCH, slot.angle, 1, 420, i * 45);
    });
    if (!options?.fromDeck) this.layoutHand();
  }

  setSelected(uid: number | null): void { this.selected = uid; this.layoutHand(); }
  setHover(uid: number | null): void { if (this.hovered !== uid) { this.hovered = uid; this.layoutHand(); } }

  async playCardAnim(uid: number, exhaust: boolean): Promise<void> {
    const card = this.cards.get(uid);
    if (!card) return;
    this.leaving.add(uid); card.hit.setEnabled(false); this.cardOrder = this.cardOrder.filter((id) => id !== uid); this.layoutHand();
    await this.moveCard(card, new Vector3(0, 1.3, 0.8), 0.35, 0, 1.65, 250);
    if (card.root.isDisposed()) return;
    this.burst(new Vector3(0, 1.3, 0.8), exhaust ? "#b7e64a" : "#bdb69c", 28, 0.65);
    await this.moveCard(card, exhaust ? new Vector3(0, 2.2, 0.2) : DISCARD, exhaust ? -0.3 : Math.PI / 2, -0.25, exhaust ? 0 : 1, 270);
    this.leaving.delete(uid); this.disposeCard(card);
  }

  async discardHandAnim(uids: number[]): Promise<void> {
    this.cardOrder = [];
    await Promise.all(uids.map(async (uid, i) => {
      const card = this.cards.get(uid); if (!card) return;
      this.leaving.add(uid); card.hit.setEnabled(false);
      await this.moveCard(card, DISCARD, Math.PI / 2, -0.2, 1, 260, i * 24);
      this.leaving.delete(uid); this.disposeCard(card);
    }));
  }

  clearHandInstant(): void {
    this.tweens.clear();
    for (const card of [...this.cards.values()]) this.disposeCard(card);
    this.cardOrder = []; this.leaving.clear(); this.selected = null; this.hovered = null;
  }

  private disposeCard(card: PhysicalCard): void {
    this.tweens.cancelTag(`card:${card.uid}`);
    card.hit.dispose(); card.root.dispose(false, false);
    for (const mat of card.mats) mat.dispose(false, false);
    this.cards.delete(card.uid);
  }

  async spawnEnemy(def: EnemyDef): Promise<void> {
    this.disposeEnemy();
    const root = new TransformNode(def.title, this.scene);
    root.position.set(0, 0.40, -0.30);
    this.enemyRoot = root;
    const height = def.boss ? 3.25 : def.elite ? 3.1 : 2.9;
    const texture = new Texture(getEnemyImageURL(def.archetype), this.scene, false, true);
    texture.hasAlpha = true; this.enemyTex = texture;
    const mat = material(this.scene, "Printed bestiary apparition", "#bbbfa7", 0.5);
    mat.diffuseTexture = texture; mat.emissiveTexture = texture;
    mat.useAlphaFromDiffuseTexture = true;
    mat.transparencyMode = Material.MATERIAL_ALPHATESTANDBLEND;
    mat.alphaCutOff = 0.1; mat.backFaceCulling = false;
    mat.specularColor.set(0, 0, 0);
    mat.emissiveColor.set(0.17, 0.21, 0.16);
    this.enemyMat = mat;
    const sprite = CreatePlane("Bestiary plate — target", { width: height * 2 / 3, height }, this.scene);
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
    let x = 0, y = 0.40 + idle, z = -0.3, angle = 0, alpha = 0.91, scale = 1;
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

  projectEnemy(): { x: number; y: number } { return this.project(new Vector3(0, 2.0, -0.1)); }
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
    const pick = (x: number, y: number) => this.scene.pick(x, y, (mesh) => {
      if (!mesh.isEnabled()) return false;
      const meta = mesh.metadata;
      if (meta?.enemy) return true;
      if (meta?.uid === undefined || this.leaving.has(meta.uid)) return false;
      // Stable resting footprint + the visible raised face. The union cannot
      // fall out from under a stationary pointer when a hover tween runs.
      return !!meta.cardHit || !!meta.cardFace && (meta.uid === this.hovered || meta.uid === this.selected);
    });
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
      this.cb.onCardHover(meta?.uid ?? null, event.clientX, event.clientY);
    }, { signal });
    this.canvas.addEventListener("pointerup", (event) => {
      if (pointerId !== event.pointerId) return;
      if (!dragging) {
        const rect = this.canvas.getBoundingClientRect(), hit = pick(event.clientX - rect.left, event.clientY - rect.top), meta = hit?.pickedMesh?.metadata;
        if (meta?.uid !== undefined) this.cb.onCardPicked(meta.uid);
        else if (meta?.enemy) this.cb.onEnemyPicked();
      }
      if (this.canvas.hasPointerCapture(event.pointerId)) this.canvas.releasePointerCapture(event.pointerId);
      pointerId = null;
    }, { signal });
    this.canvas.addEventListener("pointercancel", () => { pointerId = null; dragging = false; }, { signal });
    this.canvas.addEventListener("pointerleave", () => { this.pointer.set(0, 0); this.cb.onEnemyHover(false); this.cb.onCardHover(null, 0, 0); }, { signal });
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true; this.running = false;
    this.abort.abort(); this.observer.disconnect(); this.tweens.clear();
    this.engine.stopRenderLoop(); this.print.dispose(); this.scene.dispose(); this.engine.dispose();
  }
}
