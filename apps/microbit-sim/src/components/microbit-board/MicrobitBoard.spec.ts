import "../test-only-one-react";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { afterEach, beforeEach, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { AccelerometerGesture } from "@wendoo/wodal/targets/microbit-v2";
import type { ReactElement } from "react";
import { act, createElement, Fragment } from "react";
import type { Root } from "react-dom/client";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import type { MicrobitBoardProps } from "./MicrobitBoard";
import type { BoardMotion } from "./use-board-hand";

const { MicrobitBoard } = await import("./MicrobitBoard");

const kDark: readonly number[] = new Array(25).fill(0);

function board(props: Partial<MicrobitBoardProps> = {}): ReactElement {
  return createElement(MicrobitBoard, { leds: kDark, label: "probe", ...props });
}

const kStill: BoardMotion = { sensed: 0, chosen: 0, onTilt: () => {}, onGesture: () => {} };

const reading = (value: number) => ({ value, onChange: () => {} });

/** The attributes of each slider in `markup`, by name. */
function slidersIn(markup: string): Record<string, string>[] {
  return [...markup.matchAll(/<div role="slider"[^>]*>/g)].map(([tag]) =>
    Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, name, value]) => [name, value]))
  );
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
    assert.doesNotMatch(picture, /<button|tabindex|<text|<output|slider|transform|filter/i);
    assert.match(picture, /role="img"/);
  });

  test("has each control only where it is given one", () => {
    const pressed = renderToStaticMarkup(board({ onInputChange: () => {} }));
    const controls = {
      lightLevel: board({ lightLevel: reading(128) }),
      temperature: board({ temperature: reading(21) }),
      motion: board({ motion: kStill }),
    };
    const found = [pressed, ...Object.values(controls).map((element) => renderToStaticMarkup(element))].map(
      (markup) => [slidersIn(markup).map((slider) => slider["aria-valuemax"]), markup.includes("data-board-joystick")]
    );
    assert.deepEqual(found, [
      [[], false],
      [["255"], false],
      [["50"], false],
      [[], true],
    ]);
  });

  test("has scales that are vertical sliders with a name, their range and their value", () => {
    const markup = renderToStaticMarkup(board({ lightLevel: reading(200), temperature: reading(-5) }));
    const sliders = slidersIn(markup);
    assert.deepEqual(
      sliders.map((slider) => ["aria-valuemin", "aria-valuemax", "aria-valuenow"].map((name) => slider[name])),
      [
        ["0", "255", "200"],
        ["-10", "50", "-5"],
      ]
    );
    for (const slider of sliders) {
      assert.equal(slider["aria-orientation"], "vertical");
      assert.equal(slider.tabindex, "0");
      assert.ok(slider["aria-label"]);
      assert.ok(slider["aria-valuetext"].includes(slider["aria-valuenow"]));
    }
  });

  test("has a joystick that is a named button with a menu", () => {
    const markup = renderToStaticMarkup(board({ motion: kStill }));
    const joystick = markup.match(/<button[^>]*data-board-joystick[^>]*>/)![0];
    assert.match(joystick, /aria-label="[^"]+"/);
    assert.match(joystick, /aria-haspopup="menu"/);
  });

  test("is as dark as the light level says, and its LEDs are not", () => {
    const leds = kDark.map(() => 255);
    const ledsOf = (markup: string) => markup.match(/<rect data-testid="board-led"[^>]*>/g);
    const [plain, dark] = [board({ leds }), board({ leds, lightLevel: reading(0) })].map((element) =>
      renderToStaticMarkup(element)
    );
    assert.match(dark, /<img[^>]*brightness/);
    assert.doesNotMatch(renderToStaticMarkup(board({ temperature: reading(0) })), /brightness\(/);
    assert.deepEqual(ledsOf(dark), ledsOf(plain));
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

  focus(): void {}

  setPointerCapture(): void {}

  hasPointerCapture(): boolean {
    return false;
  }

  getBoundingClientRect(): { top: number; width: number; height: number } {
    return { top: 0, width: 400, height: 200 };
  }

  contains(node: StandInNode): boolean {
    return node === this || (node.parentNode !== null && this.contains(node.parentNode));
  }

  /** Whether one of the comma-separated `selectors` is this node's tag, `[attribute]` or `[attribute=value]`. */
  private matches(selectors: string): boolean {
    return selectors.split(", ").some((selector) => {
      const [, name, value] = selector.match(/^\[([\w-]+)(?:=([\w-]+))?\]$/) ?? [];
      return name
        ? this.attributes.has(name) && (value === undefined || this.attributes.get(name) === value)
        : this.nodeName.toLowerCase() === selector;
    });
  }

  closest(selectors: string): StandInNode | null {
    return this.matches(selectors) ? this : (this.parentNode?.closest(selectors) ?? null);
  }

  /** Every descendant that matches `selectors`, in document order. */
  all(selectors: string): StandInNode[] {
    return this.childNodes.flatMap((child) => [...(child.matches(selectors) ? [child] : []), ...child.all(selectors)]);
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

  describe("that can be tilted", () => {
    let reports: string[];

    beforeEach(() => {
      reports = [];
    });

    const tiltable = (name = "it", motion: Partial<BoardMotion> = {}) =>
      board({
        onInputChange: () => {},
        lightLevel: reading(128),
        motion: {
          ...kStill,
          onTilt: (tilt) => reports.push(`${name} ${tilt ? "tilts" : "let go"}`),
          ...motion,
        },
      });
    const pointer = (type: string, target: StandInNode, clientX: number, pointerType = "mouse") =>
      act(() => container.deliver(type, target, { pointerId: 1, button: 0, clientX, clientY: 0, pointerType }));
    const dragFrom = (target: StandInNode, pointerType?: string) => {
      pointer("pointerdown", target, 0, pointerType);
      pointer("pointermove", target, 200, pointerType);
    };
    const key = (type: string, name: string) =>
      act(() => container.deliver(type, container.all("[data-board-joystick]")[0], { key: name }));

    test("tilts by a drag of the artwork or the joystick, until the pointer comes up", () => {
      render(tiltable());
      for (const selector of ["img", "[data-board-joystick]"]) {
        reports.length = 0;
        dragFrom(container.all(selector)[0]);
        pointer("pointerup", container.all(selector)[0], 200);
        assert.deepEqual(reports, ["it tilts", "it let go"], selector);
      }
    });

    test("does not tilt by a drag of a button or a scale", () => {
      render(tiltable());
      for (const target of container.all("[data-board-button], [role=slider]")) {
        dragFrom(target);
        pointer("pointerup", target, 200);
      }
      assert.deepEqual(reports, []);
    });

    test("tilts by a finger on the board only where that is wanted, and on the joystick always", () => {
      render(tiltable());
      dragFrom(container.all("img")[0], "touch");
      assert.deepEqual(reports, []);
      dragFrom(container.all("[data-board-joystick]")[0], "touch");
      pointer("pointerup", container.all("img")[0], 200);
      assert.deepEqual(reports, ["it tilts", "it let go"]);

      render(tiltable("it", { fingerTurnsBoard: true }));
      dragFrom(container.all("img")[0], "touch");
      assert.deepEqual(reports.slice(2), ["it tilts"]);
    });

    test("tilts by an arrow key while it is held and the joystick has the keyboard", () => {
      render(tiltable());
      key("keydown", "ArrowUp");
      key("keyup", "ArrowUp");
      key("keydown", "ArrowUp");
      key("focusout", "");
      assert.deepEqual(reports, ["it tilts", "it let go", "it tilts", "it let go"]);
    });

    test("lets go of a drag as it unmounts, through the latest handler", () => {
      render(tiltable("early"));
      dragFrom(container.all("img")[0]);
      render(tiltable("late"));
      render(createElement(Fragment));
      assert.deepEqual(reports, ["early tilts", "late let go"]);
    });

    test("lets go of a drag as its motion is taken away, and takes no other", () => {
      render(tiltable());
      dragFrom(container.all("img")[0]);
      render(board({ onInputChange: () => {} }));
      assert.deepEqual(reports, ["it tilts", "it let go"]);
      dragFrom(container.all("img")[0]);
      assert.equal(reports.length, 2);
    });

    test("two on a page are tilted apart", () => {
      render(createElement(Fragment, null, tiltable("first"), tiltable("second")));
      dragFrom(container.all("img")[1]);
      assert.deepEqual(reports, ["second tilts"]);
    });

    test("names what is recognized only while it is held", () => {
      const isNamed = () => container.all("output")[0].childNodes.length > 0;
      const sensed = { sensed: AccelerometerGesture.TiltRight };
      render(tiltable("it", sensed));
      assert.equal(isNamed(), false);
      dragFrom(container.all("img")[0]);
      assert.equal(isNamed(), true);
      pointer("pointerup", container.all("img")[0], 200);
      assert.equal(isNamed(), false);
    });
  });

  test("sets a scale by key and by pointer", () => {
    const set: number[] = [];
    render(board({ lightLevel: { value: 100, onChange: (value) => set.push(value) } }));
    const [slider] = container.all("[role=slider]");
    for (const name of ["Home", "End", "ArrowUp", "Tab"]) {
      act(() => container.deliver("keydown", slider, { key: name }));
    }
    assert.deepEqual(set.slice(0, 2), [0, 255]);
    assert.ok(set[2] > 100);
    assert.equal(set.length, 3);

    act(() => container.deliver("pointerdown", slider, { pointerId: 1, button: 0, clientY: 0 }));
    act(() => container.deliver("pointerdown", slider, { pointerId: 1, button: 0, clientY: 200 }));
    assert.deepEqual(set.slice(3), [255, 0]);
  });
});
