import { playSound } from "../../src/client/sound/effects.ts";
import { mountSoundToggle } from "../../src/client/sound/sound-toggle.ts";
import { ATTACKS, currentBurst, startAttack, stepAttack, tailPosition } from "./games.js";
import { IMAGE_URLS } from "./images.js";
import { createPainter } from "./painter.js";
import {
  ABILITIES,
  CLASSES,
  abilitiesOf,
  attackOptions,
  canAttack,
  chooseForBot,
  counterattack,
  createFight,
  endDragonTurn,
  hurt,
  pickDefenders,
  planTurn,
  useAbility,
} from "./rules.js";
import { paintAttack, paintDragon, placeOfDefender } from "./scenes.js";

const STAGE = { width: 1000, height: 620 };
const STEP = 1 / 60;
const HUD_TOP = 34;
const HUD_BOTTOM = 76;
const ABILITY_SECONDS = 0.65;
const WARNING_SECONDS = { playing: 2.6, watching: 1.5 };
const REST_SECONDS = 1.1;
const POP_SECONDS = 1.1;
const TEAMMATE_SKILL = 0.72;
const LEFT_KEYS = ["KeyA", "ArrowLeft"];
const RIGHT_KEYS = ["KeyD", "ArrowRight"];
const BUTTON_KEYS = ["Space", "Enter", "KeyW", "ArrowUp"];
const COLORS = {
  troll: "#7aaa48",
  carnie: "#d84f7a",
  surgeon: "#2f9fd0",
  gunslinger: "#c98040",
  bard: "#a06fd0",
};
const SKINS = {
  calm: { image: "dragon", color: "#4f9a45" },
  enraged: { image: "enraged-dragon", color: "#c23f4a" },
};
const HURT_SOUNDS = { bite: "bite", tail: "hurt", rocks: "debris", fire: "hurt" };
const GOOD_SOUNDS = { bite: "clang", tail: undefined, rocks: "bonk", fire: undefined };

const byId = (id) => document.getElementById(id);
const canvas = byId("stage");
const pen = canvas.getContext("2d");
const painter = createPainter(pen, await loadImages());
const keys = new Set();
let pointer;
let justPressed = false;
let autopilotSkill;
let fight;
let myId;
let phase = "menu";
let game;
let clean = true;
let cue;
let pops = [];
let shake = 0;
let banner = "";
let enragedShown = false;
let fightNumber = 0;
let view = { scale: 1, left: 0, top: 0 };

async function loadImages() {
  const entries = Object.entries(IMAGE_URLS).map(async ([name, url]) => {
    const image = new Image();
    image.src = url;
    await image.decode();
    return [name, image];
  });
  return Object.fromEntries(await Promise.all(entries));
}

function begin(classId) {
  fightNumber += 1;
  myId = classId;
  const tank = classId === "carnie" ? "carnie" : "troll";
  fight = createFight([tank, "surgeon", "gunslinger", "bard"]);
  game = undefined;
  pops = [];
  enragedShown = false;
  byId("menu").hidden = true;
  void playFight(fightNumber);
}

async function playFight(running) {
  const stillRunning = () => running === fightNumber && fight.outcome === undefined;
  while (stillRunning()) {
    await playPartyTurn(stillRunning);
    for (const wanted of stillRunning() ? planTurn(fight) : []) {
      if (stillRunning()) {
        await playAttack(canAttack(fight, wanted) ? wanted : "bite", stillRunning);
      }
    }
    if (stillRunning()) {
      endDragonTurn(fight);
    }
  }
  if (running === fightNumber) {
    await showResult(running);
  }
}

async function playPartyTurn(stillRunning) {
  const mine = me().downed ? undefined : await askForAbility();
  phase = "resolve";
  for (const fighter of [me(), ...fight.fighters.filter(({ id }) => id !== myId)]) {
    if (fighter.downed || !stillRunning()) {
      continue;
    }
    act(fighter, fighter.id === myId ? mine : chooseForBot(fight, fighter));
    await pause(ABILITY_SECONDS);
  }
}

function me() {
  return fight.fighters.find(({ id }) => id === myId);
}

function askForAbility() {
  phase = "choose";
  banner = "";
  return new Promise((resolve) => {
    const title = document.createElement("h2");
    title.textContent = `Round ${fight.round}. Your turn, ${me().name}.`;
    const list = document.createElement("div");
    abilitiesOf(fight, me()).forEach((abilityId, index) => {
      const button = choiceButton(index + 1, abilityId);
      button.addEventListener("click", () => {
        byId("choices").hidden = true;
        resolve(abilityId);
      });
      list.append(button);
    });
    byId("choices").replaceChildren(title, list);
    byId("choices").hidden = false;
  });
}

