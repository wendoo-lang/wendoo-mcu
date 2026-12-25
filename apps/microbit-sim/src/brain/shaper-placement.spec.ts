/**
 * Core shapers in the micro:bit environment: where the tile picker offers them
 * on the WHEN side, and that a rule holding one builds.
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { List } from "@wendoo/core";
import {
  CoreHostActions,
  mkActuatorTileId,
  mkSensorTileId,
  mkShaperTileId,
  type WendooEnvironment,
} from "@wendoo/core/app";
import { type IBrainTileDef, RuleSide } from "@wendoo/core/brain";
import { buildInsertionContext, suggestTiles } from "@wendoo/core/brain/language-service";
import { BrainDef } from "@wendoo/core/brain/model";
import { createMicroBitV2Environment, MicroBitV2HostActions } from "@wendoo/wodal/targets/microbit-v2";

const kButtonA = mkSensorTileId(MicroBitV2HostActions.ButtonA.key);
const kOnce = mkShaperTileId(CoreHostActions.Once.key);

function tile(env: WendooEnvironment, tileId: string): IBrainTileDef {
  const found = env.brainServices.edit.tiles.get(tileId);
  assert.ok(found, `tile ${tileId} should be registered`);
  return found;
}

/** The tiles offered next on a WHEN side holding `tileIds`. */
function offeredAfter(env: WendooEnvironment, tileIds: readonly string[]): IBrainTileDef[] {
  const services = env.brainServices;
  const existingTiles = List.from(tileIds.map((tileId) => tile(env, tileId)));
  const context = buildInsertionContext({ side: RuleSide.When, existingTiles });
  const { exact, withConversion } = suggestTiles(context, List.from([services.edit.tiles]), services);
  return [...exact.toArray(), ...withConversion.toArray()].map((suggestion) => suggestion.tileDef);
}

describe("core shapers on the micro:bit", () => {
  test("`once` is offered after the button A sensor", () => {
    const offered = offeredAfter(createMicroBitV2Environment(), [kButtonA]);
    assert.ok(offered.some((tileDef) => tileDef.tileId === kOnce));
  });

  test("no shaper is offered as the first tile of an empty WHEN side", () => {
    const offered = offeredAfter(createMicroBitV2Environment(), []);
    assert.ok(offered.length > 0);
    assert.deepEqual(
      offered.filter((tileDef) => tileDef.kind === "shaper").map((tileDef) => tileDef.tileId),
      []
    );
  });

  test("WHEN [button A] [once] DO [set pixel] builds into an active brain", () => {
    const env = createMicroBitV2Environment();
    const brainDef = BrainDef.emptyBrainDef(env.brainServices, "once per press");
    const rule = brainDef.pages().get(0)!.children().get(0)!;
    rule.when().appendTile(tile(env, kButtonA));
    rule.when().appendTile(tile(env, kOnce));
    rule.do().appendTile(tile(env, mkActuatorTileId(MicroBitV2HostActions.DisplaySetPixel.key)));

    assert.equal(env.createBrain(brainDef).status, "active");
  });
});
