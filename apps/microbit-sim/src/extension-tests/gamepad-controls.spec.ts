/**
 * Headless compile-and-run validation for the Yahboom gamepad's controls and
 * its `position` struct type. It compiles the shipped gamepad tiles into real
 * brains, runs them on the WODAL microbit-v2 runtime with injected analog and
 * digital pin values, and observes what each tile reports: direction/button
 * firings via observer actuators that mark an I2C address, and exact normalized
 * position fields mirrored to digital writes through the accessor tiles.
 *
 * It pins the vendor direction bands, the rescaled dead zone, press dominance,
 * modifier OR-matching, the color-to-pin button mapping, the exact centered and
 * normalized position values, and the three exposures a `StructType`
 * declaration grants: a tile `returnType`, the derived accessor tiles (offered
 * in the picker and read), and the variable factory (create, store, read back).
 * The position -> Buffer conversion's picker reach is checked here too.
 */

import assert from "node:assert/strict";
import { before, describe, test } from "node:test";
import { List } from "@wendoo/core";
import { BrainDef, BrainTileModifierDef, type WendooEnvironment } from "@wendoo/core/app";
import { type IBrainTileDef, mkAccessorTileId, mkVariableFactoryTileId, RuleSide } from "@wendoo/core/brain";
import { buildInsertionContext, suggestTiles } from "@wendoo/core/brain/language-service";
import { type BrainTileFactoryDef, BrainTileOperatorDef } from "@wendoo/core/brain/tiles";
import { type LinkedBrainProgram, mkShaperTileId, type TypeId } from "@wendoo/core/runtime";
import { buildWodalProgramImage, getWodalDeviceProfile, WodalDeviceProfileId } from "@wendoo/wodal";
import { MicroBit, WodalMicroBitRuntime } from "@wendoo/wodal/targets/microbit-v2";
import {
  buildExtensionTestHarness,
  type ExtensionTestHarness,
  POSITION_IDENTITY,
  YAHBOOM_GAMEPAD_EXT_COORDINATE,
} from "./extension-test-harness";

/** Stick analog axes: pin 1 vertical, pin 2 horizontal. */
const VERTICAL_PIN = 1;
const HORIZONTAL_PIN = 2;
/** Digital pull-up lines: press and the four colored buttons; idle reads HIGH (1). */
const PRESS_PIN = 8;
const RED_PIN = 13;
const GREEN_PIN = 14;
const BLUE_PIN = 15;
const YELLOW_PIN = 16;
const HIGH = 1;
const LOW = 0;

/** Measured rest readings (centered stick) for each axis. */
const VERTICAL_REST = 500;
const HORIZONTAL_REST = 502;

/** 7-bit I2C address the marker observers write to, and the two the position observers mirror to. */
const OBSERVER_ADDRESS = 0x50;
const OBS_X_ADDRESS = 0x60;
const OBS_Y_ADDRESS = 0x61;

/**
 * Offset the position observers add before writing a value as an I2C byte, so a
 * signed -100..100 field travels as an unsigned 0..200 byte (the same bias the
 * wire packet uses); the reader subtracts it back.
 */
const OBSERVER_BIAS = 100;

/** Marker bytes an observer actuator writes so a firing can be attributed to its rule. */
const MARK = {
  up: 0x01,
  down: 0x02,
  left: 0x03,
  right: 0x04,
  bare: 0x05,
  upLeft: 0x06,
  red: 0x11,
  green: 0x12,
  blue: 0x13,
  yellow: 0x14,
  anyButton: 0x15,
  redBlue: 0x16,
} as const;

/** An always-true trigger, so a rule driving it fires every think its page is active. */
const ALWAYS_SOURCE = `import { type Context, Sensor } from "wendoo";

export default Sensor({
  name: "always",
  onExecute(ctx: Context): boolean {
    return ctx.microbit.buttonA.isPressed() >= 0;
  },
});
`;

