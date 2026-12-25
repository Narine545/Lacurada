import { Effect } from "@babylonjs/core/Materials/effect";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { Scene } from "@babylonjs/core/scene";

Effect.ShadersStore["lacuradaSealVertexShader"] = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 worldViewProjection;
varying vec2 vUV;
void main(void) {
  vUV = uv;
  gl_Position = worldViewProjection * vec4(position, 1.0);
}`;

Effect.ShadersStore["lacuradaSealFragmentShader"] = `
precision highp float;
varying vec2 vUV;
uniform float time;
uniform float armed;
uniform float focus;
uniform float opacity;
const float PI = 3.14159265359;
float ring(float r, float radius, float width) {
  return 1.0 - smoothstep(width, width + 0.003, abs(r - radius));
}
float stroke(vec2 p, vec2 a, vec2 b, float w) {
  vec2 ab = b - a;
  float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 0.0001), 0.0, 1.0);
  return 1.0 - smoothstep(w, w + 0.003, length(p - a - t * ab));
}
void main(void) {
  vec2 p = (vUV - 0.5) * 2.0;
  float r = length(p);
  float angle = atan(p.y, p.x);
  float turn = angle + time * 0.045;
  // Broken astrolabe circles, not a UI reticle. An inner eclipsed arc and a
  // pair of offset rings leave the apparition itself almost untouched.
  float broken = smoothstep(-0.3, -0.16, sin(turn * 3.0 + 0.7));
  float ink = ring(r, 0.716, 0.003) * broken;
  ink += ring(r, 0.746, 0.0016) * broken * 0.32;
  ink += ring(r, 0.827, 0.002) * smoothstep(0.2, 0.3, sin(-turn * 2.0)) * armed * 0.55;
  float ticks = pow(max(0.0, cos(turn * 48.0)), 30.0);
  ink += ticks * smoothstep(0.755, 0.762, r) * (1.0 - smoothstep(0.78, 0.794, r)) * armed * 0.55;
  // Twenty-four invented chisel glyphs. Each cell is a stem and a notched arm.
  float cell = 2.0 * PI / 24.0;
  float local = mod(turn + cell * 0.5, cell) - cell * 0.5;
  vec2 glyph = vec2(local * 0.65, r - 0.658);
  float runes = stroke(glyph, vec2(0.0, -0.020), vec2(0.0, 0.020), 0.0018);
  runes += stroke(glyph, vec2(0.0, 0.015), vec2(0.019, 0.002), 0.0018);
  runes += stroke(glyph, vec2(0.019, 0.002), vec2(0.0, -0.009), 0.0018);
  ink += runes * armed * 0.62;
  // A small all-seeing eye crowns the plate. It opens only when the spell has
  // a target: the supplied celestial/abyss references become an ink ornament.
  vec2 eye = (p - vec2(0.0, 0.864)) * vec2(1.0, 2.0);
  float eyeShape = abs(length(vec2(eye.x, abs(eye.y) + 0.115)) - 0.173);
  float eyeLine = (1.0 - smoothstep(0.002, 0.006, eyeShape)) * (1.0 - smoothstep(0.12, 0.128, abs(eye.x)));
  float pupil = ring(length(eye), 0.031 + focus * 0.006, 0.002);
  ink += (eyeLine + pupil) * armed;
  ink += stroke(p, vec2(0.0, -0.79), vec2(0.0, -0.92), 0.0015) * armed;
  ink += stroke(p, vec2(-0.021, -0.855), vec2(0.021, -0.855), 0.0015) * armed;
  float tooth = fract(sin(dot(floor(vUV * 900.0), vec2(12.9898, 78.233))) * 43758.5453);
  vec3 color = mix(vec3(0.58, 0.28, 0.18), vec3(0.72, 0.88, 0.40), armed);
  color = mix(color, vec3(0.87, 0.91, 0.66), focus * 0.42);
  float alpha = clamp(ink, 0.0, 1.0) * mix(0.18, 0.84, armed) * (1.0 + focus * 0.12) * (0.72 + tooth * 0.28) * opacity;
  gl_FragColor = vec4(color, alpha);
}`;

/** One translucent draw object. No textures, fullscreen overlays or emitters. */
export class RitualSeal {
  readonly mesh: Mesh;
  private material: ShaderMaterial;
  private armed = 0;
  private focus = 0;

  constructor(scene: Scene, root: TransformNode, height: number) {
    this.material = new ShaderMaterial("Chiselled astrolabe ink", scene, "lacuradaSeal", {
      attributes: ["position", "uv"],
      uniforms: ["worldViewProjection", "time", "armed", "focus", "opacity"],
      needAlphaBlending: true,
    });
    this.material.backFaceCulling = false;
    this.material.disableDepthWrite = true;
    this.mesh = CreatePlane("Ritual seal — living target", { size: height * 1.15 }, scene);
    this.mesh.parent = root;
    this.mesh.position.set(0, height * 0.56, -0.16);
    this.mesh.material = this.material;
    this.mesh.isPickable = false;
    this.update(0, 0, false, false, 0, true);
  }

  update(dt: number, time: number, targeting: boolean, hover: boolean, opacity: number, reducedMotion: boolean): void {
    const smoothing = reducedMotion ? 1 : 1 - Math.exp(-dt / 0.15);
    this.armed += (Number(targeting) - this.armed) * smoothing;
    this.focus += (Number(targeting && hover) - this.focus) * smoothing;
    this.material.setFloat("time", reducedMotion ? 0 : time);
    this.material.setFloat("armed", this.armed);
    this.material.setFloat("focus", this.focus);
    this.material.setFloat("opacity", opacity);
    this.mesh.metadata = { targeting, hover: targeting && hover };
    const scale = reducedMotion ? 1 : 1 - this.focus * 0.035;
    this.mesh.scaling.setAll(scale);
  }

  dispose(): void { this.mesh.dispose(); this.material.dispose(); }
}
