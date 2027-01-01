import { NumberType, type StructOf, StructType } from "wendoo";

/**
 * A two-axis position value in game convention: `x` is the horizontal axis
 * (right positive), `y` the vertical axis (up positive), both centered and
 * normalized to -100..100.
 *
 * As a `StructType` it is a first-class tile type: a tile may declare it as a
 * `returnType` and take it as a typed argument, `accessors` derives the
 * `[x]` / `[y]` read tiles, and `variables` offers a "create variable of
 * type position" factory tile. Import it as the extension's published surface
 * from `@lib/wendoo-lang/lib-codal-position`.
 */
export const Position = StructType({
  name: "position",
  fields: { x: NumberType, y: NumberType },
  accessors: {
    x: { icon: "./icons/x.svg" },
    y: { icon: "./icons/y.svg" },
  },
  variables: { icon: "./icons/position.svg" },
});

/** A position value: `{ x, y }` in game convention, both -100..100. */
export type Position = StructOf<typeof Position>;

/**
 * First byte of a position packet, discriminating it from all other radio
 * traffic on the group. 0x47 is ASCII 'G'.
 */
const PACKET_MAGIC = 0x47;

/** Byte length of a position packet; a longer buffer is read by its first bytes. */
const PACKET_LENGTH = 3;

/** Added to each axis to carry -100..100 as the byte range 0..200. */
const AXIS_OFFSET = 100;

/** Encodes `position` as the three-byte packet `[0x47, x + 100, y + 100]`. */
export function encodePosition(position: Position): Buffer {
  return Buffer.from([PACKET_MAGIC, position.x + AXIS_OFFSET, position.y + AXIS_OFFSET]);
}

/**
 * Decodes a packet {@link encodePosition} built. Returns undefined for a buffer
 * that is no position packet: too short, or with another first byte.
 */
export function decodePosition(packet: Buffer): Position | undefined {
  if (packet.length() < PACKET_LENGTH || packet.get(0) !== PACKET_MAGIC) {
    return undefined;
  }
  return Position({ x: packet.get(1) - AXIS_OFFSET, y: packet.get(2) - AXIS_OFFSET });
}