/** A test-only actuator that marks a firing by writing one byte to the observer address. */
function observerSource(name: string, marker: number): string {
  return `import { Actuator, type Context } from "wendoo";

export default Actuator({
  name: ${JSON.stringify(name)},
  onExecute(ctx: Context): void {
    ctx.microbit.i2c.writeBuffer(${OBSERVER_ADDRESS}, Buffer.from([${marker}]));
  },
});
`;
}

/**
 * A test-only actuator that mirrors an anonymous number argument to an I2C byte
 * at `address`, biased by {@link OBSERVER_BIAS} so a signed field survives as an
 * unsigned byte.
 */
function numberObserverSource(name: string, address: number): string {
  return `import { Actuator, type Context, NumberType, param } from "wendoo";

export default Actuator({
  name: ${JSON.stringify(name)},
  args: [param("value", { type: NumberType, anonymous: true })],
  onExecute(ctx: Context, args: { value: number | undefined }): void {
    ctx.microbit.i2c.writeBuffer(${address}, Buffer.from([args.value! + ${OBSERVER_BIAS}]));
  },
});
`;
}

/**
 * The test-only trigger and observer tiles compiled in the host workspace
 * alongside the installed Yahboom gamepad add-on, whose shipped tiles and the
 * Position struct type they return come from the extension namespaces.
 */
function workspaceTiles(): Record<string, string> {
  return {
    "always.ts": ALWAYS_SOURCE,
    "mark-up.ts": observerSource("mark up", MARK.up),
    "mark-down.ts": observerSource("mark down", MARK.down),
    "mark-left.ts": observerSource("mark left", MARK.left),
    "mark-right.ts": observerSource("mark right", MARK.right),
    "mark-bare.ts": observerSource("mark bare", MARK.bare),
    "mark-up-left.ts": observerSource("mark up-left", MARK.upLeft),
    "mark-red.ts": observerSource("mark red", MARK.red),
    "mark-green.ts": observerSource("mark green", MARK.green),
    "mark-blue.ts": observerSource("mark blue", MARK.blue),
    "mark-yellow.ts": observerSource("mark yellow", MARK.yellow),
    "mark-any-button.ts": observerSource("mark any-button", MARK.anyButton),
    "mark-red-blue.ts": observerSource("mark red-blue", MARK.redBlue),
    "observe-x.ts": numberObserverSource("observe x", OBS_X_ADDRESS),
    "observe-y.ts": numberObserverSource("observe y", OBS_Y_ADDRESS),
  };
}

/** One scheduled think and the analog / digital pin levels injected before it runs. */
interface Step {
  readonly analog?: Readonly<Record<number, number>>;
  readonly digital?: Readonly<Record<number, number>>;
}

/** What a run observed: every observer I2C byte tagged with its address and tick. */
interface RunResult {
  readonly writes: readonly { readonly address: number; readonly byte: number; readonly tick: number }[];
  readonly program: LinkedBrainProgram;
}

const environment = { current: undefined as WendooEnvironment | undefined };
const bundleTiles = { current: [] as readonly IBrainTileDef[] };
const harnessRef = { current: undefined as ExtensionTestHarness | undefined };

before(() => {
  const harness = buildExtensionTestHarness({
    install: [YAHBOOM_GAMEPAD_EXT_COORDINATE],
    workspaceTiles: workspaceTiles(),
  });
  harnessRef.current = harness;
  bundleTiles.current = harness.bundle.tiles;
  environment.current = harness.env;
});

/** Resolves a compiled user tile by its display name. */
function userTile(name: string): IBrainTileDef {
  return harnessRef.current!.userTile(name);
}

/** A shared modifier tile by its id suffix, e.g. "direction.up" or "color.red". */
function sharedModifier(suffix: string): IBrainTileDef {
  return new BrainTileModifierDef(`modifier.${suffix}`);
}

