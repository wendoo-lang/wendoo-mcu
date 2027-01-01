import assert from "node:assert/strict";
import { describe, it, mock } from "node:test";
import {
  BrainDef,
  CoreTypeIds,
  coreModule,
  createWendooEnvironment,
  mkActuatorTileId,
  mkModifierTileId,
  mkNumberValue,
  mkSensorTileId,
  type WendooEnvironment,
} from "@wendoo/core/app";
import { __test__appendTile } from "@wendoo/core/brain/__test__";
import type { BrainPageDef } from "@wendoo/core/brain/model";
import { ErrorCode, type LinkedBrainProgramJson, linkedBrainProgramFromJson, Op } from "@wendoo/core/runtime";
import {
  buildWodalProgramImage,
  getWodalDeviceProfile,
  type WodalBuildInput,
  WodalDeviceProfileId,
  WodalProgramLoadValidationCode,
} from "@wendoo/wodal";
import {
  createMicroBitV2Environment,
  MicroBitV2HostActions,
  WodalMicroBitV2ModifierId,
} from "@wendoo/wodal/targets/microbit-v2";
import { type InstanceFiberFault, type InstanceIdentity, MicrobitSimulator } from "./simulator";

/**
 * Hand-authors a minimal program image whose single root rule throws an
 * uncaught error carrying `message`, so loading it and ticking raises a VM
 * fiber fault with that verbatim message.
 */
function buildFaultingImage(message: string) {
  const profile = getWodalDeviceProfile(WodalDeviceProfileId.MICROBIT_V2);
  const json: LinkedBrainProgramJson = {
    program: {
      version: 1,
      functions: [
        {
          code: [{ op: Op.PUSH_CONST_VAL, a: 0 }, { op: Op.THROW }],
          numParams: 0,
          numLocals: 0,
        },
      ],
      constantPools: {
        numbers: [],
        strings: [],
        values: [{ t: "err", e: { code: ErrorCode.ScriptError, message } }],
      },
      types: [],
      variableNames: [],
      entryPoint: 0,
      actions: [],
      ruleFuncIds: [0],
      ruleAncestors: [],
    },
    pages: [
      {
        pageIndex: 0,
        pageId: "faulting-page",
        pageName: "Faulting",
        rootRuleFuncIds: [0],
        actionCallSites: [],
      },
    ],
  };
  return profile.createProgramImage(linkedBrainProgramFromJson(json));
}

function microbitEnvironment(): WendooEnvironment {
  return createMicroBitV2Environment();
}

/** Builds a minimal, API-generated program image so a loaded instance has something to tick. */
function buildMinimalImage(env: WendooEnvironment) {
  const brainDef = env.withServices((services) => BrainDef.emptyBrainDef(services, "test brain"));
  const built = buildWodalProgramImage({
    brainDef,
    environment: env,
    deviceProfile: getWodalDeviceProfile(WodalDeviceProfileId.MICROBIT_V2),
  });
  if (!built.ok) {
    assert.fail("expected a successful build");
  }
  return built.image;
}

/** Builds the button-A -> set-pixel brain as a WODAL build input, through the tile API. */
function buttonDisplayInput(env: WendooEnvironment): WodalBuildInput {
  const services = env.brainServices;
  const sensorTile = services.edit.tiles.get(mkSensorTileId(MicroBitV2HostActions.ButtonA.key))!;
  const actuatorTile = services.edit.tiles.get(mkActuatorTileId(MicroBitV2HostActions.DisplaySetPixel.key))!;
  const brainDef = BrainDef.emptyBrainDef(services, "button display");
  const rule = brainDef.pages().get(0)!.children().get(0)!;
  __test__appendTile(rule.when(), sensorTile);
  __test__appendTile(rule.do(), actuatorTile);
  return { brainDef, environment: env, deviceProfile: getWodalDeviceProfile(WodalDeviceProfileId.MICROBIT_V2) };
}

