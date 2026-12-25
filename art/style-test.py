from pathlib import Path

import torch
from diffusers import AutoencoderKL, StableDiffusionXLPipeline

BASE_MODEL = "stabilityai/stable-diffusion-xl-base-1.0"
FP16_VAE = "madebyollin/sdxl-vae-fp16-fix"
OUT_DIR = Path("styles")
SEEDS = (1000, 1001)
BACKDROP = "full body, single character, centered, plain flat white background"
NEGATIVE = (
    "photo, realistic, 3d render, detailed texture, gritty, dark, scary, gradient background, "
    "scenery, text, watermark, signature, multiple characters, cropped, frame, border, pixel art"
)

STYLES = {
    "saturday": (
        "flat 2d vector cartoon, thick clean black outlines, bold flat colors, simple chunky "
        "shapes, goofy expression, saturday morning cartoon character design"
    ),
    "chibi": (
        "cute chibi game character, huge head and tiny body, thick outline, bright cel shading, "
        "big round eyes, playful mobile game art"
    ),
    "rubberhose": (
        "1930s rubber hose cartoon character, noodle arms and legs, white gloves, pie eyes, "
        "bold ink outline, flat muted colors, funny exaggerated pose"
    ),
    "doodle": (
        "childlike hand drawn doodle character, wobbly thick marker outline, flat crayon colors, "
        "very simple shapes, silly face, dot eyes"
    ),
}
SUBJECTS = {
    "dragon": "a big fat green dragon with tiny wings, a yellow belly and a grumpy face",
    "troll": "a big green troll with tusks holding a wooden club",
    "gunslinger": "a cowboy gunslinger with an oversized hat and a long orange coat",
    "surgeon": "a surgeon in blue scrubs and a surgical mask holding a giant needle and thread",
}


def load_pipeline() -> StableDiffusionXLPipeline:
    vae = AutoencoderKL.from_pretrained(FP16_VAE, torch_dtype=torch.float16)
    return StableDiffusionXLPipeline.from_pretrained(
        BASE_MODEL, vae=vae, torch_dtype=torch.float16, variant="fp16", use_safetensors=True
    ).to("cuda")


def main():
    OUT_DIR.mkdir(exist_ok=True)
    pipeline = load_pipeline()
    for style, look in STYLES.items():
        for subject, description in SUBJECTS.items():
            for seed in SEEDS:
                image = pipeline(
                    prompt=f"{look}, {description}, {BACKDROP}",
                    negative_prompt=NEGATIVE,
                    num_inference_steps=30,
                    guidance_scale=7.0,
                    generator=torch.Generator("cuda").manual_seed(seed),
                ).images[0]
                image.save(OUT_DIR / f"{style}-{subject}-{seed}.png")
                print(f"wrote {style}-{subject}-{seed}", flush=True)
    print("STYLES-DONE", flush=True)


if __name__ == "__main__":
    main()
