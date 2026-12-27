import { decodePosition, Position } from "@lib/wendoo-lang/lib-codal-position";
import { BufferType, type Context, Sensor } from "wendoo";

/**
 * Decodes the received gamepad state packet - the enclosing WHEN's captured
 * value, read with `ctx.getWhenResult()` - into a {@link Position} and returns
 * it inline, so under a `radio receive buffer` rule it decodes the received
 * bytes with no wiring. It is total: a valid packet (magic byte present, at
 * least three bytes) decodes to `{ x, y }`; anything else - no packet, wrong
 * magic, too short - returns the centered position `(0, 0)`, the idle-stick
 * value, never nil. Read the fields through the accessor tiles. It takes no
 * argument.
 */
export default Sensor({
  name: "decoded stick position",
  id: "jnQW2Oaatx2xRjLb",
  icon: "./icons/decoded-stick-position.svg",
  docs: "./docs/decoded-stick-position.md",
  returnType: Position,
  consumesWhenResult: BufferType,
  onExecute(ctx: Context): Position {
    const packet = ctx.getWhenResult();
    const decoded = Buffer.isBuffer(packet) ? decodePosition(packet) : undefined;
    return decoded ?? Position({ x: 0, y: 0 });
  },
});
