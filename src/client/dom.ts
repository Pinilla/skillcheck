type ElementOptions = {
  className?: string;
  text?: string;
};

export function element<Tag extends keyof HTMLElementTagNameMap>(
  tag: Tag,
  options: ElementOptions = {},
  children: readonly Node[] = [],
): HTMLElementTagNameMap[Tag] {
  const created = document.createElement(tag);
  if (options.className !== undefined) {
    created.className = options.className;
  }
  if (options.text !== undefined) {
    created.textContent = options.text;
  }
  created.append(...children);
  return created;
}

export function button(text: string, onClick: () => void, className = "button"): HTMLButtonElement {
  const created = element("button", { className, text });
  created.type = "button";
  created.addEventListener("click", onClick);
  return created;
}

export function isPlainKey(event: KeyboardEvent): boolean {
  return !(event.repeat || event.ctrlKey || event.metaKey || event.altKey);
}

export function showScene(scene: string) {
  document.body.dataset.scene = scene;
}
