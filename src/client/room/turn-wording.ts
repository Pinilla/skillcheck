import type { Action } from "../../game/abilities.ts";
import type { Turn } from "../../game/protocol.ts";

export type Names = {
  myId(): string | undefined;
  nameOf(playerId: string): string;
};

export type TurnWording = {
  playing(turn: Turn, action: Action): string;
  watching(turn: Turn, action: Action): string;
  handOff(turn: Turn): string;
  resultHeading(turn: Turn, action: Action): string;
};

export function createTurnWording({ myId, nameOf }: Names): TurnWording {
  function called(playerId: string): string {
    return playerId === myId() ? "you" : nameOf(playerId);
  }

  return {
    playing({ play, revive }, action) {
      if (revive === undefined) {
        return `Everyone is watching you play ${action.name}.`;
      }
      return play.leadTaps === undefined
        ? `${nameOf(revive.reviverId)} is reviving you. Tap Space or click with the heartbeat.`
        : `Tap along to ${nameOf(revive.downedId)}'s heartbeat.`;
    },
    watching({ play, playerId, revive }, action) {
      if (revive === undefined) {
        return `Watching ${nameOf(playerId)} play ${action.name}`;
      }
      const { reviverId, downedId } = revive;
      return play.leadTaps === undefined
        ? `${nameOf(downedId)} taps the heartbeat for ${called(reviverId)}`
        : `${nameOf(reviverId)} taps along to bring ${called(downedId)} back`;
    },
    handOff({ revive }) {
      const reviverId = revive?.reviverId ?? "";
      return reviverId === myId()
        ? "Your turn: tap along to their heartbeat."
        : `Passing the heartbeat to ${nameOf(reviverId)}...`;
    },
    resultHeading({ playerId, revive }, action) {
      if (revive === undefined) {
        const owner = playerId === myId() ? "Your" : `${nameOf(playerId)}'s`;
        return `${owner} ${action.name}`;
      }
      const reviving =
        revive.reviverId === myId() ? "You revive" : `${nameOf(revive.reviverId)} revives`;
      return `${reviving} ${called(revive.downedId)}`;
    },
  };
}