/** Builds a `WHEN button A held DO radio send <value>` sender brain through the tile API. */
function radioSenderInput(env: WendooEnvironment, value: number): WodalBuildInput {
  const services = env.brainServices;
  const sensorTile = services.edit.tiles.get(mkSensorTileId(MicroBitV2HostActions.ButtonA.key))!;
  const heldTile = services.edit.tiles.get(mkModifierTileId(WodalMicroBitV2ModifierId.Held))!;
  const sendTile = services.edit.tiles.get(mkActuatorTileId(MicroBitV2HostActions.RadioSend.key))!;
  const brainDef = BrainDef.emptyBrainDef(services, "radio sender");
  const rule = brainDef.pages().get(0)!.children().get(0)!;
  __test__appendTile(rule.when(), sensorTile);
  __test__appendTile(rule.when(), heldTile);
  __test__appendTile(rule.do(), sendTile);
  rule.do().appendTile(
    services.edit.tileBuilder.createLiteralTileDef(brainDef.catalog(), CoreTypeIds.Number, mkNumberValue(value), {
      valueLabel: String(value),
      persist: true,
    })
  );
  return { brainDef, environment: env, deviceProfile: getWodalDeviceProfile(WodalDeviceProfileId.MICROBIT_V2) };
}

/** Builds a `WHEN radio receive number DO set pixel (0,0)` receiver brain through the tile API. */
function radioReceiverInput(env: WendooEnvironment): WodalBuildInput {
  const services = env.brainServices;
  const sensorTile = services.edit.tiles.get(mkSensorTileId(MicroBitV2HostActions.RadioReceiveNumber.key))!;
  const actuatorTile = services.edit.tiles.get(mkActuatorTileId(MicroBitV2HostActions.DisplaySetPixel.key))!;
  const brainDef = BrainDef.emptyBrainDef(services, "radio receiver");
  const rule = brainDef.pages().get(0)!.children().get(0)!;
  __test__appendTile(rule.when(), sensorTile);
  __test__appendTile(rule.do(), actuatorTile);
  return { brainDef, environment: env, deviceProfile: getWodalDeviceProfile(WodalDeviceProfileId.MICROBIT_V2) };
}

/** An instance for each of `ids`, each of a brain of its own. */
function identities(...ids: readonly string[]): InstanceIdentity[] {
  return ids.map((id) => ({ id, brainId: `brain-of-${id}`, color: "blue" }));
}

describe("MicrobitSimulator instance lifecycle", () => {
  it("starts with no instance", () => {
    const sim = new MicrobitSimulator(microbitEnvironment());
    assert.equal(sim.getInstances().length, 0);
    assert.equal(sim.sharedMedium().size(), 0);
  });

  it("stands an added instance after the others of its brain", () => {
    const sim = new MicrobitSimulator(microbitEnvironment());
    const first = sim.addInstance("brain-1", "blue");
    const ofOther = sim.addInstance("brain-2", "red");
    const second = sim.addInstance("brain-1", "green");
    assert.deepEqual(sim.getInstances(), [first, second, ofOther]);
    assert.deepEqual([second.brainId, second.color], ["brain-1", "green"]);
  });

  it("add and remove update the list and medium registration", () => {
    const sim = new MicrobitSimulator(microbitEnvironment());
    const first = sim.addInstance("brain-1", "blue");
    const second = sim.addInstance("brain-2", "blue");

    assert.equal(sim.getInstances().length, 2);
    assert.equal(sim.sharedMedium().has(second.id), true);

    sim.removeInstance(second.id);
    assert.equal(sim.getInstances().length, 1);
    assert.equal(sim.sharedMedium().has(second.id), false);
    assert.equal(sim.sharedMedium().has(first.id), true);
    assert.equal(sim.sharedMedium().size(), 1);
  });

  it("notifies instance-list subscribers on add and remove", () => {
    const sim = new MicrobitSimulator(microbitEnvironment());
    let notifications = 0;
    const unsubscribe = sim.subscribeToInstances(() => {
      notifications++;
    });
    const created = sim.addInstance("brain-1", "blue");
    sim.removeInstance(created.id);
    unsubscribe();
    assert.equal(notifications, 2);
  });

  it("setInstances makes the fleet the given instances, keeps those it has, and re-registers the medium", () => {
    const env = microbitEnvironment();
    const sim = new MicrobitSimulator(env);
    const [kept, dropped, moved] = sim.setInstances(identities("kept", "dropped", "moved"));
    sim.flash("kept", buttonDisplayInput(env));

    const next: InstanceIdentity[] = [
      ...identities("new"),
      { ...identities("moved")[0]!, brainId: "another" },
      ...identities("kept"),
    ];
    const fleet = sim.setInstances(next);

    assert.deepEqual(
      fleet.map(({ id, brainId, color }) => ({ id, brainId, color })),
      next
    );
    assert.equal(sim.getInstances(), fleet);
    assert.equal(fleet[2], kept);
    assert.equal(kept!.flashState.status, "loaded");
    assert.notEqual(fleet[1], moved);
    assert.equal(sim.sharedMedium().has(dropped!.id), false);
    assert.equal(sim.sharedMedium().size(), 3);
    for (const { id } of next) {
      assert.equal(sim.sharedMedium().has(id), true);
    }
  });

  it("setInstances to an empty list leaves an empty fleet", () => {
    const sim = new MicrobitSimulator(microbitEnvironment());
    sim.addInstance("brain-1", "blue");
    sim.setInstances([]);
    assert.equal(sim.getInstances().length, 0);
    assert.equal(sim.sharedMedium().size(), 0);
  });
});

