/**
 * The column of the view of one over the app's real store and the shared
 * assistant's panel, in a page that is stood in for: the sizes of the panel, and
 * what stands above it at each. The provider's answers are written out.
 */

import "fake-indexeddb/auto";
import "../test-only-one-react";
import "../test-only-popups";
import "@/services/test-only-vite-modules";
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { type ScriptedCall, ScriptedTransport } from "@wendoo/assistant-harness/testing";
import { logger } from "@wendoo/core/app";
import type { EditedBrain } from "@wendoo/ui";
import { act, createElement } from "react";
import type { Root } from "react-dom/client";
import type { MicrobitSimEnvironmentStore } from "@/services/microbit-sim-environment-store";
import type { SimulatorInstance } from "@/services/simulator";
import { openBrowser } from "@/services/test-only-browser";
import { closeStandInPage, openStandInPage, type StandInNode } from "../test-only-dom";

const { createRoot } = await import("react-dom/client");
const { MicrobitSimEnvironmentStore: StoreClass } = await import("@/services/microbit-sim-environment-store");
const { MicrobitSimEnvironmentProvider } = await import("@/contexts/microbit-sim-environment");
const { BrainDeploy } = await import("@/services/brain-deploy");
const { MicrobitColumn } = await import("./MicrobitColumn");

const PROVIDER = "local";
const SERVER = { kind: "server", address: "http://box.test", model: "small" } as const;

