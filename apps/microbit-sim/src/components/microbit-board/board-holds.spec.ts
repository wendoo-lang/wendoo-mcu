import assert from "node:assert/strict";
import { describe, mock, test } from "node:test";
import type { BoardButton, HoldHandlers } from "./board-holds";
import { BoardHolds, holdHandlers } from "./board-holds";

/** One board's holds, with every change it reports written as "A down" or "A up". */
function board(): { holds: BoardHolds; reports: string[]; on: (button: BoardButton) => HoldHandlers } {
  const reports: string[] = [];
  const holds = new BoardHolds((input, down) => reports.push(`${input} ${down ? "down" : "up"}`));
  return { holds, reports, on: (button) => holdHandlers(holds, button) };
}

/** A pointer event, with the capture a touch has on the element it starts on when `captured`. */
function pointer(pointerId = 1, { button = 0, captured = false } = {}) {
  const released: number[] = [];
  const event = {
    pointerId,
    button,
    currentTarget: {
      hasPointerCapture: () => captured,
      releasePointerCapture: (id: number) => released.push(id),
    },
  };
  return { event: event as unknown as Parameters<HoldHandlers["onPointerDown"]>[0], released };
}

/** A key event that records whether its default action was prevented. */
function key(name: string, { repeat = false, metaKey = false } = {}) {
  const state = { prevented: false };
  const event = {
    key: name,
    repeat,
    metaKey,
    ctrlKey: false,
    altKey: false,
    preventDefault: () => {
      state.prevented = true;
    },
  };
  return { event: event as unknown as Parameters<HoldHandlers["onKeyDown"]>[0], state };
}

const blur = {} as Parameters<HoldHandlers["onBlur"]>[0];

describe("a press by pointer", () => {
  for (const end of ["onPointerUp", "onPointerCancel", "onPointerLeave"] as const) {
    test(`holds until ${end}`, () => {
      const { on, reports } = board();
      on("A").onPointerDown(pointer().event);
      assert.deepEqual(reports, ["A down"]);
      on("A")[end](pointer().event);
      assert.deepEqual(reports, ["A down", "A up"]);
    });
  }

  test("reports its release once, though leaving follows up", () => {
    const { on, reports } = board();
    on("logo").onPointerDown(pointer().event);
    on("logo").onPointerUp(pointer().event);
    on("logo").onPointerLeave(pointer().event);
    assert.deepEqual(reports, ["logo down", "logo up"]);
  });

  test("gives up a touch's capture, so that sliding off can release it", () => {
    const { on } = board();
    const touch = pointer(7, { captured: true });
    on("A").onPointerDown(touch.event);
    assert.deepEqual(touch.released, [7]);
  });

  test("ignores a secondary mouse button", () => {
    const { on, reports } = board();
    on("A").onPointerDown(pointer(1, { button: 2 }).event);
    assert.deepEqual(reports, []);
  });

  test("another pointer passing over does not release it", () => {
    const { on, reports } = board();
    on("A").onPointerDown(pointer(1).event);
    on("A").onPointerLeave(pointer(2).event);
    assert.deepEqual(reports, ["A down"]);
  });
});

describe("a press by keyboard", () => {
  for (const name of [" ", "Enter"]) {
    test(`${JSON.stringify(name)} holds while down, without repeating or scrolling`, () => {
      const { on, reports } = board();
      const first = key(name);
      const repeated = key(name, { repeat: true });
      on("B").onKeyDown(first.event);
      on("B").onKeyDown(repeated.event);
      assert.deepEqual(reports, ["B down"]);
      assert.ok(first.state.prevented && repeated.state.prevented);
      on("B").onKeyUp(key(name).event);
      assert.deepEqual(reports, ["B down", "B up"]);
    });
  }

  test("a repeat of a key pressed elsewhere does not start a hold", () => {
    const { on, reports } = board();
    on("B").onKeyDown(key(" ", { repeat: true }).event);
    assert.deepEqual(reports, []);
  });

  test("other keys and shortcuts are left alone", () => {
    const { on, reports } = board();
    for (const event of [key("Tab"), key("Enter", { metaKey: true })]) {
      on("A").onKeyDown(event.event);
      assert.equal(event.state.prevented, false);
    }
    assert.deepEqual(reports, []);
  });

  test("losing focus releases it, and the late key up reports nothing", () => {
    const { on, reports } = board();
    on("A").onKeyDown(key("Enter").event);
    on("A").onBlur(blur);
    on("A").onKeyUp(key("Enter").event);
    assert.deepEqual(reports, ["A down", "A up"]);
  });
});

