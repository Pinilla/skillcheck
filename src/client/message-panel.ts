import { element } from "./dom.ts";
import { panelActions, type PanelAction } from "./menu-parts.ts";

export type MessagePanelOptions = {
  title: string;
  text: string;
  actions: readonly PanelAction[];
};

export function renderMessagePanel(ui: HTMLElement, options: MessagePanelOptions) {
  ui.replaceChildren(
    element("section", { className: "panel message" }, [
      element("h1", { text: options.title }),
      element("p", { text: options.text }),
      panelActions(options.actions),
    ]),
  );
}
