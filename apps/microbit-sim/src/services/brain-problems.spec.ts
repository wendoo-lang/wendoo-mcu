/**
 * What the store makes of the problems of a brain: the page the brain opens at,
 * and which runtime faults are kept and how long. Each case drives the real store, made by
 * its own `create()`, over IndexedDB. The timers are the test's; the database
 * waits for none.
 */

import "fake-indexeddb/auto";
import "./test-only-vite-modules";
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { logger } from "@wendoo/core/app";
import { type IBrainTileDef, RuleSide } from "@wendoo/core/brain";
import { AddPageCommand, AddRuleCommand, AddTileCommand, type BrainPageDef } from "@wendoo/core/brain/model";
import { ErrorCode } from "@wendoo/core/runtime";
import type { MicrobitSimEnvironmentStore } from "./microbit-sim-environment-store";
import type { InstanceFiberFault } from "./simulator";
import { openBrowser } from "./test-only-browser";

const { MicrobitSimEnvironmentStore: StoreClass } = await import("./microbit-sim-environment-store");

/** An operator without its value: the brain runs with a warning. */
const WARNING = "tile.op->not";
/** An action, which stops the brain on a WHEN side. */
const ERROR = "tile.actuator->restart-page";
const FINE = "tile.sensor->microbit-v2.button-a";

let store: MicrobitSimEnvironmentStore;

beforeEach(async () => {
  mock.method(logger, "warn", () => {});
  openBrowser();
  store = await StoreClass.create();
  await store.initialize();
  await store.createProject();
  mock.timers.enable({ apis: ["setTimeout"] });
});

afterEach(() => {
  store.dispose();
  mock.timers.reset();
  mock.restoreAll();
});

/** Give the brain `id` a page for each of `tiles`, whose first rule has that tile alone on its WHEN side. */
async function setPages(id: string, tiles: readonly string[]): Promise<void> {
  const { brainDef, history } = store.brainEdits.open(id)!;
  for (const [i, tileId] of tiles.entries()) {
    if (i > 0) {
      history.executeCommand(new AddPageCommand(brainDef, i));
    }
    const page = brainDef.pages().get(i) as BrainPageDef;
    history.executeCommand(new AddRuleCommand(page));
    const [tile] = store.env.tileCatalogs().flatMap((catalog): IBrainTileDef[] => {
      const found = catalog.get(tileId);
      return found ? [found] : [];
    });
    const rule = page.children().get(page.children().size() - 1);
    history.executeCommand(new AddTileCommand(rule as never, RuleSide.When, tile!));
  }
  store.brainEdits.close();
  await store.brainEdits.flush();
}

describe("the page a brain opens at from the view of all", () => {
  /** The number of the page that the brain `id` shows after it was left at `leftAt` and asked for. */
  function pageOpened(id: string, leftAt: number): number {
    store.brainEdits.open(id)!.showPage(leftAt);
    store.brainEdits.close();
    store.showAllMicrobits();
    store.showBrain(id);
    return store.brainEdits.open(id)!.shownPage().pageNumber;
  }

  it("is that of its first error where it is stopped, that of its first warning where it runs, and its own", async () => {
    const [stopped, warned, fine] = [
      await store.addBrain("Stopped"),
      await store.addBrain("Warned"),
      await store.addBrain("Fine"),
    ];
    await setPages(stopped, [WARNING, FINE, ERROR, ERROR]);
    await setPages(warned, [FINE, WARNING, WARNING]);
    await setPages(fine, [FINE, FINE, FINE]);
    assert.deepEqual(
      [stopped, warned, fine].map((id) => store.isBrainStopped(id)),
      [true, false, false]
    );

    assert.deepEqual([pageOpened(stopped, 1), pageOpened(stopped, 4)], [3, 3]);
    assert.deepEqual([pageOpened(warned, 1), pageOpened(warned, 3)], [2, 2]);
    assert.deepEqual([pageOpened(fine, 1), pageOpened(fine, 3)], [1, 3]);
  });
});

describe("the runtime faults of a brain", () => {
  function recordFault(brainId: string, message = "wrong", { code = ErrorCode.ScriptError, instanceId = "any" } = {}) {
    (store as unknown as { recordRuntimeFault(fault: InstanceFiberFault): void }).recordRuntimeFault({
      instanceId,
      brainId,
      err: { code, message },
    });
  }

  it("are each kept once and told of once, however often and on however many of its micro:bits they repeat", async () => {
    const [first, second] = [await store.addBrain("First"), await store.addBrain("Second")];
    await store.addMicrobit(first);
    const microbits = store.simulator.getInstances().filter(({ brainId }) => brainId === first);
    assert.equal(microbits.length, 2);
    const heard = mock.fn();
    store.subscribeToRuntimeFaults(heard);
    const kept = (id: string) => store.getBrainRuntimeFaults(id).map(({ code, message }) => [code, message]);

    for (const { id: instanceId } of [...microbits, ...microbits]) {
      recordFault(first, "wrong", { instanceId });
    }
    assert.deepEqual(kept(first), [[ErrorCode.ScriptError, "wrong"]]);
    assert.equal(heard.mock.callCount(), 1);

    recordFault(second, "wrong");
    recordFault(first, "otherwise wrong");
    recordFault(first, "wrong", { code: ErrorCode.HostError });
    recordFault(first, "wrong");
    assert.deepEqual(kept(first), [
      [ErrorCode.ScriptError, "wrong"],
      [ErrorCode.ScriptError, "otherwise wrong"],
      [ErrorCode.HostError, "wrong"],
    ]);
    assert.deepEqual(kept(second), [[ErrorCode.ScriptError, "wrong"]]);
    assert.equal(heard.mock.callCount(), 4);
  });

  it("are the latest 20 different ones", async () => {
    const id = await store.addBrain("Busy");
    for (let i = 0; i < 22; i++) {
      recordFault(id, `${i}`);
    }
    assert.deepEqual(
      store.getBrainRuntimeFaults(id).map(({ message }) => message),
      Array.from({ length: 20 }, (_, i) => `${i + 2}`)
    );
  });

  it("are dropped once the brain runs another program, and kept while it runs the same", async () => {
    const [mended, other] = [await store.addBrain("Mended"), await store.addBrain("Other")];
    recordFault(mended);
    recordFault(other);
    const counts = () => [mended, other].map((id) => store.getBrainRuntimeFaults(id).length);

    store.reflashBrain(mended);
    assert.deepEqual(counts(), [1, 1]);
    await setPages(mended, [FINE]);
    assert.deepEqual(counts(), [0, 1]);
  });
});
