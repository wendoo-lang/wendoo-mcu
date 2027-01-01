import { Position } from "@lib/wendoo-lang/lib-codal-position";
import { type Context, modifier, optional, Sensor } from "wendoo";
import {
  DIRECTION_DOWN,
  DIRECTION_LEFT,
  DIRECTION_RIGHT,
  DIRECTION_UP,
  readStickDirection,
  readStickX,
  readStickY,
} from "./stick-read";

/**
 * Reads the thumb stick as a {@link Position} (`x` right-positive, `y`
 * up-positive, both -100..100), sampled fresh on each evaluation.
 *
 * With no direction word it always returns the position, `(0, 0)` at rest. Each
 * optional direction word may appear at most once, in any subset; the tile then
 * returns the position only while the stick's direction matches a word placed
 * (`[stick][up][left]` = up or left), and null otherwise, so a WHEN does not
 * fire. A pressed stick has no direction and matches no word.
 *
 * The direction words use the shared `modifier.direction.*` namespace.
 */
export default Sensor({
  name: "stick",
  id: "qyPhWctORp9bXYAc",
  icon: "./icons/stick.svg",
  docs: "./docs/stick.md",
  returnType: Position,
  args: [
    optional(modifier("modifier.direction.up", { label: "up", icon: "./icons/up.svg" })),
    optional(modifier("modifier.direction.down", { label: "down", icon: "./icons/down.svg" })),
    optional(modifier("modifier.direction.left", { label: "left", icon: "./icons/left.svg" })),
    optional(modifier("modifier.direction.right", { label: "right", icon: "./icons/right.svg" })),
  ],
  onExecute(
    ctx: Context,
    args: {
      up: number | undefined;
      down: number | undefined;
      left: number | undefined;
      right: number | undefined;
    }
  ): Position | null {
    if (args.up || args.down || args.left || args.right) {
      const direction = readStickDirection(ctx);
      const matches =
        (args.up && direction === DIRECTION_UP) ||
        (args.down && direction === DIRECTION_DOWN) ||
        (args.left && direction === DIRECTION_LEFT) ||
        (args.right && direction === DIRECTION_RIGHT);
      if (!matches) {
        return null;
      }
    }
    return Position({ x: readStickX(ctx), y: readStickY(ctx) });
  },
});
