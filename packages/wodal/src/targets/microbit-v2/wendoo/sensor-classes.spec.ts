/**
 * The class of every sensor the micro:bit module registers.
 *
 * A sensor is inline unless it declares `headOnly`. The three radio receive
 * sensors are head-only: each advances its own read cursor and writes the
 * output tiles other tiles of its rule read. The table names every sensor the
 * module registers, so a sensor added without a class stated here fails it.
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { coreModule, createWendooEnvironment } from "@wendoo/core";
import { isActionTileDef, isHeadOnlyTileDef } from "@wendoo/core/brain";
import { createMicroBitV2Environment } from "./environment";
import { MicroBitV2HostActions } from "./tile-ids";

/** Every sensor of the module, by action key, and its class. */
const kSensorClasses: Record<string, "inline" | "head-only"> = {
  [MicroBitV2HostActions.ButtonA.key]: "inline",
  [MicroBitV2HostActions.ButtonB.key]: "inline",
  [MicroBitV2HostActions.ButtonAB.key]: "inline",
  [MicroBitV2HostActions.ButtonLogo.key]: "inline",
  [MicroBitV2HostActions.Gesture.key]: "inline",
  [MicroBitV2HostActions.LightLevel.key]: "inline",
  [MicroBitV2HostActions.Temperature.key]: "inline",
  [MicroBitV2HostActions.RadioReceiveNumber.key]: "head-only",
  [MicroBitV2HostActions.RadioReceiveString.key]: "head-only",
  [MicroBitV2HostActions.RadioReceiveBuffer.key]: "head-only",
};

describe("the class of every sensor the micro:bit module registers", () => {
  test("each is the class the table states, and none is unnamed", () => {
    const core = createWendooEnvironment({ modules: [coreModule()] }).brainServices.edit.tiles;
    const catalog = createMicroBitV2Environment().brainServices.edit.tiles;
    const registered: Record<string, "inline" | "head-only"> = {};
    for (const tile of catalog.getAll().toArray()) {
      if (tile.kind !== "sensor" || !isActionTileDef(tile) || core.has(tile.tileId)) continue;
      registered[tile.action.key] = isHeadOnlyTileDef(tile) ? "head-only" : "inline";
    }
    assert.deepEqual(registered, kSensorClasses);
  });
});