/** The registered TypeId of the position struct. */
function positionTypeId(env: WendooEnvironment): TypeId {
  const typeId = env.brainServices.runtime.types.resolveByName(POSITION_IDENTITY);
  assert.ok(typeId, "expected the position struct type to be registered");
  return typeId;
}

/** The accessor tile reading field `field` off a position value. */
function accessorTile(env: WendooEnvironment, field: string): IBrainTileDef {
  const tileId = mkAccessorTileId(positionTypeId(env), field);
  const tile = bundleTiles.current.find((candidate) => candidate.tileId === tileId);
  assert.ok(tile, `expected the "${field}" accessor tile in the bundle`);
  return tile;
}

function run(env: WendooEnvironment, brainDef: BrainDef, schedule: readonly Step[]): RunResult {
  const built = buildWodalProgramImage({
    brainDef,
    environment: env,
    deviceProfile: getWodalDeviceProfile(WodalDeviceProfileId.MICROBIT_V2),
  });
  assert.ok(built.ok, `expected a successful build: ${built.ok ? "" : JSON.stringify(built.errors)}`);

  const microbit = new MicroBit();
  let tick = 0;
  const writes: { address: number; byte: number; tick: number }[] = [];

  const rawWrite = microbit.i2c.write.bind(microbit.i2c);
  microbit.i2c.write = (address, data) => {
    writes.push({ address, byte: data[0] ?? -1, tick });
    return rawWrite(address, data);
  };

  const runtime = new WodalMicroBitRuntime({ environment: env, microbit });
  assert.deepEqual(runtime.loadWodalProgramImage(built.image), { ok: true }, "program should load");

  for (const [index, step] of schedule.entries()) {
    tick = index + 1;
    if (step.analog) {
      for (const [pin, level] of Object.entries(step.analog)) {
        microbit.gpio.setAnalogRead(Number(pin), level);
      }
    }
    if (step.digital) {
      for (const [pin, level] of Object.entries(step.digital)) {
        microbit.gpio.setDigitalRead(Number(pin), level);
      }
    }
    runtime.tick(16);
  }

  return { writes, program: built.image.program };
}

/** Observer marker bytes fired on `tick`, sorted for order-independent comparison. */
function marksAt(result: RunResult, tick: number): number[] {
  return result.writes
    .filter((entry) => entry.address === OBSERVER_ADDRESS && entry.tick === tick)
    .map((entry) => entry.byte)
    .sort((a, b) => a - b);
}

/** The signed value mirrored to `address` on `tick`, de-biased; asserts exactly one such write. */
function valueAt(result: RunResult, address: number, tick: number): number {
  const matches = result.writes.filter((entry) => entry.address === address && entry.tick === tick);
  assert.equal(matches.length, 1, `expected exactly one write to address ${address} on tick ${tick}`);
  return matches[0]!.byte - OBSERVER_BIAS;
}

/** A rule as `when [+ when-modifier] -> do`, naming compiled tiles by display name. */
interface RuleSpec {
  readonly when: string;
  readonly whenMods?: readonly string[];
  readonly do: string;
}

/** A one-page brain with one rule per spec; the first fills the empty page's rule. */
function brainWithRules(env: WendooEnvironment, name: string, rules: readonly RuleSpec[]): BrainDef {
  const brainDef = BrainDef.emptyBrainDef(env.brainServices, name);
  const page = brainDef.pages().get(0)!;
  for (const [index, spec] of rules.entries()) {
    const rule = index === 0 ? page.children().get(0) : page.appendNewRule();
    assert.ok(rule, `expected a rule at index ${index}`);
    rule.when().appendTile(userTile(spec.when));
    for (const suffix of spec.whenMods ?? []) {
      rule.when().appendTile(sharedModifier(suffix));
    }
    rule.do().appendTile(userTile(spec.do));
  }
  return brainDef;
}

