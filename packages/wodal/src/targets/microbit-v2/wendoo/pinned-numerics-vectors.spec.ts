import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { List } from "@wendoo/core";
import {
  CoreFuncId,
  type ExecutionContext,
  mkNumberValue,
  mkStringValue,
  NativeType,
  NIL_VALUE,
  type Value,
} from "@wendoo/core/runtime";
import { shouldWriteGolden } from "../../../wendoo/golden-regeneration";
import { createMicroBitV2Environment } from "./environment";

// -- Golden value-vector emitter for the C++ pinned-numerics parity gate ------
//
// Dumps a golden input->output byte table for the pinned single-precision
// numeric bodies (the transcendentals, the number->string formatter, and the
// string->number parser), run through the microbit-v2 device environment so
// numbers are at the device's f32 profile. cpp/test/pinned-numerics-parity.test.cpp
// decodes each record's inputs, runs the C++ body, and byte-compares its encoded
// output to the committed expected bytes. The encoding is content-only and at the
// profile precision (f32), shared with the 6c host-function vector format:
//   0x01 nil | 0x02 bool b | 0x03 number <f32 LE bits> | 0x04 string <ulen><bytes>
// Numbers round to f32 (Math.fround); NaN is canonicalized to 0x7fc00000 so the
// gate is sign/payload-insensitive for NaN results.

const FIXTURE = fileURLToPath(new URL("./__fixtures__/pinned-numerics-vectors.bin", import.meta.url));

const services = createMicroBitV2Environment().brainServices;
const ctx: ExecutionContext = {
  services: services as unknown as ExecutionContext["services"],
  getVariableBySlot: () => NIL_VALUE,
  setVariableBySlot: () => {},
  getSystemVarBySlot: () => NIL_VALUE,
  setSystemVarBySlot: () => {},
  time: 0,
  dt: 0,
  currentTick: 0,
};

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
  number(v: number): void {
    this.u8(0x03);
    const dv = new DataView(new ArrayBuffer(4));
    if (Number.isNaN(v)) {
      dv.setUint32(0, 0x7fc00000, true);
    } else {
      dv.setFloat32(0, Math.fround(v), true);
    }
    for (let i = 0; i < 4; i++) {
      this.u8(dv.getUint8(i));
    }
  }
  str(s: string): void {
    this.u8(0x04);
    const buf = Buffer.from(s, "utf8");
    this.varuint(buf.length);
    for (const b of buf) {
      this.u8(b);
    }
  }
  value(v: Value): void {
    switch (v.t) {
      case NativeType.Nil:
        this.u8(0x01);
        return;
      case NativeType.Boolean:
        this.u8(0x02);
        this.u8(v.v ? 1 : 0);
        return;
      case NativeType.Number:
        this.number(v.v);
        return;
      case NativeType.String:
        this.str(v.v);
        return;
      default:
        throw new Error(`vector encoder: unsupported value tag ${String(v.t)}`);
    }
  }
}

const writer = new ByteWriter();
let recordCount = 0;

/** Runs a registered sync body and appends its input->output record. */
function emit(id: number, args: Value[]): void {
  const entry = services.runtime.functions.getSyncById(id);
  assert.ok(entry, `no sync host function registered for id ${id}`);
  const out = entry.fn.exec(ctx, List.from(args));
  recordCount++;
  writer.varuint(id);
  writer.varuint(args.length);
  for (const arg of args) {
    writer.value(arg);
  }
  writer.value(out);
}

/** Interprets a 32-bit pattern as an IEEE binary32 value. */
function f32(bits: number): number {
  const dv = new DataView(new ArrayBuffer(4));
  dv.setUint32(0, bits >>> 0, true);
  return dv.getFloat32(0, true);
}

function num(x: number): Value {
  return mkNumberValue(Math.fround(x));
}

