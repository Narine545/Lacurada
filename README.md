# LACURADA — В гостях у тёти

A local, playable card game at the aunt's walnut table. Arrive, talk, sit down,
play **three matches a day**, discover the first day's family story and collect
a new card for every victory, until all **201** are yours. **Babylon.js 9 · TypeScript · Vite.**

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

## Forest → home/shop → cellar

After Start and the manual first-person prologue, a new visitor appears on the
single straight path to Morana's house. A decorative, nontraversable portal is
behind them. The forest has **no side routes, ruins or points of interest**.
Enter the real shop door, look around the stocked interior, pass the latched
private upstairs flight, go around the counter and open the cellar door.
Descending its actual steps hands off to the original full-black → two life
candles → table entrance. Morana is downstairs, not waiting in the shop.

**WASD** walks, **left/right arrows** turn, dragging the canvas looks around,
**E** (or the visible nearby-door button) interacts. Touch has held movement
buttons and drag-to-look. Menu pauses the walk. Position, gaze and the two
hinges survive reloads; a partial walk resumes from its own saved pose without
advancing a match or story. Existing table saves resume directly at the table.
A confirmed New Game returns to the path while retaining the album/results.

CastleMage's forest geometry/textures are adapted under its MIT notice;
the cottage and constrained circulation are new. **No CastleMage HUD or side
content is imported.** Graphics offers native HD, PSX 360p and PS1 1997, plus
render scale and local AO/air options. They affect **this arrival only**, never
the original card illustrations or the filter-free table.
See [docs/ARRIVAL.md](docs/ARRIVAL.md) for coordinates, save boundaries and tests.

## A visit and a permanent album

- The default entry is Morana's animated front door, **not the eight-enemy
  campaign**. On the first entry an eight-part, player-paced first-person
  prologue explains the stolen invisibility potion and the card-game punishment.
  It can be skipped, read backwards or replayed from the title. No timed reading.
- After the story: **total blackness → the two actual life candles ignite →
  a candle-only pause → the table, authored room and interface emerge**. The
  emissive portrait is gated too; merely disabling the lights is not enough.
  Reduced motion keeps this sequence with calmer, shorter fades.
- Then talk with the aunt: ask about the cards or candles, open the album, or sit down.
  After her rules guidance, the user's **Сюжет1.txt** unfolds across the first
  three matches: the stolen potion, his excuses and the family's longevity.
  All answer branches survive; the player is explicitly **eighteen**.
- **One day = three matches**, regardless of victory or defeat. The day-end
  conversation offers a return tomorrow; there is no fixed number of days or
  assumed 250-card limit. No later-day story or potion mechanic is invented.
- Two independently styled voices borrow a broad **nonmodal**
  table-foreground composition, without scrolling or arrow controls;
  cards, draws and the bell keep working. Reading requires explicit advance,
  never a timeout. An early match outcome waits for its unread plot part before
  gifts/the next match, so dialogue cannot be skipped by winning or losing fast.
  Ambient remarks never interrupt the plot. See **[docs/STORY.md](docs/STORY.md)**.
  Her portrait returns to the pending question; she is not a targetable unit.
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

## Tempo, colour and loading

- **Скорость карт · 0.5×–2×**, saved in the same backward-compatible preference
  record, controls deal/play/strike/burn timings and hand springs. The menu and
  in-game settings share one control. It does not accelerate rules, reading,
  the room, camera or bell. Reduced motion still takes priority.
- The text-labelled **Меню** at the upper right suspends presentation/input.
  Every native visit dialog (including the first conversation and gift choice)
  has its own usable menu exit. **Вернуться за стол** restores the exact same
  match: selection, collection, deck, seed and RNG are not reset.
