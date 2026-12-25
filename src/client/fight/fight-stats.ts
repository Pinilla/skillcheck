import { CLASS_NAMES, type ClassId } from "../../game/abilities.ts";
import { fightAwards } from "../../game/fight/awards.ts";
import type { Fighter, FightState } from "../../game/fight/state.ts";
import {
  DAMAGE_SOURCES,
  averageScore,
  emptyStats,
  totalDamageTaken,
  type FighterStats,
} from "../../game/fight/stats.ts";
import type { AttackKind } from "../../game/defenses/defense.ts";
import { button, element } from "../dom.ts";
import { PALETTE } from "../palette.ts";

export type FightStatsOptions = {
  fight: FightState;
  onHide(): void;
};

type Series = {
  fighter: Fighter;
  stats: FighterStats;
  color: string;
};

type BarRow = {
  series: Series;
  value: number;
  breakdown: string;
};

type StatLine = {
  label: string;
  value(stats: FighterStats): string;
};

const SVG = "http://www.w3.org/2000/svg";
const LINE_CHART = { width: 640, height: 220, left: 40, right: 96, top: 14, bottom: 28 };
const LABEL_GAP = 14;
const GRID_LINES = 4;

const CLASS_COLORS: Record<ClassId, number> = {
  troll: PALETTE.troll,
  carnie: PALETTE.carnie,
  surgeon: PALETTE.surgeon,
  gunslinger: PALETTE.gunslinger,
  bard: PALETTE.bard,
};

const SOURCE_NAMES: Record<AttackKind, string> = {
  bite: "bites",
  tail: "the tail",
  flame: "fire",
  rocks: "rocks",
  imps: "imps",
};

const STAT_LINES: readonly StatLine[] = [
  { label: "Damage to the dragon", value: (stats) => `${stats.damageDealt}` },
  { label: "Attacks without a scratch", value: (stats) => `${stats.cleanDefenses}` },
  { label: "Imps swatted", value: (stats) => `${stats.impsKilled}` },
  { label: "Healing", value: (stats) => `${stats.healing}` },
  { label: "Shields given", value: (stats) => `${stats.shielding}` },
  { label: "Wasted healing", value: (stats) => `${stats.overhealing}` },
  { label: "Damage prevented", value: (stats) => `${stats.damagePrevented}` },
  ...DAMAGE_SOURCES.map((source) => ({
    label: `Taken from ${SOURCE_NAMES[source]}`,
    value: (stats: FighterStats) => `${stats.damageTaken[source]}`,
  })),
  { label: "Minigames played", value: (stats) => `${stats.minigamesPlayed}` },
  { label: "Average score", value: (stats) => percentText(averageScore(stats)) },
  { label: "Best score", value: (stats) => percentText(stats.bestScore) },
  { label: "Crits", value: (stats) => `${stats.crits}` },
  { label: "Longest crit streak", value: (stats) => `${stats.bestCritStreak}` },
  { label: "Fails", value: (stats) => `${stats.fails}` },
  { label: "Taunts", value: (stats) => `${stats.taunts}` },
  { label: "Debuffs cured", value: (stats) => `${stats.cures + stats.cleanses}` },
  { label: "Dragon attacks prevented", value: (stats) => `${stats.chokes}` },
  { label: "Allies inspired", value: (stats) => `${stats.inspired}` },
  { label: "Revives", value: (stats) => `${stats.revives}` },
  { label: "Times downed", value: (stats) => `${stats.timesDowned}` },
];

export function renderFightStats(options: FightStatsOptions): HTMLElement {
  const { fight } = options;
  const series = fight.fighters.map((fighter) => ({
    fighter,
    stats: fight.stats[fighter.id] ?? emptyStats(),
    color: cssColor(CLASS_COLORS[fighter.classId]),
  }));
  const tooltip = element("div", { className: "chart-tooltip" });
  return element("section", { className: "fight-stats" }, [
    element("div", { className: "stats-header" }, [
      element("h1", { text: resultLine(fight) }),
      button("Hide the stats", options.onHide, "button secondary"),
    ]),
    legend(series),
    awardCards(fight, series),
    chartCard("Damage each round", damagePerRoundChart(fight, series, tooltip)),
    element("div", { className: "stats-bars" }, [
      chartCard("Damage dealt", barChart(damageDealtRows(series), tooltip)),
      chartCard("Healing and shields", barChart(healingRows(series), tooltip)),
      chartCard("Damage taken", barChart(damageTakenRows(series), tooltip)),
      chartCard("Damage prevented", barChart(preventedRows(series), tooltip)),
    ]),
    chartCard("Everything", statsTable(series)),
    tooltip,
  ]);
}

