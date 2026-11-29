export type Metronome = { stop(): void };

const TICK_SECONDS = 0.05;
const TICK_HERTZ = 880;
const TICK_VOLUME = 0.08;

export function startMetronome(beatTimesMs: readonly number[], startMs: number): Metronome {
  const context = audioContext();
  if (context === undefined) {
    return { stop: () => undefined };
  }
  const offsetSeconds = context.currentTime - (performance.now() - startMs) / 1000;
  const oscillators = beatTimesMs.map((beatMs) =>
    scheduleTick(context, offsetSeconds + beatMs / 1000),
  );
  return {
    stop() {
      for (const oscillator of oscillators) {
        oscillator.disconnect();
      }
    },
  };
}

let sharedContext: AudioContext | undefined;

function audioContext(): AudioContext | undefined {
  if (typeof AudioContext === "undefined") {
    return undefined;
  }
  sharedContext ??= new AudioContext();
  void sharedContext.resume();
  return sharedContext;
}

function scheduleTick(context: AudioContext, atSeconds: number): OscillatorNode {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  const startSeconds = Math.max(atSeconds, context.currentTime);
  oscillator.frequency.value = TICK_HERTZ;
  gain.gain.setValueAtTime(TICK_VOLUME, startSeconds);
  gain.gain.exponentialRampToValueAtTime(0.0001, startSeconds + TICK_SECONDS);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start(startSeconds);
  oscillator.stop(startSeconds + TICK_SECONDS);
  return oscillator;
}
