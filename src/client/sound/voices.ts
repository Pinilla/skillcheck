import type { AudioOutput } from "./audio-output.ts";

export type ToneVoice = {
  kind: "tone";
  wave: OscillatorType;
  fromHertz: number;
  toHertz: number;
  seconds: number;
  volume: number;
  delay?: number;
};

export type NoiseVoice = {
  kind: "noise";
  filter: BiquadFilterType;
  fromHertz: number;
  toHertz: number;
  seconds: number;
  volume: number;
  delay?: number;
};

export type Voice = ToneVoice | NoiseVoice;

export type PlayingVoice = { stop(): void };

const SILENCE = 0.001;
const ATTACK_SECONDS = 0.005;
const NOISE_SECONDS = 2;

let noiseBuffer: AudioBuffer | undefined;

export function playVoice(output: AudioOutput, voice: Voice, atSeconds: number): PlayingVoice {
  const startSeconds = Math.max(atSeconds + (voice.delay ?? 0), output.context.currentTime);
  const envelope = fadingGain(output, voice, startSeconds);
  const source =
    voice.kind === "tone"
      ? toneSource(output.context, voice, startSeconds, envelope)
      : noiseSource(output.context, voice, startSeconds, envelope);
  source.start(startSeconds);
  source.stop(startSeconds + voice.seconds);
  source.addEventListener("ended", () => envelope.disconnect());
  return { stop: () => envelope.disconnect() };
}

function fadingGain({ context, destination }: AudioOutput, voice: Voice, startSeconds: number) {
  const envelope = context.createGain();
  envelope.gain.setValueAtTime(SILENCE, startSeconds);
  envelope.gain.exponentialRampToValueAtTime(voice.volume, startSeconds + ATTACK_SECONDS);
  envelope.gain.exponentialRampToValueAtTime(SILENCE, startSeconds + voice.seconds);
  envelope.connect(destination);
  return envelope;
}

function toneSource(
  context: AudioContext,
  voice: ToneVoice,
  startSeconds: number,
  envelope: GainNode,
): OscillatorNode {
  const oscillator = context.createOscillator();
  oscillator.type = voice.wave;
  glide(oscillator.frequency, voice, startSeconds);
  oscillator.connect(envelope);
  return oscillator;
}

function noiseSource(
  context: AudioContext,
  voice: NoiseVoice,
  startSeconds: number,
  envelope: GainNode,
): AudioBufferSourceNode {
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  source.buffer = noiseBuffer ??= whiteNoise(context);
  source.loop = true;
  filter.type = voice.filter;
  glide(filter.frequency, voice, startSeconds);
  source.connect(filter).connect(envelope);
  return source;
}

function glide(frequency: AudioParam, voice: Voice, startSeconds: number) {
  frequency.setValueAtTime(voice.fromHertz, startSeconds);
  frequency.exponentialRampToValueAtTime(voice.toHertz, startSeconds + voice.seconds);
}

function whiteNoise(context: AudioContext): AudioBuffer {
  const buffer = context.createBuffer(1, context.sampleRate * NOISE_SECONDS, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let index = 0; index < samples.length; index++) {
    samples[index] = Math.random() * 2 - 1;
  }
  return buffer;
}
