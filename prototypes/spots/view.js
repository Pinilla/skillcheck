const SPRITES = {/*SPRITES*/};
const COLORS = {
  troll: "#7aaa48",
  carnie: "#d84f7a",
  surgeon: "#2f9fd0",
  gunslinger: "#c98040",
  bard: "#a06fd0",
};
const CENTER = { x: 500, y: 290 };
const SQUASH = 0.66;
const ANGLES = { east: 0, south: 90, west: 180, north: 270 };
const SPOT_POINTS = {
  north: { x: 500, y: 118 },
  east: { x: 752, y: 300 },
  south: { x: 500, y: 478 },
  west: { x: 248, y: 300 },
  back: { x: 500, y: 598 },
};
const RUBBLE_POINTS = {
  north: { x: 390, y: 178 },
  east: { x: 664, y: 250 },
  south: { x: 390, y: 418 },
  west: { x: 336, y: 250 },
  back: { x: 700, y: 560 },
};
const ARROW_SPOTS = {
  ArrowUp: ["north", "south"],
  ArrowDown: ["south", "back"],
  ArrowLeft: ["west", "south"],
  ArrowRight: ["east", "south"],
};
const EVENT_MS = 750;
const STEP_MS = 330;
const SWEEP_MS = 1150;
const MAX_SWEEPS = 4;

const byId = (id) => document.getElementById(id);
const pieces = new Map();
const picked = new Set(["troll", "surgeon", "gunslinger"]);
let state;
let busy = false;
let choosing;
let aimAngle = 90;
let fightNumber = 0;
let stopNeedle;

const SCENARIOS = [
  {
    name: "Fire at your friends",
    text: "The dragon is about to burn three of you. Taunt with the troll, then walk it away.",
    build() {
      const fight = Rules.createFight(["troll", "surgeon", "gunslinger"], {
        surgeon: "back",
        gunslinger: "south",
      });
      fight.dragon.fire = true;
      fight.dragon.turnsTaken = 2;
      return fight;
    },
  },
  {
    name: "Hide behind the rubble",
    text: "Phase two. Fire is coming, rocks are falling, and one spot has cover.",
    build() {
      const fight = Rules.createFight(["carnie", "bard", "gunslinger"], {
        carnie: "west",
        bard: "south",
        gunslinger: "east",
      });
      Object.assign(fight.dragon, { health: 200, enraged: true, fire: true, facing: "west" });
      fight.dragon.turnsTaken = 5;
      fight.rubble = ["west"];
      fight.falling = ["south"];
      return fight;
    },
  },
  {
    name: "No tank",
    text: "Three soft classes. The dragon chases whoever hits hardest, so share the damage.",
    build() {
      return Rules.createFight(["surgeon", "gunslinger", "bard"], {
        surgeon: "back",
        bard: "west",
      });
    },
  },
];

function wedge(inner, outer, from, to) {
  const at = (radius, degrees) => {
    const radians = (degrees * Math.PI) / 180;
    return `${radius * Math.cos(radians)} ${radius * Math.sin(radians)}`;
  };
  return `M${at(inner, from)} L${at(outer, from)} A${outer} ${outer} 0 0 1 ${at(outer, to)} L${at(
    inner,
    to,
  )} A${inner} ${inner} 0 0 0 ${at(inner, from)}Z`;
}

function spotPath(spot) {
  if (spot === "back") {
    return wedge(384, 530, 38, 142);
  }
  return wedge(100, 368, ANGLES[spot] - 43, ANGLES[spot] + 43);
}

function drawSpots() {
  for (const spot of Object.keys(SPOT_POINTS)) {
    const path = svgPath(spotPath(spot), "spot");
    path.id = `spot-${spot}`;
    path.setAttribute("transform", `translate(${CENTER.x} ${CENTER.y}) scale(1 ${SQUASH})`);
    path.addEventListener("click", () => tryMove(spot));
    byId("spots").append(path);
  }
  byId("aim-front").setAttribute("d", wedge(100, 368, -43, 43));
  byId("aim-tail").setAttribute("d", wedge(100, 368, 137, 223));
  byId("aim-spill").setAttribute("d", spotPath("back"));
}

function svgPath(d, className) {
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", d);
  path.setAttribute("class", className);
  return path;
}