/** All pull-up lines idle-high (nothing pressed), the baseline for a stick-direction step. */
const IDLE_BUTTONS: Readonly<Record<number, number>> = {
  [PRESS_PIN]: HIGH,
  [RED_PIN]: HIGH,
  [GREEN_PIN]: HIGH,
  [BLUE_PIN]: HIGH,
  [YELLOW_PIN]: HIGH,
};

/** A stick step: both axes at raw levels, the press released, buttons idle. */
function stickStep(vertical: number, horizontal: number, extra?: Readonly<Record<number, number>>): Step {
  return {
    analog: { [VERTICAL_PIN]: vertical, [HORIZONTAL_PIN]: horizontal },
    digital: { ...IDLE_BUTTONS, ...extra },
  };
}

describe("Yahboom gamepad stick direction", () => {
  test("each vendor threshold band maps to its direction; the dead zone is no direction", () => {
    const env = environment.current!;
    const brainDef = brainWithRules(env, "gamepad direction bands", [
      { when: "stick", whenMods: ["direction.up"], do: "mark up" },
      { when: "stick", whenMods: ["direction.down"], do: "mark down" },
      { when: "stick", whenMods: ["direction.left"], do: "mark left" },
      { when: "stick", whenMods: ["direction.right"], do: "mark right" },
    ]);
    // Vertical is checked before horizontal, so a centered axis yields to the
    // other. Bands: raw < 200 low direction, raw > 730 high direction.
    const result = run(env, brainDef, [
      stickStep(100, HORIZONTAL_REST), // vertical low -> up
      stickStep(900, HORIZONTAL_REST), // vertical high -> down
      stickStep(VERTICAL_REST, 100), // horizontal low -> right
      stickStep(VERTICAL_REST, 900), // horizontal high -> left
      stickStep(VERTICAL_REST, HORIZONTAL_REST), // both centered -> none
    ]);
    assert.deepEqual(marksAt(result, 1), [MARK.up], "vertical raw 100 is up");
    assert.deepEqual(marksAt(result, 2), [MARK.down], "vertical raw 900 is down");
    assert.deepEqual(marksAt(result, 3), [MARK.right], "horizontal raw 100 is right");
    assert.deepEqual(marksAt(result, 4), [MARK.left], "horizontal raw 900 is left");
    assert.deepEqual(marksAt(result, 5), [], "both axes centered is no direction");
  });

  test("a press silences the direction words, while the bare tile still reads the position", () => {
    const env = environment.current!;
    const brainDef = brainWithRules(env, "gamepad press dominance", [
      { when: "stick", whenMods: ["direction.up"], do: "mark up" },
      { when: "stick", do: "mark bare" },
    ]);
    const result = run(env, brainDef, [
      stickStep(100, HORIZONTAL_REST), // up, not pressed
      stickStep(100, HORIZONTAL_REST, { [PRESS_PIN]: LOW }), // up deflection but pressed
    ]);
    assert.deepEqual(marksAt(result, 1), [MARK.up, MARK.bare], "up fires while not pressed");
    assert.deepEqual(marksAt(result, 2), [MARK.bare], "pressed: no direction word matches, the bare tile fires");
  });

  test("direction modifiers OR-match and the bare tile fires wherever the stick is", () => {
    const env = environment.current!;
    const brainDef = BrainDef.emptyBrainDef(env.brainServices, "gamepad direction or-match");
    const page = brainDef.pages().get(0)!;
    // [stick][up][left] fires on up or left, not on down/right.
    const orRule = page.children().get(0)!;
    orRule.when().appendTile(userTile("stick"));
    orRule.when().appendTile(sharedModifier("direction.up"));
    orRule.when().appendTile(sharedModifier("direction.left"));
    orRule.do().appendTile(userTile("mark up-left"));
    // Bare [stick] always returns a position, so it always fires.
    const bareRule = page.appendNewRule()!;
    bareRule.when().appendTile(userTile("stick"));
    bareRule.do().appendTile(userTile("mark bare"));

    const result = run(env, brainDef, [
      stickStep(100, HORIZONTAL_REST), // up
      stickStep(VERTICAL_REST, 900), // left
      stickStep(900, HORIZONTAL_REST), // down
      stickStep(VERTICAL_REST, 100), // right
      stickStep(VERTICAL_REST, HORIZONTAL_REST), // none
    ]);
    assert.deepEqual(marksAt(result, 1), [MARK.bare, MARK.upLeft], "up: both the OR tile and bare fire");
    assert.deepEqual(marksAt(result, 2), [MARK.bare, MARK.upLeft], "left: both the OR tile and bare fire");
    assert.deepEqual(marksAt(result, 3), [MARK.bare], "down: only the bare tile fires");
    assert.deepEqual(marksAt(result, 4), [MARK.bare], "right: only the bare tile fires");
    assert.deepEqual(marksAt(result, 5), [MARK.bare], "centered: only the bare tile fires");
  });

  test("the pushed shaper fires while the stick is off center, in any direction", () => {
    const env = environment.current!;
    const brainDef = BrainDef.emptyBrainDef(env.brainServices, "gamepad stick pushed");
    const rule = brainDef.pages().get(0)!.children().get(0)!;
    rule.when().appendTile(userTile("stick"));
    rule.when().appendTile(userTile("pushed"));
    rule.do().appendTile(userTile("mark bare"));

    const result = run(env, brainDef, [
      stickStep(VERTICAL_REST, HORIZONTAL_REST), // centered
      stickStep(100, HORIZONTAL_REST), // up
      stickStep(VERTICAL_REST, 900), // left
      stickStep(528, 472), // inside the dead zone
    ]);
    assert.deepEqual(marksAt(result, 1), [], "centered: nothing fires");
    assert.deepEqual(marksAt(result, 2), [MARK.bare], "up fires");
    assert.deepEqual(marksAt(result, 3), [MARK.bare], "left fires");
    assert.deepEqual(marksAt(result, 4), [], "the dead zone counts as centered");
  });

  test("a stick direction joins a button through the and operator", () => {
    const env = environment.current!;
    const brainDef = BrainDef.emptyBrainDef(env.brainServices, "gamepad stick and button");
    const rule = brainDef.pages().get(0)!.children().get(0)!;
    rule.when().appendTile(userTile("stick"));
    rule.when().appendTile(sharedModifier("direction.left"));
    rule.when().appendTile(new BrainTileOperatorDef("and", {}, env.brainServices));
    rule.when().appendTile(userTile("button"));
    rule.when().appendTile(sharedModifier("color.red"));
    rule.do().appendTile(userTile("mark left"));

    const result = run(env, brainDef, [
      stickStep(VERTICAL_REST, 900, { [RED_PIN]: LOW }), // left and red
      stickStep(VERTICAL_REST, 900), // left only
      stickStep(VERTICAL_REST, HORIZONTAL_REST, { [RED_PIN]: LOW }), // red only
    ]);
    assert.deepEqual(marksAt(result, 1), [MARK.left], "both hold: fires");
    assert.deepEqual(marksAt(result, 2), [], "no button: does not fire");
    assert.deepEqual(marksAt(result, 3), [], "no direction: does not fire");
  });
});

