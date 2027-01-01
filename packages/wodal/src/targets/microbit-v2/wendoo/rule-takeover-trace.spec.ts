/**
 * Which rule gets the display and the speaker: REAL compiled brains, built
 * through the tile API, whose rules draw, show text, play and clear with no
 * modifier. A rule that is new in a think takes the output from whoever holds
 * it; what any other rule asks for while the output is held is dropped. A rule
 * is new in the one think in which its WHEN passes after it did not pass when
 * last checked (the first check on a page counts as such), in a think in which
 * the rule above it in the tree is new, and, for a `then` rule, in a think in
 * which the rule it follows is new.
 *
 * A rule that the user activates, with a button or a gesture in its own
 * WHEN or as a `then` after such a rule, and that no other rule waits for, does not wait for its picture, text or
 * sound: it is checked again in the next think, and a new press starts it again.
 *
 * Each fixture states what the output port accepts, think by think. An entry of
 * {@link Fixture.expected} reads `<think>: <what>`, and a think without an entry
 * is one in which nothing crossed a port. Thinks are 250 ms apart and a picture
 * holds the display for 1 s, so a picture shown in think N releases it at the
 * end of think N + 4. The rule that waited for it runs on in think N + 5 and is
 * first checked again in think N + 6, where a rule that did not wait, or whose
 * draws were dropped, can already have drawn in think N + 5.
 *
 * The fixtures marked `golden` pin their `.mcprogram` / `.mcprogram.bin` /
 * `.ticks.trace` triple beside this spec: the C++ VM parity test
 * (cpp/test/trace-parity.test.cpp) loads the same binaries, replays the same
 * schedules, and byte-compares the traces.
 */

import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  BrainTileLiteralDef,
  CoreHostActions,
  CoreTypeIds,
  mkActuatorTileId,
  mkModifierTileId,
  mkOperatorTileId,
  mkParameterTileId,
  mkSensorTileId,
  type WendooEnvironment,
} from "@wendoo/core/app";
import { RuleTriggerMode } from "@wendoo/core/brain";
import { BrainDef, type BrainPageDef, type BrainRuleDef } from "@wendoo/core/brain/model";
import { BrainTileVariableDef } from "@wendoo/core/brain/tiles";
import { CoreOpId, type LinkedBrainProgram, linkedBrainProgramToJson } from "@wendoo/core/runtime";
import { AccelerometerGesture } from "../../../core/accelerometer";
import { buildWodalProgramImage } from "../../../wendoo/build-kernel";
import { getWodalDeviceProfile, WodalDeviceProfileId } from "../../../wendoo/device-profile";
import { shouldWriteGolden } from "../../../wendoo/golden-regeneration";
import { serializeWodalProgramImageJson, type WodalProgramImage } from "../../../wendoo/program-image";
import { parseWodalProgramImageBytes, wodalProgramBytes } from "../../../wendoo/program-image-binary";
import { MicroBit } from "../microbit";
import { BUILT_IN_IMAGES, builtInImageHex, builtInImageTileId, getBuiltInImage } from "./built-in-images";
import { builtInSoundTileId, findBuiltInSound } from "./built-in-sounds";
import { createMicroBitV2Environment } from "./environment";
import { ObservableTraceWriter, observableTraceVmEvents } from "./observable-trace";
import { WodalMicroBitRuntime } from "./runtime";
import { MicroBitV2HostActions, WodalMicroBitV2ModifierId, WodalMicroBitV2ParameterId } from "./tile-ids";

/** Milliseconds advanced per scheduled think. */
const TICK_ADVANCE_MS = 250;

/** The light level below which the `dark` condition holds. */
const DARK_BELOW = 50;

/** What a rule senses; omitted for an empty WHEN. */
type Condition = "a" | "b" | "ab" | "a held" | "b held" | "shake" | "dark";