function choiceButton(number, abilityId) {
  const { name, text } = ABILITIES[abilityId];
  const button = document.createElement("button");
  const label = document.createElement("b");
  label.textContent = `${number}. ${name}`;
  const note = document.createElement("small");
  note.textContent = text;
  button.append(label, note);
  return button;
}

function act(fighter, abilityId) {
  const result = useAbility(fight, fighter.id, abilityId);
  banner = result.text;
  result.pops.forEach(showPop);
  playSound(soundOf(abilityId));
  announceRage();
}

function soundOf(abilityId) {
  if (ABILITIES[abilityId].damage !== undefined) {
    return ["smash", "striker"].includes(abilityId) ? "hit" : "gunshot";
  }
  if (["taunt", "step-right-up"].includes(abilityId)) {
    return "jeer";
  }
  if (["guard", "bumper-car", "chord"].includes(abilityId)) {
    return "shield";
  }
  if (["stitch", "transplant", "extract"].includes(abilityId)) {
    return "heal";
  }
  return { dirge: "weaken", revive: "revive" }[abilityId] ?? "cheer";
}

async function playAttack(kind, stillRunning) {
  const defenders = pickDefenders(fight, kind);
  const playing = defenders.includes(myId);
  game = startAttack(kind, defenders, attackOptions(fight));
  clean = true;
  cue = undefined;
  phase = "warn";
  banner = "";
  playSound("crack");
  await pause(playing ? WARNING_SECONDS.playing : WARNING_SECONDS.watching);
  if (!stillRunning()) {
    return;
  }
  justPressed = false;
  phase = "defend";
  await until(() => game.done || !stillRunning());
  phase = "rest";
  if (clean && stillRunning()) {
    banner = "Perfect defense! Counterattack!";
    showPop(counterattack(fight));
    playSound("crit");
    announceRage();
  }
  await pause(REST_SECONDS);
  if (stillRunning()) {
    banner = "";
    game = undefined;
  }
}

function until(isTrue) {
  return new Promise((resolve) => {
    const check = () => (isTrue() ? resolve() : requestAnimationFrame(check));
    check();
  });
}

function pause(seconds) {
  return new Promise((resolve) => {
    setTimeout(resolve, seconds * 1000);
  });
}

function announceRage() {
  if (fight.dragon.enraged && !enragedShown) {
    enragedShown = true;
    showPop({ id: "dragon", text: "ENRAGED!", tone: "bad" });
    playSound("roar");
    shake = 0.7;
  }
}

async function showResult(running) {
  const won = fight.outcome === "won";
  phase = "over";
  playSound(won ? "victory" : "defeat");
  byId("menu-title").textContent = won ? "Victory!" : "The dragon wins";
  byId("menu-text").textContent = `It took ${fight.round} rounds. Pick a class to go again.`;
  await pause(1.4);
  if (running === fightNumber) {
    byId("menu").hidden = false;
  }
}

function showPop({ id, text, tone }) {
  pops.push({ id, text, tone, age: 0, lift: pops.filter((pop) => pop.id === id).length * 24 });
}

function tick() {
  shake = Math.max(0, shake - STEP);
  for (const pop of pops) {
    pop.age += STEP;
  }
  pops = pops.filter(({ age }) => age < POP_SECONDS);
  if (phase === "defend" && !game.done && fight.outcome === undefined) {
    stepAttack(game, collectInputs(), STEP).forEach(handleEvent);
    playCue();
  }
  justPressed = false;
}

function collectInputs() {
  const able = game.players.filter((id) => !fight.fighters.find((one) => one.id === id).downed);
  return Object.fromEntries(able.map((id) => [id, id === myId ? myInput() : botInput(id)]));
}

function botInput(id) {
  return game.bot(id, id === myId ? autopilotSkill : TEAMMATE_SKILL);
}

function myInput() {
  if (autopilotSkill !== undefined) {
    return botInput(myId);
  }
  const isDown = (code) => keys.has(code);
  return {
    axis: Number(RIGHT_KEYS.some(isDown)) - Number(LEFT_KEYS.some(isDown)) || pointerAxis(),
    held: BUTTON_KEYS.some(isDown) || pointer !== undefined,
    pressed: justPressed,
  };
}

function pointerAxis() {
  if (pointer === undefined || game.kind !== "rocks") {
    return 0;
  }
  const away = (pointer.x - view.left) / view.scale - game.ends[myId];
  return Math.abs(away) < 10 ? 0 : Math.sign(away);
}