function fitStage() {
  const hall = byId("hall").getBoundingClientRect();
  const free = hall.height - 90;
  const scale = Math.min(hall.width / 1000, free / 660);
  byId("stage").style.transform =
    `translate(${-500 * scale}px, ${-330 * scale + 7}px) scale(${scale})`;
}

function pieceFor(id, sprite, width) {
  let piece = pieces.get(id);
  if (piece === undefined) {
    piece = document.createElement("div");
    piece.className = "piece";
    piece.innerHTML = `<div class="base"></div><img alt="" width="${width}" /><div class="meter"><i></i></div><div class="threats"></div>`;
    pieces.set(id, piece);
    byId("pieces").append(piece);
  }
  const image = piece.querySelector("img");
  if (image.dataset.sprite !== sprite) {
    image.dataset.sprite = sprite;
    image.src = SPRITES[sprite];
  }
  return piece;
}

function placePiece(piece, point) {
  piece.style.transform = `translate(${point.x}px, ${point.y}px)`;
  piece.style.zIndex = Math.round(point.y);
  piece.dataset.x = point.x;
  piece.dataset.y = point.y;
}

function standingPoint(spot, index, count) {
  const middle = SPOT_POINTS[spot];
  if (spot === "east" || spot === "west") {
    const column = count === 1 ? 0 : (index % 2) * 92 - 46;
    const row = count <= 2 ? 0 : Math.floor(index / 2) * 92 - 40;
    return { x: middle.x + column, y: middle.y + row };
  }
  return { x: middle.x + (index - (count - 1) / 2) * 100, y: middle.y };
}

function draw(fight) {
  const plan = Rules.forecast(fight);
  drawFloorMarks(fight, plan);
  drawPieces(fight, plan);
  drawHeadline(fight);
  drawParty(fight);
}

function drawFloorMarks(fight, plan) {
  const open = busy || choosing !== undefined ? [] : Rules.moveOptions(fight);
  for (const spot of Object.keys(SPOT_POINTS)) {
    const path = byId(`spot-${spot}`);
    path.classList.toggle("open", open.includes(spot));
    path.classList.toggle("falling", fight.falling.includes(spot));
    path.classList.toggle("hot", plan.spots.includes(spot));
  }
  const turn = ((ANGLES[fight.dragon.facing] - aimAngle + 540) % 360) - 180;
  aimAngle += turn;
  byId("aim").style.transform = `rotate(${aimAngle}deg)`;
  byId("stage").classList.toggle("fire", fight.dragon.fire);
  byId("aim-spill").classList.toggle(
    "on",
    fight.dragon.fire && fight.dragon.facing === "south" && !plan.spins,
  );
  byId("spin").setAttribute("d", plan.spins || plan.leap ? spotPath(plan.spots[0]) : "");
}

function drawPieces(fight, plan) {
  const wanted = new Set(["dragon"]);
  drawDragon(fight.dragon);
  for (const spot of Object.keys(SPOT_POINTS)) {
    const group = [...fight.fighters, ...fight.imps].filter((thing) => thing.spot === spot);
    group.forEach((thing, index) => {
      wanted.add(thing.id);
      drawStanding(fight, plan, thing, standingPoint(spot, index, group.length));
    });
    if (fight.rubble.includes(spot)) {
      wanted.add(`rubble-${spot}`);
      const pile = pieceFor(`rubble-${spot}`, "rubble", 76);
      pile.querySelector(".meter").hidden = true;
      placePiece(pile, RUBBLE_POINTS[spot]);
    }
  }
  for (const [id, piece] of pieces) {
    if (!wanted.has(id)) {
      piece.remove();
      pieces.delete(id);
    }
  }
}

function drawDragon(dragon) {
  const piece = pieceFor("dragon", dragon.enraged ? "enraged-dragon" : "dragon", 250);
  piece.id = "dragon";
  piece.querySelector(".meter").hidden = true;
  placePiece(piece, { x: 500, y: 372 });
  const flip = dragon.facing === "west" ? "scaleX(-1)" : "";
  piece.querySelector("img").style.transform = `translate(-50%, -100%) ${flip}`;
}

function drawStanding(fight, plan, thing, point) {
  const isImp = thing.classId === undefined;
  const piece = pieceFor(thing.id, isImp ? "imp" : thing.classId, isImp ? 62 : 86);
  piece.querySelector(".base").style.background = isImp ? "#5a1f28" : COLORS[thing.classId];
  piece.querySelector(".meter i").style.width = `${(100 * thing.health) / thing.maxHealth}%`;
  piece.classList.toggle("active", thing.id === fight.activeId);
  piece.classList.toggle("downed", thing.downed === true);
  piece.querySelector(".threats").innerHTML = (plan.hits[thing.id] ?? [])
    .map(({ kind, amount }) => `<b class="${kind}">${kind} ${amount || ""}</b>`)
    .join("");
  placePiece(piece, point);
}

