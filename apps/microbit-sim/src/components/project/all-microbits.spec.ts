/**
 * The view of all micro:bits over the app's real store, in a page that is stood
 * in for. Its menus, lists and dialogs stand open in their place.
 */

import "fake-indexeddb/auto";
import "../test-only-one-react";
import "../test-only-popups";
import "@/services/test-only-vite-modules";
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { createIdbProjectStore } from "@wendoo/app-host";
import { logger } from "@wendoo/core/app";
import { type IBrainTileDef, RuleSide } from "@wendoo/core/brain";
import { AddTileCommand, type BrainRuleDef } from "@wendoo/core/brain/model";
import { act, createElement } from "react";
import type { Root } from "react-dom/client";
import type { MicrobitSimEnvironmentStore } from "@/services/microbit-sim-environment-store";
import type { InstanceFiberFault } from "@/services/simulator";
import { openBrowser } from "@/services/test-only-browser";
import { name as appName } from "../../../package.json";
import { closeStandInPage, openStandInPage, type StandInNode } from "../test-only-dom";
import type { ProjectLayout } from "./project-layout";

const { createRoot } = await import("react-dom/client");
const { MicrobitSimEnvironmentStore: StoreClass } = await import("@/services/microbit-sim-environment-store");
const { MicrobitSimEnvironmentProvider } = await import("@/contexts/microbit-sim-environment");
const { BrainDeploy } = await import("@/services/brain-deploy");
const { AllMicrobits } = await import("./AllMicrobits");
const { toast } = await import("@wendoo/ui");

const CLEAR_TILE = "tile.actuator->microbit-v2.display-clear";

