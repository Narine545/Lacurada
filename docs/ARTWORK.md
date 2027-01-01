# The two hundred plates

Imported from the art collection supplied for this project:

- Repository: https://github.com/WASKERIONIN/Lacurada
- Branch at import: `arena/69ff8cb2-lacurada`
- Exact revision: `0c8a935095eea441bd5202dd9b1af30af4be740e`
- 200 JPG card illustrations: **147 heroic + 53 other plates**.
- Original card payload: **92,771,043 bytes** (88.47 MiB).
- `cinnabar_vow.webp` is the previously authored LACURADA plate, retained separately.

`art-manifest.json` records each imported file's dimensions, size and SHA-256
for identity checks. The JPGs in `src/assets/cards/` are **byte-for-byte originals**:
no resizing, recolouring, recompression, transparency key or baked-in effect.
Superseded small WebP copies of the same 24 illustrations were removed.

## Proportion and original-art inspection

The stock has a 2:3 aspect ratio. DOM images use `object-fit: contain`, including
the complete queue cards and archive/reward thumbnails. The 198 portrait JPGs
are 1024×1536. The two exceptional plates remain uncropped in deliberate insets:
`hero_sultana` is 1536×1024, and `spit_resin` is 1145×1374. They are not stretched
to fill a portrait.

The held hand is now actual Babylon stock. `HeldCardTexture.ts` contains the
same source image in a supersampled **1024×1536 runtime render texture** for
the normal hand, then prints current rules typography on the face so neighbouring
meshes occlude it correctly. Canvas names are measured only after the local
Cyrillic font has loaded; complete names wrap at spaces above a separate stats
baseline. Smooth IBM Plex Mono replaces the former pixel-style stat print.
Trilinear mipmaps and anisotropic filtering retain detail at oblique angles.
Board pieces use 512×768; above twelve held cards the resting pieces also use
512×768 and the hovered piece is promoted to 1024×1536, bounding texture memory.
This does not overwrite, recompress, segment or export any source asset. A
DOM print is retained as a loading/context fallback; the large inspector uses
the original full-resolution image, not this runtime texture. No decorative
outline or one-sided coloured frame is added to the stock.

The card inspector is large, reversible and operable by mouse/touch drag or
keyboard. It has front/back, zoom and reset controls. **ГРАВЮРА** hides live
labels, print shading and the coating, showing the complete opaque original.
Black robes, hair, armour and source backgrounds are image pixels, not holes.
The existing local card-back illustration is shown on the reverse.

## Reflective coating experiment, never image alpha

**Current presentation:** coating is disabled on the gameplay hand, board and
flight pieces, aunt gifts and the collection grid while its selective placement is reconsidered. The existing
archive/inspector experiment and eligibility data remain available for review.
No replacement full-character overlay has been added in this pass.

The earlier 147 generated hero masks have been **removed**, along with the
importer path and manifest fields that produced them. Identifying near-black
pixels as a background damaged valid dark parts of illustrations. Even a PNG
with a valid alpha channel was not proof of correct segmentation. No card uses
luminance keying, silhouette extraction or `mask-image` now.

`src/ui/FoilRenderer.ts` draws a separate, additive-looking reflective coating
in **one shared WebGL canvas**, rather than creating a context for every card.
A shader combines fixed microfacet orientations, embossed grooves, sparse
specular flakes, a Fresnel response and thin-film interference. Six stable
palettes and per-card seeds come from `cardAppearance.ts`. Nothing samples or
modifies the original image's RGB or opacity.

Four registration corners attach the coating to the actual projected stock,
including inspector tilt. Gameplay hand, table, temporary deal/summon pieces, gifts and collection-grid
cards are explicitly excluded. The native dialog and inspector zoom viewport clip it. Text
regions are kept quiet; the reverse and original-art mode receive no coating.
Reduced motion stops the idle light drift and unchanged frames are not redrawn;
intentional card rotation still changes the reflection. If the extra WebGL
context or shader is unavailable, the opaque original and game remain usable.

### Explicit eligibility, not guessed edition history

