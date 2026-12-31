import { useEffect, useRef, useState } from "react";
import { BoardHolds, type BoardInputListener } from "./board-holds";

/** What holds the buttons that a component draws. A press still held at unmount is released through the last `onInputChange` given. */
export function useBoardHolds(onInputChange: BoardInputListener): BoardHolds {
  const listener = useRef(onInputChange);
  useEffect(() => {
    listener.current = onInputChange;
  });
  const [holds] = useState(() => new BoardHolds((input, inputDown) => listener.current(input, inputDown)));
  useEffect(() => () => holds.releaseAll(), [holds]);
  return holds;
}