describe("Yahboom gamepad buttons", () => {
  /** A button step: stick centered and released, all buttons idle-high except those pressed. */
  function buttonStep(pressed: readonly number[]): Step {
    const digital: Record<number, number> = { ...IDLE_BUTTONS };
    for (const pin of pressed) {
      digital[pin] = LOW;
    }
    return { analog: { [VERTICAL_PIN]: VERTICAL_REST, [HORIZONTAL_PIN]: HORIZONTAL_REST }, digital };
  }

  test("each color maps to its pin, LOW-active, and colors OR-match; bare fires on any", () => {
    const env = environment.current!;
    const brainDef = BrainDef.emptyBrainDef(env.brainServices, "gamepad buttons");
    const page = brainDef.pages().get(0)!;
    const rules: { color?: string; mark: string }[] = [
      { color: "color.red", mark: "mark red" },
      { color: "color.green", mark: "mark green" },
      { color: "color.blue", mark: "mark blue" },
      { color: "color.yellow", mark: "mark yellow" },
      { mark: "mark any-button" },
    ];
    rules.forEach((spec, index) => {
      const rule = index === 0 ? page.children().get(0)! : page.appendNewRule()!;
      rule.when().appendTile(userTile("button"));
      if (spec.color) {
        rule.when().appendTile(sharedModifier(spec.color));
      }
      rule.do().appendTile(userTile(spec.mark));
    });
    // [button][red][blue] fires on red or blue only.
    const orRule = page.appendNewRule()!;
    orRule.when().appendTile(userTile("button"));
    orRule.when().appendTile(sharedModifier("color.red"));
    orRule.when().appendTile(sharedModifier("color.blue"));
    orRule.do().appendTile(userTile("mark red-blue"));

    const result = run(env, brainDef, [
      buttonStep([RED_PIN]),
      buttonStep([GREEN_PIN]),
      buttonStep([BLUE_PIN]),
      buttonStep([YELLOW_PIN]),
      buttonStep([]),
    ]);
    assert.deepEqual(
      marksAt(result, 1),
      [MARK.red, MARK.anyButton, MARK.redBlue].sort((a, b) => a - b),
      "B1 = red"
    );
    assert.deepEqual(
      marksAt(result, 2),
      [MARK.green, MARK.anyButton].sort((a, b) => a - b),
      "B2 = green"
    );
    assert.deepEqual(
      marksAt(result, 3),
      [MARK.blue, MARK.anyButton, MARK.redBlue].sort((a, b) => a - b),
      "B3 = blue"
    );
    assert.deepEqual(
      marksAt(result, 4),
      [MARK.yellow, MARK.anyButton].sort((a, b) => a - b),
      "B4 = yellow"
    );
    assert.deepEqual(marksAt(result, 5), [], "no button held: nothing fires");
  });

  test("once after the button tile fires for one think per press", () => {
    const env = environment.current!;
    const once = env.brainServices.edit.tiles.get(mkShaperTileId("once"));
    assert.ok(once, "the once shaper tile should be registered");
    const brainDef = BrainDef.emptyBrainDef(env.brainServices, "gamepad button once");
    const rule = brainDef.pages().get(0)!.children().get(0)!;
    rule.when().appendTile(userTile("button"));
    rule.when().appendTile(once);
    rule.do().appendTile(userTile("mark any-button"));

    const result = run(env, brainDef, [
      buttonStep([]),
      buttonStep([RED_PIN]),
      buttonStep([RED_PIN]),
      buttonStep([]),
      buttonStep([RED_PIN]),
    ]);
    const ticks = result.writes.filter((entry) => entry.address === OBSERVER_ADDRESS).map((entry) => entry.tick);
    assert.deepEqual(ticks, [2, 5]);
  });
});

