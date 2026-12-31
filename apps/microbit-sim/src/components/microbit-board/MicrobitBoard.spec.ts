import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { afterEach, beforeEach, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import type { ReactElement } from "react";
import { act, createElement, Fragment } from "react";
import type { Root } from "react-dom/client";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import type { MicrobitBoardProps } from "./MicrobitBoard";
import { MicrobitBoard } from "./MicrobitBoard";

const kDark: readonly number[] = new Array(25).fill(0);

function board(props: Partial<MicrobitBoardProps> = {}): ReactElement {
  return createElement(MicrobitBoard, { leds: kDark, label: "probe", ...props });
}

/** The `data-board-button` of every button in `markup`, in document order. */
function buttonsIn(markup: string): string[] {
  return [...markup.matchAll(/<button[^>]*data-board-button="([^"]+)"/g)].map((match) => match[1]);
}

describe("the board drawing", () => {
  test("has its four buttons with a handler, and nothing to press or focus without one", () => {
    assert.deepEqual(buttonsIn(renderToStaticMarkup(board({ onInputChange: () => {} }))).sort(), [
      "A",
      "A+B",
      "B",
      "logo",
    ]);
    const picture = renderToStaticMarkup(board());
    assert.doesNotMatch(picture, /<button|tabindex|<text/i);
    assert.match(picture, /role="img"/);
  });

  test("draws each LED at the brightness given, row by row", () => {
    const leds = kDark.map((_, i) => i * 10);
    const markup = renderToStaticMarkup(board({ leds }));
    const drawn = [...markup.matchAll(/data-testid="board-led" data-brightness="(\d+)"/g)].map((m) => Number(m[1]));
    assert.deepEqual(drawn, leds);
  });

  test("draws sound waves only while a sound plays", () => {
    assert.doesNotMatch(renderToStaticMarkup(board()), /data-testid="board-sound"/);
    assert.match(renderToStaticMarkup(board({ soundPlaying: true })), /data-testid="board-sound"/);
  });

  test("loads artwork that is there", () => {
    const src = renderToStaticMarkup(board()).match(/<img[^>]*src="([^"]+)"/);
    assert.ok(src && existsSync(fileURLToPath(src[1])));
  });

  test("two boards on a page define ids apart, each using its own", () => {
    const lit = board({ leds: kDark.map(() => 255) });
    const markup = renderToStaticMarkup(createElement(Fragment, null, lit, lit));
    const ids = [...markup.matchAll(/ id="([^"]+)"/g)].map((match) => match[1]);
    assert.equal(ids.length, 2);
    assert.equal(new Set(ids).size, 2);
    for (const id of ids) {
      assert.equal(markup.split(`url(#${id})`).length - 1, 25);
    }
  });
});

/**
 * The part of a DOM node that React's client renderer touches while it mounts,
 * updates and unmounts a board and takes events at its root.
 */
class StandInNode {
  readonly attributes = new Map<string, string>();
  readonly childNodes: StandInNode[] = [];
  readonly style: Record<string, unknown> = { setProperty: () => {} };
  readonly namespaceURI: string;
  readonly nodeName: string;
  readonly nodeType: number;
  readonly ownerDocument: StandInNode;
  parentNode: StandInNode | null = null;
  textContent = "";
  private readonly listeners: { type: string; capture: boolean; listener: (event: object) => void }[] = [];

  constructor(name: string, namespace = "http://www.w3.org/1999/xhtml", ownerDocument?: StandInNode, nodeType = 1) {
    this.nodeName = name;
    this.namespaceURI = namespace;
    this.nodeType = nodeType;
    this.ownerDocument = ownerDocument ?? this;
  }

  get tagName(): string {
    return this.nodeName;
  }

  createElement(name: string): StandInNode {
    return new StandInNode(name.toUpperCase(), undefined, this);
  }

  createElementNS(namespace: string, name: string): StandInNode {
    return new StandInNode(name, namespace, this);
  }

  setAttribute(name: string, value: unknown): void {
    this.attributes.set(name, String(value));
  }

  removeAttribute(name: string): void {
    this.attributes.delete(name);
  }

  appendChild(child: StandInNode): void {
    this.insertBefore(child, null);
  }

  insertBefore(child: StandInNode, before: StandInNode | null): void {
    child.parentNode?.removeChild(child);
    child.parentNode = this;
    this.childNodes.splice(before ? this.childNodes.indexOf(before) : this.childNodes.length, 0, child);
  }

