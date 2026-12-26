import { guideFor } from "../../game/defenses/attacks.ts";
import type { DefenseSetup } from "../../game/defenses/defense.ts";
import { listText } from "../../game/wording.ts";
import { element } from "../dom.ts";
import type { Cast } from "./scene-parts.ts";

export function attackBanner(setup: DefenseSetup, cast: Cast): HTMLElement {
  const guide = guideFor(setup.attack, setup.defenderIds.length);
  const defending = cast.myId !== undefined;
  return element("section", { className: defending ? "attack-banner mine" : "attack-banner" }, [
    element("h1", { text: guide.title }),
    element("p", { className: "attack-players", text: playersText(setup, cast) }),
    ...(defending
      ? [
          element("p", { text: guide.instructions }),
          element("p", { className: "attack-controls", text: `Use ${guide.controls}.` }),
        ]
      : []),
  ]);
}

function playersText(setup: DefenseSetup, cast: Cast): string {
  const others = setup.defenderIds.filter((id) => id !== cast.myId).map((id) => cast.nameOf(id));
  if (cast.myId === undefined) {
    return `${listText(others)} must defend. You can watch.`;
  }
  return others.length === 0 ? "It's coming for you." : `${listText(["You", ...others])}.`;
}
