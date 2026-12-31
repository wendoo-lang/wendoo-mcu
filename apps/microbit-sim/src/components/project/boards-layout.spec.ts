import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  type BoardsLayout,
  kFrameMeasures,
  kPhoneFrameMeasures,
  layOutBoards,
  layOutPhoneBoards,
  type PageArea,
} from "./boards-layout";

/** The smallest and the largest board. */
const [kSmallest, kLargest] = [190, 420];

const kProjects: Readonly<Record<string, readonly number[]>> = {
  "one brain with one": [1],
  "two brains with one each": [1, 1],
  "one and five": [1, 5],
  "three brains": [2, 1, 3],
  "ten brains": [1, 1, 2, 1, 1, 1, 3, 1, 1, 1],
};

/** Areas from narrow to large, those of common windows among them. */
const kAreas: readonly PageArea[] = [640, 700, 960, 1024, 1099, 1100, 1280, 1440, 1920, 2560].flatMap((width) =>
  [500, 704, 836, 1300].map((height) => ({ width, height }))
);

/** The size of a frame of `count` micro:bits in `columns`, added up from its parts. */
function frameSize(count: number, columns: number, board: number) {
  const m = kFrameMeasures;
  const rows = Math.ceil(count / columns);
  const cell = m.labelRow + Math.ceil((board * 407) / 499) + m.cellPaddingBottom;
  const addRow = count % columns === 0 ? m.cellGap + m.addRow : 0;
  return {
    width: 2 * (m.border + m.padding) + columns * (board + 2 * m.cellPadding) + (columns - 1) * m.cellGap,
    height: 2 * m.border + m.paddingTop + m.nameRow + rows * cell + (rows - 1) * m.cellGap + addRow + m.padding,
  };
}

/** The room for the frames in `area`. */
function roomIn(area: PageArea, { padding }: BoardsLayout) {
  return {
    width: area.width - 2 * padding.side,
    height: area.height - padding.top - padding.bottom - kFrameMeasures.heading - kFrameMeasures.headingGap,
  };
}

/** The size that the frames of `layout` take together, line by line. */
function extentOf({ frames, gap }: BoardsLayout) {
  const lines: (typeof frames)[number][][] = [[]];
  for (const frame of frames) {
    if (frame.startsLine) {
      lines.push([]);
    }
    lines[lines.length - 1]!.push(frame);
  }
  const sum = (sizes: number[]) => sizes.reduce((total, size) => total + size, gap * (sizes.length - 1));
  return {
    width: Math.max(...lines.map((line) => sum(line.map(({ width }) => width)))),
    height: sum(lines.map((line) => Math.max(...line.map(({ height }) => height!)))),
  };
}

/** The least height in which frames of `counts` stand with boards of `board`, by trying every line and every shape. */
function leastHeight(counts: readonly number[], board: number, width: number, gap: number): number {
  const lineHeights = (line: readonly number[]): number[] => {
    const place = (at: number, left: number, height: number): number[] =>
      at === line.length
        ? [height]
        : Array.from({ length: line[at]! }, (_, i) => frameSize(line[at]!, i + 1, board)).flatMap((size) =>
            size.width <= left ? place(at + 1, left - size.width - gap, Math.max(height, size.height)) : []
          );
    return place(0, width, 0);
  };
  const least = [0];
  for (let end = 1; end <= counts.length; end++) {
    least.push(
      Math.min(
        ...Array.from({ length: end }, (_, start) =>
          Math.min(...lineHeights(counts.slice(start, end)).map((h) => least[start]! + (start > 0 ? gap : 0) + h))
        )
      )
    );
  }
  return least[counts.length]!;
}