/** What a rule does; omitted for an empty DO. */
type Deed =
  | { readonly draw: string; readonly seconds?: number }
  | { readonly text: string }
  | { readonly sound: string }
  | { readonly beep: number }
  | { readonly clear: true }
  | { readonly count: "add 1" | "show" }
  | { readonly goToPage: number };

/** One rule of a fixture's page. */
interface RuleSpec {
  readonly trigger?: RuleTriggerMode;
  readonly when?: Condition;
  readonly does?: Deed;
  readonly children?: readonly RuleSpec[];
}

/** Device input applied before one think; a button stays as it is where it is not named. */
interface Input {
  readonly a?: boolean;
  readonly b?: boolean;
  readonly light?: number;
  readonly shaking?: boolean;
}

interface Fixture {
  readonly name: string;
  /** Whether the C++ VM replays this fixture from its committed binary. */
  readonly golden?: true;
  readonly rules: readonly RuleSpec[];
  /** Input by the 1-based think it is applied before. */
  readonly inputs: Readonly<Record<number, Input>>;
  readonly thinks: number;
  readonly expected: readonly string[];
}

const { Otherwise, Then } = RuleTriggerMode;

const heart: Deed = { draw: "heart" };
const happy: Deed = { draw: "happy" };
const sad: Deed = { draw: "sad" };
const arrow: Deed = { draw: "arrow-north" };
const clear: Deed = { clear: true };
const addOne: Deed = { count: "add 1" };
const showCount: Deed = { count: "show" };

/** A press of the named buttons at `think`, released before the next one. */
function press(buttons: "a" | "b" | "ab", think: number): Record<number, Input> {
  const level = (down: boolean): Input => ({
    ...(buttons.includes("a") ? { a: down } : {}),
    ...(buttons.includes("b") ? { b: down } : {}),
  });
  return { [think]: level(true), [think + 1]: level(false) };
}

/** Thinks button A is pressed before in the fixture of quick presses. */
const QUICK_PRESSES = Array.from({ length: 12 }, (_, i) => 2 + 2 * i);

