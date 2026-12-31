import type { MicroBit } from "@wendoo/wodal/targets/microbit-v2";
import type { BoardInput } from "../microbit-board/board-holds";

/** Puts an input of the running `microbit` down or lets it up. */
export function setLiveInput(microbit: MicroBit, input: BoardInput, isDown: boolean): void {
  if (input === "logo") {
    microbit.setLogoTouched(isDown);
  } else {
    microbit.setButtonPressed(input, isDown);
  }
}
