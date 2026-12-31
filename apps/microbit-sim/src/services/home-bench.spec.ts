/**
 * The micro:bit of the home screen: that it runs the starter's brain beside
 * whatever project is open, which rule it lights, and which it says drew. Each case drives the real
 * store, made by its own `create()`, over IndexedDB. Time passes by the animation
 * frames the stand-in browser is asked for, which `passFrames` runs.
 */

import "fake-indexeddb/auto";
import "./test-only-vite-modules";
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { logger } from "@wendoo/core/app";
import type { BoardInput } from "@/components/microbit-board/board-holds";
import type { HomeBench } from "./home-bench";
import type { MicrobitSimEnvironmentStore } from "./microbit-sim-environment-store";
import { BRAINS_INDEX_KEY, SIMULATOR_STATE_KEY } from "./project-io";
import { openBrowser, waitingFrames } from "./test-only-browser";

const { MicrobitSimEnvironmentStore: StoreClass } = await import("./microbit-sim-environment-store");
const { HomeBench: BenchClass, kArrowToButtonA, readBenchProgram } = await import("./home-bench");
const { starterDocument } = await import("./starter-project");

const BUTTON_A = "tile.sensor->microbit-v2.button-a";
const BUTTON_B = "tile.sensor->microbit-v2.button-b";

/** The starter with the tiles of its two buttons in each other's place. */
const SWAPPED = starterDocument.replace(new RegExp(`${BUTTON_A}|${BUTTON_B}`, "g"), (tileId) =>
  tileId === BUTTON_A ? BUTTON_B : BUTTON_A
);

describe("the bench of the home screen", () => {
  let store: MicrobitSimEnvironmentStore;
  let bench: HomeBench;
  let frames: Map<number, (now: number) => void>;
  let now: number;

  beforeEach(async () => {
    // Projects here name a target library that the stub bundle lacks, which each load warns of.
    mock.method(logger, "warn", () => {});
    mock.timers.enable({ apis: ["setTimeout"] });
    openBrowser();
    frames = new Map();
    now = 0;
    const ask = globalThis.requestAnimationFrame;
    globalThis.requestAnimationFrame = (run) => {
      const id = ask(run);
      frames.set(id, run);
      return id;
    };
    store = await StoreClass.create();
    bench = open(starterDocument);
  });

  afterEach(() => {
    bench.dispose();
    store.dispose();
    mock.timers.reset();
    mock.restoreAll();
  });

  function open(document: string): HomeBench {
    const opened = new BenchClass(store.env, store.activeDeviceProfile, readBenchProgram(document));
    opened.setRunning(true);
    return opened;
  }

  function passFrames(count: number): void {
    for (let i = 0; i < count; i++) {
      now += 16;
      for (const id of [...waitingFrames]) {
        waitingFrames.delete(id);
        frames.get(id)!(now);
      }
    }
  }

  /** Press and let go of `inputs` between two frames, then give the brain time to draw. */
  function tap(...inputs: readonly BoardInput[]): readonly number[] {
    for (const down of [true, false]) {
      for (const input of inputs) {
        bench.setInput(input, down);
      }
    }
    passFrames(5);
    return bench.getLeds();
  }

  /** Time enough for a picture to give the display up to the next. */
  const letPictureGo = () => passFrames(100);
  const shownRule = () => bench.getShownRule()?.number;

  it("points at button A until a press, with no project open", () => {
    passFrames(100);
    assert.equal(store.activeProjectManifest, undefined);
    assert.deepEqual(bench.getLeds(), kArrowToButtonA);
    assert.equal(shownRule(), undefined);
  });

  it("shows what its brain draws for A and for B, and names the rule that drew it, after a press shorter than a frame", () => {
    passFrames(1);
    const drawnByA = tap("A");
    assert.equal(shownRule(), 1);
    letPictureGo();
    const drawnByB = tap("B");
    assert.equal(shownRule(), 2);
    letPictureGo();
    assert.equal(new Set([kArrowToButtonA, drawnByA, drawnByB].map(String)).size, 3);
    assert.deepEqual(tap("A"), drawnByA);
  });

  it("names the rule whose picture shows however quickly the presses follow each other", () => {
    passFrames(1);
    const drawnBy = new Map([[String(tap("A")), 1]]);
    letPictureGo();
    drawnBy.set(String(tap("B")), 2);
    for (const inputs of [["A"], ["B"], ["A", "B"], ["B"], ["A", "B"], ["A"]] satisfies BoardInput[][]) {
      const leds = tap(...inputs);
      assert.equal(shownRule(), drawnBy.get(String(leds)));
      passFrames(20);
      assert.equal(shownRule(), drawnBy.get(String(bench.getLeds())));
    }
  });

  it("takes a press made while it stands still as it goes on, and lets it go", () => {
    passFrames(1);
    bench.setRunning(false);
    assert.equal(waitingFrames.size, 0);
    assert.deepEqual(tap("A"), kArrowToButtonA);
    bench.setRunning(true);
    passFrames(5);
    const drawnByA = bench.getLeds();
    assert.notDeepEqual(drawnByA, kArrowToButtonA);
    letPictureGo();
    tap("B");
    letPictureGo();
    assert.deepEqual(tap("A"), drawnByA);
  });

  it("lights the rule whose tiles read the input, while it is down and for a moment after", () => {
    const litBy = (input: BoardInput, document: string): number[] => {
      const { rules } = readBenchProgram(document);
      const other = open(document);
      const lit = () => rules.filter((rule) => other.isLit(rule)).map(({ number }) => number);
      assert.deepEqual(lit(), []);
      other.setInput(input, true);
      mock.timers.tick(10_000);
      const whileDown = lit();
      other.setInput(input, false);
      assert.deepEqual(lit(), whileDown);
      mock.timers.tick(10_000);
      assert.deepEqual(lit(), []);
      other.dispose();
      return whileDown;
    };

    assert.deepEqual([litBy("A", starterDocument), litBy("B", starterDocument)], [[1], [2]]);
    assert.deepEqual([litBy("A", SWAPPED), litBy("B", SWAPPED)], [[2], [1]]);
    assert.deepEqual(litBy("logo", starterDocument), []);
  });

  it("leaves nothing ticking once disposed, visit after visit", () => {
    for (let visit = 0; visit < 2; visit++) {
      assert.equal(waitingFrames.size, 1);
      bench.dispose();
      assert.equal(waitingFrames.size, 0);
      bench = open(starterDocument);
    }
  });

  it("changes neither the fleet nor the records of an open project", async () => {
    await store.createProject();
    const id = store.activeProjectManifest!.id;
    const records = () =>
      Promise.all(
        ["brains", BRAINS_INDEX_KEY, SIMULATOR_STATE_KEY].map((key) => store.projectManager.loadAppData(key, id))
      );
    const before = await records();
    const fleet = store.simulator.getInstances();
    const displays = () => store.simulator.getInstances().map((device) => device.snapshot().display.pixels);
    const dark = displays();

    passFrames(1);
    assert.notDeepEqual(tap("A"), kArrowToButtonA);
    bench.dispose();

    assert.equal(store.simulator.getInstances(), fleet);
    assert.deepEqual(displays(), dark);
    assert.deepEqual(await records(), before);
  });
});
