# LACURADA — Ритуальная камера

A playable, dark-fantasy card battler presented as a forbidden field guide. **Babylon.js 9.40 · TypeScript · Vite.** The chamber and editorial HUD have been rebuilt; the isolated, deterministic combat engine remains the source of truth.

## Run

Requires **Node.js 22.15+** and npm.

```sh
npm ci
npm run dev       # http://localhost:5173; binds to 0.0.0.0
npm run check     # TypeScript + unit tests + production build
npm run test:e2e  # real Chromium / WebGL browser regression tests
npm run preview  # production build preview, port 4173
```

No API key, account, CDN, remote font, audio file or runtime network service is needed. Vite accepts the proxied preview host. No browser-facing localhost API requests are made.

## The new visual module

### A living diorama

- **Real 3D foreground:** bevelled basalt altar, concentric bronze moldings, 56 rim carvings, ribbed columns, equilateral pointed Gothic vault ribs, ten wax candles with modeled drips and wicks, physical card meshes and draw/discard stacks.
- **Procedural materials:** seeded mineral grain, chisel fractures, twelve carved stone voussoirs, tangent-space normal maps and a copperplate summoning circle. The invented runes are drawn as strokes, so they never depend on missing Unicode glyphs.
- **Lighting:** cold vault fill, a shadow-casting moon spotlight, crimson rim light, two independently flickering candle pools, selective candle halation, suspended embers and low incense.
- **Illustrated depth:** a new, locally stored, AI-generated Gothic vault matte painting and pre-cut illustrated bestiary plates. The enemies are intentionally illustrated 2.5D apparitions, **not rigged 3D character models**. Their state-driven movement, picking, impacts and dissolution happen in the 3D scene.
- **Camera:** smooth pointer parallax, restrained drag orbit, aspect-aware framing and a full inspection mode. The background uses texture-matrix cover cropping, not stretching: the eclipse remains circular on portrait screens. Short scene cells receive a slightly tighter field of view.
- **Living target seal:** a depth-tested GLSL astrolabe follows the creature: broken eclipsed circles, 24 invented chisel glyphs and an all-seeing eye. Selecting an attack inks the seal in lime; hovering the creature or its name draws it inward. One translucent mesh replaces the screen-space targeting rectangle.

### The print pass

`PrintPostProcess.ts` is a real Babylon GLSL post-process, applied to the scene, not the readable DOM text:

1. Desaturated colour grade with oxidised teal shadows.
2. Unbiased **4×4 Bayer ordered dithering** and 72-level quantisation.
3. A rotated, luminance-modulated **halftone screen**.
4. Fine, low-rate film grain and a soft vignette.
5. A brief subpixel red/blue plate misregistration on impacts, fading exponentially. It adds no idle texture reads and is suppressed by reduced motion.

A small deterministic paper-grain tile ties the interface to the scene. Grain strength is adjustable. Ordered dithering remains enabled at zero grain.

Palette: ink black, arterial crimson, **acid lime `#b7e64a`**, bone stock and cold turquoise. The original **UnifrakturMaguntia** identity is preserved, with Cinzel, Cyrillic Cormorant Garamond, IBM Plex Mono and VT323. All fonts ship locally through Fontsource.

### An editorial, functional HUD

The screen is laid out as a printed spread: chapter and margin notes on the left, the live chamber in the middle, a bestiary entry and readable intent on the right, and the Reader's resources and tarot-like hand below.

- **Whole-art cards:** uncropped portrait plates, soft ink vignettes, lower-third lettering and a quiet stock edge, without nested frames or decorative corners. The candle flame and sword pommel stay visible. DOM cards and physical cards share selection, hover, play and discard events.
- **Stable hover:** DOM buttons keep their footprint while an inner printed leaf lifts. Physical cards have non-rendering, unparented resting hit planes plus the active visible face; animation cannot remove the footprint under the pointer. The print tilts towards the Reader, and physical ordering/piles match the left-to-right HUD. Dark charcoal stock and full-size faces remove bright crawling rims.
- Bestiary: eight illustrated entries, intentions, statistics and keyboard-navigable tabs.
- Inventory: complete run deck plus accurate draw, discard and exhausted pile views.
- Native codex dialogs: focus containment, Escape, focus restoration, inert background; combat shortcuts do not leak through dialogs. Rewards and outcomes cannot be dismissed accidentally.
- Live life, block, ember, status, intent and turn displays; chronological combat notes.
- Print settings: grain, quality, reduced motion and opt-in procedural dungeon synth. Visual preferences persist in local storage and respect the system motion preference by default.
- Confirmation before restarting, context-loss feedback, a retry screen when WebGL is unavailable, and a no-JavaScript explanation.
- **Shared layout grid:** canvas, printed plate, hand and margins occupy the same CSS grid. Card height is budgeted against viewport height; there are no competing scene top/bottom offsets. Short, wide or scaled windows retain the creature, bestiary, intent, player life and turn action instead of becoming a fullscreen hand.
- Phone layout: explicit summary / scene / controls / hand rows, a horizontally scrollable hand and visible player life. A separate small-landscape spread stays playable at 640×360. Tablet and desktop layouts retain finite-height margins; growing status rows and later notes scroll within their column. Large hands scroll instead of shrinking to unreadable strips.

## Play

The first chamber opens directly into combat; there is no title overlay hiding the module. Sound starts muted and is enabled only by a user gesture. The generative dungeon synth, cave reverb, paper/impact effects and transient boss percussion remain; there is **no continuous tape-hiss/noise loop**.

