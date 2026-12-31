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

/**
 * The label of `microbit`, one of `microbits`: the name of its brain, followed
 * by its number among the micro:bits of that brain where it has several.
 */
export function microbitLabel<Microbit extends { readonly brainId: string }>(
  microbit: Microbit,
  microbits: readonly Microbit[],
  brainName: string
): string {
  const ofBrain = microbits.filter(({ brainId }) => brainId === microbit.brainId);
  return ofBrain.length > 1 ? `${brainName} ${ofBrain.indexOf(microbit) + 1}` : brainName;
}
