import { itemAt } from "../lists.ts";
import { pickOne, shuffled, type Random } from "../random.ts";

export type ChartSettings = {
  beats: number;
  notesPerBeat: number;
  noteChance: number;
  chordChance: number;
};

export type ChartStep = { step: number; lanes: number[] };

type Figure = (random: Random, lane: number) => number[];

const LANES = [0, 1, 2, 3] as const;
const BEATS_PER_BAR = 4;
const FORMS = [
  [0, 0, 1, 0, 1],
  [0, 1, 0, 1, 0],
  [0, 0, 1, 1, 0],
  [0, 1, 1, 0, 1],
] as const;
const FIGURES: readonly Figure[] = [stairs, zigzag, repeat, scatter, scatter];

export function writeChart(settings: ChartSettings, random: Random): ChartStep[] {
  const pickLane = createMelody(random);
  let lastLanes: number[] = [];
  return playedSteps(settings, random).map((step) => {
    const lane = pickLane();
    const isChord = random.next() < settings.chordChance;
    lastLanes = isChord ? freshChord(lane, lastLanes, random) : [lane];
    return { step, lanes: lastLanes };
  });
}

function playedSteps(settings: ChartSettings, random: Random): number[] {
  const stepsPerBar = BEATS_PER_BAR * settings.notesPerBeat;
  const rhythms = [barRhythm(settings, random), barRhythm(settings, random)];
  const form = pickOne(FORMS, random);
  const bars = Math.ceil(settings.beats / BEATS_PER_BAR);
  return Array.from({ length: bars }, (_, bar) => {
    const rhythm = itemAt(rhythms, itemAt(form, bar % form.length));
    return rhythm.map((step) => bar * stepsPerBar + step);
  })
    .flat()
    .filter((step) => step < settings.beats * settings.notesPerBeat);
}

function barRhythm({ notesPerBeat, noteChance }: ChartSettings, random: Random): number[] {
  const steps = BEATS_PER_BAR * notesPerBeat;
  const laterSteps = Array.from({ length: steps - 1 }, (_, index) => index + 1);
  const change = noteChance < 1 ? pickOne([-1, 0, 1], random) : 0;
  const laterNotes = Math.max(0, Math.round(steps * noteChance) + change - 1);
  const played = shuffled(laterSteps, random).slice(0, laterNotes);
  return [0, ...played].sort((one, other) => one - other);
}

function createMelody(random: Random): () => number {
  let lane: number = pickOne(LANES, random);
  let planned: number[] = [lane];
  return () => {
    if (planned.length === 0) {
      planned = pickOne(FIGURES, random)(random, lane);
    }
    lane = planned.shift() ?? lane;
    return lane;
  };
}

function stairs(random: Random, lane: number): number[] {
  const goesUp = lane === 0 || (lane < LANES.length - 1 && random.next() < 0.5);
  return goesUp ? LANES.slice(lane + 1) : LANES.slice(0, lane).reverse();
}

function zigzag(random: Random, lane: number): number[] {
  const other = anotherLane(random, lane);
  return [other, lane, other];
}

function repeat(_random: Random, lane: number): number[] {
  return [lane];
}

function scatter(random: Random, lane: number): number[] {
  const next = anotherLane(random, lane);
  return [next, anotherLane(random, next)];
}

function freshChord(lane: number, lastLanes: readonly number[], random: Random): number[] {
  const partners = LANES.filter(
    (other) => other !== lane && !(lastLanes.includes(lane) && lastLanes.includes(other)),
  );
  return [lane, pickOne(partners, random)].sort();
}

function anotherLane(random: Random, lane: number): number {
  return pickOne(
    LANES.filter((other) => other !== lane),
    random,
  );
}
