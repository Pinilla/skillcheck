import { element } from "../dom.ts";
import { tooltipRow, type ChartTooltip } from "./chart-tooltip.ts";

export type RoundLine = {
  name: string;
  color: string;
  damageByRound: readonly number[];
};

export type RoundChartOptions = {
  rounds: number;
  phaseTwoRound: number | undefined;
  lines: readonly RoundLine[];
};

type Scale = {
  rounds: number;
  highest: number;
  xAt(round: number): number;
  yAt(damage: number): number;
};

type Attributes = Record<string, string | number>;

const SVG = "http://www.w3.org/2000/svg";
const SIZE = { width: 640, height: 220 };
const PLOT = { left: 40, right: 544, top: 14, bottom: 192 };
const LABEL_GAP = 14;
const GRID_LINES = 4;
const MOST_ROUND_LABELS = 10;

export function roundChart(options: RoundChartOptions, tooltip: ChartTooltip): SVGSVGElement {
  const { lines, phaseTwoRound } = options;
  const scale = scaleFor(options);
  const crosshair = svgElement("g", { class: "crosshair", visibility: "hidden" });
  const chart = svgElement("svg", {
    viewBox: `0 0 ${SIZE.width} ${SIZE.height}`,
    class: "line-chart",
    role: "img",
    "aria-label": "Damage each player dealt in each round",
  });
  const hover = svgElement("rect", { x: 0, y: 0, ...SIZE, class: "hover-layer" });
  hover.addEventListener("pointermove", (event) => {
    const round = roundUnder(event, chart, scale);
    pointAtRound(crosshair, lines, round, scale);
    tooltip.show(event, roundDetails(lines, round));
  });
  hover.addEventListener("pointerleave", () => {
    crosshair.setAttribute("visibility", "hidden");
    tooltip.hide();
  });
  chart.append(
    ...gridLines(scale),
    ...roundLabels(scale),
    ...phaseTwoMarker(phaseTwoRound, scale),
    ...lines.map((line) => damageLine(line, scale)),
    ...nameLabels(lines, scale),
    crosshair,
    hover,
  );
  return chart;
}

function scaleFor({ rounds, lines }: RoundChartOptions): Scale {
  const highest = niceCeiling(Math.max(1, ...lines.flatMap(({ damageByRound }) => damageByRound)));
  const { left, right, top, bottom } = PLOT;
  return {
    rounds,
    highest,
    xAt: (round) =>
      rounds === 1 ? (left + right) / 2 : left + ((round - 1) / (rounds - 1)) * (right - left),
    yAt: (damage) => bottom - (damage / highest) * (bottom - top),
  };
}

function niceCeiling(value: number): number {
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 2.5, 5].find((candidate) => candidate * magnitude >= value) ?? 10;
  return step * magnitude;
}

function damageIn({ damageByRound }: RoundLine, round: number): number {
  return damageByRound[round - 1] ?? 0;
}

function everyRound(rounds: number): number[] {
  return Array.from({ length: rounds }, (_, index) => index + 1);
}

function gridLines({ highest, yAt }: Scale): SVGElement[] {
  const { left, right } = PLOT;
  return Array.from({ length: GRID_LINES + 1 }, (_, index) => {
    const damage = (highest / GRID_LINES) * index;
    const y = yAt(damage);
    const group = svgElement("g", { class: "grid" });
    group.append(
      svgElement("line", { x1: left, x2: right, y1: y, y2: y }),
      svgText(`${Math.round(damage)}`, { x: left - 6, y: y + 4, "text-anchor": "end" }),
    );
    return group;
  });
}

function roundLabels({ rounds, xAt }: Scale): SVGElement[] {
  const every = Math.max(1, Math.ceil(rounds / MOST_ROUND_LABELS));
  return everyRound(rounds)
    .filter((round) => round === rounds || (round - 1) % every === 0)
    .map((round) =>
      svgText(`${round}`, {
        x: xAt(round),
        y: PLOT.bottom + 16,
        "text-anchor": "middle",
        class: "axis",
      }),
    );
}

function phaseTwoMarker(round: number | undefined, { xAt }: Scale): SVGElement[] {
  if (round === undefined) {
    return [];
  }
  const x = xAt(round);
  const { top, bottom } = PLOT;
  return [
    svgElement("line", { x1: x, x2: x, y1: top, y2: bottom, class: "phase-marker" }),
    svgText("phase two", { x: x + 4, y: top + 10, class: "phase-label" }),
  ];
}

function damageLine(line: RoundLine, scale: Scale): SVGElement {
  if (scale.rounds === 1) {
    return damageDot(line, 1, scale);
  }
  const points = everyRound(scale.rounds)
    .map((round) => `${scale.xAt(round)},${scale.yAt(damageIn(line, round))}`)
    .join(" ");
  return svgElement("polyline", { points, class: "series-line", stroke: line.color });
}

function damageDot(line: RoundLine, round: number, { xAt, yAt }: Scale): SVGElement {
  const place = { cx: xAt(round), cy: yAt(damageIn(line, round)) };
  return svgElement("circle", { ...place, r: 4, fill: line.color });
}

function nameLabels(lines: readonly RoundLine[], { rounds, xAt, yAt }: Scale): SVGElement[] {
  const fromBottom = lines
    .map((line) => ({ name: line.name, y: yAt(damageIn(line, rounds)) }))
    .sort((first, second) => second.y - first.y);
  let ceiling = Infinity;
  return fromBottom.map(({ name, y }) => {
    const free = Math.min(y, ceiling);
    ceiling = free - LABEL_GAP;
    return svgText(name, { x: xAt(rounds) + 8, y: free + 4, class: "end-label" });
  });
}

function roundUnder(event: PointerEvent, chart: SVGSVGElement, { rounds, xAt }: Scale): number {
  const bounds = chart.getBoundingClientRect();
  const x = ((event.clientX - bounds.left) / bounds.width) * SIZE.width;
  const distanceTo = (round: number) => Math.abs(xAt(round) - x);
  return everyRound(rounds).reduce((nearest, round) =>
    distanceTo(round) < distanceTo(nearest) ? round : nearest,
  );
}

function pointAtRound(
  crosshair: SVGGElement,
  lines: readonly RoundLine[],
  round: number,
  scale: Scale,
) {
  const x = scale.xAt(round);
  const { top, bottom } = PLOT;
  const dots = lines.map((line) => damageDot(line, round, scale));
  dots.forEach((dot) => dot.setAttribute("class", "crosshair-dot"));
  crosshair.replaceChildren(
    svgElement("line", { x1: x, x2: x, y1: top, y2: bottom, class: "crosshair-line" }),
    ...dots,
  );
  crosshair.setAttribute("visibility", "visible");
}

function roundDetails(lines: readonly RoundLine[], round: number): HTMLElement[] {
  return [
    element("div", { className: "tooltip-title", text: `Round ${round}` }),
    ...lines.map((line) => tooltipRow(line.color, damageIn(line, round), line.name)),
  ];
}

function svgElement<Tag extends keyof SVGElementTagNameMap>(
  tag: Tag,
  attributes: Attributes,
): SVGElementTagNameMap[Tag] {
  const created = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) {
    created.setAttribute(name, `${value}`);
  }
  return created;
}

function svgText(text: string, attributes: Attributes): SVGTextElement {
  const created = svgElement("text", attributes);
  created.textContent = text;
  return created;
}
