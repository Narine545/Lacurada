import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { CreateTorus } from "@babylonjs/core/Meshes/Builders/torusBuilder";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import type { EnemyArchetype } from "../game/types";

/* ------------------------------------------------------------------ */
/*  Enemy sculptures built from primitives, echoing the references:   */
/*  the red many-armed King of Bile holding crowns, the sun-face,     */
/*  the wandering skeleton knight. Parts flagged with userData.sway   */
/*  are animated idly by the table scene.                             */
/* ------------------------------------------------------------------ */

export interface EnemyModel {
  root: TransformNode;
  swayParts: { node: TransformNode; phase: number; amp: number; speed: number; baseZ: number; baseX: number }[];
  mats: StandardMaterial[];
  eyePos: Vector3;
}

class Builder {
  mats: StandardMaterial[] = [];
  swayParts: EnemyModel["swayParts"] = [];
  constructor(private scene: Scene) {}

  mat(name: string, color: string, opts?: { emissive?: string; rough?: number; alpha?: number }): StandardMaterial {
    const m = new StandardMaterial(name, this.scene);
    m.diffuseColor = Color3.FromHexString(color);
    m.roughness = opts?.rough ?? 0.9;
    m.specularColor = new Color3(0.08, 0.08, 0.08);
    if (opts?.emissive) m.emissiveColor = Color3.FromHexString(opts.emissive);
    if (opts?.alpha !== undefined) { m.alpha = opts.alpha; m.transparencyMode = StandardMaterial.MATERIAL_ALPHABLEND; }
    this.mats.push(m);
    return m;
  }

  node(name: string, parent: TransformNode, x = 0, y = 0, z = 0): TransformNode {
    const n = new TransformNode(name, this.scene);
    n.parent = parent;
    n.position = new Vector3(x, y, z);
    return n;
  }

  box(parent: TransformNode | Mesh, name: string, w: number, h: number, d: number, x: number, y: number, z: number, mat: StandardMaterial, rot?: [number, number, number]): Mesh {
    const m = CreateBox(name, { width: w, height: h, depth: d }, this.scene);
    m.parent = parent; m.position = new Vector3(x, y, z); m.material = mat;
    if (rot) m.rotation = new Vector3(rot[0], rot[1], rot[2]);
    m.receiveShadows = true;
    return m;
  }

  cyl(parent: TransformNode | Mesh, name: string, dia: number, topDia: number, h: number, x: number, y: number, z: number, mat: StandardMaterial, rot?: [number, number, number]): Mesh {
    const m = CreateCylinder(name, { diameter: dia, diameterTop: topDia, height: h, tessellation: 14 }, this.scene);
    m.parent = parent; m.position = new Vector3(x, y, z); m.material = mat;
    if (rot) m.rotation = new Vector3(rot[0], rot[1], rot[2]);
    m.receiveShadows = true;
    return m;
  }

  sph(parent: TransformNode | Mesh, name: string, dia: number, x: number, y: number, z: number, mat: StandardMaterial, scale?: [number, number, number]): Mesh {
    const m = CreateSphere(name, { diameter: dia, segments: 18 }, this.scene);
    m.parent = parent; m.position = new Vector3(x, y, z); m.material = mat;
    if (scale) m.scaling = new Vector3(scale[0], scale[1], scale[2]);
    m.receiveShadows = true;
    return m;
  }

  torus(parent: TransformNode | Mesh, name: string, dia: number, thick: number, x: number, y: number, z: number, mat: StandardMaterial, rot?: [number, number, number]): Mesh {
    const m = CreateTorus(name, { diameter: dia, thickness: thick, tessellation: 20 }, this.scene);
    m.parent = parent; m.position = new Vector3(x, y, z); m.material = mat;
    if (rot) m.rotation = new Vector3(rot[0], rot[1], rot[2]);
    return m;
  }

  sway(node: TransformNode, amp: number, speed: number, phase = Math.random() * 6): void {
    this.swayParts.push({ node, phase, amp, speed, baseZ: node.rotation.z, baseX: node.rotation.x });
  }

  /** a two-segment limb hanging from `shoulder` along -Y of the group */
  limb(parent: TransformNode, name: string, shoulder: Vector3, upperLen: number, foreLen: number, rad: number, mat: StandardMaterial, opts?: { rotZ?: number; bend?: number; hand?: (g: TransformNode) => void; swayAmp?: number; swaySpeed?: number }): TransformNode {
    const g = this.node(name, parent, shoulder.x, shoulder.y, shoulder.z);
    g.rotation.z = opts?.rotZ ?? 0;
    this.cyl(g, name + "_up", rad * 2, rad * 1.7, upperLen, 0, -upperLen / 2, 0, mat);
    const fore = this.node(name + "_fore", g, 0, -upperLen, 0);
    fore.rotation.x = opts?.bend ?? 0.3;
    this.cyl(fore, name + "_fo", rad * 1.7, rad * 1.3, foreLen, 0, -foreLen / 2, 0, mat);
    const hand = this.node(name + "_hand", fore, 0, -foreLen, 0);
    if (opts?.hand) opts.hand(hand);
    else this.sph(hand, name + "_paw", rad * 2.1, 0, 0, 0, mat);
    if (opts?.swayAmp) this.sway(g, opts.swayAmp, opts?.swaySpeed ?? 1.4);
    return g;
  }
}

