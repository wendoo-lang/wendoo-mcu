/**
 * Golden observable trace for a shaper written in TypeScript. The shaper is bit
 * to bit and passes every second rising edge of the signal it reads, keeping its
 * count of edges per call site. One page places it twice: after button A,
 * lighting pixel (0,0), and after button B, lighting pixel (1,0). The schedule
 * interleaves presses of the two buttons, so the trace shows each placement
 * counting its own button's presses.
 *
 * The JSON, binary, and rendered trace are pinned beside this spec as a
 * cross-VM conformance fixture: the C++ VM parity test
 * (cpp/test/trace-parity.test.cpp) loads the same binary, replays the same
 * schedule, and byte-compares the trace.
 */

import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  CoreTypeIds,
  mkActuatorTileId,
  mkParameterTileId,
  mkSensorTileId,
  type WendooEnvironment,
} from "@wendoo/core/app";
import type { IBrainTileDef } from "@wendoo/core/brain";
import { BrainDef, type BrainPageDef } from "@wendoo/core/brain/model";
import { type LinkedBrainProgram, linkedBrainProgramToJson } from "@wendoo/core/runtime";
import { type AmbientFile, buildCompiledActionBundle, UserTileProject } from "@wendoo/ts-compiler";
import { TEST_PROJECT_NAMESPACE } from "@wendoo/ts-compiler/testing";
import { buildWodalProgramImage } from "../../../wendoo/build-kernel";
import { getWodalDeviceProfile, WodalDeviceProfileId } from "../../../wendoo/device-profile";
import { shouldWriteGolden } from "../../../wendoo/golden-regeneration";
import { serializeWodalProgramImageJson, type WodalProgramImage } from "../../../wendoo/program-image";
import { parseWodalProgramImageBytes, wodalProgramBytes } from "../../../wendoo/program-image-binary";
import { MicroBit } from "../microbit";
import { createMicroBitV2Environment } from "./environment";
import { ObservableTraceWriter, observableTraceVmEvents } from "./observable-trace";
import { WodalMicroBitRuntime } from "./runtime";
import { MicroBitV2HostActions, WodalMicroBitV2ParameterId } from "./tile-ids";

const BASE = "user-shaper";
const JSON_PATH = fileURLToPath(new URL(`./__fixtures__/${BASE}.mcprogram`, import.meta.url));
const BIN_PATH = fileURLToPath(new URL(`./__fixtures__/${BASE}.mcprogram.bin`, import.meta.url));
const TRACE_PATH = fileURLToPath(new URL(`./__fixtures__/${BASE}.ticks.trace`, import.meta.url));

const SHAPER_SOURCE = `import { Shaper } from "wendoo";

let previous = false;
let edges = 0;

export default Shaper({
  name: "every second",
  onSignal(ctx, signal) {
    const rising = signal && !previous;
    previous = signal;
    if (!rising) return false;
    edges = edges + 1;
    return edges % 2 === 0;
  },
});
`;

/** Milliseconds advanced per scheduled think. */
const TICK_ADVANCE_MS = 16;

/** One scheduled think: button levels applied before the time advance. */
interface ScheduleStep {
  /** When present, button A is set to this level before the advance. */
  readonly a?: boolean;

  /** When present, button B is set to this level before the advance. */
  readonly b?: boolean;
}

/** Button A goes down on thinks 2, 4, 6 and 8; button B on thinks 3 and 7. */
const SCHEDULE: readonly ScheduleStep[] = [
  {},
  { a: true },
  { a: false, b: true },
  { a: true, b: false },
  { a: false },
  { a: true },
  { a: false, b: true },
  { a: true, b: false },
  { a: false },
];

function readText(relativePath: string): string {
  return readFileSync(fileURLToPath(new URL(relativePath, import.meta.url)), "utf8");
}

function wodalAmbientFiles(): readonly AmbientFile[] {
  return [
    {
      path: "wendoo.core.d.ts",
      content: readText("../../../../../../external/wendoo-lang/packages/core/lib/wendoo.core.d.ts"),
    },
    { path: "wendoo.codal.d.ts", content: readText("../../../../lib/wendoo.codal.d.ts") },
    {
      path: "wendoo.microbit-v2.d.ts",
      content: readText("../../../../targets/microbit-v2/lib/wendoo.microbit-v2.d.ts"),
    },
  ];
}

function tile(env: WendooEnvironment, tileId: string): IBrainTileDef {
  const found = env.brainServices.edit.tiles.get(tileId);
  assert.ok(found, `tile ${tileId} should be registered`);
  return found;
}

