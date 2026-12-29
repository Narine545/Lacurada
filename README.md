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
- **One opaque 3D hand:** camera-relative stock, genuine reverse and runtime
  rules ink on each face. Delta-time springs contract the fan as it grows; a
  strong lift, straightening and neighbour spacing make browsing legible. The
  previous card lowers before the next rises. A card keeps its stack rank for
  the entire rise and return, sliding out from, and back beneath, its neighbour
  rather than changing layers mid-animation. The whole reading pose clears the
  fan, including long names and stats. A stationary cursor keeps its card:
  layout-generated pointer crossings cannot start a hover/return loop in a
  dense fan. Choosing a lane lowers the hand enough to leave placement centres
  usable.
- **Payment at a glance:** hovering, keyboard focus or touch selection shows a
  rules margin with explicit **НУЖНЫ ЖЕРТВЫ / БЕЗ ЖЕРТВ**, blood/bone/free price,
  current payment progress and sigil explanations. It avoids the actual held
  faces and becomes a short price/progress ribbon above the hand in a tight
  portrait window. On a short landscape field it briefly takes the masthead's
  strip, leaving all sacrifice/lane targets and cancellation clear. Reading-pose
  geometry reserves room for the portrait ribbon without hiding the name or
  stats behind the fan. High-contrast dark keylines and warm
  inlays keep the aunt's slots visible at the far end of the table.
- **Conversation in motion:** broad, unboxed typography over the sitting room,
  masked word reveals, a moon ornament and numbered, staggered replies. Answers
  are immediately operable, not timer-locked. Click the speech or **ПОКАЗАТЬ
  СРАЗУ** to finish the reveal; reduced motion presents the full text immediately.
  Screen readers receive each complete sentence from the start.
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
  Resize, reduced motion, hidden-tab handling and disposal clear temporary stock.
- **Crafted life candles and ceiling bell:** sculpted wax, tears, recessed
  pools, wicks, painted flame envelopes and fluted brass holders. Each life
  candle consumes wax and goes out at defeat. The hollow profiled bell has
  interlocked upper links, a clapper and reachable pull-chain/ring; a fixed-step
  damped pendulum/spring model responds to an impulse and settles.
- **Honest scene scope:** the aunt/room is a local generated illustrated matte,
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
  HeldCardTexture.ts                  complete original + runtime rules print
  RitualChamber.ts / craftedGeometry.ts  walnut table and crafted surfaces
  TableFurniture.ts / bellPhysics.ts    life candles and pulled hanging bell
  PrintPostProcess.ts / candleFlame.ts   print treatment and flame envelope
src/ui/
  Hud.ts / visit.css                  album, gifts and native input
  ConversationMotion.ts / conversation.css  accessible kinetic dialogue/replies
  cardGuide.ts / cardGuide.css        contextual payment and sacrifice help
  handHitRegion.ts / projective.ts    convex hand targets and shared homographies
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
- `tests/readability-and-dialogue.spec.mjs` checks kinetic replies, skip/reduced
  motion, screen-reader text, live payment help, the actual long shrine-servant
  print, fixed stack order through the return and far-side slot contrast.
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