- **Новая игра** is a separate title-menu action, with confirmation and a safe
  cancel/Escape path. It starts a fresh seeded deal and replays the skippable
  introduction/entrance. **Story and rules guidance restart from day one**;
  album, claimed gifts, chosen deck and cumulative wins/losses survive. An ended match's unread story first offers
  **Продолжить разговор**, so restarting cannot jump past the plot.
  A pending gift is never erased or auto-claimed: the menu first offers
  **Выбрать подарок**, then a new game becomes available. This also works when
  choosing a new game from an existing save before WebGL finishes starting.
- **Текст**, beside Menu and in native conversations, opens the live typography
  debugger: the five supplied pairs plus a cream/orange preset, independent
  voice/contour colours, **nine fonts including Rubik Doodle Shadow**, size,
  leading, width, outline, shadow and motion. The aunt and player choose fonts
  separately, with live samples in menu/settings too. It saves settings, not
  story answers. Default aunt ink is cream, answers orange and labels cool blue.
- Text has an adjustable **feathered local glass/blur backing**, not a bordered
  panel. The room print filter, grain controls and mask target are **removed**.
  Physical candle lighting, independent entrance visibility and material-level
  source-colour protection remain. Local achromatic AO grounds candles and
  table cards without grading the screen. See **[docs/TYPOGRAPHY.md](docs/TYPOGRAPHY.md)**.
- The leaner title has **orange glowing halftone type**, clipped to the live
  Gothic letters. Decorative captions and arrows are removed; useful actions
  and safe new-game confirmation remain.
- Album/archive grids use local **360×540 WebP derivatives**, about **11.35 MB
  for all 201** rather than the approximately 92.77 MB JPG set. The first owned
  page is warmed during arrival and grid covers are eager. Detailed inspection
  and 3D stock still request the untouched originals. To regenerate derivatives:
  `python scripts/prepare-card-thumbnails.py` (Pillow, import-time only).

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
| Eye button | Hide interface only; cards, piles and bell remain visible/playable |
| Bones / ash at the left edge | Hover/focus for exact counts; ash opens played cards |
| **Текст** | Live independent fonts, colours and local text glass/blur |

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
- **Two voices, not a dialogue plaque:** Morana and the player have separate
  Cyrillic fonts/colours, different entrances and clear native-button answers.
  Nine local font options, calm/expressive motion and editable contour/shadow
  are available live. The local glass is feathered, not an opaque panel. No
  borders, separator strips, scrolling or reading arrows. The story
  is generously composed over the table foreground while seated; card selection
  and close-up glances hide it. **Продолжить разговор** restores the same node.
  Full text/replies fit the viewport without falling below 22px; the debugger
  reports any fitted size/leading. Reduced motion keeps complete accessible
  text without typing sounds. Contextual short remarks retain collision-free
  room placement. Fonts and source-art palettes are independent.
- **The user's aunt:** all **twelve labelled originals** in `src/assets/visit/`
  remain untouched: eleven 2752×1536 plates and the 2096×1184 crossed-arms pose.
  Only the differently sized source has a small proportional UV crop, registered
  against the static room on the same world-space surface. The two new crossed-arm
  speech poses, dreamy recollection, covered smile and relaxed confident pose
  follow the corresponding dialogue/remarks; the new facepalm and leaning
  actions accompany their authored reactions. This is not random lip-sync.
  The 280 ms dissolves wait for decoded textures and finish before accepting the
  latest queued pose. Reduced motion is immediate. An on-demand **four-plate
  cache** avoids uploading all twelve large images to the GPU at once.
  The former extra face fill is removed. Pose-aware spatial windows preserve the
  figure's **actual source RGB**, bypassing material exposure/contrast without
  brightening the surrounding room. Spatial colour windows dissolve with
  the pictures. No saturation boost, artificial eyes, luminance/skin-colour key,
  source rewrite or generated replacement portrait; the physical table remains.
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
- **Resources belong on the wood:** asymmetrical continuous cortical bones and
  a hollow chased/hammered pewter ash dish sit along the player's left edge,
  clear of lanes, candles and decks. Ash has a granular mound and cupped paper
  remnants. Exact counts appear on hover/focus; the pile caps at 16 visible
  bones without capping the actual resource. These replace permanent HUD counts.
