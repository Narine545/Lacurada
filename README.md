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

## The visual module

### A living diorama

- **Real 3D foreground:** bevelled basalt altar, concentric bronze moldings, 56 rim carvings, ten wax candles with modeled drips and wicks, and readable draw/discard stacks. The floating 3D side columns and vault ribs have been removed; the distant architecture stays in the illustrated matte.
- **Procedural materials:** seeded mineral grain, chisel fractures, twelve carved stone voussoirs, tangent-space normal maps and a copperplate summoning circle. The invented runes are drawn as strokes, so they never depend on missing Unicode glyphs.
- **Lighting:** cold vault fill, a shadow-casting moon spotlight, crimson rim light, two independently flickering candle pools, selective candle halation, suspended embers and low incense.
- **Illustrated depth:** a new, locally stored, AI-generated Gothic vault matte painting and pre-cut illustrated bestiary plates. The enemies are intentionally illustrated 2.5D apparitions, **not rigged 3D character models**. Their state-driven movement, picking, impacts and dissolution happen in the 3D scene.
- **Camera:** smooth pointer parallax, restrained drag orbit, aspect-aware framing and a full inspection mode. The background uses texture-matrix cover cropping, not stretching: the eclipse remains circular on portrait screens. A closer table, larger apparitions and height-aware field of view tighten the composition without cropping the creature in short windows. On wide spreads the first creature occupies more than 58% of the live scene height.
- **Living target seal:** a depth-tested GLSL astrolabe follows the creature: broken eclipsed circles, 24 invented chisel glyphs and an all-seeing eye. Selecting an attack inks the seal in lime; hovering the creature or its name draws it inward. One translucent mesh replaces the screen-space targeting rectangle.

### The print pass

`PrintPostProcess.ts` is a real Babylon GLSL post-process, applied to the scene, not the readable DOM text:

1. Desaturated colour grade with oxidised teal shadows.
2. Unbiased **4×4 Bayer ordered dithering** and 72-level quantisation.
3. A rotated, luminance-modulated **halftone screen**.
4. Fine, low-rate film grain and a soft vignette.
5. A brief subpixel red/blue plate misregistration on impacts, fading exponentially. It adds no idle texture reads and is suppressed by reduced motion.

A small deterministic paper-grain tile ties the interface to the scene. Grain strength is adjustable. Ordered dithering remains enabled at zero grain.

Palette: ink black, arterial crimson, **acid lime `#b7e64a`**, bone stock, cold turquoise and worn copper. Lime marks resources and selection; the quieter end-turn action uses copper/umber instead of a bright lime hover. Marginal notes, folio numbers and the service line use brighter, readable ink. The original **UnifrakturMaguntia** identity is preserved, with Cinzel, Cyrillic Cormorant Garamond, IBM Plex Mono and VT323. All fonts ship locally through Fontsource.

### An editorial, functional HUD

The screen is laid out as a printed spread: chapter and margin notes on the left, the live chamber in the middle, a bestiary entry and readable intent on the right, and the Reader's resources and tarot-like hand below.

- **Whole-art cards:** uncropped portrait plates, soft ink vignettes, lower-third lettering and a quiet stock edge, without nested frames or decorative corners. The candle flame and sword pommel stay visible. There is only **one playable hand**; the dark row of tiny duplicate physical cards has been retired.
- **Stable hover and motion:** keyed DOM buttons keep their identity and hit footprint while an inner leaf lifts. New cards flip and deal from the projected **actual 3D deck** into their HUD slots, after the loading screen has gone. Remaining cards ease into place; turn discards fly back to the physical discard stack. Rituals burn/dissolve upward through a ragged edge with short copper or turquoise cinders. Flight clones are temporary, inert and hidden from assistive technology. Resize, reduced motion, tab hiding, restart and disposal cancel them safely; reduced motion skips flying/burning entirely.
- Bestiary: eight illustrated entries, intentions, statistics and keyboard-navigable tabs.
- Inventory: complete run deck plus accurate draw, discard and exhausted pile views. **Колода → Картотека** opens all 25 illustrated plates without adding them to the run, including the new original **Киноварный обет**.
- Native codex dialogs: focus containment, Escape, focus restoration, inert background; combat shortcuts do not leak through dialogs. Rewards and outcomes cannot be dismissed accidentally.
- Live life, block, ember, status, intent and turn displays; chronological combat notes.
- Print settings: grain, quality, reduced motion and opt-in procedural dungeon synth. Visual preferences persist in local storage and respect the system motion preference by default.
- Confirmation before restarting, context-loss feedback, a retry screen when WebGL is unavailable, and a no-JavaScript explanation.
- **Shared layout grid:** canvas, printed plate, hand and margins occupy the same CSS grid. Card height is budgeted against viewport height; there are no competing scene top/bottom offsets. Short, wide or scaled windows retain the creature, bestiary, intent, player life and turn action instead of becoming a fullscreen hand.
- Phone layout: explicit summary / scene / controls / hand rows, a horizontally scrollable hand and visible player life. A separate small-landscape spread stays playable at 640×360. Tablet and desktop layouts retain finite-height margins; growing status rows and later notes scroll within their column. Large hands scroll instead of shrinking to unreadable strips.

