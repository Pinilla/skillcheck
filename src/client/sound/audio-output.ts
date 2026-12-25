export type AudioOutput = {
  context: AudioContext;
  destination: AudioNode;
};

const MUTED_KEY = "skillcheck-muted";
const MASTER_VOLUME = 0.7;

let shared: { context: AudioContext; master: GainNode } | undefined;
let muted = readMuted();

export function audioOutput(): AudioOutput | undefined {
  if (typeof AudioContext === "undefined") {
    return undefined;
  }
  shared ??= createShared();
  void shared.context.resume();
  return { context: shared.context, destination: shared.master };
}

export function runningAudioOutput(): AudioOutput | undefined {
  const output = audioOutput();
  return output?.context.state === "running" ? output : undefined;
}

export function isMuted(): boolean {
  return muted;
}

export function setMuted(value: boolean) {
  muted = value;
  localStorage.setItem(MUTED_KEY, String(value));
  if (shared !== undefined) {
    shared.master.gain.value = masterVolume();
  }
}

function createShared() {
  const context = new AudioContext();
  const master = context.createGain();
  master.gain.value = masterVolume();
  master.connect(context.destination);
  return { context, master };
}

function masterVolume(): number {
  return muted ? 0 : MASTER_VOLUME;
}

function readMuted(): boolean {
  return localStorage.getItem(MUTED_KEY) === "true";
}
