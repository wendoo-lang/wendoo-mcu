import { useSyncExternalStore } from "react";
import type { AssistantSize, PhoneTab } from "@/services/microbit-sim-environment-store";

/**
 * How the open project stands in the window. The view of one is in each:
 *
 * - `wide`: the micro:bit and the assistant in a column beside the brain editor
 * - `upright`: the micro:bit beside the assistant, and the brain editor under them
 * - `phone`: one of the three at a time, with a bar at the bottom to choose it
 * - `sideways`: the same in a low window, with a rail at the left
 */
export type ProjectLayout = "wide" | "upright" | "phone" | "sideways";

/**
 * The windows of each layout but `phone`, which every other window is. The first
 * that matches counts. An on-screen keyboard changes none of them.
 */
const kLayoutQueries: readonly (readonly [layout: ProjectLayout, query: string])[] = [
  ["sideways", "(width >= 560px) and (height < 560px)"],
  ["wide", "(width >= 960px)"],
  ["upright", "(width >= 640px)"],
];

function subscribe(onChange: () => void): () => void {
  const queries = kLayoutQueries.map(([, query]) => window.matchMedia(query));
  for (const query of queries) {
    query.addEventListener("change", onChange);
  }
  return () => {
    for (const query of queries) {
      query.removeEventListener("change", onChange);
    }
  };
}

/** The layout for the window as it is now. */
export function readLayout(): ProjectLayout {
  return kLayoutQueries.find(([, query]) => window.matchMedia(query).matches)?.[0] ?? "phone";
}

/** The layout for the window, followed as the window changes. */
export function useProjectLayout(): ProjectLayout {
  return useSyncExternalStore(subscribe, readLayout);
}

/** Whether `layout` shows one part of the view of one at a time, for the person to choose. */
export function hasTabs(layout: ProjectLayout): boolean {
  return layout === "phone" || layout === "sideways";
}

/** What the view of one shows beside the brain editor. All else is out of sight and out of reach. */
export interface ColumnParts {
  /** The micro:bit's heading with its controls, and its whole board. */
  readonly hasBoard: boolean;
  /** The heading alone. */
  readonly hasHeading: boolean;
  /** The small live board with its buttons A and B. */
  readonly hasSmallBoard: boolean;
  readonly hasAssistant: boolean;
}

interface ColumnFacts {
  readonly layout: ProjectLayout;
  readonly tab: PhoneTab;
  readonly assistantSize: AssistantSize;
  /** Whether the tile picker is open. */
  readonly isPicking: boolean;
  /** Whether an on-screen keyboard is up. */
  readonly isTyping: boolean;
}

/** The parts that stand for `facts`. */
export function columnParts({ layout, tab, assistantSize, isPicking, isTyping }: ColumnFacts): ColumnParts {
  if (layout === "wide") {
    const isFull = assistantSize === "full";
    return { hasBoard: !isFull, hasHeading: true, hasSmallBoard: isFull, hasAssistant: true };
  }
  if (layout === "upright") {
    return { hasBoard: !isPicking, hasHeading: !isPicking, hasSmallBoard: isPicking, hasAssistant: !isPicking };
  }
  const isBoard = tab === "microbit";
  return {
    hasBoard: isBoard,
    hasHeading: isBoard,
    hasSmallBoard: !isBoard && !isPicking && !isTyping,
    hasAssistant: tab === "assistant",
  };
}