describe("a click", () => {
  const click = (detail: number) => ({ detail }) as Parameters<HoldHandlers["onClick"]>[0];

  test("with no pointer and no key behind it holds for a moment", () => {
    mock.timers.enable({ apis: ["setTimeout"] });
    const { on, reports } = board();
    on("A+B").onClick(click(0));
    assert.deepEqual(reports, ["A down", "B down"]);
    mock.timers.tick(1000);
    assert.deepEqual(reports, ["A down", "B down", "A up", "B up"]);
    mock.timers.reset();
  });

  test("that ends a press by pointer adds nothing", () => {
    const { on, reports } = board();
    on("A").onPointerDown(pointer().event);
    on("A").onPointerUp(pointer().event);
    on("A").onClick(click(1));
    assert.deepEqual(reports, ["A down", "A up"]);
  });
});

describe("presses that overlap", () => {
  test("A+B puts A and B down and lets both up", () => {
    const { on, reports } = board();
    on("A+B").onPointerDown(pointer().event);
    assert.deepEqual(reports, ["A down", "B down"]);
    on("A+B").onPointerUp(pointer().event);
    assert.deepEqual(reports, ["A down", "B down", "A up", "B up"]);
  });

  test("A held by key stays down through A+B by pointer, and comes up with the key", () => {
    const { on, reports } = board();
    on("A").onKeyDown(key(" ").event);
    on("A+B").onPointerDown(pointer().event);
    on("A+B").onPointerUp(pointer().event);
    assert.deepEqual(reports, ["A down", "B down", "B up"]);
    on("A").onKeyUp(key(" ").event);
    assert.deepEqual(reports, ["A down", "B down", "B up", "A up"]);
  });

  test("A let up while A+B is held stays down until A+B is released", () => {
    const { on, reports } = board();
    on("A").onKeyDown(key(" ").event);
    on("A+B").onPointerDown(pointer().event);
    on("A").onKeyUp(key(" ").event);
    assert.deepEqual(reports, ["A down", "B down"]);
    on("A+B").onPointerUp(pointer().event);
    assert.deepEqual(reports, ["A down", "B down", "A up", "B up"]);
  });

  test("two fingers hold A and B apart", () => {
    const { on, reports } = board();
    on("A").onPointerDown(pointer(1).event);
    on("B").onPointerDown(pointer(2).event);
    on("A").onPointerUp(pointer(1).event);
    on("B").onPointerUp(pointer(2).event);
    assert.deepEqual(reports, ["A down", "B down", "A up", "B up"]);
  });

  test("a button held by a pointer and a key comes up with the last of them", () => {
    const { on, reports } = board();
    on("A").onPointerDown(pointer().event);
    on("A").onKeyDown(key("Enter").event);
    on("A").onPointerUp(pointer().event);
    assert.deepEqual(reports, ["A down"]);
    on("A").onKeyUp(key("Enter").event);
    assert.deepEqual(reports, ["A down", "A up"]);
  });
});

describe("releasing everything", () => {
  test("lets up each held input once, and leaves the board usable", () => {
    const { holds, on, reports } = board();
    on("A+B").onPointerDown(pointer(1).event);
    on("logo").onPointerDown(pointer(2).event);
    reports.length = 0;
    holds.releaseAll();
    holds.releaseAll();
    assert.deepEqual(reports, ["A up", "B up", "logo up"]);
    on("A").onPointerDown(pointer(3).event);
    assert.equal(reports[reports.length - 1], "A down");
  });
});
