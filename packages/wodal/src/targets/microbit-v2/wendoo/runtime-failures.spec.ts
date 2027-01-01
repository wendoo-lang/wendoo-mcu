/** What the runtime does with a program that cannot start, or that throws as it runs. */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { List } from "@wendoo/core";
import {
  ErrorCode,
  type LinkedBrainProgram,
  type LinkedBrainProgramJson,
  linkedBrainProgramFromJson,
  Op,
} from "@wendoo/core/runtime";
import { getWodalDeviceProfile, WodalDeviceProfileId } from "../../../wendoo/device-profile";
import { WodalProgramLoadValidationCode } from "../../../wendoo/program-load";
import { createMicroBitV2Environment } from "./environment";
import { WodalMicroBitRuntime } from "./runtime";

const profile = getWodalDeviceProfile(WodalDeviceProfileId.MICROBIT_V2);

/** A program without rules whose function 0 throws, with `system` run by it at the start or on every think. */
function imageWith(system: { initFuncId?: number; thinkFuncId?: number }) {
  const json: LinkedBrainProgramJson = {
    program: {
      version: 1,
      functions: [{ code: [{ op: Op.PUSH_CONST_VAL, a: 0 }, { op: Op.THROW }], numParams: 0, numLocals: 0 }],
      constantPools: {
        numbers: [],
        strings: [],
        values: [{ t: "err", e: { code: ErrorCode.ScriptError, message: "boom" } }],
      },
      types: [],
      variableNames: [],
      entryPoint: 0,
      actions: [],
      ruleFuncIds: [],
      ruleAncestors: [],
    },
    pages: [{ pageIndex: 0, pageId: "page", pageName: "Page", rootRuleFuncIds: [], actionCallSites: [] }],
  };
  const linked = linkedBrainProgramFromJson(json);
  const program: LinkedBrainProgram = {
    ...linked,
    program: { ...linked.program, systems: List.from([{ name: "driver", storeSlot: 0, ...system }]) },
  };
  return profile.createProgramImage(program);
}

describe("a program that fails in the runtime", () => {
  it("as it starts is refused with a code, and leaves the runtime without a program", () => {
    const faults: string[] = [];
    const runtime = new WodalMicroBitRuntime({
      environment: createMicroBitV2Environment(),
      vmEvents: { onFiberFault: ({ err }) => faults.push(err.message) },
    });
    const loaded = runtime.loadWodalProgramImage(imageWith({ initFuncId: 0 }));
    assert.deepEqual(loaded.ok ? [] : loaded.errors.map(({ code }) => code), [
      WodalProgramLoadValidationCode.STARTUP_FAILED,
    ]);
    assert.deepEqual(faults, ["boom"]);
    assert.equal(runtime.brainEvents(), undefined);
    runtime.tick(16);
    assert.equal(runtime.snapshot().time, 0);
  });

  it("as it runs has the tick throw once, and is unloaded", () => {
    const runtime = new WodalMicroBitRuntime({ environment: createMicroBitV2Environment() });
    assert.ok(runtime.loadWodalProgramImage(imageWith({ thinkFuncId: 0 })).ok);
    runtime.microbit.display.setPixelValue(0, 0, 255);
    assert.throws(() => runtime.tick(16));
    assert.equal(runtime.brainEvents(), undefined);
    assert.equal(runtime.microbit.display.getPixelValue(0, 0), 0);
    runtime.tick(16);
    assert.equal(runtime.snapshot().time, 0);
  });
});
