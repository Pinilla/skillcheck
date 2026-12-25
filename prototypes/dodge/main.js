import { playSound } from "../../src/client/sound/effects.ts";
import { mountSoundToggle } from "../../src/client/sound/sound-toggle.ts";
import bardUrl from "../../src/client/sprites/bard.png";
import carnieUrl from "../../src/client/sprites/carnie.png";
import dragonUrl from "../../src/client/sprites/dragon.png";
import enragedDragonUrl from "../../src/client/sprites/enraged-dragon.png";
import floorUrl from "../../src/client/sprites/floor.png";
import gunslingerUrl from "../../src/client/sprites/gunslinger.png";
import rubbleUrl from "../../src/client/sprites/rubble.png";
import surgeonUrl from "../../src/client/sprites/surgeon.png";
import trollUrl from "../../src/client/sprites/troll.png";
import { createBot } from "./bots.js";
import {
  ABILITIES,
  BITE,
  CLASSES,
  FIRE,
  HALL,
  REVIVE,
  ROCK,
  TAIL,
  beginWave,
  chooseForBot,
  createFight,
  distanceTo,
  endWave,
  isWaveOver,
  stepWave,
  tailAngle,
  useAbility,
} from "./rules.js";

const URLS = {
  bard: bardUrl,
  carnie: carnieUrl,
  dragon: dragonUrl,
  "enraged-dragon": enragedDragonUrl,
  floor: floorUrl,
  gunslinger: gunslingerUrl,
  rubble: rubbleUrl,
  surgeon: surgeonUrl,
  troll: trollUrl,
};
const COLORS = {
  troll: "#7aaa48",
  carnie: "#d84f7a",
  surgeon: "#2f9fd0",
  gunslinger: "#c98040",
  bard: "#a06fd0",
};
const PARTIES = {
  troll: ["troll", "surgeon", "gunslinger", "bard"],
  carnie: ["carnie", "surgeon", "gunslinger", "bard"],
  surgeon: ["troll", "surgeon", "gunslinger", "bard"],
  gunslinger: ["troll", "surgeon", "gunslinger", "bard"],
  bard: ["troll", "surgeon", "gunslinger", "bard"],
};
const EVENT_SOUNDS = {
  "bite-windup": "crack",
  "bite-active": "bite",
  "fire-windup": "breath",
  "fire-active": "flame",
  "tail-windup": "step",
  "tail-active": "whip",
  choke: "choke",
  crack: "crack",
  rock: "debris",
  hurt: "hurt",
  down: "down",
  revive: "revive",
};
const KEY_DIRECTIONS = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};
const STEP = 1 / 60;
const COUNTDOWN_SECONDS = 1.6;
const ABILITY_SECONDS = 0.65;
const HUD_TOP = 34;
const HUD_BOTTOM = 76;

const byId = (id) => document.getElementById(id);
const canvas = byId("hall");
const pen = canvas.getContext("2d");
const images = await loadImages();
const keys = new Set();
let pointer;
let fight;
let myId;
let bots = {};
let phase = "menu";
let phaseTime = 0;
let pops = [];
let sparks = [];
let shake = 0;
let banner = "";
let enragedShown = false;
let fightNumber = 0;
let view = { scale: 1, left: 0, top: 0 };