describe("MicrobitSimulator tick driver", () => {
  it("ticks the list with unloaded instances without throwing or advancing their time", () => {
    const sim = new MicrobitSimulator(microbitEnvironment());
    sim.addInstance("brain-1", "blue");
    sim.tick(16);
    for (const instance of sim.getInstances()) {
      assert.equal(instance.snapshot().time, 0);
    }
  });

  it("advances each loaded instance's time independently with no cross-instance leakage", () => {
    const env = microbitEnvironment();
    const sim = new MicrobitSimulator(env);
    const a = sim.addInstance("brain-1", "blue");
    const b = sim.addInstance("brain-2", "blue");

    assert.deepEqual(a.runtime.loadWodalProgramImage(buildMinimalImage(env)), { ok: true });
    assert.deepEqual(b.runtime.loadWodalProgramImage(buildMinimalImage(env)), { ok: true });

    a.tick(16);
    assert.equal(a.snapshot().time, 16);
    assert.equal(b.snapshot().time, 0);

    b.tick(32);
    assert.equal(b.snapshot().time, 32);
    assert.equal(a.snapshot().time, 16);
  });
});

describe("MicrobitSimulator flash", () => {
  it("flashes the selected brain onto an instance and runs it", () => {
    const env = microbitEnvironment();
    const sim = new MicrobitSimulator(env);
    const instance = sim.addInstance("brain-1", "blue");

    sim.flash(instance.id, buttonDisplayInput(env));

    assert.deepEqual(instance.flashState, { status: "loaded" });

    instance.tick(16);
    assert.equal(instance.microbit.display.getPixelValue(0, 0), 0);

    instance.microbit.setButtonPressed("A", true);
    instance.tick(32);
    assert.equal(instance.microbit.display.getPixelValue(0, 0), 255);
  });

  it("flashes one instance without affecting another", () => {
    const env = microbitEnvironment();
    const sim = new MicrobitSimulator(env);
    const a = sim.addInstance("brain-1", "blue");
    const b = sim.addInstance("brain-2", "blue");

    sim.flash(a.id, buttonDisplayInput(env));
    assert.equal(a.flashState.status, "loaded");
    assert.deepEqual(b.flashState, { status: "empty" });

    a.tick(16); // baseline: button up, establishes the released state for the edge
    a.microbit.setButtonPressed("A", true);
    a.tick(32);
    assert.equal(a.microbit.display.getPixelValue(0, 0), 255);
    assert.equal(b.microbit.display.getPixelValue(0, 0), 0);
  });

  it("re-flashing replaces the loaded program on that instance", () => {
    const env = microbitEnvironment();
    const sim = new MicrobitSimulator(env);
    const instance = sim.addInstance("brain-1", "blue");

    sim.flash(instance.id, buttonDisplayInput(env));
    const before = instance.flashState;
    sim.flash(instance.id, buttonDisplayInput(env));
    assert.notEqual(instance.flashState, before);
    assert.deepEqual(instance.flashState, { status: "loaded" });
  });

  it("classifies a build/link failure into the failed flash state without throwing", () => {
    const env = microbitEnvironment();
    const sim = new MicrobitSimulator(env);
    const instance = sim.addInstance("brain-1", "blue");

    // Build the brain against the microbit env, then link it in a core-only env (missing the
    // microbit actions) to force a link failure.
    const input = buttonDisplayInput(env);
    const coreOnly = createWendooEnvironment({ modules: [coreModule()] });
    sim.flash(instance.id, { ...input, environment: coreOnly });

    assert.equal(instance.flashState.status, "failed");
    if (instance.flashState.status !== "failed") {
      assert.fail("expected a failed flash state");
    }
    assert.ok(instance.flashState.errors.length > 0);
  });

  it("reflash heals an instance whose brain could not be built", () => {
    const env = microbitEnvironment();
    const sim = new MicrobitSimulator(env);
    const instance = sim.addInstance("brain-1", "blue");

    // A link failure (core-only env lacks the microbit actions) leaves the instance failed.
    const coreOnly = createWendooEnvironment({ modules: [coreModule()] });
    sim.flash(instance.id, { ...buttonDisplayInput(env), environment: coreOnly });
    assert.equal(instance.flashState.status, "failed");

    sim.reflash("brain-1", buttonDisplayInput(env));
    assert.deepEqual(instance.flashState, { status: "loaded" });
  });

  it("a failed reflash unloads the previously loaded program and blanks the device", () => {
    const env = microbitEnvironment();
    const sim = new MicrobitSimulator(env);
    const instance = sim.addInstance("brain-1", "blue");

    // Load a good program and light a pixel so a running program is observable.
    sim.flash(instance.id, buttonDisplayInput(env));
    instance.tick(16);
    instance.microbit.setButtonPressed("A", true);
    instance.tick(32);
    assert.equal(instance.microbit.display.getPixelValue(0, 0), 255);

    // Reflashing with a broken build (core-only env lacks the microbit actions) fails.
    const coreOnly = createWendooEnvironment({ modules: [coreModule()] });
    sim.reflash("brain-1", { ...buttonDisplayInput(env), environment: coreOnly });

    // The runtime is unloaded: device reset (display cleared, time back to zero), tick now a no-op.
    assert.equal(instance.flashState.status, "failed");
    assert.equal(instance.microbit.display.getPixelValue(0, 0), 0);
    assert.equal(instance.snapshot().time, 0);
    instance.tick(16);
    assert.equal(instance.snapshot().time, 0);
  });

  it("surfaces a failed flash's diagnostics under its brain, verbatim and deduplicated", () => {
    const env = microbitEnvironment();
    const sim = new MicrobitSimulator(env);
    const instance = sim.addInstance("brain-1", "blue");

    const coreOnly = createWendooEnvironment({ modules: [coreModule()] });
    sim.flash(instance.id, { ...buttonDisplayInput(env), environment: coreOnly });

    const failed = instance.flashState;
    if (failed.status !== "failed") {
      assert.fail("expected a failed flash state");
    }
    // The brain-keyed diagnostics are exactly the failed flash's errors, verbatim.
    assert.deepEqual(sim.flashDiagnosticsForBrain("brain-1"), failed.errors);
    assert.ok(failed.errors.length > 0);
    // A brain with no failed instance surfaces nothing.
    assert.deepEqual(sim.flashDiagnosticsForBrain("brain-2"), []);
  });

  it("a thrown link error fails the flash and unloads, surfacing the thrown message verbatim", () => {
    const env = microbitEnvironment();
    const sim = new MicrobitSimulator(env);
    const instance = sim.addInstance("brain-1", "blue");

    // Load a good program first so there is a running program to unload.
    sim.flash(instance.id, buttonDisplayInput(env));
    instance.tick(16);
    instance.microbit.setButtonPressed("A", true);
    instance.tick(32);
    assert.equal(instance.microbit.display.getPixelValue(0, 0), 255);

    // An environment whose linkBrain throws must not float an unhandled rejection.
    const throwingEnv = {
      linkBrain() {
        throw new Error("linker exploded");
      },
    } as unknown as WendooEnvironment;
    assert.doesNotThrow(() => {
      sim.reflash("brain-1", { ...buttonDisplayInput(env), environment: throwingEnv });
    });

    assert.equal(instance.flashState.status, "failed");
    assert.equal(instance.microbit.display.getPixelValue(0, 0), 0);
    const diags = sim.flashDiagnosticsForBrain("brain-1");
    assert.equal(diags.length, 1);
    assert.equal(diags[0]!.message, "linker exploded");
  });

  it("notifies instance-list subscribers when flash state changes", () => {
    const env = microbitEnvironment();
    const sim = new MicrobitSimulator(env);
    const instance = sim.addInstance("brain-1", "blue");
    let notifications = 0;
    const unsubscribe = sim.subscribeToInstances(() => {
      notifications++;
    });
    sim.flash(instance.id, buttonDisplayInput(env));
    unsubscribe();
    assert.equal(notifications, 1);
  });

  it("reflash lets an instance that runs the same program run on, and gives it to those that do not", () => {
    const env = microbitEnvironment();
    const sim = new MicrobitSimulator(env);
    const same = sim.addInstance("brain-1", "blue");
    const other = sim.addInstance("brain-1", "blue");
    const failed = sim.addInstance("brain-1", "blue");
    const input = buttonDisplayInput(env);
    const coreOnly = createWendooEnvironment({ modules: [coreModule()] });
    sim.flash(same.id, input);
    sim.flash(other.id, radioReceiverInput(env));
    sim.flash(failed.id, { ...input, environment: coreOnly });
    sim.tick(16);

    sim.reflash("brain-1", input);

    assert.deepEqual(
      [same, other, failed].map((instance) => [instance.flashState.status, instance.snapshot().time]),
      [
        ["loaded", 16],
        ["loaded", 0],
        ["loaded", 0],
      ]
    );
    sim.flash(same.id, input);
    assert.equal(same.snapshot().time, 0, "a flash starts anew whatever runs");
  });

  it("reflash re-flashes only the instances of the given brain", () => {
    const env = microbitEnvironment();
    const sim = new MicrobitSimulator(env);
    const a = sim.addInstance("brain-1", "blue");
    const b = sim.addInstance("brain-2", "blue");
    const c = sim.addInstance("brain-3", "blue");

    sim.flash(a.id, buttonDisplayInput(env));
    sim.flash(b.id, buttonDisplayInput(env));
    // c is left unloaded.

    const aBefore = a.flashState;
    const bBefore = b.flashState;
    const cBefore = c.flashState;

    sim.reflash("brain-1", radioReceiverInput(env));

    // a (brain-1) was re-flashed: a fresh flash-state object with the same content.
    assert.notEqual(a.flashState, aBefore);
    assert.deepEqual(a.flashState, { status: "loaded" });
    // b (brain-2) and c (unloaded) are untouched: same state objects.
    assert.equal(b.flashState, bBefore);
    assert.equal(c.flashState, cBefore);
  });
});