function resultLine(fight: FightState): string {
  const rounds = fight.round === 1 ? "1 round" : `${fight.round} rounds`;
  return fight.outcome === "won" ? `Victory in ${rounds}` : `Defeat after ${rounds}`;
}

function legend(series: readonly Series[]): HTMLElement {
  return element(
    "ul",
    { className: "chart-legend" },
    series.map((entry) => {
      const swatch = element("span", { className: "legend-swatch" });
      swatch.style.background = entry.color;
      return element("li", {}, [
        swatch,
        document.createTextNode(`${entry.fighter.name} (${CLASS_NAMES[entry.fighter.classId]})`),
      ]);
    }),
  );
}

function awardCards(fight: FightState, series: readonly Series[]): HTMLElement {
  return element(
    "div",
    { className: "award-cards" },
    fightAwards(fight).map((award) => {
      const entry = series.find((candidate) => candidate.fighter.id === award.fighterId);
      const card = element("div", { className: "award-card" }, [
        element("span", { className: "award-name", text: entry?.fighter.name ?? "" }),
        element("strong", { text: award.title }),
        element("span", { className: "award-detail", text: award.detail }),
      ]);
      card.style.borderTopColor = entry?.color ?? "";
      return card;
    }),
  );
}

function chartCard(title: string, body: Element): HTMLElement {
  return element("div", { className: "chart-card" }, [element("h2", { text: title }), body]);
}

function damagePerRoundChart(
  fight: FightState,
  series: readonly Series[],
  tooltip: HTMLElement,
): SVGSVGElement {
  const rounds = Math.max(1, fight.round);
  const values = series.map((entry) => roundValues(entry.stats, rounds));
  const top = niceCeiling(Math.max(1, ...values.flat()));
  const { width, height, left, right, top: marginTop, bottom } = LINE_CHART;
  const plotRight = width - right;
  const plotBottom = height - bottom;
  const xAt = (round: number) =>
    rounds === 1
      ? (left + plotRight) / 2
      : left + ((round - 1) / (rounds - 1)) * (plotRight - left);
  const yAt = (value: number) => plotBottom - (value / top) * (plotBottom - marginTop);
  const chart = svgElement("svg", {
    viewBox: `0 0 ${width} ${height}`,
    class: "line-chart",
    role: "img",
    "aria-label": "Damage each player dealt in each round",
  });
  chart.append(
    ...gridLines(top, yAt, left, plotRight),
    ...roundAxis(rounds, xAt, plotBottom),
    ...phaseTwoMarker(fight, xAt, marginTop, plotBottom),
    ...series.map((entry, index) => seriesLine(values[index] ?? [], entry.color, xAt, yAt)),
    ...endLabels(series, values, xAt(rounds), yAt),
  );
  const crosshair = svgElement("g", { class: "crosshair", visibility: "hidden" });
  chart.append(crosshair);
  chart.append(hoverLayer(chart, { rounds, series, values, xAt, yAt, crosshair, tooltip }));
  return chart;
}

function roundValues(stats: FighterStats, rounds: number): number[] {
  return Array.from({ length: rounds }, (_, index) => stats.damageByRound[index] ?? 0);
}

function niceCeiling(value: number): number {
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const steps = [1, 2, 2.5, 5, 10];
  const step = steps.find((candidate) => candidate * magnitude >= value) ?? 10;
  return step * magnitude;
}

function gridLines(
  top: number,
  yAt: (value: number) => number,
  left: number,
  right: number,
): SVGElement[] {
  return Array.from({ length: GRID_LINES + 1 }, (_, index) => {
    const value = (top / GRID_LINES) * index;
    const y = yAt(value);
    const group = svgElement("g", { class: "grid" });
    group.append(
      svgElement("line", { x1: left, x2: right, y1: y, y2: y }),
      svgText(`${Math.round(value)}`, { x: left - 6, y: y + 4, "text-anchor": "end" }),
    );
    return group;
  });
}