describe("the view of all micro:bits", () => {
  let store: MicrobitSimEnvironmentStore;
  let page: StandInNode;
  let root: Root;
  let onEditBrain: ReturnType<typeof mock.fn<(id: string) => void>>;
  let onOpenMicrobit: ReturnType<typeof mock.fn<(id: string) => void>>;
  /** The changes of the project asked for and not awaited yet. */
  let changes: Promise<unknown>[];
  /** Reports the size of the page to the view. */
  let measure: () => void;
  let area: { readonly clientWidth: number; readonly clientHeight: number };

  beforeEach(async () => {
    mock.method(logger, "warn", () => {});
    openBrowser();
    globalThis.ResizeObserver = class {
      constructor(callback: () => void) {
        measure = callback;
      }
      observe(element: Element) {
        Object.assign(element, area);
      }
      disconnect() {}
      unobserve() {}
    } as unknown as typeof ResizeObserver;
    area = { clientWidth: 1440, clientHeight: 836 };
    page = openStandInPage();
    store = await StoreClass.create();
    await store.initialize();
    await store.createProject();
    changes = [];
    for (const name of ["addBrain", "removeBrain", "renameBrain", "addMicrobit", "removeMicrobit"] as const) {
      const change = store[name].bind(store) as (...args: string[]) => Promise<unknown>;
      mock.method(store, name, (...args: string[]) => {
        const changing = change(...args);
        changes.push(changing);
        return changing;
      });
    }
    onEditBrain = mock.fn();
    onOpenMicrobit = mock.fn();
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    store.dispose();
    closeStandInPage();
    mock.timers.reset();
    mock.restoreAll();
  });

  /** Replace the brains of the open project by new ones, each with a name and a number of micro:bits. */
  async function setBrains(...brains: readonly (readonly [name: string, count: number])[]): Promise<void> {
    for (const { id } of store.getBrains()) {
      await store.removeBrain(id);
    }
    for (const [name, count] of brains) {
      const id = await store.addBrain(name);
      for (let i = 1; i < count; i++) {
        await store.addMicrobit(id);
      }
    }
  }

  /** Show the view, in a browser with or without WebUSB, and with a micro:bit chosen as `pair` says. */
  async function show({
    layout = "wide" as ProjectLayout,
    webUsb = true,
    pair = async () => false,
    flashHex = async (_hex: string, _onProgress?: (percentage: number) => void) => {},
  } = {}) {
    const deploy = new BrainDeploy(store, { isPaired: () => false, pair, flashHex }, webUsb);
    root = createRoot(page as unknown as HTMLElement);
    const view = createElement(AllMicrobits, { deploy, layout, onEditBrain, onOpenMicrobit });
    await act(async () => root.render(createElement(MicrobitSimEnvironmentProvider, { value: store }, view)));
    await act(async () => measure());
    return deploy;
  }

  const all = (testId: string, within = page) => within.all(`[data-testid=${testId}]`);
  const frame = (place: number) => all("brain-frame")[place]!;
  const brainId = (place: number) => store.getBrains()[place]!.id;
  const microbitsOf = (place: number) =>
    store.simulator.getInstances().filter((instance) => instance.brainId === brainId(place));
  const labelsIn = (node: StandInNode) => all("open-microbit", node).map(({ text }) => text);
  const isDisabled = (node: StandInNode) => node.attributes.get("aria-disabled") === "true";
  const keyboardIsOn = (node: StandInNode) => page.ownerDocument.activeElement === node;
  const heading = () => page.all("h2")[0]!;

  /** Deliver an event to `node`, and wait until the store has stored what comes of it and the view has heard. */
  async function send(type: string, node: StandInNode, fields: object = {}): Promise<void> {
    await act(async () => {
      page.deliver(type, node, { button: 0, ...fields });
      await Promise.all(changes);
      await new Promise((resolve) => setImmediate(resolve));
    });
  }
  const press = (node: StandInNode) => send("click", node);

  /** Put the tile `tileId` on a side of the first rule of the brain at `place`. */
  async function addTile(place: number, side: RuleSide, tileId: string): Promise<void> {
    const { history, brainDef } = store.brainEdits.open(brainId(place))!;
    const tile = store.env
      .tileCatalogs()
      .map((catalog) => catalog.get(tileId))
      .find((def): def is IBrainTileDef => def !== undefined)!;
    history.executeCommand(new AddTileCommand(brainDef.pages().get(0).children().get(0) as BrainRuleDef, side, tile));
    store.brainEdits.close();
    await store.brainEdits.flush();
  }

  it("has a frame for each brain in the project's order, with a live board for each micro:bit", async () => {
    await setBrains(["Host", 1], ["Buzzer", 5], ["Lamp", 2]);
    await show();

    assert.deepEqual(
      all("brain-frame").map((node) => node.attributes.get("aria-label")),
      ["Host", "Buzzer", "Lamp"]
    );
    assert.deepEqual(
      all("brain-frame").map((node) => [all("microbit-cell", node).length, node.buttons("A").length]),
      [
        [1, 1],
        [5, 5],
        [2, 2],
      ]
    );
  });

  it("takes the keyboard to its heading as it comes", async () => {
    await show();
    assert.ok(keyboardIsOn(heading()));
  });

  describe("on a phone", () => {
    beforeEach(() => {
      area = { clientWidth: 390, clientHeight: 788 };
    });

    it("adds a micro:bit by the one button in its frame's header, which keeps the keyboard", async () => {
      await setBrains(["Host", 1], ["Buzzer", 2]);
      await show({ layout: "phone" });
      const button = all("add-microbit", frame(1))[0]!;
      assert.deepEqual([all("add-microbit").length, button.closest("ul")], [2, null]);
      button.focus();
      await press(button);
      assert.deepEqual([microbitsOf(0).length, microbitsOf(1).length], [1, 3]);
      assert.ok(keyboardIsOn(button));
    });

    it("has a label and a menu for each of several micro:bits, and for the only one of a brain its board alone", async () => {
      await setBrains(["Host", 1], ["Buzzer", 2]);
      await show({ layout: "phone" });
      const partsOf = (place: number) =>
        ["open-microbit", "microbit-actions"].map((testId) => all(testId, frame(place)).length);
      assert.deepEqual(
        [partsOf(0), partsOf(1)],
        [
          [0, 0],
          [2, 2],
        ]
      );
      assert.equal(frame(0).buttons("A").length, 1);
    });

    it("leaves adding a brain to the page's header while it is held sideways, but for a project without brains", async () => {
      area = { clientWidth: 844, clientHeight: 334 };
      await show({ layout: "sideways" });
      assert.equal(all("add-brain").length, 0);
      assert.ok(keyboardIsOn(heading()));
      await act(() => store.removeBrain(brainId(0)));
      assert.equal(all("add-brain").length, 1);
    });
  });

  it("labels the micro:bits of a brain that has several, and closes the numbers up after a deletion", async () => {
    await setBrains(["Host", 1], ["Buzzer", 3]);
    await show();
    assert.deepEqual([labelsIn(frame(0)), labelsIn(frame(1))], [[], ["Buzzer 1", "Buzzer 2", "Buzzer 3"]]);
    const [first, second, third] = microbitsOf(1);

    await press(all("delete-microbit", frame(1))[1]!);
    assert.deepEqual(labelsIn(frame(1)), ["Buzzer 1", "Buzzer 2"]);
    assert.deepEqual(microbitsOf(1), [first, third]);
    assert.ok(!store.simulator.getInstances().includes(second!));
    assert.ok(keyboardIsOn(heading()));

    await press(all("delete-microbit", frame(1))[0]!);
    assert.deepEqual(labelsIn(frame(1)), []);
  });

  it("cannot delete the only micro:bit of a brain, and can reset any, one that failed to build too", async () => {
    await setBrains(["Host", 1], ["Buzzer", 2]);
    await addTile(0, RuleSide.When, CLEAR_TILE);
    await show();
    const reset = mock.method(store, "resetInstance");

    assert.deepEqual(all("delete-microbit").map(isDisabled), [true, false, false]);
    assert.ok(!all("microbit-reset").some(isDisabled));
    for (const entry of all("microbit-reset")) {
      await press(entry);
    }
    assert.deepEqual(
      reset.mock.calls.map(({ arguments: [id] }) => id),
      store.simulator.getInstances().map(({ id }) => id)
    );
  });

  it("opens a brain by its Edit, and a micro:bit by its label", async () => {
    await setBrains(["Host", 1], ["Buzzer", 2]);
    await show();
    await press(all("brain-edit")[1]!);
    await press(all("open-microbit")[1]!);

    assert.deepEqual(onEditBrain.mock.calls[0]!.arguments, [brainId(1)]);
    assert.deepEqual(onOpenMicrobit.mock.calls[0]!.arguments, [microbitsOf(1)[1]!.id]);
  });

  it("adds a micro:bit in the free place of the last row or in a row of its own, by a button that keeps the keyboard", async () => {
    await setBrains(["Buzzer", 1]);
    await show();
    const button = all("add-microbit")[0]!;
    const isRow = () => button.parentNode!.attributes.get("class")!.includes("col-span-full");
    const columns = () => {
      const { gridTemplateColumns } = frame(0).all("ul")[0]!.style;
      return Number(String(gridTemplateColumns).match(/^repeat\((\d+)/)![1]);
    };
    button.focus();
    const places = new Set<boolean>();
    for (let count = 1; count <= 6; count++) {
      assert.equal(microbitsOf(0).length, count);
      assert.equal(isRow(), count % columns() === 0, `${count}`);
      places.add(isRow());
      await press(button);
    }

    assert.equal(places.size, 2);
    assert.equal(all("add-microbit")[0], button);
    assert.ok(keyboardIsOn(button));
  });

  it("adds a brain under a free name without a question, and opens it", async () => {
    await setBrains(["Host", 1], ["Lamp", 1]);
    await show();
    await press(all("add-brain")[0]!);

    const names = store.getBrains().map(({ name }) => name);
    assert.deepEqual(names.slice(0, 2), ["Host", "Lamp"]);
    assert.equal(new Set(names).size, 3);
    assert.equal(microbitsOf(2).length, 1);
    assert.deepEqual(onEditBrain.mock.calls[0]!.arguments, [brainId(2)]);
  });

  it("names every button, and those of a brain or a micro:bit after it", async () => {
    await setBrains(["Host", 1], ["Buzzer", 2]);
    await addTile(0, RuleSide.When, CLEAR_TILE);
    await show();
    const nameOf = (node: StandInNode) => node.attributes.get("aria-label") ?? "";

    for (const node of page.all("button")) {
      assert.ok(nameOf(node) || node.text);
    }
    for (const testId of ["deploy-button", "brain-edit", "brain-actions", "add-microbit"]) {
      const names = all(testId).map(nameOf);
      assert.ok(names.length > 0 && names.every((name, i) => name.includes(store.getBrains()[i]!.name)), testId);
    }
    const labels = ["Host", "Buzzer 1", "Buzzer 2"];
    assert.ok(all("microbit-actions").every((node, i) => nameOf(node).includes(labels[i]!)));
    const names = [...all("brain-actions"), ...all("microbit-actions")].map(nameOf);
    assert.equal(new Set(names).size, names.length);
  });

  describe("the way of a brain to a real micro:bit", () => {
    const kinds = () =>
      all("brain-frame").map((node) => [all("deploy-button", node).length, all("brain-deploy", node).length]);

    it("is a button of its frame, with its word where there is room, and an entry of the menu in a narrow frame", async () => {
      const hasWord = () => all("deploy-button").map(({ text }) => text !== "");
      await setBrains(["Host", 1], ["Lamp", 1]);
      await show();
      assert.deepEqual(kinds(), new Array(2).fill([1, 0]));
      assert.deepEqual(hasWord(), [true, true]);

      await act(async () => setBrains(["Host", 1], ["Buzzer", 5]));
      assert.deepEqual(kinds(), new Array(2).fill([1, 0]));
      assert.deepEqual(hasWord(), [false, true]);

      await act(async () => setBrains(...Array.from({ length: 10 }, (_, i) => [`${i}`, 1] as const)));
      assert.deepEqual(kinds(), new Array(10).fill([0, 1]));
      const flash = mock.method(BrainDeploy.prototype, "flash", async () => {});
      await press(all("brain-deploy")[3]!);
      assert.deepEqual(flash.mock.calls[0]!.arguments, [brainId(3), "toast"]);
    });

    for (const [webUsb, method, how] of [
      [true, "flash", "button"],
      [false, "downloadHex", true],
    ] as const) {
      it(`takes that brain by ${method} ${webUsb ? "with" : "without"} WebUSB`, async () => {
        await setBrains(["Host", 1], ["Lamp", 1]);
        const deploy = await show({ webUsb });
        const take = mock.method(deploy, method, async () => {});
        await press(all("deploy-button")[1]!);
        assert.deepEqual(
          take.mock.calls.map((call) => call.arguments),
          [[brainId(1), how]]
        );
      });
    }

    it("shows a flash from the choosing of a micro:bit to its end, in one button that keeps the keyboard", async () => {
      await setBrains(["Host", 1], ["Lamp", 1]);
      mock.timers.enable({ apis: ["setTimeout"] });
      let choose = (_isChosen: boolean) => {};
      let report = (_percentage: number) => {};
      let finish = () => {};
      await show({
        pair: () => new Promise<boolean>((resolve) => (choose = resolve)),
        flashHex: (_hex, onProgress) => {
          report = onProgress!;
          return new Promise<void>((resolve) => (finish = resolve));
        },
      });
      const button = all("deploy-button")[1]!;
      const news = () => all("deploy-news")[1]!.text;
      const phase = () => button.attributes.get("data-phase");
      const name = () => button.attributes.get("aria-label");
      const [idleName, seen] = [name(), [[phase(), news() !== ""]]];
      const step = async (change: () => void) => {
        await act(async () => {
          change();
          await new Promise((resolve) => setImmediate(resolve));
        });
        assert.equal(all("deploy-button")[1], button);
        assert.ok(keyboardIsOn(button));
        seen.push([phase(), news() !== ""]);
      };
      button.focus();

      await step(() => page.deliver("click", button, { button: 0 }));
      await step(() => choose(true));
      const newsAtStart = news();
      await step(() => report(7));
      assert.ok(button.text.includes("7"));
      const nameAtWork = name();
      await step(() => report(62));
      assert.ok(button.text.includes("62"));
      assert.deepEqual([news(), name()], [newsAtStart, nameAtWork], "a percentage is not read out");
      assert.equal(all("deploy-button")[0]!.attributes.get("data-phase"), "blocked");
      await step(finish);
      assert.notEqual(news(), newsAtStart);
      assert.deepEqual(all("deploy-button").map(isDisabled), [false, false]);
      assert.equal(all("deploy-news")[0]!.text, "");
      const nameWhenDone = name();
      await step(() => mock.timers.tick(3000));

      assert.deepEqual(seen, [
        ["ready", false],
        ["waiting", false],
        ["waiting", true],
        ["working", true],
        ["working", true],
        ["done", true],
        ["ready", false],
      ]);
      assert.equal(new Set([idleName, nameAtWork, nameWhenDone]).size, 3);
      assert.equal(name(), idleName);
    });

    it("tells of a flash on that brain alone, and is unavailable on every one until it is over", async () => {
      await setBrains(["Host", 1], ["Lamp", 1]);
      let choose = (_isChosen: boolean) => {};
      const pair = mock.fn(() => new Promise<boolean>((resolve) => (choose = resolve)));
      await show({ pair });
      const looks = () =>
        all("deploy-button").map((node) => [node.attributes.get("aria-label"), node.attributes.get("data-phase")]);
      const idle = looks();
      await press(all("deploy-button")[1]!);

      assert.equal(looks()[0]![0], idle[0]![0]);
      assert.notEqual(looks()[1]![0], idle[1]![0]);
      assert.deepEqual(
        looks().map(([, phase]) => phase),
        ["blocked", "waiting"]
      );
      assert.deepEqual(all("deploy-button").map(isDisabled), [true, true]);
      await press(all("deploy-button")[0]!);
      await press(all("deploy-button")[1]!);
      assert.equal(pair.mock.callCount(), 1);

      await act(async () => choose(false));
      assert.deepEqual(looks(), idle);
      assert.deepEqual(all("deploy-button").map(isDisabled), [false, false]);
    });
  });

  describe("the menu of a brain", () => {
    it("exports that brain as each of its files", async () => {
      await setBrains(["Host", 1], ["Buzzer", 1]);
      const deploy = await show();
      const downloads = [
        mock.method(deploy, "downloadHex", () => {}),
        mock.method(deploy, "downloadProgram", () => {}),
        mock.method(deploy, "downloadSource", async () => {}),
      ];
      for (const testId of ["brain-download", "brain-download-program", "brain-download-source"]) {
        await press(all(testId)[1]!);
      }
      for (const download of downloads) {
        assert.deepEqual(
          download.mock.calls.map((call) => call.arguments),
          [[brainId(1)]]
        );
      }
    });

    /** Open the field for the name of the brain at `place`, and put `text` in it. */
    async function typeName(place: number, text: string): Promise<StandInNode> {
      await press(all("brain-rename")[place]!);
      const [field] = all("name-field", frame(place));
      assert.ok(field && keyboardIsOn(field));
      const key = Object.keys(field).find((name) => name.startsWith("__reactProps$"))!;
      const { onChange } = (field as unknown as Record<string, { onChange: (event: object) => void }>)[key]!;
      await act(async () => onChange({ target: { value: text } }));
      return field;
    }
    const nameOfFirst = () => store.getBrains()[0]!.name;

    it("renames the brain in place: Enter saves, and its button gets the keyboard", async () => {
      await setBrains(["Host", 1], ["Buzzer", 2]);
      await show();
      const field = await typeName(1, " Bell ");
      await send("submit", field.closest("form")!);

      assert.equal(all("name-field").length, 0);
      assert.deepEqual(
        store.getBrains().map(({ name }) => name),
        ["Host", "Bell"]
      );
      assert.deepEqual(labelsIn(frame(1)), ["Bell 1", "Bell 2"]);
      assert.ok(keyboardIsOn(all("brain-actions")[1]!));
    });

    it("keeps the name on Escape, on leaving the field and for an empty one", async () => {
      await setBrains(["Host", 1]);
      await show();
      await send("keydown", await typeName(0, "Other"), { key: "Escape" });
      assert.deepEqual([all("name-field").length, nameOfFirst()], [0, "Host"]);
      assert.ok(keyboardIsOn(all("brain-actions")[0]!));

      const field = await typeName(0, "Other");
      all("brain-edit")[0]?.focus();
      heading().focus();
      await send("focusout", field);
      assert.deepEqual([all("name-field").length, nameOfFirst()], [0, "Host"]);
      assert.ok(keyboardIsOn(heading()));

      await send("submit", (await typeName(0, "  ")).closest("form")!);
      assert.deepEqual([all("name-field").length, nameOfFirst()], [0, "Host"]);
    });

    it("deletes the brain with its micro:bits after a question, the last one too", async () => {
      await setBrains(["Host", 1], ["Buzzer", 2]);
      await show();
      const kept = brainId(0);
      await press(all("brain-remove")[1]!);
      assert.equal(store.getBrains().length, 2);
      await press(all("confirm-cancel-button")[0]!);
      assert.equal(all("confirm-button").length, 0);
      assert.equal(store.getBrains().length, 2);
      assert.ok(keyboardIsOn(all("brain-actions")[1]!));

      await press(all("brain-remove")[1]!);
      await press(all("confirm-button")[0]!);
      assert.deepEqual(
        store.simulator.getInstances().map((instance) => instance.brainId),
        [kept]
      );
      assert.equal(all("brain-frame").length, 1);
      assert.ok(keyboardIsOn(heading()));

      await press(all("brain-remove")[0]!);
      await press(all("confirm-button")[0]!);
      assert.equal(all("no-brains").length, 1);
      assert.ok(keyboardIsOn(heading()));
    });
  });

  describe("a brain with a problem", () => {
    const [STOPPED, WARNED] = ["stopped", "warned"];

    /** For each frame what the mark on its Edit says, or undefined where it has none. */
    const marks = () =>
      all("brain-frame").map((node) => all("brain-problem-mark", node)[0]?.attributes.get("data-trouble"));

    /** For each board whether it is drawn as stopped. */
    const stoppedBoards = () =>
      all("microbit-cell").map((cell) => {
        const board = cell.all("[role=group]")[0]!;
        const isStopped = board.attributes.has("data-stopped");
        assert.equal(Boolean(board.childNodes[0]!.style.filter), isStopped);
        return isStopped;
      });

    async function recordFault(place: number): Promise<void> {
      const fault = {
        instanceId: microbitsOf(place)[0]!.id,
        brainId: brainId(place),
        err: { tag: "fault", message: "" },
      };
      (store as unknown as { recordRuntimeFault(fault: InstanceFiberFault): void }).recordRuntimeFault(
        fault as unknown as InstanceFiberFault
      );
    }

    async function undo(place: number): Promise<void> {
      store.brainEdits.open(brainId(place))!.history.undo();
      store.brainEdits.close();
      await store.brainEdits.flush();
    }

    it("has a mark on its Edit, one for a stopped brain and one for a warning, as each comes and goes", async () => {
      await setBrains(["Stopped", 2], ["Warned", 1], ["Well", 1]);
      await addTile(1, RuleSide.Do, CLEAR_TILE);
      await show();
      const names = () => all("brain-edit").map((node) => node.attributes.get("aria-label"));
      const namesBefore = names();
      assert.deepEqual(marks(), [undefined, undefined, undefined]);

      await act(async () => {
        await addTile(0, RuleSide.When, CLEAR_TILE);
        await addTile(1, RuleSide.Do, CLEAR_TILE);
      });
      assert.deepEqual(marks(), [STOPPED, WARNED, undefined]);
      assert.deepEqual(
        names().map((name, i) => name === namesBefore[i]),
        [false, false, true],
        "the name of Edit says it too"
      );
      for (const mark of all("brain-problem-mark")) {
        assert.equal(mark.attributes.get("aria-hidden"), "true");
      }

      await act(() => undo(0));
      assert.deepEqual(marks(), [undefined, WARNED, undefined]);
    });

    it("has one for a runtime fault only where the project has the console that lists it", async () => {
      await setBrains(["Faulty", 1], ["Well", 1]);
      await show();
      await act(() => recordFault(0));
      assert.deepEqual(marks(), [undefined, undefined]);

      const content = "export const one = 1;\n";
      await act(async () =>
        store.host.applyExternalProjectFileChange({ action: "write", path: "src/one.ts", content, newEtag: "e1" })
      );
      assert.deepEqual(marks(), [WARNED, undefined]);
    });

    it("has every board drawn as stopped where it is, with its buttons, and none for a warning", async () => {
      await setBrains(["Stopped", 2], ["Warned", 1]);
      await show();
      const names = () => all("microbit-cell").map((cell) => cell.all("[role=group]")[0]!.attributes.get("aria-label"));
      const running = names();
      assert.deepEqual(stoppedBoards(), [false, false, false]);
      await act(async () => {
        await addTile(0, RuleSide.When, CLEAR_TILE);
        await addTile(1, RuleSide.Do, CLEAR_TILE);
        await addTile(1, RuleSide.Do, CLEAR_TILE);
      });
      assert.deepEqual(stoppedBoards(), [true, true, false]);
      assert.deepEqual(
        names().map((name, i) => name === running[i]),
        [false, false, true]
      );
      assert.equal(page.buttons("A").length, 3);

      await act(() => undo(0));
      assert.deepEqual(stoppedBoards(), [false, false, false]);
      assert.deepEqual(names(), running);
    });

    it("leaves the board of a brain that is stopped while it shows a picture with no light and no sound", async () => {
      await setBrains(["Lamp", 1]);
      await show();
      const [{ microbit }] = microbitsOf(0) as [ReturnType<typeof microbitsOf>[0]];
      const draw = () => act(async () => store.simulator.tick(16));
      const lit = () => all("board-led").filter((led) => led.attributes.get("data-brightness") !== "0").length;
      microbit.display.setPixelValue(2, 2, 255);
      await draw();
      assert.equal(lit(), 1);
      await act(() => addTile(0, RuleSide.When, CLEAR_TILE));
      await draw();
      assert.deepEqual([lit(), all("board-sound").length], [0, 0]);
    });

    for (const [webUsb, method] of [
      [true, "flash"],
      [false, "downloadHex"],
    ] as const) {
      it(`cannot be taken by ${method} to a micro:bit while it is stopped, and says so when that is asked`, async () => {
        // Ten brains have frames too narrow for the button, so the way stands in their menus.
        await setBrains(...Array.from({ length: 10 }, (_, i) => [`${i}`, 1] as const));
        await addTile(0, RuleSide.When, CLEAR_TILE);
        const deploy = await show({ webUsb });
        const take = mock.method(deploy, method, async () => {});
        const told = mock.method(toast, "error", () => "");
        const entries = () => all("brain-deploy");
        assert.deepEqual(entries().map(isDisabled), [true, ...new Array(9).fill(false)]);
        await press(entries()[0]!);
        assert.deepEqual([take.mock.callCount(), told.mock.callCount()], [0, 1]);
        const { message } = store.simulator.flashDiagnosticsForBrain(brainId(0))[0]!;
        const { description } = (told.mock.calls[0]!.arguments as unknown[])[1] as { description: string };
        assert.ok(
          description && !description.includes(message),
          "a problem with a mark is not told in the build's words"
        );

        await act(async () => setBrains(["Stopped", 1], ["Well", 1]));
        await act(() => addTile(0, RuleSide.When, CLEAR_TILE));
        const buttons = () => all("deploy-button");
        assert.deepEqual(buttons().map(isDisabled), [true, false]);
        assert.ok(!buttons()[0]!.attributes.has("disabled"));
        await press(buttons()[0]!);
        assert.deepEqual([take.mock.callCount(), told.mock.callCount()], [0, 2]);
        await press(buttons()[1]!);
        assert.equal(take.mock.calls[0]!.arguments[0], brainId(1));

        await act(() => undo(0));
        assert.deepEqual(buttons().map(isDisabled), [false, false]);
      });
    }
  });

  it("offers a brain where the project has none, and nothing else", async () => {
    await setBrains();
    await show();
    assert.equal(all("no-brains").length, 1);
    assert.equal(all("brain-record-failure").length, 0);
    assert.equal(all("add-brain").length, 1);

    await press(all("add-brain")[0]!);
    assert.equal(all("no-brains").length, 0);
    assert.equal(all("brain-frame").length, 1);
  });

  it("tells of a record that could not be read, and withholds adding", async () => {
    const id = store.activeProjectManifest!.id;
    await store.closeProject();
    await (await createIdbProjectStore(appName)).saveAppData(id, "brains", "{");
    await store.switchProject(id);
    await show();

    const [notice] = all("brain-record-failure");
    assert.ok(notice?.text.includes(store.host.projectRecordFailure!.code));
    assert.equal(all("no-brains").length, 0);
    assert.ok(all("add-brain").every((button) => button.attributes.has("disabled")));
    assert.equal(all("add-brain").length, 1);
  });
});
