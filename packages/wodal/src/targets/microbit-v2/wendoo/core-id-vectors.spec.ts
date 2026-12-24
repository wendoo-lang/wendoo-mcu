import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { CoreFuncId, CoreHostActions, CoreTypeAtomId } from "@wendoo/core/runtime";
import { shouldWriteGolden } from "../../../wendoo/golden-regeneration";

// -- Core id parity fixture for the C++ gate ----------------------------------
//
// Emits the name and number of every CoreFuncId and CoreTypeAtomId member, and
// the name and action id of every CoreHostActions record.
// cpp/test/core-id-parity.test.cpp decodes it and checks the C++ mirrors against
// it. The encoding is:
//   magic 'M' 'C' 'I' '1' | the CoreFuncId table | the CoreTypeAtomId table |
//   the CoreHostActions table
//   table: varuint member count | per member, ascending id: varuint id |
//   varuint name byte length | name bytes (UTF-8)

const FIXTURE = fileURLToPath(new URL("./__fixtures__/core-id-vectors.bin", import.meta.url));

class ByteWriter {
  readonly bytes: number[] = [];
  u8(b: number): void {
    this.bytes.push(b & 0xff);
  }
  varuint(n: number): void {
    let v = n >>> 0;
    while (v >= 0x80) {
      this.u8((v & 0x7f) | 0x80);
      v >>>= 7;
    }
    this.u8(v);
  }
  text(s: string): void {
    const encoded = Buffer.from(s, "utf8");
    this.varuint(encoded.length);
    this.bytes.push(...encoded);
  }
}

/** The members of a numeric enum, ascending by value. A numeric enum object also holds its reverse mapping. */
function enumMembers(numericEnum: Record<string, string | number>): ReadonlyArray<readonly [string, number]> {
  return Object.entries(numericEnum)
    .filter((entry): entry is [string, number] => typeof entry[1] === "number")
    .sort(([, a], [, b]) => a - b);
}

/** The name and action id of every core host action, ascending by action id. */
const hostActionIds = Object.entries(CoreHostActions)
  .map(([name, ids]) => [name, ids.actionId] as const)
  .sort(([, a], [, b]) => a - b);

const writer = new ByteWriter();
writer.u8(0x4d); // 'M'
writer.u8(0x43); // 'C'
writer.u8(0x49); // 'I'
writer.u8(0x31); // '1'
for (const members of [enumMembers(CoreFuncId), enumMembers(CoreTypeAtomId), hostActionIds]) {
  writer.varuint(members.length);
  for (const [name, id] of members) {
    writer.varuint(id);
    writer.text(name);
  }
}
const fixture = Buffer.from(writer.bytes);

describe("core id parity vectors", () => {
  test("emit a stable golden id table for the C++ gate", () => {
    if (shouldWriteGolden(FIXTURE)) {
      writeFileSync(FIXTURE, fixture);
    }
    const committed = readFileSync(FIXTURE);
    assert.ok(committed.equals(fixture), `core-id-vectors.bin is stale; delete ${FIXTURE} and re-run to regenerate`);
  });
});
