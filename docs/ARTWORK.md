# The two hundred plates

Imported from the art collection supplied for this project:

- Repository: https://github.com/WASKERIONIN/Lacurada
- Branch at import: `arena/69ff8cb2-lacurada`
- Exact revision: `0c8a935095eea441bd5202dd9b1af30af4be740e`
- 200 JPG card illustrations: **147 heroic + 53 other plates**.
- Original card payload: **92,771,043 bytes** (88.47 MiB).
- `cinnabar_vow.webp` is the previously authored LACURADA plate and is retained separately.

`art-manifest.json` records each imported file's original dimensions, size and
SHA-256 for identity checks. The JPGs in `src/assets/cards/` are **byte-for-byte
originals**. No resizing, colour grading, recompression or baked-in effects.
Superseded small WebP copies of the same 24 illustrations were removed.

## Why not WebP everywhere?

A nine-plate comparison at original 1024 × 1536 resolution produced lossless
WebP files around 2–4 times larger than the existing JPGs. Lossy conversion
would discard more information. Neither trade-off meets this import's goal,
so the original JPGs are used. The catalogue lazy-loads art rather than making
all 200 full-size images a startup download.

## Foil without repainting an illustration

Heroic foil uses full-resolution **separate PNG alpha masks** in `foil-masks/`.
These are white `LA` images with a real alpha channel, not grayscale-only PNGs
(which CSS's default alpha masking would treat as completely opaque).
Only border-connected near-black is identified as exterior, tiny JPEG seams
are closed and enclosed dark regions remain opaque. The illustration itself
is untouched; the foil is a live CSS material underneath it. Illustrations
that already have a full scene retain that scene. Six palettes, four patterns,
angles and phases are stable per plate; animation respects reduced motion.

These are conservative automatic masks, not hand-authored segmentation.
Source originals remain intact if a mask needs individual correction.

## Repairing enemies

The previous black colour key removed dark features inside armour, faces and
robes. The eight original JPGs were recovered from the same source revision.
Their replacement WebPs preserve the original RGB **losslessly at the original
resolution**, including RGB underneath transparent pixels (`exact=True`).
Alpha removes only the border-connected exterior. Small, reviewed opaque core
polygons protect the dark interior of each figure, even if a compression seam
connects a robe or face to the exterior. This also clears the genuine spaces
between raised arms and heads, without the old scanline hull's black wedges.
The landscape Hemlet plate retains its original aspect ratio. All eight
cutouts were reviewed against a contrasting background and at the game table;
this remains conservative segmentation, not a promise of a perfect matte.

Reproduction (Pillow required, not a runtime or build dependency):

```sh
python scripts/prepare-art.py path/to/extracted/src/assets
```

Existing heroic masks are kept so they can be refined by hand. Delete a
specific mask to regenerate that one; card originals are always recopied.
The script asserts the enemy RGB round-trip and emits the manifest.

The source is user-supplied project artwork. No Inscryption image, font, audio,
card frame, character or Unity code is copied into this project.