function clawHand(b: Builder, mat: StandardMaterial, n = 3, len = 0.16) {
  return (g: TransformNode) => {
    b.sph(g, "palm", 0.11, 0, 0, 0, mat);
    for (let i = 0; i < n; i++) {
      const a = (i - (n - 1) / 2) * 0.5;
      b.cyl(g, "finger", 0.035, 0.004, len, Math.sin(a) * 0.07, -len / 2 - 0.03, Math.cos(a) * 0.02, mat, [0.3, 0, a]);
    }
  };
}

/* ---------------- per-archetype builders ---------------- */

function buildDubious(b: Builder, root: TransformNode): Vector3 {
  const skin = b.mat("dub_skin", "#a8b878", { emissive: "#2c3a12" });
  const cloth = b.mat("dub_cloth", "#23291e");
  const dark = b.mat("dub_dark", "#0b0d09");
  // legs mid-dance
  b.cyl(root, "legL", 0.2, 0.15, 0.95, -0.3, 0.5, 0.05, cloth, [0.15, 0, 0.25]);
  b.cyl(root, "legR", 0.2, 0.15, 0.95, 0.36, 0.5, -0.1, cloth, [-0.2, 0, -0.4]);
  b.sph(root, "footL", 0.2, -0.42, 0.06, 0.16, dark, [1, 0.5, 1.4]);
  b.sph(root, "footR", 0.2, 0.55, 0.08, -0.2, dark, [1, 0.5, 1.4]);
  // hunched torso
  const torso = b.node("torso", root, 0, 1.05, 0);
  torso.rotation.x = 0.42;
  b.cyl(torso, "chest", 0.62, 0.45, 1.05, 0, 0.45, 0, cloth);
  b.sph(torso, "belly", 0.55, 0, 0.1, 0.08, cloth, [1, 1, 0.9]);
  // long thin arms that swing like a dancer
  b.limb(torso, "armL", new Vector3(-0.34, 0.85, 0), 0.8, 0.75, 0.075, skin, { rotZ: 0.7, bend: 0.5, hand: clawHand(b, skin, 4, 0.2), swayAmp: 0.22, swaySpeed: 2.1 });
  b.limb(torso, "armR", new Vector3(0.34, 0.85, 0), 0.8, 0.75, 0.075, skin, { rotZ: -0.55, bend: 0.9, hand: clawHand(b, skin, 4, 0.2), swayAmp: 0.26, swaySpeed: 1.7 });
  // head tilted, huge grin, one eye
  const head = b.node("head", torso, 0, 1.15, 0.08);
  head.rotation.z = 0.35; head.rotation.x = -0.25;
  b.sph(head, "skull", 0.52, 0, 0.1, 0, skin, [0.92, 1.05, 0.95]);
  b.box(head, "jaw", 0.34, 0.16, 0.34, 0, -0.18, 0.06, skin);
  const eyeMat = b.mat("dub_eye", "#0a0a05", { emissive: "#b7e64a" });
  b.sph(head, "eyeL", 0.09, -0.13, 0.16, 0.22, eyeMat);
  b.sph(head, "eyeR", 0.09, 0.14, 0.13, 0.22, eyeMat);
  b.torus(head, "grin", 0.3, 0.035, 0, -0.05, 0.2, dark, [0.4, 0, Math.PI]);
  b.sway(head, 0.08, 1.9);
  return new Vector3(0, 2.2, 0);
}

function buildWitch(b: Builder, root: TransformNode): Vector3 {
  const skin = b.mat("wit_skin", "#cbb9a0");
  const cloth = b.mat("wit_cloth", "#1c1518");
  const hairMat = b.mat("wit_hair", "#3d2f26");
  const red = b.mat("wit_red", "#8e1420", { emissive: "#3d050a" });
  // tattered gown, floating — no legs (the head survived, the rest didn't matter)
  b.cyl(root, "gown", 1.0, 0.34, 1.5, 0, 0.85, 0, cloth);
  b.torus(root, "hem", 0.92, 0.07, 0, 0.18, 0, cloth, [Math.PI / 2, 0, 0]);
  b.cyl(root, "torso", 0.36, 0.3, 0.7, 0, 1.8, 0, cloth);
  b.limb(root, "armL", new Vector3(-0.22, 2.0, 0), 0.55, 0.5, 0.055, skin, { rotZ: 1.1, bend: 0.4, hand: clawHand(b, skin, 4, 0.18), swayAmp: 0.16, swaySpeed: 1.6 });
  b.limb(root, "armR", new Vector3(0.22, 2.0, 0), 0.55, 0.5, 0.055, skin, { rotZ: -1.3, bend: 0.3, hand: clawHand(b, skin, 4, 0.18), swayAmp: 0.2, swaySpeed: 1.3 });
  // the head — big, pale, hair flying like wings
  const head = b.node("head", root, 0, 2.45, 0);
  b.sph(head, "head", 0.72, 0, 0, 0, skin, [0.9, 1.02, 0.92]);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const spread = 0.42;
    b.cyl(head, "hair" + i, 0.09, 0.01, 1.0 + Math.sin(i * 7.3) * 0.25,
      Math.cos(a) * spread, Math.sin(a) * spread * 0.7 + 0.12, Math.sin(a * 3) * 0.14, hairMat,
      [Math.sin(a) * 0.9 + 0.5, 0, Math.cos(a) * 1.1]);
  }
  const dark = b.mat("wit_dark", "#070505");
  b.sph(head, "eyeL", 0.09, -0.15, 0.05, 0.3, dark);
  b.sph(head, "eyeR", 0.09, 0.15, 0.05, 0.3, dark);
  b.box(head, "mouth", 0.3, 0.07, 0.05, 0, -0.2, 0.3, dark);
  // the tongue — cut it off, mind the tongue
  const tongue = b.node("tongue", head, 0, -0.22, 0.3);
  tongue.rotation.x = 0.5;
  b.box(tongue, "tongue1", 0.13, 0.42, 0.045, 0, -0.2, 0, red);
  const t2 = b.node("tongue2", tongue, 0, -0.4, 0);
  t2.rotation.x = 0.5; t2.rotation.z = 0.3;
  b.box(t2, "tongue3", 0.11, 0.34, 0.04, 0, -0.16, 0, red);
  b.sway(tongue, 0.14, 2.3);
  b.sway(head, 0.05, 1.1);
  return new Vector3(0, 2.45, 0.2);
}

