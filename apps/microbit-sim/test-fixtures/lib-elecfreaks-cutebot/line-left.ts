import { type Context, choice, modifier, optional, Sensor } from "wendoo";
import { CutebotLine } from "./line-sensor";

/**
 * Reports the Cutebot left line sensor. A mutually-exclusive modifier selects
 * what it reports; with no modifier it reports "on":
 * - "found": true for the one think the sensor crossed onto the line.
 * - "lost": true for the one think the sensor crossed off the line.
 * - "on": true while the sensor is over the line.
 */
export default Sensor({
  name: "cutebot line (left)",
  id: "aUEHmYVTGTY0ko0f",
  icon: "./icons/line-left.svg",
  docs: "./docs/line-left.md",
  args: [
    // Modifiers use the shared "modifier.cutebot-line" namespace, matched by the
    // right line sensor so the same modifier is valid on either.
    optional(
      choice(
        modifier("modifier.cutebot-line.found", { label: "found" }),
        modifier("modifier.cutebot-line.lost", { label: "lost" }),
        modifier("modifier.cutebot-line.on", { label: "on" })
      )
    ),
  ],
  onExecute(
    ctx: Context,
    args: {
      found: number | undefined;
      lost: number | undefined;
      on: number | undefined;
    }
  ): boolean {
    if (args.found) {
      return CutebotLine.leftFound();
    }
    if (args.lost) {
      return CutebotLine.leftLost();
    }
    return CutebotLine.left();
  },
});