async function loadImages() {
  const entries = Object.entries(URLS).map(async ([name, url]) => {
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
  fight = createFight(PARTIES[classId]);
  bots = Object.fromEntries(fight.fighters.map((fighter) => [fighter.id, createBot()]));
  pops = [];
  sparks = [];
  enragedShown = false;
  byId("menu").hidden = true;
  offerChoices();
}

function me() {
  return fight.fighters.find((fighter) => fighter.id === myId);
}

function offerChoices() {
  enter("choose");
  banner = "";
  if (me().downed) {
    void resolveTurn(undefined);
    return;
  }
  const choices = byId("choices");
  const title = document.createElement("h2");
  title.textContent = `Round ${fight.round}. Your turn, ${me().name}.`;
  if (me().untouched) {
    title.textContent += " Not a scratch! This ability is 50% stronger.";
  }
  const list = document.createElement("div");
  CLASSES[myId].abilities.forEach((id, index) => {
    list.append(choiceButton(index + 1, id));
  });
  choices.replaceChildren(title, list);
  choices.hidden = false;
}

function choiceButton(number, abilityId) {
  const { name, text } = ABILITIES[abilityId];
  const button = document.createElement("button");
  const label = document.createElement("b");
  label.textContent = `${number}. ${name}`;
  const note = document.createElement("small");
  note.textContent = text;
  button.append(label, note);
  button.addEventListener("click", () => void resolveTurn(abilityId));
  return button;
}

async function resolveTurn(abilityId) {
  if (phase !== "choose") {
    return;
  }
  const running = fightNumber;
  enter("resolve");
  byId("choices").hidden = true;
  for (const fighter of [me(), ...fight.fighters.filter(({ id }) => id !== myId)]) {
    if (fighter.downed || fight.outcome !== undefined) {
      continue;
    }
    act(fighter, fighter.id === myId ? abilityId : chooseForBot(fight, fighter));
    await pause(ABILITY_SECONDS);
    if (running !== fightNumber) {
      return;
    }
  }
  if (fight.outcome !== undefined) {
    finish();
    return;
  }
  beginWave(fight);
  banner = chaseText();
  enter("ready");
}

function chaseText() {
  const target = fight.fighters.find(({ id }) => id === fight.dragon.targetId);
  return target.id === myId ? "It's coming for YOU!" : `It's chasing the ${target.name}!`;
}

function act(fighter, abilityId) {
  const result = useAbility(fight, fighter.id, abilityId);
  banner = result.crit ? `${result.text}, 50% stronger!` : result.text;
  result.pops.forEach(showPop);
  playSound(result.crit ? "crit" : soundOf(abilityId));
  announceRage();
}

function soundOf(abilityId) {
  if (ABILITIES[abilityId].damage !== undefined) {
    return ["smash", "striker"].includes(abilityId) ? "hit" : "gunshot";
  }
  if (["taunt", "step-right-up"].includes(abilityId)) {
    return "jeer";
  }
  if (["guard", "bumper-car"].includes(abilityId)) {
    return "shield";
  }
  if (["stitch", "transplant", "extract"].includes(abilityId)) {
    return "heal";
  }
  return abilityId === "dirge" ? "weaken" : "cheer";
}

function announceRage() {
  if (fight.dragon.enraged && !enragedShown) {
    enragedShown = true;
    showPop({ id: "dragon", text: "ENRAGED!", tone: "bad" });
    playSound("roar");
    shake = 0.7;
  }
}

function finish() {
  enter("over");
  const won = fight.outcome === "won";
  playSound(won ? "victory" : "defeat");
  byId("menu-title").textContent = won ? "Victory!" : "The dragon wins";
  byId("menu-text").textContent = `It took ${fight.round} rounds. Pick a class to go again.`;
  const running = fightNumber;
  setTimeout(() => {
    if (running === fightNumber) {
      byId("menu").hidden = false;
    }
  }, 1500);
}

function enter(next) {
  phase = next;
  phaseTime = 0;
}

function pause(seconds) {
  return new Promise((resolve) => {
    setTimeout(resolve, seconds * 1000);
  });
}

function showPop({ id, text, tone }) {
  pops.push({ id, text, tone, age: 0, lift: pops.filter((pop) => pop.id === id).length * 24 });
}

function tick() {
  phaseTime += STEP;
  shake = Math.max(0, shake - STEP);
  age(pops, 1.1);
  age(sparks, 0.45);
  pops = pops.filter((pop) => pop.age < 1.1);
  sparks = sparks.filter((spark) => spark.age < 0.45);
  if (phase === "ready") {
    walkOnly();
    if (phaseTime >= COUNTDOWN_SECONDS) {
      banner = "";
      enter("wave");
    }
  } else if (phase === "wave") {
    runWave();
  }
}

function age(things) {
  for (const thing of things) {
    thing.age += STEP;
    thing.x += (thing.speedX ?? 0) * STEP;
    thing.y += (thing.speedY ?? 0) * STEP;
  }
}

function walkOnly() {
  const queue = fight.dragon.queue;
  const enraged = fight.dragon.enraged;
  Object.assign(fight.dragon, { queue: [], enraged: false });
  stepWave(fight, directions(), STEP);
  Object.assign(fight.dragon, { queue, enraged });
  fight.clock = 0;
}

function runWave() {
  const events = stepWave(fight, directions(), STEP);
  for (const event of events) {
    event.pops.forEach(showPop);
    const sound = EVENT_SOUNDS[event.kind];
    if (sound !== undefined) {
      playSound(sound);
    }
    if (event.id === myId || event.kind === "rock") {
      shake = Math.max(shake, event.id === myId ? 0.35 : 0.15);
    }
  }
  announceRage();
  if (fight.dragon.attack?.kind === "fire" && fight.dragon.attack.stage === "active") {
    spitFire();
  }
  if (!isWaveOver(fight)) {
    return;
  }
  if (fight.outcome !== undefined) {
    finish();
    return;
  }
  endWave(fight);
  for (const fighter of fight.fighters.filter(({ untouched }) => untouched)) {
    showPop({ id: fighter.id, text: "Untouched!", tone: "good" });
  }
  enter("rest");
  const running = fightNumber;
  setTimeout(() => {
    if (running === fightNumber) {
      offerChoices();
    }
  }, 900);
}

function directions() {
  return Object.fromEntries(
    fight.fighters.map((fighter) => [
      fighter.id,
      fighter.id === myId ? myDirection() : bots[fighter.id].steer(fight, fighter),
    ]),
  );
}

function myDirection() {
  const direction = { x: 0, y: 0 };
  for (const key of keys) {
    direction.x += KEY_DIRECTIONS[key][0];
    direction.y += KEY_DIRECTIONS[key][1];
  }
  if (direction.x === 0 && direction.y === 0 && pointer !== undefined) {
    const goal = {
      x: (pointer.x - view.left) / view.scale,
      y: (pointer.y - view.top) / view.scale,
    };
    const distance = distanceTo(me(), goal);
    return distance < 6 ? direction : { x: goal.x - me().x, y: goal.y - me().y };
  }
  return direction;
}

function spitFire() {
  const dragon = fight.dragon;
  for (let made = 0; made < 7; made++) {
    const angle = dragon.aim + (Math.random() - 0.5) * 2 * FIRE.half;
    const start = 55 + Math.random() * 120;
    const speed = 480 + Math.random() * 260;
    sparks.push({
      x: dragon.x + Math.cos(angle) * start,
      y: dragon.y + Math.sin(angle) * start,
      speedX: Math.cos(angle) * speed,
      speedY: Math.sin(angle) * speed,
      size: 8 + Math.random() * 14,
      age: 0,
    });
  }
}

function draw() {
  const ratio = window.devicePixelRatio || 1;
  const { innerWidth: width, innerHeight: height } = window;
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
  }
  const scale = Math.min(width / HALL.width, (height - HUD_TOP - HUD_BOTTOM) / HALL.height);
  view = {
    scale,
    left: (width - HALL.width * scale) / 2,
    top: HUD_TOP + (height - HUD_TOP - HUD_BOTTOM - HALL.height * scale) / 2,
  };
  pen.setTransform(ratio, 0, 0, ratio, 0, 0);
  pen.fillStyle = "#120d19";
  pen.fillRect(0, 0, width, height);
  if (fight === undefined) {
    return;
  }
  drawHall();
  pen.setTransform(ratio, 0, 0, ratio, 0, 0);
  drawHud(width, height);
}

function drawHall() {
  pen.save();
  const jolt = shake * 16;
  pen.translate(view.left + (Math.random() - 0.5) * jolt, view.top + (Math.random() - 0.5) * jolt);
  pen.scale(view.scale, view.scale);
  pen.beginPath();
  pen.rect(0, 0, HALL.width, HALL.height);
  pen.clip();
  drawFloor();
  drawWarnings();
  drawRocks();
  drawStanding();
  drawSparks();
  drawSmoke();
  drawPops();
  drawBanner();
  pen.restore();
}

function drawFloor() {
  for (let x = 0; x < HALL.width; x += 500) {
    for (let y = 0; y < HALL.height; y += 500) {
      pen.drawImage(images.floor, x, y, 500, 500);
    }
  }
}

function drawWarnings() {
  const attack = fight.dragon.attack;
  if (attack === undefined || phase !== "wave") {
    return;
  }
  if (attack.kind === "tail") {
    drawTail(attack);
    return;
  }
  const spec = attack.kind === "bite" ? BITE : FIRE;
  if (attack.stage === "windup") {
    drawCone(spec, spec.reach, "rgba(229, 83, 75, 0.28)");
    drawCone(spec, spec.reach * Math.min(1, attack.time / spec.windup), "rgba(229, 83, 75, 0.4)");
  } else if (attack.stage === "active") {
    const color = attack.kind === "bite" ? "rgba(255, 90, 80, 0.85)" : "rgba(255, 122, 26, 0.45)";
    drawCone(spec, spec.reach, color);
  }
}

function drawCone({ half }, reach, color) {
  const { x, y, aim } = fight.dragon;
  pen.beginPath();
  pen.moveTo(x, y);
  pen.arc(x, y, reach, aim - half, aim + half);
  pen.closePath();
  pen.fillStyle = color;
  pen.fill();
}

function drawTail(attack) {
  const { x, y } = fight.dragon;
  if (attack.stage === "windup") {
    fillCircle(x, y, TAIL.reach, "rgba(242, 158, 76, 0.25)");
    fillCircle(x, y, TAIL.reach * (attack.time / TAIL.windup), "rgba(242, 158, 76, 0.35)");
  } else if (attack.stage === "active") {
    fillCircle(x, y, TAIL.reach, "rgba(242, 158, 76, 0.25)");
    const angle = tailAngle(attack);
    pen.beginPath();
    pen.moveTo(x, y);
    pen.arc(x, y, TAIL.reach, angle - 0.9, angle + 0.3);
    pen.closePath();
    pen.fillStyle = "rgba(255, 190, 110, 0.85)";
    pen.fill();
  }
}

function drawRocks() {
  for (const rock of fight.rocks) {
    const near = rock.time / ROCK.fall;
    fillCircle(rock.x, rock.y, ROCK.radius, "rgba(0, 0, 0, 0.35)");
    fillCircle(rock.x, rock.y, ROCK.radius * near, "rgba(0, 0, 0, 0.5)");
    pen.lineWidth = 3;
    pen.strokeStyle = "#d9bd8c";
    pen.stroke();
  }
}

function drawStanding() {
  const things = [
    ...fight.rubble.map((rubble) => ({ y: rubble.y + 20, paint: () => drawRubble(rubble) })),
    ...fight.fighters.map((fighter) => ({ y: fighter.y, paint: () => drawFighter(fighter) })),
    { y: fight.dragon.y + 40, paint: drawDragon },
  ];
  for (const { paint } of things.toSorted((one, other) => one.y - other.y)) {
    paint();
  }
  for (const rock of fight.rocks) {
    const height = 520 * (1 - rock.time / ROCK.fall);
    pen.drawImage(images.rubble, rock.x - 32, rock.y - 40 - height, 64, 64);
  }
}

function drawRubble({ x, y }) {
  pen.drawImage(images.rubble, x - 38, y - 48, 76, 76);
}

function drawDragon() {
  const { x, y, aim, enraged, attack } = fight.dragon;
  const image = images[enraged ? "enraged-dragon" : "dragon"];
  const lunge = attack?.kind === "bite" && attack.stage === "active" ? 34 : 0;
  const swell = attack?.stage === "windup" ? 1 + 0.08 * attack.time : 1;
  fillEllipse(x, y + 44, 80, 26, "rgba(0, 0, 0, 0.4)");
  pen.save();
  pen.translate(x + Math.cos(aim) * lunge, y + 62 + Math.sin(aim) * lunge);
  pen.scale(Math.cos(aim) < -0.1 ? -swell : swell, swell);
  if (attack?.kind === "tail" && attack.stage === "active") {
    pen.scale(Math.cos(attack.time * 25), 1);
  }
  pen.drawImage(image, -105, -210, 210, 210);
  pen.restore();
}

function drawFighter(fighter) {
  const { x, y, classId, downed } = fighter;
  const mine = fighter.id === myId;
  const flashing = fight.clock < fighter.safeUntil && Math.floor(fight.clock * 14) % 2 === 0;
  fillEllipse(x, y, 25, 10, COLORS[classId]);
  if (mine) {
    pen.lineWidth = 4;
    pen.strokeStyle = "#f2c14e";
    pen.stroke();
  }
  pen.save();
  pen.translate(x, y + 5);
  if (downed) {
    pen.rotate(Math.PI / 2);
    pen.translate(-22, 22);
    pen.globalAlpha = 0.6;
  } else if (flashing) {
    pen.globalAlpha = 0.35;
  }
  pen.drawImage(images[classId], -33, -66, 66, 66);
  pen.restore();
  if (fighter.shield > 0 || fighter.block > 0) {
    pen.beginPath();
    pen.ellipse(x, y - 25, 34, 42, 0, 0, Math.PI * 2);
    pen.lineWidth = 3;
    pen.strokeStyle = "rgba(127, 200, 248, 0.85)";
    pen.stroke();
  }
  drawTags(fighter, mine);
}

function drawTags(fighter, mine) {
  const { x, y } = fighter;
  if (fighter.downed) {
    pen.beginPath();
    pen.arc(x, y - 6, 34, -Math.PI / 2, -Math.PI / 2 + (fighter.revival / REVIVE.seconds) * 6.283);
    pen.lineWidth = 6;
    pen.strokeStyle = "#7ddc8a";
    pen.stroke();
    label("HELP", x, y - 48, 15, "#ff7a70");
    return;
  }
  if (fighter.id === fight.dragon.targetId && ["ready", "wave"].includes(phase)) {
    label("!", x, y - 74, 34, "#ff5a50");
  } else if (mine) {
    label("YOU", x, y - 72, 15, "#f2c14e");
  }
}

function drawSparks() {
  for (const { x, y, size, age: time } of sparks) {
    const color = time < 0.15 ? "255, 226, 120" : "255, 122, 26";
    fillCircle(x, y, size * (1 + time * 2), `rgba(${color}, ${0.8 - time * 1.6})`);
  }
}

function drawSmoke() {
  if (!me().blind || !["ready", "wave"].includes(phase)) {
    return;
  }
  const { x, y } = me();
  const smoke = pen.createRadialGradient(x, y - 20, 120, x, y - 20, 300);
  smoke.addColorStop(0, "rgba(8, 5, 12, 0)");
  smoke.addColorStop(1, "rgba(8, 5, 12, 0.93)");
  pen.fillStyle = smoke;
  pen.fillRect(0, 0, HALL.width, HALL.height);
}

function drawPops() {
  for (const { id, text, tone, age: time, lift } of pops) {
    const anchor = fight.fighters.find((fighter) => fighter.id === id) ?? fight.dragon;
    const top = anchor === fight.dragon ? 130 : 84;
    pen.globalAlpha = Math.min(1, 2.2 - time * 2);
    label(
      text,
      anchor.x,
      anchor.y - top - time * 38 - lift,
      23,
      tone === "good" ? "#7ddc8a" : "#ff7a70",
    );
    pen.globalAlpha = 1;
  }
}

function drawBanner() {
  if (banner !== "") {
    label(banner, HALL.width / 2, 48, 32, "#f4e3c1");
  }
}

function label(text, x, y, size, color) {
  pen.font = `bold ${size}px monospace`;
  pen.textAlign = "center";
  pen.lineWidth = size / 4;
  pen.lineJoin = "round";
  pen.strokeStyle = "#120d19";
  pen.strokeText(text, x, y);
  pen.fillStyle = color;
  pen.fillText(text, x, y);
}

function fillCircle(x, y, radius, color) {
  fillEllipse(x, y, radius, radius, color);
}

function fillEllipse(x, y, radiusX, radiusY, color) {
  pen.beginPath();
  pen.ellipse(x, y, Math.max(0, radiusX), Math.max(0, radiusY), 0, 0, Math.PI * 2);
  pen.fillStyle = color;
  pen.fill();
}

function drawHud(width, height) {
  const { health, maxHealth, enraged } = fight.dragon;
  drawMeter(10, 8, width - 20, 18, health / maxHealth, "#e5534b");
  hudText(`Dragon ${health} / ${maxHealth}${enraged ? ", enraged" : ""}`, 18, 22, "#ffffff");
  const slot = (width - 20) / fight.fighters.length;
  fight.fighters.forEach((fighter, index) => {
    drawCard(fighter, 10 + index * slot, height - HUD_BOTTOM + 8, slot - 8);
  });
}

function drawCard(fighter, x, y, width) {
  pen.fillStyle = "#2a2038";
  pen.fillRect(x, y, width, 60);
  pen.fillStyle = COLORS[fighter.classId];
  pen.fillRect(x, y, 5, 60);
  hudText(`${fighter.name}${fighter.id === myId ? " (you)" : ""}`, x + 14, y + 18, "#f4e3c1");
  drawMeter(x + 14, y + 25, width - 26, 9, fighter.health / fighter.maxHealth, "#5fb96b");
  hudText(`${fighter.health}  ${statuses(fighter)}`, x + 14, y + 51, "#f2c14e");
}

function statuses(fighter) {
  return [
    fighter.downed && "DOWN",
    fighter.taunting && "Taunting",
    fighter.shield > 0 && `Shield ${fighter.shield}`,
    fighter.block > 0 && "Guarded",
    fighter.blind && "Blind",
    fighter.untouched && "Untouched",
  ]
    .filter(Boolean)
    .join(", ");
}

function drawMeter(x, y, width, height, fraction, color) {
  pen.fillStyle = "#120d19";
  pen.fillRect(x, y, width, height);
  pen.fillStyle = color;
  pen.fillRect(x, y, width * fraction, height);
}

function hudText(text, x, y, color) {
  pen.font = "13px monospace";
  pen.textAlign = "left";
  pen.fillStyle = color;
  pen.fillText(text, x, y);
}

function drawClassButtons() {
  for (const [classId, { name }] of Object.entries(CLASSES)) {
    const button = document.createElement("button");
    const portrait = document.createElement("img");
    portrait.src = URLS[classId];
    portrait.alt = "";
    button.append(portrait, name);
    button.addEventListener("click", () => begin(classId));
    byId("classes").append(button);
  }
}

function listen() {
  window.addEventListener("keydown", (event) => {
    if (event.code in KEY_DIRECTIONS) {
      keys.add(event.code);
      event.preventDefault();
    } else if (phase === "choose" && /^[1-3]$/.test(event.key)) {
      byId("choices").querySelectorAll("button")[Number(event.key) - 1]?.click();
    }
  });
  window.addEventListener("keyup", (event) => keys.delete(event.code));
  window.addEventListener("blur", () => keys.clear());
  canvas.addEventListener("pointerdown", (event) => {
    pointer = { x: event.clientX, y: event.clientY };
  });
  window.addEventListener("pointermove", (event) => {
    if (pointer !== undefined) {
      pointer = { x: event.clientX, y: event.clientY };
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
  look: () => ({ phase, fight, myId }),
  autopilot() {
    const bot = createBot();
    const steer = setInterval(() => {
      if (phase === "wave" || phase === "ready") {
        const { x, y } = bot.steer(fight, me());
        const goal = { x: me().x + x * 200, y: me().y + y * 200 };
        pointer = { x: view.left + goal.x * view.scale, y: view.top + goal.y * view.scale };
      }
    }, 30);
    return () => clearInterval(steer);
  },
};
drawClassButtons();
mountSoundToggle(document.body);
listen();
run();