function drawHeadline(fight) {
  const { health, maxHealth, enraged } = fight.dragon;
  byId("headline").innerHTML =
    `<div class="row"><b>Dragon ${health} / ${maxHealth}${enraged ? ", phase two" : ""}</b>` +
    `<span>Round ${fight.round}. ${nextThreat(fight)}</span></div>` +
    `<div class="meter"><i style="width:${(100 * health) / maxHealth}%"></i></div>`;
}

function nextThreat(fight) {
  const { fire, staggered, tauntedBy } = fight.dragon;
  const held = fight.fighters.find((fighter) => fighter.id === tauntedBy);
  const hold = held === undefined ? "" : ` Held by the ${held.name}.`;
  if (fire) {
    return `${staggered ? "Its fire will fizzle." : "FIRE next!"}${hold}`;
  }
  return `Bite next.${hold}`;
}

function drawParty(fight) {
  byId("party").innerHTML = fight.fighters
    .map(
      (fighter) =>
        `<div class="fighter ${fighter.id === fight.activeId ? "active" : ""} ${
          fighter.downed ? "downed" : ""
        }" style="border-color:${COLORS[fighter.classId]}"><div class="row"><b>${fighter.name}</b>` +
        `<span>${fighter.health} / ${fighter.maxHealth}</span></div><div class="meter"><i style="width:${
          (100 * fighter.health) / fighter.maxHealth
        }%"></i></div><small>${statuses(fight, fighter).join(", ")}</small></div>`,
    )
    .join("");
}

function statuses(fight, fighter) {
  return [
    fighter.downed && "Down",
    fight.dragon.tauntedBy === fighter.id && "Holding the dragon",
    fighter.shield > 0 && `Shield ${fighter.shield}`,
    fighter.block > 0 && `Guarded ${Math.round(fighter.block * 100)}%`,
    fighter.hitBack > 0 && `Hits back ${fighter.hitBack}`,
    fighter.mending && `Healing ${fighter.mending.amount}`,
    fighter.inspired && "Inspired",
    fighter.blind > 0 && "Blind",
    fighter.confused > 0 && "Confused",
  ].filter(Boolean);
}

function drawCommands() {
  const commands = byId("commands");
  commands.replaceChildren();
  const fighter = Rules.activeFighter(state);
  if (state.outcome !== undefined) {
    byId("whose").textContent = state.outcome === "won" ? "Victory!" : "The dragon wins";
    byId("hint").textContent = `It took ${state.round} rounds.`;
    commands.append(commandButton("Fight again", "", openMenu));
    return;
  }
  if (busy || fighter === undefined) {
    byId("whose").textContent = "Watch...";
    byId("hint").textContent = "";
    return;
  }
  byId("whose").textContent = `${fighter.name}'s turn`;
  if (choosing !== undefined) {
    drawTargets(commands);
    return;
  }
  byId("hint").textContent =
    fighter.steps > 0
      ? "Click a blue spot to move for free, and use one ability."
      : "You've moved. Use one ability.";
  Rules.abilityChoices(state).forEach((ability, index) => {
    const note = ability.problem ?? ability.text;
    const button = commandButton(`${index + 1}. ${ability.name}`, note, () => choose(ability));
    button.disabled = ability.problem !== undefined;
    commands.append(button);
  });
  const end = commandButton("End turn", "", endTurn);
  end.className = "primary";
  commands.append(end);
}

function drawTargets(commands) {
  byId("hint").textContent = `${choosing.name} on whom?`;
  for (const id of choosing.targets) {
    commands.append(commandButton(targetName(id), "", () => attempt(choosing, id)));
  }
  commands.append(commandButton("Cancel", "", cancelChoice));
}

function targetName(id) {
  const fighter = state.fighters.find((candidate) => candidate.id === id);
  if (fighter !== undefined) {
    return `${fighter.name} (${fighter.health} / ${fighter.maxHealth})`;
  }
  const imp = state.imps.find((candidate) => candidate.id === id);
  return imp === undefined ? "The dragon" : `Imp (${imp.health} health)`;
}

