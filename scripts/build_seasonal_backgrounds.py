"""Build the runtime seasonal dining-room backgrounds from the original artwork.

Usage: python scripts/build_seasonal_backgrounds.py "<folder with the original JPGs>"

Reads the originals (never modifies them) and writes optimised WebP copies to
public/assets/restaurant/seasonal/. The mapping is explicit on purpose: a
season/time that has no artwork must be left out here and handled by the
fallback order in src/game/customization/seasonalRoomResolver.ts.
"""
import sys
from pathlib import Path

from PIL import Image

MAX_WIDTH = 2048
SOURCES = {
    "default": "Master_Baseline_1589261e.jpg",
    "spring_afternoon": "Spring_Afternoon_3db4a17f.jpg",
    "spring_evening": "Spring_Evening_13d78966.jpg",
    "spring_night": "Spring_Night_42858c6d.jpg",
    "summer_morning": "Summer_Morning_0af00172.jpg",
    "summer_afternoon": "Summer_Afternoon_ab02ee8c.jpg",
    "summer_evening": "Summer_Evening_61c2612f.jpg",
    "summer_night": "Summer_Night_dc4b7848.jpg",
    "autumn_morning": "Autumn_Morning_70f20bb3.jpg",
    "autumn_afternoon": "Autumn_Afternoon_f150adc0.jpg",
    "autumn_evening": "Autumn_Evening_99ef7a87.jpg",
    "autumn_night": "Autumn_Night_4cf03a02.jpg",
    # Two "Winter_Afternoon" files exist. This one keeps the potted plant that every
    # other image has; Winter_Afternoon_c59f1804.jpg replaces it with a second tree.
    "winter_afternoon": "Winter_Afternoon_0bd764d9.jpg",
    "winter_evening": "Winter_Evening_f3066be1.jpg",
    "winter_night": "Winter_Night_309f7654.jpg",
}


def main() -> None:
    source_dir = Path(sys.argv[1])
    out_dir = Path(__file__).resolve().parent.parent / "public/assets/restaurant/seasonal"
    out_dir.mkdir(parents=True, exist_ok=True)
    for name, filename in SOURCES.items():
        image = Image.open(source_dir / filename).convert("RGB")
        if image.width > MAX_WIDTH:
            height = round(image.height * MAX_WIDTH / image.width)
            image = image.resize((MAX_WIDTH, height), Image.LANCZOS)
        target = out_dir / f"{name}.webp"
        image.save(target, "WEBP", quality=86, method=4)
        print(f"{target.name}: {image.size} {target.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