The finish uses a **positive allowlist of 135 reviewed heroic illustrations**.
Twelve illustrated-scene heroes remain matte, including **Дудочница**; the other
non-heroic plates and Киноварный обет are also matte. Unknown future IDs default
to matte rather than inheriting foil from a `hero_` prefix or rarity.

This classification was made by visual review of the imported collection.
**The upstream data does not label editions, and a historical 135/12 edition
split has not been independently established.** The two sets in
`src/ui/cardAppearance.ts` are presentation policy, not provenance metadata.
Changing a finish never changes costs, stats, sigils, rewards, RNG or saves.

## Why not WebP everywhere?

A nine-plate comparison at original resolution produced lossless WebP files
around 2–4 times larger than the existing JPGs. Lossy conversion would discard
information. Neither trade-off meets this import's goal, so the original JPGs
are used. The archive lazy-loads originals in pages of 24 rather than making
all 200 full-size images a startup download.

## Enemy plates

The previous black colour key removed dark features inside armour, faces and
robes. The eight original JPGs were recovered from the same source revision.
Their replacement WebPs preserve the original RGB **losslessly at the original
resolution**, including RGB underneath transparent pixels (`exact=True`).
Alpha removes only the border-connected exterior. Reviewed opaque core polygons
protect the dark interior of each figure, even if a compression seam connects
a robe or face to the exterior. This also clears spaces between raised arms
and heads. The landscape Hemlet plate retains its original aspect ratio. These
are conservative cutouts, not a claim of perfect hand-authored mattes.

The full original enemy plates remain in the archived bestiary and interludes.
The archived director's seated shadow/eyes placeholder is also retained. The
production table now shows the aunt, not those enemies.

## The aunt's room and table

The live visit retains the user's four **2752×1536 opaque WebP originals**:

- `Сидит умиротворённо закрыв глаза_new.webp` — quiet play/rest;
- `Чтото говорит_new.webp` — conversation;
- `Объясняет правила_new.webp` — rules and first-visit guidance;
- `Смех 1_new.webp` — the aunt's amused end-of-match reaction.

The additional `Скрестила руки_new.webp` is **2096×1184**, imported from the
user's asset-only upload on `arena/4f407ab2-lacurada` at `8a89782`. It is the
watchful playing pose, not a replacement for any of the four original files.

Five more labelled **2752×1536** originals were added in the user's asset-only
upload `ac60cfd`; names are preserved verbatim, including their spelling:

- `Руки скрещены говорит 1_new.webp` — short in-match speech;
- `Руки скрещены говорит 2_new.webp` — a reply / the next match;
- `Руки скрещены о чём то мечтательно говорит прикрыв глаза_new.webp` — reminiscing about the collection;
- `Прикрывает улыбку закрыв глааза_new.webp` — quiet amusement after the aunt wins;
- `Откинулась в расслабленной позе руки за голловой смотрит как на жертву_new.webp` — relaxed, confident candle talk / “не торопись”.

Two further authored **2752×1536** action originals arrived at `342a52d`:

- `Делает фейспалм.webp` — the aunt's exasperated reaction;
- `Чуть подаётся вперёд в кресле говоря что-то.webp` — direct, leaning speech.

All **twelve** originals remain. Expressions follow the authored line/topic, not
RNG, automatic mouth flapping or a timer cycling through unrelated poses.
`AuntPortrait.ts` maps every expression to the exact same world-space surface.
`AuntPortraitComposition.ts` leaves all eleven 2752×1536 UVs at identity. Only the
2096×1184 crossed-arms source uses a proportional **1169.86 px** vertical window:
**5 source pixels** trimmed above, about **9.14** below, measured against static
candle/bookcase features rather than the moving face. Thus the 2752:1536 virtual
frame has no independent horizontal/vertical stretching. This is runtime
sampling, not a resized/recompressed derivative or an edit to the supplied file.

