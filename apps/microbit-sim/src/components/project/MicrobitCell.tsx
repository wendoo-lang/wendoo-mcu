import { type MicrobitLabelParts, microbitLabel } from "@/services/project-microbits";
import type { SimulatorInstance } from "@/services/simulator";
import { kFrameMeasures } from "./boards-layout";
import { ColorMark } from "./ColorMark";
import { DeleteMicrobitItem } from "./DeleteMicrobitItem";
import { LiveBoard } from "./LiveBoard";
import { MicrobitLabel } from "./MicrobitLabel";
import { MicrobitMenu } from "./MicrobitMenu";

interface MicrobitCellProps {
  instance: SimulatorInstance;
  /** Its label, which is not shown for the only micro:bit of a brain. */
  label: MicrobitLabelParts;
  /** The width of its board, in CSS pixels. */
  boardWidth: number;
  /** Asked for this micro:bit beside its brain. */
  onOpen: () => void;
  onDeleted: () => void;
}

/** A micro:bit in the frame of its brain: its color, its label and its menu over its live board. */
export function MicrobitCell({ instance, label: parts, boardWidth, onOpen, onDeleted }: MicrobitCellProps) {
  const { cellPadding, cellPaddingBottom, labelRow } = kFrameMeasures;
  const label = microbitLabel(parts);
  const isOnlyOfBrain = parts.number === undefined;
  return (
    <li
      data-testid="microbit-cell"
      className="rounded-[1.25rem] bg-band-cell"
      style={{ padding: `0 ${cellPadding}px ${cellPaddingBottom}px` }}
    >
      <div className="flex items-center gap-2.25" style={{ height: labelRow }}>
        <ColorMark color={instance.color} />
        {!isOnlyOfBrain && (
          <button
            type="button"
            data-testid="open-microbit"
            aria-label={`Open ${label}`}
            title={`Open ${label}`}
            className="min-h-9 min-w-0 cursor-pointer text-[0.9375rem] font-medium hover:underline"
            onClick={onOpen}
          >
            <MicrobitLabel {...parts} />
          </button>
        )}
        <span className="-mr-2 ml-auto flex">
          <MicrobitMenu instance={instance} label={`More for the micro:bit ${label}`}>
            <DeleteMicrobitItem instance={instance} isOnlyOfBrain={isOnlyOfBrain} onDeleted={onDeleted} />
          </MicrobitMenu>
        </span>
      </div>
      <div className="relative z-1 drop-shadow-[0_6px_0_var(--color-band-shade)]" style={{ width: boardWidth }}>
        <LiveBoard instance={instance} label={label} />
      </div>
    </li>
  );
}