function handleEvent({ id, damage, text, good, miss, jump, rock }) {
  if (damage !== undefined) {
    clean = false;
    hurt(fight, id, damage).forEach(showPop);
    shake = Math.max(shake, id === myId ? 0.35 : 0.12);
    if (rock !== false) {
      playSound(HURT_SOUNDS[game.kind]);
    }
    announceRage();
  } else if (jump) {
    playSound("step");
  } else if (good) {
    showPop({ id, text, tone: "good" });
    if (GOOD_SOUNDS[game.kind] !== undefined) {
      playSound(GOOD_SOUNDS[game.kind]);
    }
  } else if (miss) {
    showPop({ id, text, tone: "bad" });
    playSound("whiff");
  }
}

function playCue() {
  const next = {
    fire: () => currentBurst(game),
    tail: () => (tailPosition(game)?.waiting === false ? tailPosition(game).sweep : undefined),
  }[game.kind]?.();
  if (next !== undefined && next !== cue) {
    playSound(game.kind === "fire" ? "flame" : "whip");
  }
  cue = next;
}

function draw() {
  const ratio = window.devicePixelRatio || 1;
  const { innerWidth: width, innerHeight: height } = window;
  fitCanvas(width, height, ratio);
  pen.setTransform(ratio, 0, 0, ratio, 0, 0);
  pen.fillStyle = "#120d19";
  pen.fillRect(0, 0, width, height);
  if (fight === undefined) {
    return;
  }
  drawStage();
  drawHud(width, height);
}

function fitCanvas(width, height, ratio) {
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
  }
  const room = height - HUD_TOP - HUD_BOTTOM;
  const scale = Math.min(width / STAGE.width, room / STAGE.height);
  view = {
    scale,
    left: (width - STAGE.width * scale) / 2,
    top: HUD_TOP + (room - STAGE.height * scale) / 2,
  };
}

function drawStage() {
  const jolt = shake * 16;
  pen.save();
  pen.translate(view.left + (Math.random() - 0.5) * jolt, view.top + (Math.random() - 0.5) * jolt);
  pen.scale(view.scale, view.scale);
  pen.beginPath();
  pen.rect(0, 0, STAGE.width, STAGE.height);
  pen.clip();
  drawRoom();
  const skin = fight.dragon.enraged ? SKINS.enraged : SKINS.calm;
  if (game === undefined) {
    paintDragon(painter, skin);
  } else {
    paintAttack(painter, game, { skin, paintDefender: drawFighter });
  }
  onlookers().forEach(({ id }) => drawFighter(id));
  drawPops();
  if (phase === "warn") {
    drawWarning();
  } else if (banner !== "") {
    painter.label(banner, STAGE.width / 2, 40, 30, "#f4e3c1");
  }
  pen.restore();
}

function drawRoom() {
  pen.fillStyle = "#40345a";
  pen.fillRect(0, 0, STAGE.width, 250);
  pen.fillStyle = "#5b4b73";
  pen.fillRect(0, 250, STAGE.width, STAGE.height - 250);
  pen.fillStyle = "#33294a";
  pen.fillRect(0, 246, STAGE.width, 8);
}

function onlookers() {
  return fight.fighters.filter(({ id }) => game === undefined || !game.players.includes(id));
}

function placeOf(id) {
  if (game?.players.includes(id)) {
    return placeOfDefender(game, id);
  }
  const index = onlookers().findIndex((fighter) => fighter.id === id);
  if (game === undefined) {
    return { x: 500 + (index - (fight.fighters.length - 1) / 2) * 140, y: 425, size: 90 };
  }
  return { x: 90 + index * 80, y: 608, size: 58 };
}

function drawFighter(id) {
  const fighter = fight.fighters.find((one) => one.id === id);
  const { x, y, size, ground = y } = placeOf(id);
  painter.ellipse(x, ground, size * 0.38, size * 0.13, COLORS[id]);
  if (id === myId) {
    painter.ring(x, ground, size * 0.38, size * 0.13, 4, "#f2c14e");
  }
  pen.save();
  pen.translate(x, y + 4);
  if (fighter.downed) {
    pen.rotate(Math.PI / 2);
    pen.translate(-size / 3, size / 3);
    pen.globalAlpha = 0.55;
  }
  painter.standing(id, 0, 0, size);
  pen.restore();
  if (fighter.shield > 0 || fighter.block > 0) {
    painter.ring(x, y - size / 2, size * 0.5, size * 0.6, 3, "rgba(127, 200, 248, 0.7)");
  }
  if (id === myId && !fighter.downed) {
    painter.label("YOU", x, y - size - 8, 15, "#f2c14e");
  }
}

