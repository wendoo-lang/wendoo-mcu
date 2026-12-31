import { type BoardColor, kBoardColors } from "@/components/microbit-board/board-colors";
import { cardBoardColorOf } from "./card-boards";
import type { ListedBrain, StoredMicrobit } from "./project-io";

/** A micro:bit of an open project. */
export interface ProjectMicrobit extends StoredMicrobit {
  readonly color: BoardColor;
}

/**
 * The colors of the micro:bits of the project `projectId`, given in the order
 * of the project. One without a stored color has the color of its place: the
 * first that of {@link cardBoardColorOf}, and each after it the next.
 */
export function microbitColorsOf(projectId: string, microbits: readonly Partial<StoredMicrobit>[]): BoardColor[] {
  const first = kBoardColors.indexOf(cardBoardColorOf(projectId));
  return microbits.map(({ color }, place) => color ?? kBoardColors[(first + place) % kBoardColors.length]!);
}

/** The color for a micro:bit added to those with `colors`: the one they have least of, the earliest where several are. */
export function colorOfAddedMicrobit(colors: readonly BoardColor[]): BoardColor {
  const countOf = (color: BoardColor) => colors.filter((used) => used === color).length;
  return kBoardColors.reduce((least, color) => (countOf(color) < countOf(least) ? color : least));
}

/**
 * The brain list to open the project `projectId` with, from the one it stores:
 * only brains of `brainIds`, which exist, and all of them, those not listed
 * last; each with one micro:bit or more, and each micro:bit with a color.
 */
export function completeBrainList(
  listed: readonly ListedBrain[],
  brainIds: readonly string[],
  projectId: string
): ListedBrain<ProjectMicrobit>[] {
  const listedIds = new Set(listed.map(({ id }) => id));
  const brains = [
    ...listed.filter(({ id }) => brainIds.includes(id)),
    ...brainIds.filter((id) => !listedIds.has(id)).map((id) => ({ id, microbits: [] })),
  ].map(({ id, microbits }) => ({
    id,
    microbits: microbits.length > 0 ? microbits : [{ id: crypto.randomUUID() }],
  }));
  const colors = microbitColorsOf(
    projectId,
    brains.flatMap(({ microbits }) => microbits)
  );
  let place = 0;
  return brains.map(({ id, microbits }) => ({
    id,
    microbits: microbits.map((microbit) => ({ id: microbit.id, color: colors[place++]! })),
  }));
}

/** The words that new brains are named by. None is the name of a tile. */
const kBrainWords = [
  "Comet",
  "Pebble",
  "Rocket",
  "Biscuit",
  "Maple",
  "Waffle",
  "Pickle",
  "Noodle",
  "Muffin",
  "Turnip",
  "Acorn",
  "Cactus",
  "Puffin",
  "Otter",
  "Badger",
  "Beetle",
  "Gecko",
  "Falcon",
  "Walrus",
  "Meteor",
  "Nebula",
  "Saturn",
  "Tornado",
  "Thunder",
  "Bubble",
  "Kazoo",
  "Banjo",
  "Marble",
  "Domino",
  "Yeti",
] as const;

/**
 * A name for a brain added to those with `names`: a word that none of them has,
 * whatever the case of its letters, or, where all are taken, a word with the
 * smallest number from 2 on that makes it free. `random` picks the word; it
 * answers as `Math.random` does.
 */
export function newBrainName(names: readonly string[], random: () => number = Math.random): string {
  const taken = new Set(names.map((name) => name.toLowerCase()));
  const pick = (words: readonly string[]) => words[Math.floor(random() * words.length)]!;
  const isFree = (name: string) => !taken.has(name.toLowerCase());
  const freeWords = kBrainWords.filter(isFree);
  if (freeWords.length > 0) {
    return pick(freeWords);
  }
  const word = pick(kBrainWords);
  let number = 2;
  while (!isFree(`${word} ${number}`)) {
    number++;
  }
  return `${word} ${number}`;
}

/** The label of a micro:bit in its two parts. */
export interface MicrobitLabelParts {
  /** The name of its brain. */
  readonly name: string;
  /** What tells it from the others of its brain. Undefined for the only one. */
  readonly number: string | undefined;
}

/**
 * The parts of the label of `microbit`, one of `microbits`: the name of its brain,
 * and its number among the micro:bits of that brain where it has several. The
 * number has a "#" before it where the name ends in a digit: "Player 1 #2".
 */
export function microbitLabelParts<Microbit extends { readonly brainId: string }>(
  microbit: Microbit,
  microbits: readonly Microbit[],
  brainName: string
): MicrobitLabelParts {
  const ofBrain = microbits.filter(({ brainId }) => brainId === microbit.brainId);
  if (ofBrain.length === 1) {
    return { name: brainName, number: undefined };
  }
  const mark = /\d$/.test(brainName) ? "#" : "";
  return { name: brainName, number: `${mark}${ofBrain.indexOf(microbit) + 1}` };
}

/** A label as one text, from what {@link microbitLabelParts} gives. */
export function microbitLabel({ name, number }: MicrobitLabelParts): string {
  return number === undefined ? name : `${name} ${number}`;
}