/** Compiles the shaper, installs it, and builds the two-rule brain that places it twice. */
function buildImage(env: WendooEnvironment): WodalProgramImage<LinkedBrainProgram> {
  const project = new UserTileProject({
    projectNamespace: TEST_PROJECT_NAMESPACE,
    ambientFiles: wodalAmbientFiles(),
    services: env.brainServices,
  });
  project.setFiles(new Map([["every-second.ts", SHAPER_SOURCE]]));
  const compileResult = project.compileAll();
  assert.equal(
    compileResult.tsErrors.size,
    0,
    `Unexpected TypeScript diagnostics: ${JSON.stringify([...compileResult.tsErrors])}`
  );
  const bundle = buildCompiledActionBundle(compileResult, { services: env.brainServices });
  assert.ok(bundle);
  env.replaceActionBundle(bundle);
  const shaper = bundle.tiles.find((candidate) => candidate.kind === "shaper");
  assert.ok(shaper, "the bundle should carry the shaper's tile");

  const brainDef = BrainDef.emptyBrainDef(env.brainServices, `${BASE} brain`);
  const page = brainDef.pages().get(0)! as BrainPageDef;
  const setPixel = tile(env, mkActuatorTileId(MicroBitV2HostActions.DisplaySetPixel.key));

  const ruleA = page.children().get(0)!;
  ruleA.when().appendTile(tile(env, mkSensorTileId(MicroBitV2HostActions.ButtonA.key)));
  ruleA.when().appendTile(shaper);
  ruleA.do().appendTile(setPixel);

  const ruleB = page.appendNewRule();
  ruleB.when().appendTile(tile(env, mkSensorTileId(MicroBitV2HostActions.ButtonB.key)));
  ruleB.when().appendTile(shaper);
  ruleB.do().appendTile(setPixel);
  ruleB.do().appendTile(tile(env, mkParameterTileId(WodalMicroBitV2ParameterId.X)));
  ruleB
    .do()
    .appendTile(env.brainServices.edit.tileBuilder.createLiteralTileDef(brainDef.catalog(), CoreTypeIds.Number, 1, {}));

  const built = buildWodalProgramImage({
    brainDef,
    environment: env,
    deviceProfile: getWodalDeviceProfile(WodalDeviceProfileId.MICROBIT_V2),
  });
  if (!built.ok) {
    assert.fail(`expected a successful build: ${JSON.stringify(built.errors)}`);
  }
  return built.image;
}

/** Writes the JSON `.mcprogram` golden if missing, freezing the brain's generated id. */
function ensureJsonGolden(): void {
  if (existsSync(JSON_PATH)) {
    return;
  }
  const env = createMicroBitV2Environment();
  const image = buildImage(env);
  writeFileSync(
    JSON_PATH,
    serializeWodalProgramImageJson({ ...image, program: linkedBrainProgramToJson(image.program) })
  );
}

/** Runs the committed binary over the schedule, returning the rendered trace and each think's pixel writes. */
function runTrace(bin: Uint8Array): { trace: string; pixels: string[][] } {
  const environment = createMicroBitV2Environment();
  const profile = getWodalDeviceProfile(WodalDeviceProfileId.MICROBIT_V2);
  const decoded = parseWodalProgramImageBytes(
    bin,
    WodalDeviceProfileId.MICROBIT_V2,
    environment.brainServices.runtime.types
  );
  const writer = new ObservableTraceWriter({
    profileId: profile.numericProfileId,
    precision: profile.numberPrecision,
  });
  const pixels: string[][] = SCHEDULE.map(() => []);
  let think = 0;

  const microbit = new MicroBit();
  const deviceSetPixelValue = microbit.display.setPixelValue.bind(microbit.display);
  microbit.display.setPixelValue = (x, y, brightness) => {
    writer.displaySetPixel(x, y, brightness);
    pixels[think]!.push(`${x},${y}`);
    deviceSetPixelValue(x, y, brightness);
  };

  const vmEvents = observableTraceVmEvents(writer);
  const runtime = new WodalMicroBitRuntime({ environment, microbit, vmEvents });
  assert.deepEqual(runtime.loadWodalProgramImage(profile.createProgramImage(decoded.program)), { ok: true });

  let lastThinkTimeMs = 0;
  for (const [index, step] of SCHEDULE.entries()) {
    think = index;
    if (step.a !== undefined) {
      microbit.setButtonPressed("A", step.a);
    }
    if (step.b !== undefined) {
      microbit.setButtonPressed("B", step.b);
    }
    const timeMs = lastThinkTimeMs + TICK_ADVANCE_MS;
    writer.tick(index + 1, timeMs, lastThinkTimeMs === 0 ? 0 : timeMs - lastThinkTimeMs);
    runtime.tick(TICK_ADVANCE_MS);
    lastThinkTimeMs = timeMs;
  }
  return { trace: writer.render(), pixels };
}

test("the committed user-shaper binary and observable trace golden are byte-stable", () => {
  ensureJsonGolden();
  const generated = wodalProgramBytes(new Uint8Array(readFileSync(JSON_PATH)));
  if (shouldWriteGolden(BIN_PATH)) {
    writeFileSync(BIN_PATH, generated);
  }
  const bin = new Uint8Array(readFileSync(BIN_PATH));
  assert.deepEqual(bin, generated, `${BASE}.mcprogram.bin is not byte-stable`);

  const first = runTrace(bin);
  const second = runTrace(bin);
  assert.equal(second.trace, first.trace, "two fresh runs must render byte-identical traces");

  const lines = first.trace.split("\n");
  assert.equal(lines.filter((line) => line.startsWith("tick ")).length, SCHEDULE.length);
  assert.equal(lines.filter((line) => line.startsWith("fault ")).length, 0);

  // Button A's second and fourth presses pass, and button B's second.
  assert.deepEqual(first.pixels, [[], [], [], ["0,0"], [], [], ["1,0"], ["0,0"], []]);

  if (shouldWriteGolden(TRACE_PATH)) {
    writeFileSync(TRACE_PATH, first.trace);
  }
  assert.equal(readFileSync(TRACE_PATH, "utf8"), first.trace, `${BASE}.ticks.trace is not byte-stable`);
});
