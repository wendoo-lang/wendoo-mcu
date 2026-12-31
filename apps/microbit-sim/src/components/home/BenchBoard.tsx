import { useState, useSyncExternalStore } from "react";
import { type BoardColor, kBoardColors } from "@/components/microbit-board/board-colors";
import { MicrobitBoard } from "@/components/microbit-board/MicrobitBoard";
import type { HomeBenchState } from "@/hooks/use-home-bench";
import { type BenchRule, HomeBench, kArrowToButtonA } from "@/services/home-bench";

const kDark: readonly number[] = new Array(25).fill(0);

/** What the tile of an image draws, in words, by tile id. */
const kImageWords: Readonly<Record<string, string>> = {
  "tile.literal->struct:<Image>->heart": "a heart",
  "tile.literal->struct:<Image>->happy": "a happy face",
};

function imageWordsOf({ stored }: BenchRule): string | undefined {
  return stored.do.map((tileId) => kImageWords[tileId]).find((words) => words !== undefined);
}

/** What to press while no rule's picture shows, and then which rule drew the one that does. */
function lineFor(shownRule: BenchRule | undefined): string {
  if (!shownRule) {
    return "Press button A or B on the micro:bit.";
  }
  const words = imageWordsOf(shownRule);
  return `Rule ${shownRule.number} ran${words ? ` and drew ${words}` : ""}.`;
}

function randomColor(): BoardColor {
  return kBoardColors[Math.floor(Math.random() * kBoardColors.length)]!;
}

function subscribeToNothing(): () => void {
  return () => {};
}

/**
 * The micro:bit of the home screen, to be pressed, with a line under it that
 * says what to press and then which rule drew the picture it shows. A picture of
 * one, without the line, where the bench failed. It keeps one color, picked at
 * random, for as long as it is mounted.
 */
export function BenchBoard({ bench }: { bench: HomeBenchState }) {
  const running = bench instanceof HomeBench ? bench : undefined;
  const subscribe = running?.subscribe ?? subscribeToNothing;
  const leds = useSyncExternalStore(subscribe, running?.getLeds ?? (() => kArrowToButtonA));
  const shownRule = useSyncExternalStore(subscribe, running?.getShownRule ?? (() => undefined));
  const [color] = useState(randomColor);
  const hasFailed = bench === "failed";
  return (
    <>
      <div className="drop-shadow-(--drop-shadow-band-board)">
        <MicrobitBoard
          label="micro:bit"
          color={color}
          leds={hasFailed ? kDark : leds}
          onInputChange={hasFailed ? undefined : (input, down) => running?.setInput(input, down)}
        />
      </div>
      <p aria-live="polite" className="mt-7 min-h-6 text-center font-medium low:mt-5">
        {!hasFailed && lineFor(shownRule)}
      </p>
    </>
  );
}
