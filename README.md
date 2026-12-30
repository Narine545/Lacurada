# LACURADA — В гостях у тёти

A local, playable card game at the aunt's walnut table. Arrive, talk, sit down,
play another match and collect a new card for every victory, until all **201**
are yours. **Babylon.js 9 · TypeScript · Vite.**

## Run

Requires **Node.js 22.15+** and npm.

```sh
npm ci
npm run dev       # port 5173, binds to 0.0.0.0
npm run check     # strict TypeScript, unit tests and production build
npm run test:e2e  # real Chromium / WebGL regression suite
npm run preview  # production build on port 4173
```

No account, API key, CDN, remote font or runtime backend is required. Vite
accepts the proxied preview host; browser code never calls a localhost API.
Sound is opt-in and starts muted, including after a reload.

## A visit and a permanent album

- The default entry is a conversation with the aunt, **not the eight-enemy
  campaign**. Ask about the cards or candles, open the album, or sit down.
  During play she occasionally comments on the match; her portrait also opens
  the conversation. She is not a directly targetable combat unit.
- Start with **eight different owned cards**. A win offers up to three cards
  not yet owned. Choose **one**: it enters **both the permanent album and your
  deck**. Offers do not reroll on reload; repeated clicks cannot grant another
  gift. The last offers shrink to two, then one, rather than showing duplicates.
- Between matches, choose any **8–201 different owned cards** for the next deck.
  Editing is locked during a match. An unchecked card remains in the album.
  Losses, a new seed and another visit never delete ownership or deck choices.
- Collecting all 201 completes the album, but does not prevent further games.
  There is no cloud account, loot purchase, campfire or pelt shop in this mode.
- The eight old opponents, deterministic campaign director, bestiary and
  progression are retained in code. For development/regression work only,
  `/?legacy` boots that archived director; production always opens the aunt visit.

## Play

1. Each match deals **three main-deck cards and one free 0/1 Уголёк**. Play the
   ember into a lane, then offer it as blood for a stronger card.
2. Select a card, mark your own creatures if blood is needed, and choose a
   valid lane. The whole payment is atomic. Escape, Backspace, **Отложить** or a
   second click on the card cancels without paying. Bone costs use bones from
   your own deaths.
3. Ring the suspended bell. Creatures attack **left-to-right**, the aunt's
   visible queue advances into empty lanes, then her creatures attack.
4. **Five net direct damage** extinguishes the losing side's life candle.
   Opposite direct damage cancels numerically: the two candles visualize the
   shared advantage, not two independent HP pools. There is no extra balance
   model or visible scale graph.
5. From turn two, take exactly **one main card or side-deck ember** before
   playing or ringing again. Unplayed cards remain in hand. There is no discard
   or reshuffle; exhausting both stacks brings growing Starvation.

The shared combat system has four lanes, a visible opposing queue, Fair Hand,
31 explicit stat-line baselines and 21 working sigils. It is an **Act I-style
adaptation**, not a complete Inscryption recreation or 201 independently balanced
abilities. Exact timing, costs, deliberate differences and the archived campaign
are documented in **[docs/RULES.md](docs/RULES.md)**.

| Input | Action |
|---|---|
| Click/tap a hand card · `1–9` | Select or deselect |
| Click your on-board creature | Mark/unmark a sacrifice |
| Click a highlighted lane · `A S D F` / `Ф Ы В А` | Place; keyboard marks a required sacrifice first |
| `Q / Й` · `R / К` | Draw main card · free ember when a draw is due |
| `E / У` | Ring the bell |
| `Escape` · `Backspace` | Cancel the selection and return to the seated view |
| Double-click / right-click a card | Read the complete card and sigils |
| Click the aunt · **Поговорить** | Talk without changing the match |
| View buttons · pointer at a side edge | Look at field, queue, right-hand decks or left-hand candles/bell |
| `H / Р` · `M / Ь` | Rules · opt-in sound |
| **Осмотреть** | Hide the interface without moving the table |

## One physical table

- **Fixed world geometry:** a rounded, bevelled walnut slab with a moulded
  apron, turned feet, local grain/normal textures and restrained contact shadows.
  The player sits at the near edge; the aunt is across the table. No cursor
  orbit, sliding scenery, floating rune arcs, ambient smoke or dust crosses the
  wood. The near edge stays below the seated viewport, including portrait.
- **Gaze, not a dashboard:** dedicated seated, leaned-field, upward-queue,
  decks and candle/bell views look at the same table. The close field deliberately
  excludes the queue; looking up sends the near row below the screen. A short
  edge dwell avoids accidental switches. Native view buttons support touch and
  keyboard. A required draw opens the actual adjacent right-hand piles.
- **One opaque 3D hand:** camera-relative stock with genuine reverse and sharp,
  font-gated rules ink. Browsing restores the modest 0.96-unit lift and uses a
  softer spring, not a full-table extraction. Neighbours open sideways so the
  whole print can be read. Stack rank stays fixed through return. Selection has
  priority over hover, a small printed check, and a separate lowered placement
  pose; a hovered card is not a committed choice.
