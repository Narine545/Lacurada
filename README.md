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
sigils, not 201 independently balanced abilities. Heroic foil is an edition,
not a hidden damage bonus. Costs, assessment values, timing, source references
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
| Drag the chamber · **Осмотреть** | Restrained orbit · inspect the same live scene |

## The printed table

- **One physical playing surface:** oak-grain board, stone/copper trim, modeled
  wax candles, shadows, incense, embers and a locally stored Gothic vault matte.
  The opponents are illustrated **2.5D apparitions**, not rigged 3D characters.
- **Camera-projected DOM lanes:** accessible buttons follow the physical table's
  four projected corners, including parallax, resize and high-DPI rendering.
  The seated apparition is across the table; the only hand and both draw stacks
  are anchored at the left. Phones and portrait tablets use a bottom hand rail
  with the two stacks still at its left; short landscape retains a left column.
- **Uncropped artwork:** original JPG plates use `object-fit: contain`. Typography,
  costs, wounds and sigils are live UI, not baked into the image. Long names
  wrap rather than disappearing under an ellipsis. Full rules are in the codex.
- **Varied heroic foil:** six stable palettes, four patterns, plate-specific
  angles/phases and a separate real-alpha silhouette mask. The foil sits under
  the original art; no screen blend punches holes in black armour or hair.
  Reduced motion retains the static material without animated glints.
- **Conservative enemy cutouts:** original-resolution, lossless RGB, exterior
  trimming and protected opaque figure cores. Genuine spaces between raised
  limbs are transparent; faces, robes and interior shadows stay intact.
- **Stable hand buttons:** only the inner leaf lifts on hover. New cards visibly
  deal from the actual left stacks after loading. Summons travel to their lane;
  mortal sacrifices burn, while Many Lives gives a retained-card blood pulse.
  Temporary clones are inert and hidden from assistive technology. Resize,
  reduced motion, tab hiding, restart and disposal clean them up.
- **Copperplate post-process:** actual scene GLSL for colour grading, 4×4 Bayer
  dithering, halftone, restrained grain, vignette and brief impact misregistration.
  It does not filter readable DOM text. Local UnifrakturMaguntia, Cinzel,
  Cyrillic Cormorant Garamond, IBM Plex Mono and VT323 preserve the identity.
- **Functional codex:** searchable/filterable/sortable 201-card archive, complete
  run deck and graveyard, eight bestiary entries, card/sigil details, seed and
  print settings. Native dialogs contain focus, restore it on close and block
  combat shortcuts. Rewards/endings cannot be dismissed accidentally.
- **Local WebAudio dungeon synth:** opt-in synthesis, reverb and transient effects;
  no continuous tape-hiss/noise loop or externally streamed music.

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
  Hud.ts / CardMarkup.ts             keyed hand, board, codex, rewards and materials
  projective.ts                     tabletop-to-DOM homography
  HandMotion.ts                     deals, summons, sacrifices and cancellation
  spread.css / cards.css            finite responsive layout, print and foil
src/scene/
  TableScene.ts / RitualChamber.ts   camera, table, candles and enemy presenter
  PrintPostProcess.ts / RitualSeal.ts  original GLSL print/ornament effects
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
  missing WebGL. A 17-viewport composition matrix spans **320×568 / 640×360 to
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
WebPs: **92,771,043 bytes (88.47 MiB)**. Alongside them are 147 separate foil
masks, eight restored lossless enemy plates and the pre-existing original
Cinnabar Vow. The archive loads originals in pages of 24; only the establishing
scene, first apparition, card back, opening leaves and their masks are preloaded.
The large original payload is a deliberate quality choice, not a 6 MB asset set.
See **[docs/ARTWORK.md](docs/ARTWORK.md)** and its per-file dimensions/hashes.

Art direction draws on *Vermis*, vintage fantasy painting and the supplied
celestial/Gothic references. The local vault and Cinnabar plate are generated
artwork; supplied mood/reference images are not redistributed as runtime assets.
No Inscryption illustration, audio, frame or proprietary game code is copied.
This is a playable illustrated module, not a claim of AAA production, a rigged
character pipeline, universal card balance or a complete clone of another game.

*Камень помнит тех, кто не вернулся.*