describe("MicrobitSimulator fiber faults", () => {
  it("routes a runtime fiber fault to subscribers tagged with its brain id and verbatim message", () => {
    const env = microbitEnvironment();
    const sim = new MicrobitSimulator(env);
    const instance = sim.addInstance("brain-1", "blue");

    const faults: InstanceFiberFault[] = [];
    sim.subscribeToFiberFaults((fault) => faults.push(fault));

    instance.runtime.loadWodalProgramImage(buildFaultingImage("boom"));
    sim.tick(1);

    assert.ok(faults.length >= 1);
    assert.equal(faults[0]!.instanceId, instance.id);
    assert.equal(faults[0]!.brainId, "brain-1");
    assert.equal(faults[0]!.err.message, "boom");
  });

  it("stops delivering faults after unsubscribe", () => {
    const env = microbitEnvironment();
    const sim = new MicrobitSimulator(env);
    const instance = sim.addInstance("brain-1", "blue");

    let count = 0;
    const unsubscribe = sim.subscribeToFiberFaults(() => {
      count++;
    });
    instance.runtime.loadWodalProgramImage(buildFaultingImage("boom"));
    sim.tick(1);
    const afterFirst = count;
    assert.ok(afterFirst >= 1);

    unsubscribe();
    sim.tick(1);
    assert.equal(count, afterFirst);
  });
});

