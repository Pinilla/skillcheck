from pathlib import Path

from PIL import Image, ImageEnhance

OUT_DIR = Path(__file__).resolve().parent.parent / "src" / "client" / "sprites"
CLEAN_DIR = Path(__file__).resolve().parent / "clean"
RAW_DIR = Path(__file__).resolve().parent / "raw"
SCALE = 2
TILE = 40
BOARD_TILES = 12
ALPHA_CUTOFF = 128
FLOOR_BRIGHTNESS = 0.55
FLOOR_COLORS = 32
FLOOR_CONTRAST = 0.6

SPRITES = {
    "dragon": ("dragon-1007", 3 * TILE),
    "troll": ("troll-1000", 42),
    "surgeon": ("surgeon-1003", 42),
    "gunslinger": ("gunslinger-1000", 42),
    "bard": ("bard-1000", 42),
    "imp": ("imp-1002", 30),
    "rubble": ("rubble-1007", 36),
}
FLOOR = "floor-1003"


def with_hard_edges(sprite: Image.Image) -> Image.Image:
    alpha = sprite.getchannel("A").point(lambda value: 255 if value >= ALPHA_CUTOFF else 0)
    sprite.putalpha(alpha)
    return sprite


def build_sprite(source: str, size: int) -> Image.Image:
    sprite = Image.open(CLEAN_DIR / f"{source}.png").convert("RGBA")
    pixels = size * SCALE
    return with_hard_edges(sprite.resize((pixels, pixels), Image.Resampling.LANCZOS))


def build_floor() -> Image.Image:
    pixels = BOARD_TILES * TILE * SCALE
    floor = Image.open(RAW_DIR / f"{FLOOR}.png").convert("RGB")
    floor = floor.resize((pixels, pixels), Image.Resampling.LANCZOS)
    softened = ImageEnhance.Contrast(floor).enhance(FLOOR_CONTRAST)
    darkened = ImageEnhance.Brightness(softened).enhance(FLOOR_BRIGHTNESS)
    return darkened.quantize(FLOOR_COLORS, method=Image.Quantize.MEDIANCUT)


def main():
    OUT_DIR.mkdir(exist_ok=True)
    for name, (source, size) in SPRITES.items():
        build_sprite(source, size).save(OUT_DIR / f"{name}.png", optimize=True)
    build_floor().save(OUT_DIR / "floor.png", optimize=True)
    print(f"wrote {len(SPRITES) + 1} sprites to {OUT_DIR}")


if __name__ == "__main__":
    main()
