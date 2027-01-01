import { Position } from "@lib/wendoo-lang/lib-codal-position";
import { type Context, Shaper } from "wendoo";

/**
 * Passes a {@link Position} along while it is away from center, and returns
 * undefined at `(0, 0)`, so a WHEN fires only while the stick is pushed
 * (`[stick][pushed]`). Any reading outside the stick's dead zone counts, in any
 * direction. It reads a received position the same way.
 */
export default Shaper({
  name: "pushed",
  id: "Kcca4U2rHqLmWkqF",
  icon: "./icons/pushed.svg",
  docs: "./docs/pushed.md",
  input: Position,
  output: Position,
  onSignal(_ctx: Context, position: Position): Position | undefined {
    return position.x !== 0 || position.y !== 0 ? position : undefined;
  },
});
