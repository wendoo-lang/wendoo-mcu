/**
 * What the micro:bit module says reads a sensor of the board: each tile and
 * each host function with one of the `MicroBitV2CapabilityBits`, and no tile
 * that requires one, since a tile with a required bit provides it. Also which
 * tiles sense a deliberate act of the user.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { CoreCapabilityBits } from "@wendoo/core/app";
import type { BitSet } from "@wendoo/core/util";
import { createMicroBitV2Environment } from "./environment";
import { MicroBitV2CapabilityBits, MicroBitV2HostActions, MicroBitV2HostFuncId } from "./tile-ids";

type BitName = keyof typeof MicroBitV2CapabilityBits;

const BIT_NAMES = Object.keys(MicroBitV2CapabilityBits) as BitName[];

function namesIn(bits: Pick<BitSet, "get"> | undefined): BitName[] {
  return BIT_NAMES.filter((name) => bits !== undefined && bits.get(MicroBitV2CapabilityBits[name]) !== 0);
}

test("the gesture, light level and temperature sensors alone have a sensor's bit, and no tile requires one", () => {
  const found: Record<string, BitName[]> = {};
  for (const tile of createMicroBitV2Environment().brainServices.edit.tiles.getAll().toArray()) {
    assert.deepEqual(namesIn(tile.requirements()), [], tile.tileId);
    const names = namesIn(tile.capabilities());
    if (names.length > 0) found[tile.tileId] = names;
  }

  assert.deepEqual(found, {
    [`tile.sensor->${MicroBitV2HostActions.Gesture.key}`]: ["Motion"],
    [`tile.sensor->${MicroBitV2HostActions.LightLevel.key}`]: ["LightLevel"],
    [`tile.sensor->${MicroBitV2HostActions.Temperature.key}`]: ["Temperature"],
  });
});

test("the buttons, the logo and the gesture alone are user activation", () => {
  const { edit, runtime } = createMicroBitV2Environment().brainServices;
  const tiles = edit.tiles.getAll().toArray();
  const { ButtonA, ButtonB, ButtonAB, ButtonLogo, Gesture } = MicroBitV2HostActions;
  assert.deepEqual(
    tiles
      .filter((tile) => tile.capabilities().get(CoreCapabilityBits.UserActivation) !== 0)
      .map((tile) => tile.tileId)
      .sort(),
    [ButtonA, ButtonB, ButtonAB, ButtonLogo, Gesture].map(({ key }) => `tile.sensor->${key}`).sort()
  );
  assert.ok(tiles.every((tile) => tile.requirements().get(CoreCapabilityBits.UserActivation) === 0));
  // A user tile takes on the bits of the host functions its code reaches.
  for (const id of Object.values(MicroBitV2HostFuncId)) {
    if (typeof id !== "number") continue;
    const entry = runtime.functions.getSyncById(id) ?? runtime.functions.getAsyncById(id);
    assert.ok(!entry?.capabilities?.get(CoreCapabilityBits.UserActivation));
  }
});

test("the reads of the accelerometer, the light level and the temperature alone have a sensor's bit", () => {
  const { functions } = createMicroBitV2Environment().brainServices.runtime;
  const found: Record<string, BitName[]> = {};
  for (const [member, id] of Object.entries(MicroBitV2HostFuncId)) {
    if (typeof id !== "number") continue;
    const entry = functions.getSyncById(id) ?? functions.getAsyncById(id);
    const names = namesIn(entry?.capabilities);
    if (names.length > 0) found[member] = names;
  }

  assert.deepEqual(found, {
    AccelerometerGetX: ["Motion"],
    AccelerometerGetY: ["Motion"],
    AccelerometerGetZ: ["Motion"],
    AccelerometerGetPitchRadians: ["Motion"],
    AccelerometerGetRollRadians: ["Motion"],
    AccelerometerGetPitch: ["Motion"],
    AccelerometerGetRoll: ["Motion"],
    AccelerometerGetGesture: ["Motion"],
    DisplayGetLightLevel: ["LightLevel"],
    ThermometerGetTemperature: ["Temperature"],
  });
});