function buildGoblin(b: Builder, root: TransformNode): Vector3 {
  const iron = b.mat("gob_iron", "#3a4142", { rough: 0.55 });
  const ironDark = b.mat("gob_ironD", "#232729", { rough: 0.6 });
  const bone = b.mat("gob_bone", "#d8d0b0");
  const cloth = b.mat("gob_cloth", "#40181a");
  b.cyl(root, "legL", 0.24, 0.18, 1.0, -0.28, 0.5, 0, ironDark);
  b.cyl(root, "legR", 0.24, 0.18, 1.0, 0.28, 0.5, 0, ironDark);
  b.box(root, "bootL", 0.26, 0.16, 0.42, -0.28, 0.08, 0.08, iron);
  b.box(root, "bootR", 0.26, 0.16, 0.42, 0.28, 0.08, 0.08, iron);
  b.cyl(root, "skirt", 0.85, 0.7, 0.4, 0, 1.05, 0, cloth);
  b.cyl(root, "torso", 0.78, 0.62, 0.95, 0, 1.62, 0, iron);
  b.box(root, "breast", 0.72, 0.7, 0.3, 0, 1.68, 0.3, iron);
  b.torus(root, "belt", 0.52, 0.09, 0, 1.22, 0, bone, [Math.PI / 2, 0, 0]);
  // spiked pauldrons
  for (const dir of [-1, 1]) {
    b.sph(root, dir < 0 ? "paulL" : "paulR", 0.52, dir * 0.52, 2.02, 0, iron, [1, 0.75, 1]);
    for (let i = 0; i < 4; i++) {
      b.cyl(root, "spike", 0.07, 0.01, 0.3, dir * (0.55 + (i % 2) * 0.15), 2.3 + Math.floor(i / 2) * 0.14, (i % 2 - 0.5) * 0.3, bone, [0.4, 0, dir * -0.5]);
    }
  }
  // sword arm raised, shield arm low
  const swordArm = b.limb(root, "swArm", new Vector3(0.5, 1.95, 0), 0.55, 0.5, 0.11, iron, {
    rotZ: -2.4, bend: 0.2, swayAmp: 0.05, swaySpeed: 1.2,
    hand: (g) => {
      b.sph(g, "gaunt", 0.16, 0, 0, 0, ironDark);
      b.box(g, "blade", 0.07, 0.95, 0.02, 0, -0.62, 0, bone, [0, 0, 0.12]);
      b.box(g, "guard", 0.3, 0.06, 0.06, 0, -0.14, 0, ironDark);
    },
  });
  void swordArm;
  b.limb(root, "shArm", new Vector3(-0.5, 1.95, 0), 0.55, 0.5, 0.11, iron, {
    rotZ: 0.35, bend: 0.9,
    hand: (g) => {
      b.sph(g, "gaunt", 0.16, 0, 0, 0, ironDark);
      const shield = b.box(g, "shield", 0.62, 0.95, 0.08, -0.1, -0.42, 0.1, ironDark, [0.2, 0, 0]);
      shield.scaling.y = 1;
      b.box(g, "shieldCv", 0.4, 0.62, 0.04, -0.1, -0.42, 0.2, iron, [0.2, 0, 0]);
    },
  });
  // helmet with the grinning goblin visage
  const head = b.node("head", root, 0, 2.42, 0);
  b.cyl(head, "helm", 0.55, 0.5, 0.62, 0, 0.08, 0, iron);
  b.sph(head, "helmTop", 0.56, 0, 0.38, 0, iron, [1, 0.6, 1]);
  b.box(head, "faceplate", 0.44, 0.5, 0.1, 0, -0.12, 0.26, ironDark);
  const eyeMat = b.mat("gob_eye", "#081008", { emissive: "#b7e64a" });
  b.sph(head, "eyeL", 0.085, -0.14, 0.08, 0.3, eyeMat);
  b.sph(head, "eyeR", 0.085, 0.14, 0.08, 0.3, eyeMat);
  for (let i = 0; i < 5; i++) b.box(head, "tooth", 0.06, 0.13, 0.03, -0.12 + i * 0.06, -0.26, 0.3, bone);
  b.cyl(head, "crest", 0.06, 0.01, 0.4, 0, 0.55, -0.05, cloth, [0, 0, 0.15]);
  return new Vector3(0, 2.4, 0.2);
}

