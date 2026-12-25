import { Assets, Sprite, Texture } from "pixi.js";
import bardUrl from "./sprites/bard.png";
import bombUrl from "./sprites/bomb.png";
import bunnyUrl from "./sprites/bunny.png";
import carnieUrl from "./sprites/carnie.png";
import caveUrl from "./sprites/cave.png";
import dragonUrl from "./sprites/dragon.png";
import enragedDragonUrl from "./sprites/enraged-dragon.png";
import gunslingerUrl from "./sprites/gunslinger.png";
import helmetMoleUrl from "./sprites/helmet-mole.png";
import impUrl from "./sprites/imp.png";
import moleUrl from "./sprites/mole.png";
import rubbleUrl from "./sprites/rubble.png";
import surgeonUrl from "./sprites/surgeon.png";
import trollUrl from "./sprites/troll.png";

const SPRITE_URLS = {
  bard: bardUrl,
  bomb: bombUrl,
  bunny: bunnyUrl,
  carnie: carnieUrl,
  cave: caveUrl,
  dragon: dragonUrl,
  "enraged-dragon": enragedDragonUrl,
  gunslinger: gunslingerUrl,
  "helmet-mole": helmetMoleUrl,
  imp: impUrl,
  mole: moleUrl,
  rubble: rubbleUrl,
  surgeon: surgeonUrl,
  troll: trollUrl,
};

export type SpriteName = keyof typeof SPRITE_URLS;

export async function loadSprites(): Promise<void> {
  await Assets.load(Object.values(SPRITE_URLS));
}

export function textureOf(name: SpriteName): Texture {
  return Texture.from(SPRITE_URLS[name]);
}

export function spriteOf(name: SpriteName, width: number, height: number): Sprite {
  const sprite = new Sprite(textureOf(name));
  sprite.setSize(width, height);
  return sprite;
}
