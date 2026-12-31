/**
 * The TypeScript file of a tile changes while brains that place the tile are
 * open and run: what their micro:bits run afterwards, and what the editor holds.
 * Each case drives the real store, made by its own `create()` with the target
 * library the app bundles, over IndexedDB. The timers are the test's; the
 * database waits for none.
 */

import "fake-indexeddb/auto";
import "./test-only-vite-modules";
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { fileURLToPath } from "node:url";
import type { EmbeddedExtension } from "@wendoo/bridge-app";
import { buildEmbeddedExtensionFromDir } from "@wendoo/bridge-app/node";
import { logger } from "@wendoo/core/app";
import { type IBrainDef, type IBrainTileDef, RuleSide } from "@wendoo/core/brain";
import { AddTileCommand, type BrainRuleDef } from "@wendoo/core/brain/model";
import type { BrainEditingState } from "@wendoo/ui/brain-editor/brain-editing-state";
import { buildWodalProgramImage } from "@wendoo/wodal";
import { programJsonFromImage } from "./firmware-deploy";
import {
  CODAL_LIB_COORDINATE,
  CORE_LIB_COORDINATE,
  MICROBIT_V2_LIB_COORDINATE,
  MICROBIT_V2_TARGET_COORDINATE,
} from "./microbit-extension-coordinates";
import type { MicrobitSimEnvironmentStore } from "./microbit-sim-environment-store";
import { openBrowser } from "./test-only-browser";
import { DEFAULT_USER_CODE_REFLASH_DEBOUNCE_MS } from "./user-code-reflasher";

// The stub's list, empty until a spec fills it.
const embeddedExtensions = (await import("virtual:wendoo-embedded-extensions")).default as EmbeddedExtension[];

const dirOf = (path: string) => fileURLToPath(new URL(path, import.meta.url));
embeddedExtensions.push(
  buildEmbeddedExtensionFromDir(dirOf("../.."), MICROBIT_V2_TARGET_COORDINATE, "target"),
  buildEmbeddedExtensionFromDir(
    dirOf("../../../../packages/wodal/targets/microbit-v2/lib"),
    MICROBIT_V2_LIB_COORDINATE
  ),
  buildEmbeddedExtensionFromDir(dirOf("../../../../packages/wodal/lib"), CODAL_LIB_COORDINATE),
  buildEmbeddedExtensionFromDir(dirOf("../../../../external/wendoo-lang/packages/core/lib"), CORE_LIB_COORDINATE)
);

const { MicrobitSimEnvironmentStore: StoreClass } = await import("./microbit-sim-environment-store");

const READER = "declaredtile0001";
const UNUSED = "declaredtile0002";

/** A sensor of the id `id` that declares the words `words`, in that order. */
function sensorSource(id: string, words: readonly string[]): string {
  const args = words.map((word) => `optional(modifier("${word}", { label: "${word}" }))`).join(", ");
  return `import { modifier, optional, Sensor, type Context } from "wendoo";

export default Sensor({
  id: "${id}",
  name: "sensor ${id}",
  args: [${args}],
  onExecute(ctx: Context): number {
    return 1;
  },
});
`;
}

let store: MicrobitSimEnvironmentStore;
let brainId: string;
let state: BrainEditingState;
/** How often each micro:bit has been given a program since the test began: the one that uses the tile, then the other. */
let loads: () => number[];
let etags = 0;

/** Compile the project with `content` in the file `path`, and let what follows a compile run. */
function write(path: string, content: string): void {
  store.host.applyExternalProjectFileChange({ action: "write", path, content, newEtag: `e${++etags}` });
  mock.timers.tick(DEFAULT_USER_CODE_REFLASH_DEBOUNCE_MS);
}

function registered(idEnd: string): IBrainTileDef {
  const tiles = store.env.tileCatalogs().flatMap((catalog) => catalog.getAll().toArray());
  const tile = tiles.find(({ tileId }) => tileId.endsWith(idEnd));
  assert.ok(tile, `a tile ${idEnd} is registered`);
  return tile;
}

const ruleOf = (brain: IBrainDef) => brain.pages().get(0).children().get(0) as BrainRuleDef;

/** The program a micro:bit is given of the brain as loading the project again would give it. */
async function programAfterReload(): Promise<string> {
  const brainDef = (await store.host.loadBrainFromProject(brainId))!;
  const built = buildWodalProgramImage({
    brainDef,
    environment: store.env,
    deviceProfile: store.activeDeviceProfile,
  });
  assert.ok(built.ok);
  return programJsonFromImage(built.image);
}

const programRun = () => store.simulator.getInstances()[0]!.programJson;

beforeEach(async () => {
  mock.method(logger, "warn", () => {});
  openBrowser();
  store = await StoreClass.create();
  await store.initialize();
  await store.createProject();
  await store.removeBrain(store.getBrains()[0]!.id);
  mock.timers.enable({ apis: ["setTimeout"] });
  write("reader.ts", sensorSource(READER, ["aa"]));
  brainId = await store.addBrain("Reader");
  await store.addBrain("Bystander");
  state = store.brainEdits.open(brainId)!;
  for (const idEnd of [READER, `${READER}.aa`]) {
    state.history.executeCommand(new AddTileCommand(ruleOf(state.brainDef), RuleSide.When, registered(idEnd)));
  }
  await store.brainEdits.flush();
  const counters = store.simulator
    .getInstances()
    .map(({ runtime }) => mock.method(runtime, "loadWodalProgramImage").mock);
  loads = () => counters.map((counter) => counter.callCount());
});

afterEach(() => {
  store.dispose();
  mock.timers.reset();
  mock.restoreAll();
});

describe("the TypeScript file of a tile", () => {
  it("restarts the micro:bits of the brain that uses it, with the slots it declares now", async () => {
    const before = programRun();

    write("reader.ts", sensorSource(READER, ["bb", "aa"]));

    assert.deepEqual(loads(), [1, 0]);
    assert.notEqual(programRun(), before);
    assert.equal(programRun(), await programAfterReload());
  });

  it("gives the open editor its new tile, which is no edit", () => {
    const steps = state.history.undoDepth();

    write("reader.ts", sensorSource(READER, ["bb", "aa"]));
    mock.timers.tick(5000);

    assert.equal(ruleOf(state.brainDef).when().tiles().get(0), registered(READER));
    assert.equal(state.history.undoDepth(), steps);
    assert.equal(store.brainEdits.hasUnsaved(brainId), false);
    assert.deepEqual(loads(), [1, 0], "nothing went live beside the compile");
  });

  it("restarts nothing where the brains do not use the tile", () => {
    write("unused.ts", sensorSource(UNUSED, []));
    write("unused.ts", sensorSource(UNUSED, ["aa"]));

    assert.deepEqual(loads(), [0, 0]);
  });
});
