from pathlib import Path

from PIL import Image, ImageDraw, ImageEnhance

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
    "carnie": ("carnie-1002", 42),
    "mole": ("mole-1001", 92),
    "bunny": ("bunny-1002", 92),
}
FLOOR = "floor-1003"
HELMET_MOLE_SIZE = 92
BOMB_SIZE = 92
BOMB_GRID = 46

STEEL_OUTLINE = (47, 52, 64, 255)
STEEL = (146, 156, 176, 255)
STEEL_SHINE = (214, 222, 235, 255)
BOMB_OUTLINE = (18, 18, 24, 255)
BOMB_BODY = (52, 54, 70, 255)
BOMB_SHINE = (150, 156, 184, 255)
FUSE = (201, 168, 112, 255)
SPARK = (242, 120, 46, 255)
SPARK_CORE = (255, 232, 130, 255)


def with_hard_edges(sprite: Image.Image) -> Image.Image:
    alpha = sprite.getchannel("A").point(lambda value: 255 if value >= ALPHA_CUTOFF else 0)
    sprite.putalpha(alpha)
    return sprite


def open_clean(source: str) -> Image.Image:
    return Image.open(CLEAN_DIR / f"{source}.png").convert("RGBA")


def at_board_size(sprite: Image.Image, size: int) -> Image.Image:
    pixels = size * SCALE
    return with_hard_edges(sprite.resize((pixels, pixels), Image.Resampling.LANCZOS))


def build_sprite(source: str, size: int) -> Image.Image:
    return at_board_size(open_clean(source), size)


def build_helmet_mole() -> Image.Image:
    mole = open_clean(SPRITES["mole"][0])
    helmet = Image.new("RGBA", mole.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(helmet)
    draw.ellipse((22, 0, 82, 44), fill=STEEL, outline=STEEL_OUTLINE, width=3)
    draw.ellipse((32, 5, 48, 15), fill=STEEL_SHINE)
    draw.rectangle((0, 20, mole.width, mole.height), fill=(0, 0, 0, 0))
    draw.rectangle((49, 1, 55, 19), fill=STEEL_SHINE, outline=STEEL_OUTLINE)
    draw.rectangle((17, 17, 87, 24), fill=STEEL, outline=STEEL_OUTLINE, width=2)
    mole.alpha_composite(helmet)
    return at_board_size(mole, HELMET_MOLE_SIZE)


def build_bomb() -> Image.Image:
    bomb = Image.new("RGBA", (BOMB_GRID, BOMB_GRID), (0, 0, 0, 0))
    draw = ImageDraw.Draw(bomb)
    draw.line((25, 12, 29, 6, 35, 6), fill=FUSE, width=2)
    draw.ellipse((6, 13, 38, 45), fill=BOMB_BODY, outline=BOMB_OUTLINE, width=2)
    draw.rectangle((19, 10, 27, 15), fill=BOMB_BODY, outline=BOMB_OUTLINE)
    draw.ellipse((12, 19, 18, 26), fill=BOMB_SHINE)
    draw.polygon((37, 0, 39, 4, 44, 6, 39, 8, 37, 12, 35, 8, 31, 6, 35, 4), fill=SPARK)
    draw.rectangle((36, 5, 38, 7), fill=SPARK_CORE)
    pixels = BOMB_SIZE * SCALE
    return bomb.resize((pixels, pixels), Image.Resampling.NEAREST)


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
    drawn = {"floor": build_floor(), "helmet-mole": build_helmet_mole(), "bomb": build_bomb()}
    for name, sprite in drawn.items():
        sprite.save(OUT_DIR / f"{name}.png", optimize=True)
    print(f"wrote {len(SPRITES) + len(drawn)} sprites to {OUT_DIR}")


if __name__ == "__main__":
    main()
