import { useState, useSyncExternalStore } from "react";
import { useMicrobitSimEnvironment } from "@/contexts/microbit-sim-environment";
import type { SimulatorInstance } from "@/services/simulator";
import { BoardKey } from "../microbit-board/BoardKey";
import { MicrobitBoard, stoppedBoardLabel } from "../microbit-board/MicrobitBoard";
import { useBoardHolds } from "../microbit-board/use-board-holds";
import { setLiveInput } from "./live-inputs";

interface SmallLiveBoardProps {
  instance: SimulatorInstance;
  /** Accessible name of the board. */
  label: string;
  /** Called as the board is pressed. */
  onShowWhole: () => void;
}

/**
 * A row with a micro:bit of the open project as it runs, small and without
 * controls, and beside it its buttons A and B to press. Give it the id of the
 * `instance` as its `key`.
 */
export function SmallLiveBoard({ instance, label, onShowWhole }: SmallLiveBoardProps) {
  const store = useMicrobitSimEnvironment();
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
    <div className="flex shrink-0 items-center gap-3">
      <button
        type="button"
        aria-label={`Show the whole board of ${isStopped ? stoppedBoardLabel(label) : label}`}
        title="Show the whole board"
        data-testid="show-whole-board"
        onClick={onShowWhole}
        className="mr-auto w-32 shrink-0 cursor-pointer rounded-lg"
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
      {(["A", "B"] as const).map((letter) => (
        <div key={letter} className="w-13 shrink-0">
          <BoardKey letter={letter} isDown={down[letter]} holds={holds} />
        </div>
      ))}
    </div>
  );
}
