/**
 * The console beside a brain, over the app's real store and the bar that the
 * shared editor stands it under: which projects have it, what it lists and
 * counts, how it opens, and how it gives way to the tile picker. The project
 * has the libraries that come with the app. The page is stood in for.
 */

import "fake-indexeddb/auto";
import "../test-only-one-react";
import "@/services/test-only-vite-modules";
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import type { WorkspaceCompileDiagnostic } from "@wendoo/bridge-app";
import { logger } from "@wendoo/core/app";
import { act, createElement } from "react";
import type { Root } from "react-dom/client";
import type { MicrobitSimEnvironmentStore } from "@/services/microbit-sim-environment-store";
import type { InstanceFiberFault } from "@/services/simulator";
import { openBrowser } from "@/services/test-only-browser";
import { embedTargetLibrary } from "@/services/test-only-target-library";
import { closeStandInPage, openStandInPage, type StandInNode } from "../test-only-dom";

await embedTargetLibrary();
const { createRoot } = await import("react-dom/client");
const { MicrobitSimEnvironmentStore: StoreClass } = await import("@/services/microbit-sim-environment-store");
const { MicrobitSimEnvironmentProvider } = await import("@/contexts/microbit-sim-environment");
const { PanelUnderRulesRegion } = await import("@wendoo/ui/brain-editor/PanelUnderRules");
const { useBrainConsole } = await import("./BrainConsole");

const PATH = "src/reader.ts";
const GOOD = "export const one: number = 1;\n";
const BAD = 'export const one: number = "x";\nexport const two: number = "y";\n';

