import { type BoardColor, isBoardColor, kBoardColors } from "@/components/microbit-board/board-colors";

/** Project app-data key holding what the project's card shows: {@link CardBoards} as JSON. */
export const CARD_BOARDS_KEY = "card-boards";

/** The most micro:bits a card draws. */
const kMaxDrawnBoards = 3;

/** LEDs on the display of a micro:bit. */
const kLedCount = 25;

/** A micro:bit as a card draws it. */
export interface CardBoard {
  /** The brightness of the 25 LEDs, 0 (unlit) to 255 (full), row by row from the top left. */
  readonly leds: readonly number[];
  readonly color: BoardColor;
}

/** The micro:bits of a project as its card shows them. */
export interface CardBoards {
  /** How many micro:bits the project has. */
  readonly total: number;
  /** The first three of them at most, in the order of the project. */
  readonly boards: readonly CardBoard[];
}

/** The colors a card's micro:bits can stand on. The theme has a `--color-card-ground-*` for each. */
const kCardGrounds = ["blue", "ochre", "teal", "rose", "indigo", "violet"] as const;

/** The name of a color a card's micro:bits stand on. */
export type CardGround = (typeof kCardGrounds)[number];

/** The ground of the card of the project `id`, the same on every call. */
export function cardGroundOf(id: string): CardGround {
  return kCardGrounds[hashOf(id) % kCardGrounds.length]!;
}

/** The color of the first micro:bit of the project `id` while none is stored for it, the same on every call. */
export function cardBoardColorOf(id: string): BoardColor {
  return kBoardColors[Math.trunc(hashOf(id) / kCardGrounds.length) % kBoardColors.length]!;
}

function hashOf(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return hash;
}

/** What a card shows of a project whose micro:bits are `microbits`, in order. */
export function cardBoardsOf(microbits: readonly CardBoard[]): CardBoards {
  return { total: microbits.length, boards: microbits.slice(0, kMaxDrawnBoards) };
}

/** What a card shows of micro:bits of these `colors` whose displays are not known: all dark. */
export function darkCardBoards(colors: readonly BoardColor[]): CardBoards {
  return cardBoardsOf(colors.map((color) => ({ leds: new Array<number>(kLedCount).fill(0), color })));
}

/** Reads a stored {@link CardBoards}. Returns undefined when it is absent, malformed, or of no micro:bits. */
export function parseCardBoards(raw: string | undefined): CardBoards | undefined {
  if (!raw) {
    return undefined;
  }
  try {
    const { total, boards } = JSON.parse(raw) as { total?: unknown; boards?: unknown };
    if (
      typeof total === "number" &&
      Number.isInteger(total) &&
      total > 0 &&
      Array.isArray(boards) &&
      boards.length === Math.min(total, kMaxDrawnBoards) &&
      boards.every(isCardBoard)
    ) {
      return { total, boards };
    }
  } catch {
    // Not JSON, or not an object: malformed.
  }
  return undefined;
}

function isCardBoard(value: unknown): value is CardBoard {
  const { leds, color } = (value ?? {}) as { leds?: unknown; color?: unknown };
  return isDisplay(leds) && isBoardColor(color);
}

function isDisplay(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.length === kLedCount &&
    value.every((brightness) => Number.isInteger(brightness) && brightness >= 0 && brightness <= 255)
  );
}
