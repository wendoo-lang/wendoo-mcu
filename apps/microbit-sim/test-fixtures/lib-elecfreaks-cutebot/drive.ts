import { decodePosition, Position } from "@lib/wendoo-lang/lib-codal-position";
import { Actuator, type Context, choice, modifier, optional, param, repeated } from "wendoo";
import { Movement, rateFromWords } from "./movement";

/**
 * Drives the Cutebot by adding an influence to the shared {@link Movement}
 * arbitrator: toward a {@link Position} where there is one, else straight.
 *
 * The position is the one in the slot, else the rule's WHEN result: a buffer is
 * decoded as a position packet ({@link decodePosition}), and any value with a
 * numeric `x` and `y` is a position. Its `y` axis drives straight and its `x`
 * axis turns, each in the -100..100 movement influence range. A buffer that is
 * no position packet adds no movement.
 *
 * With no position, or with a direction word, the tile drives both wheels at
 * the rate: forward, or in reverse with `backward`. Up to three `slowly` or
 * `quickly` words step the rate down or up the ladder; with a position they
 * scale it by the same steps, and the arbitrator saturates the blend. A rule
 * keeps the robot driving by firing every think; when no movement rule fires,
 * the robot stops, a little later after a position than after a plain drive.
 */
export default Actuator({
  name: "cutebot drive",
  id: "zClgsu5drwdekq7r",
  icon: "./icons/drive.svg",
  docs: "./docs/drive.md",
  args: [
    // Rate words use the shared "modifier.speed" namespace, matched by the
    // turn and pivot tiles so a rate word is valid on any movement tile.
    optional(
      choice(
        repeated(modifier("modifier.speed.slowly", { label: "slowly", icon: "./icons/slowly.svg" }), {
          min: 1,
          max: 3,
        }),
        repeated(modifier("modifier.speed.quickly", { label: "quickly", icon: "./icons/quickly.svg" }), {
          min: 1,
          max: 3,
        })
      )
    ),
    optional(
      choice(
        modifier("modifier.direction.forward", { label: "forward", icon: "./icons/forward.svg" }),
        modifier("modifier.direction.backward", { label: "backward", icon: "./icons/backward.svg" }),
        param("position", { type: Position, anonymous: true })
      )
    ),
  ],
  onExecute(
    ctx: Context,
    args: {
      slowly: number | undefined;
      quickly: number | undefined;
      forward: number | undefined;
      backward: number | undefined;
      position: Position | undefined;
    }
  ): void {
    const slowly = args.slowly ? args.slowly : 0;
    const quickly = args.quickly ? args.quickly : 0;
    const rate = rateFromWords(slowly, quickly);
    if (args.forward || args.backward) {
      Movement.drive(args.backward ? -rate : rate);
      return;
    }
    const result = ctx.getWhenResult();
    const isPacket = Buffer.isBuffer(result);
    const position = args.position ?? (isPacket ? decodePosition(result) : (result as Position | undefined));
    if (position && typeof position.x === "number" && typeof position.y === "number") {
      const scale = rate / rateFromWords(0, 0);
      Movement.follow(position.x * scale, position.y * scale);
    } else if (!isPacket) {
      Movement.drive(rate);
    }
  },
});
