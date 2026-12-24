import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  BINARY_PROGRAM_FORMAT_VERSION,
  CANONICAL_PROGRAM_DUMP_FORMAT_VERSION,
  OPERAND_SCHEMA,
  type OperandSpec,
} from "@wendoo/core/runtime";
import { shouldWriteGolden } from "../../../wendoo/golden-regeneration";
import { OBSERVABLE_TRACE_FORMAT_VERSION } from "./observable-trace";

// -- Program and trace format parity fixture for the C++ gate -----------------
//
// Emits the reference's program and trace format versions and its operand schema
// as a golden byte table. cpp/test/program-format-parity.test.cpp decodes it and
// checks the C++ constants and kOperandSchema rows against it. The encoding is:
//   magic 'M' 'C' 'F' '1' | varuint binary program format version | varuint
//   canonical dump format version | varuint observable trace format version |
//   varuint opcode count | per opcode, ascending: u8 opcode, u8 operand count,
//   per operand: u8 encoding (0 unsigned, 1 signed), u8 optional (0 or 1)

const FIXTURE = fileURLToPath(new URL("./__fixtures__/program-format-vectors.bin", import.meta.url));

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
}

const schemaRows: ReadonlyArray<readonly [number, readonly OperandSpec[]]> = Object.entries(OPERAND_SCHEMA)
  .map(([op, operands]) => [Number(op), operands] as const)
  .sort(([a], [b]) => a - b);

const writer = new ByteWriter();
writer.u8(0x4d); // 'M'
writer.u8(0x43); // 'C'
writer.u8(0x46); // 'F'
writer.u8(0x31); // '1'
writer.varuint(BINARY_PROGRAM_FORMAT_VERSION);
writer.varuint(CANONICAL_PROGRAM_DUMP_FORMAT_VERSION);
writer.varuint(OBSERVABLE_TRACE_FORMAT_VERSION);
writer.varuint(schemaRows.length);
for (const [op, operands] of schemaRows) {
  writer.u8(op);
  writer.u8(operands.length);
  for (const operand of operands) {
    writer.u8(operand.encoding === "svar" ? 1 : 0);
    writer.u8(operand.optional ? 1 : 0);
  }
}
const fixture = Buffer.from(writer.bytes);

describe("program format parity vectors", () => {
  test("emit a stable golden format table for the C++ gate", () => {
    if (shouldWriteGolden(FIXTURE)) {
      writeFileSync(FIXTURE, fixture);
    }
    const committed = readFileSync(FIXTURE);
    assert.ok(
      committed.equals(fixture),
      `program-format-vectors.bin is stale; delete ${FIXTURE} and re-run to regenerate`
    );
  });
});
