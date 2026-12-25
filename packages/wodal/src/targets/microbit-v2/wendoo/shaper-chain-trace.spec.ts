/**
 * Golden observable trace for a real compiled brain whose rules chain core
 * shapers after the micro:bit button sensors. One page holds three rules:
 *
 * - `once` after button A's held level lights pixel (0,0) on the first think of
 *   each hold;
 * - `count` after button A hands the number of presses so far to a display text;
 * - `sustained`, at its default duration, after button B's held level lights
 *   pixel (1,0) while the button has stayed down for the duration or longer.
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
  CoreHostActions,
  CoreTypeIds,
  mkActuatorTileId,
  mkModifierTileId,
  mkParameterTileId,
  mkSensorTileId,
  mkShaperTileId,
  type WendooEnvironment,
} from "@wendoo/core/app";
import type { IBrainTileDef } from "@wendoo/core/brain";
import { BrainDef, type BrainPageDef, type BrainRuleDef } from "@wendoo/core/brain/model";
import { type LinkedBrainProgram, linkedBrainProgramToJson } from "@wendoo/core/runtime";
import { buildWodalProgramImage } from "../../../wendoo/build-kernel";
import { getWodalDeviceProfile, WodalDeviceProfileId } from "../../../wendoo/device-profile";
import { shouldWriteGolden } from "../../../wendoo/golden-regeneration";
import { serializeWodalProgramImageJson, type WodalProgramImage } from "../../../wendoo/program-image";
import { parseWodalProgramImageBytes, wodalProgramBytes } from "../../../wendoo/program-image-binary";
import { MicroBit } from "../microbit";
import { createMicroBitV2Environment } from "./environment";
import { ObservableTraceWriter, observableTraceVmEvents } from "./observable-trace";
import { WodalMicroBitRuntime } from "./runtime";
import { MicroBitV2HostActions, WodalMicroBitV2ModifierId, WodalMicroBitV2ParameterId } from "./tile-ids";

const BASE = "shaper-chain";
const JSON_PATH = fileURLToPath(new URL(`./__fixtures__/${BASE}.mcprogram`, import.meta.url));
const BIN_PATH = fileURLToPath(new URL(`./__fixtures__/${BASE}.mcprogram.bin`, import.meta.url));
const TRACE_PATH = fileURLToPath(new URL(`./__fixtures__/${BASE}.ticks.trace`, import.meta.url));

/** Milliseconds advanced per scheduled think. */
const TICK_ADVANCE_MS = 300;

/** One scheduled think: button levels applied before the time advance. */
interface ScheduleStep {
  /** When present, button A is set to this level before the advance. */
  readonly a?: boolean;

  /** When present, button B is set to this level before the advance. */
  readonly b?: boolean;
}

/**
 * Button A is down over thinks 2 to 4, on think 6, and over thinks 9 to 12.
 * Button B is down over thinks 2 to 4, shorter than the sustained duration, then
 * over thinks 7 to 12, longer than it.
 */
const SCHEDULE: readonly ScheduleStep[] = [
  {},
  { a: true, b: true },
  {},
  {},
  { a: false, b: false },
  { a: true },
  { a: false, b: true },
  {},
  { a: true },
  {},
  {},
  {},
  { a: false, b: false },
];

function tile(env: WendooEnvironment, tileId: string): IBrainTileDef {
  const found = env.brainServices.edit.tiles.get(tileId);
  assert.ok(found, `tile ${tileId} should be registered`);
  return found;
}