const FIXTURES: readonly Fixture[] = [
  {
    name: "takeover-presses",
    golden: true,
    rules: [
      { when: "a", does: heart },
      { when: "b", does: happy },
    ],
    // B over A's heart, then both at once, where the lower of the two new rules
    // is seen: at rest, over its own picture, and over the other rule's.
    inputs: {
      ...press("a", 2),
      ...press("b", 4),
      ...press("ab", 12),
      ...press("ab", 14),
      ...press("a", 16),
      ...press("ab", 18),
    },
    thinks: 20,
    expected: [
      "2: heart",
      "4: happy",
      "12: heart",
      "12: happy",
      "14: heart",
      "14: happy",
      "16: heart",
      "18: heart",
      "18: happy",
    ],
  },
  {
    name: "takeover-combination",
    rules: [
      { when: "a", does: heart },
      { when: "b", does: happy },
      { when: "ab", does: sad },
    ],
    inputs: { 2: { a: true }, 3: { b: true } },
    thinks: 5,
    expected: ["2: heart", "3: happy", "3: sad"],
  },
  {
    name: "takeover-over-always",
    golden: true,
    rules: [{ does: sad }, { when: "a", does: heart }],
    // The second press falls in the heart of the first and starts it again, so
    // the heart holds the display for 1 s from think 5.
    inputs: { ...press("a", 3), ...press("a", 5) },
    thinks: 11,
    expected: ["1: sad", "3: heart", "5: heart", "10: sad"],
  },
  {
    name: "takeover-quick-presses",
    golden: true,
    rules: [{ when: "a", does: heart }],
    // More presses within one picture after another than the device has handles.
    inputs: Object.assign({}, ...QUICK_PRESSES.map((think) => press("a", think))),
    thinks: 26,
    expected: QUICK_PRESSES.map((think) => `${think}: heart`),
  },
  {
    name: "takeover-own-sound",
    golden: true,
    rules: [
      { when: "a", does: { sound: "happy" } },
      { when: "b", does: { beep: 440 } },
    ],
    inputs: { ...press("a", 2), ...press("a", 4), ...press("b", 6), ...press("b", 8) },
    thinks: 10,
    expected: ["2: play happy", "4: play happy", "6: beep 440", "8: beep 440"],
  },
  {
    name: "takeover-pending-restart",
    golden: true,
    rules: [
      { when: "a", does: heart },
      { when: "b", does: { goToPage: 1 } },
    ],
    // The page restarts while the heart of a rule that did not wait for it is
    // up. The heart stays, and the next press starts it again.
    inputs: { ...press("a", 2), ...press("b", 4), ...press("a", 6) },
    thinks: 12,
    expected: ["2: heart", "6: heart"],
  },
  {
    name: "takeover-counter",
    rules: [
      { when: "a", does: addOne },
      { when: "a", does: showCount },
    ],
    inputs: { ...press("a", 2), ...press("a", 4), ...press("a", 6) },
    thinks: 14,
    expected: ["2: text 1", "4: text 2", "6: text 3"],
  },
  {
    name: "takeover-counter-then",
    golden: true,
    rules: [
      { when: "a", does: addOne },
      { trigger: Then, does: showCount },
    ],
    inputs: { ...press("a", 2), ...press("a", 4), ...press("a", 6) },
    thinks: 14,
    expected: ["2: text 1", "4: text 2", "6: text 3"],
  },
  {
    name: "takeover-counter-shake",
    rules: [
      { when: "shake", does: addOne },
      { trigger: Then, does: showCount },
    ],
    // However long a shake lasts, it counts as one.
    inputs: { 2: { shaking: true }, 5: { shaking: false }, 12: { shaking: true }, 13: { shaking: false } },
    thinks: 20,
    expected: ["2: text 1", "12: text 2"],
  },
  {
    name: "takeover-sequence-again",
    rules: [
      { when: "a", does: heart },
      { trigger: Then, does: happy },
    ],
    // Pressed during its second step, the sequence starts over as a whole.
    inputs: { ...press("a", 2), ...press("a", 10) },
    thinks: 22,
    expected: ["2: heart", "8: happy", "10: heart", "16: happy"],
  },
  {
    name: "takeover-shake",
    rules: [{ does: sad }, { when: "shake", does: heart }],
    inputs: { 3: { shaking: true }, 5: { shaking: false }, 6: { shaking: true }, 8: { shaking: false } },
    thinks: 12,
    expected: ["1: sad", "3: heart", "6: heart", "11: sad"],
  },
  {
    name: "takeover-shake-restart",
    golden: true,
    rules: [
      { when: "shake", does: heart },
      { when: "b", does: { goToPage: 1 } },
    ],
    // The page restarts in the middle of a shake, which does not count again.
    inputs: {
      2: { shaking: true },
      4: { b: true },
      5: { b: false },
      7: { shaking: false },
      9: { shaking: true },
      10: { shaking: false },
    },
    thinks: 11,
    expected: ["2: heart", "9: heart"],
  },
  {
    name: "takeover-shake-then",
    rules: [
      { when: "shake", does: heart },
      { trigger: Then, does: happy },
    ],
    // The second step waits for the first, so a shake during the first starts
    // nothing. One during the second starts the sequence over.
    inputs: {
      2: { shaking: true },
      3: { shaking: false },
      4: { shaking: true },
      5: { shaking: false },
      9: { shaking: true },
      10: { shaking: false },
    },
    thinks: 14,
    expected: ["2: heart", "8: happy", "9: heart"],
  },
  {
    name: "takeover-shake-children",
    rules: [
      {
        when: "shake",
        does: heart,
        children: [
          { when: "dark", does: happy },
          { trigger: Otherwise, does: sad },
        ],
      },
    ],
    inputs: { 2: { shaking: true }, 3: { shaking: false }, 4: { shaking: true }, 5: { shaking: false } },
    thinks: 14,
    expected: ["2: heart", "7: sad"],
  },
  {
    name: "takeover-night-light",
    rules: [
      { when: "dark", does: arrow },
      { trigger: Otherwise, does: clear },
      { when: "a", does: heart },
    ],
    // In daylight the clear waits for the heart; in the dark the light does.
    inputs: { ...press("a", 3), 11: { light: 10 }, ...press("a", 13) },
    thinks: 18,
    expected: [
      "1: clear",
      "2: clear",
      "3: clear",
      "3: heart",
      "8: clear",
      "9: clear",
      "10: clear",
      "11: arrow-north",
      "13: heart",
      "18: arrow-north",
    ],
  },
  {
    name: "takeover-then-clear",
    golden: true,
    rules: [
      { when: "a", does: heart },
      { trigger: Then, does: clear },
      { when: "b", does: happy },
    ],
    // Undisturbed, the clear wipes the heart; cut off by B, it leaves B's picture.
    inputs: { ...press("a", 2), ...press("a", 10), ...press("b", 12) },
    thinks: 18,
    expected: ["2: heart", "8: clear", "10: heart", "12: happy"],
  },
  {
    name: "takeover-then-draw",
    rules: [
      { when: "a", does: heart },
      { trigger: Then, does: sad },
      { when: "b", does: happy },
    ],
    inputs: { ...press("a", 2), ...press("b", 4) },
    thinks: 10,
    expected: ["2: heart", "4: happy"],
  },
  {
    name: "takeover-animation",
    rules: [{ does: heart }, { trigger: Then, does: sad }, { when: "b", does: happy }],
    inputs: press("b", 3),
    thinks: 14,
    expected: ["1: heart", "3: happy", "8: heart", "14: sad"],
  },
  {
    name: "takeover-ladder",
    golden: true,
    rules: [
      { when: "a", does: heart },
      { trigger: Otherwise, does: arrow },
      { when: "b", does: happy },
    ],
    // The else branch is new in think 1 only: its turn comes back without it
    // cutting off B's picture.
    inputs: { ...press("a", 3), ...press("b", 5) },
    thinks: 11,
    expected: ["1: arrow-north", "3: heart", "5: happy", "10: arrow-north"],
  },
  {
    name: "takeover-ladder-conditioned",
    rules: [
      { when: "a", does: heart },
      { trigger: Otherwise, when: "dark", does: arrow },
      { when: "b", does: happy },
    ],
    // The branch is not checked while A's rule waits, so it keeps that it held.
    inputs: { 1: { light: 10 }, ...press("a", 3), ...press("b", 5) },
    thinks: 11,
    expected: ["1: arrow-north", "3: heart", "5: happy", "10: arrow-north"],
  },
  {
    name: "takeover-ladder-branches",
    rules: [
      { when: "a", does: heart },
      { trigger: Otherwise, when: "b", does: happy },
      { trigger: Otherwise, does: sad },
    ],
    // B is not checked while A's rule waits for its heart.
    inputs: { ...press("a", 3), ...press("b", 5), ...press("b", 12) },
    thinks: 13,
    expected: ["1: sad", "3: heart", "9: sad", "12: happy"],
  },
  {
    name: "takeover-child",
    golden: true,
    rules: [{ does: sad }, { when: "a", children: [{ children: [{ does: heart }] }] }],
    inputs: press("a", 3),
    thinks: 9,
    expected: ["1: sad", "3: heart", "8: sad"],
  },
  {
    name: "takeover-then-same-think",
    golden: true,
    rules: [{ does: sad }, { when: "a" }, { trigger: Then, does: heart }],
    inputs: press("a", 3),
    thinks: 9,
    expected: ["1: sad", "3: heart", "8: sad"],
  },
  {
    name: "takeover-held",
    rules: [
      { when: "a held", does: heart },
      { when: "b", does: happy },
    ],
    // The held rule only stays true, so its turn comes when a picture has ended:
    // B's, and then its own, which it does not wait for.
    inputs: { 2: { a: true }, ...press("b", 4) },
    thinks: 14,
    expected: ["2: heart", "4: happy", "9: heart", "14: heart"],
  },
  {
    name: "takeover-two-always",
    rules: [{ does: sad }, { does: happy }],
    inputs: {},
    thinks: 13,
    expected: ["1: sad", "6: happy", "11: sad"],
  },
  {
    name: "takeover-forget",
    rules: [{ does: sad }, { when: "a", does: { draw: "heart", seconds: 0 } }],
    // A picture with a duration of 0 takes the display from the one that holds
    // it and holds nothing itself: the always rule draws on as soon as it runs.
    inputs: press("a", 3),
    thinks: 6,
    expected: ["1: sad", "3: heart", "5: sad"],
  },
  {
    name: "takeover-text",
    golden: true,
    rules: [{ does: { text: "x" } }, { when: "a", does: heart }, { when: "b", does: { text: "hi" } }],
    // A static "x" holds the display for 1440 ms and a scrolling "hi" for 2160 ms.
    inputs: { ...press("a", 3), ...press("b", 5) },
    thinks: 15,
    expected: ["1: text x", "3: heart", "5: text hi", "15: text x"],
  },
  {
    name: "takeover-speaker",
    golden: true,
    rules: [{ does: { beep: 440 } }, { when: "a", does: { sound: "happy" } }, { when: "b", does: { beep: 880 } }],
    // A beep holds the speaker for 500 ms and the happy sound for 1259 ms.
    inputs: { ...press("a", 2), ...press("b", 4), ...press("a", 11) },
    thinks: 19,
    expected: [
      "1: beep 440",
      "2: play happy",
      "4: beep 880",
      "7: beep 440",
      "11: beep 440",
      "11: play happy",
      "18: beep 440",
    ],
  },
  {
    name: "takeover-page-restart",
    golden: true,
    rules: [
      { when: "a held", does: heart },
      { when: "b", does: happy },
      { when: "b held", does: { goToPage: 1 } },
    ],
    // Going to the page the brain is on restarts it, so the held rule is new
    // again in think 5 and cuts off the picture B left.
    inputs: { 2: { a: true }, 4: { b: true }, 5: { b: false } },
    thinks: 7,
    expected: ["2: heart", "4: happy", "5: heart"],
  },
];

