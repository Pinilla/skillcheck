import { element } from "../dom.ts";

export type ChartTooltip = {
  box: HTMLElement;
  show(event: PointerEvent, content: readonly Node[]): void;
  hide(): void;
};

const GAP = 14;

export function createChartTooltip(): ChartTooltip {
  const box = element("div", { className: "chart-tooltip" });
  return {
    box,
    show(event, content) {
      box.replaceChildren(...content);
      box.style.display = "block";
      const parent = box.offsetParent?.getBoundingClientRect() ?? { left: 0, top: 0 };
      const scroll = box.offsetParent?.scrollTop ?? 0;
      box.style.left = `${event.clientX - parent.left + GAP}px`;
      box.style.top = `${event.clientY - parent.top + scroll + GAP}px`;
    },
    hide() {
      box.style.display = "none";
    },
  };
}

export function tooltipRow(color: string, value: number, name: string): HTMLElement {
  const key = element("span", { className: "tooltip-key" });
  key.style.background = color;
  return element("div", { className: "tooltip-row" }, [
    key,
    element("strong", { text: `${value}` }),
    element("span", { text: name }),
  ]);
}