- **Marks where payment happens:** choosing a blood-priced card prints a drop
  and its blood value in substantial, high-contrast wax/ink directly on eligible
  **played cards**. Marked sacrifices
  show a check and **ЖЕРТВА**; a crossed drop means forbidden; **∞ ОСТАНЕТСЯ**
  explains Many Lives. Nothing is sacrificed until placement. No automatic
  explanation panels, tooltips or price ribbons cover the game. Full rules
  remain behind the book. On the first visit the aunt teaches short steps in
  response to actual actions, once, without forcing moves or changing rules.
- **A voice, not a dialogue plaque:** Caveat's Cyrillic handwriting gathers
  letter by letter with irregular cadence and punctuation pauses. Plain
  Commissioner replies have hover/press/choice feedback, no boxes, separators,
  numbers, decorative ornaments or poster heading. Click the speech or its
  ellipsis to finish; reduced motion is immediate. The full sentence is available
  to screen readers before the animation. No letter/typewriter audio is used.
  Cream faces, petrol-blue relief and warm/coral keyword ink separate the voice
  from the wood. Contextual remarks choose an unoccupied room margin using the
  actual HUD/hand bounds; they do not sit over round, turn or navigation controls.
  Reduced motion retains the exact same colour hierarchy.
- **The user's aunt:** all four original 2752×1536 images in `src/assets/visit/`
  are used intact, with one shared world-space composition and quiet expression
  crossfades for rest, speech, explanation and laughter. No generated portrait
  replaces them, no image is keyed, and the physical foreground table remains.
  A bounded, static window-fill shader recovers facial/eye detail before the
  scene grade without raising the room exposure or painting artificial eyes.
- **Softer material sound:** quieter paper/felt/wood gestures with attack/release
  envelopes replace rising selection beeps, square-wave errors and harsh hurt
  buzzes. The low, warm score and effects have independent saved volume controls
  in settings. Audio still starts muted and only enables on a user gesture.
- **Full-face input:** one native button per card covers its complete resting
  footprint, raised face and the continuous bridge between them. Projected
  convex hit regions avoid browser clipping of overflowing button children.
  No detached top-card overlay, duplicated focus stop or bottom-only strip.
  Explanations do not float over held stock.
- **Correct layering:** board ink, played cards, sacrifices and strikes are
  world meshes. Held stock is composed above them in the same WebGL scene, so
  lane outlines, other cards and typography cannot shine through its artwork.
  All source art stays opaque and contained; no decorative rim or title header
  has been added. Titles are printed near the bottom of the stock.
- **Actual-pile motion:** face-down stock leaves the current right-hand stack,
  flips independently and joins the fan. A played card travels through a world
  arc, settles on its lane and gives a short contact response. Strikes, slides,
  deaths and retained Many Lives offerings are distinct physical effects.
  Airborne units float above their slot with a small continuous roll and a
  separated contact shadow; their complete native hit target follows the face.
  Strikes have wind-up, contact, defender recoil and finite world-space flecks.
  Sacrifice/death curl and char the actual paper along an irregular hot edge,
  rather than fading a duplicate. Many Lives offers blood without burning away.
  Reduced motion retains static elevation but suppresses bobbing and event
  movement. Resize, hidden-tab handling and disposal preserve cancellation.
- **Crafted life candles and ceiling bell:** sculpted wax, tears, recessed
  pools, wicks, painted flame envelopes and fluted brass holders. Each life
  candle consumes wax and goes out at defeat. The hollow profiled bell has
  interlocked upper links, a clapper and reachable pull-chain/ring; a fixed-step
  damped pendulum/spring model responds to an impulse and settles.
- **Honest scene scope:** the aunt/room is a local user-supplied illustrated matte,
  not a rigged or lip-synced character. No opponent hands reach across the table.
  Original copperplate GLSL, local fonts and opt-in WebAudio synthesis remain.

**Foil work remains paused.** Hand, table, flights, gifts and the collection grid
are matte. The pre-existing codex/inspector experiment is unchanged; this pass
adds no new foil shader, masks or edition claims. See **[docs/ARTWORK.md](docs/ARTWORK.md)**.

## Saving the collection

Every committed rules action is saved synchronously **before** awaiting the
camera or animation. Snapshots contain seed, exact RNG state, zones/UIDs/order,
queue, wounds, bones, direct-damage advantage, side stack, album, selected deck,
fixed gift offers and visit stage. Hydration does not shuffle or run a new combat
constructor. Claiming a gift and adding it to album/deck is one saved transaction.

The visit uses **`lacurada.aunt-visit.v1`**, version 1 / `aunt-table-1`, separately
from the archived `lacurada.descent.v1` campaign. Damaged visit data is copied to
`lacurada.aunt-visit.recovery.v1` before a fresh visit is created. Validation checks
card conservation, ownership, unique IDs, progression and legal stable phases;
it is corruption handling, not tamper-proof anti-cheat.