function buildStench(b: Builder, root: TransformNode): Vector3 {
  const flesh = b.mat("ste_flesh", "#5d6636", { rough: 1 });
  const flesh2 = b.mat("ste_flesh2", "#6e5a40", { rough: 1 });
  const bone = b.mat("ste_bone", "#cfc39e");
  const dark = b.mat("ste_dark", "#12100a");
  b.cyl(root, "legL", 0.34, 0.26, 0.9, -0.42, 0.45, 0, flesh2, [0, 0, 0.15]);
  b.cyl(root, "legR", 0.34, 0.26, 0.9, 0.42, 0.45, 0, flesh2, [0, 0, -0.15]);
  // bloated amalgam torso
  b.sph(root, "belly", 1.5, 0, 1.25, 0, flesh, [1.05, 0.95, 0.9]);
  b.sph(root, "chest", 1.2, 0, 2.0, 0, flesh2, [1.05, 0.9, 0.9]);
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4;
    b.cyl(root, "boneSpike", 0.09, 0.01, 0.42, Math.cos(a) * 0.68, 1.5 + Math.sin(i * 3.1) * 0.65, Math.sin(a) * 0.6 + 0.2, bone, [Math.sin(a) * 0.8, 0, Math.cos(a) * 0.8]);
  }
  b.torus(root, "chain", 0.62, 0.06, 0, 2.35, 0.1, bone, [Math.PI / 2.4, 0, 0.4]);
  // four arms, each from somebody else
  b.limb(root, "armL1", new Vector3(-0.62, 2.25, 0), 0.7, 0.65, 0.13, flesh, { rotZ: 1.15, bend: 0.5, hand: clawHand(b, flesh, 3, 0.2), swayAmp: 0.18, swaySpeed: 1.5 });
  b.limb(root, "armL2", new Vector3(-0.68, 1.75, 0.1), 0.65, 0.6, 0.12, flesh2, { rotZ: 0.75, bend: 0.8, hand: clawHand(b, flesh2, 3, 0.2), swayAmp: 0.22, swaySpeed: 1.9 });
  b.limb(root, "armR1", new Vector3(0.62, 2.25, 0), 0.7, 0.65, 0.13, flesh2, { rotZ: -1.0, bend: 0.35, hand: clawHand(b, flesh2, 3, 0.2), swayAmp: 0.2, swaySpeed: 1.4 });
  b.limb(root, "armR2", new Vector3(0.68, 1.75, 0.1), 0.65, 0.6, 0.12, flesh, { rotZ: -0.65, bend: 0.9, hand: clawHand(b, flesh, 3, 0.2), swayAmp: 0.24, swaySpeed: 2.2 });
  // three heads arguing
  const headDefs: [number, number, number, number, number][] = [
    [-0.38, 2.95, 0.05, 0.62, 0.4], [0.05, 3.2, 0.12, 0.78, -0.2], [0.45, 2.9, -0.02, 0.58, -0.5],
  ];
  headDefs.forEach(([x, y, z, d, rz], i) => {
    const head = b.node("head" + i, root, x, y, z);
    head.rotation.z = rz;
    b.sph(head, "skull", d, 0, 0, 0, i === 1 ? flesh : flesh2, [0.9, 1, 0.95]);
    b.box(head, "mouth", d * 0.4, d * 0.12, 0.05, 0, -d * 0.22, d * 0.42, dark);
    const eyeMat = b.mat("ste_eye" + i, "#0a0a05", { emissive: "#d8e64a" });
    b.sph(head, "eyeL", d * 0.13, -d * 0.18, d * 0.1, d * 0.4, eyeMat);
    b.sph(head, "eyeR", d * 0.13, d * 0.18, d * 0.1, d * 0.4, eyeMat);
    b.sway(head, 0.07, 1.3 + i * 0.4);
  });
  return new Vector3(0, 3.1, 0.2);
}

