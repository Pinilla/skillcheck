# Credits

## Art

Every sprite in `src/client/sprites/` was generated for Skill Check on the owner's desktop GPU, then cut out and scaled by the scripts in `art/`, except the bomb and the mole's helmet, which `art/build-sprites.py` draws itself. `art/prompts.json` holds the prompts, `art/drawings/` holds the chosen images, and each image's seed is in its name.

| Model | Author | License |
|---|---|---|
| [Stable Diffusion XL base 1.0](https://huggingface.co/stabilityai/stable-diffusion-xl-base-1.0) | Stability AI | CreativeML Open RAIL++-M |
| [SDXL VAE fp16 fix](https://huggingface.co/madebyollin/sdxl-vae-fp16-fix) | madebyollin | MIT |

The RAIL license lets us use the generated images freely, as long as the use stays within its use restrictions.

[rembg](https://github.com/danielgatis/rembg) (MIT) with Meta's [Segment Anything](https://github.com/facebookresearch/segment-anything) model (Apache 2.0) cut the drawings out of their backgrounds.

## Sound

The browser synthesizes every sound and song from code in `src/client/sound/`. There are no recordings.

## Regenerating the art

On the desktop, in `~/skillcheck-art` with `generate.py`, `cutout.py`, `prompts.json` and `cutouts.json` copied from `art/`:

1. `.venv/bin/python generate.py [subject ...]` draws images into `raw/`, skipping any that exist. They are 1024 by 1024 unless the prompt sets a size.
2. `cut/.venv/bin/python cutout.py <drawings folder> <masks folder> [name ...]` finds each subject's outline and writes it as a mask. `cutouts.json` says where the subject is in each image.

Then, on server1, save the chosen drawings as WebP in `art/drawings/` and their masks in `art/masks/`, and run `python3 art/build-sprites.py` to write the game sprites. `art/outlines.json` holds hand-traced outlines for the drawings the model couldn't cut out.
