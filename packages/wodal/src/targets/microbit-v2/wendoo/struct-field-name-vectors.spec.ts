import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { NativeType, type StructTypeDef } from "@wendoo/core/app";
import { shouldWriteGolden } from "../../../wendoo/golden-regeneration";
import { createMicroBitV2Environment } from "./environment";

// -- Struct field name parity fixture for the C++ gate ------------------------
//
// Emits the name and field id of every field of every struct type the micro:bit
// environment registers with a type-atom id, core `Context` included.
// cpp/test/struct-field-name-parity.test.cpp decodes it and checks the C++ field
// tables against it. The encoding is:
//   magic 'M' 'S' 'F' '1' | varuint type count | per type, ascending atom id:
//   varuint atom id | varuint field count | per field, ascending field id:
//   varuint field id | varuint name byte length | name bytes (UTF-8)

const FIXTURE = fileURLToPath(new URL("./__fixtures__/struct-field-name-vectors.bin", import.meta.url));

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

interface StructFieldRows {
  readonly atomId: number;
  readonly fields: ReadonlyArray<{ readonly name: string; readonly fieldIndex: number }>;
}

const structTypes: StructFieldRows[] = [];
for (const [, def] of createMicroBitV2Environment().brainServices.runtime.types.entries()) {
  if (def.coreType !== NativeType.Struct || def.atomId === undefined) {
    continue;
  }
  const fields = (def as StructTypeDef).fields.toArray();
  structTypes.push({ atomId: def.atomId, fields: [...fields].sort((a, b) => a.fieldIndex - b.fieldIndex) });
}
structTypes.sort((a, b) => a.atomId - b.atomId);

const writer = new ByteWriter();
writer.u8(0x4d); // 'M'
writer.u8(0x53); // 'S'
writer.u8(0x46); // 'F'
writer.u8(0x31); // '1'
writer.varuint(structTypes.length);
for (const { atomId, fields } of structTypes) {
  writer.varuint(atomId);
  writer.varuint(fields.length);
  for (const field of fields) {
    writer.varuint(field.fieldIndex);
    writer.text(field.name);
  }
}
const fixture = Buffer.from(writer.bytes);

describe("struct field name parity vectors", () => {
  test("emit a stable golden field table for the C++ gate", () => {
    if (shouldWriteGolden(FIXTURE)) {
      writeFileSync(FIXTURE, fixture);
    }
    const committed = readFileSync(FIXTURE);
    assert.ok(
      committed.equals(fixture),
      `struct-field-name-vectors.bin is stale; delete ${FIXTURE} and re-run to regenerate`
    );
  });
});
