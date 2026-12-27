import { decodePosition, Position } from "@lib/wendoo-lang/lib-codal-position";
import { Actuator, type Context, optional, param } from "wendoo";
import { Movement } from "./movement";

/**
 * Steers the Cutebot from a {@link Position}. The position's `y` axis drives the
 * shared {@link Movement} arbitrator straight ahead and its `x` axis turns it, so
 * a forward-right position becomes a forward drive blended with a rightward turn.
 * Both axes are in the -100..100 movement influence range and pass through
 * unscaled; the arbitrator saturates the combined blend.
 *
 * With no position argument it reads the rule's WHEN result: a buffer is decoded
 * as a position packet ({@link decodePosition}), and any value with a numeric `x`
 * and `y` is the position. With no position from either, it adds no movement.
 */
export default Actuator({
  name: "cutebot steer",
  id: "mwQw6UokYjp3HVBD",
  icon: "./icons/steer.svg",
  docs: "./docs/steer.md",
  args: [optional(param("position", { type: Position, anonymous: true }))],
  onExecute(ctx: Context, args: { position: Position | undefined }): void {
    const result = ctx.getWhenResult();
    const position =
      args.position ?? (Buffer.isBuffer(result) ? decodePosition(result) : (result as Position | undefined));
    if (position && typeof position.x === "number" && typeof position.y === "number") {
      Movement.drive(position.y);
      Movement.turn(position.x);
    }
  },
});