function buildGhostMother(b: Builder, root: TransformNode): Vector3 {
  const cloth = b.mat("gho_cloth", "#cfc8ba", { alpha: 0.92, rough: 1 });
  const cloth2 = b.mat("gho_cloth2", "#a89f8e", { alpha: 0.9, rough: 1 });
  const dark = b.mat("gho_dark", "#060605");
  // layered shroud tiers, widest at the grave
  b.cyl(root, "tier1", 1.7, 1.3, 0.7, 0, 0.5, 0, cloth2);
  b.cyl(root, "tier2", 1.35, 1.0, 0.75, 0, 1.15, 0, cloth);
  b.cyl(root, "tier3", 1.0, 0.72, 0.8, 0, 1.8, 0, cloth2);
  b.cyl(root, "torso", 0.62, 0.5, 0.85, 0, 2.45, 0, cloth);
  // veil over the head, trailing behind
  const head = b.node("head", root, 0, 3.12, 0.02);
  b.sph(head, "veilHead", 0.56, 0, 0, 0, cloth, [0.9, 1.05, 0.95]);
  b.cyl(head, "veilTrail", 0.5, 0.85, 1.15, 0, -0.28, -0.22, cloth2, [0.25, 0, 0]);
  b.sph(head, "eyeL", 0.07, -0.12, 0.04, 0.24, dark);
  b.sph(head, "eyeR", 0.07, 0.12, 0.04, 0.24, dark);
  b.sway(head, 0.04, 0.9);
  // arms cradling the newborn (who cradles her back)
  b.limb(root, "armL", new Vector3(-0.32, 2.7, 0.08), 0.5, 0.55, 0.075, cloth, { rotZ: 0.95, bend: 1.9, swayAmp: 0.06, swaySpeed: 1.1 });
  b.limb(root, "armR", new Vector3(0.32, 2.7, 0.08), 0.5, 0.55, 0.075, cloth, { rotZ: -0.95, bend: 1.9, swayAmp: 0.06, swaySpeed: 1.25 });
  const bundle = b.node("bundle", root, 0, 2.28, 0.42);
  bundle.rotation.x = 0.35;
  b.sph(bundle, "swaddle", 0.44, 0, 0, 0, cloth2, [1, 0.8, 1.25]);
  b.sph(bundle, "babyHead", 0.26, 0, 0.14, 0.3, cloth, [0.9, 1, 0.9]);
  b.sph(bundle, "babyEyeL", 0.045, -0.07, 0.18, 0.5, dark);
  b.sph(bundle, "babyEyeR", 0.045, 0.07, 0.18, 0.5, dark);
  b.torus(bundle, "swaddleBand", 0.3, 0.04, 0, 0, 0.08, cloth, [0.4, 0, 0]);
  b.sway(bundle, 0.05, 1.6);
  return new Vector3(0, 3.0, 0.3);
}

function buildPaladin(b: Builder, root: TransformNode): Vector3 {
  const iron = b.mat("pal_iron", "#8b9296", { rough: 0.38 });
  const ironDark = b.mat("pal_ironD", "#454b4e", { rough: 0.5 });
  const bone = b.mat("pal_bone", "#ddd3b0");
  const cape = b.mat("pal_cape", "#1e2126");
  const red = b.mat("pal_red", "#7e1a16", { emissive: "#2c0503" });
  b.cyl(root, "legL", 0.3, 0.22, 1.25, -0.34, 0.62, 0, ironDark);
  b.cyl(root, "legR", 0.3, 0.22, 1.25, 0.34, 0.62, 0.1, ironDark);
  b.sph(root, "kneeL", 0.3, -0.34, 0.72, 0.1, iron);
  b.sph(root, "kneeR", 0.3, 0.34, 0.72, 0.2, iron);
  b.box(root, "sabL", 0.3, 0.62, 0.12, -0.34, 1.05, 0.16, iron);
  b.box(root, "sabR", 0.3, 0.62, 0.12, 0.34, 1.05, 0.26, iron);
  // flowing damaged cape
  const capeNode = b.node("cape", root, 0, 2.6, -0.34);
  capeNode.rotation.x = 0.12;
  b.cyl(capeNode, "capeMesh", 0.95, 1.35, 1.9, 0, -0.95, -0.1, cape);
  b.sway(capeNode, 0.03, 1.1);
  // cuirass
  b.cyl(root, "torso", 0.85, 0.62, 1.1, 0, 1.95, 0, iron);
  b.box(root, "breast", 0.8, 0.85, 0.22, 0, 2.05, 0.34, iron);
  b.box(root, "crossV", 0.11, 0.5, 0.03, 0, 2.05, 0.47, red);
  b.box(root, "crossH", 0.34, 0.11, 0.03, 0, 2.14, 0.47, red);
  b.torus(root, "belt", 0.56, 0.08, 0, 1.48, 0, bone, [Math.PI / 2, 0, 0]);
  for (const dir of [-1, 1]) {
    b.sph(root, "paul", 0.6, dir * 0.58, 2.42, 0, iron, [1, 0.72, 1]);
    b.torus(root, "paulRim", 0.42, 0.05, dir * 0.58, 2.3, 0, ironDark, [Math.PI / 2, 0, 0]);
  }
  // arms: left lowers the kite shield, right rests on the greatsword
  b.limb(root, "shArm", new Vector3(-0.55, 2.35, 0), 0.6, 0.55, 0.12, iron, {
    rotZ: 0.3, bend: 1.1,
    hand: (g) => {
      b.sph(g, "gaunt", 0.17, 0, 0, 0, ironDark);
      b.box(g, "kite", 0.66, 1.15, 0.09, -0.12, -0.5, 0.18, iron, [0.12, 0, 0]);
      b.box(g, "kiteCrossV", 0.13, 0.8, 0.03, -0.12, -0.5, 0.24, red, [0.12, 0, 0]);
      b.box(g, "kiteCrossH", 0.44, 0.13, 0.03, -0.12, -0.34, 0.24, red, [0.12, 0, 0]);
    },
  });
  b.limb(root, "swArm", new Vector3(0.55, 2.35, 0), 0.6, 0.55, 0.12, iron, {
    rotZ: -0.25, bend: 0.7,
    hand: (g) => {
      b.sph(g, "gaunt", 0.17, 0, 0, 0, ironDark);
      b.box(g, "grip", 0.07, 0.34, 0.07, 0.05, -0.2, 0.08, bone);
      b.box(g, "guard", 0.42, 0.07, 0.07, 0.05, -0.36, 0.08, ironDark);
      b.box(g, "blade", 0.11, 1.35, 0.03, 0.05, -1.06, 0.08, bone);
      b.cyl(g, "tip", 0.11, 0.01, 0.3, 0.05, -1.88, 0.08, bone);
    },
  });
  // helmet + the halo of the lost glory
  const head = b.node("head", root, 0, 2.85, 0);
  b.cyl(head, "helm", 0.5, 0.44, 0.66, 0, 0.05, 0, iron);
  b.sph(head, "helmTop", 0.5, 0, 0.36, 0, iron, [1, 0.62, 1]);
  b.box(head, "visor", 0.36, 0.09, 0.05, 0, 0.08, 0.24, cape);
  b.box(head, "breath", 0.26, 0.18, 0.04, 0, -0.18, 0.23, ironDark);
  const haloMat = b.mat("pal_halo", "#c9c2a2", { emissive: "#8a8455" });
  const halo = b.torus(head, "halo", 0.52, 0.045, 0, 0.18, -0.22, haloMat, [0, 0, 0.5]);
  halo.scaling = new Vector3(1, 1, 1);
  b.sway(head, 0.025, 0.8);
  return new Vector3(0, 2.85, 0.25);
}