function roundAxis(
  rounds: number,
  xAt: (round: number) => number,
  plotBottom: number,
): SVGElement[] {
  const every = Math.max(1, Math.ceil(rounds / 10));
  const labels = Array.from({ length: rounds }, (_, index) => index + 1)
    .filter((round) => round === 1 || round === rounds || (round - 1) % every === 0)
    .map((round) =>
      svgText(`${round}`, {
        x: xAt(round),
        y: plotBottom + 16,
        "text-anchor": "middle",
        class: "axis",
      }),
    );
  return labels;
}

function phaseTwoMarker(
  fight: FightState,
  xAt: (round: number) => number,
  top: number,
  bottom: number,
): SVGElement[] {
  if (fight.enragedAtRound === undefined) {
    return [];
  }
  const x = xAt(fight.enragedAtRound);
  return [
    svgElement("line", { x1: x, x2: x, y1: top, y2: bottom, class: "phase-marker" }),
    svgText("phase two", { x: x + 4, y: top + 10, class: "phase-label" }),
  ];
}

function seriesLine(
  values: readonly number[],
  color: string,
  xAt: (round: number) => number,
  yAt: (value: number) => number,
): SVGElement {
  const points = values.map((value, index) => `${xAt(index + 1)},${yAt(value)}`).join(" ");
  if (values.length === 1) {
    return svgElement("circle", { cx: xAt(1), cy: yAt(values[0] ?? 0), r: 4, fill: color });
  }
  return svgElement("polyline", { points, class: "series-line", stroke: color });
}

function endLabels(
  series: readonly Series[],
  values: readonly number[][],
  endX: number,
  yAt: (value: number) => number,
): SVGElement[] {
  const placed = series
    .map((entry, index) => ({ entry, y: yAt(values[index]?.at(-1) ?? 0) }))
    .sort((first, second) => second.y - first.y);
  for (let index = 1; index < placed.length; index++) {
    const below = placed[index - 1];
    const current = placed[index];
    if (below !== undefined && current !== undefined) {
      current.y = Math.min(current.y, below.y - LABEL_GAP);
    }
  }
  return placed.map(({ entry, y }) =>
    svgText(entry.fighter.name, { x: endX + 8, y: y + 4, class: "end-label" }),
  );
}

type HoverContext = {
  rounds: number;
  series: readonly Series[];
  values: readonly number[][];
  xAt(round: number): number;
  yAt(value: number): number;
  crosshair: SVGGElement;
  tooltip: HTMLElement;
};

function hoverLayer(chart: SVGSVGElement, context: HoverContext): SVGElement {
  const { width, height } = LINE_CHART;
  const layer = svgElement("rect", { x: 0, y: 0, width, height, class: "hover-layer" });
  layer.addEventListener("pointermove", (event) => {
    const bounds = chart.getBoundingClientRect();
    const x = ((event.clientX - bounds.left) / bounds.width) * width;
    const round = nearestRound(context, x);
    drawCrosshair(context, round);
    showTooltip(context.tooltip, event, roundTooltip(context, round));
  });
  layer.addEventListener("pointerleave", () => {
    context.crosshair.setAttribute("visibility", "hidden");
    hideTooltip(context.tooltip);
  });
  return layer;
}

function nearestRound(context: HoverContext, x: number): number {
  let best = 1;
  for (let round = 1; round <= context.rounds; round++) {
    if (Math.abs(context.xAt(round) - x) < Math.abs(context.xAt(best) - x)) {
      best = round;
    }
  }
  return best;
}

function drawCrosshair(context: HoverContext, round: number) {
  const x = context.xAt(round);
  const { top, height, bottom } = LINE_CHART;
  context.crosshair.replaceChildren(
    svgElement("line", { x1: x, x2: x, y1: top, y2: height - bottom, class: "crosshair-line" }),
    ...context.series.map((entry, index) =>
      svgElement("circle", {
        cx: x,
        cy: context.yAt(context.values[index]?.[round - 1] ?? 0),
        r: 4,
        fill: entry.color,
        class: "crosshair-dot",
      }),
    ),
  );
  context.crosshair.setAttribute("visibility", "visible");
}

function roundTooltip(context: HoverContext, round: number): Node[] {
  return [
    element("div", { className: "tooltip-title", text: `Round ${round}` }),
    ...context.series.map((entry, index) =>
      tooltipRow(entry.color, `${context.values[index]?.[round - 1] ?? 0}`, entry.fighter.name),
    ),
  ];
}