A **280 ms** smooth dissolve waits for the requested texture. An in-flight
transition finishes before taking the latest queued expression, rather than
switching a half-visible face/room to a different texture. Reduced motion uses
the same registered final composition immediately. It does not simulate
lip-sync or move an opposing hand. The walnut foreground hides the pictures' painted tabletop.
The complete original files and opaque dark hair/clothing stay untouched.
The former additive face/window fill is removed; it made the aunt pale when
layered with material exposure/contrast and the old room print treatment.
`AuntPortraitColour.ts` mixes the actual source RGB *after* material image
processing, only inside soft, pose-aware image-space windows around the figure.
The base/overlay correction uses the exact same dissolve as the opaque photos.
Skin, lipstick and fabric retain source pigment without adding light, boosting
saturation or painting eye details. The old screen print processor and its
mask render target are removed entirely; these material windows need neither.

These are authored spatial windows, **not luminance, skin-colour or alpha
keying**. They do not cut holes in black hair/clothing. The wall, shelves,
physical table and picture boundary extensions outside the windows keep their
existing processing/darkness. The isolated real-WebGL test compares the face
against a canvas drawn from the real source: about **0.55 mean RGB levels of
error**, versus **13.88** with ordinary room material processing, and **0** change in the
checked outer-wall patch. A half-dissolve also stays close to the blended
originals. This is a bounded fixture, not full-table visual acceptance.

Textures load on demand in an at-most-four-plate LRU cache, retaining the current,
target and latest requested image throughout a dissolve. Twelve full-resolution
RGBA plates are not uploaded together or made a startup-readiness gate. Quiet
boundary-pixel extensions still fill the room outside their surface.
The former generated `room.webp` is retained only for the development archive;
it is not the active aunt portrait.

`walnut.webp` (1024×1024) is generated wood colour, not a card-art alteration.
`walnut-normal.webp` is a derived lossless surface-normal map. The close table's
rounded edge/apron, legs, sculpted candle wax, fluted holders, interlocked chain,
hollow bell and clapper are custom mesh profiles. Flame opacity belongs only to
its separately painted envelope, never to a card illustration. These three
small runtime room/table assets are separate from the original-art manifest.
Generated working masters and visual diagnostics stay in ignored `.artifacts/`.

Sacrifice indicators and the held-selection check are runtime rules ink, not
source-art edits. The offering mark has a larger wax-toned drop, cream value,
check and strong contact/keyline relief; cancel reprints the original face.

`CardSurfaceEffects.ts` only chars/removes stock during a committed death or
sacrifice. Its irregular burn boundary uses procedural paper UVs, never image
brightness, source alpha or a silhouette mask. The edge curls on a tessellated,
upward-lit surface and emits finite painted fibres in the real scene depth
buffer. Retained Many Lives units are not erased. At rest the effect is disabled
and the complete original remains opaque. Airborne elevation and its soft
contact shadow are world-space poses, not changes to source artwork.

Nine local Cyrillic/Latin fonts, including Rubik Doodle Shadow, can be compared
and assigned independently to aunt speech and player answers. The default is
Neucha/cream speech and Pangolin/orange answers, with cool functional accents;
there is no imposed brown monochrome or single global dialogue font. The five
exact user-supplied ink/contour pairs remain selectable, each with a separate
answer colour. OFL notices are in `public/licenses/`.

**Текст** edits both voices, size, leading, outline, shadow, motion and the subtle
feathered local glass/blur without changing story/combat. Player replies are
native buttons with distinct colour/font, a round hover/focus marker and a
restrained press/entrance. There is no underline or instructional reply caption. There are no opaque plaques, borders, separator strips, scroll columns
or reading arrows. See [TYPOGRAPHY.md](TYPOGRAPHY.md) for fitting/roles and
[STORY.md](STORY.md) for durable narrative semantics.

The menu title is orange gradient ink with staggered halftone dots **clipped to
individual live Gothic letters**, restrained print depth and a warm glow. It adds
no replacement portrait, image generation or screen-wide print texture.
Decorative menu captions are removed; meaningful controls remain.


## Reproduction

Pillow is an import-time dependency, not a runtime or build dependency:

```sh
python scripts/prepare-art.py path/to/extracted/src/assets
```

The script copies card JPGs, produces no hero masks, asserts the enemy RGB
round-trip and emits the manifest. Catalogue tests verify original file
identity and the absence of the obsolete hero-mask assets/metadata.