// Curated single-argument inputs covering reduction branches, domain edges,
// zeros (both signs), subnormals, the f32 extremes, and the non-finite cases.
const CURATED: number[] = [
  0,
  -0,
  1,
  -1,
  0.5,
  -0.5,
  0.25,
  0.1,
  0.7,
  0.9,
  0.99,
  0.9999,
  1.0001,
  2,
  -2,
  2.5,
  3,
  -3,
  10,
  -10,
  100,
  1000,
  1e6,
  1e7,
  16777216,
  0.0001,
  1e-5,
  1e-8,
  0.4142135,
  2.4142137,
  Math.PI / 4,
  Math.PI / 2,
  Math.PI,
  2 * Math.PI,
  8192.5,
  12345.678,
  -12345.678,
  1 / 3,
  Math.LN2,
  Math.E,
  f32(0x00000001),
  f32(0x007fffff),
  f32(0x00800000),
  f32(0x7f7fffff),
  f32(0xff7fffff),
  Number.NaN,
  Number.POSITIVE_INFINITY,
  Number.NEGATIVE_INFINITY,
];

// A deterministic pseudo-random sweep of bit patterns interpreted as f32, so the
// committed fixture covers a wide spread without depending on host randomness.
function lcgInputs(count: number): number[] {
  let state = 0x12345678 >>> 0;
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    out.push(f32(state));
  }
  return out;
}

const SINGLE_ARG_INPUTS = [...CURATED, ...lcgInputs(160)];
const SINGLE_ARG_IDS = [
  CoreFuncId.MathSin,
  CoreFuncId.MathCos,
  CoreFuncId.MathTan,
  CoreFuncId.MathAsin,
  CoreFuncId.MathAcos,
  CoreFuncId.MathAtan,
  CoreFuncId.MathExp,
  CoreFuncId.MathLog,
];
for (const x of SINGLE_ARG_INPUTS) {
  for (const id of SINGLE_ARG_IDS) {
    emit(id, [num(x)]);
  }
}

// Two-argument transcendentals: atan2 and the two power ids (MathPow passes a
// NaN result through, OpPowerNumber maps NaN/bad operands to nil).
const PAIR_INPUTS: Array<[number, number]> = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
  [0, 1],
  [0, -1],
  [1, 0],
  [-1, 0],
  [0, 0],
  [-0, 0],
  [0, -0],
  [3, 4],
  [-3, 4],
  [3, -4],
  [-3, -4],
  [2, 10],
  [10, 2],
  [2, 0.5],
  [2, -0.5],
  [2, 3],
  [-2, 3],
  [-2, 2],
  [-2, 0.5],
  [9, 0.5],
  [4, -2],
  [0.5, 2],
  [10, -3],
  [1.5, 1.5],
  [2, 30],
  [2, -30],
  [100, 0],
  [5, 1],
  [-5, 3],
  [0, 0.5],
  [-0, -1],
  [1.0001, 1000],
  [Number.NaN, 1],
  [1, Number.NaN],
  [Number.POSITIVE_INFINITY, 2],
  [2, Number.POSITIVE_INFINITY],
  [Number.NEGATIVE_INFINITY, 3],
  [3, Number.NEGATIVE_INFINITY],
  [-1, Number.POSITIVE_INFINITY],
];
for (const [y, x] of PAIR_INPUTS) {
  emit(CoreFuncId.MathAtan2, [num(y), num(x)]);
}
for (const [b, e] of PAIR_INPUTS) {
  emit(CoreFuncId.MathPow, [num(b), num(e)]);
  emit(CoreFuncId.OpPowerNumber, [num(b), num(e)]);
}

// number -> string (shortest-round-trip f32 in the ECMAScript String grammar).
const FORMAT_INPUTS = [...CURATED, 1e21, 1e-7, 1e20, 123456.7, 0.000001, 1234567, 12345678, ...lcgInputs(120)];
for (const x of FORMAT_INPUTS) {
  emit(CoreFuncId.ConvNumberToString, [num(x)]);
}

/** The dyadic rational `units * 2^exponent`. */
interface Dyadic {
  units: bigint;
  exponent: number;
}

/** Exact decimal form of `value` as an integer digit string and a power of ten. */
function exactDecimal(value: Dyadic): { digits: bigint; exponent: number } {
  if (value.exponent >= 0) {
    return { digits: value.units << BigInt(value.exponent), exponent: 0 };
  }
  return { digits: value.units * 5n ** BigInt(-value.exponent), exponent: value.exponent };
}

/** Decimal strings exactly at, barely above, and barely below `value`. */
function stringsAround(value: Dyadic): string[] {
  const { digits, exponent } = exactDecimal(value);
  return [
    `${digits}e${exponent}`,
    `${digits}.${"0".repeat(300)}1e${exponent}`,
    `${digits - 1n}.${"9".repeat(300)}e${exponent}`,
  ];
}

