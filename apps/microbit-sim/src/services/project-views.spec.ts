/**
 * What the app shows and holds as projects open, close and take each other's
 * place. Each case drives the real store, made by its own `create()`, over
 * IndexedDB; only the browser around it is stood in for.
 */

import "fake-indexeddb/auto";
import "./test-only-vite-modules";
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import {
  AppHostError,
  AppHostErrorCode,
  createIdbProjectStore,
  ProjectManager,
  type ProjectStore,
  WENDOO_JSON_PATH,
} from "@wendoo/app-host";
import {
  AppEnvironmentHost,
  FOLDER_HOST_MODE_FOLDER,
  FOLDER_HOST_MODE_URL_PARAM,
  type FolderAppMessage,
  type FolderHostMessage,
} from "@wendoo/bridge-app";
import { logger } from "@wendoo/core/app";
import { type IBrainTileDef, RuleSide } from "@wendoo/core/brain";
import { AddTileCommand, type BrainRuleDef, RenameBrainCommand } from "@wendoo/core/brain/model";
import { name as appName } from "../../package.json";
import { loadBindingToken, saveBindingToken } from "./binding-token-persistence";
import { CARD_BOARDS_KEY, type CardBoards, cardBoardColorOf, cardBoardsOf, darkCardBoards } from "./card-boards";
import type { AppView, MicrobitSimEnvironmentStore } from "./microbit-sim-environment-store";
import { BRAIN_LIST_KEY, type ListedBrain } from "./project-io";
import { microbitColorsOf } from "./project-microbits";
import type { InstanceFiberFault } from "./simulator";
import { heldLocks, openBrowser, waitingFrames } from "./test-only-browser";

const { MicrobitSimEnvironmentStore: StoreClass } = await import("./microbit-sim-environment-store");
const { shippedExamples } = await import("./shipped-examples");

const BUTTON_A_TILE = "tile.sensor->microbit-v2.button-a";
const BUTTON_B_TILE = "tile.sensor->microbit-v2.button-b";

/** The records in which a project keeps its brains, their order and their micro:bits. */
const RECORD_KEYS = ["brains", BRAIN_LIST_KEY] as const;

