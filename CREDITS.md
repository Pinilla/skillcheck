# Credits

## Art

Every sprite in `src/client/sprites/` was generated for Skill Check on the owner's desktop GPU, then cleaned up and scaled by the scripts in `art/`, except the bomb, the rubble and the mole's helmet, which `art/build-sprites.py` draws itself. The phase two dragon is the same image recolored by that script. `art/prompts.json` holds the prompts, and each source image's seed is in its name in `art/build-sprites.py`.

| Model | Author | License |
|---|---|---|
| [Stable Diffusion XL base 1.0](https://huggingface.co/stabilityai/stable-diffusion-xl-base-1.0) | Stability AI | CreativeML Open RAIL++-M |
| [SDXL VAE fp16 fix](https://huggingface.co/madebyollin/sdxl-vae-fp16-fix) | madebyollin | MIT |
| [Pixel Art XL](https://huggingface.co/nerijs/pixel-art-xl) | nerijs | CreativeML Open RAIL-M |

Both RAIL licenses let us use the generated images freely, as long as the use stays within the licenses' use restrictions.

## Sound

The browser synthesizes every sound and song from code in `src/client/sound/`. There are no recordings.

## Regenerating the art

On the desktop, in `~/skillcheck-art` with `generate.py`, `cleanup.py` and `prompts.json` copied from `art/`:

1. `.venv/bin/python generate.py [subject ...]` draws images into `raw/`, skipping any that exist. They are 1024 by 1024 unless the prompt sets a size.
2. `.venv/bin/python cleanup.py` cuts the backgrounds, reduces each image to 16 colours on a 128 pixel grid, and writes `clean/` with a contact sheet.

Then, on server1, copy `raw/` and `clean/` into `art/` and run `python3 art/build-sprites.py` to write the game sprites at twice board size.