describe("the layout of all micro:bits", () => {
  for (const [name, counts] of Object.entries(kProjects)) {
    test(`of ${name} has boards as large as fit, and none smaller than is of use`, () => {
      for (const area of kAreas) {
        const layout = layOutBoards(area, counts);
        const room = roomIn(area, layout);
        const extent = extentOf(layout);
        const where = `${area.width}x${area.height}`;
        const { gap } = layout;
        const { boardWidth } = layout.frames[0]!;
        assert.ok(
          layout.frames.every((frame) => frame.boardWidth === boardWidth),
          `${where} has boards of one width`
        );

        assert.ok(extent.width <= room.width, `${where} is not wider than its area`);
        assert.ok(boardWidth >= kSmallest && boardWidth <= kLargest, `${where} has boards of ${boardWidth}`);
        if (boardWidth > kSmallest) {
          assert.ok(extent.height <= room.height, `${where} fits without scrolling`);
        }
        if (boardWidth < kLargest) {
          assert.ok(leastHeight(counts, boardWidth + 1, room.width, gap) > room.height, `${where} has no larger fit`);
        }
        for (const [i, frame] of layout.frames.entries()) {
          const { width, height } = frameSize(counts[i]!, frame.columns, boardWidth);
          assert.deepEqual([frame.width, frame.height], [width, height], where);
        }
      }
    });
  }

  test("keeps the brains beside each other in a common window, and breaks many into even lines", () => {
    const window = { width: 1440, height: 836 };
    const linesOf = (counts: readonly number[]) =>
      layOutBoards(window, counts).frames.map(({ columns, startsLine }) => (startsLine ? `/${columns}` : `${columns}`));
    assert.deepEqual(linesOf([1, 5]), ["1", "3"]);
    assert.deepEqual(linesOf(new Array(10).fill(1)), [..."11111", "/1", ..."1111"]);
  });

  test("never gives a larger board to a smaller area", () => {
    for (const counts of Object.values(kProjects)) {
      for (const height of [704, 836]) {
        const widths = Array.from({ length: 80 }, (_, i) => 1100 + 10 * i).map(
          (width) => layOutBoards({ width, height }, counts).frames[0]!.boardWidth
        );
        assert.deepEqual(
          widths,
          [...widths].sort((a, b) => a - b)
        );
      }
    }
  });

  test("shrinks the boards of an area too narrow for one of the smallest, and stands without brains", () => {
    const { frames } = layOutBoards({ width: 200, height: 600 }, [2, 1]);
    assert.ok(frames.every(({ boardWidth }) => boardWidth < kSmallest));
    assert.ok(frames.every(({ width }) => width <= 200));
    assert.deepEqual(layOutBoards({ width: 1440, height: 836 }, []).frames, []);
  });
});

describe("the layout of all micro:bits on a phone", () => {
  const kPhones: readonly (readonly [name: string, area: PageArea, isSideways: boolean])[] = [
    ["360 px wide", { width: 360, height: 584 }, false],
    ["390 px wide", { width: 390, height: 788 }, false],
    ["639 px wide", { width: 639, height: 900 }, false],
    ["held sideways", { width: 844, height: 334 }, true],
    ["held sideways, a small one", { width: 667, height: 319 }, true],
    ["held sideways beside the documentation", { width: 480, height: 334 }, true],
  ];

  for (const [name, area, isSideways] of kPhones) {
    test(`fits every board into its frame and every line into the page: ${name}`, () => {
      const m = kPhoneFrameMeasures;
      for (const counts of Object.values(kProjects)) {
        const layout = layOutPhoneBoards(area, counts, isSideways);
        const { width: taken } = extentOf({
          ...layout,
          frames: layout.frames.map((frame) => ({ ...frame, height: 0 })),
        });
        assert.ok(taken <= area.width - 2 * layout.padding.side);
        for (const { columns, width, boardWidth } of layout.frames) {
          const boards = columns * (boardWidth + 2 * m.cellPadding) + (columns - 1) * m.cellGap;
          assert.ok(boards + 2 * (m.border + m.padding) <= width);
        }
      }
    });
  }

  test("has the only board of a frame larger than those of a frame of several, which stand two abreast", () => {
    const { frames } = layOutPhoneBoards({ width: 390, height: 788 }, [1, 2, 5], false);
    assert.deepEqual(
      frames.map(({ columns }) => columns),
      [1, 2, 2]
    );
    assert.ok(frames[0]!.boardWidth > frames[1]!.boardWidth);
  });

  test("has a frame to a line held upright, and two held sideways where they have room", () => {
    const startsOf = (width: number, isSideways: boolean) =>
      layOutPhoneBoards({ width, height: 334 }, [1, 5, 1], isSideways).frames.map(({ startsLine }) => startsLine);
    assert.deepEqual(startsOf(390, false), [false, true, true]);
    assert.deepEqual(startsOf(844, true), [false, false, true]);
    assert.deepEqual(startsOf(480, true), [false, true, true]);
  });
});