function commandButton(label, note, onClick) {
  const button = document.createElement("button");
  button.className = "ability";
  const name = document.createElement("b");
  name.textContent = label;
  button.append(name);
  if (note !== "") {
    const small = document.createElement("small");
    small.textContent = note;
    button.append(small);
  }
  button.addEventListener("click", onClick);
  return button;
}

function refresh() {
  draw(state);
  drawCommands();
}

function canAct() {
  return state !== undefined && !busy && state.outcome === undefined && !isMenuOpen();
}

function tryMove(spot) {
  if (canAct() && choosing === undefined && Rules.moveOptions(state).includes(spot)) {
    void play(Rules.move(state, spot));
  }
}

function endTurn() {
  if (canAct()) {
    void play(Rules.endTurn(state));
  }
}

function choose(ability) {
  if (ability.targets.length > 1) {
    choosing = ability;
    refresh();
    return;
  }
  void attempt(ability, ability.targets[0]);
}

function cancelChoice() {
  choosing = undefined;
  refresh();
}

async function attempt(ability, targetId) {
  const fight = fightNumber;
  choosing = undefined;
  busy = true;
  refresh();
  const check = byId("auto").checked ? luckyCheck() : await skillCheck(ability.name);
  if (fight === fightNumber) {
    await play(Rules.useAbility(state, ability.id, targetId, check));
  }
}

function luckyCheck() {
  return { score: 0.5 + Math.random() / 2, crit: Math.random() < 0.12 };
}

