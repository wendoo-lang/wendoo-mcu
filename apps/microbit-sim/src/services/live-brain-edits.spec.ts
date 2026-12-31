/**
 * An edit made in the editor on its way to the project and to the brain's
 * micro:bits: when it gets there, which micro:bits start anew, and that nothing
 * is lost where the brain is read or the project left before the delay is over.
 * Each case drives the real store, made by its own `create()`, over IndexedDB.
 * The timers are the test's; the database waits for none.
 */

import "fake-indexeddb/auto";
import "./test-only-vite-modules";
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { createIdbProjectStore, type ProjectStore } from "@wendoo/app-host";
import { logger } from "@wendoo/core/app";
import { type IBrainDef, type IBrainTileDef, RuleSide } from "@wendoo/core/brain";
import { AddTileCommand, BrainEditOrigin, type BrainRuleDef, RenameBrainCommand } from "@wendoo/core/brain/model";
import type { BrainEditingState } from "@wendoo/ui/brain-editor/brain-editing-state";
import { name as appName } from "../../package.json";
import type { MicrobitSimEnvironmentStore } from "./microbit-sim-environment-store";
import { openBrowser } from "./test-only-browser";

const { MicrobitSimEnvironmentStore: StoreClass } = await import("./microbit-sim-environment-store");

const BUTTON_A_TILE = "tile.sensor->microbit-v2.button-a";
const PRESSED_TILE = "tile.modifier->microbit-v2.pressed";

let store: MicrobitSimEnvironmentStore;
/** A second way into the same database, for reading what is stored without the store under test. */
let stored: ProjectStore;
let projectId: string;
/** A brain with two micro:bits, which the editor shows. */
let lamp: string;
let lampState: BrainEditingState;
/** Another brain, with one. */
let alarm: string;
/** How often each micro:bit has been given a program since the test began: the lamp's two, then the alarm's. */
let loads: () => number[];

beforeEach(async () => {
  // Projects here name a target library that the stub bundle lacks, which each load warns of.
  mock.method(logger, "warn", () => {});
  openBrowser();
  stored = await createIdbProjectStore(appName);
  store = await StoreClass.create();
  await store.initialize();
  await store.createProject();
  projectId = store.activeProjectManifest!.id;
  await store.removeBrain(store.getBrains()[0]!.id);
  lamp = await store.addBrain("Lamp");
  await store.addMicrobit(lamp);
  alarm = await store.addBrain("Alarm");
  const counters = store.simulator
    .getInstances()
    .map(({ runtime }) => mock.method(runtime, "loadWodalProgramImage").mock);
  loads = () => counters.map((counter) => counter.callCount());
  mock.timers.enable({ apis: ["setTimeout"] });
  lampState = store.brainEdits.open(lamp)!;
});

afterEach(() => {
  store.dispose();
  mock.timers.reset();
  mock.restoreAll();
});

function tile(tileId: string): IBrainTileDef {
  const found = store.env.tileCatalogs().find((catalog) => catalog.has(tileId));
  return found!.get(tileId)!;
}

/** Add a tile to the WHEN side of the first rule, which changes the program. */
function addTile({ history, brainDef }: BrainEditingState, tileId = BUTTON_A_TILE): void {
  const rule = brainDef.pages().get(0).children().get(0) as BrainRuleDef;
  history.executeCommand(new AddTileCommand(rule, RuleSide.When, tile(tileId)));
}

/** Give the brain a name, which leaves the program as it is. */
function rename({ history, brainDef }: BrainEditingState, name: string): void {
  history.executeCommand(new RenameBrainCommand(brainDef, name));
}

const holdsTile = (brain: IBrainDef | undefined) => brain?.containsTileId(BUTTON_A_TILE);

/** The brains as the project has them stored, once every save begun so far has settled. */
async function storedBrains(): Promise<Record<string, { name: string }>> {
  await store.brainEdits.flush();
  return JSON.parse((await stored.loadAppData(projectId, "brains"))!);
}

const storedText = async (brainId: string) => JSON.stringify((await storedBrains())[brainId]);

const namesListed = () => store.getBrains().map(({ name }) => name);

