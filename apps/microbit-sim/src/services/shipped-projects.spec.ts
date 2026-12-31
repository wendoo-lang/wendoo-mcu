/**
 * The projects the app ships, `projects/*.wendoo`: that each is a sound
 * document whose micro:bits do what it is there to show, and that the store
 * makes new projects from the starter and from the examples. Each case drives
 * the real store, made by its own `create()`, over IndexedDB.
 */

import "fake-indexeddb/auto";
import "./test-only-vite-modules";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { createIdbProjectStore, type ProjectStore, readProjectDocument } from "@wendoo/app-host";
import { logger } from "@wendoo/core/app";
import type { IBrainRuleDef } from "@wendoo/core/brain";
import { AddPageCommand } from "@wendoo/core/brain/model";
import type { BrainTileLiteralDef } from "@wendoo/core/brain/tiles";
import { imageGridBytes } from "@wendoo/wodal";
import { AccelerometerGesture } from "@wendoo/wodal/targets/microbit-v2";
import { name as appName } from "../../package.json";
import { BoardHand } from "../components/microbit-board/board-hand";
import { liveMotionOf } from "../components/project/live-motion";
import { MICROBIT_V2_TARGET_COORDINATE, MICROBIT_V2_TARGET_REFERENCE } from "./microbit-extension-coordinates";
import type { MicrobitSimEnvironmentStore } from "./microbit-sim-environment-store";
import { BRAIN_LIST_KEY, type ListedBrain, translateMicrobitSimAppChunk } from "./project-io";
import type { SimulatorInstance } from "./simulator";
import { openBrowser } from "./test-only-browser";

const { MicrobitSimEnvironmentStore: StoreClass } = await import("./microbit-sim-environment-store");
const { exampleWords, shippedExamples } = await import("./shipped-examples");
const { starterDocument } = await import("./starter-project");

/** Every shipped document's text, by the name of its file. */
const DOCUMENTS: Readonly<Record<string, string>> = Object.fromEntries(
  ["starter", "heartbeat", "coin-toss", "radio-doorbell", "night-light"].map((file) => [
    file,
    readFileSync(new URL(`../../projects/${file}.wendoo`, import.meta.url), "utf8"),
  ])
);

/** The records in which a project keeps its brains, their order and their micro:bits. */
const RECORD_KEYS = ["brains", BRAIN_LIST_KEY] as const;

/** Simulated time of one tick, near a browser's frame. */
const FRAME_MS = 20;

/** The brightness of the 25 LEDs of a display, row by row, as text that compares by value. */
type Picture = string;

const DARK: Picture = Array(25).fill(0).join();

function pictureOn(device: SimulatorInstance): Picture {
  return Array.from({ length: 25 }, (_, i) => device.microbit.display.getPixelValue(i % 5, Math.trunc(i / 5))).join();
}

/** `pictures` without the ones that follow an equal one. */
function changesOf(pictures: readonly Picture[]): Picture[] {
  return pictures.filter((picture, i) => picture !== pictures[i - 1]);
}

