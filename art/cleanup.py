import json
from collections import deque
from pathlib import Path

from PIL import Image

GRID = 128
COLORS = 16
BACKGROUND_TOLERANCE = 60
OPAQUE = 255
CLEAR = 0


def to_pixel_grid(image: Image.Image) -> Image.Image:
    height = round(GRID * image.height / image.width)
    return image.convert("RGB").resize((GRID, height), Image.Resampling.BOX)


def is_background(pixel: tuple, reference: tuple) -> bool:
    return sum(abs(channel - base) for channel, base in zip(pixel, reference)) <= BACKGROUND_TOLERANCE


def border_points(width: int, height: int) -> list[tuple[int, int]]:
    top_and_bottom = [(x, y) for x in range(width) for y in (0, height - 1)]
    sides = [(x, y) for y in range(height) for x in (0, width - 1)]
    return top_and_bottom + sides


def neighbours(x: int, y: int, width: int, height: int):
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        nx, ny = x + dx, y + dy
        if 0 <= nx < width and 0 <= ny < height:
            yield nx, ny


def background_mask(image: Image.Image) -> set[tuple[int, int]]:
    width, height = image.size
    pixels = image.load()
    reference = pixels[0, 0]
    queue = deque(point for point in border_points(width, height) if is_background(pixels[point], reference))
    found = set(queue)
    while queue:
        x, y = queue.popleft()
        for point in neighbours(x, y, width, height):
            if point not in found and is_background(pixels[point], reference):
                found.add(point)
                queue.append(point)
    return found


def quantized(image: Image.Image) -> Image.Image:
    return image.quantize(COLORS, method=Image.Quantize.MEDIANCUT).convert("RGB")


def with_background_removed(image: Image.Image) -> Image.Image:
    mask = background_mask(image)
    sprite = quantized(image).convert("RGBA")
    pixels = sprite.load()
    for x, y in mask:
        pixels[x, y] = (0, 0, 0, CLEAR)
    return cropped_square(sprite)


def cropped_square(sprite: Image.Image) -> Image.Image:
    box = sprite.getbbox()
    if box is None:
        return sprite
    left, top, right, bottom = box
    side = max(right - left, bottom - top)
    square = Image.new("RGBA", (side, side), (0, 0, 0, CLEAR))
    square.paste(sprite.crop(box), ((side - (right - left)) // 2, side - (bottom - top)))
    return square


def keeps_background(prompts: dict) -> set[str]:
    return {subject["name"] for subject in prompts["subjects"] if subject.get("keepBackground")}


def clean(path: Path, keep_background: bool) -> Image.Image:
    grid = to_pixel_grid(Image.open(path))
    if keep_background:
        return quantized(grid).convert("RGBA")
    return with_background_removed(grid)


def subject_name(path: Path) -> str:
    return path.stem.rsplit("-", 1)[0]


def contact_sheet(names: list[str]) -> str:
    rows = {}
    for name in names:
        rows.setdefault(name.rsplit("-", 1)[0], []).append(name)
    sections = "\n".join(sheet_row(subject, files) for subject, files in rows.items())
    return SHEET_TEMPLATE.replace("{sections}", sections)


def sheet_row(subject: str, files: list[str]) -> str:
    cards = "".join(
        f'<figure><img src="{name}.png" alt="{name}"><figcaption>{name}</figcaption></figure>'
        for name in files
    )
    return f"<h2>{subject}</h2><div class=row>{cards}</div>"


SHEET_TEMPLATE = """<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Skill Check art candidates</title>
<style>
body { background: #1b1424; color: #f4e3c1; font: 15px system-ui, sans-serif; margin: 24px; }
h2 { text-transform: capitalize; margin: 28px 0 10px; }
.row { display: flex; flex-wrap: wrap; gap: 14px; }
figure { margin: 0; background: repeating-conic-gradient(#5a5466 0 25%, #4d4859 0 50%) 0 0 / 32px 32px; padding: 8px; border-radius: 6px; }
img { width: 192px; height: 192px; object-fit: contain; image-rendering: pixelated; display: block; }
figcaption { text-align: center; font-size: 12px; margin-top: 4px; color: #f4e3c1; text-shadow: 0 1px 2px #000; }
</style></head><body>
<h1>Skill Check art candidates</h1>
<p>Generated on the desktop GPU with SDXL and a pixel-art add-on, cleaned to 16 colours. Name the ones you like by their label.</p>
{sections}
</body></html>
"""


def main():
    prompts = json.loads(Path("prompts.json").read_text())
    kept = keeps_background(prompts)
    out_dir = Path("clean")
    out_dir.mkdir(exist_ok=True)
    names = []
    for path in sorted(Path("raw").glob("*.png")):
        clean(path, subject_name(path) in kept).save(out_dir / path.name)
        names.append(path.stem)
    (out_dir / "index.html").write_text(contact_sheet(names))
    print(f"CLEANUP-DONE {len(names)} images", flush=True)


if __name__ == "__main__":
    main()
