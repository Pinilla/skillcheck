import { element } from "../dom.ts";
import { tooltipRow, type ChartTooltip } from "./chart-tooltip.ts";

export type Bar = {
  name: string;
  color: string;
  value: number;
  breakdown: string;
};

export function barChart(bars: readonly Bar[], tooltip: ChartTooltip): HTMLElement {
  const longest = Math.max(1, ...bars.map(({ value }) => value));
  const rows = bars.map((bar) => barRow(bar, longest, tooltip));
  return element("div", { className: "bar-chart" }, rows);
}

function barRow(bar: Bar, longest: number, tooltip: ChartTooltip): HTMLElement {
  const { name, color, value } = bar;
  const fill = element("div", { className: "bar-fill" });
  fill.style.width = `${(value / longest) * 100}%`;
  fill.style.background = color;
  const row = element("div", { className: "bar-row" }, [
    element("span", { className: "bar-name", text: name }),
    element("div", { className: "bar-track" }, [fill]),
    element("strong", { className: "bar-value", text: `${value}` }),
  ]);
  row.tabIndex = 0;
  row.addEventListener("pointermove", (event) => tooltip.show(event, barDetails(bar)));
  row.addEventListener("pointerleave", () => tooltip.hide());
  return row;
}

function barDetails({ name, color, value, breakdown }: Bar): HTMLElement[] {
  return [
    tooltipRow(color, value, name),
    element("div", { className: "tooltip-detail", text: breakdown || "none" }),
  ];
}
