import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  boardLightAt,
  kLightRange,
  kTemperatureRange,
  shareOfValue,
  temperatureColor,
  valueAtShare,
  valueOfKey,
} from "./board-scales";

for (const [name, range, low, high] of [
  ["light level", kLightRange, 0, 255],
  ["temperature", kTemperatureRange, -10, 50],
] as const) {
  describe(`the scale of the ${name}`, () => {
    test(`goes from ${low} to ${high}, and no further where the pointer does`, () => {
      assert.deepEqual(
        [0, 1, -0.5, 1.5].map((share) => valueAtShare(range, share)),
        [low, high, low, high]
      );
    });

    test("gives each value back from its own place", () => {
      for (let value = low; value <= high; value++) {
        assert.equal(valueAtShare(range, shareOfValue(range, value)), value);
      }
    });

    test("goes up and down by keys, further by page, and to its ends", () => {
      const from = 20;
      const to = (key: string) => valueOfKey(range, from, key)!;
      assert.ok(to("ArrowUp") > from && to("ArrowRight") === to("ArrowUp"));
      assert.ok(to("ArrowDown") < from && to("ArrowLeft") === to("ArrowDown"));
      assert.ok(to("PageUp") > to("ArrowUp"));
      assert.ok(to("PageDown") < to("ArrowDown"));
      assert.deepEqual([to("Home"), to("End")], [low, high]);
    });

    test("stays within its ends by key, and leaves other keys alone", () => {
      assert.deepEqual([valueOfKey(range, high, "PageUp"), valueOfKey(range, low, "ArrowDown")], [high, low]);
      assert.equal(valueOfKey(range, low, "Tab"), undefined);
    });
  });
}

test("the board is as its artwork is without a light level, darker below the middle, and in daylight above it", () => {
  const plain = { brightness: 1, daylight: 0 };
  assert.deepEqual(boardLightAt(undefined), plain);
  assert.deepEqual(boardLightAt(128), plain);
  const [dark, dim, bright, brightest] = [0, 60, 200, 255].map(boardLightAt);
  assert.ok(0 < dark.brightness && dark.brightness < dim.brightness && dim.brightness < 1);
  assert.deepEqual([dark.daylight, dim.daylight], [0, 0]);
  assert.ok(0 < bright.daylight && bright.daylight < brightest.daylight && brightest.daylight < 1);
  assert.deepEqual([bright.brightness, brightest.brightness], [1, 1]);
});

test("the thermometer has a color for every temperature of its range, bluest when cold and reddest when hot", () => {
  const partsAt = (celsius: number) => temperatureColor(celsius).match(/\d+/g)!.map(Number);
  for (let celsius = kTemperatureRange.min; celsius <= kTemperatureRange.max; celsius++) {
    assert.ok(partsAt(celsius).length === 3 && partsAt(celsius).every((part) => part <= 255));
  }
  const [coldRed, , coldBlue] = partsAt(-10);
  const [hotRed, , hotBlue] = partsAt(50);
  assert.ok(coldBlue > coldRed && hotRed > hotBlue);
});
