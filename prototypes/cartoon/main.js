import { createCalledShotScene } from "./called-shot.js";
import { createFight } from "./fight.js";

const WIDTH = 960;
const HEIGHT = 540;
const LONGEST_STEP_MS = 50;
const ROUND = ["anthem", "shoot", "smash", "strike", "bite", "stitch", "fire", "imps"];

const canvas = document.querySelector("canvas");
const ctx = canvas.getContext("2d");
const scenes = { fight: createFight(), "called-shot": createCalledShotScene() };
let shown = "fight";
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
  drawnAtMs = nowMs;
  fitCanvas();
  scenes[shown].advance(passedMs);
  scenes[shown].draw(ctx);
  requestAnimationFrame(drawFrame);
}

function show(name) {
  shown = name;
  document.body.dataset.scene = name;
  for (const tab of document.querySelectorAll("[data-show]")) {
    tab.setAttribute("aria-pressed", String(tab.dataset.show === name));
  }
  if (name === "called-shot") {
    scenes[name].restart();
  }
}

function arenaPoint(event) {
  const box = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - box.left) / box.width) * WIDTH,
    y: ((event.clientY - box.top) / box.height) * HEIGHT,
  };
}

canvas.addEventListener("pointermove", (event) => scenes["called-shot"].aimAt(arenaPoint(event)));
canvas.addEventListener("pointerdown", (event) => {
  if (shown === "called-shot") {
    scenes[shown].aimAt(arenaPoint(event));
    scenes[shown].fire();
  }
});
for (const tab of document.querySelectorAll("[data-show]")) {
  tab.addEventListener("click", () => show(tab.dataset.show));
}
for (const act of document.querySelectorAll("[data-act]")) {
  act.addEventListener("click", () => {
    scenes.fight.perform(act.dataset.act === "round" ? ROUND : [act.dataset.act]);
  });
}
show("fight");
requestAnimationFrame(drawFrame);