describe("the app's store", () => {
  let store: MicrobitSimEnvironmentStore;
  /** A second way into the same database, for reading what is stored without the store under test. */
  let stored: ProjectStore;

  beforeEach(async () => {
    // Projects here name a target library that the stub bundle lacks, which each load warns of.
    mock.method(logger, "warn", () => {});
    openBrowser();
    stored = await createIdbProjectStore(appName);
    store = await StoreClass.create();
    await store.initialize();
  });

  afterEach(() => {
    store.dispose();
    mock.restoreAll();
  });

  /** Load the page again: in this tab, or in a new one, which has no session of its own. */
  async function loadPage(tab: "same tab" | "new tab"): Promise<void> {
    store.dispose();
    heldLocks.clear();
    if (tab === "new tab") {
      sessionStorage.clear();
    }
    store = await StoreClass.create();
    await store.initialize();
  }

  const openId = (): string => store.activeProjectManifest!.id;

  /** The text of each record of the project `id`, as stored. */
  async function recordsOf(id: string): Promise<(string | undefined)[]> {
    return Promise.all(RECORD_KEYS.map((key) => stored.loadAppData(id, key)));
  }

  /** The open project as the store holds it: its brains by name, and each micro:bit with its brain and color. */
  function held() {
    return {
      brains: store.getBrains().map(({ name }) => name),
      fleet: store.simulator.getInstances().map(({ id, brainId, color }) => [id, brainId, color]),
    };
  }

  const NOTHING_HELD = { brains: [], fleet: [] };

  function tile(tileId: string): IBrainTileDef {
    for (const catalog of store.env.tileCatalogs()) {
      const def = catalog.get(tileId);
      if (def) {
        return def;
      }
    }
    assert.fail(`${tileId} is registered`);
  }

  /** Add a brain named `name` to the open project, whose one rule has `whenTile` on its WHEN side. */
  async function addBrain(name: string, whenTile: string): Promise<string> {
    const id = await store.addBrain(name);
    const { history, brainDef } = store.brainEdits.open(id)!;
    const rule = brainDef.pages().get(0).children().get(0) as BrainRuleDef;
    history.executeCommand(new AddTileCommand(rule, RuleSide.When, tile(whenTile)));
    store.brainEdits.close();
    await store.brainEdits.flush();
    return id;
  }

  /** What a project is expected to hold and to have stored. */
  interface ProjectState {
    readonly id: string;
    readonly held: ReturnType<typeof held>;
    readonly records: readonly (string | undefined)[];
  }

  /** Create a project with `brains` beside the starter's, the first of them on two micro:bits; then go home. */
  async function makeProject(brains: Readonly<Record<string, string>>): Promise<ProjectState> {
    await store.createProject();
    for (const [name, whenTile] of Object.entries(brains)) {
      await addBrain(name, whenTile);
    }
    await store.addMicrobit(store.getBrains()[1]!.id);
    const state = { id: openId(), held: held() };
    await store.closeProject();
    return { ...state, records: await recordsOf(state.id) };
  }

  /** Two projects that differ in their brains and in the size of their fleets. */
  async function makeTwoProjects(): Promise<[ProjectState, ProjectState]> {
    const first = await makeProject({ Zebra: BUTTON_A_TILE, Ant: BUTTON_B_TILE });
    const second = await makeProject({ Owl: BUTTON_B_TILE });
    assert.equal(first.held.fleet.length, 4);
    assert.equal(second.held.fleet.length, 3);
    assert.ok([...first.records, ...second.records].every((record) => record !== undefined));
    return [first, second];
  }

  async function assertStoredAsBefore(...projects: readonly ProjectState[]): Promise<void> {
    for (const { id, records } of projects) {
      assert.deepEqual(await recordsOf(id), records);
    }
  }

  function assertHome(): void {
    assert.equal(store.getView(), "home");
    assert.equal(store.activeProjectManifest, undefined);
    assert.deepEqual(held(), NOTHING_HELD);
  }

  function assertShown(project: ProjectState): void {
    assert.equal(store.getView(), "project");
    assert.equal(openId(), project.id);
    assert.deepEqual(held(), project.held);
  }

  async function projectNames(): Promise<string[]> {
    return (await store.projectManager.listProjects()).map(({ name }) => name).sort();
  }

  /** Record each view the store turns to from now on, with what it holds at that moment. */
  function watchViews(): [AppView, ReturnType<typeof held>][] {
    const turns: [AppView, ReturnType<typeof held>][] = [];
    store.subscribeToView(() => turns.push([store.getView(), held()]));
    return turns;
  }

  describe("as the page loads", () => {
    it("stands at home with nothing stored, and creates no project", async () => {
      assertHome();
      assert.deepEqual(await projectNames(), []);
    });

    it("stands at home in a new tab with projects stored", async () => {
      const [first, second] = await makeTwoProjects();
      await loadPage("new tab");

      assertHome();
      await assertStoredAsBefore(first, second);
    });

    it("returns to the project this tab had open", async () => {
      const [first, second] = await makeTwoProjects();
      await store.switchProject(first.id);
      await loadPage("same tab");

      assertShown(first);
      await assertStoredAsBefore(first, second);
    });

    it("stays at home when this tab had gone home", async () => {
      const [first] = await makeTwoProjects();
      await store.switchProject(first.id);
      await store.closeProject();
      await loadPage("same tab");

      assertHome();
    });
  });

  describe("between projects", () => {
    it("shows each project with its own brains and fleet, by way of home, and changes no record", async () => {
      const [first, second] = await makeTwoProjects();
      for (const project of [first, second, first]) {
        await store.switchProject(project.id);
        assertShown(project);
        await assertStoredAsBefore(first, second);

        await store.closeProject();
        assertHome();
        await assertStoredAsBefore(first, second);
      }
    });

    it("shows each project with its own brains and fleet in the other's place, without going home", async () => {
      const [first, second] = await makeTwoProjects();
      await store.switchProject(first.id);
      const turns = watchViews();
      for (const project of [second, first, second]) {
        await store.switchProject(project.id);
        assertShown(project);
        await assertStoredAsBefore(first, second);
      }
      assert.deepEqual(turns, []);
    });

    it("turns to a project once its brains and fleet are restored, and to home once they are let go of", async () => {
      const [first] = await makeTwoProjects();
      const turns = watchViews();
      await store.switchProject(first.id);
      await store.closeProject();

      assert.deepEqual(turns, [
        ["project", first.held],
        ["home", NOTHING_HELD],
      ]);
    });

    it("never shows a project that was asked to close while it opened", async () => {
      const [first, second] = await makeTwoProjects();
      const turns = watchViews();
      await Promise.all([store.switchProject(first.id), store.closeProject()]);

      assertHome();
      assert.deepEqual(turns, []);
      await assertStoredAsBefore(first, second);
    });

    it("ends with the project asked for last when another opens before the first is restored", async () => {
      const [first, second] = await makeTwoProjects();
      await Promise.all([store.switchProject(first.id), store.switchProject(second.id)]);

      assertShown(second);
      await assertStoredAsBefore(first, second);
    });

    for (const next of ["another project", "home"] as const) {
      it(`lists a brain with its own project when its save settles after ${next} has taken that project's place`, async () => {
        const [first, second] = await makeTwoProjects();
        await store.switchProject(first.id);
        const { host } = store;
        const save = host.saveBrainForKey.bind(host);
        let settle = () => {};
        const settled = new Promise<void>((resolve) => {
          settle = resolve;
        });
        const slowSave = mock.method(host, "saveBrainForKey", async (...args: Parameters<typeof save>) => {
          await save(...args);
          await settled;
        });
        const adding = store.addBrain("Late");
        await (next === "home" ? store.closeProject() : store.switchProject(second.id));
        settle();
        await adding;
        slowSave.mock.restore();

        if (next === "home") {
          assertHome();
        } else {
          assertShown(second);
        }
        await assertStoredAsBefore(second);
        assert.equal(await stored.loadAppData(first.id, BRAIN_LIST_KEY), first.records[1]);
        await store.switchProject(first.id);
        assert.deepEqual(held().brains, [...first.held.brains, "Late"]);
        assert.deepEqual(held().fleet.slice(0, -1), first.held.fleet);
      });
    }

    it("stores no micro:bit added while no project is open", async () => {
      const [first, second] = await makeTwoProjects();
      await store.addMicrobit(first.held.fleet[0]![1]!);
      await store.switchProject(second.id);

      assertShown(second);
      await assertStoredAsBefore(first, second);
    });

    it("stops the simulator and what the assistant does, and drops the faults, as a project closes", async () => {
      const [first] = await makeTwoProjects();
      await store.switchProject(first.id);
      const stopAll = mock.method(store.assistant, "stopAll");
      const brainId = store.getBrains()[0]!.id;
      recordFault(store, brainId);
      assert.equal(waitingFrames.size, 1);
      assert.equal(store.getBrainRuntimeFaults(brainId).length, 1);

      await store.closeProject();
      assert.equal(waitingFrames.size, 0);
      assert.equal(stopAll.mock.callCount(), 1);
      assert.equal(store.getBrainRuntimeFaults(brainId).length, 0);
    });

    it("keeps the project open, whole, when it cannot be saved", async () => {
      const [first] = await makeTwoProjects();
      await store.switchProject(first.id);
      const failing = mock.method(store.projectManager, "saveAppData", async () => {
        throw new Error("full");
      });

      await assert.rejects(store.closeProject());
      assertShown(first);

      failing.mock.restore();
      await store.closeProject();
      assertHome();
      await assertStoredAsBefore(first);
    });

    it("stays at home when the project is open in another tab", async () => {
      const [first] = await makeTwoProjects();
      heldLocks.add(`${appName}:project:${first.id}:tab-lock`);

      await assert.rejects(
        store.switchProject(first.id),
        (error) => error instanceof AppHostError && error.code === AppHostErrorCode.PROJECT_ALREADY_OPEN_IN_ANOTHER_TAB
      );
      assertHome();
    });

    it("passes an asset address through with no project open", () => {
      assert.doesNotThrow(() => store.resolveVfsAssetUrl("/vfs/icon.svg"));
    });
  });

  describe("the card of a project", () => {
    /** Light the micro:bits of the open project's fleet, each at one LED of its own, at `brightness`. */
    function light(brightness: number): CardBoards {
      const boards = store.simulator.getInstances().map(({ microbit, color }, i) => {
        microbit.display.clear();
        microbit.display.setPixelValue(i, 0, brightness);
        return { leds: Array.from({ length: 25 }, (_, led) => (led === i ? brightness : 0)), color };
      });
      return cardBoardsOf(boards);
    }

    it("shows each project's own boards as they were last seen, by way of home and without it", async () => {
      const [first, second] = await makeTwoProjects();
      await store.switchProject(first.id);
      const ofFirst = light(255);
      await store.switchProject(second.id);
      const ofSecond = light(100);
      await store.closeProject();

      assert.equal(ofFirst.total, 4);
      assert.equal(ofSecond.total, 3);
      assert.deepEqual(await store.loadCardBoards(first.id), ofFirst);
      assert.deepEqual(await store.loadCardBoards(second.id), ofSecond);
      await loadPage("new tab");
      assert.deepEqual(await store.loadCardBoards(first.id), ofFirst);
    });

    it("shows the last change to what reads it as the app turns to home", async () => {
      const [first] = await makeTwoProjects();
      let read: Promise<CardBoards> | undefined;
      store.subscribeToView(() => {
        if (store.getView() === "home") {
          read = store.loadCardBoards(first.id);
        }
      });
      for (const brightness of [10, 20]) {
        await store.switchProject(first.id);
        const shown = light(brightness);
        await store.closeProject();
        assert.deepEqual(await read, shown);
      }
    });

    it("is stored while the project stays open, as when the page is hidden", async () => {
      const [first] = await makeTwoProjects();
      await store.switchProject(first.id);
      const shown = light(255);
      await store.saveCardBoards();

      await loadPage("same tab");
      assert.deepEqual(await store.loadCardBoards(first.id), shown);
    });

    it("shows three of five boards, and how many there are", async () => {
      await store.createProject();
      const id = openId();
      while (store.simulator.getInstances().length < 5) {
        await store.addMicrobit(store.getBrains()[0]!.id);
      }
      light(255);
      await store.closeProject();

      const { total, boards } = await store.loadCardBoards(id);
      assert.equal(total, 5);
      assert.deepEqual(
        boards.map(({ leds }) => leds.indexOf(255)),
        [0, 1, 2]
      );
    });

    it("shows the stored micro:bits dark in their colors without a readable record, by the rule where none is stored, and one where there is none", async () => {
      const [first] = await makeTwoProjects();
      await stored.deleteAppData(first.id, CARD_BOARDS_KEY);
      const list = JSON.parse(first.records[1]!) as { brains: ListedBrain[] };
      const repainted = list.brains.map(({ id, microbits }) => ({
        id,
        microbits: microbits.map((microbit) => ({ ...microbit, color: "red" })),
      }));
      await stored.saveAppData(first.id, BRAIN_LIST_KEY, JSON.stringify({ brains: repainted }));
      const dark = darkCardBoards(["red", "red", "red", "red"]);
      assert.deepEqual(await store.loadCardBoards(first.id), dark);

      const board = { leds: Array(25).fill(0), color: "red" };
      const malformed = [
        { total: 1, boards: [{ ...board, leds: [0] }] },
        { total: 1, boards: [{ ...board, leds: [256, ...board.leds.slice(1)] }] },
        { total: 1, boards: [{ ...board, color: "pink" }] },
        { total: 2, boards: [board] },
        { total: 0, boards: [] },
      ];
      for (const record of ["{", "null", ...malformed.map((value) => JSON.stringify(value))]) {
        await stored.saveAppData(first.id, CARD_BOARDS_KEY, record);
        assert.deepEqual(await store.loadCardBoards(first.id), dark, record);
      }

      const uncolored = [{ id: "one", microbits: [{ id: "a" }, { id: "b", color: "red" }, { id: "c" }] }];
      await stored.saveAppData(first.id, BRAIN_LIST_KEY, JSON.stringify({ brains: uncolored }));
      const [ofFirst, , ofThird] = microbitColorsOf(first.id, [{}, {}, {}]);
      assert.deepEqual(await store.loadCardBoards(first.id), darkCardBoards([ofFirst!, "red", ofThird!]));

      await stored.deleteAppData(first.id, BRAIN_LIST_KEY);
      assert.deepEqual(await store.loadCardBoards(first.id), darkCardBoards([cardBoardColorOf(first.id)]));
    });

    it("is not part of an export", async () => {
      const [first] = await makeTwoProjects();
      await store.switchProject(first.id);
      light(255);
      await store.saveCardBoards();

      const { app } = JSON.parse(await store.exportProject()).manifest;
      assert.deepEqual(Object.keys(app), [appName]);
      assert.deepEqual(Object.keys(app[appName]), ["brains"]);
    });
  });

  describe("the brains and micro:bits of an open project", () => {
    const listOf = async (id: string) =>
      (JSON.parse((await stored.loadAppData(id, BRAIN_LIST_KEY))!) as { brains: ListedBrain[] }).brains;
    const microbitsOf = (brainId: string) =>
      store.simulator.getInstances().filter((instance) => instance.brainId === brainId);

    /** What the brain list of the open project should be, from what is held. */
    const heldList = () =>
      store.getBrains().map(({ id }) => ({ id, microbits: microbitsOf(id).map(({ id, color }) => ({ id, color })) }));

    /** Open a new project whose stored list is replaced by what `change` makes of it, with its brains "A" and "B". */
    async function openWithList(change: (brains: ListedBrain[]) => unknown): Promise<string> {
      await store.createProject();
      const id = openId();
      await store.removeBrain(store.getBrains()[0]!.id);
      await store.addBrain("A");
      await store.addBrain("B");
      await store.closeProject();
      await stored.saveAppData(id, BRAIN_LIST_KEY, JSON.stringify({ brains: change(await listOf(id)) }));
      await store.switchProject(id);
      return id;
    }

    it("runs an added and an imported brain on a micro:bit of its own", async () => {
      await store.createProject();
      const added = await store.addBrain("Added");
      const file = new File([(await store.exportBrainSource(added))!], "added.brain");
      const imported = await store.importBrain(file);

      assert.notEqual(imported, added);
      for (const id of [added, imported]) {
        assert.deepEqual(
          microbitsOf(id).map(({ flashState }) => flashState.status),
          ["loaded"]
        );
      }
      assert.deepEqual(await listOf(openId()), heldList());
    });

    it("adds a micro:bit to a brain, running it, and deletes it, but never the last one of a brain", async () => {
      await store.createProject();
      const first = store.getBrains()[0]!.id;
      const second = await store.addBrain("Second");
      await store.addMicrobit(first);
      assert.deepEqual(
        store.simulator.getInstances().map(({ brainId, flashState }) => [brainId, flashState.status]),
        [first, first, second].map((id) => [id, "loaded"])
      );
      assert.deepEqual(await listOf(openId()), heldList());

      const [one, other] = microbitsOf(first);
      await store.removeMicrobit(one!.id);
      await store.removeMicrobit(other!.id);
      assert.deepEqual(microbitsOf(first), [other]);
      assert.deepEqual(await listOf(openId()), heldList());
    });

    it("deletes a brain with its micro:bits, down to none at all", async () => {
      await store.createProject();
      const id = openId();
      const first = store.getBrains()[0]!.id;
      const second = await store.addBrain("Second");
      await store.addMicrobit(first);
      const [ofSecond] = microbitsOf(second);

      await store.removeBrain(first);
      assert.deepEqual(store.simulator.getInstances(), [ofSecond]);
      await store.removeBrain(second);
      assert.deepEqual(held(), NOTHING_HELD);
      await store.closeProject();
      await store.switchProject(id);
      assert.deepEqual(held(), NOTHING_HELD);
      assert.deepEqual(await listOf(id), []);
    });

    it("gives an added micro:bit the color it has least of, and keeps the colors as others are deleted", async () => {
      await store.createProject();
      const brainId = store.getBrains()[0]!.id;
      for (let i = 0; i < 3; i++) {
        await store.addMicrobit(brainId);
      }
      const [first, second, third, fourth] = store.simulator.getInstances();
      assert.equal(new Set([first, second, third, fourth].map((instance) => instance!.color)).size, 4);

      await store.removeMicrobit(second!.id);
      await store.addMicrobit(brainId);
      const colors = store.simulator.getInstances().map(({ color }) => color);
      assert.deepEqual(colors, [first!.color, third!.color, fourth!.color, second!.color]);
    });

    it("gives a micro:bit to a listed brain without one and to a brain not listed, and stores that", async () => {
      const id = await openWithList(([a]) => [{ id: a!.id, microbits: [] }]);

      assert.deepEqual(held().brains, ["A", "B"]);
      assert.deepEqual(
        heldList().map(({ microbits }) => microbits.length),
        [1, 1]
      );
      assert.deepEqual(
        store.simulator.getInstances().map(({ color }) => color),
        microbitColorsOf(id, [{}, {}])
      );
      assert.deepEqual(await listOf(id), heldList());
    });

    it("drops the entry of a brain that does not exist, with its micro:bits, and stores that", async () => {
      let listed: ListedBrain[] = [];
      const id = await openWithList((brains) => {
        listed = brains;
        return [{ id: "gone", microbits: [{ id: "of-gone", color: "red" }] }, ...brains];
      });

      assert.deepEqual(heldList(), listed);
      assert.deepEqual(await listOf(id), listed);
    });

    it("stores nothing it repaired when a stored record could not be read", async () => {
      const [first] = await makeTwoProjects();
      await stored.saveAppData(first.id, "brains", "{");
      await store.switchProject(first.id);

      assert.ok(store.host.projectRecordFailure);
      assert.deepEqual(held(), NOTHING_HELD);
      assert.equal(await stored.loadAppData(first.id, BRAIN_LIST_KEY), first.records[1]);
    });
  });

  describe("the micro:bit shown", () => {
    const shownId = () => store.getShownMicrobit()?.id;
    const idsOf = (project: ProjectState) => project.held.fleet.map(([id]) => id!);

    it("is the one shown last in each of two projects, by way of home, in the other's place and after a reload", async () => {
      const [first, second] = await makeTwoProjects();
      await store.switchProject(first.id);
      assert.equal(shownId(), idsOf(first)[0]);
      store.showMicrobit(idsOf(first)[2]!);
      await store.switchProject(second.id);
      assert.equal(shownId(), idsOf(second)[0]);
      store.showMicrobit(idsOf(second)[1]!);
      await store.closeProject();
      assert.equal(shownId(), undefined);

      await store.switchProject(first.id);
      assert.deepEqual([shownId(), store.getMicrobitView()], [idsOf(first)[2], "one"]);
      await store.switchProject(second.id);
      assert.equal(shownId(), idsOf(second)[1]);
      await loadPage("same tab");
      assert.equal(shownId(), idsOf(second)[1]);
    });

    it("gives way to another of its brain as it is deleted, and to the project's first as its brain is", async () => {
      await store.createProject();
      const first = store.getBrains()[0]!.id;
      const second = await store.addBrain("Second");
      await store.addMicrobit(second);
      const [ofFirst, one, other] = store.simulator.getInstances();
      store.showMicrobit(other!.id);

      await store.removeMicrobit(other!.id);
      assert.equal(store.getShownMicrobit(), one);
      await store.removeBrain(second);
      assert.equal(store.getShownMicrobit(), ofFirst);
      await store.removeBrain(first);
      assert.deepEqual([store.getShownMicrobit(), store.getMicrobitView()], [undefined, "all"]);
    });

    it("stays while micro:bits come and go beside it", async () => {
      await store.createProject();
      const [shown] = store.simulator.getInstances();
      const added = await store.addMicrobit(shown!.brainId);
      const turns = mock.fn();
      store.subscribeToMicrobitView(turns);
      await store.addBrain("Other");
      await store.removeMicrobit(added!);

      assert.equal(store.getShownMicrobit(), shown);
      assert.equal(turns.mock.callCount(), 0);
    });

    it("stands behind the view of all in a project opened for the first time", async () => {
      await store.createProject();
      assert.deepEqual([store.getMicrobitView(), shownId()], ["all", store.simulator.getInstances()[0]!.id]);
      await store.openCopyOfExample(shippedExamples.find(({ id }) => id === "coin-toss")!);
      assert.equal(store.getMicrobitView(), "all");
    });

    it("comes back from the view of all, and each project opens in the view it was left in, after a reload too", async () => {
      const [first, second] = await makeTwoProjects();
      await store.switchProject(first.id);
      const [, shown] = idsOf(first);
      store.showMicrobit(shown!);
      store.showAllMicrobits();
      const standing = () => [store.getMicrobitView(), shownId()];
      assert.deepEqual(standing(), ["all", shown]);

      await store.switchProject(second.id);
      const [other] = idsOf(second);
      store.showMicrobit(other!);
      await store.switchProject(first.id);
      assert.deepEqual(standing(), ["all", shown]);
      await store.switchProject(second.id);
      assert.deepEqual(standing(), ["one", other]);
      await store.closeProject();
      await store.switchProject(first.id);
      await loadPage("same tab");
      assert.deepEqual(standing(), ["all", shown]);

      store.showMicrobit(shown!);
      await store.closeProject();
      await store.switchProject(first.id);
      assert.deepEqual(standing(), ["one", shown]);
    });

    it("is the first of a brain asked for, and stays where what is asked for does not exist", async () => {
      await store.createProject();
      const brainId = await store.addBrain("Second");
      await store.addMicrobit(brainId);
      const first = store.simulator.getInstances().find((instance) => instance.brainId === brainId);
      store.showAllMicrobits();
      store.showBrain(brainId);
      assert.deepEqual([store.getMicrobitView(), store.getShownMicrobit()], ["one", first]);

      store.showAllMicrobits();
      store.showBrain("gone");
      store.showMicrobit("gone");
      assert.deepEqual([store.getMicrobitView(), store.getShownMicrobit()], ["all", first]);
    });

    it("is none, in the view of all, for a project whose record cannot be read", async () => {
      const [first] = await makeTwoProjects();
      await stored.saveAppData(first.id, "brains", "{");
      await store.switchProject(first.id);

      assert.deepEqual([store.getShownMicrobit(), store.getMicrobitView()], [undefined, "all"]);
    });
  });

  describe("the time of an open project", () => {
    it("runs from its opening until it closes, and through each change of view, without a restart", async () => {
      const [first] = await makeTwoProjects();
      assert.equal(waitingFrames.size, 0);
      await store.switchProject(first.id);
      const running = [...waitingFrames];
      assert.equal(running.length, 1);
      const loads = store.simulator
        .getInstances()
        .map(({ runtime }) => mock.method(runtime, "loadWodalProgramImage").mock);
      const stop = mock.method(store.simulator, "stop");

      store.showAllMicrobits();
      store.showMicrobit(store.simulator.getInstances()[3]!.id);
      store.showMicrobit(store.simulator.getInstances()[0]!.id);
      assert.deepEqual([...waitingFrames], running);
      assert.equal(stop.mock.callCount(), 0);
      assert.ok(loads.every((load) => load.callCount() === 0));

      await store.closeProject();
      assert.equal(waitingFrames.size, 0);
    });

    it("lets a bell ring that a press rang by radio, through each change of view and without loading a program", async () => {
      await store.openCopyOfExample(shippedExamples.find(({ id }) => id === "radio-doorbell")!);
      const instances = store.simulator.getInstances();
      const [button, bell] = instances;
      const loads = instances.map(({ runtime }) => mock.method(runtime, "loadWodalProgramImage").mock);
      const run = (frames: number) => {
        for (let i = 0; i < frames; i++) {
          store.simulator.tick(16);
        }
      };
      const isRinging = () => bell!.snapshot().display.pixels.some((brightness) => brightness > 0);
      const pressFor = (frames: number) => {
        button!.microbit.setButtonPressed("A", true);
        run(frames);
        button!.microbit.setButtonPressed("A", false);
      };

      run(5);
      pressFor(8);
      store.showAllMicrobits();
      run(3);
      assert.ok(isRinging());
      store.showMicrobit(bell!.id);
      run(3);
      assert.ok(isRinging());
      store.showAllMicrobits();
      run(300);
      assert.ok(!isRinging());
      pressFor(8);
      run(3);
      assert.ok(isRinging());
      assert.ok(loads.every((load) => load.callCount() === 0));
    });
  });

  describe("the VS Code bridge", () => {
    /** Load the page again in this tab, and answer how often it connects the bridge as it starts. */
    async function connectionsOfReload(): Promise<number> {
      const connecting = mock.method(AppEnvironmentHost.prototype, "connectBridge", () => {});
      await loadPage("same tab");
      const count = connecting.mock.callCount();
      connecting.mock.restore();
      return count;
    }

    it("connects as the page starts with a project that has it on, and with no other", async () => {
      const [first, second] = await makeTwoProjects();
      const connect = mock.method(store.host, "connectBridge", () => {});
      await store.switchProject(first.id);
      store.setBridgeEnabled(true);
      assert.equal(connect.mock.callCount(), 1);

      assert.equal(await connectionsOfReload(), 1);
      assert.equal(store.getUiPreferences().bridgeEnabled, true);
      await store.switchProject(second.id);
      assert.equal(store.getUiPreferences().bridgeEnabled, false);
      assert.equal(await connectionsOfReload(), 0);
    });

    it("stays unconnected in a project opened later, whose choice the next start still finds", async () => {
      const [first, second] = await makeTwoProjects();
      mock.method(store.host, "connectBridge", () => {});
      await store.switchProject(first.id);
      store.setBridgeEnabled(true);
      await store.switchProject(second.id);
      const connect = mock.method(store.host, "connectBridge", () => {});
      await store.switchProject(first.id);
      store.showMicrobit(first.held.fleet[1]![0]!);

      assert.equal(store.getUiPreferences().bridgeEnabled, false);
      assert.equal(connect.mock.callCount(), 0);
      assert.equal(await connectionsOfReload(), 1);
    });

    it("ends its session and forgets its token when it is switched off, and tells who listens", async () => {
      await store.createProject();
      mock.method(store.host, "connectBridge", () => {});
      const end = mock.method(store.host, "endBridge", () => {});
      const told: boolean[] = [];
      store.subscribeToUiPreferences(() => told.push(store.getUiPreferences().bridgeEnabled));
      saveBindingToken("token");
      store.setBridgeEnabled(true);
      assert.equal(loadBindingToken(), "token");
      store.setBridgeEnabled(false);

      assert.deepEqual(told, [true, false]);
      assert.equal(end.mock.callCount(), 1);
      assert.equal(loadBindingToken(), undefined);
    });
  });

  describe("creating and importing", () => {
    it("opens each new project, with a brain on its one micro:bit, under the next free name", async () => {
      await store.createProject();
      assert.equal(store.getView(), "project");
      assert.deepEqual(
        store.simulator.getInstances().map(({ brainId }) => brainId),
        store.getBrains().map(({ id }) => id)
      );
      assert.equal(store.getBrains().length, 1);
      await store.createProject();

      assert.equal(store.activeProjectManifest?.name, "Project 2");
      assert.deepEqual(await projectNames(), ["Project 1", "Project 2"]);
    });

    it("opens an imported project with the brains and fleet it was exported with", async () => {
      const [first, second] = await makeTwoProjects();
      await store.switchProject(first.id);
      const file = new File([await store.exportProject()], "first.wendoo");
      await store.closeProject();

      const { projectId, diagnostics } = await store.importProject(file);
      assert.deepEqual(diagnostics, []);
      assert.notEqual(projectId, first.id);
      assertShown({ ...first, id: projectId! });
      await assertStoredAsBefore(first, second);
    });
  });

  describe("deleting", () => {
    it("removes what the project's card shows and its UI preferences, and leaves those of another", async () => {
      const [first, second] = await makeTwoProjects();
      for (const { id } of [first, second]) {
        await store.switchProject(id);
        store.updateUiPreferences({ bridgeEnabled: true });
      }
      await store.closeProject();
      await store.deleteProject(first.id);

      const preferencesOf = (id: string) => localStorage.getItem(`${appName}:project-ui:${id}`);
      assert.equal(await stored.loadAppData(first.id, CARD_BOARDS_KEY), undefined);
      assert.equal(preferencesOf(first.id), null);
      assert.notEqual(await stored.loadAppData(second.id, CARD_BOARDS_KEY), undefined);
      assert.notEqual(preferencesOf(second.id), null);
    });

    it("removes a project from the list at home and leaves the others", async () => {
      const [first, second] = await makeTwoProjects();
      await store.deleteProject(first.id);

      assertHome();
      assert.deepEqual(
        (await store.projectManager.listProjects()).map(({ id }) => id),
        [second.id]
      );
      await assertStoredAsBefore(second);
    });

    it("leads home when another tab deletes the open project", async () => {
      const [first, second] = await makeTwoProjects();
      await store.switchProject(first.id);
      const reasons: string[] = [];
      store.onProjectUnloading((reason) => reasons.push(reason));
      const atHome = new Promise<void>((resolve) => store.subscribeToView(resolve));

      const otherTab = new ProjectManager(stored, { allowsNoProject: true });
      await otherTab.delete(first.id);
      await atHome;
      otherTab.dispose();

      assertHome();
      assert.deepEqual(reasons, ["deleted"]);
      await assertStoredAsBefore(second);
    });
  });
});

