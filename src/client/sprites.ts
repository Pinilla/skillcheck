import { Assets, Sprite, Texture } from "pixi.js";
import bardUrl from "./sprites/bard.png";
import dragonUrl from "./sprites/dragon.png";
import floorUrl from "./sprites/floor.png";
import gunslingerUrl from "./sprites/gunslinger.png";
import impUrl from "./sprites/imp.png";
import rubbleUrl from "./sprites/rubble.png";
import surgeonUrl from "./sprites/surgeon.png";
import trollUrl from "./sprites/troll.png";

const SPRITE_URLS = {
  bard: bardUrl,
  dragon: dragonUrl,
  floor: floorUrl,
  gunslinger: gunslingerUrl,
  imp: impUrl,
  rubble: rubbleUrl,
  surgeon: surgeonUrl,
  troll: trollUrl,
};

export type SpriteName = keyof typeof SPRITE_URLS;

export async function loadSprites(): Promise<void> {
  await Assets.load(Object.values(SPRITE_URLS));
}

export function spriteOf(name: SpriteName, width: number, height: number): Sprite {
  const sprite = new Sprite(Texture.from(SPRITE_URLS[name]));
  sprite.setSize(width, height);
  return sprite;
}
