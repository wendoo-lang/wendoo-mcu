import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, mock, test } from "node:test";
import { type BoardGrip, BoardHand, type HeldBoard } from "./board-hand";
import { type BoardTilt, kMaxTilt } from "./board-tilt";

const WIDTH = 344;
const POINTER = 7;

let hand: BoardHand;
/** Every report of the hand, in order: a tilt, "let go" or "shake". */
let reports: (BoardTilt | "let go" | "shake")[];
/** How the drawing shows the board to be held. */
let shown: HeldBoard | undefined;

beforeEach(() => {
  mock.timers.enable({ apis: ["setTimeout"] });
  reports = [];
  shown = undefined;
  hand = new BoardHand({
    onMove: (held) => {
      shown = held;
    },
    onTilt: (tilt) => reports.push(tilt ?? "let go"),
    onShake: () => reports.push("shake"),
  });
});

afterEach(() => mock.timers.reset());

const last = () => reports[reports.length - 1];
const shakes = () => reports.filter((report) => report === "shake").length;

/** Press at the origin and go to `x`, `y`. */
function drag(grip: BoardGrip, x: number, y: number): void {
  hand.press(grip, POINTER, 0, 0, WIDTH);
  hand.move(POINTER, x, y, 0);
}

/** Swing the pointer sideways `perSecond` times a second, from `startMs` for `durationMs`. */
function swing(reach: number, perSecond: number, durationMs: number, startMs = 0): void {
  for (let ms = startMs; ms < startMs + durationMs; ms += 16) {
    mock.timers.tick(16);
    hand.move(POINTER, reach * Math.sin((ms / 1000) * perSecond * 2 * Math.PI), 0, ms);
  }
}

describe("a drag", () => {
  for (const grip of ["board", "joystick"] as const) {
    test(`of the ${grip} tilts it by as far as it goes, up to the furthest, until it is let go`, () => {
      drag(grip, 6, 0);
      const small = last() as BoardTilt;
      assert.ok(small.right > 0 && small.right < kMaxTilt && small.up === 0);
      hand.move(POINTER, -WIDTH, 0, 16);
      assert.equal((last() as BoardTilt).right, -kMaxTilt);
      assert.deepEqual(shown, { grip, tilt: last() });

      hand.release(POINTER);
      assert.equal(last(), "let go");
      assert.equal(shown, undefined);
    });

    test(`of the ${grip} aslant keeps its direction and goes no further than one along a side`, () => {
      drag(grip, WIDTH * 3, WIDTH * 4);
      const { right, up } = last() as BoardTilt;
      assert.ok(Math.abs(Math.hypot(right, up) - kMaxTilt) < 1e-6);
      assert.ok(Math.abs(Math.abs(up) / right - 4 / 3) < 1e-6);
    });
  }

  test("upward leans the joystick up, and turns the top edge of the board away", () => {
    drag("joystick", 0, -WIDTH);
    assert.deepEqual(last(), { right: 0, up: kMaxTilt });
    hand.release(POINTER);
    drag("board", 0, -WIDTH);
    assert.deepEqual(last(), { right: 0, up: -kMaxTilt });
  });

  test("begins once the pointer has moved, so that a press alone tilts nothing", () => {
    drag("joystick", 1, 1);
    assert.equal(hand.hasDragged, false);
    hand.release(POINTER);
    assert.deepEqual(reports, []);

    drag("joystick", 20, 0);
    hand.release(POINTER);
    assert.equal(hand.hasDragged, true);
    hand.press("joystick", POINTER, 0, 0, WIDTH);
    assert.equal(hand.hasDragged, false);
  });

  test("is of the pointer that began it alone", () => {
    drag("board", 50, 0);
    const count = reports.length;
    hand.move(POINTER + 1, 100, 0, 16);
    hand.release(POINTER + 1);
    assert.equal(reports.length, count);
  });
});

describe("a shake by hand", () => {
  for (const [grip, reach] of [
    ["board", 80],
    ["joystick", 20],
  ] as const) {
    test(`of the ${grip} is one, however long it goes on, and the board senses it as level meanwhile`, () => {
      hand.press(grip, POINTER, 0, 0, WIDTH);
      swing(reach, 3, 3000);
      assert.equal(shakes(), 1);
      const at = reports.indexOf("shake");
      assert.deepEqual(reports.slice(at - 1), [{ right: 0, up: 0 }, "shake"]);
      assert.notDeepEqual(shown?.tilt, { right: 0, up: 0 });
    });
  }

  test("over, gives the tilt it stopped at, and can be followed by another", () => {
    hand.press("board", POINTER, 0, 0, WIDTH);
    swing(80, 3, 1500);
    hand.move(POINTER, 80, 0, 1500);
    const count = reports.length;
    mock.timers.tick(1000);
    assert.equal(reports.length, count + 1);
    assert.deepEqual(last(), shown?.tilt);

    swing(80, 3, 1500, 3000);
    assert.equal(shakes(), 2);
  });

  test("let go in the middle of it is over at once", () => {
    hand.press("board", POINTER, 0, 0, WIDTH);
    swing(80, 3, 1000);
    hand.release(POINTER);
    mock.timers.tick(5000);
    assert.deepEqual(reports.slice(-2), ["shake", "let go"]);
  });
});

describe("an arrow key", () => {
  test("tilts to its side while it is held, whatever repeats it", () => {
    for (const [key, sides] of [
      ["ArrowLeft", [-1, 0]],
      ["ArrowRight", [1, 0]],
      ["ArrowUp", [0, 1]],
      ["ArrowDown", [0, -1]],
    ] as const) {
      reports.length = 0;
      assert.ok(hand.pressKey(key));
      assert.ok(hand.pressKey(key));
      assert.equal(shown?.grip, "joystick");
      hand.releaseKey(key);
      const [tilt, end, ...more] = reports as [BoardTilt, string];
      assert.deepEqual([Math.sign(tilt.right), Math.sign(tilt.up)], sides);
      assert.equal(end, "let go");
      assert.deepEqual(more, []);
    }
  });

  test("lets go as the joystick loses the keyboard, where a drag goes on", () => {
    hand.pressKey("ArrowUp");
    hand.releaseKeys();
    assert.equal(last(), "let go");

    drag("joystick", 20, 0);
    hand.releaseKeys();
    assert.notEqual(last(), "let go");
  });

  test("of another name tilts nothing", () => {
    assert.equal(hand.pressKey("Enter"), false);
    hand.releaseKey("Enter");
    assert.deepEqual(reports, []);
  });

  test("pressed over another holds alone", () => {
    hand.pressKey("ArrowUp");
    hand.pressKey("ArrowLeft");
    assert.ok((last() as BoardTilt).right < 0);
    hand.releaseKey("ArrowUp");
    assert.ok((last() as BoardTilt).right < 0);
    hand.releaseKey("ArrowLeft");
    assert.equal(last(), "let go");
  });
});

test("letting go of everything is told once, and of nothing not at all", () => {
  hand.letGo();
  assert.deepEqual(reports, []);
  drag("board", 50, 0);
  hand.letGo();
  hand.letGo();
  assert.equal(reports.filter((report) => report === "let go").length, 1);
});