/** Have a fault of the brain `brainId` recorded as one of its micro:bits raises it. */
function recordFault(store: MicrobitSimEnvironmentStore, brainId: string): void {
  const fault = { instanceId: "any", brainId, err: { tag: "fault", message: "" } };
  (store as unknown as { recordRuntimeFault(fault: InstanceFiberFault): void }).recordRuntimeFault(
    fault as unknown as InstanceFiberFault
  );
}

describe("the app's store in folder host mode", () => {
  /** The text of each manifest the app wrote into the folder, in order. */
  let manifestWrites: string[];

  function send(data: FolderHostMessage): void {
    window.dispatchEvent(new MessageEvent("message", { data }));
  }

  /** Stand in for the page that embeds the app and answers it for a workspace folder with an empty project. */
  function answerAsFolderHost(): void {
    const answerTo = (message: FolderAppMessage): FolderHostMessage | undefined => {
      switch (message.type) {
        case "folder:hello":
          return {
            type: "folder:welcome",
            id: message.id,
            payload: {
              protocolVersion: message.payload.protocolVersion,
              projectId: "folder-project",
              manifest: { content: JSON.stringify({ name: "Folder", version: "0.1.0" }), etag: "disk-1" },
            },
          };
        case "folder:loadFiles":
          return { type: "folder:files", id: message.id, payload: { entries: [] } };
        case "folder:manifestWrite":
          manifestWrites.push(message.payload.content);
          return { type: "folder:ack", id: message.id };
        case "folder:change":
          return { type: "folder:ack", id: message.id };
        default:
          return undefined;
      }
    };
    Object.assign(window, {
      parent: {
        postMessage(message: FolderAppMessage): void {
          const data = answerTo(message);
          if (data) {
            queueMicrotask(() => send(data));
          }
        },
      },
    });
  }

  let store: MicrobitSimEnvironmentStore;

  beforeEach(async () => {
    mock.method(logger, "warn", () => {});
    manifestWrites = [];
    openBrowser(`?${FOLDER_HOST_MODE_URL_PARAM}=${FOLDER_HOST_MODE_FOLDER}`);
    answerAsFolderHost();
    store = await StoreClass.create();
  });

  afterEach(() => {
    store.dispose();
    mock.restoreAll();
  });

  it("opens the folder's project and never turns to home", async () => {
    const views: AppView[] = [store.getView()];
    store.subscribeToView(() => views.push(store.getView()));
    await store.initialize();
    assert.equal(store.simulator.getInstances().length, 0);
    await store.addBrain("Only");

    assert.equal(store.activeProjectManifest?.id, "folder-project");
    assert.equal(store.simulator.getInstances().length, 1);
    assert.deepEqual(views, ["project"]);
    assert.equal(store.chrome.showHome, false);
  });

  it("stores nothing for a card", async () => {
    await store.initialize();
    const saving = mock.method(store.projectManager, "saveAppData");
    await store.saveCardBoards();
    await store.closeProject();

    assert.ok(saving.mock.calls.every(({ arguments: [key] }) => key !== CARD_BOARDS_KEY));
  });

  /** Write the folder's manifest from outside, with the app chunk's brain list replaced, and wait for the app. */
  async function writeFromOutside(manifest: { app: Record<string, unknown> }, brains: ListedBrain[]): Promise<void> {
    manifest.app[appName] = { brains };
    manifestWrites = [];
    send({
      type: "folder:externalChange",
      payload: { action: "write", path: WENDOO_JSON_PATH, content: JSON.stringify(manifest), newEtag: "disk-2" },
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
  }

  const lastManifest = () => JSON.parse(manifestWrites[manifestWrites.length - 1]!);
  const listedBrains = (manifest: { app: Record<string, unknown> }) =>
    (manifest.app[appName] as { brains: ListedBrain[] }).brains;

  it("takes up micro:bits written into the folder from outside without writing back a part of them", async () => {
    await store.initialize();
    const first = await store.addBrain("First");
    const second = await store.addBrain("Second");
    const kept = store.simulator.getInstances().find(({ brainId }) => brainId === first)!;
    const flashState = kept.flashState;
    const manifest = lastManifest();
    const brains: ListedBrain[] = [
      {
        id: second,
        microbits: [
          { id: "one", color: "green" },
          { id: "two", color: "red" },
        ],
      },
      listedBrains(manifest).find(({ id }) => id === first)!,
    ];
    await writeFromOutside(manifest, brains);

    assert.deepEqual(
      store.simulator.getInstances().map(({ id, brainId, color }) => [id, brainId, color]),
      brains.flatMap(({ id: brainId, microbits }) => microbits.map(({ id, color }) => [id, brainId, color]))
    );
    assert.ok(store.simulator.getInstances().every((instance) => instance.flashState.status === "loaded"));
    // The unchanged micro:bit of the unchanged brain runs on.
    assert.equal(store.simulator.getInstances()[2], kept);
    assert.equal(kept.flashState, flashState);
    for (const content of manifestWrites) {
      assert.deepEqual(listedBrains(JSON.parse(content)), brains);
    }
  });

  it("puts a brain changed from outside into its editing state as one step, which is not written back", async () => {
    await store.initialize();
    const id = await store.addBrain("Mine");
    const state = store.brainEdits.open(id)!;
    const [microbit] = store.simulator.getInstances();
    const loads = mock.method(microbit!.runtime, "loadWodalProgramImage");
    const manifest = lastManifest();
    manifest.brains[id].name = "Theirs";
    await writeFromOutside(manifest, listedBrains(manifest));

    assert.equal(store.brainEdits.open(id), state);
    assert.deepEqual([state.brainDef.name(), state.history.undoDepth()], ["Theirs", 1]);
    assert.deepEqual(
      store.getBrains().map(({ name }) => name),
      ["Theirs"]
    );
    assert.equal(loads.mock.callCount(), 1);
    assert.equal(await store.brainEdits.flush(), true);
    assert.deepEqual(manifestWrites, []);

    state.history.undo();
    await store.brainEdits.flush();
    assert.equal(lastManifest().brains[id].name, "Mine");
  });

  it("shows another micro:bit when the one shown is deleted from outside, and the first when its brain is", async () => {
    await store.initialize();
    assert.equal(store.getMicrobitView(), "all");
    const first = await store.addBrain("First");
    const second = await store.addBrain("Second");
    const added = await store.addMicrobit(second);
    store.showMicrobit(added!);
    const [ofFirst, ofSecond] = store.simulator.getInstances();

    const manifest = lastManifest();
    const [firstListed, secondListed] = listedBrains(manifest);
    const left = [firstListed!, { ...secondListed!, microbits: secondListed!.microbits.slice(0, 1) }];
    await writeFromOutside(manifest, left);
    assert.equal(store.getShownMicrobit(), ofSecond);

    delete manifest.brains[second];
    await writeFromOutside(manifest, [firstListed!]);
    assert.equal(store.getShownMicrobit(), ofFirst);
    assert.equal(ofFirst!.brainId, first);
  });

  it("drops an edit that waits on a brain deleted from outside", async () => {
    await store.initialize();
    const id = await store.addBrain("Gone");
    await store.addBrain("Kept");
    const { history, brainDef } = store.brainEdits.open(id)!;
    history.executeCommand(new RenameBrainCommand(brainDef, "Edited"));
    const manifest = lastManifest();
    delete manifest.brains[id];
    await writeFromOutside(manifest, listedBrains(manifest));
    await store.brainEdits.flush();

    assert.equal(store.brainEdits.open(id), undefined);
    assert.ok(!(id in lastManifest().brains));
  });

  it("forgets the faults of a brain changed or deleted from outside, and no others", async () => {
    await store.initialize();
    const [changed, deleted, untouched] = [
      await store.addBrain("Changed"),
      await store.addBrain("Deleted"),
      await store.addBrain("Untouched"),
    ];
    for (const id of [changed, deleted, untouched]) {
      recordFault(store, id);
    }
    const heard = mock.fn();
    store.subscribeToRuntimeFaults(heard);
    const manifest = lastManifest();
    manifest.brains[changed].name = "Renamed";
    delete manifest.brains[deleted];
    await writeFromOutside(manifest, listedBrains(manifest));

    assert.deepEqual(
      [changed, deleted, untouched].map((id) => store.getBrainRuntimeFaults(id).length),
      [0, 0, 1]
    );
    assert.ok(heard.mock.callCount() > 0);
  });

  it("restarts the micro:bits of a brain changed from outside, and drops those of a deleted one", async () => {
    await store.initialize();
    const [changed, deleted, untouched] = [
      await store.addBrain("Changed"),
      await store.addBrain("Deleted"),
      await store.addBrain("Untouched"),
    ];
    const before = store.simulator.getInstances().map(({ flashState }) => flashState);
    const manifest = lastManifest();
    manifest.brains[changed].name = "Renamed";
    delete manifest.brains[deleted];
    await writeFromOutside(manifest, listedBrains(manifest));

    const instances = store.simulator.getInstances();
    assert.deepEqual(
      instances.map(({ brainId }) => brainId),
      [changed, untouched]
    );
    assert.notEqual(instances[0]!.flashState, before[0]);
    assert.equal(instances[1]!.flashState, before[2]);
    assert.deepEqual(
      listedBrains(lastManifest()).map(({ id }) => id),
      [changed, untouched]
    );
  });
});
