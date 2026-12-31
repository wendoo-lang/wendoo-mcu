import { tiltedSample } from "@wendoo/wodal/targets/microbit-v2";
import type { SimulatorInstance } from "@/services/simulator";
import type { BoardMotion } from "../microbit-board/use-board-hand";

/** The motion of a simulated micro:bit as its board drawing shows and changes it, read at the call. */
export function liveMotionOf({ microbit, gestureInjector }: SimulatorInstance): BoardMotion {
  return {
    sensed: microbit.accelerometer.getGesture(),
    chosen: gestureInjector.currentGesture(),
    onTilt(tilt) {
      if (tilt) {
        gestureInjector.hold(tiltedSample(tilt.right, tilt.up));
      } else {
        gestureInjector.letGo();
      }
    },
    onGesture: (gesture) => gestureInjector.select(gesture),
  };
}