describe("MicrobitSimulator with a brain that cannot run on", () => {
  /** A brain whose page `pageIndex`, of two, has `count` rules. */
  function inputWithRules(env: WendooEnvironment, pageIndex: number, count: number): WodalBuildInput {
    const input = buttonDisplayInput(env);
    const { brainDef } = input;
    brainDef.appendNewPage();
    const page = brainDef.pages().get(pageIndex) as BrainPageDef;
    const sensorTile = env.brainServices.edit.tiles.get(mkSensorTileId(MicroBitV2HostActions.ButtonA.key))!;
    while (page.children().size() < count) {
      page.appendNewRule();
    }
    page.children().forEach((rule) => {
      if (rule.when().isEmpty()) {
        __test__appendTile(rule.when(), sensorTile);
      }
    });
    return input;
  }

  it("stops a brain with more rules on a page than the device has fibers for, whichever page it is", () => {
    const env = microbitEnvironment();
    const { maxFibers } = getWodalDeviceProfile(WodalDeviceProfileId.MICROBIT_V2);
    for (const pageIndex of [0, 1]) {
      const sim = new MicrobitSimulator(env);
      const instance = sim.addInstance("brain-1", "blue");
      sim.flash(instance.id, inputWithRules(env, pageIndex, maxFibers));
      assert.equal(instance.flashState.status, "loaded");
      sim.reflash("brain-1", inputWithRules(env, pageIndex, maxFibers + 1));
      assert.deepEqual(
        sim.flashDiagnosticsForBrain("brain-1").map(({ code }) => code),
        [WodalProgramLoadValidationCode.TOO_MANY_RULES]
      );
      sim.reflash("brain-1", inputWithRules(env, pageIndex, 1));
      assert.equal(instance.flashState.status, "loaded");
    }
  });

  it("stops the instance whose brain throws as it runs, and has the others run on", () => {
    const env = microbitEnvironment();
    const sim = new MicrobitSimulator(env);
    const [failing, other] = [sim.addInstance("brain-1", "blue"), sim.addInstance("brain-2", "blue")];
    const input = buttonDisplayInput(env);
    sim.flash(failing.id, input);
    sim.flash(other.id, input);
    const heard: string[] = [];
    sim.subscribeToInstances(() => heard.push(failing.flashState.status));
    mock.method(failing.runtime, "tick", () => {
      throw new Error("lost its way");
    });

    sim.tick(16);
    assert.deepEqual(
      sim.flashDiagnosticsForBrain("brain-1").map(({ message }) => message),
      ["lost its way"]
    );
    assert.deepEqual(heard, ["failed"]);
    assert.deepEqual([other.flashState.status, other.snapshot().time, sim.getFrame()], ["loaded", 16, 1]);

    mock.restoreAll();
    sim.reflash("brain-1", input);
    assert.equal(failing.flashState.status, "loaded", "the same program starts anew");
  });
});

