#!/usr/bin/env python3
"""Build small album-only derivatives. Never overwrite the original plates.
Requires Pillow, as does prepare-art.py. No runtime image service is needed.
"""
from pathlib import Path
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "src/assets/cards"
DEST = ROOT / "src/assets/card-thumbnails"
DEST.mkdir(parents=True, exist_ok=True)
files = sorted([*SOURCE.glob("*.jpg"), *SOURCE.glob("*.webp")])
for path in files:
    with Image.open(path) as original:
        image = ImageOps.exif_transpose(original).convert("RGB")
        image.thumbnail((360, 540), Image.Resampling.LANCZOS)
        image.save(DEST / f"{path.stem}.webp", "WEBP", quality=88, method=6)
print(f"{len(files)} album previews; {sum(p.stat().st_size for p in DEST.glob('*.webp')):,} bytes. Originals untouched.")