function fixturePath(name: string, extension: string): string {
  return fileURLToPath(new URL(`./__fixtures__/${name}.${extension}`, import.meta.url));
}

/** Appends the tile `id` names to `side`. */
function appendTile(env: WendooEnvironment, side: ReturnType<BrainRuleDef["when"]>, id: string): void {
  const tile = env.brainServices.edit.tiles.get(id);
  assert.ok(tile, `tile '${id}' should be registered`);
  side.appendTile(tile);
}

/** Appends a literal tile of `value` to `side`. */
function appendLiteral(
  env: WendooEnvironment,
  brainDef: BrainDef,
  side: ReturnType<BrainRuleDef["when"]>,
  value: number | string
): void {
  const typeId = typeof value === "number" ? CoreTypeIds.Number : CoreTypeIds.String;
  const literal = new BrainTileLiteralDef(typeId, value, {}, env.brainServices);
  brainDef.catalog().registerTileDef(literal);
  side.appendTile(literal);
}

function appendCondition(env: WendooEnvironment, brainDef: BrainDef, rule: BrainRuleDef, condition: Condition): void {
  const when = rule.when();
  if (condition === "dark") {
    appendTile(env, when, mkSensorTileId(MicroBitV2HostActions.LightLevel.key));
    appendTile(env, when, mkOperatorTileId(CoreOpId.LessThan));
    appendLiteral(env, brainDef, when, DARK_BELOW);
    return;
  }
  if (condition === "shake") {
    appendTile(env, when, mkSensorTileId(MicroBitV2HostActions.Gesture.key));
    appendTile(env, when, mkModifierTileId(WodalMicroBitV2ModifierId.Shake));
    return;
  }
  const [button, modifier] = condition.split(" ");
  const sensors = {
    a: MicroBitV2HostActions.ButtonA,
    b: MicroBitV2HostActions.ButtonB,
    ab: MicroBitV2HostActions.ButtonAB,
  };
  appendTile(env, when, mkSensorTileId(sensors[button as keyof typeof sensors].key));
  const modifierId = modifier === "held" ? WodalMicroBitV2ModifierId.Held : WodalMicroBitV2ModifierId.Pressed;
  appendTile(env, when, mkModifierTileId(modifierId));
}