describe("an edit", () => {
  it("reaches each micro:bit of its brain once, 700 ms after the last one, and those of another brain never", async () => {
    addTile(lampState);
    mock.timers.tick(699);
    addTile(lampState, PRESSED_TILE);
    mock.timers.tick(699);
    assert.deepEqual(loads(), [0, 0, 0]);

    mock.timers.tick(1);
    assert.deepEqual(loads(), [1, 1, 0]);
    mock.timers.tick(5000);
    assert.deepEqual(loads(), [1, 1, 0]);
    const text = await storedText(lamp);
    assert.ok(text.includes(BUTTON_A_TILE) && text.includes(PRESSED_TILE));
  });

  it("restarts nothing when it is undone in time", () => {
    addTile(lampState);
    lampState.history.undo();
    mock.timers.tick(700);

    assert.deepEqual(loads(), [0, 0, 0]);
  });

  it("restarts nothing when the program stays the same, and the project gets it all the same", async () => {
    rename(lampState, "Lantern");
    mock.timers.tick(700);

    assert.deepEqual(loads(), [0, 0, 0]);
    assert.deepEqual(namesListed(), ["Lantern", "Alarm"]);
    assert.equal((await storedBrains())[lamp]!.name, "Lantern");
  });

  it("stops the micro:bits when the brain no longer builds, and the next that builds starts them again", () => {
    const failing = mock.method(store.env, "linkBrain", () => assert.fail("no link"));
    addTile(lampState);
    mock.timers.tick(700);
    const statuses = () => store.simulator.getInstances().map(({ flashState }) => flashState.status);
    assert.deepEqual(statuses(), ["failed", "failed", "loaded"]);

    failing.mock.restore();
    lampState.history.undo();
    mock.timers.tick(700);
    assert.deepEqual(statuses(), ["loaded", "loaded", "loaded"]);
    assert.deepEqual(loads(), [1, 1, 0]);
  });

  it("leaves the light and the temperature as the person set them", () => {
    const { microbit } = store.simulator.getInstances()[0]!;
    microbit.setLightLevel(10);
    microbit.setTemperature(-5);
    addTile(lampState);
    mock.timers.tick(700);

    assert.deepEqual(loads(), [1, 1, 0]);
    assert.equal(microbit.display.getLightLevel(), 10);
    assert.equal(microbit.thermometer.getTemperature(), -5);
  });
});

it("Reset starts the brain anew though the program is the same", () => {
  store.resetInstance(store.simulator.getInstances()[1]!.id);
  assert.deepEqual(loads(), [0, 1, 0]);
});

describe("an edit that waits is there", () => {
  it("for the micro:bits and the project as the editor closes", async () => {
    addTile(lampState);
    store.brainEdits.close();

    assert.deepEqual(loads(), [1, 1, 0]);
    assert.ok((await storedText(lamp)).includes(BUTTON_A_TILE));
  });

  it("for a flash and for the .hex and .mcprogram files", () => {
    addTile(lampState);
    assert.ok(holdsTile(store.getBuildInputForBrain(lamp)?.brainDef));
  });

  it("for a .brain file", async () => {
    addTile(lampState);
    assert.ok((await store.exportBrainSource(lamp))!.includes(BUTTON_A_TILE));
  });

  it("for an export of the project, which fails when the edit cannot be saved", async () => {
    addTile(lampState);
    assert.ok((await store.exportProject()).includes(BUTTON_A_TILE));

    mock.method(logger, "error", () => {});
    const failing = mock.method(store.projectManager, "saveAppData", async () => assert.fail("full"));
    rename(lampState, "Lantern");
    await assert.rejects(store.exportProject());
    failing.mock.restore();
  });

  it("as the page is hidden, with the project's files", async () => {
    const files = mock.method(store.projectManager, "flushAutoSave");
    addTile(lampState);
    await store.flushPendingSaves();
    assert.ok((await stored.loadAppData(projectId, "brains"))!.includes(BUTTON_A_TILE));
    assert.equal(files.mock.callCount(), 1);
  });

  it("when the project is opened again, and the next one gets nothing of it", async () => {
    addTile(lampState);
    await store.createProject();
    addTile(lampState, PRESSED_TILE);
    mock.timers.tick(5000);
    await store.brainEdits.flush();
    const nextId = store.activeProjectManifest!.id;
    assert.ok(!(await stored.loadAppData(nextId, "brains"))!.includes(lamp));

    await store.switchProject(projectId);
    const again = store.brainEdits.open(lamp)!;
    assert.notEqual(again, lampState);
    assert.ok(holdsTile(again.brainDef));
    assert.ok(!again.brainDef.containsTileId(PRESSED_TILE));
  });

  it("in the project that stays open when it cannot be saved, with its history", async () => {
    mock.method(logger, "error", () => {});
    const failing = mock.method(store.projectManager, "saveAppData", async () => assert.fail("full"));
    addTile(lampState);
    await assert.rejects(store.closeProject());

    failing.mock.restore();
    assert.equal(store.brainEdits.open(lamp), lampState);
    assert.equal(lampState.history.undoDepth(), 1);
    await store.closeProject();
    assert.ok((await stored.loadAppData(projectId, "brains"))!.includes(BUTTON_A_TILE));
  });
});

