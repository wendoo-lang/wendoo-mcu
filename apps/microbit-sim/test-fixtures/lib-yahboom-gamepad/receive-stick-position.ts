import { decodePosition, Position } from "@lib/wendoo-lang/lib-codal-position";
import { type Context, Sensor } from "wendoo";

/** Sequence number of the last radio packet this tile has read. */
let lastSeq = 0;

/**
 * Receives a stick position sent over radio. Each evaluation reads every packet
 * that arrived since the last one and returns the newest that decodes as a
 * {@link Position} (`x` right-positive, `y` up-positive, both -100..100).
 * Returns null, so the WHEN does not fire, when none has arrived; packets of any
 * other kind are skipped. A centered stick is a received position and fires.
 * Entering the page skips packets that arrived before it.
 */
export default Sensor({
  name: "receive stick position",
  id: "tojMWwFmS0eDjcpH",
  icon: "./icons/receive-stick-position.svg",
  docs: "./docs/receive-stick-position.md",
  returnType: Position,
  headOnly: true,
  presenceGated: true,
  onPageEntered(ctx: Context): void {
    lastSeq = ctx.microbit.radio.currentSeq();
  },
  onExecute(ctx: Context): Position | null {
    let newest: Position | undefined;
    for (const packet of ctx.microbit.radio.receive(lastSeq)) {
      lastSeq = packet.seq;
      newest = decodePosition(packet.buffer) ?? newest;
    }
    return newest ?? null;
  },
});