describe("the assistant in the column of one micro:bit", () => {
  let store: MicrobitSimEnvironmentStore;
  let page: StandInNode;
  let root: Root;
  /** What the provider answers, one call after another. */
  let script: ScriptedCall[];

  beforeEach(async () => {
    mock.method(logger, "warn", () => {});
    openBrowser();
    globalThis.ResizeObserver = class {
      observe() {}
      disconnect() {}
      unobserve() {}
    } as unknown as typeof ResizeObserver;
    page = openStandInPage();
    Object.assign(page.ownerDocument, { body: page });
    store = await StoreClass.create();
    await store.initialize();
    await store.createProject();
    script = [];
    mock.method(store.assistant.providers, "load", async () => ({
      id: PROVIDER,
      displayName: "Written",
      guide: { body: { en: "" }, links: [] },
      access: { kind: "server", suggestedAddresses: [], models: async () => [] },
      check: async () => {},
      createTransport: () => new ScriptedTransport(script),
    }));
  });

  afterEach(async () => {
    store.assistant.stopAll();
    await act(async () => root.unmount());
    store.dispose();
    closeStandInPage();
    mock.restoreAll();
  });

  async function useProvider(): Promise<void> {
    const { signal } = new AbortController();
    await store.assistant.providers.connect(PROVIDER, SERVER, { remembered: true, signal, use: true });
  }

  /** The brain `brainId` as the editor hands it to the column. */
  function editedBrain(brainId: string): EditedBrain {
    const { brainDef, history } = store.brainEdits.open(brainId)!;
    return { brainDef, history, reveal: () => {}, takeKeyboard: () => false };
  }

  /** Draw the column of `instance`, over the brain `edited`. */
  async function draw(instance: SimulatorInstance, edited: EditedBrain): Promise<void> {
    const deploy = new BrainDeploy(
      store,
      { isPaired: () => false, pair: async () => false, flashHex: async () => {} },
      true
    );
    const column = createElement(MicrobitColumn, {
      instance,
      editedBrain: edited,
      deploy,
      takesKeyboard: false,
      onShowAll: () => {},
    });
    await act(async () => root.render(createElement(MicrobitSimEnvironmentProvider, { value: store }, column)));
  }

  /** Show the column of the micro:bit the store shows, as the view of one does as it comes. */
  async function show(): Promise<SimulatorInstance> {
    const instance = store.getShownMicrobit()!;
    root = createRoot(page as unknown as HTMLElement);
    await draw(instance, editedBrain(instance.brainId));
    return instance;
  }

  /** Leave the view of one, and come back to it. */
  async function comeBack(meanwhile: () => Promise<unknown>): Promise<SimulatorInstance> {
    await act(async () => root.unmount());
    store.brainEdits.close();
    await meanwhile();
    return show();
  }

  const one = (selector: string, within = page): StandInNode | undefined => {
    const found = within.all(selector);
    assert.ok(found.length <= 1, `${selector} stands ${found.length} times`);
    return found[0];
  };
  const box = () => one("[data-assistant-intent]")!;
  const arrow = () => one("[data-testid=assistant-size-arrow]");
  const smallBoard = () => one("[data-testid=show-whole-board]");
  const news = () => one("[data-testid=assistant-news]")?.attributes.get("data-news");
  const keyboardIsOn = (node: StandInNode | undefined) => page.ownerDocument.activeElement === node;

  /** The size the column stands at, read from the board and the conversation. */
  function size(): string {
    const isFolded = one("[data-assistant-turns]")!.attributes.has("hidden");
    if (smallBoard()) {
      return isFolded ? "small board over a folded panel" : "full";
    }
    return isFolded ? "folded" : "open";
  }

  async function send(type: string, node: StandInNode, fields: object = {}): Promise<void> {
    await act(async () => page.deliver(type, node, { button: 0, ...fields }));
  }
  const press = (node: StandInNode) => send("click", node, { detail: 1 });

  /** Put `text` in the box, and send it by Enter, which the box hears of at the window. */
  async function ask(text: string): Promise<void> {
    const { brainId } = store.getShownMicrobit()!;
    await act(async () => store.assistant.conversation(brainId).setDraft(text));
    const enter = Object.assign(new Event("keydown"), { key: "Enter", shiftKey: false, isComposing: false });
    Object.defineProperty(enter, "target", { value: box() });
    await act(async () => {
      window.dispatchEvent(enter);
    });
  }

  /** Wait until no turn about the brain shown runs. */
  async function rests(): Promise<void> {
    const { brainId } = store.getShownMicrobit()!;
    while (store.assistant.isTurnRunning(brainId)) {
      await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
    }
  }

  it("starts folded, and one arrow steps through open and full back to folded, sending nothing", async () => {
    await useProvider();
    const { brainId } = await show();
    const [field, turns] = [box(), one("[data-assistant-turns]")!];
    await act(async () => store.assistant.conversation(brainId).setDraft("half a request"));

    const sizes = [size()];
    for (let i = 0; i < 3; i++) {
      arrow()!.focus();
      await press(arrow()!);
      sizes.push(size());
      assert.ok(keyboardIsOn(arrow()), `the arrow keeps the keyboard at ${size()}`);
      assert.equal(box(), field);
      assert.equal(one("[data-assistant-turns]"), turns);
    }

    assert.deepEqual(sizes, ["folded", "open", "full", "folded"]);
    const { draft, turns: sent } = store.assistant.conversation(brainId).getState();
    assert.deepEqual([draft, sent.length], ["half a request", 0]);
  });

  it("has the arrow in the box while folded, and otherwise in the header", async () => {
    await useProvider();
    await show();
    const isInHeader = () => arrow()!.closest("header") !== null;

    const places = [isInHeader()];
    for (let i = 0; i < 2; i++) {
      await press(arrow()!);
      places.push(isInHeader());
    }
    assert.deepEqual(places, [false, true, true]);
  });

  it("opens as a request is sent, stays full where it is full, and is left alone by a new conversation", async () => {
    await useProvider();
    script = [{ text: ["One."] }, { text: ["Two."] }];
    await show();
    box().focus();
    await ask("first");
    assert.equal(size(), "open");
    assert.ok(keyboardIsOn(box()));
    await rests();

    await press(arrow()!);
    await ask("second");
    await rests();
    assert.equal(size(), "full");
    await press(one("[data-assistant-start-over]")!);
    assert.equal(size(), "full");
  });

  it("tells by a dot, while folded alone, that a turn runs and that it has ended unseen", async () => {
    await useProvider();
    script = [{ hangs: true }];
    const { brainId } = await show();
    await ask("wait");
    assert.equal(news(), undefined);
    await press(arrow()!);
    assert.equal(news(), undefined);
    await press(arrow()!);
    assert.equal(news(), "working");
    await act(async () => store.assistant.stopTurn(brainId));
    await rests();
    assert.equal(news(), undefined, "the person stopped it");

    script.push({ text: ["Done."] });
    await act(async () => {
      store.assistant.conversation(brainId).setDraft("again");
      store.assistant.conversation(brainId).send();
    });
    await rests();
    assert.equal(news(), "answered");
    await press(arrow()!);
    assert.equal(news(), undefined);
    await press(arrow()!);
    await press(arrow()!);
    assert.deepEqual([size(), news()], ["folded", undefined], "it was seen");
  });

  it("keeps its size through another micro:bit, the view of all, another brain and another project", async () => {
    await useProvider();
    const first = await show();
    await press(arrow()!);
    await press(arrow()!);
    const field = box();

    await act(() => store.addMicrobit(first.brainId));
    const second = store.simulator.getInstances().find(({ id }) => id !== first.id)!;
    await draw(second, editedBrain(first.brainId));
    assert.equal(size(), "full");
    assert.equal(box(), field, "the panel is not mounted anew");

    const meanwhile = {
      "the view of all": async () => {
        store.showAllMicrobits();
        store.showMicrobit(first.id);
      },
      "another brain": async () => store.showBrain(await store.addBrain("Other")),
      "another project": () => store.createProject(),
    };
    for (const [name, change] of Object.entries(meanwhile)) {
      await comeBack(change);
      assert.equal(size(), "full", name);
    }
  });

  it("has the whole board and the way to a provider while none is in use, at any size, and its size once one is", async () => {
    store.assistantSize = "full";
    await show();
    assert.ok(one("[data-assistant-choose-provider]"));
    assert.equal(arrow(), undefined);
    assert.equal(smallBoard(), undefined);

    await act(useProvider);
    assert.equal(one("[data-assistant-choose-provider]"), undefined);
    assert.equal(size(), "full");
  });

  describe("the small board of the full size", () => {
    /** The full size, and each change of a button of the micro:bit shown. */
    async function showFull() {
      await useProvider();
      store.assistantSize = "full";
      const instance = await show();
      const changes: string[] = [];
      mock.method(instance.microbit, "setButtonPressed", (button: string, isDown: boolean) => {
        changes.push(`${button} ${isDown ? "down" : "up"}`);
      });
      return changes;
    }
    const pointer = { pointerId: 1, pointerType: "mouse" };

    it("has A and B beside it, held by a pointer and by a key", async () => {
      const changes = await showFull();
      const [a, b] = [page.buttons("A"), page.buttons("B")];
      assert.deepEqual([a.length, b.length, page.buttons("logo").length], [1, 1, 0]);

      await send("pointerdown", a[0]!, pointer);
      assert.equal(a[0]!.attributes.get("aria-pressed"), "true");
      await send("pointerup", a[0]!, pointer);
      await send("keydown", b[0]!, { key: " " });
      await send("keyup", b[0]!, { key: " " });
      assert.deepEqual(changes, ["A down", "A up", "B down", "B up"]);
    });

    it("is drawn as stopped, and named so, while the brain is", async () => {
      await showFull();
      const board = () => smallBoard()!.all("[role=img]")[0]!;
      const nameRunning = smallBoard()!.attributes.get("aria-label");
      assert.ok(!board().attributes.has("data-stopped"));
      mock.method(store, "isBrainStopped", () => true);
      await act(async () => store.simulator.tick(16));
      assert.ok(board().attributes.has("data-stopped"));
      assert.notEqual(smallBoard()!.attributes.get("aria-label"), nameRunning);
    });

    it("lets go of what is held as the size changes, to it and from it", async () => {
      const changes = await showFull();
      await send("pointerdown", page.buttons("A")[0]!, pointer);
      await press(arrow()!);
      assert.deepEqual([size(), ...changes], ["folded", "A down", "A up"]);

      await press(arrow()!);
      await send("pointerdown", page.buttons("B")[0]!, pointer);
      await press(arrow()!);
      assert.deepEqual([size(), ...changes.slice(2)], ["full", "B down", "B up"]);
    });

    it("brings the whole board back as it is pressed, with the panel open and the keyboard on the heading", async () => {
      await showFull();
      await press(smallBoard()!);
      assert.equal(size(), "open");
      assert.ok(keyboardIsOn(page.all("h2")[0]!.all("button")[0]));
    });
  });
});
