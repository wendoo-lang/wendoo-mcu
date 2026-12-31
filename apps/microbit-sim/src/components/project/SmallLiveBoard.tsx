import { useState, useSyncExternalStore } from "react";
import { useMicrobitSimEnvironment } from "@/contexts/microbit-sim-environment";
import { type MicrobitLabelParts, microbitLabel } from "@/services/project-microbits";
import type { SimulatorInstance } from "@/services/simulator";
import { BoardKey } from "../microbit-board/BoardKey";
import { MicrobitBoard, stoppedBoardLabel } from "../microbit-board/MicrobitBoard";
import { useBoardHolds } from "../microbit-board/use-board-holds";
import { setLiveInput } from "./live-inputs";
import { MicrobitLabel } from "./MicrobitLabel";

interface SmallLiveBoardProps {
  instance: SimulatorInstance;
  /** Its label, which names the board and in the small layouts stands beside it. */
  label: MicrobitLabelParts;
  /** Called as the board is pressed. */
  onShowWhole: () => void;
}

/**
 * A micro:bit of the open project as it runs, small and without controls, and
 * beside it its buttons A and B to press. It is a row in the wide layout, and in the
 * others a strip along the edge of the positioned element around it. Give it the id
 * of the `instance` as its `key`.
 */
export function SmallLiveBoard({ instance, label: labelParts, onShowWhole }: SmallLiveBoardProps) {
  const store = useMicrobitSimEnvironment();
  const label = microbitLabel(labelParts);
  const { simulator } = store;
  useSyncExternalStore(simulator.subscribeToFrame, simulator.getFrame);
  const [down, setDown] = useState({ A: false, B: false });
  const holds = useBoardHolds((input, isDown) => {
    setDown((current) => ({ ...current, [input]: isDown }));
    setLiveInput(instance.microbit, input, isDown);
  });
  const { display, speaker } = instance.snapshot();
  const isStopped = store.isBrainStopped(instance.brainId);
  return (
    <div className="flex shrink-0 items-center gap-3 small:absolute small:gap-2.5 phone:inset-x-0 phone:top-0 phone:h-20 phone:px-3 upright:inset-x-0 upright:top-0 upright:h-20 upright:px-3 sideways:inset-y-0 sideways:left-0 sideways:w-31 sideways:flex-col sideways:px-3 sideways:pt-3.5">
      <button
        type="button"
        aria-label={`Show the whole board of ${isStopped ? stoppedBoardLabel(label) : label}`}
        title="Show the whole board"
        data-testid="show-whole-board"
        onClick={onShowWhole}
        className="shrink-0 cursor-pointer rounded-lg wide:mr-auto wide:w-32 phone:w-19.5 upright:w-19.5 sideways:w-25"
      >
        <MicrobitBoard
          label={label}
          isStopped={isStopped}
          color={instance.color}
          leds={display.pixels}
          down={down}
          soundPlaying={speaker.playing !== undefined}
        />
      </button>
      <div className="min-w-0 max-w-full wide:hidden phone:grow upright:grow">
        <div className="font-semibold sideways:text-[0.9375rem]">
          <MicrobitLabel {...labelParts} />
        </div>
        <div className="truncate text-[0.8125rem] text-band-muted sideways:hidden">Tap for controls</div>
      </div>
      <div className="flex shrink-0 gap-3 small:gap-2.5 sideways:gap-2">
        {(["A", "B"] as const).map((letter) => (
          <div key={letter} className="w-13 small:w-11.5">
            <BoardKey letter={letter} isDown={down[letter]} holds={holds} />
          </div>
        ))}
      </div>
    </div>
  );
}