## Play

A new descent opens directly into combat; there is no title overlay hiding the module. Sound starts muted and is enabled only by a user gesture. The generative dungeon synth, cave reverb, paper/impact effects and transient boss percussion remain; there is **no continuous tape-hiss/noise loop**.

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

There are **25 card definitions, eight depths, elite guardians and a three-phase final boss**. The new rare power **Киноварный обет** costs one ember, grants +2 strength for this combat, costs 3 life and exhausts; it is a reward candidate, not a starter-deck replacement. After each victory, choose one card, heal 16 life, or gain 6 maximum life. Statuses include vulnerable, weak, rot and strength, plus persistent combat powers.

## The memory of the stone

- Every committed rules action is synchronously autosaved to **`lacurada.descent.v1`** in this browser's local storage **before** any animation is awaited. Reloading during a cast, an enemy turn or a victory sequence resumes that completed action, not a half-paid card.
- A versioned, validated snapshot includes the seed, exact Mulberry32 stream position, all four card zones and their order/UIDs, current intent, last move, statuses/powers, life/energy/block, turn totals, run deck and depth. Restore never calls the combat constructor or consumes random numbers.
- Reward choices are rolled and saved once. The chosen reward and next interlude are committed together before the apparition loads. Reloading a reward, interlude, victory or defeat preserves that stage and cannot grant a reward twice.
- The **seed is always in the bottom imprint**; click it for save status and a selectable copy. **Новый спуск** accepts an unsigned decimal seed from `0` through `4294967295`, or generates another. The ending offers a same-seed replay as well as a fresh descent. The same seed **and the same choices/actions** reproduce the same run under this rules version; the authored first five cards are intentionally identical across seeds.
- This is one local save, not a cloud account or an action-replay file. Clearing browser data removes it; use one active game tab per browser. Audio remains muted on reload. Damaged/incompatible saves start a fresh run with a chronicle note. If storage is blocked or full, play continues and the imprint explicitly says **БЕЗ ЗАПИСИ** instead of pretending to save.

## Continuous checks

`.github/workflows/check.yml` runs **`npm ci` → `npm run check`** on pushes and pull requests using Node.js 22 and npm caching, with read-only repository permissions and cancellation of superseded runs. It deliberately keeps the cheap type/rules/build gate separate from the heavier WebGL browser suite.

## Structure

