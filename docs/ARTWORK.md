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

The live visit uses the user's four **2752×1536 opaque WebP originals**:

- `Сидит умиротворённо закрыв глаза_new.webp` — quiet play/rest;
- `Чтото говорит_new.webp` — conversation;
- `Объясняет правила_new.webp` — rules and first-visit guidance;
- `Смех 1_new.webp` — the aunt's amused end-of-match reaction.

`AuntPortrait.ts` maps every expression to the exact same world-space surface.
A short crossfade changes the expression; it does not simulate lip-sync or move
an opposing hand. The walnut foreground hides the pictures' painted tabletop.
The complete original files and opaque dark hair/clothing stay untouched.
`AuntPortraitLight.ts` adds only a non-destructive GPU fill, strongest around the
face and eyes, before the existing scene grade. The bounded curve preserves pure
black/white, adds no painted catchlights, and is zero at all picture boundaries.
Both crossfade materials use the same fill. Quiet boundary-pixel extensions fill
the room outside their surface.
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

Caveat and Commissioner are locally bundled OFL variable fonts used only for
the new spoken/reply typography; the card print keeps its existing typefaces.

The user's Retro Clash palette (`#1A3437`, `#255D6B`, `#C93C41`, `#F69550`,
`#FBF0D6`) anchors `visitPalette.css`: cool, crisp letter side-walls and contact
shadows support cream handwriting; blood keywords have coral ink, gifts/embers
have apricot, and bones/candles have icy reflected light. Plain replies, small
table labels, the book and album share the hierarchy. There are no new dialogue
frames, decorative card rims or source-art recolours.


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
