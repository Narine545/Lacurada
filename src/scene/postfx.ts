import { PostProcess } from "@babylonjs/core/PostProcesses/postProcess";
import { Effect } from "@babylonjs/core/Materials/effect";
import type { Camera } from "@babylonjs/core/Cameras/camera";
import type { Engine } from "@babylonjs/core/Engines/engine";

/* ------------------------------------------------------------------ */
/*  LACURADA — the "printed guidebook" grade pass.                     */
/*                                                                     */
/*  A single custom GLSL post-process chained after Babylon's image    */
/*  processing, doing everything the Vermis look needs in one pass:   */
/*                                                                     */
/*   • Bayer 8x8 ordered dithering  -> kills banding on the teal stone */
/*   • screen-space halftone dots   -> the photocopied semi-tone ink   */
/*   • animated film grain          -> cheap hash noise, time-seeded   */
/*   • chromatic bleed + scanline   -> misregistered offset printing   */
/*   • vignette + arterial tint     -> candle-lit page edges           */
/*   • hurt / ember pulses          -> driven from TS uniforms per hit */
/*                                                                     */
/*  All state lives in `GuidebookGrade`; the render loop calls         */
/*  `update(dt)` and gameplay calls `flashHurt()` etc.                 */
/* ------------------------------------------------------------------ */

const GRADE_VERTEX = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
varying vec2 vUV;
void main(void) {
    vUV = uv;
    gl_Position = vec4(position.xy * 2.0 - 1.0, 0.0, 1.0);
}
`;

const GRADE_FRAGMENT = `
precision highp float;
varying vec2 vUV;
uniform sampler2D textureSampler;
uniform float uTime;
uniform vec2  uResolution;
uniform float uGrain;        // 0..1 film grain strength
uniform float uHalftone;     // 0..1 photocopy dot blend
uniform float uDotScale;     // dot cell size in pixels
uniform float uVignette;     // 0..1 edge darkening
uniform float uScanline;     // 0..1 print scanline
uniform float uAberration;   // px of chromatic bleed
uniform float uHurt;         // red pulse (decays in TS)
uniform float uEmberPulse;   // lime pulse on reward / power
uniform float uSaturation;   // <1 = drained ink
uniform float uContrast;
uniform float uInkBias;      // how far toward duotone ink (0..1)

// ---- bayer 8x8 via magic formula -----------------------------------
float bayer8(vec2 p) {
    float i = mod(p.x, 8.0);
    float j = mod(p.y, 8.0);
    float m = mod(3.0 * (i + j) + mod(i * i + j * j, 8.0), 8.0);
    return (m + 0.5) / 64.0;
}

float hash21(vec2 p) {
    p = fract(p * vec2(233.34, 851.73));
    p += dot(p, p + 23.45);
    return fract(p.x * p.y);
}

float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

