import { Position } from "@lib/wendoo-lang/lib-codal-position";
import { BooleanType, Conversion } from "wendoo";

/**
 * Converts any {@link Position} to true, the centered `(0, 0)` included.
 * Registered as an implicit conversion, so a position tile joins conditions with
 * `and`, `or` and `not`: `[stick][left] and [button][red]`. A position that is
 * absent, as when the stick matches no direction word, counts as false.
 */
export default Conversion({
  id: "HvrUjdnreeIHFDVn",
  from: Position,
  to: BooleanType,
  cost: 3,
  convert(_position: Position): boolean {
    return true;
  },
});
