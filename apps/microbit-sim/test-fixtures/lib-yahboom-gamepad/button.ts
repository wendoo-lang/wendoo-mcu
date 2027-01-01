import { type Context, modifier, optional, Sensor } from "wendoo";
import { BUTTON_BLUE_PIN, BUTTON_GREEN_PIN, BUTTON_RED_PIN, BUTTON_YELLOW_PIN, readButtonPressed } from "./stick-read";

/**
 * Reports the four colored buttons: red = B1, green = B2, blue = B3,
 * yellow = B4, each LOW-active. Each optional color word may appear at most
 * once, in any subset; the tile is true while any button whose color is placed
 * is held (`[button][red][blue]` = red or blue). With no word it is true while
 * any button is held.
 *
 * The color words use the shared `modifier.color.*` namespace.
 */
export default Sensor({
  name: "button",
  id: "bt6WY8kcZymPzSAA",
  icon: "./icons/button.svg",
  docs: "./docs/button.md",
  args: [
    optional(modifier("modifier.color.red", { label: "red", icon: "./icons/red.svg" })),
    optional(modifier("modifier.color.green", { label: "green", icon: "./icons/green.svg" })),
    optional(modifier("modifier.color.blue", { label: "blue", icon: "./icons/blue.svg" })),
    optional(modifier("modifier.color.yellow", { label: "yellow", icon: "./icons/yellow.svg" })),
  ],
  onExecute(
    ctx: Context,
    args: {
      red: number | undefined;
      green: number | undefined;
      blue: number | undefined;
      yellow: number | undefined;
    }
  ): boolean {
    const redHeld = readButtonPressed(ctx, BUTTON_RED_PIN);
    const greenHeld = readButtonPressed(ctx, BUTTON_GREEN_PIN);
    const blueHeld = readButtonPressed(ctx, BUTTON_BLUE_PIN);
    const yellowHeld = readButtonPressed(ctx, BUTTON_YELLOW_PIN);
    if (args.red === undefined && args.green === undefined && args.blue === undefined && args.yellow === undefined) {
      return redHeld || greenHeld || blueHeld || yellowHeld;
    }
    if (args.red && redHeld) {
      return true;
    }
    if (args.green && greenHeld) {
      return true;
    }
    if (args.blue && blueHeld) {
      return true;
    }
    if (args.yellow && yellowHeld) {
      return true;
    }
    return false;
  },
});
