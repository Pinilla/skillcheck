import { CLASS_NAMES, type ClassId } from "../../game/abilities.ts";
import type { AttackKind } from "../../game/defenses/defense.ts";
import { fightAwards } from "../../game/fight/awards.ts";
import type { FightState } from "../../game/fight/state.ts";
import {
  DAMAGE_SOURCES,
  averageScore,
  emptyStats,
  totalDamageTaken,
  type FighterStats,
} from "../../game/fight/stats.ts";
import { countText, percentText } from "../../game/wording.ts";
import { button, element } from "../dom.ts";
import { barChart } from "./bar-chart.ts";
import { createChartTooltip } from "./chart-tooltip.ts";
import { roundChart } from "./round-chart.ts";

export type FightStatsOptions = {
  fight: FightState;
  onHide(): void;
};

type Contestant = {
  id: string;
  name: string;
  classId: ClassId;
  color: string;
  stats: FighterStats;
};

type StatLine = {
  label: string;
  value(stats: FighterStats): number | string;
};

type BarCard = {
  title: string;
  value(stats: FighterStats): number;
  breakdown(stats: FighterStats): string;
};

const CLASS_COLORS: Record<ClassId, string> = {
  troll: "#7aaa48",
  carnie: "#d84f7a",
  surgeon: "#2f9fd0",
  gunslinger: "#c98040",
  bard: "#a06fd0",
};

const SOURCE_NAMES: Record<AttackKind, string> = {
  bite: "bites",
  tail: "the tail",
  flame: "fire",
  rocks: "rocks",
  imps: "imps",
};

const BAR_CARDS: readonly BarCard[] = [
  {
    title: "Damage dealt",
    value: (stats) => stats.damageDealt,
    breakdown: () => "abilities, counterattacks and hitting back",
  },
  {
    title: "Healing and shields",
    value: (stats) => stats.healing + stats.shielding,
    breakdown: (stats) => `${stats.healing} healed, ${stats.shielding} shielded`,
  },
  {
    title: "Damage taken",
    value: totalDamageTaken,
    breakdown: ({ damageTaken }) =>
      DAMAGE_SOURCES.filter((source) => damageTaken[source] > 0)
        .map((source) => `${damageTaken[source]} from ${SOURCE_NAMES[source]}`)
        .join(", "),
  },
  {
    title: "Damage prevented",
    value: (stats) => stats.damagePrevented,
    breakdown: () => "blocked by guards, weakening and shields",
  },
];

const STAT_LINES: readonly StatLine[] = [
  { label: "Damage to the dragon", value: (stats) => stats.damageDealt },
  { label: "Perfect defenses", value: (stats) => stats.perfectDefenses },
  { label: "Imps swatted", value: (stats) => stats.impsKilled },
  { label: "Healing", value: (stats) => stats.healing },
  { label: "Shields given", value: (stats) => stats.shielding },
  { label: "Wasted healing", value: (stats) => stats.overhealing },
  { label: "Damage prevented", value: (stats) => stats.damagePrevented },
  ...DAMAGE_SOURCES.map((source) => ({
    label: `Taken from ${SOURCE_NAMES[source]}`,
    value: (stats: FighterStats) => stats.damageTaken[source],
  })),
  { label: "Minigames played", value: (stats) => stats.minigamesPlayed },
  { label: "Average score", value: (stats) => percentText(averageScore(stats)) },
  { label: "Best score", value: (stats) => percentText(stats.bestScore) },
  { label: "Crits", value: (stats) => stats.crits },
  { label: "Longest crit streak", value: (stats) => stats.bestCritStreak },
  { label: "Fails", value: (stats) => stats.fails },
  { label: "Debuffs cured", value: (stats) => stats.cures + stats.cleanses },
  { label: "Dragon attacks prevented", value: (stats) => stats.chokes },
  { label: "Allies inspired", value: (stats) => stats.inspired },
  { label: "Revives", value: (stats) => stats.revives },
  { label: "Times downed", value: (stats) => stats.timesDowned },
];

export function renderFightStats({ fight, onHide }: FightStatsOptions): HTMLElement {
  const contestants = contestantsIn(fight);
  const tooltip = createChartTooltip();
  const damageEachRound = roundChart(
    {
      rounds: Math.max(1, fight.round),
      phaseTwoRound: fight.enragedAtRound,
      lines: contestants.map(({ name, color, stats }) => ({
        name,
        color,
        damageByRound: stats.damageByRound,
      })),
    },
    tooltip,
  );
  const barCards = BAR_CARDS.map(({ title, value, breakdown }) => {
    const bars = contestants.map(({ name, color, stats }) => ({
      name,
      color,
      value: value(stats),
      breakdown: breakdown(stats),
    }));
    return chartCard(title, barChart(bars, tooltip));
  });
  return element("section", { className: "fight-stats" }, [
    element("div", { className: "stats-header" }, [
      element("h1", { text: resultLine(fight) }),
      button("Hide the stats", onHide, "button secondary"),
    ]),
    legend(contestants),
    awardCards(fight, contestants),
    chartCard("Damage each round", damageEachRound),
    element("div", { className: "stats-bars" }, barCards),
    chartCard("Everything", statsTable(contestants)),
    tooltip.box,
  ]);
}

function contestantsIn(fight: FightState): Contestant[] {
  return fight.fighters.map(({ id, name, classId }) => ({
    id,
    name,
    classId,
    color: CLASS_COLORS[classId],
    stats: fight.stats[id] ?? emptyStats(),
  }));
}

function resultLine({ round, outcome }: FightState): string {
  const rounds = countText(round, "round");
  return outcome === "won" ? `Victory in ${rounds}` : `Defeat after ${rounds}`;
}

function legend(contestants: readonly Contestant[]): HTMLElement {
  const entries = contestants.map(({ name, classId, color }) => {
    const swatch = element("span", { className: "legend-swatch" });
    swatch.style.background = color;
    const label = document.createTextNode(`${name} (${CLASS_NAMES[classId]})`);
    return element("li", {}, [swatch, label]);
  });
  return element("ul", { className: "chart-legend" }, entries);
}

function awardCards(fight: FightState, contestants: readonly Contestant[]): HTMLElement {
  const cards = fightAwards(fight).map(({ fighterId, title, detail }) => {
    const winner = contestants.find(({ id }) => id === fighterId);
    const card = element("div", { className: "award-card" }, [
      element("span", { className: "award-name", text: winner?.name ?? "" }),
      element("strong", { text: title }),
      element("span", { className: "award-detail", text: detail }),
    ]);
    card.style.borderTopColor = winner?.color ?? "";
    return card;
  });
  return element("div", { className: "award-cards" }, cards);
}

function chartCard(title: string, body: Element): HTMLElement {
  return element("div", { className: "chart-card" }, [element("h2", { text: title }), body]);
}

function statsTable(contestants: readonly Contestant[]): HTMLElement {
  const header = element("tr", {}, [
    element("th", { text: "" }),
    ...contestants.map(({ name }) => element("th", { text: name })),
  ]);
  const rows = STAT_LINES.map(({ label, value }) =>
    element("tr", {}, [
      element("th", { text: label }),
      ...contestants.map(({ stats }) => element("td", { text: `${value(stats)}` })),
    ]),
  );
  return element("table", { className: "stats-table" }, [
    element("thead", {}, [header]),
    element("tbody", {}, rows),
  ]);
}