describe("the shipped projects", () => {
  let store: MicrobitSimEnvironmentStore;
  /** A second way into the same database, for reading what is stored without the store under test. */
  let stored: ProjectStore;

  beforeEach(async () => {
    // Projects here name a target library that the stub bundle lacks, which each load warns of.
    mock.method(logger, "warn", () => {});
    openBrowser();
    // Seeds the random numbers of brains, the same in every run.
    const entropy = mock.method(Math, "random", () => 0.5);
    stored = await createIdbProjectStore(appName);
    store = await StoreClass.create();
    entropy.mock.restore();
    await store.initialize();
  });

  afterEach(() => {
    store.dispose();
    mock.restoreAll();
  });

  async function open(file: string): Promise<readonly SimulatorInstance[]> {
    const { success } = await store.importProject(new File([DOCUMENTS[file]!], `${file}.wendoo`));
    assert.ok(success);
    return store.simulator.getInstances();
  }

  /** Run the fleet for `durationMs` and collect what `read` gives after each frame. */
  function run<T>(durationMs: number, read: () => T): T[] {
    return Array.from({ length: Math.ceil(durationMs / FRAME_MS) }, () => {
      store.simulator.tick(FRAME_MS);
      return read();
    });
  }

  /** The pictures the brain on `device` can draw, in the order of its rules, child rules after their parent. */
  function picturesOfBrainOn(device: SimulatorInstance): Picture[] {
    const pictures: Picture[] = [];
    const visit = (rule: IBrainRuleDef): void => {
      rule
        .do()
        .tiles()
        .forEach((tile) => {
          const pixels = tile.kind === "literal" && imageGridBytes((tile as BrainTileLiteralDef).value);
          if (pixels) {
            pictures.push(pixels.join());
          }
        });
      rule.children().forEach(visit);
    };
    const brain = store.host.getCachedBrain(device.brainId)!;
    brain.pages().forEach((page) => {
      page.children().forEach(visit);
    });
    return pictures;
  }

  async function recordsOf(id: string): Promise<(string | undefined)[]> {
    return Promise.all(RECORD_KEYS.map((key) => stored.loadAppData(id, key)));
  }

  /** What `file`'s document stores in a project: its brains, their order and their micro:bits. */
  function contentOf(file: string): unknown[] {
    const { manifest } = JSON.parse(DOCUMENTS[file]!);
    return [manifest.brains, manifest.app[appName]];
  }

  /** What the project `id` has stored of that, without the colors, which no document has. */
  async function storedContentOf(id: string): Promise<unknown[]> {
    const [brains, list] = (await recordsOf(id)).map((record) => JSON.parse(record!));
    const withoutColors = (list.brains as ListedBrain[]).map(({ id, microbits }) => ({
      id,
      microbits: microbits.map((microbit) => ({ id: microbit.id })),
    }));
    return [brains, { brains: withoutColors }];
  }

  async function projectNames(): Promise<string[]> {
    return (await store.projectManager.listProjects()).map(({ name }) => name).sort();
  }

  for (const [file, document] of Object.entries(DOCUMENTS)) {
    it(`${file} reads with no diagnostics, names this app alone, and needs the micro:bit target alone`, () => {
      const { content, diagnostics } = readProjectDocument(document, appName, {
        appChunkCallback: translateMicrobitSimAppChunk,
      });

      assert.deepEqual(diagnostics, []);
      assert.deepEqual(Object.keys(JSON.parse(document).manifest.app), [appName]);
      assert.deepEqual(content?.extensions, { [MICROBIT_V2_TARGET_COORDINATE]: MICROBIT_V2_TARGET_REFERENCE });
    });

    it(`${file} runs a brain without a problem on every micro:bit, and holds no brain besides`, async () => {
      const fleet = await open(file);
      const faults: unknown[] = [];
      store.simulator.subscribeToFiberFaults((fault) => faults.push(fault));
      const brainIds = store.getBrains().map(({ id }) => id);

      assert.ok(fleet.length > 0);
      assert.deepEqual(
        fleet.map(({ brainId, flashState }) => [brainId, flashState.status]),
        brainIds.map((brainId) => [brainId, "loaded"])
      );
      for (const id of brainIds) {
        assert.deepEqual(store.getBrainDiagnostics(id), []);
      }
      run(2000, () => undefined);
      assert.deepEqual(faults, []);
    });
  }

  describe("what they do", () => {
    describe("starter", () => {
      let device: SimulatorInstance;
      let pictureOfA: Picture;
      let pictureOfB: Picture;

      beforeEach(async () => {
        [device] = (await open("starter")) as [SimulatorInstance];
        [pictureOfA, pictureOfB] = picturesOfBrainOn(device) as [Picture, Picture];
        assert.notEqual(pictureOfA, pictureOfB);
        assert.deepEqual(changesOf(run(200, () => pictureOn(device))), [DARK]);
      });

      function press(...buttons: readonly ("A" | "B")[]): void {
        for (const button of buttons) {
          device.microbit.setButtonPressed(button, true);
        }
        run(60, () => undefined);
        for (const button of buttons) {
          device.microbit.setButtonPressed(button, false);
        }
      }

      for (const button of ["A", "B"] as const) {
        it(`shows the picture of ${button} on a press of ${button}, and keeps it`, () => {
          press(button);

          assert.deepEqual(changesOf(run(3000, () => pictureOn(device))), [button === "A" ? pictureOfA : pictureOfB]);
        });
      }

      it("shows the picture of B on a press of B once that of A has had its time", () => {
        press("A");
        assert.deepEqual(changesOf(run(1100, () => pictureOn(device))), [pictureOfA]);
        press("B");

        assert.deepEqual(changesOf(run(3000, () => pictureOn(device))), [pictureOfB]);
      });
    });

    it("heartbeat shows its two pictures in turn, again and again", async () => {
      const [device] = (await open("heartbeat")) as [SimulatorInstance];
      const [first, second] = picturesOfBrainOn(device) as [Picture, Picture];
      assert.notEqual(first, second);
      const shown = changesOf(run(8000, () => pictureOn(device)));

      assert.ok(shown.length >= 6);
      assert.deepEqual(
        shown,
        shown.map((_, i) => (i % 2 === 0 ? first : second))
      );
    });

    it("coin toss is dark until a shake, lands on one face after each, and on both over many", async () => {
      const [device] = (await open("coin-toss")) as [SimulatorInstance];
      const [coin, ...faces] = picturesOfBrainOn(device) as [Picture, ...Picture[]];
      assert.equal(new Set([coin, ...faces]).size, 3);
      assert.deepEqual(changesOf(run(2000, () => pictureOn(device))), [DARK]);

      const landed: Picture[] = [];
      for (let toss = 0; toss < 40; toss++) {
        const before = pictureOn(device);
        device.gestureInjector.select(AccelerometerGesture.Shake);
        const shown = changesOf([before, ...run(4000, () => pictureOn(device))]);
        const face = shown[shown.length - 1]!;
        assert.ok(faces.includes(face));
        assert.deepEqual(shown, [before, coin, face]);
        landed.push(face);
      }
      assert.deepEqual(new Set(landed), new Set(faces));
    });

    for (const grip of ["board", "joystick"] as const) {
      for (const [perSecond, frameMs] of [2, 4, 6].flatMap((perSecond) => [16, 33, 50].map((ms) => [perSecond, ms]))) {
        it(`a shake of the ${grip} by hand, ${perSecond} times a second, tosses one coin in frames of ${frameMs} ms`, async () => {
          const [device] = (await open("coin-toss")) as [SimulatorInstance];
          const [coin] = picturesOfBrainOn(device) as [Picture];
          mock.timers.enable({ apis: ["setTimeout"] });
          const boardWidth = 344;
          const reach = grip === "board" ? 80 : 20;
          const hand = new BoardHand({
            onMove: () => {},
            onTilt: (tilt) => liveMotionOf(device).onTilt(tilt),
            onShake: () => liveMotionOf(device).onGesture(AccelerometerGesture.Shake),
          });
          let ms = 0;
          const seen: { isShake: boolean; picture: Picture }[] = [];
          const frame = (isShaking: boolean) => {
            for (const end = ms + frameMs; ms < end; ms++) {
              mock.timers.tick(1);
              if (isShaking && ms % 8 === 0) {
                hand.move(1, reach * Math.sin((ms / 1000) * perSecond * 2 * Math.PI), 0, ms);
              }
            }
            store.simulator.tick(frameMs);
            const isShake = device.microbit.accelerometer.getGesture() === AccelerometerGesture.Shake;
            seen.push({ isShake, picture: pictureOn(device) });
          };

          hand.press(grip, 1, 0, 0, boardWidth);
          while (ms < 3000) {
            frame(true);
          }
          hand.release(1);
          while (ms < 7000) {
            frame(false);
          }
          mock.timers.reset();

          assert.equal(seen.filter(({ isShake }, i) => isShake && !seen[i - 1]?.isShake).length, 1);
          const shown = changesOf(seen.map(({ picture }) => picture));
          assert.equal(shown.length, 3);
          assert.deepEqual(shown.slice(0, 2), [DARK, coin]);
        });
      }
    }

    it("radio doorbell rings the second micro:bit, each time, and leaves the first as it was", async () => {
      const [button, bell] = (await open("radio-doorbell")) as [SimulatorInstance, SimulatorInstance];
      const [picture] = picturesOfBrainOn(bell);
      const read = () => ({
        pictures: [pictureOn(button), pictureOn(bell)],
        sounds: [button, bell].map((device) => device.snapshot().speaker.playing !== undefined),
      });
      const quiet = { pictures: [DARK, DARK], sounds: [false, false] };
      assert.ok(run(500, read).every((state) => JSON.stringify(state) === JSON.stringify(quiet)));

      for (let ring = 0; ring < 2; ring++) {
        button.microbit.setButtonPressed("A", true);
        const states = run(100, read);
        button.microbit.setButtonPressed("A", false);
        states.push(...run(4000, read));

        assert.deepEqual(changesOf(states.map(({ pictures }) => pictures[0]!)), [DARK]);
        assert.ok(states.every(({ sounds }) => !sounds[0]));
        assert.ok(states.some(({ pictures }) => pictures[1] === picture));
        assert.ok(states.some(({ sounds }) => sounds[1]));
        assert.deepEqual(states[states.length - 1], quiet);
      }
    });

    it("night light is dark in the light the simulator starts with, and follows the light level", async () => {
      const [device] = (await open("night-light")) as [SimulatorInstance];
      const [picture] = picturesOfBrainOn(device);
      assert.notEqual(picture, DARK);
      assert.deepEqual(changesOf(run(2000, () => pictureOn(device))), [DARK]);
      const daylight = device.microbit.display.getLightLevel();

      for (let night = 0; night < 3; night++) {
        device.microbit.setLightLevel(0);
        assert.deepEqual(changesOf(run(3000, () => pictureOn(device))), [picture]);
        device.microbit.setLightLevel(daylight);
        assert.deepEqual(changesOf(run(3000, () => pictureOn(device))), [picture, DARK]);
      }
    });

    it("night light changes at most twice a second while the light wavers around its threshold", async () => {
      const [device] = (await open("night-light")) as [SimulatorInstance];
      let level = 0;
      const pictures = run(10_000, () => {
        level = level === 0 ? 255 : 0;
        device.microbit.setLightLevel(level);
        return pictureOn(device);
      });

      assert.ok(changesOf(pictures).length <= 21);
    });

    it("each example's card shows its micro:bits as its brains can light them", async () => {
      for (const example of shippedExamples) {
        await store.openCopyOfExample(example);
        const fleet = store.simulator.getInstances();

        assert.equal(example.boards.length, fleet.length);
        for (const [i, device] of fleet.entries()) {
          assert.ok([DARK, ...picturesOfBrainOn(device)].includes(example.boards[i]!.leds.join()), example.id);
        }
        assert.ok(example.boards.some(({ leds }) => leds.join() !== DARK));
      }
    });
  });

  describe("as new projects", () => {
    it("a new project is a whole copy of the starter, under the next free name", async () => {
      assert.equal(starterDocument, DOCUMENTS.starter);
      await store.createProject();
      assert.equal(store.getView(), "project");
      await store.createProject();

      assert.deepEqual(await projectNames(), ["Project 1", "Project 2"]);
      for (const { id } of await store.projectManager.listProjects()) {
        assert.deepEqual(await storedContentOf(id), contentOf("starter"));
      }
    });

    it("the examples stand in a fixed order, each with its own document, a name and a description", () => {
      assert.deepEqual(
        shippedExamples.map(({ id, document }) => [id, document]),
        ["heartbeat", "coin-toss", "radio-doorbell", "night-light"].map((file) => [file, DOCUMENTS[file]])
      );
      for (const { title, description } of shippedExamples.map(exampleWords)) {
        assert.ok(title && description);
      }
    });

    it("an example opens as a whole copy with its own name", async () => {
      for (const example of shippedExamples) {
        await store.openCopyOfExample(example);

        const { id, name } = store.activeProjectManifest!;
        assert.equal(store.getView(), "project");
        assert.equal(name, JSON.parse(example.document).manifest.name);
        assert.deepEqual(await storedContentOf(id), contentOf(example.id));
      }
    });

    it("an example opened twice makes two projects, and a change to one leaves the other's records alone", async () => {
      const example = shippedExamples[0]!;
      await store.openCopyOfExample(example);
      const first = store.activeProjectManifest!;
      const firstRecords = await recordsOf(first.id);
      await store.openCopyOfExample(example);
      const second = store.activeProjectManifest!;
      const secondRecords = await recordsOf(second.id);

      const brainId = store.getBrains()[0]!.id;
      const { history, brainDef } = store.brainEdits.open(brainId)!;
      history.executeCommand(new AddPageCommand(brainDef));
      store.brainEdits.close();
      await store.addMicrobit(brainId);
      await store.closeProject();

      assert.notEqual(second.id, first.id);
      assert.deepEqual([first.name, second.name], [first.name, `${first.name} 2`]);
      assert.deepEqual(await recordsOf(first.id), firstRecords);
      assert.notDeepEqual(await recordsOf(second.id), secondRecords);
    });

    it("stays at home, with no project left, when a copy cannot be stored whole", async () => {
      const { put } = IDBObjectStore.prototype;
      mock.method(IDBObjectStore.prototype, "put", function (this: IDBObjectStore, value: unknown, key?: IDBValidKey) {
        if (this.name === "appData") {
          throw new Error("full");
        }
        return key === undefined ? put.call(this, value) : put.call(this, value, key);
      });

      await assert.rejects(store.openCopyOfExample(shippedExamples[0]!));
      await assert.rejects(store.createProject());
      assert.equal(store.getView(), "home");
      assert.equal(store.activeProjectManifest, undefined);
      assert.deepEqual(await projectNames(), []);
    });
  });
});
