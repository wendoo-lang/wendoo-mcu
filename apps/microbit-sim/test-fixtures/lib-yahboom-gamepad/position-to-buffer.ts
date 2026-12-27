import { encodePosition, Position } from "@lib/wendoo-lang/lib-codal-position";
import { BufferType, Conversion } from "wendoo";

/**
 * Encodes a {@link Position} as the three-byte packet of
 * {@link encodePosition}. Registered as an implicit conversion, so a position fills
 * any Buffer-expected slot - `[radio send [stick position]]` broadcasts the
 * stick with no explicit encode step. Decoding is deliberately not a conversion:
 * an arbitrary buffer is not a position (see the decoder tile).
 */
export default Conversion({
  id: "Ji4ZU6PR5atXFoNr",
  from: Position,
  to: BufferType,
  cost: 2,
  convert(pos: Position): Buffer {
    return encodePosition(pos);
  },
});