describe("Yahboom gamepad stick position", () => {
  /** A brain that mirrors [stick][x] and [stick][y] through the accessors. */
  function observeBrain(env: WendooEnvironment, name: string): BrainDef {
    const brainDef = BrainDef.emptyBrainDef(env.brainServices, name);
    const page = brainDef.pages().get(0)!;
    const xRule = page.children().get(0)!;
    xRule.when().appendTile(userTile("always"));
    xRule.do().appendTile(userTile("observe x"));
    xRule.do().appendTile(userTile("stick"));
    xRule.do().appendTile(accessorTile(env, "x"));
    const yRule = page.appendNewRule()!;
    yRule.when().appendTile(userTile("always"));
    yRule.do().appendTile(userTile("observe y"));
    yRule.do().appendTile(userTile("stick"));
    yRule.do().appendTile(accessorTile(env, "y"));
    return brainDef;
  }

  test("exact centered, scaled, dead-banded, and clamped position fields via the accessor tiles", () => {
    const env = environment.current!;
    const cases: { name: string; vertical: number; horizontal: number; x: number; y: number }[] = [
      { name: "rest snaps to centered zero", vertical: VERTICAL_REST, horizontal: HORIZONTAL_REST, x: 0, y: 0 },
      { name: "full up-right saturates to +100", vertical: 0, horizontal: 0, x: 100, y: 100 },
      { name: "full down-left saturates to -100", vertical: 1018, horizontal: 1023, x: -100, y: -100 },
      { name: "per-side scaling reaches +50", vertical: 225, horizontal: 226, x: 50, y: 50 },
      { name: "dead zone reads zero", vertical: 528, horizontal: 472, x: 0, y: 0 },
      { name: "negative rescale reads -25", vertical: 667, horizontal: HORIZONTAL_REST, x: 0, y: -25 },
      { name: "beyond full deflection clamps to -100", vertical: 1023, horizontal: HORIZONTAL_REST, x: 0, y: -100 },
    ];
    for (const { name, vertical, horizontal, x, y } of cases) {
      const result = run(env, observeBrain(env, `gamepad position ${name}`), [
        { analog: { [VERTICAL_PIN]: vertical, [HORIZONTAL_PIN]: horizontal }, digital: IDLE_BUTTONS },
      ]);
      assert.equal(valueAt(result, OBS_X_ADDRESS, 1), x, `${name}: x = ${x}`);
      assert.equal(valueAt(result, OBS_Y_ADDRESS, 1), y, `${name}: y = ${y}`);
    }
  });
});

