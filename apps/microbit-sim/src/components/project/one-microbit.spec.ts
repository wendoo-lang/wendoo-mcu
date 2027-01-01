/**
 * The view of one micro:bit in the project view, over the app's real store and the
 * shared assistant's panel, in a page and a window that are stood in for. The brain
 * editor is one element that says what it is given. The provider's answers are
 * written out.
 */

import "fake-indexeddb/auto";
import "../test-only-one-react";
import "../test-only-popups";
import "../test-only-brain-editor";
import "@/services/test-only-vite-modules";
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { type ScriptedCall, ScriptedTransport } from "@wendoo/assistant-harness/testing";
import { logger } from "@wendoo/core/app";
import type { EditedBrain } from "@wendoo/ui";
import { act, createElement } from "react";
import type { Root } from "react-dom/client";
import type { ProjectActions } from "@/hooks/use-project-actions";
import type { MicrobitSimEnvironmentStore } from "@/services/microbit-sim-environment-store";
import type { SimulatorInstance } from "@/services/simulator";
import { openBrowser } from "@/services/test-only-browser";
import { closeStandInPage, openStandInPage, type StandInNode } from "../test-only-dom";
import { openStandInWindow, type StandInWindow } from "../test-only-window";

const { createRoot } = await import("react-dom/client");
const { MicrobitSimEnvironmentStore: StoreClass } = await import("@/services/microbit-sim-environment-store");
const { MicrobitSimEnvironmentProvider } = await import("@/contexts/microbit-sim-environment");
const { DocsSidebarProvider } = await import("@wendoo/docs");
const { asked } = await import("../test-only-brain-editor-dialog");
const { ProjectView } = await import("@/ProjectView");

const PROVIDER = "local";
const SERVER = { kind: "server", address: "http://box.test", model: "small" } as const;

