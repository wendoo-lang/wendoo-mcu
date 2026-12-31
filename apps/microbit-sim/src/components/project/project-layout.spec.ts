import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { openStandInWindow } from "../test-only-window";
import { columnParts, hasTabs, type ProjectLayout, readLayout } from "./project-layout";

describe("the layout for a window", () => {
  const kCases: readonly (readonly [width: number, height: number, layout: ProjectLayout])[] = [
    [1440, 900, "wide"],
    [1366, 650, "wide"],
    [960, 560, "wide"],
    [960, 559, "sideways"],
    [959, 560, "upright"],
    [874, 812, "upright"],
    [768, 1024, "upright"],
    [640, 560, "upright"],
    [640, 559, "sideways"],
    [639, 560, "phone"],
    [560, 559, "sideways"],
    [559, 559, "phone"],
    [844, 390, "sideways"],
    [390, 844, "phone"],
    [360, 640, "phone"],
  ];
  for (const [width, height, layout] of kCases) {
    test(`of ${width}x${height} is ${layout}`, () => {
      Object.assign(globalThis, { window: new EventTarget() });
      openStandInWindow(width, height);
      assert.equal(readLayout(), layout);
    });
  }

  test("is the same with an on-screen keyboard up", () => {
    for (const [width, height, layout] of kCases) {
      Object.assign(globalThis, { window: new EventTarget() });
      openStandInWindow(width, height).coverByKeyboard(300);
      assert.equal(readLayout(), layout);
    }
  });
});

describe("the parts beside the brain editor", () => {
  const kFacts = { assistantSize: "open", isPicking: false, isTyping: false, tab: "brain" } as const;

  test("in the wide layout are the same whatever a phone would show, but for the board of the full size", () => {
    for (const tab of ["microbit", "brain", "assistant"] as const) {
      for (const isPicking of [false, true]) {
        const facts = { ...kFacts, layout: "wide", tab, isPicking } as const;
        assert.deepEqual(columnParts(facts), {
          hasBoard: true,
          hasHeading: true,
          hasSmallBoard: false,
          hasAssistant: true,
        });
        const { hasBoard, hasSmallBoard } = columnParts({ ...facts, assistantSize: "full" });
        assert.deepEqual([hasBoard, hasSmallBoard], [false, true]);
      }
    }
  });

  test("are one board or none, never two", () => {
    for (const layout of ["wide", "upright", "phone", "sideways"] as const) {
      for (const tab of ["microbit", "brain", "assistant"] as const) {
        for (const isPicking of [false, true]) {
          for (const isTyping of [false, true]) {
            const { hasBoard, hasSmallBoard } = columnParts({ ...kFacts, layout, tab, isPicking, isTyping });
            assert.ok(!(hasBoard && hasSmallBoard));
            assert.ok(hasBoard || hasSmallBoard || (hasTabs(layout) && (isPicking || isTyping)));
          }
        }
      }
    }
  });
});
