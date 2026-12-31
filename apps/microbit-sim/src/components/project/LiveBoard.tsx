import { useSyncExternalStore } from "react";
import { useMicrobitSimEnvironment } from "@/contexts/microbit-sim-environment";
import type { SimulatorInstance } from "@/services/simulator";
import type { BoardInput } from "../microbit-board/board-holds";
import { MicrobitBoard } from "../microbit-board/MicrobitBoard";

interface LiveBoardProps {
  instance: SimulatorInstance;
  /** Accessible name of the board. */
  label: string;
}

/**
 * A micro:bit of the open project as it runs, in its own color, with its A, B,
 * logo and A+B to press. Give it the id of the `instance` as its `key`.
 */
export function LiveBoard({ instance, label }: LiveBoardProps) {
  const { simulator } = useMicrobitSimEnvironment();
  useSyncExternalStore(simulator.subscribeToFrame, simulator.getFrame);
  const { display, speaker } = instance.snapshot();
  const setInput = (input: BoardInput, isDown: boolean) => {
    if (input === "logo") {
      instance.microbit.setLogoTouched(isDown);
    } else {
      instance.microbit.setButtonPressed(input, isDown);
    }
  };
  return (
    <MicrobitBoard
      label={label}
      color={instance.color}
      leds={display.pixels}
      soundPlaying={speaker.playing !== undefined}
      onInputChange={setInput}
    />
  );
}