const ways: { title: string; goes: () => Promise<void> }[] = [
  { title: "is left", goes: () => store.closeProject() },
  { title: "goes out of sight with the page", goes: () => store.flushPendingSaves() },
];
for (const { title, goes } of ways) {
  it(`a project that ${title} has the micro:bits on its card as they were before the edit restarted them`, async () => {
    store.simulator.getInstances()[0]!.microbit.display.setPixelValue(0, 0, 255);
    addTile(lampState);
    await goes();

    assert.equal((await store.loadCardBoards(projectId)).boards[0]!.leds[0], 255);
  });
}

describe("the editing state of a brain", () => {
  it("is there after a close, and an undo then goes live", () => {
    addTile(lampState);
    store.brainEdits.close();

    const again = store.brainEdits.open(lamp)!;
    assert.equal(again, lampState);
    again.history.undo();
    mock.timers.tick(700);
    assert.deepEqual(loads(), [2, 2, 0]);
    assert.ok(!holdsTile(store.host.getCachedBrain(lamp)));
  });

  it("takes a new name from outside the editor as an edit, which later edits keep", async () => {
    await store.renameBrain(lamp, "Lantern");
    assert.deepEqual(namesListed(), ["Lantern", "Alarm"]);
    assert.equal(lampState.history.undoDepth(), 1);

    addTile(lampState);
    mock.timers.tick(700);
    assert.equal((await storedBrains())[lamp]!.name, "Lantern");

    lampState.history.undo();
    lampState.history.undo();
    mock.timers.tick(700);
    assert.deepEqual(namesListed(), ["Lamp", "Alarm"]);
  });

  it("starts with the new name of a brain renamed before it was ever opened", async () => {
    await store.renameBrain(alarm, "Bell");
    assert.equal((await storedBrains())[alarm]!.name, "Bell");

    const state = store.brainEdits.open(alarm)!;
    addTile(state);
    mock.timers.tick(700);
    assert.deepEqual(namesListed(), ["Lamp", "Bell"]);
    assert.deepEqual(loads(), [0, 0, 1]);
  });

  it("goes with a deleted brain, and the edit that waited with it", async () => {
    addTile(lampState);
    await store.removeBrain(lamp);
    mock.timers.tick(5000);

    assert.deepEqual(Object.keys(await storedBrains()), [alarm]);
    assert.deepEqual(namesListed(), ["Alarm"]);
    assert.equal(store.brainEdits.open(lamp), undefined);
  });
});

describe("a turn of the assistant's", () => {
  /** Start or end a turn on the lamp's brain, which the store hears of from its assistant. */
  function setTurn(isRunning: boolean): void {
    mock.method(store.assistant, "isTurnRunning", (brainId: string) => isRunning && brainId === lamp);
    store.assistant.conversation(lamp).setDraft(isRunning ? "asking" : "");
  }

  const asTool = (work: () => void) => lampState.history.runAs(BrainEditOrigin.Tool, work);

  it("reaches the micro:bits once, at its end", () => {
    setTurn(true);
    asTool(() => addTile(lampState));
    mock.timers.tick(5000);
    asTool(() => addTile(lampState, PRESSED_TILE));
    mock.timers.tick(5000);
    assert.deepEqual(loads(), [0, 0, 0]);

    setTurn(false);
    assert.deepEqual(loads(), [1, 1, 0]);
    mock.timers.tick(5000);
    assert.deepEqual(loads(), [1, 1, 0]);
  });

  it("is saved, and leaves the micro:bits alone, when the page is hidden while it runs", async () => {
    setTurn(true);
    asTool(() => addTile(lampState));
    await store.flushPendingSaves();
    assert.ok((await stored.loadAppData(projectId, "brains"))!.includes(BUTTON_A_TILE));
    assert.deepEqual(loads(), [0, 0, 0]);

    setTurn(false);
    assert.deepEqual(loads(), [1, 1, 0]);
  });

  it("leaves an edit of the person's its own delay", () => {
    setTurn(true);
    asTool(() => addTile(lampState));
    addTile(lampState, PRESSED_TILE);
    setTurn(false);
    assert.deepEqual(loads(), [0, 0, 0]);

    mock.timers.tick(700);
    assert.deepEqual(loads(), [1, 1, 0]);
  });
});