function skillCheck(name) {
  const fighter = Rules.activeFighter(state);
  const width = fighter.inspired ? 0.4 : 0.24;
  const start = 0.25 + Math.random() * (0.7 - width);
  const middle = start + width / 2;
  const sweep = SWEEP_MS * (fighter.inspired ? 1.3 : 1);
  setBar(byId("sweet"), start, width);
  setBar(byId("crit"), middle - 0.025, 0.05);
  for (const zone of [byId("sweet"), byId("crit")]) {
    zone.style.opacity = 1;
  }
  const trouble = [fighter.blind > 0 && "blind", fighter.confused > 0 && "confused"].filter(
    Boolean,
  );
  byId("check-title").textContent = trouble.length > 0 ? `${name} (${trouble.join(", ")})` : name;
  byId("check").classList.add("open");
  const startedAt = performance.now();
  return new Promise((resolve) => {
    let position = 0;
    let frame;
    stopNeedle = () => {
      cancelAnimationFrame(frame);
      stopNeedle = undefined;
      byId("check").classList.remove("open");
      resolve(judge(position, middle, width));
    };
    const tick = () => {
      const elapsed = performance.now() - startedAt;
      const sweeps = elapsed / sweep;
      const along = sweeps % 2 < 1 ? sweeps % 1 : 1 - (sweeps % 1);
      position = fighter.confused > 0 ? confusedPosition(along) : along;
      byId("needle").style.left = `${position * 99}%`;
      if (fighter.blind > 0 && elapsed > 600) {
        byId("sweet").style.opacity = 0;
        byId("crit").style.opacity = 0;
      }
      if (sweeps >= MAX_SWEEPS) {
        position = -1;
        stopNeedle();
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    tick();
  });
}

function confusedPosition(along) {
  return 1 - Math.min(1, Math.max(0, along + 0.1 * Math.sin(along * 14)));
}

function setBar(bar, start, width) {
  bar.style.left = `${start * 100}%`;
  bar.style.width = `${width * 100}%`;
}

function judge(position, middle, width) {
  const distance = Math.abs(position - middle);
  if (distance <= 0.025) {
    return { score: 1, crit: true };
  }
  if (distance <= width / 2) {
    return { score: 1 - distance / width, crit: false };
  }
  return { score: distance <= width ? 0.2 : 0, crit: false };
}

async function play({ state: after, events }) {
  const fight = fightNumber;
  busy = true;
  drawCommands();
  for (const event of events) {
    if (event.text === "") {
      continue;
    }
    draw(event.state);
    tell(event);
    await new Promise((resolve) => {
      setTimeout(resolve, event.fx === "step" ? STEP_MS : EVENT_MS);
    });
    if (fight !== fightNumber) {
      return;
    }
  }
  state = after;
  busy = false;
  refresh();
}

function tell(event) {
  byId("telling").textContent = event.text;
  const line = document.createElement("li");
  line.textContent = event.text;
  byId("log").prepend(line);
  event.pops.forEach(showPop);
  showEffect(event);
}

function showPop({ id, text, tone }) {
  const piece = pieces.get(id);
  if (piece === undefined) {
    return;
  }
  const pop = document.createElement("div");
  pop.className = `pop ${tone}`;
  pop.textContent = text;
  pop.style.left = `${piece.dataset.x}px`;
  pop.style.top = `${piece.dataset.y - (id === "dragon" ? 210 : 110)}px`;
  byId("pieces").append(pop);
  setTimeout(() => pop.remove(), 1100);
}

const EFFECT_COLORS = { fire: "#ff7a1a", bite: "#ff4a40", tail: "#f29e4c", rocks: "#c9b38f" };

function showEffect(event) {
  for (const spot of event.spots ?? []) {
    const flash = svgPath(spotPath(spot), "flash");
    flash.setAttribute("fill", EFFECT_COLORS[event.fx]);
    byId("flashes").append(flash);
    setTimeout(() => flash.remove(), 700);
  }
  if (["bite", "fire"].includes(event.fx)) {
    lunge(event.spots[0]);
  }
  if (["rocks", "roar", "tail"].includes(event.fx)) {
    restartAnimation(byId("stage"), "shake");
  }
  if (event.from !== undefined) {
    restartAnimation(pieces.get(event.from), "hop");
  }
}

function lunge(spot) {
  const target = SPOT_POINTS[spot];
  const dragon = pieces.get("dragon");
  const x = 500 + (target.x - 500) * 0.18;
  const y = 372 + (target.y - CENTER.y) * 0.18;
  dragon.style.transform = `translate(${x}px, ${y}px)`;
  setTimeout(() => {
    dragon.style.transform = "translate(500px, 372px)";
  }, 220);
}

function restartAnimation(target, className) {
  target.classList.remove(className);
  void target.offsetWidth;
  target.classList.add(className);
}

function begin(fight) {
  fightNumber += 1;
  stopNeedle?.();
  state = fight;
  busy = false;
  choosing = undefined;
  byId("log").replaceChildren();
  byId("telling").textContent = "";
  byId("menu").classList.remove("open");
  refresh();
}

function openMenu() {
  byId("menu").classList.add("open");
}

function isMenuOpen() {
  return byId("menu").classList.contains("open");
}

function drawPicks() {
  byId("picks").replaceChildren(
    ...Object.entries(Rules.CLASSES).map(([classId, { name }]) => {
      const button = document.createElement("button");
      button.innerHTML = `<img alt="" src="${SPRITES[classId]}" />${name}`;
      button.classList.toggle("on", picked.has(classId));
      button.setAttribute("aria-pressed", picked.has(classId));
      button.addEventListener("click", () => togglePick(classId));
      return button;
    }),
  );
  byId("start").disabled = picked.size < 2 || picked.size > 4;
}

function togglePick(classId) {
  if (!picked.delete(classId)) {
    picked.add(classId);
  }
  drawPicks();
}

function drawScenarios() {
  for (const { name, text, build } of SCENARIOS) {
    const button = commandButton(name, text, () => begin(build()));
    byId("scenarios").append(button);
  }
}

function onKeyDown(event) {
  if (stopNeedle !== undefined && event.code === "Space") {
    event.preventDefault();
    stopNeedle();
    return;
  }
  if (!canAct()) {
    return;
  }
  const spot = ARROW_SPOTS[event.key]?.find((name) => Rules.moveOptions(state).includes(name));
  if (spot !== undefined) {
    event.preventDefault();
    tryMove(spot);
  } else if (event.key === "Escape" && choosing !== undefined) {
    cancelChoice();
  } else if (event.key.toLowerCase() === "e") {
    endTurn();
  } else if (/^[1-9]$/.test(event.key)) {
    byId("commands").querySelectorAll("button")[Number(event.key) - 1]?.click();
  }
}

byId("open-menu").addEventListener("click", openMenu);
byId("start").addEventListener("click", () => {
  const order = Object.keys(Rules.CLASSES).filter((classId) => picked.has(classId));
  begin(Rules.createFight(order));
});
byId("check").addEventListener("pointerdown", () => stopNeedle?.());
document.addEventListener("keydown", onKeyDown);
window.addEventListener("resize", fitStage);
drawSpots();
drawPicks();
drawScenarios();
fitStage();