| Input | Action |
|---|---|
| Click a card / `1–5` | Choose an attack; self-targeted rituals play immediately |
| Click the creature or its name | Play the selected attack |
| Click the selected attack again | Play it without a separate target click |
| `Escape` | Cancel selection / close an optional codex page / leave inspection |
| `E` / `У` | End turn |
| `M` / `Ь` | Toggle dungeon synth and effects |
| `H` / `Р` | Open the guide |
| Drag the chamber | Look around |
| **Осмотреть** | Hide the margins and inspect the same live 3D scene |

Each turn starts with **3 embers** and five cards. Block absorbs damage and expires at your next dawn. Read the enemy's intent before committing your hand.

The authored opening hand introduces attack, defence, draw, weakening and exhaustion using five different illustrations. It reorders cards from the actual starter deck; it does not invent additional cards. Subsequent draws and encounters use the seeded random engine.

There are **24 card definitions, eight depths, elite guardians and a three-phase final boss**. After each victory, choose one card, heal 16 life, or gain 6 maximum life. Statuses include vulnerable, weak, rot and strength, plus persistent combat powers.

## Structure

```text
src/
  main.ts                        guarded boot, preferences and lifecycle
  preferences.ts                 validated, persisted print preferences
  scene/
    TableScene.ts                camera, interactions, physical cards, enemy presenter
    RitualChamber.ts             geometry, materials, lights, shadows, particles, batching
    PrintPostProcess.ts          Bayer / halftone / grain / vignette / impact ink GLSL
    RitualSeal.ts                procedural target astrolabe, glyphs and eye GLSL
    handLayout.ts                resting hit slots and Reader-facing lift geometry
    textures.ts                  artwork URLs and seeded canvas texture generators
    tween.ts                     cancellable, promise-based animation clock
  ui/
    Hud.ts                       editorial spread, cards, codex and settings
    spread.css / cards.css       shared responsive grid and stable whole-art cards
    icons.ts                     original SVG symbols and printer's ornament
  game/
    combatEngine.ts               pure deterministic state machine
    LacuradaGame.ts               guarded asynchronous presentation director
    cards.ts / enemies.ts         content and encounter progression
  audio/DungeonSynth.ts           local WebAudio synthesis
  assets/                        WebP plates and a small paper-grain tile
scripts/browser.mjs               portable browser launch helper for restricted Linux CI
tests/ritual.spec.mjs              combat, codex, lifecycle and content stress tests
tests/composition.spec.mjs         real composition, scaled-window, hover and clean-audio regressions
```

## Rendering and test notes

- Static chamber geometry is **batched by material**; the opening scene has approximately 47 meshes, including five invisible hit planes, interactive card faces and animated candle flames, rather than hundreds of independent masonry draw objects.
- High quality caps render density at 1.6× device-independent resolution and uses a 1024² moon shadow map. Balanced uses 1× and 512² shadows. The WebGL render loop pauses when the document is hidden.
- The visual asset set is approximately **6.3 MB**, down from the previous roughly 17 MB of JPEG plates. Only the establishing image, first apparition and card back are critical preloads; other illustrations load as needed.
- Browser tests use registry-distributed Chromium on Linux x64, including software WebGL. On other platforms install a Playwright browser with `npx playwright install chromium`, or set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to an existing Chromium executable.
- Development only: `window.__lacuradaScene` allows scene inspection and browser-level assertions. It is removed from production by Vite's build-time environment branch.
- **22 unit tests** cover clean audio scheduling (no looping noise, bounded effects, teardown), physical card geometry/order, deterministic balance, a complete eight-depth run through the real director and combat engine, all three boss phases, victory/defeat and restart, in-flight disposal, authored opening deck integrity, duplicate/stale input, block timing, preference validation and the Bayer threshold distribution. **13 browser tests** cover WebGL/shader startup, real scene picking, combat, codex focus, saved settings, audio opt-in/noise-source absence, rewards, defeat/restart and missing-WebGL recovery. A real five-card composition matrix spans 17 viewports from 320×568 and 640×360 through 2560×1440, including short/wide windows. It asserts actual enemy projection, an uncovered creature, complete bestiary name/life/intent, minimum scene size, bounded hand height and contained art—not only element bounds. A 980×490 CSS-pixel window at 1.6× device density reproduces the reported fullscreen screenshot. Repeated real pointer events exercise stationary resting hit areas, Reader-facing lift, DOM hover stability, shared ordering and shader target feedback. A separate layout fixture checks all 24 card rules and long notes with simultaneous status rows.
- `.artifacts/`, `test-results/` and `playwright-report/` are ignored. Builds and browser binaries are not committed.

## Art direction and provenance

Inspired by the unease and editorial language of *Vermis* (Plastiboo / Hollow Press), vintage fantasy paperback painting and the supplied celestial / Gothic atmosphere references. The later knight, abyss, candle-creature and surreal sun/moon references inform the restrained ink palette, full-art plates and occult targeting ornament; they are not redistributed as game assets. The new vault is generated artwork, not a copied reference image. Existing project card and enemy illustrations have been retained as content, optimized to WebP, and the enemies' black backgrounds have been removed. The previous chamber plate, scene implementation, title overlay and HUD stylesheet have been replaced.

This is a stylised, playable visual module, not a claim of a complete AAA production or a photorealistic character pipeline.

*Камень помнит тех, кто не вернулся.*
