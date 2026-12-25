import { Effect } from "@babylonjs/core/Materials/effect";
import { PostProcess } from "@babylonjs/core/PostProcesses/postProcess";
import type { Camera } from "@babylonjs/core/Cameras/camera";
import type { Preferences } from "../preferences";

// Exact 4×4 Bayer threshold, shared with the CPU reference in tests.
export const BAYER_4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5] as const;
export function bayerThreshold(x: number, y: number): number {
  return (BAYER_4[((y % 4 + 4) % 4) * 4 + ((x % 4 + 4) % 4)] + 0.5) / 16;
}

Effect.ShadersStore["lacuradaPrintFragmentShader"] = `
precision highp float;
varying vec2 vUV;
uniform sampler2D textureSampler;
uniform vec2 resolution;
uniform float time;
uniform float grainAmount;
uniform float inkImpact;

float bayer(vec2 p) {
  vec2 q = mod(floor(p), 4.0);
  float x = q.x;
  if (q.y < 1.0) return (x < 1.0 ? 0.5 : x < 2.0 ? 8.5 : x < 3.0 ? 2.5 : 10.5) / 16.0;
  if (q.y < 2.0) return (x < 1.0 ? 12.5 : x < 2.0 ? 4.5 : x < 3.0 ? 14.5 : 6.5) / 16.0;
  if (q.y < 3.0) return (x < 1.0 ? 3.5 : x < 2.0 ? 11.5 : x < 3.0 ? 1.5 : 9.5) / 16.0;
  return (x < 1.0 ? 15.5 : x < 2.0 ? 7.5 : x < 3.0 ? 13.5 : 5.5) / 16.0;
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
void main(void) {
  vec2 uv = vUV;
  vec3 color = texture2D(textureSampler, uv).rgb;
  // A momentary subpixel plate misregistration on impact. No continual screen
  // warp; the readable HUD is outside this pass. Disabled with reduced motion.
  if (inkImpact > 0.001) {
    vec2 slip = vec2(0.9, 0.35) * inkImpact / resolution;
    color.r = mix(color.r, texture2D(textureSampler, uv + slip).r, inkImpact * 0.4);
    color.b = mix(color.b, texture2D(textureSampler, uv - slip).b, inkImpact * 0.4);
  }
  float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
  // Cold oxidised shadows, desaturated bone highlights. Keep the blood-red moon intact.
  color = mix(vec3(luma), color, 0.81);
  color += vec3(-0.004, 0.006, 0.003) * (1.0 - smoothstep(0.05, 0.4, luma));
  vec2 px = uv * resolution;
  float threshold = bayer(px) - 0.5;
  color = floor(max(color, 0.0) * 72.0 + threshold + 0.5) / 72.0;
  // Rotated fine screen, modulated by ink density rather than laid over all highlights.
  vec2 screen = mat2(0.866, -0.5, 0.5, 0.866) * px / 3.2;
  float dots = smoothstep(0.22, 0.43, length(fract(screen) - 0.5));
  color *= 1.0 - dots * grainAmount * 0.10 * (1.0 - luma);
  float grain = hash(floor(px) + floor(time * 10.0) * vec2(13.7, 7.3)) - 0.5;
  color += grain * grainAmount * 0.045;
  vec2 vignetteUV = (uv - 0.5) * vec2(1.05, 0.9);
  float vignette = 1.0 - smoothstep(0.24, 0.75, length(vignetteUV)) * 0.75;
  color *= vignette;
  gl_FragColor = vec4(max(color, 0.0), 1.0);
}`;

export class PrintPostProcess {
  private post: PostProcess;
  private time = 0;
  private inkImpact = 0;
  private preferences: Preferences;

  constructor(camera: Camera, preferences: Preferences) {
    this.preferences = preferences;
    this.post = new PostProcess("Copperplate print", "lacuradaPrint", ["resolution", "time", "grainAmount", "inkImpact"], null, 1, camera);
    this.post.onApply = (effect) => {
      effect.setFloat2("resolution", this.post.width, this.post.height);
      effect.setFloat("time", this.preferences.reducedMotion ? 0 : this.time);
      effect.setFloat("grainAmount", this.preferences.grain);
      effect.setFloat("inkImpact", this.preferences.reducedMotion ? 0 : this.inkImpact);
    };
  }

  impact(strength: number): void { this.inkImpact = Math.max(this.inkImpact, Math.min(1, Math.max(0, strength))); }
  update(delta: number): void { this.time += delta; this.inkImpact *= Math.exp(-delta * 9); }
  configure(preferences: Preferences): void { this.preferences = preferences; }
  dispose(): void { this.post.dispose(); }
}
