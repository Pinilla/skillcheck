import { mkdir, readFile, writeFile } from "node:fs/promises";

const HERE = new URL(".", import.meta.url);
const SPRITE_DIR = new URL("../../src/client/sprites/", HERE);
const OUT_DIR = new URL("../../dist/prototypes/", HERE);
const NAMES = [
  "dragon",
  "enraged-dragon",
  "troll",
  "carnie",
  "surgeon",
  "gunslinger",
  "bard",
  "imp",
  "rubble",
];

const rules = await readFile(new URL("rules.js", HERE), "utf8");
const view = await readFile(new URL("view.js", HERE), "utf8");
const page = await readFile(new URL("page.html", HERE), "utf8");
const sprites = await Promise.all(NAMES.map(async (name) => `"${name}": "${await inline(name)}",`));
const floor = await inline("floor");

const html = page
  .replace("sprite:floor", () => floor)
  .replace("/*RULES*/", () => rules)
  .replace("/*VIEW*/", () => view.replace("/*SPRITES*/", () => sprites.join("\n")));
await mkdir(OUT_DIR, { recursive: true });
await writeFile(new URL("skillcheck-spots.html", OUT_DIR), html);
console.log(`Wrote dist/prototypes/skillcheck-spots.html,${Math.round(html.length / 1024)} KB`);

async function inline(name) {
  const bytes = await readFile(new URL(`${name}.png`, SPRITE_DIR));
  return `data:image/png;base64,${bytes.toString("base64")}`;
}