- **Honest scene scope:** the aunt/room is a local user-supplied illustrated matte,
  not a rigged or lip-synced character. No opponent hands reach across the table.
  Local material GLSL, bundled fonts and opt-in WebAudio synthesis remain.

**Foil work remains paused.** Hand, table, flights, gifts and the collection grid
are matte. The pre-existing codex/inspector experiment is unchanged; this pass
adds no new foil shader, masks or edition claims. See **[docs/ARTWORK.md](docs/ARTWORK.md)**.

## Saving the collection

Every committed rules action is saved synchronously **before** awaiting the
camera or animation. Snapshots contain seed, exact RNG state, zones/UIDs/order,
queue, wounds, bones, direct-damage advantage, side stack, album, selected deck,
fixed gift offers and visit stage. Hydration does not shuffle or run a new combat
constructor. Claiming a gift and adding it to album/deck is one saved transaction.

The visit uses **`lacurada.aunt-visit.v1`**, version 1 / `aunt-table-1`, with the backward-compatible `story` path/calendar
member described in [STORY.md](docs/STORY.md), separately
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
  AuntPortrait.ts / AuntPortraitColour.ts  twelve originals, bounded cache, source pigment
  RitualChamber.ts / craftedGeometry.ts  walnut table and crafted surfaces
  TableFurniture.ts / bellPhysics.ts    life candles and pulled hanging bell
  TableContactAO.ts / TableResources.ts   walnut-only AO, sculpted bones and ash
  TableEntrance.ts / candleFlame.ts       independent reveal and flame envelope
src/ui/
  Hud.ts / visit.css                  album, gifts and native input
  ConversationMotion.ts / conversation.css  differentiated kinetic voices
  StoryConversation.ts / ConversationFit.ts  generous nonmodal, no-scroll story
  TextWorkbench.ts / textStyle.ts     live palettes, fonts and local glass
  visitStory.ts (game)                 first-day graph, durable path and three-match days
  visitIntro.ts (game)               action-driven guidance, reset on New Game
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
- `tests/menu-navigation.spec.mjs` is a bounded real-DOM/director check with
  **stubbed 3D/audio**, covering the visible exit at 1440/390/320 px, native-modal
  exits, cancel/Escape, new-game confirmation and exact pending-gift preservation.
  `tests/aunt-portrait.spec.mjs` decodes all twelve real WebPs on demand in an isolated
  WebGL scene, checks the four-plate cache, proportional UVs, fixed geometry and
  interrupted transitions, and compares face/crossfade RGB with the actual
  sources while verifying that an outside-wall patch remains unchanged. Dialogue
  fixture coverage also checks the new topic/reaction expressions.
  Neither fixture replaces a full-table visual/tempo acceptance pass.
- `tests/visit-story.spec.mjs` is a bounded **real-DOM/rules/director** check with
  **stubbed 3D/audio**: no gameplay lock, animated replies, branch/reload durability,
  early-result/menu gates, all three parts in order, day-two transition, and the
  longest mobile answer. It is not rendered full-table artistic acceptance.
  Units enumerate all 128 branch paths and check read/card commits with no RNG
  mutation, old-save adoption and actual camera/field exclusion math.
- `tests/aunt-visit.spec.mjs` exercises the real default-entry conversation,
  reloads, full raised-face clicks/cancellation, pixel-level opaque-hand occlusion,
  3D deals/play/sacrifice, bell pull, a legal winning action, gift persistence,
  deck editing, touch and blocked storage. Its targeted late-match fixture is
  obtained by legal actions; it is **not** a claim of 193 browser-played wins.
- `tests/quiet-table.spec.mjs` checks actual-WebGL eye-mode card/sacrifice
  interaction, distinct text roles, walnut-local contacts and physical resources.
  `tests/dialogue-fonts.spec.mjs` checks independent live/menu fonts and all
  authored text in every face at the smallest supported phone size. Passing
  these does not establish artistic acceptance of table/hand framing or craft.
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
