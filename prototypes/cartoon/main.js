import { createFight } from "./fight.js";
import { GAMES } from "./games/catalogue.js";

const WIDTH = 960;
const HEIGHT = 540;
const LONGEST_STEP_MS = 50;
const ROUND = ["anthem", "shoot", "smash", "strike", "bite", "stitch", "fire", "imps"];
const GROUPS = {
  troll: "Troll",
  carnie: "Carnie",
  surgeon: "Surgeon",
  gunslinger: "Gunslinger",
  bard: "Bard",
  dragon: "Dragon attacks",
};

const canvas = document.querySelector("canvas");
const ctx = canvas.getContext("2d");
const menu = document.querySelector("#games");
const fight = createFight();
let game;
let drawnAtMs;

function fitCanvas() {
  const density = Math.min(2, window.devicePixelRatio || 1);
  const width = Math.round(canvas.clientWidth * density);
  if (canvas.width !== width) {
    canvas.width = width;
    canvas.height = Math.round((width * HEIGHT) / WIDTH);
  }
  ctx.setTransform(canvas.width / WIDTH, 0, 0, canvas.width / WIDTH, 0, 0);
}

function drawFrame(nowMs) {
  const passedMs = Math.min(LONGEST_STEP_MS, nowMs - (drawnAtMs ?? nowMs));
  const scene = game ?? fight;
  drawnAtMs = nowMs;
  fitCanvas();
  scene.advance(passedMs);
  scene.draw(ctx);
  requestAnimationFrame(drawFrame);
}

function show(id) {
  game = GAMES.find((candidate) => candidate.id === id)?.open();
  document.body.dataset.scene = game === undefined ? "fight" : id;
  for (const button of document.querySelectorAll("[data-show]")) {
    button.setAttribute("aria-pressed", String(button.dataset.show === id));
  }
}

function arenaPoint(event) {
  const box = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - box.left) / box.width) * WIDTH,
    y: ((event.clientY - box.top) / box.height) * HEIGHT,
  };
}

function lateness(event) {
  return Math.min(LONGEST_STEP_MS, Math.max(0, event.timeStamp - (drawnAtMs ?? 0)));
}

function sendPointer(kind) {
  return (event) => game?.pointer(kind, arenaPoint(event), lateness(event));
}

function sendKey(event) {
  if (event.ctrlKey || event.metaKey || event.altKey) {
    return;
  }
  if (game?.key(event, lateness(event))) {
    event.preventDefault();
  }
}

function gameButton({ id, name }) {
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.show = id;
  button.textContent = name;
  return button;
}

function fillMenu() {
  for (const [group, title] of Object.entries(GROUPS)) {
    const row = document.createElement("div");
    const label = document.createElement("span");
    label.textContent = title;
    row.append(label, ...GAMES.filter((entry) => entry.group === group).map(gameButton));
    menu.append(row);
  }
}

fillMenu();
canvas.addEventListener("pointermove", sendPointer("move"));
canvas.addEventListener("pointerdown", sendPointer("press"));
window.addEventListener("pointerup", sendPointer("release"));
document.addEventListener("keydown", sendKey);
document.addEventListener("keyup", sendKey);
for (const button of document.querySelectorAll("[data-show]")) {
  button.addEventListener("click", () => {
    show(button.dataset.show);
    button.blur();
  });
}
for (const act of document.querySelectorAll("[data-act]")) {
  act.addEventListener("click", () => {
    fight.perform(act.dataset.act === "round" ? ROUND : [act.dataset.act]);
  });
}
show("fight");
requestAnimationFrame(drawFrame);
