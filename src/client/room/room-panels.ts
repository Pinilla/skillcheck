import {
  CLASS_IDS,
  CLASS_NAMES,
  abilitiesOf,
  type Action,
  type ClassId,
} from "../../game/abilities.ts";
import type { Effect } from "../../game/effects.ts";
import { MAX_NAME_LENGTH, type PlayerSummary, type RoomSummary } from "../../game/protocol.ts";
import { button, element } from "../dom.ts";
import { actionButton, effectToggles } from "../menu-parts.ts";

export type JoinFormOptions = {
  room: RoomSummary;
  name: string;
  notice: string | undefined;
  onName(name: string): void;
  onPick(classId: ClassId): void;
  onBack(): void;
};

export type LobbyOptions = {
  room: RoomSummary;
  me: PlayerSummary;
  link: string;
  notice: string | undefined;
  effects: Set<Effect>;
  onPlay(action: Action): void;
  onRevive(player: PlayerSummary): void;
  onStartFight(): void;
  onLeave(): void;
};

const COPIED_TEXT = "Copied!";

export function renderJoinForm(ui: HTMLElement, options: JoinFormOptions) {
  const nameInput = nameField(options);
  ui.replaceChildren(
    element("section", { className: "panel join-form" }, [
      element("h1", { text: `Join room ${options.room.code}` }),
      element("p", { text: "Type your name, then pick a class. Each class can be picked once." }),
      ...noticeLine(options.notice),
      element("label", { className: "field" }, [document.createTextNode("Name "), nameInput]),
      element("div", { className: "class-choices" }, classChoices(options, nameInput)),
      playerList(options.room, undefined),
      button("Back to title", options.onBack, "button secondary"),
    ]),
  );
  nameInput.focus();
}

export function renderLobby(ui: HTMLElement, options: LobbyOptions) {
  ui.replaceChildren(
    element("section", { className: "panel lobby" }, [
      element("h1", { text: `Room ${options.room.code}` }),
      shareLine(options.link),
      ...noticeLine(options.notice),
      playerList(options.room, options.me.id),
      fightStarter(options),
      element("h2", { text: "Your abilities" }),
      element("p", { text: "Everyone in the room watches while you play." }),
      ...myAbilities(options),
      element("h2", { text: "Revive a teammate" }),
      ...reviveButtons(options),
      effectToggles(options.effects),
      button("Leave room", options.onLeave, "button secondary"),
    ]),
  );
}

export function renderTurnBanner(ui: HTMLElement, text: string) {
  ui.replaceChildren(element("div", { className: "turn-banner", text }));
}

function fightStarter(options: LobbyOptions): HTMLElement {
  const start = button("Fight the dragon", options.onStartFight, "button start-fight");
  start.disabled = options.room.busy;
  return element("div", { className: "fight-starter" }, [
    start,
    element("p", {
      text: "Everyone in the room joins the fight. Until then, practice below while the others watch.",
    }),
  ]);
}

function nameField(options: JoinFormOptions): HTMLInputElement {
  const input = element("input");
  input.type = "text";
  input.name = "name";
  input.maxLength = MAX_NAME_LENGTH;
  input.value = options.name;
  input.autocomplete = "off";
  input.addEventListener("input", () => options.onName(input.value));
  return input;
}

function classChoices(options: JoinFormOptions, nameInput: HTMLInputElement): HTMLElement[] {
  return CLASS_IDS.map((classId) => {
    const holder = options.room.players.find((player) => player.classId === classId);
    const label =
      holder === undefined ? CLASS_NAMES[classId] : `${CLASS_NAMES[classId]} (${holder.name})`;
    const choice = button(
      label,
      () => pickClass(options, nameInput, classId),
      "button class-choice",
    );
    choice.disabled = holder !== undefined;
    return choice;
  });
}

function pickClass(options: JoinFormOptions, nameInput: HTMLInputElement, classId: ClassId) {
  if (nameInput.value.trim() === "") {
    nameInput.focus();
    nameInput.placeholder = "Type a name first";
    return;
  }
  options.onPick(classId);
}

function shareLine(link: string): HTMLElement {
  const copy = button("Copy link", () => copyLink(link, copy), "button small");
  return element("p", { className: "share" }, [
    document.createTextNode("Share this link: "),
    element("code", { className: "room-link", text: link }),
    copy,
  ]);
}

function copyLink(link: string, copy: HTMLButtonElement) {
  void navigator.clipboard?.writeText(link).then(() => {
    copy.textContent = COPIED_TEXT;
  });
}

function noticeLine(notice: string | undefined): HTMLElement[] {
  return notice === undefined ? [] : [element("p", { className: "notice", text: notice })];
}

function playerList(room: RoomSummary, myId: string | undefined): HTMLElement {
  const rows = room.players.map((player) =>
    element("li", { className: player.connected ? "player" : "player offline" }, [
      element("strong", { text: player.name }),
      document.createTextNode(` ${CLASS_NAMES[player.classId]}${playerTags(player, myId)}`),
    ]),
  );
  if (rows.length === 0) {
    rows.push(element("li", { className: "player", text: "Nobody has joined yet." }));
  }
  return element("ul", { className: "players" }, rows);
}

function playerTags(player: PlayerSummary, myId: string | undefined): string {
  const tags = [player.id === myId ? "you" : "", player.connected ? "" : "offline"];
  const shown = tags.filter((tag) => tag !== "");
  return shown.length === 0 ? "" : ` (${shown.join(", ")})`;
}

function myAbilities(options: LobbyOptions): HTMLButtonElement[] {
  return abilitiesOf(options.me.classId).map((ability) => {
    const picked = actionButton(ability, options.onPlay);
    picked.disabled = options.room.busy;
    return picked;
  });
}

function reviveButtons(options: LobbyOptions): HTMLElement[] {
  const teammates = options.room.players.filter(
    (player) => player.id !== options.me.id && player.connected,
  );
  if (teammates.length === 0) {
    return [element("p", { text: "Nobody else is here yet. Send them the link." })];
  }
  return teammates.map((teammate) => {
    const revive = button(
      `Revive ${teammate.name}`,
      () => options.onRevive(teammate),
      "button revive",
    );
    revive.disabled = options.room.busy;
    return revive;
  });
}
