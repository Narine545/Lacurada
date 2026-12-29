import type { Scene } from "@babylonjs/core/scene";
import type { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { CARD_BACK_URL } from "./textures";
import { HeldCardTexture } from "./HeldCardTexture";
import { handSlot, restingHandSlot, springStep } from "./handLayout";
import type { Quad, Point } from "../ui/projective";

export interface HandCardState { uid: number; defId: string; selected: boolean; disabled: boolean; attack: number; health: number; index: number }
export interface HandCardProjection { uid: number; hit: Quad; face: Quad; textureReady: boolean; raised: boolean; order: number }
interface Leaf {
  state: HandCardState; slot: TransformNode; visual: Mesh; hitbox: Mesh; stock: Mesh; reverse: Mesh;
  material: StandardMaterial; print: HeldCardTexture; ready: boolean; hidden: boolean; fresh: boolean;
  values: number[]; velocities: number[];
}

/** Actual camera-parented pieces of stock, with rules typography on each face.
 * The DOM mirrors their static, keyboard-accessible colliders and load fallback.
 * Hierarchy: handRoot → slotNode → visualNode / static hitboxMesh. */
export class TableHand {
  readonly root: TransformNode;
  private leaves = new Map<number, Leaf>();
  private order: number[] = [];
  private textures = new Map<string, Texture>();
  private edge: StandardMaterial;
  private back: StandardMaterial;
  private hover: number | null = null;
  private pointer = { x: 0, y: 0 };
  private lowering = 0;
  private lowerVelocity = 0;

  constructor(private scene: Scene, private camera: FreeCamera) {
    this.root = new TransformNode("handRoot — held in front of the Reader", scene);
    this.root.parent = camera;
    this.root.position.set(0, -.55, 1.35);
    this.root.rotation.x = -.22;
    this.edge = new StandardMaterial("Dark, unframed card stock", scene);
    this.edge.diffuseColor = Color3.FromHexString("#15170f");
    this.edge.emissiveColor = Color3.FromHexString("#0b0e09"); this.edge.specularColor.set(0, 0, 0);
    this.back = new StandardMaterial("Held card — real printed reverse", scene);
    this.back.disableLighting = true; this.back.diffuseColor.set(0, 0, 0);
    this.back.emissiveTexture = this.texture(CARD_BACK_URL); this.back.backFaceCulling = true;
  }
  private texture(url: string): Texture {
    let texture = this.textures.get(url);
    if (!texture) { texture = new Texture(url, this.scene); texture.anisotropicFilteringLevel = 8; this.textures.set(url, texture); }
    return texture;
  }
  sync(cards: readonly HandCardState[]): void {
    const keep = new Set(cards.map(c => c.uid));
    for (const [uid, leaf] of this.leaves) if (!keep.has(uid)) { leaf.slot.dispose(); leaf.material.dispose(); leaf.print.dispose(); this.leaves.delete(uid); }
    this.order = cards.map(c => c.uid);
    for (const state of cards) {
      const previous = this.leaves.get(state.uid);
      if (previous) {
        const changed=previous.state.attack!==state.attack || previous.state.health!==state.health || previous.state.index!==state.index;
        previous.state = state;
        if(changed){previous.print.dispose();previous.ready=false;previous.print=new HeldCardTexture(this.scene,state,()=>{if(this.leaves.get(state.uid)===previous)previous.ready=true;});previous.material.emissiveTexture=previous.print.texture;}
        continue;
      }
      const slot = new TransformNode(`slotNode:${state.uid}`, this.scene); slot.parent = this.root;
      const visual = CreatePlane(`visualNode:${state.uid}`, { width: 1, height: 1.5 }, this.scene); visual.parent = slot;
      visual.isPickable = false; visual.renderingGroupId = 2; visual.metadata = { handFace: state.uid, original: state.defId };
      const mat = new StandardMaterial(`Opaque original — ${state.defId}:${state.uid}`, this.scene);
      mat.disableLighting = true; mat.diffuseColor.set(0, 0, 0); mat.emissiveColor.set(0, 0, 0); mat.specularColor.set(0, 0, 0);
      const print = new HeldCardTexture(this.scene, state, () => { const leaf=this.leaves.get(state.uid);if(leaf)leaf.ready=true; }); mat.emissiveTexture = print.texture;
      visual.material = mat;
      const stock = CreateBox(`Thin stock:${state.uid}`, { width: .998, height: 1.498, depth: .007 }, this.scene);
      stock.parent = visual; stock.position.z = .004; stock.material = this.edge; stock.isPickable = false; stock.renderingGroupId = 2;
      const reverse = CreatePlane(`Held reverse:${state.uid}`, { width: 1, height: 1.5 }, this.scene);
      reverse.parent = visual; reverse.position.z = .008; reverse.rotation.y = Math.PI;
      reverse.material = this.back; reverse.isPickable = false; reverse.renderingGroupId = 2;
      const hitbox = CreatePlane(`hitboxMesh:${state.uid}`, { width: 1, height: 1.5 }, this.scene);
      hitbox.parent = slot; hitbox.visibility = 0; hitbox.isPickable = true; hitbox.metadata = { handHit: state.uid };
      const leaf: Leaf = { state, slot, visual, hitbox, stock, reverse, material: mat, print, ready: false, hidden: false, fresh: true, values: Array(9).fill(0), velocities: Array(9).fill(0) };
      this.leaves.set(state.uid, leaf);
    }
    if (this.hover !== null && !keep.has(this.hover)) this.hover = null;
  }
  setHover(uid: number | null, x = 0, y = 0): void {
    this.hover = uid; this.pointer.x = Math.max(-1, Math.min(1, x)); this.pointer.y = Math.max(-1, Math.min(1, y));
  }
  setVisible(uid: number, visible: boolean): void { const leaf = this.leaves.get(uid); if (leaf) leaf.hidden = !visible; }

  update(dt: number, width: number, height: number, lower: number, reduced: boolean, instant = false): void {
    const suspended = document.body.classList.contains("inspecting") || document.body.classList.contains("modal-open");
    this.root.setEnabled(!suspended);
    const z = 1.35, halfY = z * Math.tan(this.camera.fov / 2), halfX = halfY * width / Math.max(1, height);
    const cardPixels = Math.min(390, Math.max(height < 460 ? 150 : 205, height * .43), width * .69);
    const cardWidth = cardPixels / height * 2 * halfY / 1.5;
    const available = Math.max(1.7, halfX * 1.76 / cardWidth);
    [this.lowering, this.lowerVelocity] = reduced || instant ? [lower, 0] : springStep(this.lowering, this.lowerVelocity, lower, dt, 15);
    this.root.position.set(-halfX * .08, -halfY * (.98 + this.lowering * .73), z);
    this.root.scaling.setAll(cardWidth);
    const hovered = this.order.findIndex(uid => uid === this.hover), selected = this.order.findIndex(uid => this.leaves.get(uid)!.state.selected);
    this.order.forEach((uid, index) => {
      const leaf = this.leaves.get(uid)!, base = restingHandSlot(index, this.order.length, available);
      const raised = handSlot(index, this.order.length, leaf.state.disabled ? -1 : hovered, selected, available);
      const following = index === hovered && !leaf.state.disabled;
      const targets = [base.x, base.y, base.z, base.angle, raised.x - base.x, raised.lift, raised.forward,
        following ? -.07 - this.pointer.y * .085 : 0, following ? this.pointer.x * .12 : 0];
      targets.forEach((target, i) => {
        [leaf.values[i], leaf.velocities[i]] = reduced || instant || leaf.fresh ? [target, 0] : springStep(leaf.values[i], leaf.velocities[i], target, dt, i < 4 ? 18 : 22);
      });
      const v = leaf.values;
      const spacing=index+1<this.order.length?restingHandSlot(index+1,this.order.length,available).x-base.x:1;
      leaf.hitbox.scaling.x=index+1<this.order.length?Math.min(.56,spacing*.82):.92;
      leaf.hitbox.position.x=-(1-leaf.hitbox.scaling.x)/2;
      leaf.hitbox.scaling.y=.42;leaf.hitbox.position.y=.75*(1-.42);
      leaf.slot.position.set(v[0], v[1], v[2]); leaf.slot.rotation.z = v[3];
      leaf.visual.position.set(v[4], v[5], v[6]); leaf.visual.rotation.set(v[7], v[8], raised.straighten * (v[5] / .64));
      leaf.print.texture.level=1+Math.max(0,v[5])*.14;
      const visible = !leaf.hidden && leaf.ready;
      leaf.visual.isVisible = visible; leaf.stock.isVisible = visible; leaf.reverse.isVisible = visible;
      leaf.hitbox.isPickable = !leaf.state.disabled && !suspended;
      leaf.fresh = false;
    });
    this.root.computeWorldMatrix(true);
  }
  project(project: (p: Vector3) => Point): HandCardProjection[] {
    const quad = (mesh: Mesh): Quad => {
      mesh.computeWorldMatrix(true);
      return [[-.5, .75, 0], [.5, .75, 0], [.5, -.75, 0], [-.5, -.75, 0]].map(p => project(Vector3.TransformCoordinates(new Vector3(...p), mesh.getWorldMatrix()))) as Quad;
    };
    return this.order.map((uid, i) => {
      const leaf = this.leaves.get(uid)!, raised = leaf.state.selected || this.hover === uid;
      return { uid, hit: quad(leaf.hitbox), face: quad(leaf.visual), textureReady: leaf.ready, raised, order: raised ? 100 + i : i };
    });
  }
  dispose(): void {
    this.root.dispose(); for (const leaf of this.leaves.values()) {leaf.material.dispose();leaf.print.dispose();}
    this.edge.dispose(); this.back.dispose(); for (const texture of this.textures.values()) texture.dispose(); this.leaves.clear();
  }
}
