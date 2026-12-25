import json
import sys
from pathlib import Path

import torch
from diffusers import AutoencoderKL, StableDiffusionXLPipeline

BASE_MODEL = "stabilityai/stable-diffusion-xl-base-1.0"
FP16_VAE = "madebyollin/sdxl-vae-fp16-fix"
PIXEL_LORA = "nerijs/pixel-art-xl"
PIXEL_LORA_FILE = "pixel-art-xl.safetensors"
FIRST_SEED = 1000
STEPS = 30
GUIDANCE = 7.0
SIZE = 1024


def load_pipeline() -> StableDiffusionXLPipeline:
    vae = AutoencoderKL.from_pretrained(FP16_VAE, torch_dtype=torch.float16)
    pipeline = StableDiffusionXLPipeline.from_pretrained(
        BASE_MODEL, vae=vae, torch_dtype=torch.float16, variant="fp16", use_safetensors=True
    )
    pipeline.load_lora_weights(PIXEL_LORA, weight_name=PIXEL_LORA_FILE)
    return pipeline.to("cuda")


def image_path(out_dir: Path, name: str, seed: int) -> Path:
    return out_dir / f"{name}-{seed}.png"


def render(pipeline, prompt: str, negative: str, seed: int, size: tuple[int, int]):
    generator = torch.Generator("cuda").manual_seed(seed)
    return pipeline(
        prompt=prompt,
        negative_prompt=negative,
        num_inference_steps=STEPS,
        guidance_scale=GUIDANCE,
        width=size[0],
        height=size[1],
        generator=generator,
    ).images[0]


def render_subject(pipeline, prompts: dict, subject: dict, out_dir: Path):
    prompt = f"{subject.get('style', prompts['style'])}, {subject['prompt']}"
    size = (subject.get("width", SIZE), subject.get("height", SIZE))
    negative = subject.get("negative", prompts["negative"])
    for seed in range(FIRST_SEED, FIRST_SEED + subject["count"]):
        path = image_path(out_dir, subject["name"], seed)
        if path.exists():
            continue
        render(pipeline, prompt, negative, seed, size).save(path)
        print(f"wrote {path.name}", flush=True)


def chosen_subjects(prompts: dict, names: list[str]) -> list[dict]:
    if not names:
        return prompts["subjects"]
    return [subject for subject in prompts["subjects"] if subject["name"] in names]


def main():
    prompts = json.loads(Path("prompts.json").read_text())
    out_dir = Path("raw")
    out_dir.mkdir(exist_ok=True)
    pipeline = load_pipeline()
    for subject in chosen_subjects(prompts, sys.argv[1:]):
        render_subject(pipeline, prompts, subject, out_dir)
    print("GENERATE-DONE", flush=True)


if __name__ == "__main__":
    main()