void main(void) {
    vec2 uv = vUV;

    // --- chromatic bleed: sample R/B with a radial offset -----------
    vec2 dir = uv - 0.5;
    float ab = uAberration / max(1.0, uResolution.x);
    vec3 col;
    col.r = texture2D(textureSampler, clamp(uv + dir * ab, 0.0, 1.0)).r;
    col.g = texture2D(textureSampler, uv).g;
    col.b = texture2D(textureSampler, clamp(uv - dir * ab, 0.0, 1.0)).b;

    // --- slight desaturation, ink-like ------------------------------
    float l = luma(col);
    col = mix(vec3(l), col, uSaturation);

    // --- global contrast around mid-grey ----------------------------
    col = clamp((col - 0.5) * uContrast + 0.5, 0.0, 1.0);

    // --- duotone ink bias: shadows go teal-black, lights bone -------
    vec3 inkDark = vec3(0.015, 0.030, 0.032);
    vec3 inkLite = vec3(0.86, 0.84, 0.76);
    vec3 duo = mix(inkDark, inkLite, smoothstep(0.04, 0.92, l));
    col = mix(col, duo, uInkBias * 0.35);

    // --- screen-space halftone (photocopy dots, rotated screen) -----
    if (uHalftone > 0.001) {
        float ang = 0.42;
        float ca = cos(ang), sa = sin(ang);
        mat2 rot  = mat2(ca, -sa, sa, ca);
        mat2 invR = mat2(ca,  sa, -sa, ca);
        vec2 grid = rot * (uv * uResolution / max(1.0, uDotScale));
        vec2 cell = floor(grid);
        vec2 cellUV = fract(grid) - 0.5;
        vec2 centerRot = invR * (cell + 0.5);
        vec2 sampleUV = centerRot * uDotScale / uResolution;
        float rl = luma(texture2D(textureSampler, clamp(sampleUV, 0.0, 1.0)).rgb);
        float radius = sqrt(max(0.0, rl)) * 0.72;
        float d = length(cellUV);
        float dotMask = smoothstep(radius, radius - 0.28, d);
        vec3 halftoned = mix(vec3(0.010, 0.016, 0.016), inkLite, dotMask);
        col = mix(col, halftoned, uHalftone * 0.55);
    }

    // --- bayer dither to break banding ------------------------------
    {
        float threshold = bayer8(gl_FragCoord.xy) - 0.5;
        col = clamp(col + threshold / 18.0, 0.0, 1.0);
    }

    // --- animated film grain ----------------------------------------
    {
        float g = hash21(floor(uv * uResolution) + vec2(floor(uTime * 24.0), 0.0));
        g = (g - 0.5) * 2.0;
        col += g * uGrain * (0.35 + 0.65 * (1.0 - luma(col)));
    }

    // --- faint scanlines (rotary-drum print artefact) ---------------
    if (uScanline > 0.001) {
        float sl = sin(uv.y * uResolution.y * 1.5708) * 0.5 + 0.5;
        col *= 1.0 - sl * uScanline * 0.10;
    }

    // --- vignette ----------------------------------------------------
    {
        float v = length(dir * vec2(1.06, 1.0));
        float vig = smoothstep(0.42, 1.06, v);
        col *= 1.0 - vig * uVignette;
        // warm candle fringe instead of pure black edge
        col += vec3(0.05, 0.012, 0.006) * vig * uVignette;
    }

    // --- damage / power pulses --------------------------------------
    if (uHurt > 0.001) {
        float v = length(dir * vec2(1.0, 0.9));
        col = mix(col, vec3(0.55, 0.03, 0.02), min(1.0, uHurt) * (0.25 + v * 0.75));
    }
    if (uEmberPulse > 0.001) {
        col += vec3(0.10, 0.16, 0.02) * min(1.0, uEmberPulse);
    }

    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

Effect.RegisterShader("lacuradaGrade", GRADE_FRAGMENT, GRADE_VERTEX);

export interface GradeState {
  grain: number;
  halftone: number;
  dotScale: number;
  vignette: number;
  scanline: number;
  aberration: number;
  saturation: number;
  contrast: number;
  inkBias: number;
}

const DEFAULT_STATE: GradeState = {
  grain: 0.055,
  halftone: 0.0,            // subtle by default; boosted during banners
  dotScale: 3.0,
  vignette: 0.62,
  scanline: 0.18,
  aberration: 0.9,
  saturation: 0.82,
  contrast: 1.06,
  inkBias: 0.25,
};

export class GuidebookGrade {
  readonly postProcess: PostProcess;
  private engine: Engine;
  private time = 0;
  private hurt = 0;
  private ember = 0;
  private bannerT = 0;
  state: GradeState = { ...DEFAULT_STATE };

  constructor(camera: Camera) {
    this.engine = camera.getEngine() as Engine;
    const pp = new PostProcess(
      "lacurada-grade",
      "lacuradaGrade",
      [
        "uTime", "uResolution", "uGrain", "uHalftone", "uDotScale",
        "uVignette", "uScanline", "uAberration", "uHurt", "uEmberPulse",
        "uSaturation", "uContrast", "uInkBias",
      ],
      null,
      1.0,
      camera,
    );
    pp.onApply = (effect) => {
      const e = this.engine;
      effect.setFloat2("uResolution", e.getRenderWidth(), e.getRenderHeight());
      effect.setFloat("uTime", this.time);
      effect.setFloat("uGrain", this.state.grain);
      effect.setFloat("uHalftone", Math.min(1, this.state.halftone + this.bannerT * 0.5));
      effect.setFloat("uDotScale", this.state.dotScale);
      effect.setFloat("uVignette", this.state.vignette);
      effect.setFloat("uScanline", this.state.scanline);
      effect.setFloat("uAberration", this.state.aberration + this.hurt * 3.2);
      effect.setFloat("uHurt", this.hurt);
      effect.setFloat("uEmberPulse", this.ember);
      effect.setFloat("uSaturation", this.state.saturation);
      effect.setFloat("uContrast", this.state.contrast);
      effect.setFloat("uInkBias", this.state.inkBias);
    };
    this.postProcess = pp;
  }

  /** call once per frame from the render loop */
  update(dtMs: number): void {
    this.time += dtMs / 1000;
    const decay = Math.pow(0.9, dtMs / 16.7);
    this.hurt *= decay;
    this.ember *= decay;
    this.bannerT *= Math.pow(0.94, dtMs / 16.7);
  }

  flashHurt(strength = 1): void { this.hurt = Math.min(1.2, this.hurt + strength); }
  flashEmber(strength = 0.8): void { this.ember = Math.min(1, this.ember + strength); }
  flashBanner(): void { this.bannerT = 1; }

  /** deeper dark-ink mode for boss floors */
  setBossMood(on: boolean): void {
    this.state.saturation = on ? 0.68 : 0.82;
    this.state.vignette = on ? 0.78 : 0.62;
    this.state.contrast = on ? 1.12 : 1.06;
    this.state.grain = on ? 0.075 : 0.055;
  }

  dispose(): void { this.postProcess.dispose(); }
}
