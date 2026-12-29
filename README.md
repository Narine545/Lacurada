# LACURADA — Четыре линии

A playable dark-fantasy card battler across a candlelit ritual table.
**Babylon.js 9 · TypeScript · Vite.** One deterministic rules engine, one
persistent hand, 200 imported original illustrations and the retained
**Киноварный обет**.

## Run

Requires **Node.js 22.15+** and npm.

```sh
npm ci
npm run dev       # port 5173, binds to 0.0.0.0
npm run check     # strict TypeScript + unit tests + production build
npm run test:e2e  # real Chromium / WebGL regression suite
npm run preview  # serves the production build on port 4173
```

No account, API key, CDN, remote font or runtime backend is required. Vite
accepts the proxied preview host; browser code never calls a localhost API.
Sound starts muted and is enabled by a user gesture. It remains muted on reload.

## Play

The descent opens directly at the table, without a title overlay.

1. Your opening hand is **three deck cards and a free 0/1 Уголёк**. Play the
   ember into an empty lane, then sacrifice it to pay a blood cost.
2. Select a hand card, mark your own creatures if blood is required, and choose
   a valid lane. Nothing is paid until the entire summon is legal. Escape
   cancels the plan. Bone costs use bones accumulated from your own deaths.
3. Ring the bell: creatures attack **left-to-right**. The opponent's visible
   queue advances into empty lanes before its attack. A clear lane hits the
   scale, not a separate enemy HP pool.
4. Reach **+5 net damage** before the opponent reaches −5. Excess winning damage
   becomes teeth. Your hand persists: no automatic discard or graveyard shuffle.
5. From turn two, choose exactly **one main-deck card or side-deck ember** before
   acting. Fair Hand prevents an all-expensive opening when a free/one-blood
   card exists in your deck. Exhausting both stacks summons growing Starvation.
6. Between the eight encounters, choose a card, a permanent **+1 attack / +2
   health** campfire, or an immediate pelt trade at **2 / 4 / 7 teeth**.

This is an **Act I-style adaptation**, not a complete Inscryption recreation.
The 201 catalogue entries use 31 explicitly assigned baselines and 21 working
sigils, not 201 independently balanced abilities. Reflective finishes are
presentation only, never a hidden damage bonus. Costs, assessment values, timing, source references
and deliberate differences are documented in **[docs/RULES.md](docs/RULES.md)**.

| Input | Action |
|---|---|
| Click a hand card / `1–9` | Select or deselect it |
| Click one of your creatures | Mark/unmark it as a blood sacrifice |
| Click **ПРИЗВАТЬ** in a valid lane | Commit the complete summon |
| `A S D F` / `Ф Ы В А` | Choose a lane; mark its creature first if needed |
| `Q / Й` · `R / К` | Draw main card · side-deck ember when a draw is due |
| `E / У` | Ring the bell |
| `Escape` | Cancel selection, close an optional codex, or leave inspection |
| Double-click / right-click a hand card | Read the full card and its sigils |
| Click a board creature | Read it (unless planning a sacrifice) |
| Click the seated opponent or its name | Open the bestiary, not a direct attack |
| `H / Р` · `M / Ь` | Rules · opt-in sound |
| Pointer at a side edge · view buttons | Glance at decks on the right or balance/bell on the left |
| Upper/lower edge of the close field | Look up to the queue / back down to your row |
| **Осмотреть** | Hide the interface without moving the table |

## A seat at the table

- **Full-screen, stationary wood:** a horizontal XZ table at Y=0 extends beyond
  the near and side edges of the screen. No bounding-box fit turns it into a
  floating miniature. The Reader sits at +Z, opposite a seated silhouette;
  adjacent main/ember stacks are on the Reader's **right** (world -X), and the
  brass balance and bell are on the **left**. The shadow/eyes opponent is still
  an explicit placeholder, not a claim of a rigged character model.
- **Gaze, not an orbit:** centre pointer movement only changes the eye's aim by
  a few millimetres. The table never rotates, translates or follows a drag.
  Selecting a card frames the two fighting rows. The upper edge reveals the
  queue and carries the near row below the screen; a lower-edge glance returns.
  Side-edge glances expose the actual decks or bell. Short dwell/hysteresis
  avoids accidental switching. Explicit native view buttons support touch and
  keyboard. A due draw opens the deck view; completing it returns to the chair.
