import { type BoardColor, kBoardPaints } from "../microbit-board/board-colors";

/** The color of a micro:bit, before its label. */
export function ColorMark({ color }: { color: BoardColor }) {
  return (
    <span aria-hidden="true" className="size-3.5 shrink-0 rounded-sm" style={{ background: kBoardPaints[color] }} />
  );
}
