export type Metronome = { stop(): void };

export type Tick = {
  hertz: number;
  volume: number;
  seconds: number;
};

export const METRONOME_TICK: Tick = { hertz: 880, volume: 0.08, seconds: 0.05 };
export const HEARTBEAT_THUMP: Tick = { hertz: 110, volume: 0.35, seconds: 0.12 };

export function startMetronome(
  beatTimesMs: readonly number[],
  startMs: number,
  tick: Tick = METRONOME_TICK,
): Metronome {
  const context = audioContext();
  if (context === undefined) {
    return { stop: () => undefined };
  }
  const offsetSeconds = context.currentTime - (performance.now() - startMs) / 1000;
  const oscillators = beatTimesMs.map((beatMs) =>
    scheduleTick(context, offsetSeconds + beatMs / 1000, tick),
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

function scheduleTick(context: AudioContext, atSeconds: number, tick: Tick): OscillatorNode {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  const startSeconds = Math.max(atSeconds, context.currentTime);
  oscillator.frequency.value = tick.hertz;
  gain.gain.setValueAtTime(tick.volume, startSeconds);
  gain.gain.exponentialRampToValueAtTime(0.0001, startSeconds + tick.seconds);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start(startSeconds);
  oscillator.stop(startSeconds + tick.seconds);
  return oscillator;
}