describe("the console of a project", () => {
  let store: MicrobitSimEnvironmentStore;
  let page: StandInNode;
  let root: Root;
  let brainId: string;
  let etags = 0;
  let onClosePicker: ReturnType<typeof mock.fn<() => void>>;
  /** What the badge of a tile whose code does not compile runs. */
  let showErrors: (() => void) | undefined;

  beforeEach(async () => {
    mock.method(logger, "warn", () => {});
    openBrowser();
    page = openStandInPage();
    root = createRoot(page as unknown as HTMLElement);
    store = await StoreClass.create();
    await store.initialize();
    await store.createProject();
    brainId = store.getBrains()[0]!.id;
    onClosePicker = mock.fn();
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    store.dispose();
    closeStandInPage();
    mock.restoreAll();
  });

  /** The console where the editor has it, or nothing where the project has none. */
  function Harness({ pickerIsOpen }: { pickerIsOpen: boolean }) {
    const console = useBrainConsole(brainId);
    showErrors = console?.brokenTileAction.run;
    return (
      console &&
      createElement(PanelUnderRulesRegion, { panel: console.panel, isGivingWay: pickerIsOpen, onClosePicker })
    );
  }

  async function show({ pickerIsOpen = false } = {}): Promise<void> {
    const harness = createElement(Harness, { pickerIsOpen });
    await act(async () => root.render(createElement(MicrobitSimEnvironmentProvider, { value: store }, harness)));
  }

  const change = (change: { action: "write"; path: string; content: string } | { action: "delete"; path: string }) =>
    act(async () =>
      store.host.applyExternalProjectFileChange(
        change.action === "write" ? { ...change, newEtag: `e${++etags}` } : change
      )
    );
  const write = (path: string, content: string) => change({ action: "write", path, content });

  const recordFault = (id: string, message: string) =>
    act(async () => {
      const fault = { instanceId: "any", brainId: id, err: { tag: "fault", message } };
      (store as unknown as { recordRuntimeFault(fault: InstanceFiberFault): void }).recordRuntimeFault(
        fault as unknown as InstanceFiberFault
      );
    });

  const bar = () => page.all("button")[0];
  const list = () => page.all("[data-testid=console-output]")[0];
  const rows = () => page.all("[data-testid=console-output-row]");
  const count = () => page.all("[data-testid=console-error-count]")[0]?.attributes.get("data-count");
  const isOpen = () => bar()!.attributes.get("aria-expanded") === "true";
  const press = (node: StandInNode) => act(async () => page.deliver("click", node, { button: 0, detail: 1 }));

  it("stands once the project has TypeScript of its own, and as long", async () => {
    await show();
    assert.equal(bar(), undefined, "the libraries that come with the app do not count");
    await write("src/types.d.ts", "declare const x: number;\n");
    assert.equal(bar(), undefined, "nor do declarations");
    await write(PATH, GOOD);
    assert.ok(bar());
    await change({ action: "delete", path: PATH });
    assert.equal(bar(), undefined);
  });

  it("belongs to the open project alone", async () => {
    await show();
    await write(PATH, GOOD);
    const first = store.activeProjectManifest!.id;
    await act(() => store.createProject());
    assert.equal(bar(), undefined);
    await act(() => store.switchProject(first));
    assert.ok(bar());
  });

  it("is shut until the person opens it, errors or not, and counts them on its bar all the while", async () => {
    await write(PATH, GOOD);
    await show();
    assert.deepEqual([isOpen(), count()], [false, undefined]);
    await write(PATH, BAD);
    assert.deepEqual([isOpen(), count()], [false, "2"]);
    await press(bar()!);
    assert.deepEqual([isOpen(), count(), rows().length], [true, "2", 2]);
    await press(bar()!);
    assert.deepEqual([isOpen(), list()], [false, undefined]);
    await write(PATH, GOOD);
    assert.deepEqual([isOpen(), count()], [false, undefined]);
  });

  it("lists what the compile found word for word, then the faults of its own brain, and counts both", async () => {
    const other = await store.addBrain("Other");
    await write(PATH, BAD);
    await recordFault(other, "of another brain");
    await recordFault(brainId, "too deep");
    await show();
    await press(bar()!);

    const [first] = store.getCompileDiagnosticsSnapshot();
    const texts = rows().map(({ text }) => text);
    assert.equal(texts.length, 3);
    assert.ok(texts[0]!.includes(first!.message));
    assert.ok(texts[0]!.includes(`${PATH}:${first!.range.startLine}:${first!.range.startColumn}`));
    assert.ok(texts[2]!.includes("too deep"));
    assert.equal(count(), "3");
  });

  it("lists a fault under the name its brain has now", async () => {
    await write(PATH, GOOD);
    await recordFault(brainId, "too deep");
    await show();
    await press(bar()!);
    for (const name of ["Before", "After"]) {
      await act(() => store.renameBrain(brainId, name));
      assert.deepEqual(
        rows().map(({ text }) => text.includes(name)),
        [true]
      );
    }
  });

  it("lists a warning as one, and does not count it", async () => {
    const at = { startLine: 1, startColumn: 1, endLine: 1, endColumn: 2 };
    const found: readonly WorkspaceCompileDiagnostic[] = [
      { path: PATH, severity: "warning", code: "MC1", message: "careful", range: at },
      { path: PATH, severity: "error", code: "MC2", message: "wrong", range: at },
    ];
    mock.method(store.host, "getCompileDiagnosticsSnapshot", () => found);
    await write(PATH, GOOD);
    await show();
    await press(bar()!);
    assert.deepEqual(
      rows().map((row) => row.attributes.get("data-severity")),
      ["warning", "error"]
    );
    assert.equal(count(), "1");
  });

  it("opens with the keyboard on its list for a tile whose code does not compile, open already or not", async () => {
    await write(PATH, BAD);
    await show();
    for (const isOpenAlready of [false, true]) {
      bar()!.focus();
      assert.equal(isOpen(), isOpenAlready);
      await act(async () => showErrors!());
      assert.ok(isOpen());
      assert.equal(page.ownerDocument.activeElement, list());
    }
  });

  describe("while the tile picker is open", () => {
    const isInSight = () => list() !== undefined && !list()!.closest("[hidden]");

    it("is shut, and then open again with the same list", async () => {
      await write(PATH, BAD);
      await show();
      await press(bar()!);
      const standing = list();
      assert.ok(isInSight());

      await show({ pickerIsOpen: true });
      assert.deepEqual([isOpen(), isInSight()], [false, false]);
      assert.ok(bar());
      await show();
      assert.deepEqual([isOpen(), isInSight()], [true, true]);
      assert.equal(list(), standing);
    });

    it("has a bar whose press closes the picker and opens it", async () => {
      await write(PATH, BAD);
      for (const wasOpen of [false, true]) {
        await show();
        if (isOpen() !== wasOpen) {
          await press(bar()!);
        }
        onClosePicker.mock.resetCalls();
        await show({ pickerIsOpen: true });
        await press(bar()!);
        assert.equal(onClosePicker.mock.callCount(), 1);
        await show();
        assert.ok(isOpen());
        await press(bar()!);
      }
    });
  });
});