function drawPops() {
  for (const { id, text, tone, age, lift } of pops) {
    const { x, y } = id === "dragon" ? { x: 500, y: 130 } : popPlace(id);
    pen.globalAlpha = Math.min(1, 2.2 - age * 2);
    painter.label(text, x, y - age * 38 - lift, 24, tone === "good" ? "#7ddc8a" : "#ff7a70");
    pen.globalAlpha = 1;
  }
}

function popPlace(id) {
  const { x, y, size } = placeOf(id);
  return { x, y: y - size - 26 };
}

function drawWarning() {
  const { name, title, help } = ATTACKS[game.kind];
  const playing = game.players.includes(myId);
  const names = game.players.map((id) => (id === myId ? "YOU" : CLASSES[id].name)).join(" + ");
  pen.fillStyle = "rgba(18, 13, 25, 0.82)";
  pen.fillRect(0, 200, STAGE.width, 190);
  painter.label(`${name}: ${names}`, 500, 250, 32, playing ? "#f2c14e" : "#a99bbd");
  painter.label(playing ? title : "You're watching this one.", 500, 300, 26, "#f4e3c1");
  if (playing) {
    painter.label(help, 500, 345, 17, "#f4e3c1");
    painter.label(controlsText(), 500, 374, 16, "#7fc8f8");
  }
}

function controlsText() {
  return game.kind === "rocks"
    ? "A and D, the left and right arrows, or hold the mouse"
    : "The space bar or the mouse button";
}

function drawHud(width, height) {
  const { health, maxHealth, enraged } = fight.dragon;
  painter.meter(10, 8, width - 20, 18, health / maxHealth, "#e5534b");
  painter.note(`Dragon ${health} / ${maxHealth}${enraged ? ", enraged" : ""}`, 18, 22, "#ffffff");
  const slot = (width - 20) / fight.fighters.length;
  fight.fighters.forEach((fighter, index) => {
    drawCard(fighter, 10 + index * slot, height - HUD_BOTTOM + 8, slot - 8);
  });
}

function drawCard(fighter, x, y, width) {
  pen.fillStyle = "#2a2038";
  pen.fillRect(x, y, width, 60);
  pen.fillStyle = COLORS[fighter.id];
  pen.fillRect(x, y, 5, 60);
  const name = `${fighter.name}${fighter.id === myId ? " (you)" : ""}`;
  painter.note(name, x + 14, y + 18, "#f4e3c1");
  painter.meter(x + 14, y + 25, width - 26, 9, fighter.health / fighter.maxHealth, "#5fb96b");
  painter.note(`${fighter.health}  ${statuses(fighter)}`, x + 14, y + 51, "#f2c14e");
}

function statuses(fighter) {
  return [
    fighter.downed && "DOWN",
    fighter.taunting && "Taunting",
    fighter.shield > 0 && `Shield ${fighter.shield}`,
    fighter.block > 0 && "Guarded",
    fighter.easier && "Inspired",
  ]
    .filter(Boolean)
    .join(", ");
}

function drawClassButtons() {
  for (const [classId, { name }] of Object.entries(CLASSES)) {
    const button = document.createElement("button");
    const portrait = document.createElement("img");
    portrait.src = IMAGE_URLS[classId];
    portrait.alt = "";
    button.append(portrait, name);
    button.addEventListener("click", () => begin(classId));
    byId("classes").append(button);
  }
}

function listen() {
  window.addEventListener("keydown", (event) => {
    if (phase === "choose" && /^[1-4]$/.test(event.key)) {
      byId("choices").querySelectorAll("button")[Number(event.key) - 1]?.click();
    } else if (["warn", "defend"].includes(phase) && !event.repeat) {
      keys.add(event.code);
      justPressed ||= BUTTON_KEYS.includes(event.code);
      event.preventDefault();
    }
  });
  window.addEventListener("keyup", (event) => keys.delete(event.code));
  window.addEventListener("blur", () => keys.clear());
  canvas.addEventListener("pointerdown", (event) => {
    pointer = { x: event.clientX };
    justPressed = true;
  });
  window.addEventListener("pointermove", (event) => {
    if (pointer !== undefined) {
      pointer = { x: event.clientX };
    }
  });
  for (const release of ["pointerup", "pointercancel"]) {
    window.addEventListener(release, () => {
      pointer = undefined;
    });
  }
}

function run() {
  let last = performance.now();
  let owed = 0;
  const frame = (now) => {
    owed = Math.min(0.1, owed + (now - last) / 1000);
    last = now;
    while (owed >= STEP) {
      owed -= STEP;
      if (fight !== undefined) {
        tick();
      }
    }
    draw();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

window.prototype_ = {
  look: () => ({ phase, fight, game, myId }),
  autopilot(skill) {
    autopilotSkill = skill;
  },
};
drawClassButtons();
mountSoundToggle(document.body);
listen();
run();
