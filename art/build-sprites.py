import json
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter

ART_DIR = Path(__file__).resolve().parent
DRAWINGS_DIR = ART_DIR / "drawings"
MASKS_DIR = ART_DIR / "masks"
OUT_DIR = ART_DIR.parent / "src" / "client" / "sprites"
OUTLINES = json.loads((ART_DIR / "outlines.json").read_text())
INSIDE_POINTS = json.loads((ART_DIR / "cutouts.json").read_text())

SIZE = 1024
PAPER = (251, 247, 236)
PAPER_EDGE = 21
GAP_CLOSING = 9
MASK_CUTOFF = 110
CHOSEN = 128
MARGIN = 24

INK = (24, 22, 28, 255)
STEEL = (150, 162, 184, 255)
STEEL_SHINE = (222, 230, 241, 255)
BOMB_BODY = (58, 66, 104, 255)
BOMB_SHINE = (164, 176, 220, 255)
FUSE = (196, 150, 92, 255)
SPARK = (243, 126, 44, 255)
SPARK_CORE = (255, 226, 110, 255)
INK_WIDTH = 15

SPRITES = {
    "dragon": ("dragon-1005", 680),
    "enraged-dragon": ("angry-dragon-1005", 680),
    "troll": ("troll-1002", 330),
    "carnie": ("carnie-1000", 330),
    "surgeon": ("surgeon-1002", 330),
    "gunslinger": ("gunslinger-1002", 330),
    "bard": ("bard-1002", 330),
    "imp": ("imp-1004", 220),
    "mole": ("mole-1004", 220),
    "bunny": ("bunny-1004", 220),
    "rubble": ("rubble-1004", 200),
}
CAVE = "cave-1005"
CAVE_BRIGHTNESS = 0.62
CAVE_COLORS = 128


def cut_from_paper(name: str) -> Image.Image:
    drawing = Image.open(DRAWINGS_DIR / f"{name}.webp").convert("RGB")
    return with_paper_edge(drawing.convert("RGBA"), silhouette(name))


def silhouette(name: str) -> Image.Image:
    if name in OUTLINES:
        return traced_silhouette(OUTLINES[name])
    mask = Image.open(MASKS_DIR / f"{name}.png").convert("L")
    solid = mask.point(lambda level: 255 if level >= MASK_CUTOFF else 0)
    closed = solid.filter(ImageFilter.MaxFilter(GAP_CLOSING)).filter(
        ImageFilter.MinFilter(GAP_CLOSING)
    )
    filled = without_holes(closed)
    if name not in INSIDE_POINTS:
        return filled
    return only_part_at(filled, tuple(INSIDE_POINTS[name]["inside"][0]))


def traced_silhouette(points: list) -> Image.Image:
    mask = Image.new("L", (SIZE, SIZE), 0)
    ImageDraw.Draw(mask).polygon([tuple(point) for point in points], fill=255)
    return mask


def without_holes(mask: Image.Image) -> Image.Image:
    framed = Image.new("L", (SIZE + 2, SIZE + 2), 0)
    framed.paste(mask, (1, 1))
    ImageDraw.floodfill(framed, (0, 0), CHOSEN)
    filled = framed.point(lambda level: 0 if level == CHOSEN else 255)
    return filled.crop((1, 1, SIZE + 1, SIZE + 1))


def only_part_at(mask: Image.Image, point: tuple[int, int]) -> Image.Image:
    marked = mask.copy()
    ImageDraw.floodfill(marked, point, CHOSEN)
    return marked.point(lambda level: 255 if level == CHOSEN else 0)


def with_paper_edge(drawing: Image.Image, shape: Image.Image) -> Image.Image:
    paper_shape = shape.filter(ImageFilter.MaxFilter(PAPER_EDGE)).filter(
        ImageFilter.GaussianBlur(3)
    )
    paper = Image.new("RGBA", drawing.size, (*PAPER, 255))
    paper.paste(drawing, (0, 0), shape.filter(ImageFilter.GaussianBlur(1)))
    paper.putalpha(paper_shape)
    return paper


def standing_in_square(cutout: Image.Image, size: int) -> Image.Image:
    trimmed = cutout.crop(cutout.getchannel("A").getbbox())
    side = max(trimmed.size) + MARGIN
    square = Image.new("RGBA", (side, side), (*PAPER, 0))
    square.paste(trimmed, ((side - trimmed.width) // 2, side - trimmed.height))
    return square.resize((size, size), Image.Resampling.LANCZOS)


def build_helmet_mole() -> Image.Image:
    name, size = SPRITES["mole"]
    drawing = Image.open(DRAWINGS_DIR / f"{name}.webp").convert("RGBA")
    helmet = Image.new("RGBA", drawing.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(helmet)
    draw.pieslice((262, 30, 782, 470), 180, 360, fill=STEEL, outline=INK, width=INK_WIDTH)
    draw.ellipse((350, 90, 450, 150), fill=STEEL_SHINE)
    draw.rounded_rectangle((212, 236, 832, 296), 30, fill=STEEL, outline=INK, width=INK_WIDTH)
    draw.rounded_rectangle((492, 10, 552, 246), 24, fill=STEEL_SHINE, outline=INK, width=INK_WIDTH)
    drawing.alpha_composite(helmet)
    shape = ImageChops.lighter(silhouette(name), helmet.getchannel("A"))
    return standing_in_square(with_paper_edge(drawing, shape), size)


def build_bomb() -> Image.Image:
    bomb = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    draw = ImageDraw.Draw(bomb)
    fuse = [(560, 330), (600, 230), (690, 190), (770, 215)]
    draw.line(fuse, fill=INK, width=46, joint="curve")
    draw.line(fuse, fill=FUSE, width=20, joint="curve")
    draw.ellipse((190, 330, 830, 965), fill=BOMB_BODY, outline=INK, width=22)
    draw.rounded_rectangle((440, 285, 640, 380), 20, fill=BOMB_BODY, outline=INK, width=20)
    draw.ellipse((290, 450, 400, 590), fill=BOMB_SHINE)
    spark = [
        (790, 70), (825, 150), (910, 130), (860, 205), (930, 265), (840, 270),
        (825, 360), (775, 285), (695, 310), (735, 235), (680, 160), (765, 165),
    ]
    draw.polygon(spark, fill=SPARK, outline=INK, width=12)
    draw.ellipse((765, 180, 835, 250), fill=SPARK_CORE)
    shape = bomb.getchannel("A").point(lambda level: 255 if level > 0 else 0)
    return standing_in_square(with_paper_edge(bomb, shape), SPRITES["mole"][1])


def build_cave() -> Image.Image:
    cave = Image.open(DRAWINGS_DIR / f"{CAVE}.webp").convert("RGB")
    darkened = ImageEnhance.Brightness(cave).enhance(CAVE_BRIGHTNESS)
    return darkened.quantize(CAVE_COLORS, method=Image.Quantize.MEDIANCUT)


def main():
    for name, (drawing, size) in SPRITES.items():
        save(name, standing_in_square(cut_from_paper(drawing), size))
    save("helmet-mole", build_helmet_mole())
    save("bomb", build_bomb())
    save("cave", build_cave())


def save(name: str, sprite: Image.Image):
    path = OUT_DIR / f"{name}.png"
    if sprite.mode == "RGBA":
        sprite = sprite.quantize(256, method=Image.Quantize.FASTOCTREE)
    sprite.save(path, optimize=True)
    print(f"{path.name} {path.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