  removeChild(child: StandInNode): void {
    this.childNodes.splice(this.childNodes.indexOf(child), 1);
    child.parentNode = null;
  }

  addEventListener(type: string, listener: (event: object) => void, options: boolean | { capture?: boolean }): void {
    const capture = typeof options === "boolean" ? options : Boolean(options?.capture);
    this.listeners.push({ type, capture, listener });
  }

  removeEventListener(): void {}

  hasPointerCapture(): boolean {
    return false;
  }

  /** Every descendant button standing for `id`, in document order. */
  buttons(id: string): StandInNode[] {
    return this.childNodes.flatMap((child) =>
      child.attributes.get("data-board-button") === id ? [child] : child.buttons(id)
    );
  }

  /** Delivers an event of `type` on `target` to the listeners of this node. */
  deliver(type: string, target: StandInNode, fields: object): void {
    const event = { type, target, timeStamp: 0, preventDefault: () => {}, stopPropagation: () => {}, ...fields };
    for (const capture of [true, false]) {
      for (const entry of this.listeners.filter((l) => l.type === type && l.capture === capture)) {
        entry.listener(event);
      }
    }
  }
}

describe("a mounted board", () => {
  const globals = globalThis as { window?: unknown; document?: unknown; IS_REACT_ACT_ENVIRONMENT?: boolean };
  let container: StandInNode;
  let root: Root;

  beforeEach(() => {
    const document = new StandInNode("#document", undefined, undefined, 9);
    globals.document = document;
    globals.window = { document, HTMLIFrameElement: class {}, event: undefined };
    globals.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    root = createRoot(container as unknown as HTMLElement);
  });

  afterEach(() => {
    act(() => root.unmount());
    globals.window = undefined;
    globals.document = undefined;
    globals.IS_REACT_ACT_ENVIRONMENT = undefined;
  });

  const render = (element: ReactElement) => act(() => root.render(element));
  const press = (button: StandInNode) =>
    act(() => container.deliver("pointerdown", button, { pointerId: 1, button: 0 }));
  const letUp = (button: StandInNode) => act(() => container.deliver("pointerup", button, { pointerId: 1, button: 0 }));
  const isPressed = (id: string) => container.buttons(id).map((node) => node.attributes.get("aria-pressed") === "true");

  test("shows what is pressed on it, and what it is told is down", () => {
    const onInputChange = () => {};
    render(board({ onInputChange }));
    press(container.buttons("A+B")[0]);
    assert.deepEqual([isPressed("A"), isPressed("B"), isPressed("logo")], [[true], [true], [false]]);
    letUp(container.buttons("A+B")[0]);
    assert.deepEqual([isPressed("A"), isPressed("B")], [[false], [false]]);
    render(board({ onInputChange, down: { logo: true } }));
    assert.deepEqual(isPressed("logo"), [true]);
  });

  test("two boards on a page keep their presses apart", () => {
    const reports: string[] = [];
    const listening = (name: string) =>
      board({ onInputChange: (input, down) => reports.push(`${name} ${input} ${down ? "down" : "up"}`) });
    render(createElement(Fragment, null, listening("first"), listening("second")));
    press(container.buttons("A")[1]);
    assert.deepEqual(reports, ["second A down"]);
    assert.deepEqual(isPressed("A"), [false, true]);
  });

  test("releases a press still held as it unmounts, through the latest handler", () => {
    const reports: string[] = [];
    const listening = (name: string) =>
      board({ onInputChange: (input, down) => reports.push(`${name} ${input} ${down ? "down" : "up"}`) });
    render(listening("early"));
    press(container.buttons("A+B")[0]);
    render(listening("late"));
    render(createElement(Fragment));
    assert.deepEqual(reports, ["early A down", "early B down", "late A up", "late B up"]);
  });

  test("releases a press still held as its handler is taken away, and draws nothing down after", () => {
    const reports: string[] = [];
    const onInputChange: MicrobitBoardProps["onInputChange"] = (input, down) =>
      reports.push(`${input} ${down ? "down" : "up"}`);
    render(board({ onInputChange }));
    press(container.buttons("A")[0]);
    render(board());
    assert.deepEqual(reports, ["A down", "A up"]);
    assert.deepEqual(container.buttons("A"), []);
    render(board({ onInputChange }));
    assert.deepEqual(isPressed("A"), [false]);
  });
});
