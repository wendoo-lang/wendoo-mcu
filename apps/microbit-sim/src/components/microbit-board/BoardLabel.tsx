import { useCallback, useEffect, useRef, useState } from "react";

/** How long the label names something set, in milliseconds. */
const kSaidMs = 900;

/** Something the label names. */
export interface BoardSaying {
  readonly text: string;
  /** Whether a screen reader hears of it from the control that set it, and not from the label. */
  readonly isHeardAlready?: boolean;
}

/** What was said last, for a moment, and the function that says something. */
export function useSaying(): [BoardSaying | undefined, (saying: BoardSaying) => void] {
  const [saying, setSaying] = useState<BoardSaying | undefined>();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const say = useCallback((next: BoardSaying) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setSaying(undefined), kSaidMs);
    setSaying(next);
  }, []);
  return [saying, say];
}

/** The label over the top edge of a board, which names what is recognized or set. Empty without a `saying`. */
export function BoardLabel({ saying }: { saying: BoardSaying | undefined }) {
  return (
    <output className="pointer-events-none absolute -top-3.5 left-1/2 z-1 -translate-x-1/2">
      {saying && (
        <span
          aria-hidden={saying.isHeardAlready}
          className="block rounded-full bg-white px-3.25 py-1 text-sm font-semibold whitespace-nowrap text-band-shade"
        >
          {saying.text}
        </span>
      )}
    </output>
  );
}