The source is user-supplied project artwork. No Inscryption image, audio,
card frame, character model or proprietary game code is copied into this project.


## Original-colour prints and album derivatives

The photographed title uses the user's calm Morana expression, not a newly
invented portrait. Its moving shade/light is title-only. The prologue is DOM
kinetic typography over the same dimmed composition. The entrance reveals the
existing sculpted life candles and meshes, not added candle illustrations.

The room print post-process is **deleted**, including its depth-mask target,
quantisation, desaturation, vignette and grain settings. Legacy saved filter
fields are ignored. Independent entrance visibility remains; card and aunt
materials retain their neutral source-colour handling. Stock still responds to
physical lighting and event-only char/impact. No luminance key, illustration
rim or screen-wide DOM veil replaces the removed filter.

`TableContactAO.ts` adapts CastleMage's receiver-local AO principles: real
receiver domains, no fallback ground and achromatic attenuation. The adapted
MIT notice ships as `public/licenses/CastleMage-MIT.txt`. Its analytic footprints
are bound only to the walnut top, follow moving/lifted/burning table cards and
darken candle/resource feet locally. Holder/wax geometry also has local vertex
contact shading. No screen-space tint or texture mask is added.

`TableResources.ts` uses continuous asymmetrical bone shafts/knuckles, cortical
pores, a hollow turned pewter bowl with rolled lip/chasing/patina, granular ash
and torn cupped paper flakes. Both objects live on the table's left edge, not
in a detached HUD. Hover/focus reveals exact native counts; the visible pile is
bounded without truncating the actual resource. Eye mode hides chrome, **not
these physical objects, card stock or game input**. Geometry/behaviour tests do
not substitute for the user's visual assessment of craft and placement.

`src/assets/card-thumbnails/` contains 201 album-only WebPs (11,348,542 bytes),
created by `scripts/prepare-card-thumbnails.py`: EXIF-transposed RGB, Lanczos,
bounded by 360×540, quality 88. No original is overwritten, resized or replaced.
The album and archive use these eager covers; the first 24 owned/name-sorted
covers are warmed while entering. Inspection and world-space card textures
continue using `src/assets/cards/` originals. Derivatives are local project
assets, not a runtime service or an additional artwork source.


## A separate, enterable home and shop

The new arrival is **not a picture substituted for the table**. `src/arrival/`
contains its own disposable Babylon scene: a confined straight forest approach,
a thick dormant portal behind the spawn, a curved ochre shingle roof, limewashed
half-timbered house, actual hinged shop door, closed private upper stair,
stocked shop and an accessible descending service stair behind the counter.
Morana's portrait is never imported into this shop; she remains downstairs.

CastleMage is pinned to `2aaa61c118c12517de25b0fac5d942411c67f0ef`:
`ForestBatch.js` and `ForestGeometry.js` are attributed MIT geometry excerpts
from `forestBatch.js` / `forestFlora.js`. Local bark, bough, fern, vine, sedge,
moss, stone and oak textures ship in `public/arrival/castlemage/`; the full MIT
notice ships beside the existing third-party notices. No CastleMage map,
landmarks, enemies, quest state or interface is imported. The Алый Предел
reference supplies cut masonry/paving and the held, layered-cloud dusk mood,
not its red grass, castle or side content.

The cottage is newly modelled stock: overlapping curved shingles, fluted/ringed
joinery, separate window mullions/shutters/boxes, hollow lantern cages, forged
door straps and rings, local ceramic glazes, wrapping herb labels and book
covers/pages/bowed embossed spines. Those small canvases are authored locally;
they do not alter or replace any original character/card art. Herb jars are
set dressing, **not an invented potion mechanic or reward**.

The HD / PSX 360p / PS1 1997 optical choices are confined to the arrival engine.
Only the low-resolution modes create a quantisation/dither/scanline pass. It is
disposed before the cellar's black/candle entrance. The table still has no
room-wide print filter. Native walkthrough captures establish what was
inspected, not the user's approval of the environment or table composition.