function tooltipRow(color: string, value: string, name: string): HTMLElement {
  const key = element("span", { className: "tooltip-key" });
  key.style.background = color;
  return element("div", { className: "tooltip-row" }, [
    key,
    element("strong", { text: value }),
    element("span", { text: name }),
  ]);
}

function showTooltip(tooltip: HTMLElement, event: PointerEvent, content: Node[]) {
  tooltip.replaceChildren(...content);
  tooltip.style.display = "block";
  const parent = tooltip.offsetParent?.getBoundingClientRect() ?? { left: 0, top: 0 };
  const scroll = tooltip.offsetParent?.scrollTop ?? 0;
  tooltip.style.left = `${event.clientX - parent.left + 14}px`;
  tooltip.style.top = `${event.clientY - parent.top + scroll + 14}px`;
}

function hideTooltip(tooltip: HTMLElement) {
  tooltip.style.display = "none";
}

function damageDealtRows(series: readonly Series[]): BarRow[] {
  return series.map((entry) => ({
    series: entry,
    value: entry.stats.damageDealt,
    breakdown: "abilities, counterattacks and hitting back",
  }));
}

function healingRows(series: readonly Series[]): BarRow[] {
  return series.map((entry) => ({
    series: entry,
    value: entry.stats.healing + entry.stats.shielding,
    breakdown: `${entry.stats.healing} healed, ${entry.stats.shielding} shielded`,
  }));
}

function damageTakenRows(series: readonly Series[]): BarRow[] {
  return series.map((entry) => ({
    series: entry,
    value: totalDamageTaken(entry.stats),
    breakdown: DAMAGE_SOURCES.filter((source) => entry.stats.damageTaken[source] > 0)
      .map((source) => `${entry.stats.damageTaken[source]} from ${SOURCE_NAMES[source]}`)
      .join(", "),
  }));
}

function preventedRows(series: readonly Series[]): BarRow[] {
  return series.map((entry) => ({
    series: entry,
    value: entry.stats.damagePrevented,
    breakdown: "blocked by guards, weakening and shields",
  }));
}

function barChart(rows: readonly BarRow[], tooltip: HTMLElement): HTMLElement {
  const top = Math.max(1, ...rows.map((row) => row.value));
  return element(
    "div",
    { className: "bar-chart" },
    rows.map((row) => {
      const fill = element("div", { className: "bar-fill" });
      fill.style.width = `${(row.value / top) * 100}%`;
      fill.style.background = row.series.color;
      const line = element("div", { className: "bar-row" }, [
        element("span", { className: "bar-name", text: row.series.fighter.name }),
        element("div", { className: "bar-track" }, [fill]),
        element("strong", { className: "bar-value", text: `${row.value}` }),
      ]);
      line.tabIndex = 0;
      const content = () => [
        tooltipRow(row.series.color, `${row.value}`, row.series.fighter.name),
        element("div", { className: "tooltip-detail", text: row.breakdown || "none" }),
      ];
      line.addEventListener("pointermove", (event) => showTooltip(tooltip, event, content()));
      line.addEventListener("pointerleave", () => hideTooltip(tooltip));
      return line;
    }),
  );
}

function statsTable(series: readonly Series[]): HTMLElement {
  const header = element("tr", {}, [
    element("th", { text: "" }),
    ...series.map((entry) => element("th", { text: entry.fighter.name })),
  ]);
  const rows = STAT_LINES.map((line) =>
    element("tr", {}, [
      element("th", { text: line.label }),
      ...series.map((entry) => element("td", { text: line.value(entry.stats) })),
    ]),
  );
  return element("table", { className: "stats-table" }, [
    element("thead", {}, [header]),
    element("tbody", {}, rows),
  ]);
}

function percentText(fraction: number): string {
  return `${Math.round(fraction * 100)}%`;
}

function cssColor(color: number): string {
  return `#${color.toString(16).padStart(6, "0")}`;
}

function svgElement<Tag extends keyof SVGElementTagNameMap>(
  tag: Tag,
  attributes: Record<string, string | number>,
): SVGElementTagNameMap[Tag] {
  const created = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) {
    created.setAttribute(name, `${value}`);
  }
  return created;
}

function svgText(text: string, attributes: Record<string, string | number>): SVGTextElement {
  const created = svgElement("text", attributes);
  created.textContent = text;
  return created;
}
