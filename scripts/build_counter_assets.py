"""Cut the two small service-counter images from the full-resolution masters.

The masters are never modified. Run again only if one of them changes.
"""
from pathlib import Path

from PIL import Image

ASSETS = Path(__file__).resolve().parent.parent / "public/assets"
MASTERS = ASSETS / "restaurant/architecture"

CROPS = [
    ("counter_slab_oak_default.png", "counter_worktop_strip.webp", (460, 556, 2260, 976)),
    ("interior_shell_master.png", "counter_cabinet_panel.webp", (1286, 1122, 1802, 1222)),
]

for master, name, box in CROPS:
    crop = Image.open(MASTERS / master).convert("RGBA").crop(box)
    target = ASSETS / "counter" / name
    crop.save(target, "WEBP", quality=90, alpha_quality=100, method=4)
    print(f"{target.name}: {target.stat().st_size // 1024} KB")
