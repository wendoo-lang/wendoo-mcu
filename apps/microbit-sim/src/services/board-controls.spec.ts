/**
 * Which controls the micro:bits of a brain have on their boards, as its rules
 * and the code of its tiles change, and that each micro:bit is tilted and lit by
 * its own. Each case drives the real store, made by its own `create()` with the
 * target library the app bundles, over IndexedDB. The timers are the test's; the
 * database waits for none.
 */

import "fake-indexeddb/auto";
import "./test-only-vite-modules";
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { logger } from "@wendoo/core/app";
import { RuleSide } from "@wendoo/core/brain";
import { AddTileCommand, type BrainRuleDef } from "@wendoo/core/brain/model";
import type { BrainEditingState } from "@wendoo/ui/brain-editor/brain-editing-state";
import { AccelerometerGesture } from "@wendoo/wodal/targets/microbit-v2";
import { liveMotionOf } from "../components/project/live-motion";
import type { BoardControls } from "./board-controls";
import type { MicrobitSimEnvironmentStore } from "./microbit-sim-environment-store";
import type { SimulatorInstance } from "./simulator";
import { openBrowser } from "./test-only-browser";
import { embedTargetLibrary } from "./test-only-target-library";
import { DEFAULT_USER_CODE_REFLASH_DEBOUNCE_MS } from "./user-code-reflasher";

await embedTargetLibrary();
const { MicrobitSimEnvironmentStore: StoreClass } = await import("./microbit-sim-environment-store");

const NONE: BoardControls = { motion: false, lightLevel: false, temperature: false };

const GESTURE = "sensor->microbit-v2.gesture";
const LIGHT_LEVEL = "sensor->microbit-v2.light-level";
const TEMPERATURE = "sensor->microbit-v2.temperature";
const OWN_TILE = "ownreadertile001";

/** A person's own sensor, which returns `value`. */
function ownTile(value: string): string {
  return `import { type Context, Sensor } from "wendoo";

export default Sensor({
  id: "${OWN_TILE}",
  name: "own reader",
  onExecute(ctx: Context): number {
    return ${value};
  },
});
`;
}

const PITCH = "ctx.microbit.accelerometer.getPitch()";
const WARMTH = "ctx.microbit.thermometer.getTemperature()";

/** The file of the own tile with an error in its code, and so far half-written that it declares no tile. */
const BROKEN_FILES = {
  "an error in it": ownTile("ctx.microbit.nothingOfThisName()"),
  "no tile in it yet": 'import { type Context, Sensor } from "wendoo";\n\nexport default Sens',
};

let store: MicrobitSimEnvironmentStore;
let brainId: string;
let state: BrainEditingState;
let etags = 0;

beforeEach(async () => {
  mock.method(logger, "warn", () => {});
  openBrowser();
  store = await StoreClass.create();
  await store.initialize();
  await store.createProject();
  await store.removeBrain(store.getBrains()[0]!.id);
  mock.timers.enable({ apis: ["setTimeout"] });
  brainId = await store.addBrain("Reader");
  state = store.brainEdits.open(brainId)!;
});

afterEach(() => {
  store.dispose();
  mock.timers.reset();
  mock.restoreAll();
});

const controls = () => store.boardControls.of(brainId);
const microbits = () => store.simulator.getInstances() as [SimulatorInstance, ...SimulatorInstance[]];

/** Put the tile whose id ends with `idEnd` on the first rule, and let the edit go live. */
function addTile(idEnd: string): void {
  const tiles = store.env.tileCatalogs().flatMap((catalog) => catalog.getAll().toArray());
  const tile = tiles.find(({ tileId }) => tileId.endsWith(idEnd));
  assert.ok(tile, `a tile ${idEnd} is registered`);
  const rule = state.brainDef.pages().get(0).children().get(0) as BrainRuleDef;
  state.history.executeCommand(new AddTileCommand(rule, RuleSide.When, tile));
  mock.timers.tick(700);
}

function undo(): void {
  state.history.undo();
  mock.timers.tick(700);
}

/** Compile the project with `content` as the file of the own tile. What follows a compile waits for {@link settle}. */
function compile(content: string): void {
  store.host.applyExternalProjectFileChange({
    action: "write",
    path: "reader.ts",
    content,
    newEtag: `e${++etags}`,
  });
}

const settle = () => mock.timers.tick(DEFAULT_USER_CODE_REFLASH_DEBOUNCE_MS);

function run(durationMs: number): void {
  for (let ms = 0; ms < durationMs; ms += 20) {
    store.simulator.tick(20);
  }
}

