/**
 * What the app shows and holds as projects open, close and take each other's
 * place. Each case drives the real store, made by its own `create()`, over
 * IndexedDB; only the browser around it is stood in for.
 */

import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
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
  FOLDER_HOST_MODE_FOLDER,
  FOLDER_HOST_MODE_URL_PARAM,
  type FolderAppMessage,
  type FolderHostMessage,
} from "@wendoo/bridge-app";
import { logger } from "@wendoo/core/app";
import type { IBrainTileDef } from "@wendoo/core/brain";
import { IDBFactory } from "fake-indexeddb";
import { name as appName } from "../../package.json";
import type { AppView, MicrobitSimEnvironmentStore } from "./microbit-sim-environment-store";
import { BRAINS_INDEX_KEY, SIMULATOR_STATE_KEY } from "./project-io";
import type { InstanceFiberFault } from "./simulator";

const EMBEDDED_EXTENSIONS_STUB = new URL("../extension-tests/embedded-extensions-stub.mjs", import.meta.url).href;
registerHooks({
  resolve: (specifier, context, nextResolve) =>
    specifier === "virtual:wendoo-embedded-extensions"
      ? { url: EMBEDDED_EXTENSIONS_STUB, shortCircuit: true }
      : nextResolve(specifier, context),
});
const { MicrobitSimEnvironmentStore: StoreClass } = await import("./microbit-sim-environment-store");

const BUTTON_A_TILE = "tile.sensor->microbit-v2.button-a";
const BUTTON_B_TILE = "tile.sensor->microbit-v2.button-b";

/** The records in which a project keeps its brains, their order and its fleet. */
const RECORD_KEYS = ["brains", BRAINS_INDEX_KEY, SIMULATOR_STATE_KEY] as const;

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => {
      data.delete(key);
    },
    setItem: (key, value) => {
      data.set(key, String(value));
    },
  } as Storage;
}

/** The names of the locks held, by this tab or by one a case makes up. */
const heldLocks = new Set<string>();

/** The part of the Web Locks API that keeps a project to one tab: a request that does not wait. */
const locks = {
  async request(name: string, _options: unknown, use: (lock: object | null) => Promise<void>): Promise<void> {
    if (heldLocks.has(name)) {
      await use(null);
      return;
    }
    heldLocks.add(name);
    await use({});
    heldLocks.delete(name);
  },
};

/** The animation frames asked for and not cancelled. No case lets one run. */
const waitingFrames = new Set<number>();
let lastFrame = 0;

function define(name: string, value: unknown): void {
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
}

/** Stand in for a page of this app at the address query `search`, in a browser that has stored nothing. */
function openBrowser(search = ""): void {
  heldLocks.clear();
  waitingFrames.clear();
  define("indexedDB", new IDBFactory());
  define("localStorage", memoryStorage());
  define("sessionStorage", memoryStorage());
  define("navigator", { locks });
  define("window", Object.assign(new EventTarget(), { location: { search } }));
  define("requestAnimationFrame", () => {
    waitingFrames.add(++lastFrame);
    return lastFrame;
  });
  define("cancelAnimationFrame", (frame: number) => {
    waitingFrames.delete(frame);
  });
}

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

  /** The open project as the store holds it: its brains by name, and the brain on each micro:bit by its id. */
  function held() {
    return {
      brains: store.getBrains().map(({ name }) => name),
      fleet: store.simulator.getInstances().map(({ id, flashedBrainId }) => [id, flashedBrainId]),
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
    const brain = (await store.getBrain(id))!;
    brain.pages().get(0)!.children().get(0)!.when().appendTile(tile(whenTile));
    await store.saveBrain(id, brain);
    return id;
  }

  /** What a project is expected to hold and to have stored. */
  interface ProjectState {
    readonly id: string;
    readonly held: ReturnType<typeof held>;
    readonly records: readonly (string | undefined)[];
  }

  /** Create a project with a micro:bit for each of `brains`, running it, and one more without a brain; then go home. */
  async function makeProject(brains: Readonly<Record<string, string>>): Promise<ProjectState> {
    await store.createProject();
    for (const [name, whenTile] of Object.entries(brains)) {
      const brainId = await addBrain(name, whenTile);
      const instances = store.simulator.getInstances();
      await store.flashBrainToInstance(instances[instances.length - 1]!.id, brainId);
      store.simulator.addInstance();
    }
    const state = { id: openId(), held: held() };
    await store.closeProject();
    return { ...state, records: await recordsOf(state.id) };
  }

  /** Two projects that differ in their brains and in the size of their fleets. */
  async function makeTwoProjects(): Promise<[ProjectState, ProjectState]> {
    const first = await makeProject({ Zebra: BUTTON_A_TILE, Ant: BUTTON_B_TILE });
    const second = await makeProject({ Owl: BUTTON_B_TILE });
    assert.equal(first.held.fleet.length, 3);
    assert.equal(second.held.fleet.length, 2);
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
        assert.equal(await stored.loadAppData(first.id, BRAINS_INDEX_KEY), first.records[1]);
        await store.switchProject(first.id);
        assert.deepEqual(held(), { ...first.held, brains: [...first.held.brains, "Late"] });
      });
    }

    it("stores no micro:bit added while no project is open", async () => {
      const [first, second] = await makeTwoProjects();
      store.simulator.addInstance();
      await store.switchProject(second.id);

      assertShown(second);
      await assertStoredAsBefore(first, second);
    });

    it("stops the simulator and what the assistant does, and drops the faults, as a project closes", async () => {
      const [first] = await makeTwoProjects();
      await store.switchProject(first.id);
      const stopAll = mock.method(store.assistant, "stopAll");
      const brainId = store.getBrains()[0]!.id;
      const fault = { instanceId: "any", brainId, fiberId: 1, err: { tag: "fault", message: "" } };
      (store as unknown as { recordRuntimeFault(fault: InstanceFiberFault): void }).recordRuntimeFault(
        fault as unknown as InstanceFiberFault
      );
      store.simulator.start();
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

  describe("creating and importing", () => {
    it("opens each new project, empty, under the next free name", async () => {
      await store.createProject();
      assert.equal(store.getView(), "project");
      assert.deepEqual(store.getBrains(), []);
      assert.equal(store.simulator.getInstances().length, 1);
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
    await store.addBrain("Only");

    assert.equal(store.activeProjectManifest?.id, "folder-project");
    assert.equal(store.simulator.getInstances().length, 1);
    assert.deepEqual(views, ["project"]);
    assert.equal(store.chrome.showHome, false);
  });

  it("takes up a fleet written into the folder from outside without writing back a part of it", async () => {
    await store.initialize();
    const brainId = await store.addBrain("Only");
    const manifest = JSON.parse(manifestWrites[manifestWrites.length - 1]!);
    const fleet = { order: ["one", "two"], flash: { one: brainId, two: brainId } };
    manifest.app[appName].simulator = fleet;
    manifestWrites = [];
    send({
      type: "folder:externalChange",
      payload: { action: "write", path: WENDOO_JSON_PATH, content: JSON.stringify(manifest), newEtag: "disk-2" },
    });
    await new Promise((resolve) => setTimeout(resolve, 50));

    assert.deepEqual(
      store.simulator.getInstances().map(({ id, flashedBrainId }) => [id, flashedBrainId]),
      Object.entries(fleet.flash)
    );
    for (const content of manifestWrites) {
      assert.deepEqual(JSON.parse(content).app[appName].simulator, fleet);
    }
  });
});