/** Appends the tile of the number variable the `count` deeds share. */
function appendCountVariable(env: WendooEnvironment, brainDef: BrainDef, side: ReturnType<BrainRuleDef["when"]>): void {
  const id = "takeover.count";
  if (brainDef.catalog().get(id) === undefined) {
    brainDef.catalog().registerTileDef(new BrainTileVariableDef(id, "count", CoreTypeIds.Number, "takeover-count"));
  }
  side.appendTile(brainDef.catalog().get(id)!);
}

function appendDeed(env: WendooEnvironment, brainDef: BrainDef, rule: BrainRuleDef, deed: Deed): void {
  const does = rule.do();
  if ("draw" in deed) {
    appendTile(env, does, mkActuatorTileId(MicroBitV2HostActions.DrawImage.key));
    appendTile(env, does, builtInImageTileId(getBuiltInImage(deed.draw)));
    if (deed.seconds !== undefined) {
      appendTile(env, does, mkParameterTileId(WodalMicroBitV2ParameterId.Duration));
      appendLiteral(env, brainDef, does, deed.seconds);
    }
  } else if ("text" in deed) {
    appendTile(env, does, mkActuatorTileId(MicroBitV2HostActions.DisplayScroll.key));
    appendLiteral(env, brainDef, does, deed.text);
  } else if ("sound" in deed) {
    appendTile(env, does, mkActuatorTileId(MicroBitV2HostActions.PlaySound.key));
    appendTile(env, does, builtInSoundTileId(findBuiltInSound(deed.sound)!));
  } else if ("beep" in deed) {
    appendTile(env, does, mkActuatorTileId(MicroBitV2HostActions.PlayTone.key));
    appendLiteral(env, brainDef, does, deed.beep);
  } else if ("count" in deed) {
    if (deed.count === "show") {
      appendTile(env, does, mkActuatorTileId(MicroBitV2HostActions.DisplayScroll.key));
      appendCountVariable(env, brainDef, does);
    } else {
      appendCountVariable(env, brainDef, does);
      appendTile(env, does, mkOperatorTileId(CoreOpId.Assign));
      appendCountVariable(env, brainDef, does);
      appendTile(env, does, mkOperatorTileId(CoreOpId.Add));
      appendLiteral(env, brainDef, does, 1);
    }
  } else if ("clear" in deed) {
    appendTile(env, does, mkActuatorTileId(MicroBitV2HostActions.DisplayClear.key));
  } else {
    appendTile(env, does, mkActuatorTileId(CoreHostActions.SwitchPage.key));
    appendLiteral(env, brainDef, does, deed.goToPage);
  }
}