describe("the controls of a brain", () => {
  it("are none where no rule uses a sensor of the board", () => {
    assert.deepEqual(controls(), NONE);
  });

  for (const [idEnd, control] of [
    [GESTURE, "motion"],
    [LIGHT_LEVEL, "lightLevel"],
    [TEMPERATURE, "temperature"],
  ] as const) {
    it(`have ${control} from the edit that places its tile to the edit that takes it away`, () => {
      addTile(idEnd);
      assert.deepEqual(controls(), { ...NONE, [control]: true });
      undo();
      assert.deepEqual(controls(), NONE);
    });
  }

  it("are told of as they change, and are the same object until then", () => {
    let told = 0;
    store.boardControls.subscribe(() => told++);
    addTile(GESTURE);
    const before = controls();
    assert.equal(told, 1);

    addTile("sensor->microbit-v2.button-a");
    assert.equal(controls(), before);
    assert.equal(told, 1);
  });

  it("are those of the brain alone, and there again when the project is opened again", async () => {
    addTile(LIGHT_LEVEL);
    const other = await store.addBrain("Bystander");
    assert.deepEqual(store.boardControls.of(other), NONE);

    const { id } = store.activeProjectManifest!;
    await store.closeProject();
    assert.deepEqual(controls(), NONE);
    await store.switchProject(id);
    assert.deepEqual(controls(), { ...NONE, lightLevel: true });
    assert.deepEqual(store.boardControls.of(other), NONE);
  });

  it("are forgotten with the brain", async () => {
    addTile(GESTURE);
    await store.removeBrain(brainId);
    assert.deepEqual(controls(), NONE);
  });

  describe("with a person's own tile", () => {
    beforeEach(() => {
      compile(ownTile(PITCH));
      settle();
      addTile(OWN_TILE);
    });

    it("follow what its code reads", () => {
      assert.deepEqual(controls(), { ...NONE, motion: true });
      compile(ownTile(WARMTH));
      settle();
      assert.deepEqual(controls(), { ...NONE, temperature: true });
    });

    for (const [what, content] of Object.entries(BROKEN_FILES)) {
      it(`stay while its file has ${what}, let a new one come, and are exact once it compiles`, () => {
        compile(content);
        assert.deepEqual(controls(), { ...NONE, motion: true });
        settle();
        assert.deepEqual(controls(), { ...NONE, motion: true });
        addTile(LIGHT_LEVEL);
        assert.deepEqual(controls(), { ...NONE, motion: true, lightLevel: true });
        undo();

        compile(ownTile(WARMTH));
        settle();
        assert.deepEqual(controls(), { ...NONE, temperature: true });
      });
    }
  });

  it("stay while the brain does not build, and are exact with the next edit that builds", () => {
    addTile(GESTURE);
    const failing = mock.method(store.env, "linkBrain", () => assert.fail("no link"));
    undo();
    assert.equal(microbits()[0].flashState.status, "failed");
    assert.deepEqual(controls(), { ...NONE, motion: true });

    failing.mock.restore();
    addTile(TEMPERATURE);
    assert.equal(microbits()[0].flashState.status, "loaded");
    assert.deepEqual(controls(), { ...NONE, temperature: true });
  });
});

describe("a posture", () => {
  it("is let go on every micro:bit of the brain as its control goes", async () => {
    await store.addMicrobit(brainId);
    addTile(GESTURE);
    const [first, second] = microbits();
    first.gestureInjector.select(AccelerometerGesture.FaceDown);
    liveMotionOf(second!).onTilt({ right: 60, up: 0 });
    run(500);
    const gestures = () => microbits().map(({ microbit }) => microbit.accelerometer.getGesture());
    assert.deepEqual(gestures(), [AccelerometerGesture.FaceDown, AccelerometerGesture.TiltRight]);

    undo();
    run(500);
    assert.deepEqual(gestures(), [AccelerometerGesture.None, AccelerometerGesture.None]);
  });

  it("stays through an edit that keeps the control", () => {
    addTile(GESTURE);
    const [{ microbit, gestureInjector }] = microbits();
    gestureInjector.select(AccelerometerGesture.FaceDown);
    addTile(LIGHT_LEVEL);
    run(500);
    assert.equal(microbit.accelerometer.getGesture(), AccelerometerGesture.FaceDown);
  });
});

it("two micro:bits of a brain have the same controls, and each its own tilt, light and temperature", async () => {
  await store.addMicrobit(brainId);
  addTile(GESTURE);
  addTile(LIGHT_LEVEL);
  const [first, second] = microbits() as [SimulatorInstance, SimulatorInstance];
  liveMotionOf(second).onTilt({ right: 0, up: 60 });
  second.microbit.setLightLevel(10);
  second.microbit.setTemperature(-3);
  run(500);

  const senses = ({ microbit }: SimulatorInstance) => [
    microbit.accelerometer.getGesture(),
    microbit.display.getLightLevel(),
    microbit.thermometer.getTemperature(),
  ];
  assert.deepEqual(senses(first), [AccelerometerGesture.None, 128, 21]);
  assert.deepEqual(senses(second), [AccelerometerGesture.TiltUp, 10, -3]);

  liveMotionOf(second).onTilt(undefined);
  run(500);
  assert.deepEqual(senses(second), [AccelerometerGesture.None, 10, -3]);
});
