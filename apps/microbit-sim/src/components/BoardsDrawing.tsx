import type { CardBoards, CardGround } from "@/services/card-boards";
import { type BoardColor, kBoardColors } from "./microbit-board/board-colors";
import { MicrobitBoard } from "./microbit-board/MicrobitBoard";

/** The class that paints each ground. */
const GROUND_CLASSES: Readonly<Record<CardGround, string>> = {
  blue: "bg-card-ground-blue",
  ochre: "bg-card-ground-ochre",
  teal: "bg-card-ground-teal",
  rose: "bg-card-ground-rose",
  indigo: "bg-card-ground-indigo",
  violet: "bg-card-ground-violet",
};

/**
 * The micro:bits of a project side by side on a colored ground, filling its
 * container. The first is `firstColor`, and each after it takes the next color.
 * Those of `total` that are not drawn stand as a number in a corner.
 */
export function BoardsDrawing({
  total,
  boards,
  ground,
  firstColor,
}: CardBoards & { ground: CardGround; firstColor: BoardColor }) {
  const first = kBoardColors.indexOf(firstColor);
  const undrawn = total - boards.length;
  return (
    <div className={`relative flex size-full items-center justify-center gap-[3%] px-[8%] ${GROUND_CLASSES[ground]}`}>
      {boards.map((leds, i) => {
        const place = `board-${i}`;
        return (
          <div key={place} className="min-w-0 flex-[0_1_76%]">
            <MicrobitBoard leds={leds} color={kBoardColors[(first + i) % kBoardColors.length]} label="micro:bit" />
          </div>
        );
      })}
      {undrawn > 0 && (
        <span
          data-undrawn={undrawn}
          className="absolute right-2 bottom-2 rounded-full bg-panel px-2 py-0.5 text-sm font-semibold text-panel-foreground"
        >
          +{undrawn}
        </span>
      )}
    </div>
  );
}
