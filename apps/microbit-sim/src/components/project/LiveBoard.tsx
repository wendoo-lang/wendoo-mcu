import { useReducer, useSyncExternalStore } from "react";
import { useMicrobitSimEnvironment } from "@/contexts/microbit-sim-environment";
import type { SimulatorInstance } from "@/services/simulator";
import type { BoardInput } from "../microbit-board/board-holds";
import { MicrobitBoard } from "../microbit-board/MicrobitBoard";
import { liveMotionOf } from "./live-motion";

interface LiveBoardProps {
  instance: SimulatorInstance;
  /** Accessible name of the board. */
  label: string;
  /** Whether a finger on the board tilts it, which keeps the page from being scrolled there. */
  fingerTurnsBoard?: boolean;
}

/**
 * A micro:bit of the open project as it runs, in its own color, with its A, B,
 * logo and A+B to press, and the controls of the sensors its brain uses. Give it
 * the id of the `instance` as its `key`.
 */
export function LiveBoard({ instance, label, fingerTurnsBoard }: LiveBoardProps) {
  const { simulator, boardControls } = useMicrobitSimEnvironment();
  const controls = useSyncExternalStore(boardControls.subscribe, () => boardControls.of(instance.brainId));
  useSyncExternalStore(simulator.subscribeToFrame, simulator.getFrame);
  // Shows what was set before the next frame, so that quick keys each go on from the last.
  const [, showSet] = useReducer((times: number) => times + 1, 0);
  const { display, speaker } = instance.snapshot();
  const { microbit } = instance;
  const setInput = (input: BoardInput, isDown: boolean) => {
    if (input === "logo") {
      microbit.setLogoTouched(isDown);
    } else {
      microbit.setButtonPressed(input, isDown);
    }
  };
  return (
    <MicrobitBoard
      label={label}
      color={instance.color}
      leds={display.pixels}
      soundPlaying={speaker.playing !== undefined}
      onInputChange={setInput}
      lightLevel={
        controls.lightLevel
          ? {
              value: microbit.display.getLightLevel(),
              onChange: (level) => {
                microbit.setLightLevel(level);
                showSet();
              },
            }
          : undefined
      }
      temperature={
        controls.temperature
          ? {
              value: microbit.thermometer.getTemperature(),
              onChange: (celsius) => {
                microbit.setTemperature(celsius);
                showSet();
              },
            }
          : undefined
      }
      motion={controls.motion ? { ...liveMotionOf(instance), fingerTurnsBoard } : undefined}
    />
  );
}