function buildHemlet(b: Builder, root: TransformNode): Vector3 {
  const hide = b.mat("hem_hide", "#3a3230", { rough: 1 });
  const stone = b.mat("hem_stone", "#5d6668", { rough: 0.95 });
  const bone = b.mat("hem_bone", "#cbbd97");
  const eyeMat = b.mat("hem_eye", "#1a0505", { emissive: "#ff2a1a" });
  const dark = b.mat("hem_dark", "#0c0a09");
  // crouched quadruped body
  const body = b.node("body", root, 0, 1.05, -0.15);
  body.rotation.x = 0.12;
  b.sph(body, "mass", 1.7, 0, 0, 0, hide, [1, 0.82, 1.35]);
  for (let i = 0; i < 7; i++) {
    b.sph(body, "stonePatch", 0.3 + (i % 3) * 0.12, Math.sin(i * 2.7) * 0.55, 0.45 + Math.cos(i * 1.9) * 0.2, -0.5 + i * 0.22, stone, [1, 0.55, 1]);
  }
  for (let i = 0; i < 6; i++) {
    b.cyl(body, "backSpike", 0.13, 0.01, 0.55, 0, 0.72, -0.85 + i * 0.34, bone, [-0.5 - i * 0.04, 0, 0]);
  }
  // head, low and forward — the gaze
  const head = b.node("head", body, 0, -0.18, 0.95);
  b.sph(head, "skull", 0.95, 0, 0, 0, hide, [0.95, 0.85, 1.05]);
  b.box(head, "snout", 0.55, 0.4, 0.55, 0, -0.22, 0.42, hide);
  b.box(head, "jaw", 0.5, 0.14, 0.5, 0, -0.46, 0.4, dark);
  for (let i = 0; i < 4; i++) b.cyl(head, "fang", 0.07, 0.01, 0.3, -0.18 + i * 0.12, -0.4, 0.62, bone, [2.8, 0, 0]);
  b.sph(head, "eyeL", 0.13, -0.26, 0.12, 0.38, eyeMat);
  b.sph(head, "eyeR", 0.13, 0.26, 0.12, 0.38, eyeMat);
  b.cyl(head, "browL", 0.09, 0.01, 0.4, -0.3, 0.34, 0.3, bone, [0.9, 0, 0.7]);
  b.cyl(head, "browR", 0.09, 0.01, 0.4, 0.3, 0.34, 0.3, bone, [0.9, 0, -0.7]);
  b.cyl(head, "hornL", 0.11, 0.01, 0.6, -0.4, 0.42, -0.15, bone, [-0.9, 0, 0.5]);
  b.cyl(head, "hornR", 0.11, 0.01, 0.6, 0.4, 0.42, -0.15, bone, [-0.9, 0, -0.5]);
  b.sway(head, 0.04, 1.0);
  // legs with stone paws
  for (const [lx, lz] of [[-0.62, 0.55], [0.62, 0.55], [-0.66, -0.85], [0.66, -0.85]] as const) {
    b.cyl(root, "leg", 0.34, 0.26, 1.0, lx, 0.55, lz, hide, [lz > 0 ? -0.15 : 0.2, 0, lx > 0 ? -0.12 : 0.12]);
    b.sph(root, "paw", 0.4, lx * 1.08, 0.12, lz + (lz > 0 ? 0.14 : -0.1), stone, [1, 0.55, 1.25]);
    for (let i = 0; i < 3; i++) b.cyl(root, "claw", 0.06, 0.01, 0.24, lx * 1.08 + (i - 1) * 0.13, 0.1, lz + (lz > 0 ? 0.38 : -0.34), bone, [lz > 0 ? 1.3 : -1.3, 0, 0]);
  }
  // segmented tail lashing upward
  const tail = b.node("tail", body, 0, 0.25, -1.15);
  let parent: TransformNode = tail;
  for (let i = 0; i < 4; i++) {
    const seg = b.node("tailSeg" + i, parent, 0, i === 0 ? 0 : 0.42, i === 0 ? -0.1 : 0.1);
    seg.rotation.x = -0.5 - i * 0.22;
    b.cyl(seg, "tailBone", 0.2 - i * 0.035, 0.15 - i * 0.03, 0.46, 0, 0.2, 0, hide);
    if (i === 3) b.cyl(seg, "tailSting", 0.1, 0.01, 0.4, 0, 0.55, 0, bone);
    b.sway(seg, 0.07, 1.5);
    parent = seg;
  }
  return new Vector3(0, 0.95, 0.9);
}

