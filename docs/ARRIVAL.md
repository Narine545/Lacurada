# The walk to Morana's cellar

## Runtime ownership

`main.ts` keeps the original `VisitGame` and table lifecycle. First Start runs
the manual authored prologue, then a dynamically imported `ApproachScene`.
An existing valid table save without a walk record resumes directly at the
table: upgrading the game does not strand a live match outdoors.

The new scene owns only its engine/canvas, forest, cottage, movement, two
hinges, opt-in sound and arrival-specific graphics. The table presentation is
paused and its DOM is invisible/inert during the walk. At the cellar foot the
front door blacks out **before** the arrival scene is disposed. The existing
950ms visible-black pause and presented candle/world/HUD boundaries then run.
No new world filter is attached to `TableScene`.

The real shop has no aunt mesh or dialogue character: Morana remains in the
original cellar composition. The portal is decorative and has no destination,
trigger, interaction target or way through the rear walking boundary.

## Geometry and circulation

- The approach's world-space ribbon is straight along X=0, bounded to a 1.26m
  centre radius on each side. Banks, roots, ferns and old growth frame it; there
  is no forest graph, alternate clearing, landmark, ruin or collectible route.
- The cottage faces the same threshold but turns 0.34 radians relative to the
  path. `houseWorld` / `houseLocal` are the single shared transformation for
  wall geometry, target positions, collision, area labels and descending floor.
- The shop door has an actual empty aperture. Its arched oak leaf and forged
  fittings pivot around one jamb, and collision opens only after the hinge has
  visibly swung far enough. There is no distance-based shop teleport.
- `SHOP_SOLIDS` reserves the counter, shelves and upstairs flight. A swept,
  substepped circular visitor slides against furniture instead of tunnelling
  through it during a slow frame. The upstairs gate is physically modelled and
  deliberately has no open/travel action.
- A continuous passage beside the counter leads behind it to a second hinged
  doorway. Thirteen descending stone treads, enclosing walls and a handrail
  continue through that aperture. Reaching the bottom invokes the table handoff.
- WASD walks, left/right arrows turn, pointer drag looks around, E or a nearby
  native button interacts. Touch uses held movement buttons and drag-to-look.
  Card-speed preferences never alter the walking speed or the door clock.

## Durable state, not a second card save

`lacurada.shop-approach.v1` stores only:

- version, completed flag;
- world X/Z and gaze yaw/pitch;
- front/cellar hinge-open flags;
- an optional deferred new-game seed.

Pose/hinges are saved during movement and on key release, blur, menu and
visibility changes. Menu freezes both movement and rendering; continuing does
not restart the approach. Invalid/non-finite or colliding saved poses recover
on the path without editing the album, current match, RNG or story trail.

A confirmed **New Game** made at an already hydrated table resets that visit
once and starts a fresh walk, retaining collection, deck and lifetime results.
It does **not** also queue a second deferred reset. A New Game made at the cold
title before the table has started carries its seed through the walk; the
existing visit applies/checkpoints it at the cellar boundary. Its acknowledgement
is cleared only after a matching card seed is persisted. An unread ended story
or already-earned unclaimed gift still refuses reset through the existing guard.

These are separate localStorage records, not a cross-tab transaction system.
Blocked storage retains the walking pose in memory for this tab; existing card
storage warnings/recovery remain authoritative for the collection.

## Rendering and provenance

`vendor/ForestBatch.js` / `ForestGeometry.js` adapt CastleMage's MIT static
geometry and flora helpers at `2aaa61c118c12517de25b0fac5d942411c67f0ef`.
`public/licenses/CastleMage-MIT.txt` ships with the application. Local original
forest texture maps supply old bark, drooping boughs, ferns, sedges, vines and
moss. Cut stone/flags reference Алый Предел. The cottage silhouette, overlapping
curved shingles, physical shop stock, labels and embossed books are authored
here. No CastleMage interface, map, NPC, quest or dungeon rules are imported.

The geometry is merged into material/spatial cells with normalized AO/wind/
practical-light attributes. The scene uses local baked contact attenuation,
practical lamps, a depth/height-dependent distance fog and a layered procedural
sky. It does not claim the full CastleMage volumetric-air/cloud-shadow pipeline.

`lacurada.walk-graphics.v1` stores independent arrival-only settings:

| Mode | Target height | Colour steps | Dither | Scanline amount |
|---|---:|---:|---:|---:|
| Чёткий HD | native, capped at 1080px | no print pass | none | none |
| PSX · 360p | 360px | 36 | 0.40 | 0.025 |
| PS1 · 1997 | 256px | 31 | 0.58 | 0.042 |

HD has 100 / 67 / 50% render scales. Air and local-contact controls affect this
scene's own materials. The low-resolution post-process is owned/disposed by
the arrival engine and cannot recolour the original table/card artwork.

## Verification scope

- `src/arrival/approachPlan.test.ts`: straight confinement, closed/open
  apertures, rotated frames, counter/upstairs collision, continuous service
  passage, cellar descent, target selection, corrupt data and optical defaults.
- `tests/shop-approach.spec.mjs`: the full real-keyboard/pointer Start → forest
  → door → interior → menu/reload → behind-counter cellar → original table
  route; all three optical modes; a separate confirmed-New-Game/reload check
  preserving the exact newly reset album/match.
- `tests/fixtures/approach.html`: full geometry/input without the expensive
  card scene, for visual environment review; no production entry shortcut.
- Existing table regressions explicitly resume a completed approach. The real
  table still separately checks eye-mode input, local AO, the original art and
  physical resources; typography fixtures cover all authored beats/fonts at
  narrow widths without clipping, scrolling or tiny type.

Screenshots and tests do not substitute for the user's visual judgement of
framing, craft, resource placement or the house's resemblance to the reference.