/** The two binary64 rounding boundaries adjacent to `value`, itself a binary64 value. */
function adjacentBinary64Midpoints(value: Dyadic): Dyadic[] {
  const lowBit = value.units.toString(2).length - 54;
  // The binary64 spacing halves below a power of two, so its lower boundary is half as far away.
  const isPowerOfTwo = (value.units & (value.units - 1n)) === 0n;
  const scaled = value.units << BigInt(1 - lowBit);
  const exponent = value.exponent + lowBit - 1;
  return [
    { units: scaled - (isPowerOfTwo ? 1n : 2n), exponent },
    { units: scaled + 2n, exponent },
  ];
}

/** The midpoint between the finite binary32 value with pattern `bits` and the next one up. */
function binary32MidpointAbove(bits: number): Dyadic {
  const biasedExponent = bits >>> 23;
  const fraction = bits & 0x7fffff;
  const significand = biasedExponent === 0 ? fraction : fraction | 0x800000;
  return { units: BigInt(2 * significand + 1), exponent: Math.max(biasedExponent, 1) - 151 };
}

const BINARY32_MIDPOINTS = [
  0x7f7ffffe, // the two largest finite values
  0x7f7fffff, // the largest finite value and 2^128
  0x3f7fffff, // just below 1
  0x3f800000, // just above 1
  0x4b800000, // just above 2^24
  0x3dcccccd, // just above 0.1
  0x2edbe6ff, // just above 1e-10
  0x00800000, // the two smallest normals
  0x007fffff, // the largest subnormal and the smallest normal
  0x00400000, // two mid-range subnormals
  0x00000001, // the two smallest subnormals
  0x00000000, // zero and the smallest subnormal
].map(binary32MidpointAbove);

// string -> number (parseFloat grammar, partial parse, no hex, NaN -> 0).
const PARSE_INPUTS = [
  "0",
  "-0",
  "1",
  "-1",
  "3.14",
  "  -3.14",
  "0.1",
  ".5",
  "5.",
  "1e3",
  "1e+5",
  "1e-7",
  "1.5e2",
  "12.5abc",
  "0x10",
  "1e",
  "1e+",
  "",
  "abc",
  "+",
  ".",
  "+.e3",
  "-",
  "Infinity",
  "-Infinity",
  "Infinity7",
  "  +Infinity",
  "1e39",
  "1e-46",
  "3.4028236e38",
  "1.0000001",
  "100",
  "1000000",
  "1e21",
  "0.0000001",
  "  42  ",
  "007",
  "3.",
  ".25",
  "2.5",
  "0.5",
  "1.5",
  "9007199254740993",
  "1.7976931348623157e308",
  "5e-324",
  "340282350000000000000000000000000000000",
  ...BINARY32_MIDPOINTS.flatMap((midpoint) => adjacentBinary64Midpoints(midpoint).flatMap(stringsAround)),
  ...BINARY32_MIDPOINTS.map((midpoint) => stringsAround(midpoint)[0]),
  // Magnitudes around which the C++ parser resolves to infinity or zero directly.
  "9.99999e39",
  "1e40",
  "1.00001e40",
  "9.99999e-48",
  "1e-47",
  "1.00001e-47",
  // Long digit runs and leading zeros.
  `${"1234567890".repeat(39)}1234567891e-390`,
  `0.${"0".repeat(300)}123e310`,
  `${"0".repeat(300)}7`,
  "9".repeat(250),
];
for (const s of PARSE_INPUTS) {
  emit(CoreFuncId.ConvStringToNumber, [mkStringValue(s)]);
}

// -- Serialize ---------------------------------------------------------------
const header = new ByteWriter();
header.u8(0x4d); // 'M'
header.u8(0x43); // 'C'
header.u8(0x56); // 'V'
header.u8(0x31); // '1'
header.varuint(recordCount);
const fixture = Buffer.from([...header.bytes, ...writer.bytes]);

describe("pinned numeric parity vectors", () => {
  test("emit a stable golden input->output table for the C++ gate", () => {
    if (shouldWriteGolden(FIXTURE)) {
      writeFileSync(FIXTURE, fixture);
    }
    const committed = readFileSync(FIXTURE);
    assert.ok(
      committed.equals(fixture),
      `pinned-numerics-vectors.bin is stale; delete ${FIXTURE} and re-run to regenerate`
    );
  });
});