- **One real 3D hand:** a Babylon `handRoot` is parented to the camera. Each leaf
  has a resting `slotNode`, a separate tilting/lifting `visualNode`, a thin stock
  and genuine reverse, plus a static invisible pick plane. Hover lifts and
  straightens a card, gives it a quiet light response and opens its neighbours.
  Critically damped, delta-time springs handle the fan and reflow. The native
  DOM buttons mirror the resting colliders, not the rising images; focus and
  pointer targeting therefore do not flicker or scroll the entire page.
- **Opaque, uncropped artwork; no added card frames:** source JPG bytes remain
  unchanged. DOM board/archive cards use `object-fit: contain`; the 3D hand
  contains the full source in a 512×768 runtime texture and prints current cost,
  name, sigils, stats and shortcut above it. This is a render texture, not a new
  artwork asset. Exceptional source formats keep their complete insets. The
  enlarged **ГРАВЮРА** view still exposes the full-resolution original directly.
- **Foil is paused during play:** hand, table and flight pieces are matte while
  the finish is reconsidered. The archive/inspector keeps the existing shared
  WebGL microfacet experiment for comparison, without changing source RGB or
  alpha. Its 135-card visual allowlist is **not verified edition history**;
  Дудочница and the other explicit exceptions remain matte. See
  **[docs/ARTWORK.md](docs/ARTWORK.md)**.
- **Cards travel from actual places:** inert temporary stock leaves the four
  projected corners of the right-hand stack, flips independently and joins the
  fan. A summoned card follows an eased arc, lands exactly on the projected
  lane, rebounds briefly and gives a restrained camera/print impact. Mortal
  sacrifices receive a short cut/cinnabar-ink burst and ash; Many Lives retains
  its creature and gives no death animation or free bone. Resize, reduced
  motion, tab hiding, restart and disposal cancel and clean up temporary pieces.
- **Inspection remains complete:** the large double-sided card supports
  mouse/touch drag, arrow-key rotation, zoom, front/back and reset. Dialog/zoom
  clipping prevents the experimental coating spilling onto notes or the reverse.
  Returning to the archive retains search, filters, loaded page and focus.
- **Copperplate scene and local sound:** original scene GLSL handles colour,
  Bayer dithering, halftone, grain and brief impact misregistration. Held cards
  participate in the scene treatment; native dialogs and board typography stay
  separate. Local Cyrillic fonts, a searchable 201-card codex, eight bestiary
  entries and opt-in WebAudio dungeon synth remain available. There are no
  animated opponent hands, imported Inscryption props, or extra game mechanics.

## The memory of the stone

Every committed rules action is autosaved synchronously **before** awaiting
animation. Reloading during a summon, sacrifice, bell or victory presentation
resumes the paid/resolved state, never a half-completed transaction.

Snapshots include seed, exact Mulberry32 position, cards/UIDs/zone order,
board/queue/wounds, bones/scale, remaining embers, permanent upgrades, fixed
reward/market rolls and campaign stage. Restore does not shuffle or call the
combat constructor. Reward selection and the next unstarted deck commit together;
duplicate/stale input cannot charge or grant the same reward twice.

The seed is always visible in the footer. **Новый спуск** accepts unsigned
integers from `0` through `4294967295`, or generates a new one. Endings offer an
exact same-seed replay. Same seed **and choices**, under the same rules version,
reproduce the same run; the authored first three main draws are intentionally
constant across seeds.

There is one local save, not a cloud account or action-replay export. The key
`lacurada.descent.v1` now contains **version 2 / `four-lanes-1`**. Former HP/energy
runs are archived once under `lacurada.descent.legacy.v1`; they are not silently
converted. Corrupt data starts a fresh run with a chronicle note. If storage is
blocked/full, play continues and the footer explicitly says **БЕЗ ЗАПИСИ**.
Use one active game tab per browser; clearing browser data removes the save.

## Checks and structure