function kingIconCanvas(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 256; c.height = 256;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#0a0a09"; ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = "#d8d0b8"; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.arc(128, 128, 112, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(128, 128, 96, 0, Math.PI * 2); ctx.stroke();
  // the doorway sigil
  ctx.fillStyle = "#d8d0b8";
  ctx.beginPath();
  ctx.moveTo(96, 196); ctx.lineTo(96, 116);
  ctx.quadraticCurveTo(96, 72, 128, 68);
  ctx.quadraticCurveTo(160, 72, 160, 116);
  ctx.lineTo(160, 196); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#ff2a1a";
  ctx.beginPath(); ctx.arc(128, 104, 11, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#0a0a09";
  for (let row = 0; row < 3; row++) ctx.fillRect(104, 140 + row * 18, 48, 7);
  return c;
}

function buildKingOfBile(b: Builder, root: TransformNode, scene: Scene): Vector3 {
  const iron = b.mat("king_iron", "#4a5054", { rough: 0.45 });
  const ironDark = b.mat("king_ironD", "#22262a", { rough: 0.6 });
  const flesh = b.mat("king_flesh", "#a01612", { emissive: "#40060a", rough: 0.7 });
  const bone = b.mat("king_bone", "#ddd0a8");
  const cloth = b.mat("king_cloth", "#17130f");
  const gold = b.mat("king_gold", "#8a742f", { rough: 0.45, emissive: "#2c2005" });

  // armored legs & the chained court robe
  b.cyl(root, "greaveL", 0.34, 0.26, 1.1, -0.4, 0.55, 0, ironDark);
  b.cyl(root, "greaveR", 0.34, 0.26, 1.1, 0.4, 0.55, 0, ironDark);
  b.cyl(root, "robe", 1.65, 1.05, 1.25, 0, 1.05, 0, cloth);
  for (let i = 0; i < 3; i++) {
    b.torus(root, "robeChain", 1.28 - i * 0.18, 0.045, 0, 0.62 + i * 0.34, 0, iron, [Math.PI / 2 + (i % 2 ? 0.06 : -0.05), 0, i * 0.4]);
  }
  // cuirass of the tyrant
  b.cyl(root, "torso", 1.25, 0.95, 1.25, 0, 2.1, 0, iron);
  b.box(root, "breastL", 0.55, 0.9, 0.18, -0.3, 2.2, 0.48, iron, [0, 0, 0.1]);
  b.box(root, "breastR", 0.55, 0.9, 0.18, 0.3, 2.2, 0.48, iron, [0, 0, -0.1]);
  b.torus(root, "grandChain", 0.62, 0.07, 0, 2.45, 0.32, bone, [Math.PI / 2.6, 0, 0.3]);
  b.sph(root, "medallion", 0.2, 0.18, 2.28, 0.5, gold);
  b.torus(root, "belt", 0.85, 0.09, 0, 1.62, 0, ironDark, [Math.PI / 2, 0, 0]);
  for (const dir of [-1, 1]) {
    b.sph(root, "paul", 0.72, dir * 0.78, 2.68, 0, iron, [1, 0.75, 1]);
    for (let i = 0; i < 5; i++) {
      b.cyl(root, "paulSpike", 0.08, 0.01, 0.36, dir * (0.8 + (i % 2) * 0.2), 2.95 + Math.floor(i / 2) * 0.12, (i - 2) * 0.16, bone, [0.3, 0, dir * -0.55]);
    }
  }
  // the two mortal arms in plate — one drags the spiked mace
  b.limb(root, "armL", new Vector3(-0.8, 2.55, 0), 0.75, 0.7, 0.16, iron, {
    rotZ: 0.35, bend: 0.35, swayAmp: 0.04, swaySpeed: 0.9,
    hand: (g) => {
      b.sph(g, "gaunt", 0.22, 0, 0, 0, ironDark);
      clawHand(b, ironDark, 3, 0.22)(g);
    },
  });
  b.limb(root, "armR", new Vector3(0.8, 2.55, 0), 0.75, 0.7, 0.16, iron, {
    rotZ: -0.5, bend: 0.55,
    hand: (g) => {
      b.sph(g, "gaunt", 0.22, 0, 0, 0, ironDark);
      const mace = b.node("mace", g, 0.1, -0.1, 0.15);
      mace.rotation.z = 0.9; mace.rotation.x = 0.4;
      b.cyl(mace, "haft", 0.09, 0.09, 1.5, 0, -0.5, 0, ironDark);
      const headM = b.sph(mace, "maceHead", 0.42, 0, -1.25, 0, iron);
      void headM;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        b.cyl(mace, "maceSpike", 0.07, 0.01, 0.3, Math.cos(a) * 0.24, -1.25 + Math.sin(a) * 0.24, (i % 3 - 1) * 0.1, bone, [Math.sin(a) * 1.2, 0, Math.cos(a) * -1.2]);
      }
      b.cyl(mace, "maceSpikeT", 0.08, 0.01, 0.32, 0, -1.52, 0, bone);
    },
  });

  // neck knot where the red arms bloom
  b.cyl(root, "neck", 0.42, 0.5, 0.45, 0, 2.88, 0, ironDark);
  b.sph(root, "knot", 0.55, 0, 3.15, 0, flesh, [1.1, 0.8, 1]);
  // the doorway medallion-head, with crosshair ring (reference 2)
  const iconTex = new Texture(kingIconCanvas().toDataURL(), scene, { invertY: true });
  const iconMat = new StandardMaterial("king_icon", scene);
  iconMat.diffuseTexture = iconTex;
  iconMat.emissiveTexture = iconTex;
  iconMat.emissiveColor = new Color3(0.85, 0.85, 0.85);
  b.mats.push(iconMat);
  const head = b.node("kingHead", root, 0, 3.62, 0.12);
  const disc = b.cyl(head, "disc", 1.15, 1.15, 0.12, 0, 0, 0, iron, [Math.PI / 2, 0, 0]);
  void disc;
  const face = CreateBox("kingFace", { width: 1.05, height: 1.05, depth: 0.03 }, scene);
  face.parent = head; face.position = new Vector3(0, 0, 0.09); face.material = iconMat;
  b.torus(head, "crosshairV", 0.78, 0.03, 0, 0, 0.1, bone);
  b.box(head, "crossTick", 0.2, 0.05, 0.03, 0, 0.78, 0.1, bone);
  b.sway(head, 0.03, 0.9);

  // EIGHT red arms reach for crowns they will never wear
  const crownMat = gold;
  const armAngles = [-1.95, -1.35, -0.75, -0.25, 0.25, 0.75, 1.35, 1.95];
  armAngles.forEach((rz, i) => {
    const g = b.node("redArm", root, Math.sin(rz) * 0.32, 3.18 + Math.cos(rz) * 0.18, -0.05 + (i % 2) * 0.12);
    g.rotation.z = rz * 0.62;
    g.rotation.x = -0.25 - (i % 3) * 0.12;
    const upLen = 0.95 + Math.sin(i * 2.2) * 0.18;
    b.cyl(g, "upper", 0.17, 0.13, upLen, 0, upLen / 2, 0, flesh);
    b.sph(g, "elbow", 0.2, 0, upLen, 0, flesh);
    const fore = b.node("fore", g, 0, upLen, 0);
    fore.rotation.z = (i % 2 === 0 ? -1 : 1) * (0.5 + (i % 3) * 0.14);
    const foLen = 0.85;
    b.cyl(fore, "forearm", 0.13, 0.09, foLen, 0, foLen / 2, 0, flesh);
    const hand = b.node("hand", fore, 0, foLen, 0);
    b.sph(hand, "palm", 0.17, 0, 0, 0, flesh);
    for (let f = 0; f < 4; f++) {
      const a = (f - 1.5) * 0.42;
      b.cyl(hand, "finger", 0.045, 0.008, 0.3, Math.sin(a) * 0.1, 0.16, 0, flesh, [0.25, 0, a]);
    }
    // two of the hands clutch crowns
    if (i === 1 || i === 6) {
      const crown = b.node("crown", hand, 0, 0.3, 0);
      crown.rotation.x = 0.5;
      b.torus(crown, "crownBand", 0.3, 0.06, 0, 0, 0, crownMat, [Math.PI / 2.3, 0, 0]);
      for (let s = 0; s < 5; s++) {
        const a = (s / 5) * Math.PI * 2;
        b.cyl(crown, "crownSpike", 0.05, 0.01, 0.24, Math.cos(a) * 0.16, 0.14, Math.sin(a) * 0.16, crownMat, [Math.sin(a) * 0.4, 0, Math.cos(a) * -0.4]);
      }
    }
    b.sway(g, 0.07 + (i % 3) * 0.02, 1.1 + (i % 4) * 0.18, i * 1.3);
  });
  return new Vector3(0, 3.6, 0.2);
}

export function buildEnemy(scene: Scene, archetype: EnemyArchetype, name: string): EnemyModel {
  const b = new Builder(scene);
  const root = new TransformNode("enemy_" + name, scene);
  let eyePos: Vector3;
  switch (archetype) {
    case "dubious": eyePos = buildDubious(b, root); break;
    case "witch": eyePos = buildWitch(b, root); break;
    case "goblin": eyePos = buildGoblin(b, root); break;
    case "stench": eyePos = buildStench(b, root); break;
    case "ghostMother": eyePos = buildGhostMother(b, root); break;
    case "paladin": eyePos = buildPaladin(b, root); break;
    case "hemlet": eyePos = buildHemlet(b, root); break;
    case "kingOfBile": eyePos = buildKingOfBile(b, root, scene); break;
  }
  root.getChildMeshes(false).forEach((m) => { m.metadata = { ...(m.metadata ?? {}), enemy: true }; });
  return { root, swayParts: b.swayParts, mats: b.mats, eyePos };
}
