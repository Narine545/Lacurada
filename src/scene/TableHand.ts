import type { Scene } from "@babylonjs/core/scene";
import type { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { Constants } from "@babylonjs/core/Engines/constants";
import { originalCardColour } from "./cardColour";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { CARD_BACK_URL } from "./textures";
import { HeldCardTexture } from "./HeldCardTexture";
import { HAND_LIFT, handPaintOrder, handSlot, readingHandPose, restingHandSlot, springStep } from "./handLayout";
import type { Quad, Point } from "../ui/projective";

export interface HandCardState { uid: number; defId: string; selected: boolean; disabled: boolean; attack: number; health: number; index: number }
export interface HandCardProjection { uid: number; hit: Quad; face: Quad; textureReady: boolean; raised: boolean; selected: boolean; order: number }
interface Leaf {
  state: HandCardState; slot: TransformNode; visual: Mesh; hitbox: Mesh; stock: Mesh; reverse: Mesh;
  material: StandardMaterial; print: HeldCardTexture; ready: boolean; hidden: boolean; fresh: boolean;
  values: number[]; velocities: number[];
}

/** Actual camera-parented pieces of stock, with rules typography on each face.
 * The DOM mirrors their keyboard-accessible colliders and load fallback.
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
  private fill: DirectionalLight;

  constructor(private scene: Scene, private camera: FreeCamera) {
    this.root = new TransformNode("handRoot — held in front of the Reader", scene);
    this.root.parent = camera;
    this.root.position.set(0, -.55, 1.35);
    this.root.rotation.x = -.08;
    this.fill = new DirectionalLight("Soft light on the held stock", new Vector3(.15, -.3, 1), scene);
    this.fill.parent = camera; this.fill.diffuse = Color3.FromHexString("#ffe6c5"); this.fill.intensity = 1.45; this.fill.renderPriority = 10;
    // One GPU compositor: the held stock always occludes the table. Within the
    // fan paint whole pieces back-to-front, never intersecting their corners.
    scene.setRenderingOrder(2, (a,b)=>(a.getMesh().alphaIndex-b.getMesh().alphaIndex));
    this.edge = new StandardMaterial("Dark, unframed card stock", scene);
    this.edge.diffuseColor = Color3.FromHexString("#15170f");
    this.edge.emissiveColor = Color3.FromHexString("#0b0e09"); this.edge.specularColor.set(0, 0, 0);
    this.back = new StandardMaterial("Held card — real printed reverse", scene);
    this.back.disableLighting = true; this.back.diffuseColor.set(0, 0, 0);
    this.back.emissiveTexture = this.texture(CARD_BACK_URL); this.back.backFaceCulling = true;originalCardColour(this.back);
    for(const mat of [this.edge,this.back]){mat.disableDepthWrite=true;mat.depthFunction=Constants.ALWAYS;}
  }
  private texture(url: string): Texture {
    let texture = this.textures.get(url);
    if (!texture) { texture = new Texture(url, this.scene); texture.anisotropicFilteringLevel = 8; this.textures.set(url, texture); }
    return texture;
  }
  sync(cards: readonly HandCardState[]): void {
    const keep = new Set(cards.map(c => c.uid));
    for (const [uid, leaf] of this.leaves) if (!keep.has(uid)) { this.fill.includedOnlyMeshes=this.fill.includedOnlyMeshes.filter(m=>m!==leaf.visual); leaf.slot.dispose(); leaf.material.dispose(); leaf.print.dispose(); this.leaves.delete(uid); }
    this.order = cards.map(c => c.uid);
    for (const state of cards) {
      const previous = this.leaves.get(state.uid);
      if (previous) {
        const changed=previous.state.defId!==state.defId || previous.state.attack!==state.attack || previous.state.health!==state.health || previous.state.index!==state.index || previous.state.selected!==state.selected;
        previous.state = state;
        if(changed)previous.print.update(state);
        previous.print.setDetail(cards.length<=12 || state.uid===this.hover || state.selected ? 2 : 1);
        continue;
      }
      const slot = new TransformNode(`slotNode:${state.uid}`, this.scene); slot.parent = this.root;
      const visual = CreatePlane(`visualNode:${state.uid}`, { width: 1, height: 1.5 }, this.scene); visual.parent = slot;
      visual.isPickable = false; visual.renderingGroupId = 2; visual.metadata = { handFace: state.uid, original: state.defId };
      const mat = new StandardMaterial(`Opaque original — ${state.defId}:${state.uid}`, this.scene);
      mat.diffuseColor.set(1, 1, 1); mat.emissiveColor.set(.10, .09, .075); mat.specularColor.set(.08, .065, .045); mat.specularPower=80;
      originalCardColour(mat);mat.maxSimultaneousLights=6;mat.disableDepthWrite=true;mat.depthFunction=Constants.ALWAYS;
      const print = new HeldCardTexture(this.scene, state, () => { const leaf=this.leaves.get(state.uid);if(leaf)leaf.ready=true; }, cards.length<=12 ? 2 : 1); mat.diffuseTexture = print.texture;
      visual.material = mat;this.fill.includedOnlyMeshes.push(visual);
      const stock = CreateBox(`Thin stock:${state.uid}`, { width: .998, height: 1.498, depth: .007 }, this.scene);
      stock.parent = visual; stock.position.z = .004; stock.material = this.edge; stock.isPickable = false; stock.renderingGroupId = 2;
      const reverse = CreatePlane(`Held reverse:${state.uid}`, { width: 1, height: 1.5 }, this.scene);
      reverse.parent = visual; reverse.position.z = .008; reverse.rotation.y = Math.PI;
      reverse.metadata={originalCard:true};reverse.material = this.back; reverse.isPickable = false; reverse.renderingGroupId = 2;
      const hitbox = CreatePlane(`hitboxMesh:${state.uid}`, { width: 1, height: 1.5 }, this.scene);
      hitbox.parent = slot; hitbox.visibility = 0; hitbox.isPickable = true; hitbox.metadata = { handHit: state.uid };
      const leaf: Leaf = { state, slot, visual, hitbox, stock, reverse, material: mat, print, ready: false, hidden: false, fresh: true, values: Array(10).fill(0), velocities: Array(10).fill(0) };
      this.leaves.set(state.uid, leaf);
    }
    if (this.hover !== null && !keep.has(this.hover)) this.hover = null;
  }
  whenReady(uid:number):Promise<void> {return this.leaves.get(uid)?.print.loaded??Promise.resolve();}
  flightCard(uid:number):{world:import("@babylonjs/core/Maths/math.vector").Matrix;front:StandardMaterial;back:StandardMaterial;edge:StandardMaterial}|null {
    const leaf=this.leaves.get(uid);if(!leaf)return null;leaf.visual.computeWorldMatrix(true);
    return{world:leaf.visual.getWorldMatrix().clone(),front:leaf.material,back:this.back,edge:this.edge};
  }
  lightFlight(mesh:Mesh):()=>void {this.fill.includedOnlyMeshes.push(mesh);return()=>{this.fill.includedOnlyMeshes=this.fill.includedOnlyMeshes.filter(m=>m!==mesh);};}
  setHover(uid: number | null, x = 0, y = 0): void {
    this.hover = uid;
    if(this.order.length>12)for(const[id,leaf]of this.leaves)leaf.print.setDetail(id===uid||leaf.state.selected?2:1);
    this.pointer.x = Math.max(-1, Math.min(1, x)); this.pointer.y = Math.max(-1, Math.min(1, y));
  }
  setVisible(uid: number, visible: boolean): void { const leaf = this.leaves.get(uid); if (leaf) leaf.hidden = !visible; }

  update(dt: number, width: number, height: number, lower: number, reduced: boolean, instant = false): void {
    const suspended = document.body.classList.contains("modal-open");
    this.root.setEnabled(!suspended);
    const z = 1.35, halfY = z * Math.tan(this.camera.fov / 2), halfX = halfY * width / Math.max(1, height);
    const cardPixels = Math.min(360, Math.max(height < 460 ? 145 : 200, height * .42), width * .68);
    const cardWidth = cardPixels / height * 2 * halfY / 1.5;
    const available = Math.max(1.7, halfX * 1.76 / cardWidth);
    [this.lowering, this.lowerVelocity] = reduced || instant ? [lower, 0] : springStep(this.lowering, this.lowerVelocity, lower, dt, 15);
    this.root.position.set(-halfX * .08, -halfY * (.91 + this.lowering * .56), z);
    this.root.scaling.setAll(cardWidth);
    const hovered = this.order.findIndex(uid => uid === this.hover), selected = this.order.findIndex(uid => this.leaves.get(uid)!.state.selected);
    const wanted = selected>=0 ? selected : hovered>=0 && !this.leaves.get(this.order[hovered])!.state.disabled ? hovered : -1;
    // Return the previous card through its clear front corridor before lifting
    // another. Two opposite corners never scissor through one another.
    const returning = this.order.some((uid,i) => i !== wanted && this.leaves.get(uid)!.values[5] > .24);
    const focused = returning ? -1 : wanted, placing = document.body.classList.contains("placing");
    const space = {height, halfY, cardWidth, rootY:this.root.position.y, depth:z, localZ:0, tilt:this.root.rotation.x};
    // Hover is only a modest browsing lift. Open a lateral corridor instead
    // of launching the entire card above the table to clear its neighbours.
    let focusX=0,focusScale=1,focusLift=0,focusForward=0;
    if(focused>=0){
      const base=restingHandSlot(focused,this.order.length,available),pose=handSlot(focused,this.order.length,focused,-1,available);
      focusForward=placing?-.045:pose.forward;
      if(placing)focusLift=.28;
      else {
        const fit=readingHandPose({...space,localZ:base.z+focusForward},height<470?60:90,height-32,width);
        focusLift=fit.y-base.y;focusScale=fit.scale;
      }
      const faceZ=z+((base.y+focusLift)*Math.sin(space.tilt)+(base.z+focusForward)*Math.cos(space.tilt))*cardWidth;
      const half=halfX*Math.max(.1,1-24/width)*faceZ/z/cardWidth,centre=halfX*.08/cardWidth,pad=.64*focusScale;
      focusX=Math.max(centre-half+pad,Math.min(centre+half-pad,base.x));
    }
    this.order.forEach((uid, index) => {
      const leaf = this.leaves.get(uid)!, base = restingHandSlot(index, this.order.length, available);
      const raised = handSlot(index, this.order.length, leaf.state.disabled && !leaf.state.selected ? -1 : focused, -1, available);
      let readingScale=1;
      if(index===focused){raised.x=focusX;raised.lift=focusLift;raised.forward=focusForward;readingScale=focusScale;}
      else if(focused>=0 && !placing){
        const spacing=Math.min(.62,(available-1)/Math.max(1,this.order.length-1));
        const distance=1.16*focusScale+Math.max(0,Math.abs(index-focused)-1)*spacing;
        raised.x=index<focused?Math.min(raised.x,focusX-distance):Math.max(raised.x,focusX+distance);
        // Keep the resting collider exactly where it was; only the stock fans
        // aside. Stable whole-face input is not replaced by a raised overlay.
      }
      const following = index === focused && !placing && !leaf.state.disabled;
      const targets = [base.x, base.y, base.z, base.angle, raised.x - base.x, raised.lift, raised.forward,
        following ? -.015 - this.pointer.y * .025 : 0, following ? this.pointer.x * .035 : 0, readingScale];
      targets.forEach((target, i) => {
        [leaf.values[i], leaf.velocities[i]] = reduced || instant || leaf.fresh ? [target, 0] : springStep(leaf.values[i], leaf.velocities[i], target, dt, i < 4 ? 16 : 11);
      });
      const v = leaf.values;
      // The entire resting face is a stable collider; its exposed moving face
      // is part of the same native button, not a detached overlay target.
      leaf.hitbox.scaling.setAll(1); leaf.hitbox.position.setAll(0);
      leaf.slot.position.set(v[0], v[1], v[2]); leaf.slot.rotation.z = v[3];
      const lift=Math.max(0,Math.min(1,v[5]/HAND_LIFT));
      const c=Math.cos(v[3]),s=Math.sin(v[3]);
      // Lift along the camera's up axis, not the rotated slot's diagonal.
      leaf.visual.scaling.setAll(v[9]);
      leaf.visual.position.set(v[4]*c+v[5]*s, -v[4]*s+v[5]*c, v[6]); leaf.visual.rotation.set(v[7]*lift*lift, v[8]*lift*lift, -v[3]*lift);
      // The card slides OUT from beneath its right neighbour, then back
      // UNDER it. Raising never promotes a mesh to a different paint layer.
      // A lateral opening, not a different paint layer, reveals its full face.
      const rank=handPaintOrder(index);
      leaf.stock.alphaIndex=rank;leaf.reverse.alphaIndex=rank+1;leaf.visual.alphaIndex=rank+2;
      leaf.print.texture.level=1+lift*.07;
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
    return this.order.map(uid => {
      const leaf = this.leaves.get(uid)!, raised = leaf.state.selected || this.hover === uid;
      return { uid, hit: quad(leaf.hitbox), face: quad(leaf.visual), textureReady: leaf.ready, raised, selected:leaf.state.selected, order: leaf.visual.alphaIndex };
    });
  }
  dispose(): void {
    this.fill.dispose(); this.root.dispose(); for (const leaf of this.leaves.values()) {leaf.material.dispose();leaf.print.dispose();}
    this.edge.dispose(); this.back.dispose(); for (const texture of this.textures.values()) texture.dispose(); this.leaves.clear();
  }
}