/** Fills `rule` from `spec` and recursively appends its children. */
function fillRule(env: WendooEnvironment, brainDef: BrainDef, rule: BrainRuleDef, spec: RuleSpec): void {
  if (spec.trigger !== undefined) {
    rule.setTrigger(spec.trigger);
  }
  if (spec.when !== undefined) {
    appendCondition(env, brainDef, rule, spec.when);
  }
  if (spec.does !== undefined) {
    appendDeed(env, brainDef, rule, spec.does);
  }
  for (const child of spec.children ?? []) {
    fillRule(env, brainDef, rule.appendNewRule() as BrainRuleDef, child);
  }
}

/** Compiles a fixture's one-page brain for the microbit-v2 profile. */
function buildImage(fixture: Fixture): WodalProgramImage<LinkedBrainProgram> {
  const env = createMicroBitV2Environment();
  const brainDef = BrainDef.emptyBrainDef(env.brainServices, `${fixture.name} brain`);
  const page = brainDef.pages().get(0)! as BrainPageDef;
  fixture.rules.forEach((spec, index) => {
    const rule = (index === 0 ? page.children().get(0)! : page.appendNewRule()) as BrainRuleDef;
    fillRule(env, brainDef, rule, spec);
  });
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

/** The value a trace renders as the f32 bit pattern `hex`. */
function f32Value(hex: string): number {
  const view = new DataView(new ArrayBuffer(4));
  view.setUint32(0, Number.parseInt(hex, 16));
  return view.getFloat32(0);
}

/** What the port call on a trace `line` shows or sounds, or undefined for any other line. */
function portCall(line: string): string | undefined {
  const [kind, port, call, ...args] = line.split(" ");
  if (kind !== "port") {
    return undefined;
  }
  switch (`${port} ${call}`) {
    case "display draw":
      return BUILT_IN_IMAGES.find((def) => builtInImageHex(def) === args[2])?.name ?? "another picture";
    case "display scroll":
      return `text ${JSON.parse(args.join(" "))}`;
    case "speaker play":
      return `play ${JSON.parse(args.join(" "))}`;
    case "speaker tone":
      return `beep ${f32Value(args[1]!)}`;
    default:
      return call;
  }
}

/** Every port call of `trace`, in order, as `<think>: <what>`. */
function portCallsByThink(trace: string): string[] {
  const calls: string[] = [];
  let think = 0;
  for (const line of trace.split("\n")) {
    if (line.startsWith("tick ")) {
      think = Number.parseInt(line.split(" ")[1]!, 16);
    }
    const call = portCall(line);
    if (call !== undefined) {
      calls.push(`${think}: ${call}`);
    }
  }
  return calls;
}

/** Writes every call the display and speaker ports of `microbit` accept to `writer`; a dropped one leaves no line. */
function tracePorts(microbit: MicroBit, writer: ObservableTraceWriter): void {
  const { display, speaker } = microbit;
  const paintFrame = display.paintFrame.bind(display);
  display.paintFrame = (image) => {
    writer.displayDraw(image.width, image.height, image.frame);
    paintFrame(image);
  };
  const scrollText = display.scrollText.bind(display);
  display.scrollText = (text, durationMs, requestTime, onEnd) => {
    if (!display.isBusy()) {
      writer.displayScroll(text);
    }
    scrollText(text, durationMs, requestTime, onEnd);
  };
  const clearDisplay = display.clear.bind(display);
  display.clear = () => {
    writer.displayClear();
    clearDisplay();
  };
  const playSoundEmoji = speaker.playSoundEmoji.bind(speaker);
  speaker.playSoundEmoji = (name, requestTime, onEnd) => {
    if (!speaker.isBusy()) {
      writer.speakerPlay(name);
    }
    playSoundEmoji(name, requestTime, onEnd);
  };
  const playTone = speaker.playTone.bind(speaker);
  speaker.playTone = (command, requestTime, onEnd) => {
    if (!speaker.isBusy()) {
      writer.speakerTone(command);
    }
    playTone(command, requestTime, onEnd);
  };
}

/** Runs `image` over the fixture's schedule and renders the trace. */
function runTrace(fixture: Fixture, image: WodalProgramImage<LinkedBrainProgram>): string {
  const profile = getWodalDeviceProfile(WodalDeviceProfileId.MICROBIT_V2);
  const writer = new ObservableTraceWriter({
    profileId: profile.numericProfileId,
    precision: profile.numberPrecision,
  });
  const microbit = new MicroBit();
  const runtime = new WodalMicroBitRuntime({
    environment: createMicroBitV2Environment(),
    microbit,
    vmEvents: observableTraceVmEvents(writer),
  });
  assert.deepEqual(runtime.loadWodalProgramImage(image), { ok: true });
  tracePorts(microbit, writer);

  for (let think = 1; think <= fixture.thinks; think++) {
    const { a, b, light, shaking } = fixture.inputs[think] ?? {};
    if (a !== undefined) {
      microbit.setButtonPressed("A", a);
    }
    if (b !== undefined) {
      microbit.setButtonPressed("B", b);
    }
    if (light !== undefined) {
      microbit.display.setLightLevel(light);
    }
    if (shaking !== undefined) {
      microbit.accelerometer.setGesture(shaking ? AccelerometerGesture.Shake : AccelerometerGesture.None);
    }
    writer.tick(think, think * TICK_ADVANCE_MS, think === 1 ? 0 : TICK_ADVANCE_MS);
    runtime.tick(TICK_ADVANCE_MS);
  }
  return writer.render();
}

/** The program a golden fixture runs: its committed binary, which is built where it is missing. */
function committedImage(fixture: Fixture): WodalProgramImage<LinkedBrainProgram> {
  const jsonPath = fixturePath(fixture.name, "mcprogram");
  const binPath = fixturePath(fixture.name, "mcprogram.bin");
  if (!existsSync(jsonPath)) {
    const image = buildImage(fixture);
    writeFileSync(
      jsonPath,
      serializeWodalProgramImageJson({ ...image, program: linkedBrainProgramToJson(image.program) })
    );
  }
  const generated = wodalProgramBytes(new Uint8Array(readFileSync(jsonPath)));
  if (shouldWriteGolden(binPath)) {
    writeFileSync(binPath, generated);
  }
  const bin = new Uint8Array(readFileSync(binPath));
  assert.deepEqual(bin, generated, `${fixture.name}.mcprogram.bin is not byte-stable`);
  const decoded = parseWodalProgramImageBytes(
    bin,
    WodalDeviceProfileId.MICROBIT_V2,
    createMicroBitV2Environment().brainServices.runtime.types
  );
  return getWodalDeviceProfile(WodalDeviceProfileId.MICROBIT_V2).createProgramImage(decoded.program);
}

test("the brain can stop while the picture of a rule that does not wait for it is up", () => {
  const image = buildImage({ name: "stop", rules: [{ when: "a", does: heart }], inputs: {}, thinks: 0, expected: [] });
  const microbit = new MicroBit();
  const runtime = new WodalMicroBitRuntime({ environment: createMicroBitV2Environment(), microbit });
  assert.deepEqual(runtime.loadWodalProgramImage(image), { ok: true });
  runtime.tick(TICK_ADVANCE_MS);
  microbit.setButtonPressed("A", true);
  runtime.tick(TICK_ADVANCE_MS);
  assert.equal(microbit.display.isBusy(), true);
  runtime.unload();
  assert.equal(microbit.display.isBusy(), false);
});

describe("rules with no modifier share the display and the speaker", () => {
  for (const fixture of FIXTURES) {
    test(fixture.name, () => {
      const trace = runTrace(fixture, fixture.golden ? committedImage(fixture) : buildImage(fixture));
      assert.ok(!trace.includes("\nfault "));
      assert.deepEqual(portCallsByThink(trace), fixture.expected);
      if (!fixture.golden) {
        return;
      }
      const tracePath = fixturePath(fixture.name, "ticks.trace");
      if (shouldWriteGolden(tracePath)) {
        writeFileSync(tracePath, trace);
      }
      assert.equal(readFileSync(tracePath, "utf8"), trace, `${fixture.name}.ticks.trace is not byte-stable`);
    });
  }
});
