import json
import sys
from pathlib import Path

from PIL import Image
from rembg import new_session, remove

FOREGROUND = 1
BACKGROUND = 0
BOX = 2


def prompt_for(subject: dict) -> list[dict]:
    inside = [{"type": "point", "data": at, "label": FOREGROUND} for at in subject["inside"]]
    outside = [
        {"type": "point", "data": at, "label": BACKGROUND} for at in subject.get("outside", [])
    ]
    box = [{"type": "rectangle", "data": subject["box"], "label": BOX}]
    return box + inside + outside


def main():
    source, out_dir = Path(sys.argv[1]), Path(sys.argv[2])
    out_dir.mkdir(exist_ok=True)
    wanted = set(sys.argv[3:])
    session = new_session("sam")
    for name, subject in json.loads(Path("cutouts.json").read_text()).items():
        if wanted and name not in wanted:
            continue
        image = Image.open(source / f"{name}.png").convert("RGB")
        mask = remove(image, session=session, only_mask=True, sam_prompt=prompt_for(subject))
        mask.save(out_dir / f"{name}.png")
        print(f"wrote {name}", flush=True)
    print("CUTOUT-DONE", flush=True)


if __name__ == "__main__":
    main()