```text
src/game/
  combatEngine.ts                   synchronous four-lane engine and event frames
  LacuradaGame.ts                   guarded async director, progression, checkpoints
  runStorage.ts                     versioned validation, conservation and restore
  types.ts / sigils.ts               data, RNG, attack and assessment rules
  cardTemplates.ts                  31 named stat-line baselines and adaptations
  heroCatalogue.ts / cards.ts        explicit 200-plate mappings, tokens and rewards
  enemies.ts                        eight telegraphed encounter decks
src/ui/
  Hud.ts / CardMarkup.ts             keyed hand, projected controls, codex and rewards
  FoilRenderer.ts / cardAppearance.ts shared GPU coating and explicit finish policy
  CardInspector.ts                  double-sided drag/keyboard/zoom inspection
  projective.ts / HandMotion.ts      homography, projected flights and cancellation
  spread.css / cards.css             responsive layout and printed stock
src/scene/
  TableScene.ts / tableLayout.ts     fixed world table and seated/field/edge gaze
  TableHand.ts / handLayout.ts       camera-local mesh fan, static hitboxes, springs
  HeldCardTexture.ts                 contained original + runtime rules typography
  RitualChamber.ts / TableFurniture.ts table, candles, stacks, balance and bell
  PrintPostProcess.ts                original GLSL print effects
  textures.ts / tween.ts             local assets, procedural textures and tweens
src/audio/DungeonSynth.ts           opt-in local synthesis
scripts/prepare-art.py              non-destructive original-art import (Pillow)
scripts/browser.mjs                 portable Linux Chromium launch helper
tests/support/reader.ts              test-only legal-action lookahead, never game AI
```

- `npm run check` is the cheap CI gate. GitHub Actions uses Node.js 22, `npm ci`,
  read-only repository permissions and cancellation of superseded runs. The
  heavier WebGL suite is run separately with `npm run test:e2e`.
- Rules tests cover atomic sacrifices, drawing, all printed sigils, overflow,
  starvation, Fair Hand across 200 shuffled seeds, exact RNG continuation,
  storage failures, reward idempotence and a legal complete eight-depth run
  with permanent campfires, restored endings and replay.
- Browser tests exercise actual lane/sacrifice/draw/bell/reward controls, a full
  eight-depth victory, real defeat, mid-flight reloads, reward/interlude reloads,
  Many Lives presentation, animation cancellation, codex focus, opt-in audio and
  missing WebGL. Material tests check rotation-dependent shader uniforms,
  pixel-level coating boundaries, reverse/art-only modes, zoom/scroll clipping,
  matte exceptions and graceful failure of the extra WebGL context. A 17-viewport composition matrix spans **320×568 / 640×360 to
  2560×1440**, plus **980×490 at 1.6× density**. Typography stress checks every
  catalogue name, sigil line and stat row without decoding 200 full-size images
  simultaneously.
- The full-run test planner explores **cloned** engine/RNG states and executes
  only legal actions against the live run. It never edits live cards, resources,
  the RNG, scale or reward offers to manufacture a victory. The browser's full
  run goes through the same real buttons as a player.
- High quality caps render density at 1.6× and uses 1024² shadows; balanced uses
  1× and 512². The render loop pauses while the document is hidden. Software
  WebGL validates correctness, not an asserted hardware FPS target.
- On Linux x64, tests use registry-distributed Chromium. Elsewhere, install a
  Playwright browser with `npx playwright install chromium`, or set
  `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to an installed Chromium executable.
- `window.__lacuradaScene` is a **development-only** inspection aid. The test
  planner is dynamically imported only by tests and is not a production feature.
- `.artifacts/`, test reports, build output, Python caches and browser binaries
  are ignored; they are not game assets or committed test evidence.

## Artwork and scope

The 200 supplied JPGs are **byte-for-byte originals**, not resized/recompressed
WebPs: **92,771,043 bytes (88.47 MiB)**. Alongside them are eight restored
lossless enemy plates and the pre-existing original Cinnabar Vow. There are
**no hero alpha-mask assets**. The archive loads originals in pages of 24;
startup preloads the local chamber, first bestiary plate, card back and opening
leaves, not the entire catalogue.
The large original payload is a deliberate quality choice, not a 6 MB asset set.
See **[docs/ARTWORK.md](docs/ARTWORK.md)** and its per-file dimensions/hashes.

Art direction draws on *Vermis*, vintage fantasy painting and the supplied
celestial/Gothic references. The local vault and Cinnabar plate are generated
artwork; supplied mood/reference images are not redistributed as runtime assets.
No Inscryption illustration, audio, frame or proprietary game code is copied.
This is a playable illustrated module, not a claim of AAA production, a rigged
character pipeline, universal card balance or a complete clone of another game.

*Камень помнит тех, кто не вернулся.*