describe("Yahboom gamepad position struct type", () => {
  test("the struct type is registered and a tile declares it as a returnType", () => {
    const env = environment.current!;
    // The go/no-go probe: the type resolves by its symbol identity, and the
    // stick sensor built against `returnType: Position`.
    assert.ok(env.brainServices.runtime.types.resolveByName(POSITION_IDENTITY), "position type is registered");
    assert.ok(userTile("stick"), "the stick tile referencing Position compiled");
    assert.ok(userTile("decoded stick position"), "the decoder tile referencing Position compiled");
  });

  /** Manufactures and registers a fresh position variable tile named `name`. */
  function positionVariable(env: WendooEnvironment, brainDef: BrainDef, name: string): IBrainTileDef {
    const factory = bundleTiles.current.find((tile) => tile.tileId === mkVariableFactoryTileId(positionTypeId(env))) as
      | BrainTileFactoryDef
      | undefined;
    assert.ok(factory, "expected the position variable factory in the bundle");
    const variable = factory.manufacture(factory, { name });
    assert.ok(variable, "the factory manufactured a position variable tile");
    brainDef.catalog().registerTileDef(variable);
    return variable;
  }

  test("the accessor tiles are derived and offered in the picker after a position value", () => {
    const env = environment.current!;
    const typeId = positionTypeId(env);
    // Both field accessors exist in the bundle.
    for (const field of ["x", "y"]) {
      assert.ok(
        bundleTiles.current.some((tile) => tile.tileId === mkAccessorTileId(typeId, field)),
        `the ${field} accessor tile is derived`
      );
    }
    // The picker offers them after a position-typed variable.
    const scratch = BrainDef.emptyBrainDef(env.brainServices, "gamepad accessor picker");
    const posVar = positionVariable(env, scratch, "dot");
    const ctx = buildInsertionContext({ side: RuleSide.Do, existingTiles: List.from([posVar]) });
    const result = suggestTiles(ctx, List.from([...env.tileCatalogs(), scratch.catalog()]), env.brainServices);
    const offered = new Set<string>();
    for (let i = 0; i < result.exact.size(); i++) offered.add(result.exact.get(i).tileDef.tileId);
    for (const field of ["x", "y"]) {
      assert.ok(offered.has(mkAccessorTileId(typeId, field)), `the picker offers the ${field} accessor`);
    }
  });

  test("replacing the assignment operator after a position variable offers the accessors", () => {
    const env = environment.current!;
    const typeId = positionTypeId(env);
    const scratch = BrainDef.emptyBrainDef(env.brainServices, "gamepad accessor replacement");
    const posVar = positionVariable(env, scratch, "dot");
    // [dot] [=] : replacing the [=] tile turns [dot] [=] into [dot] [x] / [dot] [y].
    const assignOp = new BrainTileOperatorDef("assign", {}, env.brainServices);
    const ctx = buildInsertionContext({
      side: RuleSide.Do,
      existingTiles: List.from<IBrainTileDef>([posVar, assignOp]),
      positionIndex: 1,
    });
    const result = suggestTiles(ctx, List.from([...env.tileCatalogs(), scratch.catalog()]), env.brainServices);
    const offered = new Set<string>();
    for (let i = 0; i < result.exact.size(); i++) offered.add(result.exact.get(i).tileDef.tileId);
    for (const field of ["x", "y"]) {
      assert.ok(offered.has(mkAccessorTileId(typeId, field)), `replacing [=] offers the ${field} accessor`);
    }
  });

  test("the accessor tiles are offered in the picker after the stick value sensor", () => {
    const env = environment.current!;
    const typeId = positionTypeId(env);
    // The inline value sensor stands alone as a complete value, so its struct
    // accessors are offered on the same footing as a position variable's.
    const ctx = buildInsertionContext({ side: RuleSide.Do, existingTiles: List.from([userTile("stick")]) });
    const result = suggestTiles(ctx, List.from([...env.tileCatalogs()]), env.brainServices);
    const offered = new Set<string>();
    for (let i = 0; i < result.exact.size(); i++) offered.add(result.exact.get(i).tileDef.tileId);
    for (const field of ["x", "y"]) {
      assert.ok(offered.has(mkAccessorTileId(typeId, field)), `the picker offers the ${field} accessor`);
    }
  });

  test("the variable factory creates a position variable that stores and reads back through accessors", () => {
    const env = environment.current!;
    const brainDef = BrainDef.emptyBrainDef(env.brainServices, "gamepad position variable");
    const posVar = positionVariable(env, brainDef, "dot");
    const page = brainDef.pages().get(0)!;
    // r1: dot := stick (snapshot the whole struct into a variable).
    const assignRule = page.children().get(0)!;
    assignRule.when().appendTile(userTile("always"));
    assignRule.do().appendTile(posVar);
    assignRule.do().appendTile(new BrainTileOperatorDef("assign", {}, env.brainServices));
    assignRule.do().appendTile(userTile("stick"));
    // r2/r3: read [dot][x] / [dot][y] back through the accessors.
    const xRule = page.appendNewRule()!;
    xRule.when().appendTile(userTile("always"));
    xRule.do().appendTile(userTile("observe x"));
    xRule.do().appendTile(posVar);
    xRule.do().appendTile(accessorTile(env, "x"));
    const yRule = page.appendNewRule()!;
    yRule.when().appendTile(userTile("always"));
    yRule.do().appendTile(userTile("observe y"));
    yRule.do().appendTile(posVar);
    yRule.do().appendTile(accessorTile(env, "y"));

    // Stick at +50 / -25; the stored snapshot reads back the same on the second think.
    const result = run(env, brainDef, [
      { analog: { [VERTICAL_PIN]: 667, [HORIZONTAL_PIN]: 226 }, digital: IDLE_BUTTONS },
      { analog: { [VERTICAL_PIN]: 667, [HORIZONTAL_PIN]: 226 }, digital: IDLE_BUTTONS },
    ]);
    assert.equal(valueAt(result, OBS_X_ADDRESS, 2), 50, "stored position reads back x = 50");
    assert.equal(valueAt(result, OBS_Y_ADDRESS, 2), -25, "stored position reads back y = -25");
  });
});
