#!/usr/bin/env python3
"""Non-destructive art import. Requires Pillow; never resizes or rewrites card JPGs.

Usage: python scripts/prepare-art.py PATH_TO_EXTRACTED_SRC_ASSETS
The source revision and source URLs are recorded in docs/ARTWORK.md.
Hero masks are separate full-resolution alpha mattes. Enemy RGB is preserved
losslessly; an opaque scanline envelope deliberately keeps ALL interior blacks.
"""
from collections import Counter
from hashlib import sha256
from pathlib import Path
import argparse
import json
import shutil
from PIL import Image, ImageChops, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parent.parent
SOURCE_REVISION = "0c8a935095eea441bd5202dd9b1af30af4be740e"


def exterior_mask(image):
    """Only border-connected near-black is background. Enclosed blacks survive.

    Closing tiny JPEG gaps before flood filling prevents a dark garment from
    being confused with the exterior through a one-pixel compression seam.
    RGB pixels are NEVER changed by this procedure.
    """
    maximum = ImageChops.lighter(ImageChops.lighter(*image.split()[:2]), image.split()[2])
    solid = maximum.point(lambda p: 255 if p > 24 else 0)
    solid = solid.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.MinFilter(9))
    # Pad so all four edges share one exterior flood-fill component.
    padded = ImageOps.expand(solid, 1, fill=0)
    ImageDraw = __import__('PIL.ImageDraw', fromlist=['floodfill'])
    ImageDraw.floodfill(padded, (0, 0), 128, thresh=0)
    filled = padded.crop((1, 1, image.width + 1, image.height + 1))
    return filled.point(lambda p: 0 if p == 128 else 255).filter(ImageFilter.GaussianBlur(.65))


def enemy_envelope(image):
    """Conservative opaque hull per scanline: no internal black can be a hole.

    A little extra black between limbs is intentional and blends into the dark
    vault. This is safer than a chroma key that destroys eyes, robes and armour.
    """
    rgb = image.load()
    mask = Image.new('L', image.size, 0)
    from PIL import ImageDraw
    draw = ImageDraw.Draw(mask)
    for y in range(image.height):
        xs = [x for x in range(image.width) if max(rgb[x, y]) > 28]
        if xs:
            draw.line((max(0, xs[0] - 4), y, min(image.width - 1, xs[-1] + 4), y), fill=255)
    mask = mask.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(.6))
    return mask


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    args = parser.parse_args()
    source = args.source
    target = ROOT / 'src/assets'
    (target / 'foil-masks').mkdir(parents=True, exist_ok=True)
    manifest = {'repository': 'WASKERIONIN/Lacurada', 'revision': SOURCE_REVISION,
                'cardTransform': 'byte-for-byte original JPG; separate alpha mask for heroic foil', 'cards': [], 'enemies': []}
    for path in sorted((source / 'cards').glob('*.jpg')):
        image = Image.open(path).convert('RGB')
        dest = target / 'cards' / path.name
        shutil.copyfile(path, dest)
        # Remove the superseded lower-resolution copy, not the original plate.
        (dest.with_suffix('.webp')).unlink(missing_ok=True)
        entry = {'id': path.stem, 'width': image.width, 'height': image.height,
                 'bytes': path.stat().st_size, 'sha256': sha256(path.read_bytes()).hexdigest()}
        if path.stem.startswith('hero_'):
            mask_path = target / 'foil-masks' / (path.stem + '.png')
            if not mask_path.exists():
                mask = exterior_mask(image)
                mask.save(mask_path, optimize=True)
            entry['mask'] = f'foil-masks/{path.stem}.png'
        manifest['cards'].append(entry)
    for path in sorted((source / 'enemies').glob('*.jpg')):
        image = Image.open(path).convert('RGB')
        rgba = image.copy().convert('RGBA')
        rgba.putalpha(enemy_envelope(image))
        dest = target / 'enemies' / (path.stem + '.webp')
        rgba.save(dest, lossless=True, exact=True, method=6)
        restored = Image.open(dest)
        assert restored.size == image.size
        # exact=True retains the original RGB even underneath transparent pixels.
        assert ImageChops.difference(restored.convert('RGB'), image).getbbox() is None
        manifest['enemies'].append({'id': path.stem, 'width': image.width, 'height': image.height,
                                   'sourceSha256': sha256(path.read_bytes()).hexdigest(),
                                   'bytes': dest.stat().st_size, 'interior': 'opaque scanline envelope; original RGB lossless'})
    (ROOT / 'docs').mkdir(exist_ok=True)
    (ROOT / 'docs/art-manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n')
    print(Counter({'cards': len(manifest['cards']), 'heroMasks': sum('mask' in c for c in manifest['cards']), 'enemies': len(manifest['enemies'])}))
    print('Original card bytes:', sum(c['bytes'] for c in manifest['cards']))
    print('Restored enemy bytes:', sum(c['bytes'] for c in manifest['enemies']))


if __name__ == '__main__':
    main()
