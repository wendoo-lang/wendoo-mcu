import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { ToAndFro } from "./to-and-fro";

/** The least that counts as a stroke. The movements below swing ten times as far. */
const STROKE = 10;

/** Whether a movement through `place` at each of `durationMs`, 60 times a second, is a shake at any time. */
function isEverShake(durationMs: number, place: (ms: number) => readonly [number, number]): boolean {
  const movement = new ToAndFro(...place(0), STROKE);
  for (let ms = 0; ms <= durationMs; ms += 16) {
    movement.move(...place(ms), ms);
    if (movement.isShake(ms)) {
      return true;
    }
  }
  return false;
}

/** How far a swing has got at `ms`, going to and fro `perSecond` times a second. */
const swing = (ms: number, perSecond: number, reach = 100) => reach * Math.sin((ms / 1000) * perSecond * 2 * Math.PI);

describe("a movement to and fro", () => {
  for (const perSecond of [1.5, 2, 3, 5]) {
    test(`${perSecond} times a second is a shake, sideways, up and down, and aslant`, () => {
      assert.ok(isEverShake(1500, (ms) => [swing(ms, perSecond), 0]));
      assert.ok(isEverShake(1500, (ms) => [0, swing(ms, perSecond)]));
      assert.ok(isEverShake(1500, (ms) => [swing(ms, perSecond), swing(ms, perSecond)]));
    });
  }

  test("once every two seconds is none", () => {
    assert.ok(!isEverShake(10_000, (ms) => [swing(ms, 0.5), 0]));
  });

  test("that goes there and back once is none, however quick", () => {
    assert.ok(!isEverShake(250, (ms) => [swing(ms, 4), 0]));
  });

  test("in strokes too small to count is none", () => {
    assert.ok(!isEverShake(3000, (ms) => [swing(ms, 4, STROKE * 0.4), 0]));
  });
});

test("a single stroke is no shake", () => {
  assert.ok(!isEverShake(400, (ms) => [ms, ms / 2]));
});

test("a movement in circles is no shake", () => {
  assert.ok(!isEverShake(5000, (ms) => [swing(ms, 1), swing(ms + 250, 1)]));
});

test("the turns forgotten do not count toward the next shake", () => {
  const movement = new ToAndFro(0, 0, STROKE);
  let ms = 0;
  const go = (x: number) => {
    ms += 100;
    movement.move(x, 0, ms);
  };
  for (const x of [50, 0, 50, 0]) {
    go(x);
  }
  assert.ok(movement.isShake(ms));
  movement.forgetTurns();
  assert.ok(!movement.isShake(ms));
  go(50);
  go(0);
  assert.ok(!movement.isShake(ms));
  go(50);
  assert.ok(movement.isShake(ms));
});
