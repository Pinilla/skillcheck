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
    "carnie": ("carnie-1002", 42),
    "mole": ("mole-1001", 92),
    "bunny": ("bunny-1002", 92),
}
FLOOR = "floor-1003"
HELMET_MOLE_SIZE = 92
BOMB_SIZE = 92
BOMB_GRID = 46
RUBBLE_SIZE = 38
RUBBLE_GRID = 38
TITLE = "title-1001"
TITLE_GRID = (336, 192)
TITLE_SCALE = 4
TITLE_COLORS = 48
GREEN_HUES = range(45, 125)
RED_HUE = 252
RAGE_SATURATION = 1.7
RAGE_BRIGHTNESS = 1.35

STONE_OUTLINE = (38, 34, 46, 255)
STONE_DARK = (92, 86, 104, 255)
STONE = (134, 127, 146, 255)
STONE_LIGHT = (184, 177, 193, 255)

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


def build_enraged_dragon() -> Image.Image:
    source, size = SPRITES["dragon"]
    dragon = open_clean(source)
    hue, saturation, value = dragon.convert("RGB").convert("HSV").split()
    green = hue.point(lambda level: 255 if level in GREEN_HUES else 0)
    red_hue = Image.composite(Image.new("L", hue.size, RED_HUE), hue, green)
    richer = saturation.point(lambda level: min(255, round(level * RAGE_SATURATION)))
    red_saturation = Image.composite(richer, saturation, green)
    brighter = value.point(lambda level: min(255, round(level * RAGE_BRIGHTNESS)))
    red_value = Image.composite(brighter, value, green)
    enraged = Image.merge("HSV", (red_hue, red_saturation, red_value)).convert("RGBA")
    enraged.putalpha(dragon.getchannel("A"))
    return at_board_size(enraged, size)


def draw_stone(draw: ImageDraw.ImageDraw, left: int, top: int, right: int, bottom: int):
    silhouette = (
        (left + 3, top),
        (right - 4, top),
        (right, top + 4),
        (right, bottom - 2),
        (right - 2, bottom),
        (left + 1, bottom),
        (left, bottom - 2),
        (left, top + 3),
    )
    draw.polygon(silhouette, fill=STONE, outline=STONE_OUTLINE)
    draw.rectangle((left + 2, bottom - 3, right - 2, bottom - 1), fill=STONE_DARK)
    draw.rectangle((right - 3, top + 5, right - 1, bottom - 1), fill=STONE_DARK)
    draw.line((left + 4, top + 1, right - 5, top + 1), fill=STONE_LIGHT)
    draw.line((left + 1, top + 4, left + 1, bottom - 4), fill=STONE_LIGHT)


def build_rubble() -> Image.Image:
    rubble = Image.new("RGBA", (RUBBLE_GRID, RUBBLE_GRID), (0, 0, 0, 0))
    draw = ImageDraw.Draw(rubble)
    draw_stone(draw, 11, 3, 25, 17)
    draw_stone(draw, 3, 13, 16, 26)
    draw_stone(draw, 20, 11, 34, 26)
    draw_stone(draw, 11, 18, 24, 31)
    draw_stone(draw, 1, 24, 13, 36)
    draw_stone(draw, 23, 23, 37, 36)
    draw_stone(draw, 13, 28, 24, 37)
    pixels = RUBBLE_SIZE * SCALE
    return rubble.resize((pixels, pixels), Image.Resampling.NEAREST)


def build_title() -> Image.Image:
    scene = Image.open(RAW_DIR / f"{TITLE}.png").convert("RGB")
    size = (TITLE_GRID[0] * TITLE_SCALE, TITLE_GRID[1] * TITLE_SCALE)
    small = scene.resize(TITLE_GRID, Image.Resampling.BOX)
    limited = small.quantize(TITLE_COLORS, method=Image.Quantize.FASTOCTREE)
    return limited.resize(size, Image.Resampling.NEAREST)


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
    drawn = {
        "floor": build_floor(),
        "helmet-mole": build_helmet_mole(),
        "bomb": build_bomb(),
        "enraged-dragon": build_enraged_dragon(),
        "rubble": build_rubble(),
        "title": build_title(),
    }
    for name, sprite in drawn.items():
        sprite.save(OUT_DIR / f"{name}.png", optimize=True)
    print(f"wrote {len(SPRITES) + len(drawn)} sprites to {OUT_DIR}")


if __name__ == "__main__":
    main()