describe("MicrobitSimulator radio virtual ether", () => {
  const instanceById = (sim: MicrobitSimulator, id: string) =>
    sim.getInstances().find((instance) => instance.id === id)!;

  it("routes a send to a same-group instance (read next think) and not to a different group", () => {
    const env = microbitEnvironment();
    const sim = new MicrobitSimulator(env);
    sim.setInstances(identities("sender", "same", "other"));
    sim.flash("sender", radioSenderInput(env, 5));
    sim.flash("same", radioReceiverInput(env));
    sim.flash("other", radioReceiverInput(env));
    // Groups are device state, set after the flash that resets the device.
    instanceById(sim, "sender").microbit.radio.setGroup(1);
    instanceById(sim, "same").microbit.radio.setGroup(1);
    instanceById(sim, "other").microbit.radio.setGroup(2);
    // The sender holds button A, so it transmits on every held think.
    instanceById(sim, "sender").microbit.setButtonPressed("A", true);

    // tick 1 seeds the sensors (no send / no edge); subsequent ticks send and,
    // a frame later, the same-group receiver reads the delivered packet.
    sim.tick(16);
    sim.tick(16);
    sim.tick(16);

    assert.equal(instanceById(sim, "same").microbit.display.getPixelValue(0, 0), 255);
    assert.equal(instanceById(sim, "other").microbit.display.getPixelValue(0, 0), 0);
  });

  /**
   * Two same-group senders transmit in one frame; the unloaded observer's ring
   * holds both. Returns the observer's received values, given the instance order
   * (which sets the tick order).
   */
  function twoSenderRun(order: readonly string[]): number[] {
    const env = microbitEnvironment();
    const sim = new MicrobitSimulator(env);
    sim.setInstances(identities(...order));
    sim.flash("a", radioSenderInput(env, 10));
    sim.flash("c", radioSenderInput(env, 20));
    for (const id of ["a", "b", "c"]) {
      instanceById(sim, id).microbit.radio.setGroup(1);
    }
    instanceById(sim, "a").microbit.setButtonPressed("A", true);
    instanceById(sim, "c").microbit.setButtonPressed("A", true);

    sim.tick(16); // seed the button sensors
    sim.tick(16); // a and c each send once; delivered at the frame boundary
    return instanceById(sim, "b")
      .microbit.radio.drainAfter(0)
      .map((packet) => packet.value);
  }

  it("delivers same-frame sends in a fixed sender-id order regardless of tick order", () => {
    const forward = twoSenderRun(["a", "b", "c"]);
    const reversed = twoSenderRun(["c", "b", "a"]);
    // Canonical order is by sender id (a before c), not by tick order.
    assert.deepEqual(forward, [10, 20]);
    assert.deepEqual(reversed, [10, 20]);
  });
});
