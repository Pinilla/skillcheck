import { afterEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import type { ClassId } from "../../src/game/abilities.ts";
import type { ClientMessage, ServerMessage } from "../../src/game/protocol.ts";
import { createRooms, type PeerSession, type Rooms } from "../../src/server/rooms.ts";

type FakeClient = {
  session: PeerSession;
  inbox: ServerMessage[];
  say(message: ClientMessage): void;
  last<Type extends ServerMessage["type"]>(type: Type): Extract<ServerMessage, { type: Type }>;
  all<Type extends ServerMessage["type"]>(type: Type): Extract<ServerMessage, { type: Type }>[];
};

let rooms: Rooms;

afterEach(() => rooms.close());

function startRooms() {
  rooms = createRooms({ idleRoomLifetimeMs: 60_000 });
}

function connectClient(): FakeClient {
  const inbox: ServerMessage[] = [];
  const session = rooms.connect({ send: (text) => inbox.push(JSON.parse(text)) });
  function all<Type extends ServerMessage["type"]>(type: Type) {
    return inbox.filter(
      (message): message is Extract<ServerMessage, { type: Type }> => message.type === type,
    );
  }
  return {
    session,
    inbox,
    say: (message) => session.receive(JSON.stringify(message)),
    all,
    last(type) {
      const found = all(type).at(-1);
      assert.ok(found, `expected a ${type} message`);
      return found;
    },
  };
}

function createdRoom(): { host: FakeClient; code: string } {
  const host = connectClient();
  host.say({ type: "create-room" });
  return { host, code: host.last("room").room.code };
}

function joinAs(client: FakeClient, name: string, classId: ClassId) {
  client.say({ type: "join", name, classId });
}

function guestIn(code: string, name: string, classId: ClassId): FakeClient {
  const guest = connectClient();
  guest.say({ type: "hello", room: code });
  joinAs(guest, name, classId);
  return guest;
}

function roomWithTwo(guestClass: ClassId = "bard") {
  startRooms();
  const { host, code } = createdRoom();
  joinAs(host, "Ann", "gunslinger");
  const guest = guestIn(code, "Ben", guestClass);
  return { host, guest, code };
}

describe("rooms", () => {
  test("creating a room hands back a four-letter code", () => {
    startRooms();
    const { code } = createdRoom();
    assert.match(code, /^[A-Z2-9]{4}$/);
  });

  test("a friend with the code joins and everyone sees both players", () => {
    const { host, guest } = roomWithTwo();
    for (const client of [host, guest]) {
      const names = client.last("room").room.players.map((player) => player.name);
      assert.deepEqual(names, ["Ann", "Ben"]);
    }
    assert.ok(guest.last("joined").playerId);
  });

  test("an unknown code says there is no such room", () => {
    startRooms();
    const client = connectClient();
    client.say({ type: "hello", room: "ZZZZ" });
    assert.deepEqual(client.last("no-room"), { type: "no-room", code: "ZZZZ" });
  });

  test("a class someone already picked is refused", () => {
    const { code } = roomWithTwo();
    const late = guestIn(code, "Cat", "bard");
    assert.equal(late.last("error").message, "Someone already picked that class.");
    assert.equal(late.all("joined").length, 0);
  });

  test("a fifth player is refused", () => {
    const { code } = roomWithTwo();
    guestIn(code, "Cat", "troll");
    guestIn(code, "Dan", "surgeon");
    const fifth = guestIn(code, "Eve", "troll");
    assert.match(fifth.last("error").message, /The room is full/);
  });

  test("a blank name is refused", () => {
    startRooms();
    const { host } = createdRoom();
    joinAs(host, "   ", "troll");
    assert.equal(host.last("error").message, "Type a name first.");
  });

  test("playing an ability starts a turn that everyone hears about", () => {
    const { host, guest } = roomWithTwo();
    host.say({ type: "play", actionId: "quick-draw", effects: ["blind"], seed: 99 });
    const turn = guest.last("turn").turn;
    assert.equal(turn.playerId, host.last("joined").playerId);
    assert.deepEqual(turn.play, { actionId: "quick-draw", seed: 99, effects: ["blind"] });
    assert.equal(guest.last("room").room.busy, true);
  });

  test("another class's ability is refused", () => {
    const { host } = roomWithTwo();
    host.say({ type: "play", actionId: "stitch", effects: [] });
    assert.equal(host.last("error").message, "That isn't one of your abilities.");
  });

  test("a second minigame waits until the first one ends", () => {
    const { host, guest } = roomWithTwo();
    host.say({ type: "play", actionId: "quick-draw", effects: [] });
    guest.say({ type: "play", actionId: "anthem", effects: [] });
    assert.equal(guest.last("error").message, "Wait for the current minigame to end.");
  });

  test("the player's start time and steps reach the watchers but not the player", () => {
    const { host, guest } = roomWithTwo();
    host.say({ type: "play", actionId: "quick-draw", effects: [] });
    const turnId = host.last("turn").turn.turnId;
    const steps = [{ kind: "advance" as const, atMs: 1016 }];
    host.say({ type: "begin", turnId, startMs: 1000 });
    host.say({ type: "steps", turnId, steps });
    assert.deepEqual(guest.last("begin"), { type: "begin", turnId, startMs: 1000 });
    assert.deepEqual(guest.last("steps").steps, steps);
    assert.equal(host.all("steps").length, 0);
  });

  test("steps from someone who isn't playing are ignored", () => {
    const { host, guest } = roomWithTwo();
    host.say({ type: "play", actionId: "quick-draw", effects: [] });
    const turnId = host.last("turn").turn.turnId;
    guest.say({ type: "begin", turnId, startMs: 5 });
    assert.equal(host.all("begin").length, 0);
  });

  test("finishing hands the result to the watchers and frees the room", () => {
    const { host, guest } = roomWithTwo();
    host.say({ type: "play", actionId: "quick-draw", effects: [] });
    const turnId = host.last("turn").turn.turnId;
    const result = { failed: false, score: 0.8, summary: "Bullseye in 400 ms." };
    host.say({ type: "finish", turnId, result });
    assert.deepEqual(guest.last("finish"), { type: "finish", turnId, result, final: true });
    assert.equal(guest.last("room").room.busy, false);
  });

  test("someone joining mid-minigame gets the turn and every step so far", () => {
    const { host, code } = roomWithTwo();
    host.say({ type: "play", actionId: "quick-draw", effects: [] });
    const turnId = host.last("turn").turn.turnId;
    host.say({ type: "begin", turnId, startMs: 1000 });
    host.say({ type: "steps", turnId, steps: [{ kind: "advance", atMs: 1010 }] });
    host.say({ type: "steps", turnId, steps: [{ kind: "advance", atMs: 1020 }] });
    const late = guestIn(code, "Cat", "troll");
    assert.equal(late.last("turn").turn.turnId, turnId);
    assert.equal(late.last("begin").startMs, 1000);
    assert.deepEqual(
      late.last("steps").steps.map((step) => step.atMs),
      [1010, 1020],
    );
  });

  test("a revive starts with the downed player tapping the heartbeat", () => {
    const { host, guest } = roomWithTwo();
    const guestId = guest.last("joined").playerId;
    host.say({ type: "revive", downedId: guestId, effects: [], seed: 7 });
    const turn = guest.last("turn").turn;
    assert.equal(turn.playerId, guestId);
    assert.deepEqual(turn.play, { actionId: "revive", seed: 7, effects: [] });
    assert.deepEqual(turn.revive, { reviverId: host.last("joined").playerId, downedId: guestId });
  });

  test("the downed player's taps go to the reviver for the second half", () => {
    const { host, guest } = roomWithTwo();
    const guestId = guest.last("joined").playerId;
    host.say({ type: "revive", downedId: guestId, effects: ["confused"], seed: 7 });
    const lead = guest.last("turn").turn;
    const result = { failed: false, score: 0.7, summary: "Kept 9 of 12 beats." };
    guest.say({ type: "finish", turnId: lead.turnId, result, leadTaps: [3000, 3600] });
    assert.equal(host.last("finish").final, false);
    const follow = host.last("turn").turn;
    assert.equal(follow.playerId, host.last("joined").playerId);
    assert.deepEqual(follow.play, {
      actionId: "revive",
      seed: 7,
      effects: ["confused"],
      leadTaps: [3000, 3600],
    });
  });

  test("reviving yourself is refused", () => {
    const { host } = roomWithTwo();
    host.say({ type: "revive", downedId: host.last("joined").playerId, effects: [] });
    assert.equal(host.last("error").message, "That teammate isn't here to revive.");
  });

  test("when the player drops out mid-minigame the turn is cancelled", () => {
    const { host, guest } = roomWithTwo();
    host.say({ type: "play", actionId: "quick-draw", effects: [] });
    host.session.disconnect();
    assert.equal(guest.last("cancelled").reason, "Ann dropped out.");
    assert.equal(guest.last("room").room.busy, false);
  });

  test("when the reviver drops out during the downed player's half the revive is cancelled", () => {
    const { host, guest } = roomWithTwo();
    host.say({ type: "revive", downedId: guest.last("joined").playerId, effects: [] });
    host.session.disconnect();
    assert.equal(guest.last("cancelled").reason, "Ann dropped out.");
  });

  test("a dropped player keeps their seat and gets it back with their id", () => {
    const { host, guest, code } = roomWithTwo();
    const guestId = guest.last("joined").playerId;
    guest.session.disconnect();
    assert.equal(host.last("room").room.players[1]?.connected, false);
    const back = connectClient();
    back.say({ type: "hello", room: code, playerId: guestId });
    assert.equal(back.last("joined").playerId, guestId);
    assert.equal(host.last("room").room.players[1]?.connected, true);
  });

  test("leaving frees the class for someone else", () => {
    const { guest, code } = roomWithTwo();
    guest.say({ type: "leave" });
    const next = guestIn(code, "Cat", "bard");
    assert.ok(next.last("joined").playerId);
  });

  test("a message that isn't valid gets an error instead of a crash", () => {
    startRooms();
    const client = connectClient();
    client.session.receive("not json");
    client.session.receive(JSON.stringify({ type: "steps", turnId: 1, steps: [{ kind: "fly" }] }));
    assert.equal(client.all("error").length, 2);
  });

  test("starting a fight puts every connected player in it", () => {
    const { host, guest } = roomWithTwo();
    host.say({ type: "start-fight" });
    const fight = guest.last("fight").fight;
    assert.deepEqual(
      fight.fighters.map((fighter) => fighter.name),
      ["Ann", "Ben"],
    );
    assert.equal(fight.activeId, host.last("joined").playerId);
  });

  test("a fight ability plays its minigame, then its result hits the dragon", () => {
    const { host, guest } = roomWithTwo();
    host.say({ type: "start-fight" });
    host.say({ type: "fight-ability", abilityId: "quick-draw", seed: 3 });
    const turn = guest.last("turn").turn;
    assert.deepEqual(turn.play, { actionId: "quick-draw", seed: 3, effects: [] });
    const result = { failed: false, score: 0.6, summary: "Bullseye." };
    host.say({ type: "finish", turnId: turn.turnId, result });
    const update = guest.last("fight");
    assert.equal(update.fight.dragon.health, update.fight.dragon.maxHealth - 36);
    assert.equal(update.events[0]?.text, "Ann's Quick draw for 36 damage.");
  });

  test("free play waits until the fight is over", () => {
    const { host } = roomWithTwo();
    host.say({ type: "start-fight" });
    host.say({ type: "play", actionId: "quick-draw", effects: [] });
    assert.equal(host.last("error").message, "Finish the fight first.");
  });

  test("when the fighter whose turn it is drops, their turn is skipped", () => {
    const { host, guest } = roomWithTwo();
    host.say({ type: "start-fight" });
    host.session.disconnect();
    assert.equal(guest.last("fight").fight.activeId, guest.last("joined").playerId);
  });

  test("someone who leaves mid-fight is out of it", () => {
    const { host, guest } = roomWithTwo();
    host.say({ type: "start-fight" });
    guest.say({ type: "leave" });
    const ben = host.last("fight").fight.fighters[1];
    assert.equal(ben?.downed, true);
  });

  test("someone who reconnects mid-fight gets the fight back", () => {
    const { host, guest, code } = roomWithTwo();
    host.say({ type: "start-fight" });
    const guestId = guest.last("joined").playerId;
    guest.session.disconnect();
    const back = connectClient();
    back.say({ type: "hello", room: code, playerId: guestId });
    assert.equal(back.last("fight").fight.fighters.length, 2);
  });

  test("skipping a turn hands it to the next fighter for everyone", () => {
    const { host, guest } = roomWithTwo();
    host.say({ type: "start-fight" });
    host.say({ type: "skip-turn" });
    assert.equal(guest.last("fight").fight.activeId, guest.last("joined").playerId);
  });

  test("a defense starts once its defenders are ready", () => {
    const party = fightAtDefense();
    const [first, ...others] = party.defenders;
    assert.equal(party.host.all("defense-start").length, 0);
    first?.say({ type: "defense-ready", defenseId: party.defenseId });
    assert.equal(party.host.all("defense-start").length, others.length === 0 ? 1 : 0);
    others.forEach((other) => other.say({ type: "defense-ready", defenseId: party.defenseId }));
    assert.equal(party.guest.last("defense-start").defenseId, party.defenseId);
  });

  test("a defender's moves reach everyone else but not the defender", () => {
    const { defenders, watchers, defenseId } = startedDefense();
    const moves = [{ kind: "press" as const, atMs: 900, at: { x: 0, y: 0 } }];
    defenders[0]?.say({ type: "defense-moves", defenseId, moves });
    assert.deepEqual(watchers[0]?.last("defense-moves").moves, moves);
    assert.equal(defenders[0]?.all("defense-moves").length, 0);
  });

  test("moves from someone who isn't defending are ignored", () => {
    const { defenders, watchers, defenseId } = startedDefense();
    const moves = [{ kind: "release" as const, atMs: 900 }];
    watchers[0]?.say({ type: "defense-moves", defenseId, moves });
    assert.equal(defenders[0]?.all("defense-moves").length, 0);
  });

  test("when the defenders are done, the server judges and the next attack begins", () => {
    const { host, defenders, defenseId } = startedDefense();
    defenders.forEach((client) => client.say({ type: "defense-done", defenseId }));
    const { fight, events } = host.last("fight");
    assert.match(events[0]?.text ?? "", /^The dragon bites/);
    assert.equal(fight.defense?.id, defenseId + 1);
  });

  test("someone who reconnects mid-defense gets the moves so far", () => {
    const { defenders, watchers, code, defenseId } = startedDefense();
    const moves = [{ kind: "release" as const, atMs: 900 }];
    defenders[0]?.say({ type: "defense-moves", defenseId, moves });
    const watcherId = watchers[0]?.last("joined").playerId ?? "";
    watchers[0]?.session.disconnect();
    const back = connectClient();
    back.say({ type: "hello", room: code, playerId: watcherId });
    const defenderId = defenders[0]?.last("joined").playerId ?? "";
    assert.deepEqual(back.last("defense-start").moves[defenderId], moves);
  });

  test("when the only defender leaves, the dragon's turn goes on", () => {
    const { defenders, watchers, defenseId } = startedDefense();
    defenders[0]?.say({ type: "leave" });
    assert.notEqual(watchers[0]?.last("fight").fight.defense?.id, defenseId);
  });

  test("in a fight, a revive runs the relay and brings the teammate back", () => {
    const { downed, reviver } = fightWithSomeoneDown();
    const downedId = downed.last("joined").playerId;
    reviver.say({ type: "fight-revive", downedId, seed: 5 });
    const lead = downed.last("turn").turn;
    assert.equal(lead.playerId, downedId);
    const steady = { failed: false, score: 0.8, summary: "Kept 12 of 12 beats." };
    downed.say({ type: "finish", turnId: lead.turnId, result: steady, leadTaps: [1, 2] });
    const follow = reviver.last("turn").turn;
    reviver.say({ type: "finish", turnId: follow.turnId, result: steady });
    const fighters = reviver.last("fight").fight.fighters;
    const after = fighters.find((fighter) => fighter.id === downedId);
    assert.deepEqual([after?.downed, after?.revived], [false, true]);
  });
});

function clientsById(...clients: FakeClient[]): Map<string, FakeClient> {
  return new Map(clients.map((client) => [client.last("joined").playerId, client]));
}

function fightAtDefense() {
  const party = roomWithTwo();
  const { host, guest } = party;
  host.say({ type: "start-fight", seed: 5 });
  host.say({ type: "skip-turn" });
  guest.say({ type: "skip-turn" });
  const defense = host.last("fight").fight.defense;
  assert.ok(defense, "expected the dragon to attack");
  const clients = [...clientsById(host, guest)];
  return {
    ...party,
    defenseId: defense.id,
    defenders: clients.filter(([id]) => defense.defenderIds.includes(id)).map(([, one]) => one),
    watchers: clients.filter(([id]) => !defense.defenderIds.includes(id)).map(([, one]) => one),
  };
}

function startedDefense() {
  const party = fightAtDefense();
  for (const defender of party.defenders) {
    defender.say({ type: "defense-ready", defenseId: party.defenseId });
  }
  return party;
}

function fightWithSomeoneDown() {
  const { host, guest } = roomWithTwo("troll");
  const clients = clientsById(host, guest);
  host.say({ type: "start-fight", seed: 5 });
  for (let step = 0; step < 40; step++) {
    const { fighters, defense, activeId } = host.last("fight").fight;
    const downed = fighters.find((fighter) => fighter.downed);
    if (downed !== undefined && activeId !== undefined) {
      const down = clients.get(downed.id);
      const reviver = clients.get(activeId);
      assert.ok(down && reviver);
      return { downed: down, reviver };
    }
    clients.get(activeId ?? "")?.say({ type: "skip-turn" });
    for (const id of defense?.defenderIds ?? []) {
      clients.get(id)?.say({ type: "defense-ready", defenseId: defense?.id ?? 0 });
    }
    for (const id of defense?.defenderIds ?? []) {
      clients.get(id)?.say({ type: "defense-done", defenseId: defense?.id ?? 0 });
    }
  }
  throw new Error("nobody went down with someone left to help");
}