If browser storage is blocked or full, play continues and the footer explicitly
says **БЕЗ ЗАПИСИ**. The album can download a JSON backup; there is no in-app
backup-import or cloud sync. Use one active game tab. Clearing browser/site data
removes the local album. Seed input accepts integers from `0` to `4294967295`;
a new seed preserves the collection, not a promise to repeat a previous deal.

## Checks and structure

```text
src/game/
  VisitGame.ts / visitSession.ts      aunt director, album, gifts and checkpoints
  combatEngine.ts / combatStorage.ts  shared deterministic rules and validation
  LacuradaGame.ts / runStorage.ts     retained eight-encounter campaign
  cards.ts / heroCatalogue.ts         201 collectible definitions, two tokens
  cardTemplates.ts / sigils.ts        explicit baselines and executable sigils
  enemies.ts                         eight retained authored opponent patterns
src/scene/
  TableScene.ts / tableLayout.ts      fixed table, camera glances and projections
  TableHand.ts / handLayout.ts        camera-local opaque fan and springs
  TableBoard.ts / TableCardMotion.ts  world ink, played stock and physical motion
  HeldCardTexture.ts / sacrificePrint.ts  original + live rules/payment ink
  CardSurfaceEffects.ts / CardEmbers.ts  procedural char, heat and finite flecks
  cardPresentation.ts                   airborne and attack pose envelopes
  AuntPortrait.ts                     four user-authored room/expression plates
  RitualChamber.ts / craftedGeometry.ts  walnut table and crafted surfaces
  TableFurniture.ts / bellPhysics.ts    life candles and pulled hanging bell
  PrintPostProcess.ts / candleFlame.ts   print treatment and flame envelope
src/ui/
  Hud.ts / visit.css                  album, gifts and native input
  ConversationMotion.ts / conversation.css  accessible kinetic dialogue/replies
  visitIntro.ts (game)               once-only, action-driven aunt guidance
  handHitRegion.ts / projective.ts    convex hand targets and shared homographies
  auntAsideLayout.ts                 collision-free contextual voice placement
  HandMotion.ts                      motion/cancellation + archived DOM fallback
  CardInspector.ts / FoilRenderer.ts  retained codex/inspector, foil experiment paused
src/audio/DungeonSynth.ts             opt-in local synthesis
src/assets/visit/                     local room, walnut colour and normal maps
tests/support/reader.ts               test-only legal lookahead, never runtime AI
```

- `npm run check` is the CI gate (Node.js 22, read-only permissions). Unit tests
  cover rules, strict hydration, gift idempotence, ownership through losses and
  restarts, enlarged 17/128/201-card decks, director checkpoints, geometry normals,
  bell settling, full-face targets and the retained eight-encounter route.
- `tests/aunt-visit.spec.mjs` exercises the real default-entry conversation,
  reloads, full raised-face clicks/cancellation, pixel-level opaque-hand occlusion,
  3D deals/play/sacrifice, bell pull, a legal winning action, gift persistence,
  deck editing, touch and blocked storage. Its targeted late-match fixture is
  obtained by legal actions; it is **not** a claim of 193 browser-played wins.
- `tests/readability-and-dialogue.spec.mjs` covers the uncluttered table, moderate
  hover versus committed selection, actual on-card sacrifice marks, authored
  expressions, plain kinetic replies, accessibility and independent audio mix.
- `tests/table-effects.spec.mjs` has normal-motion checks for remark/HUD
  separation, printed payment/cancel, procedural burn, airborne full-face input,
  upward-lit paper, strike contact, finite-emitter cleanup and reduced motion.
  Its setup is obtained only by legal seeded actions, not patched live stats.
- Other browser suites explicitly use the development-only archived director
  to retain campaign, codex, inspector, composition and legacy-motion regressions.
  Responsive checks range from 320×568 / 640×360 to 2560×1440, including a
  980×490 window at 1.6× density. Software WebGL is a correctness check, not a
  claimed hardware FPS benchmark.
- High quality caps render density at 1.6× and uses 1024² shadows; balanced uses
  1× and 512². Reduced motion honours the OS unless explicitly saved. The render
  loop pauses while hidden. `window.__lacuradaScene` is development-only.
- Linux x64 tests use registry-distributed Chromium. Elsewhere install Chromium
  with `npx playwright install chromium`, or set
  `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to an installed browser.
- `.artifacts/`, reports, browser binaries and build output are ignored, not
  shipped assets or committed visual evidence.

## Artwork

The 200 supplied JPGs remain **byte-for-byte originals**:
**92,771,043 bytes (88.47 MiB)**, plus the retained Cinnabar Vow and eight old enemy
plates. No hero alpha masks, luminance keying, cropping or foil work is introduced.
The archive loads originals in pages of 24, not all full-size images at boot.
See the dimensions/hashes and provenance in **[docs/ARTWORK.md](docs/ARTWORK.md)**.
No Inscryption illustration, sound, frame or proprietary game code is shipped.