/** Builds the one-page, three-rule brain through the tile API. */
function buildBrainDef(env: WendooEnvironment): BrainDef {
  const buttonA = tile(env, mkSensorTileId(MicroBitV2HostActions.ButtonA.key));
  const buttonB = tile(env, mkSensorTileId(MicroBitV2HostActions.ButtonB.key));
  const held = tile(env, mkModifierTileId(WodalMicroBitV2ModifierId.Held));
  const setPixel = tile(env, mkActuatorTileId(MicroBitV2HostActions.DisplaySetPixel.key));
  const displayText = tile(env, mkActuatorTileId(MicroBitV2HostActions.DisplayScroll.key));

  const brainDef = BrainDef.emptyBrainDef(env.brainServices, `${BASE} brain`);
  const page = brainDef.pages().get(0)! as BrainPageDef;
  const one = env.brainServices.edit.tileBuilder.createLiteralTileDef(brainDef.catalog(), CoreTypeIds.Number, 1, {});
  const addRule = (rule: BrainRuleDef, when: readonly IBrainTileDef[], doSide: readonly IBrainTileDef[]) => {
    for (const tileDef of when) rule.when().appendTile(tileDef);
    for (const tileDef of doSide) rule.do().appendTile(tileDef);
  };

  addRule(
    page.children().get(0)! as BrainRuleDef,
    [buttonA, held, tile(env, mkShaperTileId(CoreHostActions.Once.key))],
    [setPixel]
  );
  // The text replaces the one before it and does not hold up the rule, so the
  // count is sampled and shown on every think.
  addRule(
    page.appendNewRule() as BrainRuleDef,
    [buttonA, tile(env, mkShaperTileId(CoreHostActions.Count.key))],
    [
      displayText,
      tile(env, mkModifierTileId(WodalMicroBitV2ModifierId.Immediately)),
      tile(env, mkModifierTileId(WodalMicroBitV2ModifierId.InBackground)),
    ]
  );
  addRule(
    page.appendNewRule() as BrainRuleDef,
    [buttonB, held, tile(env, mkShaperTileId(CoreHostActions.Sustained.key))],
    [setPixel, tile(env, mkParameterTileId(WodalMicroBitV2ParameterId.X)), one]
  );
  return brainDef;
}

function buildImage(env: WendooEnvironment): WodalProgramImage<LinkedBrainProgram> {
  const built = buildWodalProgramImage({
    brainDef: buildBrainDef(env),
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

/** What one think put on the display. */
interface ThinkOutput {
  /** Pixels written, as `x,y`, in order. */
  readonly pixels: string[];

  /** Texts shown, in order. */
  readonly texts: string[];
}

/** Runs the committed binary over the schedule, returning the rendered trace and each think's output. */
function runTrace(bin: Uint8Array): { trace: string; thinks: ThinkOutput[] } {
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
  const thinks: ThinkOutput[] = SCHEDULE.map(() => ({ pixels: [], texts: [] }));
  let think = 0;

  const microbit = new MicroBit();
  const deviceScrollText = microbit.display.scrollText.bind(microbit.display);
  microbit.display.scrollText = (text, durationMs, requestTime, onComplete) => {
    if (!microbit.display.isBusy()) {
      writer.displayScroll(text);
      thinks[think]!.texts.push(text);
    }
    deviceScrollText(text, durationMs, requestTime, onComplete);
  };
  const deviceSetPixelValue = microbit.display.setPixelValue.bind(microbit.display);
  microbit.display.setPixelValue = (x, y, brightness) => {
    writer.displaySetPixel(x, y, brightness);
    thinks[think]!.pixels.push(`${x},${y}`);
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
    microbit.display.advanceScroll(timeMs);
    lastThinkTimeMs = timeMs;
  }
  return { trace: writer.render(), thinks };
}

test("the committed shaper-chain binary and observable trace golden are byte-stable", () => {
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

  // The thinks, counted from 1, on which each pixel is written.
  const thinksLighting = (pixel: string) =>
    first.thinks.flatMap((output, index) => (output.pixels.includes(pixel) ? [index + 1] : []));
  assert.deepEqual(thinksLighting("0,0"), [2, 6, 9], "`once` fires on the first think of each hold");
  assert.deepEqual(thinksLighting("1,0"), [11, 12], "`sustained` fires only once button B has stayed down a second");
  // The count rises on each press, and its rule is quiet while it is 0.
  assert.deepEqual(
    first.thinks.map((output) => output.texts.join()),
    ["", "1", "1", "1", "1", "2", "2", "2", "3", "3", "3", "3", "3"]
  );

  if (shouldWriteGolden(TRACE_PATH)) {
    writeFileSync(TRACE_PATH, first.trace);
  }
  assert.equal(readFileSync(TRACE_PATH, "utf8"), first.trace, `${BASE}.ticks.trace is not byte-stable`);
});