```text
src/
  main.ts                        guarded boot, preferences and lifecycle
  preferences.ts                 validated, persisted print preferences
  scene/
    TableScene.ts                camera, physical piles, screen projections, enemy presenter
    RitualChamber.ts             geometry, materials, lights, shadows, particles, batching
    PrintPostProcess.ts          Bayer / halftone / grain / vignette / impact ink GLSL
    RitualSeal.ts                procedural target astrolabe, glyphs and eye GLSL
    textures.ts                  artwork URLs and seeded canvas texture generators
    tween.ts                     cancellable, promise-based animation clock
  ui/
    Hud.ts                       keyed editorial spread, cards, codex and settings
    HandMotion.ts                deck-to-HUD dealing, FLIP reflow, burning, cancellation
    spread.css / cards.css       shared responsive grid and stable whole-art cards
    icons.ts                     original SVG symbols and printer's ornament
  game/
    combatEngine.ts               pure deterministic state machine
    LacuradaGame.ts               guarded asynchronous director + atomic checkpoints
    runStorage.ts                 versioned snapshots, validation and graceful local storage
    cards.ts / enemies.ts         content and encounter progression
  audio/DungeonSynth.ts           local WebAudio synthesis
  assets/                        WebP plates and a small paper-grain tile
scripts/browser.mjs               portable browser launch helper for restricted Linux CI
tests/ritual.spec.mjs              combat, codex, lifecycle and content stress tests
tests/composition.spec.mjs         real composition, scaled-window, single-hand hover and clean audio
tests/memory-and-motion.spec.mjs   exact reloads, seeds, flight origins, burns and cancellation
```

## Rendering and test notes

- Static chamber geometry is **batched by material**; the opening scene has approximately 31 meshes, including physical piles and animated candle flames, rather than hundreds of independent masonry draw objects.
- High quality caps render density at 1.6× device-independent resolution and uses a 1024² moon shadow map. Balanced uses 1× and 512² shadows. The WebGL render loop pauses when the document is hidden.
- The visual asset set is approximately **6.4 MB**, down from the previous roughly 17 MB of JPEG plates. The establishing image, first apparition, card back and five opening-hand plates are preloaded locally; the rest load as needed.
- Browser tests use registry-distributed Chromium on Linux x64, including software WebGL. On other platforms install a Playwright browser with `npx playwright install chromium`, or set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to an existing Chromium executable.
- Development only: `window.__lacuradaScene` allows scene inspection and browser-level assertions. It is removed from production by Vite's build-time environment branch.
- **28 unit tests** cover deterministic balance; a complete eight-depth director run and both restored endings; exact RNG continuation and serialization after every action across multiple reshuffles; actual draw/exhaust rules and the new vow; atomic mid-flight saves, fixed reward rolls, interlude restoration, same-seed restart, corrupt/quota-limited storage; duplicate/stale input and disposal; clean audio scheduling; preferences and Bayer thresholds.
- **20 browser tests** cover WebGL/shader startup, real enemy picking, stable keyed card hover, codex focus, settings, clean opt-in audio, rewards and endings. A 17-viewport real five-card composition matrix spans 320×568 / 640×360 through 2560×1440, plus the reported 980×490 / 1.6× density case. It checks full projected creature bounds and larger wide-screen framing, no duplicate hand/columns, complete bestiary name/life/intent, bounded hand height and contained art. Other tests verify actual projected deck-to-hand origins and stagger, a visible deal after loading, spell burn/cinder cleanup, mid-cast exact restoration and the next RNG-dependent turn, preserved reward/interlude snapshots, seed validation/replay, blocked/corrupt storage, the new card archive, reduced motion and cancellation on resize. A stress fixture checks all 25 card rules and simultaneous status rows.
- `.artifacts/`, `test-results/` and `playwright-report/` are ignored. Builds and browser binaries are not committed.

## Art direction and provenance

Inspired by the unease and editorial language of *Vermis* (Plastiboo / Hollow Press), vintage fantasy paperback painting and the supplied celestial / Gothic atmosphere references. The later knight, abyss, candle-creature and surreal sun/moon references inform the restrained ink palette, full-art plates and occult targeting ornament; they are not redistributed as game assets. The new vault is generated artwork, not a copied reference image. The horned-sorceress reference informed the ice-blue / bone-gold / cinnabar palette of a newly generated, distinct character for `src/assets/cards/cinnabar_vow.webp`; the supplied reference itself is not shipped. The new plate is composed without text or a baked-in border so the same localised, accessible card UI can be applied at runtime. Existing project card and enemy illustrations have been retained as content, optimized to WebP, and the enemies' black backgrounds have been removed. The previous chamber plate, scene implementation, title overlay and HUD stylesheet have been replaced.

This is a stylised, playable visual module, not a claim of a complete AAA production or a photorealistic character pipeline.

*Камень помнит тех, кто не вернулся.*