describe("the view of one micro:bit", () => {
  let store: MicrobitSimEnvironmentStore;
  let page: StandInNode;
  let root: Root;
  let browser: StandInWindow;
  /** What the provider answers, one call after another. */
  let script: ScriptedCall[];

  beforeEach(async () => {
    mock.method(logger, "warn", () => {});
    openBrowser();
    browser = openStandInWindow(1440, 900);
    asked.places = [];
    asked.keyboard = 0;
    globalThis.ResizeObserver = class {
      constructor(private readonly callback: () => void) {}
      observe(element: Element) {
        Object.assign(element, { clientWidth: window.innerWidth, clientHeight: window.innerHeight });
        queueMicrotask(this.callback);
      }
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

  /** Draw the open project. */
  async function draw(): Promise<void> {
    root = createRoot(page as unknown as HTMLElement);
    const view = createElement(ProjectView, { projectActions: { isChanging: false } as ProjectActions });
    const inDocs = createElement(DocsSidebarProvider, { showDocsPageLinks: false, children: view } as never);
    await act(async () => root.render(createElement(MicrobitSimEnvironmentProvider, { value: store }, inDocs)));
  }

  /** Show the micro:bit the store has, in the view of one. */
  async function show(): Promise<SimulatorInstance> {
    const instance = store.getShownMicrobit() ?? store.simulator.getInstances()[0]!;
    store.showMicrobit(instance.id);
    await draw();
    return instance;
  }

  /** Leave the view of one, and come back to it. */
  async function comeBack(meanwhile: () => Promise<unknown>): Promise<SimulatorInstance> {
    await act(async () => root.unmount());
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
  /** Whether `node` is in sight and in reach: neither it nor anything around it is hidden, inert or away. */
  const isInReach = (node: StandInNode): boolean => {
    const classes = (node.attributes.get("class") ?? "").split(" ");
    const isAway =
      ["hidden", "invisible"].some((name) => classes.includes(name)) ||
      node.attributes.has("hidden") ||
      node.attributes.has("inert") ||
      node.style.display === "none";
    return !isAway && (node.parentNode === null || isInReach(node.parentNode));
  };
  const keyboardIsOn = (node: StandInNode | undefined) => page.ownerDocument.activeElement === node;

  /** The size the column stands at, read from the board and the conversation. */
  function size(): string {
    const isFolded = one("[data-assistant-turns]")!.attributes.has("hidden");
    if (one("[data-testid=show-whole-board]")) {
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
    await act(async () => store.showMicrobit(second.id));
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
      const [a, b, logo] = ["A", "B", "logo"].map((id) => page.buttons(id).filter(isInReach));
      assert.deepEqual([a!.length, b!.length, logo!.length], [1, 1, 0]);

      await send("pointerdown", a![0]!, pointer);
      assert.equal(a![0]!.attributes.get("aria-pressed"), "true");
      await send("pointerup", a![0]!, pointer);
      await send("keydown", b![0]!, { key: " " });
      await send("keyup", b![0]!, { key: " " });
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
      assert.ok(keyboardIsOn(one("[data-testid=shown-microbit]")));
    });
  });

  describe("in the small layouts", () => {
    const wholeBoard = () => one("[data-testid=whole-board]")!;
    const editor = () => one("[data-testid=brain-editor]")!;
    const heading = () => one("[data-testid=shown-microbit]")!;
    const tabs = () => page.all("[data-testid=phone-tab]");
    const tab = (name: string) => one(`[data-tab=${name}]`)!;
    const kSizes = { wide: [1440, 900], upright: [768, 1024], phone: [390, 844], sideways: [844, 390] } as const;
    const turnTo = (layout: keyof typeof kSizes) => {
      const [width, height] = kSizes[layout];
      return act(async () => browser.resize(width, height));
    };
    const pointer = { pointerId: 1, pointerType: "touch" };

    /** What is in sight and in reach of the view. */
    function shown(): string[] {
      const parts = {
        heading: heading(),
        board: wholeBoard(),
        "small board": smallBoard(),
        assistant: box(),
        editor: editor(),
        tabs: tabs()[0],
      };
      return Object.entries(parts).flatMap(([name, node]) => (node && isInReach(node) ? [name] : []));
    }

    it("shows one of the three on a phone, starting at the micro:bit, and the rest is out of reach", async () => {
      await useProvider();
      browser.resize(...kSizes.phone);
      await show();
      for (const layout of ["phone", "sideways"] as const) {
        await turnTo(layout);
        await press(tab("microbit"));
        assert.deepEqual(shown(), ["heading", "board", "tabs"], layout);
        await press(tab("brain"));
        assert.deepEqual(shown(), ["small board", "editor", "tabs"], layout);
        await press(tab("assistant"));
        assert.deepEqual(shown(), ["small board", "assistant", "tabs"], layout);
        assert.deepEqual(
          [isInReach(one("[data-assistant-turns]")!), arrow()],
          [true, undefined],
          "open, without sizes"
        );
      }
      assert.equal(store.phoneTab, "assistant");
    });

    it("shows all three on an upright tablet, and the assistant folded or open", async () => {
      await useProvider();
      store.assistantSize = "full";
      await show();
      await turnTo("upright");
      assert.deepEqual(shown(), ["heading", "board", "assistant", "editor"]);
      const sizes = [size()];
      for (let i = 0; i < 2; i++) {
        await press(arrow()!);
        sizes.push(size());
      }
      assert.deepEqual(sizes, ["open", "folded", "open"]);
    });

    it("has a button for the libraries in the header where there is room, and else an entry in the menu", async () => {
      await show();
      const button = () => one("[data-testid=libraries-button]");
      const entry = () => one("[data-testid=libraries-item]");

      for (const layout of ["wide", "upright", "phone", "sideways"] as const) {
        await turnTo(layout);
        const hasButton = layout === "wide" || layout === "upright";
        assert.deepEqual([button() !== undefined, entry() !== undefined], [hasButton, !hasButton], layout);
        if (hasButton) {
          assert.ok(isInReach(button()!));
        }
      }
    });

    it("keeps the editor, the panel and the board mounted through every layout and tab, with a half-typed request", async () => {
      await useProvider();
      const { brainId } = await show();
      const conversation = store.assistant.conversation(brainId);
      await act(async () => conversation.setDraft("half a request"));
      const parts = () => [editor(), box(), one("[data-assistant-turns]"), page.buttons("logo")[0]];
      const first = parts();
      for (const layout of ["phone", "sideways", "upright", "wide", "sideways", "phone"] as const) {
        await turnTo(layout);
        assert.deepEqual(
          parts().map((part, i) => part === first[i]),
          [true, true, true, true],
          layout
        );
        for (const { attributes } of tabs()) {
          await press(tab(attributes.get("data-tab")!));
          assert.deepEqual(
            parts().map((part, i) => part === first[i]),
            [true, true, true, true],
            layout
          );
        }
      }
      assert.equal(conversation.getState().draft, "half a request");
    });

    it("lets a turn go on as the window turns and the tab changes, and tells of it by a dot on Assistant", async () => {
      await useProvider();
      script = [{ hangs: true }];
      browser.resize(...kSizes.phone);
      const { brainId } = await show();
      await press(tab("assistant"));
      box().focus();
      await ask("wait");
      assert.deepEqual([store.phoneTab, news()], ["assistant", undefined]);
      await press(tab("brain"));
      for (const layout of ["sideways", "phone"] as const) {
        await turnTo(layout);
        assert.ok(store.assistant.isTurnRunning(brainId));
        assert.equal(news(), "working");
        assert.ok(one("[data-testid=assistant-news]")!.closest("[data-tab=assistant]"));
      }
      await act(async () => store.assistant.stopTurn(brainId));
      await rests();
      script.push({ text: ["Done."] });
      await act(async () => {
        store.assistant.conversation(brainId).setDraft("again");
        store.assistant.conversation(brainId).send();
      });
      await rests();
      assert.equal(news(), "answered");
      await press(tab("assistant"));
      await press(tab("brain"));
      assert.equal(news(), undefined, "it was seen");
    });

    it("gives the editor the room of the small board and the tabs while the tile picker is open", async () => {
      await useProvider();
      browser.resize(...kSizes.phone);
      await show();
      await press(tab("brain"));
      for (const layout of ["phone", "sideways"] as const) {
        await turnTo(layout);
        const header = one("[data-testid=home-button]")!;
        await press(one("[data-testid=editor-tile]")!);
        assert.deepEqual(shown(), ["editor"], layout);
        assert.equal(isInReach(header), layout === "phone", "the rail goes as a whole");
        await turnTo("wide");
        assert.deepEqual(shown(), ["heading", "board", "assistant", "editor"]);
        await turnTo("upright");
        assert.deepEqual(shown(), ["small board", "editor"]);
        await press(smallBoard()!);
        assert.deepEqual(shown(), ["heading", "board", "assistant", "editor"], "the board closes the picker");
        await turnTo(layout);
        assert.deepEqual(shown(), ["small board", "editor", "tabs"], layout);
      }
    });

    it("gives way to an on-screen keyboard in the same manner, and comes back", async () => {
      await useProvider();
      browser.resize(...kSizes.phone);
      await show();
      for (const layout of ["phone", "sideways"] as const) {
        await turnTo(layout);
        for (const [name, part] of [
          ["assistant", "assistant"],
          ["brain", "editor"],
        ] as const) {
          await press(tab(name));
          await act(async () => browser.coverByKeyboard(200));
          assert.deepEqual(shown(), [part], layout);
          await act(async () => browser.coverByKeyboard(0));
          assert.deepEqual(shown(), ["small board", part, "tabs"], layout);
        }
      }
    });

    it("goes to Brain and the rule for a row of the assistant's changes, and gives the rules the keyboard", async () => {
      await useProvider();
      browser.resize(...kSizes.phone);
      const given = mock.method(store.assistantWorkspaces, "setEditedBrain").mock;
      await show();
      await press(tab("assistant"));
      const [edited] = given.calls.flatMap(({ arguments: [brain] }) => brain ?? []).reverse() as [EditedBrain];
      const pageId = edited.brainDef.pages().get(0).pageId();
      await act(async () => edited.reveal({ pageId }));
      assert.equal(store.phoneTab, "assistant", "an edit that lands leaves the tab");
      assert.equal(edited.takeKeyboard(), false, "covered rules take no keyboard");
      await act(async () => edited.reveal({ pageId }, true));
      assert.deepEqual(shown(), ["small board", "editor", "tabs"]);
      assert.deepEqual([asked.places.length, asked.keyboard], [2, 1]);
    });

    it("turns to another brain under the tab that the store has for it", async () => {
      browser.resize(...kSizes.phone);
      await show();
      const other = await store.addBrain("Other");
      store.phoneTab = "brain";
      await act(async () => store.showBrain(other));
      assert.deepEqual(shown(), ["small board", "editor", "tabs"]);
    });

    it("goes to the micro:bit, and its heading takes the keyboard, as the small board is pressed", async () => {
      browser.resize(...kSizes.phone);
      await show();
      await press(tab("assistant"));
      await press(smallBoard()!);
      assert.deepEqual(shown(), ["heading", "board", "tabs"]);
      assert.ok(keyboardIsOn(heading()));
    });

    it("lets go of a held button as it goes out of sight, on the whole board and on the small one", async () => {
      browser.resize(...kSizes.phone);
      const instance = await show();
      const changes: string[] = [];
      mock.method(instance.microbit, "setButtonPressed", (button: string, isDown: boolean) => {
        changes.push(`${button} ${isDown ? "down" : "up"}`);
      });
      const inReach = (id: string) => page.buttons(id).find(isInReach)!;
      await send("pointerdown", inReach("A"), pointer);
      await press(tab("brain"));
      assert.deepEqual(changes, ["A down", "A up"]);
      await send("pointerdown", inReach("B"), pointer);
      await press(one("[data-testid=editor-tile]")!);
      assert.deepEqual(changes.slice(2), ["B down", "B up"]);
    });

    it("opens at Brain after Edit in the view of all, and at the micro:bit after its label", async () => {
      browser.resize(...kSizes.phone);
      const { brainId } = await show();
      await act(() => store.addMicrobit(brainId));
      await press(one("[data-testid=show-all-microbits]")!);
      await press(one("[data-testid=brain-edit]")!);
      assert.deepEqual(shown(), ["small board", "editor", "tabs"]);
      await press(tab("microbit"));
      await press(one("[data-testid=show-all-microbits]")!);
      assert.equal(tabs().length, 0, "the view of all has no tabs");
      store.phoneTab = "assistant";
      await press(page.all("[data-testid=open-microbit]")[1]!);
      assert.deepEqual(shown(), ["heading", "board", "tabs"]);
      assert.equal(store.getShownMicrobit(), store.simulator.getInstances()[1]);
    });
  });
});
