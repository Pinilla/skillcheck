import { button } from "../dom.ts";
import { isMuted, setMuted } from "./audio-output.ts";

export function mountSoundToggle(parent: HTMLElement) {
  const toggle = button(label(), switchSound, "sound-toggle");
  parent.append(toggle);

  function switchSound() {
    setMuted(!isMuted());
    toggle.textContent = label();
    toggle.blur();
  }
}

function label(): string {
  return isMuted() ? "Sound off" : "Sound on";
}
